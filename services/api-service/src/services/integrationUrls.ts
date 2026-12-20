// Pictures are saved as paths on this site ("/api/uploads/…") and products only
// know their handle. A connected integration (zetsales) lives on another site,
// so what it's sent carries full addresses, and what it sends back has ours
// turned into paths again.
import { fetchStoreInfo } from '../utils/metaCatalog.js';

const CACHE_TTL_MS = 60_000;

export interface PublicUrls {
  name: string;
  /** The live store, such as https://shop.example.com */
  store: string;
  /** Where uploaded files are served. */
  files: string;
}

const cache = new Map<string, { urls: PublicUrls; expiresAt: number }>();

/** Throws when the store's address can't be looked up, so the caller tries again rather than send half. */
export async function publicUrls(storeId: string): Promise<PublicUrls> {
  const cached = cache.get(storeId);
  if (cached && cached.expiresAt > Date.now()) return cached.urls;
  const info = await fetchStoreInfo(storeId);
  if (!info?.primaryHost) throw new Error('Store address lookup failed');
  const store = `https://${info.primaryHost}`;
  const urls = { name: info.name, store, files: (process.env.PUBLIC_APP_URL ?? '').replace(/\/+$/, '') || store };
  cache.set(storeId, { urls, expiresAt: Date.now() + CACHE_TTL_MS });
  return urls;
}

function mapStrings(value: any, change: (text: string) => string): any {
  if (typeof value === 'string') return change(value);
  if (Array.isArray(value)) return value.map((v) => mapStrings(v, change));
  // Dates and ids are left as they are; only plain objects are walked.
  if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, mapStrings(v, change)]));
  }
  return value;
}

/** Full addresses for every picture, also the ones inside a description. */
export function withFullUrls<T>(value: T, urls: PublicUrls): T {
  return mapStrings(value, (s) =>
    s.startsWith('/api/uploads/') ? urls.files + s : s.replace(/(\bsrc=["'])(\/api\/uploads\/)/g, `$1${urls.files}$2`),
  );
}

export function withProductUrl<T extends { handle?: string }>(product: T, urls: PublicUrls): T & { url: string | null } {
  return { ...withFullUrls(product, urls), url: product.handle ? `${urls.store}/products/${encodeURIComponent(product.handle)}` : null };
}

/** The reverse. File names are content hashes, so the same name is the same file whatever address it came with. */
export function withLocalUrls<T>(value: T): T {
  return mapStrings(value, (s) => s.replace(/https?:\/\/[^/\s"']+(\/api\/uploads\/[0-9a-f]{64}[-.])/g, '$1'));
}
