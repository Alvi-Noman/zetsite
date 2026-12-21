import type { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { ObjectId } from 'mongodb';
import jwt from 'jsonwebtoken';
import { env } from '@zetsite/config/validateEnv';
import { getDb } from '../utils/db.js';
import { claimSignupCode, EMAIL_PATTERN } from './signupCodeController.js';
import type { AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { isDomainConnected } from './domainController.js';
import { findStoreBySubdomain, isSubdomainTaken, serializeStore, slugify, subdomainProblem, uniqueSubdomain } from '../utils/storeHosts.js';

/** Shortest password accepted, at signup and when resetting. */
export const MIN_PASSWORD = 8;

export function signToken(id: string, email: string, storeId: string, expiresIn: '7d' | '60d' = '7d') {
  return jwt.sign({ id, email, storeId }, env.JWT_SECRET, { expiresIn });
}

async function findStoreBySlug(db: ReturnType<typeof getDb>, slug: string) {
  return findStoreBySubdomain(db, slug);
}

function extractSubdomain(host: string, rootDomain: string | undefined) {
  const hostname = host.split(':')[0].toLowerCase();
  if (rootDomain && hostname.endsWith(`.${rootDomain}`)) {
    return hostname.slice(0, -(rootDomain.length + 1));
  }
  const parts = hostname.split('.');
  return parts.length > 2 ? parts[0] : hostname;
}

// Caddy's on_demand_tls "ask" directive calls this before issuing a
// certificate for a subdomain OR a merchant's connected custom domain — only
// slugs that map to a real store, or domains verified as pointing here, get
// one.
export async function allowSubdomain(req: Request, res: Response) {
  const domain = (req.query.domain as string) || '';
  if (!domain) {
    res.status(400).end();
    return;
  }

  const rootDomain = process.env.SITE_ROOT_DOMAIN;
  const hostname = domain.split(':')[0].toLowerCase();
  const isPlatformSubdomain = !!rootDomain && (hostname === rootDomain || hostname.endsWith(`.${rootDomain}`));

  if (isPlatformSubdomain) {
    const slug = extractSubdomain(domain, rootDomain);
    const db = getDb();
    const store = await findStoreBySlug(db, slug);
    if (!store) {
      res.status(404).end();
      return;
    }
    res.status(200).end();
    return;
  }

  // Not a *.rootDomain request — only allow it if a merchant has connected
  // and verified this exact domain as a custom domain.
  const connected = await isDomainConnected(hostname);
  if (!connected) {
    res.status(404).end();
    return;
  }
  res.status(200).end();
}

// Internal, unauthenticated lookup used by api-service to resolve a store by
// its subdomain slug for public storefront routes. Not exposed publicly.
// Public store info (the same shape as by-slug) for services that only hold
// a storeId — e.g. api-service building absolute product links for the
// Meta catalogue feed.
export async function getStoreById(req: Request, res: Response) {
  const { id } = req.params;
  if (!ObjectId.isValid(id)) {
    res.status(404).json({ success: false, message: 'Store not found' });
    return;
  }
  const store = await getDb().collection('stores').findOne({ _id: new ObjectId(id) });
  if (!store) {
    res.status(404).json({ success: false, message: 'Store not found' });
    return;
  }
  res.json({ success: true, store: serializeStore(store) });
}

export async function getStoreBySlug(req: Request, res: Response) {
  const { slug } = req.params;
  const db = getDb();
  const store = await findStoreBySlug(db, slug);

  if (!store) {
    res.status(404).json({ success: false, message: 'Store not found' });
    return;
  }

  // `slug` is the store's *current* subdomain (a request for an old one still
  // resolves); primaryHost is where the storefront should redirect visitors.
  res.json({ success: true, store: serializeStore(store) });
}

// Public: live availability for the signup / change-subdomain fields.
export async function checkSubdomain(req: Request, res: Response) {
  const raw = typeof req.query.subdomain === 'string' ? req.query.subdomain.trim().toLowerCase() : '';
  const problem = subdomainProblem(raw);
  if (problem) {
    res.json({ success: true, available: false, reason: problem });
    return;
  }
  const db = getDb();
  const taken = await isSubdomainTaken(db, raw);
  res.json({ success: true, available: !taken, reason: taken ? 'That address is already taken' : null, ...(taken ? { suggestion: await uniqueSubdomain(db, raw) } : {}) });
}

// Changes a store's default subdomain. The old one is remembered so links
// and bookmarks keep resolving (and redirect to the new address).
export async function changeSubdomain(req: AuthenticatedRequest, res: Response) {
  const store = req.user?.store;
  if (!store) {
    res.status(400).json({ success: false, message: 'No store on this account' });
    return;
  }
  const next = typeof req.body?.subdomain === 'string' ? req.body.subdomain.trim().toLowerCase() : '';
  const problem = subdomainProblem(next);
  if (problem) {
    res.status(400).json({ success: false, message: problem });
    return;
  }
  if (next === store.slug) {
    res.json({ success: true, store });
    return;
  }
  const db = getDb();
  const storeId = new ObjectId(store.id);
  if (await isSubdomainTaken(db, next, storeId)) {
    res.status(409).json({ success: false, message: 'That address is already taken' });
    return;
  }
  const existing = await db.collection('stores').findOne({ _id: storeId });
  const previous = new Set<string>((existing?.previousSlugs as string[] | undefined) ?? []);
  previous.add(store.slug);
  previous.delete(next);
  await db.collection('stores').updateOne({ _id: storeId }, { $set: { slug: next, previousSlugs: [...previous], updatedAt: new Date() } });
  const updated = await db.collection('stores').findOne({ _id: storeId });
  res.json({ success: true, store: serializeStore(updated) });
}

export function setAuthCookie(res: Response, token: string) {
  const cookieDomain = process.env.COOKIE_DOMAIN?.trim();
  res.cookie('token', token, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: 7 * 24 * 60 * 60 * 1000,
    ...(cookieDomain ? { domain: cookieDomain } : {}),
  });
}

function clearAuthCookie(res: Response) {
  const cookieDomain = process.env.COOKIE_DOMAIN?.trim();
  res.clearCookie('token', { ...(cookieDomain ? { domain: cookieDomain } : {}) });
}

export async function signup(req: Request, res: Response) {
  try {
    const { email, password, storeName, subdomain, code } = req.body;

    if (typeof email !== 'string' || !EMAIL_PATTERN.test(email.trim()) || !password || !storeName) {
      res
        .status(400)
        .json({ success: false, message: 'Email, password, and store name are required' });
      return;
    }
    if (typeof password !== 'string' || password.length < MIN_PASSWORD) {
      res.status(400).json({ success: false, message: `Password must be at least ${MIN_PASSWORD} characters` });
      return;
    }
    if (typeof storeName !== 'string' || storeName.trim().length < 2) {
      res.status(400).json({ success: false, message: 'Store name must be at least 2 characters' });
      return;
    }

    const db = getDb();
    const normalizedEmail = email.trim().toLowerCase();
    const existing = await db.collection('users').findOne({ email: normalizedEmail });
    if (existing) {
      res.status(400).json({ success: false, message: 'Email is already registered' });
      return;
    }

    // A merchant-chosen subdomain must be valid and free; otherwise one is
    // derived from the store name, like Shopify's <store>.myshopify.com.
    let slug: string;
    if (typeof subdomain === 'string' && subdomain.trim()) {
      slug = subdomain.trim().toLowerCase();
      const problem = subdomainProblem(slug);
      if (problem) {
        res.status(400).json({ success: false, message: problem });
        return;
      }
      if (await isSubdomainTaken(db, slug)) {
        res.status(409).json({ success: false, message: 'That store address is already taken' });
        return;
      }
    } else {
      slug = await uniqueSubdomain(db, slugify(storeName));
    }

    // Last, so a code is only used up when the store will really be made.
    const wrongCode = await claimSignupCode(normalizedEmail, code);
    if (wrongCode) {
      res.status(wrongCode.status).json({ success: false, expired: wrongCode.expired, message: wrongCode.message });
      return;
    }

    const storeResult = await db.collection('stores').insertOne({
      name: storeName.trim(),
      slug,
      primaryDomain: null,
      previousSlugs: [],
      createdAt: new Date(),
    });

    const hashedPassword = await bcrypt.hash(password, 10);
    const result = await db.collection('users').insertOne({
      email: normalizedEmail,
      password: hashedPassword,
      storeId: storeResult.insertedId,
      emailVerifiedAt: new Date(),
      createdAt: new Date(),
    });

    await db
      .collection('stores')
      .updateOne({ _id: storeResult.insertedId }, { $set: { ownerId: result.insertedId } });

    const token = signToken(
      result.insertedId.toString(),
      normalizedEmail,
      storeResult.insertedId.toString(),
    );
    setAuthCookie(res, token);

    res.status(201).json({
      success: true,
      user: {
        id: result.insertedId.toString(),
        email: normalizedEmail,
        store: serializeStore({ _id: storeResult.insertedId, name: storeName.trim(), slug, primaryDomain: null }),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: (error as Error).message });
  }
}

export async function login(req: Request, res: Response) {
  try {
    const { email, password, longLived } = req.body;

    if (!email || !password) {
      res.status(400).json({ success: false, message: 'Email and password are required' });
      return;
    }

    const db = getDb();
    const normalizedEmail = email.toLowerCase();
    const user = await db.collection('users').findOne({ email: normalizedEmail });

    if (!user || !(await bcrypt.compare(password, user.password))) {
      res.status(401).json({ success: false, message: 'Invalid email or password' });
      return;
    }

    const store = await db.collection('stores').findOne({ _id: user.storeId });

    // longLived is used by the ZetSite Product Importer browser extension's own login (not the
    // web app's cookie session) so a merchant doesn't have to re-authenticate the extension every
    // week — the extension stores this token itself and sends it as a Bearer header, it doesn't
    // rely on the cookie at all.
    const token = signToken(user._id.toString(), user.email, user.storeId?.toString() ?? '', longLived === true ? '60d' : '7d');
    setAuthCookie(res, token);

    res.json({
      success: true,
      token,
      user: {
        id: user._id.toString(),
        email: user.email,
        store: store ? serializeStore(store) : null,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: (error as Error).message });
  }
}

export async function logout(_req: Request, res: Response) {
  clearAuthCookie(res);
  res.json({ success: true });
}

export async function me(req: AuthenticatedRequest, res: Response) {
  res.json({ success: true, user: req.user });
}
