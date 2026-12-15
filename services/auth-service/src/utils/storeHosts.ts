// A store's addresses, Shopify-style: every store always keeps its
// platform-provided default domain (<subdomain>.<rootDomain>, like
// <store>.myshopify.com) and may pick one connected custom domain as its
// primary — the address every other one redirects to.
import type { getDb } from './db.js';

type Db = ReturnType<typeof getDb>;

/**
 * Names a store can never take as its subdomain: addresses the platform uses
 * or may need, and ones that would let a store pass itself off as zetsite.
 */
const RESERVED_SUBDOMAINS = new Set(
  `
  www www1 www2 web app apps api apis admin admins administrator dashboard panel cpanel webmail console control portal
  manage manager internal intranet staff team employee employees owner root system sysadmin superuser superadmin host
  hostmaster webmaster postmaster abuse noreply

  login logout signin signup signout register auth oauth sso account accounts user users profile password reset verify
  verification identity id session sessions security secure safe trust

  pay payment payments billing invoice invoices checkout cart order orders refund refunds wallet bank finance
  subscription subscriptions plans pricing

  mail email smtp imap pop pop3 mx exchange autodiscover autoconfig newsletter notifications notify
  ns ns1 ns2 ns3 ns4 dns ftp sftp ssh vpn proxy gateway server servers cloud edge origin localhost local

  cdn static assets asset img image images media video videos files file upload uploads download downloads storage
  backup backups db database mongo redis cache queue worker webhook webhooks callback

  dev develop developer developers development staging stage test testing tests qa sandbox beta alpha demo preview prod
  production live git github docs documentation graphql rest sdk

  help helpdesk support contact feedback status health monitor monitoring metrics analytics stats logs log

  blog news press about careers jobs legal terms privacy policy policies compliance community forum forums events learn
  academy guide guides partner partners affiliate affiliates agency investors enterprise marketing marketplace

  store stores shop shops theme themes template templates domain domains hosting website websites site sites builder
  editor official shopify facebook instagram whatsapp google meta bkash nagad
  `
    .trim()
    .split(/\s+/),
);

/** Our own brands can't appear anywhere in a store's address (zetsite-support, my-zetsales...). */
const PROTECTED_BRANDS = ['zetsite', 'zetsales'];

function isReserved(sub: string): boolean {
  // "log-in" reads the same as "login".
  const plain = sub.replace(/-/g, '');
  return RESERVED_SUBDOMAINS.has(plain) || PROTECTED_BRANDS.some((brand) => plain.includes(brand));
}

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
  if (isReserved(sub)) return 'That address is reserved';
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
  if (subdomainProblem(root)) root = 'my-store';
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
