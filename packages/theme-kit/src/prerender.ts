// The storefront asks the browser to prerender pages a shopper is about to
// open (Speculation Rules, see apps/storefront/index.html), so the next page
// appears instantly. A prerendered page runs its JavaScript before anyone
// sees it, and may never be seen at all. Anything that counts a visit (ad
// pixels, analytics, view tracking) must wait until the page is really shown.

export function isPrerendering(): boolean {
  return typeof document !== 'undefined' && (document as Document & { prerendering?: boolean }).prerendering === true;
}

/**
 * Runs `fn` now, or once a prerendered page is actually shown. Returns a
 * function that cancels the pending run, or runs the cleanup `fn` returned.
 */
export function whenActivated(fn: () => void | (() => void)): () => void {
  if (!isPrerendering()) {
    const cleanup = fn();
    return () => {
      if (typeof cleanup === 'function') cleanup();
    };
  }
  let cancelled = false;
  let cleanup: void | (() => void);
  const onActivate = () => {
    if (!cancelled) cleanup = fn();
  };
  document.addEventListener('prerenderingchange', onActivate, { once: true });
  return () => {
    cancelled = true;
    document.removeEventListener('prerenderingchange', onActivate);
    if (typeof cleanup === 'function') cleanup();
  };
}
