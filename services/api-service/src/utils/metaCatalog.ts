// Meta (Facebook & Instagram) product catalogue, built as zetsite's own
// integration — Meta's official "Facebook & Instagram" sales channel is a
// partner app that only exists inside Shopify (and a few other platforms),
// so it can't be installed here. Two layers:
//
// 1. A product feed URL in Meta's catalogue format (CSV), per store, behind
//    an unguessable token. Meta fetches it on a schedule. Works with no
//    Meta app at all: a merchant can paste it into Commerce Manager.
// 2. "Connect with Facebook" (needs META_APP_ID / META_APP_SECRET): zetsite
//    creates or picks the catalogue through the Graph API with the name the
//    merchant chose, attaches the feed above on an hourly schedule, links the
//    store's pixel, renames it on request and pushes an immediate refresh a
//    couple of minutes after any product change.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';
import { ObjectId } from 'mongodb';
import { getDb } from './db.js';

export const GRAPH_VERSION = 'v21.0';
const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;
const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL ?? 'http://auth-service:4002';

export function metaAppConfigured(): boolean {
  return !!(process.env.META_APP_ID && process.env.META_APP_SECRET);
}

/** Where the admin app (and its /api proxy) is publicly reachable. */
export function publicAppUrl(req?: Request): string {
  const configured = (process.env.PUBLIC_APP_URL ?? '').replace(/\/+$/, '');
  if (configured) return configured;
  return req ? `${req.protocol}://${req.get('host')}` : 'http://localhost:3100';
}

// -----------------------------------------------------------------------------
// Token storage — access tokens are encrypted at rest with a key derived
// from JWT_SECRET, so a database dump alone doesn't hand out Meta access.

function tokenKey(): Buffer {
  return createHash('sha256').update(`${process.env.JWT_SECRET ?? ''}:meta-access-token`).digest();
}

export function encryptToken(token: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', tokenKey(), iv);
  const enc = Buffer.concat([cipher.update(token, 'utf8'), cipher.final()]);
  return [iv, cipher.getAuthTag(), enc].map((b) => b.toString('base64url')).join('.');
}

export function decryptToken(stored: string): string | null {
  try {
    const [iv, tag, enc] = stored.split('.').map((p) => Buffer.from(p, 'base64url'));
    const decipher = createDecipheriv('aes-256-gcm', tokenKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

// -----------------------------------------------------------------------------
// OAuth state: signed so the callback (a plain browser redirect from
// Facebook) can trust which store it belongs to.

function stateSignature(payload: string): string {
  return createHmac('sha256', `${process.env.JWT_SECRET ?? ''}:meta-oauth-state`).update(payload).digest('base64url');
}

export function signState(data: { storeId: string; userId: string }): string {
  const payload = Buffer.from(JSON.stringify({ ...data, exp: Date.now() + 15 * 60 * 1000, n: randomBytes(6).toString('hex') })).toString('base64url');
  return `${payload}.${stateSignature(payload)}`;
}

export function verifyState(state: unknown): { storeId: string; userId: string } | null {
  if (typeof state !== 'string' || !state.includes('.')) return null;
  const [payload, sig] = state.split('.');
  const expected = stateSignature(payload);
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof data.exp !== 'number' || data.exp < Date.now() || !ObjectId.isValid(data.storeId)) return null;
    return { storeId: data.storeId, userId: data.userId };
  } catch {
    return null;
  }
}

// -----------------------------------------------------------------------------
// Graph API

export class MetaApiError extends Error {
  constructor(
    message: string,
    public code?: number,
  ) {
    super(message);
  }
}

export async function graph<T = any>(method: 'GET' | 'POST' | 'DELETE', path: string, token: string | null, params: Record<string, unknown> = {}): Promise<T> {
  const query = new URLSearchParams();
  const body = new URLSearchParams();
  const target = method === 'GET' ? query : body;
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    target.set(k, typeof v === 'string' ? v : JSON.stringify(v));
  }
  if (token) query.set('access_token', token);
  const res = await fetch(`${GRAPH}${path}?${query.toString()}`, {
    method,
    ...(method === 'GET' ? {} : { body, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }),
  });
  const json: any = await res.json().catch(() => ({}));
  if (!res.ok || json?.error) {
    const err = json?.error ?? {};
    throw new MetaApiError(err.error_user_msg || err.message || `Meta API error (${res.status})`, err.code);
  }
  return json as T;
}

// -----------------------------------------------------------------------------
// Per-store settings (`meta_catalog` collection)

export interface MetaConnection {
  tokenEnc: string;
  userId: string;
  userName: string;
  businessId?: string;
  businessName?: string;
  catalogId?: string;
  feedId?: string;
  pixelLinked?: boolean;
  connectedAt: Date;
}

export interface MetaCatalogDoc {
  storeId: ObjectId;
  feedToken: string;
  catalogName: string;
  connection?: MetaConnection | null;
  feedLastFetchedAt?: Date | null;
  lastUploadAt?: Date | null;
  lastUploadError?: string | null;
}

export async function getCatalogDoc(storeId: ObjectId, defaultName = 'My store'): Promise<MetaCatalogDoc> {
  const col = getDb().collection<MetaCatalogDoc>('meta_catalog');
  const existing = await col.findOne({ storeId });
  if (existing) return existing;
  const doc: MetaCatalogDoc = { storeId, feedToken: randomBytes(24).toString('hex'), catalogName: `${defaultName} catalogue`.slice(0, 100), connection: null };
  await col.updateOne({ storeId }, { $setOnInsert: doc }, { upsert: true });
  return (await col.findOne({ storeId }))!;
}

export function feedUrlFor(doc: MetaCatalogDoc, req?: Request): string {
  return `${publicAppUrl(req)}/api/v1/catalog-feed/${doc.feedToken}.csv`;
}

export function connectionToken(doc: MetaCatalogDoc): string | null {
  return doc.connection?.tokenEnc ? decryptToken(doc.connection.tokenEnc) : null;
}

// -----------------------------------------------------------------------------
// Store info (name + primary host for product links) from auth-service

export interface StoreInfo {
  id: string;
  name: string;
  slug: string;
  primaryHost: string;
}

export async function fetchStoreInfo(storeId: string): Promise<StoreInfo | null> {
  try {
    const res = await fetch(`${AUTH_SERVICE_URL}/api/v1/auth/internal/stores/by-id/${encodeURIComponent(storeId)}`);
    if (!res.ok) return null;
    const json: any = await res.json();
    return json.store ?? null;
  } catch {
    return null;
  }
}

// -----------------------------------------------------------------------------
// Feed

const FEED_COLUMNS = ['id', 'title', 'description', 'availability', 'condition', 'price', 'sale_price', 'link', 'image_link', 'additional_image_link', 'brand', 'inventory'] as const;
type FeedRow = Record<(typeof FEED_COLUMNS)[number], string>;

export interface FeedIssue {
  id: string;
  title: string;
  problems: string[];
}

function stripHtml(text: unknown): string {
  return String(text ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Meta's catalogue only accepts JPEG/PNG/GIF images, and uploads here are
 * stored as WebP — so local images go through /catalog-feed/img/…jpg, which
 * converts (and caches) a JPEG copy. External image URLs pass through.
 */
function catalogImageUrl(url: unknown, base: string): string | null {
  if (typeof url !== 'string' || !url) return null;
  const local = url.match(/^\/api\/uploads\/([a-f0-9]{64})-(?:md|lg|orig|thumb)\.(?:webp|avif)$/);
  if (local) return `${base}/api/v1/catalog-feed/img/${local[1]}.jpg`;
  if (/^https?:\/\//i.test(url)) return url;
  return null;
}

function money(n: number): string {
  return `${n.toFixed(2)} BDT`;
}

export async function buildFeed(storeId: ObjectId, store: StoreInfo, base: string): Promise<{ rows: FeedRow[]; issues: FeedIssue[]; total: number }> {
  const products = await getDb().collection('products').find({ storeId }).sort({ createdAt: -1 }).limit(10000).toArray();
  const rows: FeedRow[] = [];
  const issues: FeedIssue[] = [];

  for (const p of products) {
    const problems: string[] = [];
    const variants: any[] = Array.isArray(p.variants) ? p.variants : [];
    const variantPrices = variants.map((v) => Number(v.price)).filter((n) => Number.isFinite(n) && n > 0);
    const price = Number.isFinite(Number(p.price)) && Number(p.price) > 0 ? Number(p.price) : variantPrices.length ? Math.min(...variantPrices) : 0;
    const compareAt = Number(p.compareAtPrice);
    const images = (Array.isArray(p.media) ? p.media : [])
      .filter((m: any) => (m?.type ?? 'image') === 'image')
      .map((m: any) => catalogImageUrl(m.variants?.large ?? m.url, base) ?? catalogImageUrl(m.url, base))
      .filter(Boolean) as string[];

    if (!price) problems.push('No price');
    if (!images.length) problems.push('No image');
    if (!p.handle) problems.push('No product link');
    if (problems.length) {
      issues.push({ id: p._id.toString(), title: p.title ?? 'Untitled', problems });
      continue;
    }

    const stock = variants.reduce((n, v) => n + (Number(v.available) || 0), 0);
    const inStock = variants.length ? stock > 0 : typeof p.available === 'number' ? p.available > 0 : true;
    const onSale = Number.isFinite(compareAt) && compareAt > price;
    const title = String(p.title ?? '').trim().slice(0, 150);
    rows.push({
      // Same id the pixel sends as content_ids, so events match catalogue items.
      id: p._id.toString(),
      title,
      description: (stripHtml(p.description) || title).slice(0, 5000),
      availability: inStock ? 'in stock' : 'out of stock',
      condition: 'new',
      price: money(onSale ? compareAt : price),
      sale_price: onSale ? money(price) : '',
      link: `https://${store.primaryHost}/products/${encodeURIComponent(p.handle)}`,
      image_link: images[0],
      additional_image_link: images.slice(1, 10).join(','),
      brand: store.name.slice(0, 100),
      inventory: variants.length ? String(stock) : '',
    });
  }
  return { rows, issues, total: products.length };
}

function csvCell(v: string): string {
  return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

export function feedCsv(rows: FeedRow[]): string {
  return [FEED_COLUMNS.join(','), ...rows.map((r) => FEED_COLUMNS.map((c) => csvCell(r[c] ?? '')).join(','))].join('\n');
}

// -----------------------------------------------------------------------------
// Sync

/** Asks Meta to fetch the feed now (in addition to its hourly schedule). */
export async function requestFeedUpload(storeId: ObjectId, req?: Request): Promise<void> {
  const doc = await getCatalogDoc(storeId);
  const token = connectionToken(doc);
  const feedId = doc.connection?.feedId;
  if (!token || !feedId) return;
  const col = getDb().collection<MetaCatalogDoc>('meta_catalog');
  try {
    await graph('POST', `/${feedId}/uploads`, token, { url: feedUrlFor(doc, req) });
    await col.updateOne({ storeId }, { $set: { lastUploadAt: new Date(), lastUploadError: null } });
  } catch (err) {
    await col.updateOne({ storeId }, { $set: { lastUploadError: (err as Error).message } });
    throw err;
  }
}

// Product edits come in bursts (editing several fields, bulk imports), so a
// refresh is requested 2 minutes after the last change rather than per save.
const pending = new Map<string, NodeJS.Timeout>();

export function scheduleCatalogSync(storeId: ObjectId): void {
  if (!metaAppConfigured()) return;
  const key = storeId.toString();
  clearTimeout(pending.get(key));
  pending.set(
    key,
    setTimeout(() => {
      pending.delete(key);
      requestFeedUpload(storeId).catch((err) => console.error('[metaCatalog] scheduled sync failed:', (err as Error).message));
    }, 2 * 60 * 1000),
  );
}
