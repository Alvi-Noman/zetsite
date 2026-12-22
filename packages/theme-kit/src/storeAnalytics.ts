// The store's visit tracker, for the admin's Analytics and Marketing pages
// (server half: services/api-service/src/utils/analytics.ts).
//
// It sends a few tiny events: a page view, an add to cart, reaching checkout.
// No cookies and nothing personal: a random visitor id kept in localStorage,
// a visit id that ends after 30 minutes without a page view, and on the
// visit's first page where it came from (referrer, utm tags, ad click ids).
// Orders carry the visit id, so a sale can be credited to its channel.

const VISIT_KEY = 'zs_visit';
const VISITOR_KEY = 'zs_did';
const VISIT_GAP_MS = 30 * 60_000;
const BOT = /bot|crawl|spider|slurp|lighthouse|pagespeed|headless|facebookexternalhit|preview/i;

interface Visit {
  id: string;
  at: number;
}

let slug: string | null = null;
let lastViewPath: string | null = null;
const sentOnce = new Set<string>();

function randomId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** The same id the fraud checks use for a device (checkoutProtection.ts). */
function visitorId(): string | null {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id || !/^[A-Za-z0-9-]{8,64}$/.test(id)) {
      id = randomId();
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

function readVisit(): Visit | null {
  try {
    const visit = JSON.parse(localStorage.getItem(VISIT_KEY) ?? 'null') as Visit | null;
    return visit && typeof visit.id === 'string' && Date.now() - visit.at < VISIT_GAP_MS ? visit : null;
  } catch {
    return null;
  }
}

function saveVisit(visit: Visit) {
  try {
    localStorage.setItem(VISIT_KEY, JSON.stringify(visit));
  } catch {
    /* private mode: the visit just isn't kept across pages */
  }
}

/** Robots, the admin's previews and pages shown inside the admin aren't visits. */
function skip(): boolean {
  if (typeof window === 'undefined') return true;
  const nav = navigator as Navigator & { webdriver?: boolean };
  return Boolean(nav.webdriver) || BOT.test(nav.userAgent) || window.top !== window || new URLSearchParams(window.location.search).has('preview');
}

function send(body: Record<string, unknown>) {
  if (!slug) return;
  try {
    void fetch(`/api/v1/storefront/${slug}/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => {});
  } catch {
    /* analytics never gets in the shopper's way */
  }
}

function landingDetails() {
  const params = new URLSearchParams(window.location.search);
  const utm: Record<string, string> = {};
  for (const key of ['source', 'medium', 'campaign', 'content', 'term']) {
    const value = params.get(`utm_${key}`);
    if (value) utm[key] = value;
  }
  return {
    referrer: document.referrer || null,
    utm,
    clickIds: ['fbclid', 'gclid', 'ttclid'].filter((k) => params.has(k)),
  };
}

/** Counts a page view; call on load and on every page change. Starts a visit when there's none. */
export function trackStorePageView(storeSlug: string): void {
  if (!storeSlug || skip()) return;
  slug = storeSlug;
  const path = window.location.pathname;
  if (path === lastViewPath) return;
  lastViewPath = path;
  const visitor = visitorId();
  if (!visitor) return;
  const existing = readVisit();
  const visit = { id: existing?.id ?? randomId(), at: Date.now() };
  saveVisit(visit);
  if (!existing) sentOnce.clear();
  send({
    type: 'view',
    sessionId: visit.id,
    visitorId: visitor,
    path,
    // Where it came from only matters on the visit's first page.
    ...(existing ? {} : landingDetails()),
  });
}

/** An add to cart or reaching checkout; each is sent once per visit. */
export function trackStoreEvent(type: 'cart' | 'checkout'): void {
  if (!slug || skip()) return;
  const visit = readVisit();
  const visitor = visitorId();
  if (!visit || !visitor || sentOnce.has(type)) return;
  sentOnce.add(type);
  saveVisit({ ...visit, at: Date.now() });
  send({ type, sessionId: visit.id, visitorId: visitor, path: window.location.pathname });
}

/** The visit an order comes from, sent with it so the sale is credited to its channel. */
export function analyticsOrderFields(): { analyticsSession?: string } {
  if (typeof window === 'undefined') return {};
  const visit = readVisit();
  return visit ? { analyticsSession: visit.id } : {};
}
