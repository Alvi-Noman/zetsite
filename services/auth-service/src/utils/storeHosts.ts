// A store's addresses, Shopify-style: every store always keeps its
// platform-provided default domain (<subdomain>.<rootDomain>, like
// <store>.myshopify.com) and may pick one connected custom domain as its
// primary — the address every other one redirects to.
import type { getDb } from './db.js';

type Db = ReturnType<typeof getDb>;

/** Hostnames a store can never take as its subdomain. */
const RESERVED_SUBDOMAINS = new Set([
  'www', 'app', 'api', 'admin', 'dashboard', 'mail', 'email', 'smtp', 'imap', 'pop', 'ftp', 'cdn', 'static', 'assets',
  'img', 'images', 'media', 'files', 'uploads', 'help', 'support', 'docs', 'blog', 'status', 'billing', 'account',
  'accounts', 'login', 'signup', 'auth', 'oauth', 'checkout', 'pay', 'payments', 'store', 'stores', 'shop', 'shops',
  'partners', 'developers', 'dev', 'staging', 'test', 'demo', 'preview', 'internal', 'root', 'zetsite', 'zetsales',
]);

/** Platform root domain (e.g. zetsite.com); empty in local dev. */
export function rootDomain(): string {
  return (process.env.SITE_ROOT_DOMAIN || '').trim().toLowerCase();
}

/** Root used to *display* addresses — falls back to the product domain locally. */
export function displayRoot(): string {
  return rootDomain() || 'zetsite.com';
}

export function defaultHost(slug: string): string {
  return `${slug}.${displayRoot()}`;
}

/** Where a store should be visited: its primary custom domain, else its default domain. */
export function primaryHost(store: { slug: string; primaryDomain?: string | null }): string {
  return store.primaryDomain || defaultHost(store.slug);
}

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
}

/** Null when valid, else a merchant-facing reason. */
export function subdomainProblem(sub: string): string | null {
  if (sub.length < 3) return 'Use at least 3 characters';
  if (sub.length > 40) return 'Use 40 characters or fewer';
  if (!/^[a-z0-9-]+$/.test(sub)) return 'Use only lowercase letters, numbers and hyphens';
  if (sub.startsWith('-') || sub.endsWith('-') || sub.includes('--')) return 'Hyphens can’t be at the start or end, or doubled';
  if (RESERVED_SUBDOMAINS.has(sub)) return 'That address is reserved';
  return null;
}

/** A store by its current subdomain or one it used before (old links keep working). */
export async function findStoreBySubdomain(db: Db, slug: string) {
  return (await db.collection('stores').findOne({ slug })) ?? (await db.collection('stores').findOne({ previousSlugs: slug }));
}

export async function isSubdomainTaken(db: Db, slug: string, exceptStoreId?: unknown): Promise<boolean> {
  const owner = await findStoreBySubdomain(db, slug);
  if (!owner) return false;
  return !exceptStoreId || String(owner._id) !== String(exceptStoreId);
}

/** First free `base`, `base-2`, `base-3`… */
export async function uniqueSubdomain(db: Db, base: string): Promise<string> {
  let root = base && !subdomainProblem(base) ? base : `${base || 'store'}-shop`.replace(/^-+/, '');
  if (subdomainProblem(root)) root = 'store';
  let candidate = root;
  let n = 1;
  while (await isSubdomainTaken(db, candidate)) {
    n += 1;
    candidate = `${root}-${n}`;
  }
  return candidate;
}

export function serializeStore(store: any) {
  return {
    id: store._id.toString(),
    name: store.name,
    slug: store.slug,
    defaultDomain: defaultHost(store.slug),
    primaryDomain: store.primaryDomain ?? null,
    primaryHost: primaryHost(store),
  };
}
