// Facebook & Instagram app: connect a Meta account, create or pick a product
// catalogue, rename it, sync it, and link the store's pixel. The catalogue
// itself is fed by the public feed in catalogFeedRoutes.ts — see
// utils/metaCatalog.ts for the overall design.
import { Router, type Router as RouterType } from 'express';
import { ObjectId } from 'mongodb';
import { requireAuth, type AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { getDb } from '../utils/db.js';
import { getPixelSettings } from './pixelSettingsRoutes.js';
import {
  buildFeed,
  connectionToken,
  encryptToken,
  feedUrlFor,
  fetchStoreInfo,
  getCatalogDoc,
  graph,
  GRAPH_VERSION,
  MetaApiError,
  metaAppConfigured,
  publicAppUrl,
  requestFeedUpload,
  signState,
  verifyState,
  type MetaCatalogDoc,
} from '../utils/metaCatalog.js';

const router: RouterType = Router();
const col = () => getDb().collection<MetaCatalogDoc>('meta_catalog');

// business_management: list the merchant's businesses; catalog_management:
// create/rename catalogues and feeds; ads_management: link the pixel to the
// catalogue (needed for catalogue ads).
const SCOPES = 'business_management,catalog_management,ads_management';

function redirectUri(req: AuthenticatedRequest | any): string {
  return `${publicAppUrl(req)}/api/v1/meta/callback`;
}

function cleanName(v: unknown): string {
  return typeof v === 'string' ? v.trim().replace(/\s+/g, ' ').slice(0, 100) : '';
}

function fail(res: any, err: unknown, fallback: string) {
  const message = err instanceof MetaApiError ? err.message : fallback;
  if (!(err instanceof MetaApiError)) console.error('[meta]', err);
  // 190 = expired/revoked token: the merchant has to reconnect.
  res.status(err instanceof MetaApiError && err.code === 190 ? 401 : 400).json({ success: false, message, reconnect: err instanceof MetaApiError && err.code === 190 });
}

router.get('/status', requireAuth, async (req: AuthenticatedRequest, res) => {
  const storeId = new ObjectId(req.user!.storeId);
  const store = await fetchStoreInfo(req.user!.storeId);
  const doc = await getCatalogDoc(storeId, store?.name);
  const pixel = await getPixelSettings(storeId);
  const feed = store ? await buildFeed(storeId, store, publicAppUrl(req)) : { rows: [], issues: [], total: 0 };
  const c = doc.connection;
  const feedUrl = feedUrlFor(doc, req);

  res.json({
    success: true,
    appConfigured: metaAppConfigured(),
    feedUrl,
    // Meta can't fetch a feed from localhost — only matters in local dev.
    feedReachable: !/\/\/(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(feedUrl),
    catalogName: doc.catalogName,
    connection: c
      ? {
          userName: c.userName,
          businessId: c.businessId ?? null,
          businessName: c.businessName ?? null,
          catalogId: c.catalogId ?? null,
          feedId: c.feedId ?? null,
          pixelLinked: !!c.pixelLinked,
          connectedAt: c.connectedAt,
        }
      : null,
    feedLastFetchedAt: doc.feedLastFetchedAt ?? null,
    lastUploadAt: doc.lastUploadAt ?? null,
    lastUploadError: doc.lastUploadError ?? null,
    products: { total: feed.total, included: feed.rows.length, issues: feed.issues.slice(0, 50) },
    pixel: { enabled: pixel.enabled, pixelId: pixel.pixelId, capi: !!pixel.capiAccessToken },
  });
});

// Renames the catalogue — in Meta too, when one is connected.
router.put('/catalog-name', requireAuth, async (req: AuthenticatedRequest, res) => {
  const storeId = new ObjectId(req.user!.storeId);
  const name = cleanName(req.body?.name);
  if (!name) {
    res.status(400).json({ success: false, message: 'Enter a catalogue name' });
    return;
  }
  const doc = await getCatalogDoc(storeId);
  const token = connectionToken(doc);
  try {
    if (token && doc.connection?.catalogId) await graph('POST', `/${doc.connection.catalogId}`, token, { name });
  } catch (err) {
    fail(res, err, 'Could not rename the catalogue in Meta');
    return;
  }
  await col().updateOne({ storeId }, { $set: { catalogName: name } });
  res.json({ success: true, catalogName: name });
});

// --- Connect with Facebook ----------------------------------------------------

router.get('/connect', requireAuth, (req: AuthenticatedRequest, res) => {
  if (!metaAppConfigured()) {
    res.status(400).json({ success: false, message: 'The Facebook app isn’t set up on this server yet (META_APP_ID / META_APP_SECRET).' });
    return;
  }
  const params = new URLSearchParams({
    client_id: process.env.META_APP_ID!,
    redirect_uri: redirectUri(req),
    state: signState({ storeId: req.user!.storeId, userId: req.user!.id }),
    response_type: 'code',
  });
  // Facebook Login for Business: a configuration id issues a long-lived
  // business token; without one, fall back to classic scopes.
  if (process.env.META_LOGIN_CONFIG_ID) params.set('config_id', process.env.META_LOGIN_CONFIG_ID);
  else params.set('scope', SCOPES);
  res.json({ success: true, url: `https://www.facebook.com/${GRAPH_VERSION}/dialog/oauth?${params.toString()}` });
});

// Facebook redirects the merchant's browser here. Public by necessity; the
// signed `state` says which store the connection belongs to.
router.get('/callback', async (req, res) => {
  const back = (q: string) => res.redirect(`${publicAppUrl(req)}/apps/facebook-instagram?${q}`);
  const state = verifyState(req.query.state);
  if (!state) return back('error=expired');
  if (typeof req.query.error === 'string') return back(`error=${encodeURIComponent(String(req.query.error_reason || req.query.error))}`);
  if (typeof req.query.code !== 'string') return back('error=missing_code');

  try {
    const short = await graph<{ access_token: string }>('GET', '/oauth/access_token', null, {
      client_id: process.env.META_APP_ID,
      client_secret: process.env.META_APP_SECRET,
      redirect_uri: redirectUri(req),
      code: req.query.code,
    });
    let token = short.access_token;
    if (!process.env.META_LOGIN_CONFIG_ID) {
      // Classic login tokens last ~2 hours; swap for the ~60-day version.
      const long = await graph<{ access_token: string }>('GET', '/oauth/access_token', null, {
        grant_type: 'fb_exchange_token',
        client_id: process.env.META_APP_ID,
        client_secret: process.env.META_APP_SECRET,
        fb_exchange_token: token,
      });
      token = long.access_token;
    }
    const me = await graph<{ id: string; name: string }>('GET', '/me', token, { fields: 'id,name' });
    const storeId = new ObjectId(state.storeId);
    await getCatalogDoc(storeId);
    const previous = (await col().findOne({ storeId }))?.connection;
    await col().updateOne(
      { storeId },
      {
        $set: {
          connection: {
            tokenEnc: encryptToken(token),
            userId: me.id,
            userName: me.name,
            // Reconnecting (e.g. after a token expired) keeps the catalogue.
            ...(previous?.catalogId ? { businessId: previous.businessId, businessName: previous.businessName, catalogId: previous.catalogId, feedId: previous.feedId, pixelLinked: previous.pixelLinked } : {}),
            connectedAt: new Date(),
          },
        },
      },
    );
    back('connected=1');
  } catch (err) {
    console.error('[meta] callback failed', err);
    back(`error=${encodeURIComponent(err instanceof MetaApiError ? err.message : 'connect_failed')}`);
  }
});

async function tokenOrFail(req: AuthenticatedRequest, res: any): Promise<{ doc: MetaCatalogDoc; token: string } | null> {
  const doc = await getCatalogDoc(new ObjectId(req.user!.storeId));
  const token = connectionToken(doc);
  if (!token) {
    res.status(401).json({ success: false, message: 'Connect your Facebook account first', reconnect: true });
    return null;
  }
  return { doc, token };
}

router.get('/businesses', requireAuth, async (req: AuthenticatedRequest, res) => {
  const t = await tokenOrFail(req, res);
  if (!t) return;
  try {
    const data = await graph<{ data: { id: string; name: string }[] }>('GET', '/me/businesses', t.token, { fields: 'id,name', limit: 100 });
    res.json({ success: true, businesses: data.data });
  } catch (err) {
    fail(res, err, 'Could not load your businesses');
  }
});

router.get('/catalogs', requireAuth, async (req: AuthenticatedRequest, res) => {
  const t = await tokenOrFail(req, res);
  if (!t) return;
  const businessId = String(req.query.businessId ?? '');
  if (!/^\d+$/.test(businessId)) {
    res.status(400).json({ success: false, message: 'Pick a business' });
    return;
  }
  try {
    const data = await graph<{ data: { id: string; name: string; product_count?: number }[] }>('GET', `/${businessId}/owned_product_catalogs`, t.token, { fields: 'id,name,product_count', limit: 100 });
    res.json({ success: true, catalogs: data.data });
  } catch (err) {
    fail(res, err, 'Could not load catalogues');
  }
});

/** Links the store pixel so catalogue ads can match events to products. */
async function linkPixel(storeId: ObjectId, catalogId: string, token: string): Promise<boolean> {
  const pixel = await getPixelSettings(storeId);
  if (!pixel.pixelId) return false;
  try {
    await graph('POST', `/${catalogId}/external_event_sources`, token, { external_event_sources: [pixel.pixelId] });
    return true;
  } catch (err) {
    console.error('[meta] pixel link failed:', (err as Error).message);
    return false;
  }
}

// Creates a new catalogue (or adopts an existing one), attaches our feed on
// an hourly schedule, links the pixel and triggers a first import.
router.post('/catalog', requireAuth, async (req: AuthenticatedRequest, res) => {
  const t = await tokenOrFail(req, res);
  if (!t) return;
  const storeId = new ObjectId(req.user!.storeId);
  const businessId = String(req.body?.businessId ?? '');
  const businessName = cleanName(req.body?.businessName);
  const mode = req.body?.mode === 'existing' ? 'existing' : 'create';
  if (!/^\d+$/.test(businessId)) {
    res.status(400).json({ success: false, message: 'Pick a business' });
    return;
  }

  try {
    let catalogId: string;
    let catalogName: string;
    if (mode === 'create') {
      catalogName = cleanName(req.body?.name) || t.doc.catalogName;
      const created = await graph<{ id: string }>('POST', `/${businessId}/owned_product_catalogs`, t.token, { name: catalogName });
      catalogId = created.id;
    } else {
      catalogId = String(req.body?.catalogId ?? '');
      if (!/^\d+$/.test(catalogId)) {
        res.status(400).json({ success: false, message: 'Pick a catalogue' });
        return;
      }
      const existing = await graph<{ name: string }>('GET', `/${catalogId}`, t.token, { fields: 'name' });
      catalogName = existing.name;
    }

    const feedUrl = feedUrlFor(t.doc, req);
    const feed = await graph<{ id: string }>('POST', `/${catalogId}/product_feeds`, t.token, {
      name: 'ZetSite products (auto-sync)',
      schedule: { interval: 'HOURLY', url: feedUrl },
    });
    const pixelLinked = await linkPixel(storeId, catalogId, t.token);

    await col().updateOne(
      { storeId },
      {
        $set: {
          catalogName,
          'connection.businessId': businessId,
          'connection.businessName': businessName,
          'connection.catalogId': catalogId,
          'connection.feedId': feed.id,
          'connection.pixelLinked': pixelLinked,
          lastUploadError: null,
        },
      },
    );
    // First import right away instead of waiting for the hourly schedule.
    await requestFeedUpload(storeId, req).catch(() => {});
    res.json({ success: true, catalogId, catalogName, pixelLinked });
  } catch (err) {
    fail(res, err, 'Could not set up the catalogue');
  }
});

router.post('/sync', requireAuth, async (req: AuthenticatedRequest, res) => {
  const t = await tokenOrFail(req, res);
  if (!t) return;
  if (!t.doc.connection?.feedId) {
    res.status(400).json({ success: false, message: 'Set up a catalogue first' });
    return;
  }
  try {
    await requestFeedUpload(new ObjectId(req.user!.storeId), req);
    res.json({ success: true });
  } catch (err) {
    fail(res, err, 'Could not start a sync');
  }
});

router.post('/link-pixel', requireAuth, async (req: AuthenticatedRequest, res) => {
  const t = await tokenOrFail(req, res);
  if (!t) return;
  const catalogId = t.doc.connection?.catalogId;
  if (!catalogId) {
    res.status(400).json({ success: false, message: 'Set up a catalogue first' });
    return;
  }
  const storeId = new ObjectId(req.user!.storeId);
  const linked = await linkPixel(storeId, catalogId, t.token);
  await col().updateOne({ storeId }, { $set: { 'connection.pixelLinked': linked } });
  if (!linked) {
    res.status(400).json({ success: false, message: 'Could not link the pixel. Check the pixel id in Settings > Facebook Pixel and that this Facebook account has access to it.' });
    return;
  }
  res.json({ success: true });
});

// Disconnects zetsite from the Meta account. The catalogue stays in Meta
// (it may be running ads), it just stops auto-syncing.
router.delete('/connection', requireAuth, async (req: AuthenticatedRequest, res) => {
  const storeId = new ObjectId(req.user!.storeId);
  const doc = await getCatalogDoc(storeId);
  const token = connectionToken(doc);
  if (token && doc.connection?.feedId) {
    await graph('DELETE', `/${doc.connection.feedId}`, token).catch(() => {});
  }
  if (token) await graph('DELETE', '/me/permissions', token).catch(() => {});
  await col().updateOne({ storeId }, { $set: { connection: null, lastUploadError: null } });
  res.json({ success: true });
});

export default router;
