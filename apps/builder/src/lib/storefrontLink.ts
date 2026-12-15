// Builds a link a merchant should be sent to see their live storefront —
// either the public link a customer would actually use (real subdomain in
// production) or the working local-dev equivalent, so this never points
// somewhere nothing is listening.
//
// `path` is the storefront route (e.g. "/", "/pages/my-landing-page").
// `extraParams` are query params beyond store resolution (preview tokens,
// page name, etc) — the `store` param itself is added automatically in local
// dev and omitted in production, where the subdomain already identifies it.
// The store's primary address (custom domain or default subdomain), learned
// from the session — preferred for links so the merchant sees exactly the
// address customers use, with no redirect hop.
const primaryHosts = new Map<string, string>();

export function rememberStoreHost(slug: string, host: string | undefined) {
  if (slug && host) primaryHosts.set(slug, host);
}

export function buildStorefrontUrl(storeSlug: string, path = '/', extraParams?: Record<string, string>): string {
  if (!storeSlug) return '';
  const { hostname, protocol } = window.location;
  const isLocal = hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.localhost');
  const params = new URLSearchParams(extraParams);

  if (isLocal) {
    // No real tenant subdomains are wired up locally, so fall back to the
    // storefront app's `?store=` dev escape hatch (see resolveSlug.ts).
    // `pnpm run dev` serves the storefront from Vite on :5174; `docker
    // compose up` (a production build of this app) serves it on :3200.
    // VITE_STOREFRONT_PORT overrides both.
    params.set('store', storeSlug);
    const port = import.meta.env.VITE_STOREFRONT_PORT || (import.meta.env.DEV ? '5174' : '3200');
    return `${protocol}//${hostname}:${port}${path}?${params.toString()}`;
  }

  // Production: the builder itself is served from zetsite.com / www.zetsite.com
  // / admin.zetsite.com (see Caddyfile) — strip a leading www./admin. label to
  // recover the bare root domain, then this store's real, working public URL
  // is its own subdomain under that root.
  const rootDomain = hostname.replace(/^(www|admin|app)\./, '');
  const qs = params.toString();
  const host = primaryHosts.get(storeSlug) ?? `${storeSlug}.${rootDomain}`;
  return `https://${host}${path}${qs ? `?${qs}` : ''}`;
}
