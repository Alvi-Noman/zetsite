// Lets a merchant connect their zetsite store to zetsales — a real OAuth
// authorization-code flow (consent screen + single-use code + server-to-server
// token exchange), the same shape Shopify's own OAuth apps use, but scoped to
// one static, trusted partner ("zetsales") rather than a full multi-tenant
// OAuth-client registry, since these are two products the same person owns.
import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import type { Request, Response } from 'express';
import { ObjectId } from 'mongodb';
import { getDb } from '../utils/db.js';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.js';

const AUTH_CODE_TTL_MS = 5 * 60 * 1000;
const TOKEN_PREFIX = 'zsi_live_';

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

// Two fixed callbacks on zetsales' side: one for connecting a store from inside zetsales
// (ZETSALES_REDIRECT_URI), one for "Continue with ZetSite" on its sign-in page
// (ZETSALES_LOGIN_REDIRECT_URI), which also signs the merchant in there.
type Purpose = 'connect' | 'login';

function redirectPurpose(redirectUri: string): Purpose | null {
  if (!redirectUri) return null;
  if (redirectUri === process.env.ZETSALES_REDIRECT_URI) return 'connect';
  if (redirectUri === process.env.ZETSALES_LOGIN_REDIRECT_URI) return 'login';
  return null;
}

function isAllowedRedirectUri(redirectUri: string): boolean {
  return redirectPurpose(redirectUri) !== null;
}

function serializeConnection(doc: any) {
  return {
    id: doc._id.toString(),
    appId: doc.appId,
    webhookUrl: doc.webhookUrl ?? null,
    status: doc.status,
    createdAt: doc.createdAt,
    revokedAt: doc.revokedAt ?? null,
  };
}

// Step 1: the consent screen (in the builder frontend) calls this to validate
// the redirect_uri it was handed and to show which store it's connecting.
export async function authorizeInfo(req: AuthenticatedRequest, res: Response) {
  const redirectUri = typeof req.query.redirect_uri === 'string' ? req.query.redirect_uri : '';
  if (!isAllowedRedirectUri(redirectUri)) {
    res.status(400).json({ success: false, message: 'Unrecognized redirect_uri' });
    return;
  }
  if (!req.user!.store) {
    res.status(400).json({ success: false, message: 'No store found for this account' });
    return;
  }
  // Lets the consent screen skip the extra click when a merchant who already approved zetsales
  // is just signing in there again.
  const existing = await getDb()
    .collection('integration_connections')
    .findOne({ storeId: new ObjectId(req.user!.store.id), appId: 'zetsales', status: 'connected' }, { projection: { _id: 1 } });
  res.json({
    success: true,
    storeName: req.user!.store.name,
    email: req.user!.email,
    purpose: redirectPurpose(redirectUri),
    alreadyConnected: !!existing,
  });
}

// Step 2: merchant clicks Approve on the consent screen — mint a single-use
// code, hand it back to the frontend to redirect the browser with.
export async function authorize(req: AuthenticatedRequest, res: Response) {
  const redirectUri = typeof req.body?.redirectUri === 'string' ? req.body.redirectUri : '';
  // Capped only to keep junk out of the URL; zetsales' signed states run past 200 characters.
  const state = typeof req.body?.state === 'string' ? req.body.state.slice(0, 2048) : '';
  if (!isAllowedRedirectUri(redirectUri)) {
    res.status(400).json({ success: false, message: 'Unrecognized redirect_uri' });
    return;
  }
  if (!req.user!.store) {
    res.status(400).json({ success: false, message: 'No store found for this account' });
    return;
  }

  const code = crypto.randomBytes(24).toString('hex');
  const db = getDb();
  await db.collection('integration_auth_codes').insertOne({
    code,
    storeId: new ObjectId(req.user!.store.id),
    // Who approved, so zetsales can sign that person in (not just learn which store connected).
    userId: new ObjectId(req.user!.id),
    redirectUri,
    used: false,
    createdAt: new Date(),
    expiresAt: new Date(Date.now() + AUTH_CODE_TTL_MS),
  });

  const url = new URL(redirectUri);
  url.searchParams.set('code', code);
  if (state) url.searchParams.set('state', state);
  res.json({ success: true, redirectUrl: url.toString() });
}

// Step 3: zetsales' backend calls this server-to-server (never the browser)
// to exchange the one-time code for a long-lived access token.
export async function token(req: Request, res: Response) {
  const sharedSecret = req.headers['x-integration-secret'];
  if (!process.env.ZETSALES_INTEGRATION_SECRET || sharedSecret !== process.env.ZETSALES_INTEGRATION_SECRET) {
    res.status(401).json({ success: false, message: 'Invalid integration secret' });
    return;
  }

  const code = typeof req.body?.code === 'string' ? req.body.code : '';
  const redirectUri = typeof req.body?.redirectUri === 'string' ? req.body.redirectUri : '';
  if (!code || !isAllowedRedirectUri(redirectUri)) {
    res.status(400).json({ success: false, message: 'Invalid code or redirect_uri' });
    return;
  }

  const db = getDb();
  const authCode = await db.collection('integration_auth_codes').findOne({ code, used: false, redirectUri });
  if (!authCode || authCode.expiresAt < new Date()) {
    res.status(400).json({ success: false, message: 'Code is invalid or expired' });
    return;
  }
  await db.collection('integration_auth_codes').updateOne({ _id: authCode._id }, { $set: { used: true } });

  const store = await db.collection('stores').findOne({ _id: authCode.storeId });
  if (!store) {
    res.status(404).json({ success: false, message: 'Store not found' });
    return;
  }

  const accessToken = await issueAccessToken(store._id);

  // Codes minted before userId was recorded fall back to the store's owner.
  const ownerId = authCode.userId ?? store.ownerId ?? null;
  const owner = ownerId ? await db.collection('users').findOne({ _id: ownerId }, { projection: { email: 1 } }) : null;

  res.json({
    success: true,
    accessToken,
    storeId: store._id.toString(),
    storeName: store.name,
    storeSlug: store.slug,
    // zetsite doesn't verify email addresses, so zetsales must not match accounts on `email`
    // alone; `id` is the stable identity to link on.
    owner: owner ? { id: owner._id.toString(), email: owner.email } : null,
  });
}

// Mints the store's zetsales access token, replacing (and so retiring) any earlier one.
async function issueAccessToken(storeId: ObjectId): Promise<string> {
  const accessToken = TOKEN_PREFIX + crypto.randomBytes(32).toString('hex');
  await getDb()
    .collection('integration_connections')
    .updateOne(
      { storeId, appId: 'zetsales' },
      {
        $set: { accessTokenHash: hashToken(accessToken), status: 'connected' },
        $setOnInsert: { storeId, appId: 'zetsales', createdAt: new Date() },
        $unset: { revokedAt: '' },
      },
      { upsert: true },
    );
  return accessToken;
}

function hasIntegrationSecret(req: Request): boolean {
  const expected = process.env.ZETSALES_INTEGRATION_SECRET;
  const given = req.headers['x-integration-secret'];
  if (!expected || typeof given !== 'string' || given.length !== expected.length) return false;
  return crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

// Server-to-server from zetsales' sign-in page, so a merchant's zetsite email and password work
// there too: zetsite is the one account system. Gated by the shared secret, like `token`; zetsales
// rate-limits its own sign-in. With issueToken it also hands over the store's access token, which
// zetsales asks for only when it has to set the merchant up (correct password = their consent).
export async function verifyCredentials(req: Request, res: Response) {
  if (!hasIntegrationSecret(req)) {
    res.status(401).json({ success: false, message: 'Invalid integration secret' });
    return;
  }
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!email || !password) {
    res.status(400).json({ success: false, message: 'Email and password are required' });
    return;
  }

  const db = getDb();
  const user = await db.collection('users').findOne({ email });
  if (!user?.password || !(await bcrypt.compare(password, user.password))) {
    res.status(401).json({ success: false, message: 'Invalid email or password' });
    return;
  }

  const store = user.storeId ? await db.collection('stores').findOne({ _id: user.storeId }) : null;
  const accessToken = store && req.body?.issueToken === true ? await issueAccessToken(store._id) : null;
  res.json({
    success: true,
    owner: { id: user._id.toString(), email: user.email },
    store: store ? { id: store._id.toString(), name: store.name, slug: store.slug } : null,
    accessToken,
  });
}

export async function listConnections(req: AuthenticatedRequest, res: Response) {
  if (!req.user!.store) {
    res.json({ success: true, connections: [] });
    return;
  }
  const db = getDb();
  const connections = await db
    .collection('integration_connections')
    .find({ storeId: new ObjectId(req.user!.store.id) })
    .toArray();
  res.json({ success: true, connections: connections.map(serializeConnection) });
}

export async function deleteConnection(req: AuthenticatedRequest, res: Response) {
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ success: false, message: 'Invalid id' });
    return;
  }
  if (!req.user!.store) {
    res.status(404).json({ success: false, message: 'Connection not found' });
    return;
  }
  const db = getDb();
  const result = await db.collection('integration_connections').updateOne(
    { _id: new ObjectId(req.params.id), storeId: new ObjectId(req.user!.store.id) },
    { $set: { status: 'revoked', revokedAt: new Date() }, $unset: { accessTokenHash: '' } },
  );
  if (result.matchedCount === 0) {
    res.status(404).json({ success: false, message: 'Connection not found' });
    return;
  }
  res.json({ success: true });
}

// Lets zetsales register where it wants webhooks delivered, once connected.
export async function registerWebhook(req: Request, res: Response) {
  const bearerToken = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : '';
  if (!bearerToken) {
    res.status(401).json({ success: false, message: 'Missing bearer token' });
    return;
  }
  const webhookUrl = typeof req.body?.webhookUrl === 'string' ? req.body.webhookUrl : '';
  const events = Array.isArray(req.body?.events) ? req.body.events.filter((e: unknown) => typeof e === 'string') : [];
  if (!webhookUrl) {
    res.status(400).json({ success: false, message: 'webhookUrl is required' });
    return;
  }

  const db = getDb();
  const result = await db.collection('integration_connections').updateOne(
    { accessTokenHash: hashToken(bearerToken), status: 'connected' },
    { $set: { webhookUrl, webhookEvents: events } },
  );
  if (result.matchedCount === 0) {
    res.status(401).json({ success: false, message: 'Invalid or revoked token' });
    return;
  }
  res.json({ success: true });
}

// Lets zetsales end the connection when the merchant removes the store there, so
// this side doesn't keep showing it as connected (and orders as managed there).
export async function revokeByToken(req: Request, res: Response) {
  const bearerToken = req.headers.authorization?.startsWith('Bearer ') ? req.headers.authorization.slice(7) : '';
  if (!bearerToken) {
    res.status(401).json({ success: false, message: 'Missing bearer token' });
    return;
  }
  const db = getDb();
  await db.collection('integration_connections').updateOne(
    { accessTokenHash: hashToken(bearerToken), status: 'connected' },
    { $set: { status: 'revoked', revokedAt: new Date() }, $unset: { accessTokenHash: '' } },
  );
  res.json({ success: true });
}

// Internal, unauthenticated — api-service's outbound webhook dispatcher
// calls this (by storeId, not token) to find where to push live change
// events, caching the result briefly.
export async function getConnectionByStoreId(req: Request, res: Response) {
  if (!ObjectId.isValid(req.params.storeId)) {
    res.status(400).json({ success: false, message: 'Invalid storeId' });
    return;
  }
  const db = getDb();
  const connection = await db
    .collection('integration_connections')
    .findOne({ storeId: new ObjectId(req.params.storeId), status: 'connected' });
  res.json({
    success: true,
    webhookUrl: connection?.webhookUrl ?? null,
    webhookEvents: connection?.webhookEvents ?? [],
  });
}

// Internal, unauthenticated (network-trust only, same model as
// domainController.ts's resolveDomain) — api-service's integration auth
// middleware calls this on every request needing an integration token,
// caching the result briefly.
export async function verifyIntegrationToken(req: Request, res: Response) {
  const tokenHash = typeof req.query.token === 'string' ? req.query.token : '';
  if (!tokenHash) {
    res.status(400).json({ success: false, message: 'token is required' });
    return;
  }
  const db = getDb();
  const connection = await db.collection('integration_connections').findOne({ accessTokenHash: tokenHash, status: 'connected' });
  if (!connection) {
    res.status(404).json({ success: false, message: 'Invalid or revoked token' });
    return;
  }
  res.json({
    success: true,
    connectionId: connection._id.toString(),
    storeId: connection.storeId.toString(),
    webhookUrl: connection.webhookUrl ?? null,
    webhookEvents: connection.webhookEvents ?? [],
  });
}
