// Resolves the tenant store slug for the current request, in priority order:
// 1. `?store=slug` query param / `VITE_DEV_STORE_SLUG` env var — dev escape hatch,
//    useful when real wildcard subdomains aren't wired up locally.
// 2. `<slug>.<rootDomain>` hostname (prod: zetsite.com, dev: *.localhost).
// The rendering server passes the request's host and query string in.
export function resolveStoreSlug(hostname = window.location.hostname, search = window.location.search): string | null {
  const params = new URLSearchParams(search);
  const queryStore = params.get('store');
  if (queryStore) return queryStore;

  const devStore = import.meta.env.VITE_DEV_STORE_SLUG as string | undefined;
  if (devStore) return devStore;

  const rootDomain = (import.meta.env.VITE_SITE_ROOT_DOMAIN as string | undefined) || 'zetsite.com';

  if (hostname.endsWith(`.${rootDomain}`)) {
    const slug = hostname.slice(0, -(rootDomain.length + 1));
    return slug || null;
  }

  if (hostname.endsWith('.localhost')) {
    return hostname.slice(0, -'.localhost'.length) || null;
  }

  return null;
}
