// Shopify-style "redirect all traffic to the primary domain": a store is
// reachable at its default subdomain, any old subdomain, and every connected
// custom domain (plus its www/apex twin), but visitors always end up on the
// one primary address so links, SEO and cookies stay on a single host.
import type { StoreSummary } from '@zetsite/shared';

export function isLocalHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.localhost');
}

export async function redirectToPrimaryHost(slug: string): Promise<void> {
  const { hostname, pathname, search, hash } = window.location;
  // Local dev and the explicit ?store= escape hatch never redirect.
  if (isLocalHost(hostname) || new URLSearchParams(search).has('store')) return;
  try {
    const res = await fetch(`/api/v1/storefront/${encodeURIComponent(slug)}/store`);
    if (!res.ok) return;
    const data = (await res.json()) as { store?: StoreSummary };
    const target = data.store?.primaryHost?.toLowerCase();
    if (!target || target === hostname.toLowerCase()) return;
    window.location.replace(`https://${target}${pathname}${search}${hash}`);
  } catch {
    // Best effort: the current address still serves the store.
  }
}
