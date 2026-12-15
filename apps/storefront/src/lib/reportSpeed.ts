let started = false;

/**
 * Reports how long this homepage took to show its main content (Largest
 * Contentful Paint), so the merchant's admin can show their store's real
 * speed. One number per visit, sent as the shopper leaves; nothing about the
 * shopper is included.
 *
 * Only for visits that started on the homepage: after in-app navigation the
 * browser's figure still belongs to whichever page was opened first.
 */
export function reportHomepageSpeed(storeSlug: string) {
  if (started) return;
  started = true;

  const nav = performance.getEntriesByType('navigation')[0] as (PerformanceNavigationTiming & { activationStart?: number }) | undefined;
  if (!nav || new URL(nav.name).pathname !== '/') return;
  // Opened in a background tab: the clock ran while nobody was looking.
  if (document.visibilityState === 'hidden') return;
  if (!('PerformanceObserver' in window) || !PerformanceObserver.supportedEntryTypes?.includes('largest-contentful-paint')) return;

  let lcp = 0;
  const observer = new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) lcp = entry.startTime;
  });
  observer.observe({ type: 'largest-contentful-paint', buffered: true });

  const send = () => {
    if (document.visibilityState !== 'hidden') return;
    document.removeEventListener('visibilitychange', send);
    for (const entry of observer.takeRecords()) lcp = entry.startTime;
    observer.disconnect();
    // A prerendered page starts its clock before the shopper asks for it.
    const ms = Math.round(lcp - (nav.activationStart ?? 0));
    if (lcp <= 0 || ms < 20) return;
    navigator.sendBeacon(
      `/api/v1/storefront/${storeSlug}/speed`,
      new Blob([JSON.stringify({ ms })], { type: 'application/json' }),
    );
  };
  document.addEventListener('visibilitychange', send);
}
