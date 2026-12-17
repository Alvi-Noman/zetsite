import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  renderSections,
  mergeGlobalSettings,
  ThemeDesignStyles,
  THEME_SCOPE_CLASS,
  fetchStorefrontProduct,
  sendStorefrontPixelEvent,
  trackPixelAddToCart,
  initMetaPixel,
  setCurrentLandingPage,
  whenActivated,
  currentSearch,
  createIdempotencyKey,
  type StorefrontProduct,
} from '@zetsite/theme-kit';
import { LANDING_PAGE_THEME_RENDERERS } from '@zetsite/shared/landingThemes';
import { fetchLandingPage, fetchLandingPagePreview, peekLandingPage, trackLandingPageEvent, type PublishedLandingPage } from '../lib/api';
import { useThemeById } from '../hooks/useThemeById';
import { importedPageOf } from '../lib/importedPage';
import { ImportedPage } from '../components/ImportedPage';

// Meta's pixel/CAPI value+currency fields want an ISO 4217 code, not a
// display symbol — this storefront only ever prices in Taka today.
const PIXEL_CURRENCY = 'BDT';

// Single-page landing funnels have no literal cart, so AddToCart fires on
// the "Order now"/"Buy now" CTA click that scrolls the shopper down to the
// order form — every landing theme's buy buttons link to "#order" (see
// OrderForm.tsx's `<section id="order">` across every theme package). This
// is the industry-standard substitute for a real add-to-cart action in
// single-page funnels.
function useAddToCartOnOrderCta(storeSlug: string, page: PublishedLandingPage | null | undefined) {
  const firedRef = useRef(false);
  const productRef = useRef<StorefrontProduct | null>(null);
  const pendingClickRef = useRef(false);

  function fireAddToCart() {
    const product = productRef.current;
    if (firedRef.current || !product) return;
    firedRef.current = true;
    const eventId = createIdempotencyKey();
    const value = product.price ?? 0;
    trackPixelAddToCart(eventId, product.id, value, PIXEL_CURRENCY);
    sendStorefrontPixelEvent(storeSlug, {
      eventName: 'AddToCart',
      eventId,
      contentIds: [product.id],
      value,
      numItems: 1,
    });
  }

  useEffect(() => {
    if (!page) return;
    // Theme order forms are `orderForm`; template-built pages use `lpOrder`.
    const orderSection = page.sections.find((s) => s.type === 'orderForm' || s.type === 'lpOrder' || s.type === 'importedPage');
    const productId = orderSection?.settings?.productId;
    if (typeof productId !== 'string' || !productId) return;
    let cancelled = false;
    fetchStorefrontProduct(storeSlug, productId).then((p) => {
      if (cancelled || !p) return;
      productRef.current = p;
      // A shopper who clicked the CTA before the product finished loading
      // still gets counted once it resolves, instead of the click being lost.
      if (pendingClickRef.current) fireAddToCart();
    });
    return () => {
      cancelled = true;
    };
  }, [storeSlug, page]);

  useEffect(() => {
    if (!page) return;
    function handleClick(e: MouseEvent) {
      const anchor = (e.target as HTMLElement)?.closest('a');
      if (!anchor?.getAttribute('href')?.includes('#order')) return;
      pendingClickRef.current = true;
      fireAddToCart();
    }
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, [page]);
}

/** `returning: false` applies only what the server can know (the ad link), not the shopper's visit history. */
function applyContentOverrides(page: PublishedLandingPage, { returning = true } = {}): PublishedLandingPage {
  const params = new URLSearchParams(currentSearch());
  const utmSource = params.get('utm_source');
  let heroHeadingOverride: string | undefined;

  if (utmSource) {
    const match = page.audienceVariants.find((v) => v.utmSource.toLowerCase() === utmSource.toLowerCase());
    if (match?.heroHeading) heroHeadingOverride = match.heroHeading;
  }

  if (returning && !heroHeadingOverride && page.returningVisitorHeading) {
    try {
      const key = `zetsite_visited_${page.slug}`;
      if (localStorage.getItem(key)) heroHeadingOverride = page.returningVisitorHeading;
      localStorage.setItem(key, '1');
    } catch {
      /* localStorage unavailable — skip returning-visitor detection */
    }
  }

  if (!heroHeadingOverride) return page;

  let applied = false;
  const sections = page.sections.map((s) => {
    if (applied || (s.type !== 'hero' && s.type !== 'heroSlideshow')) return s;
    const blocks = (s.blocks ?? []).map((b) => {
      if (applied || b.type !== 'heading') return b;
      applied = true;
      return { ...b, settings: { ...b.settings, text: heroHeadingOverride } };
    });
    return { ...s, blocks };
  });

  return { ...page, sections };
}

function injectHead(page: PublishedLandingPage) {
  document.title = page.seo.metaTitle || page.title;

  const setMeta = (attr: 'name' | 'property', key: string, content: string) => {
    if (!content) return;
    let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"][data-zetsite-lp]`);
    if (!tag) {
      tag = document.createElement('meta');
      tag.setAttribute(attr, key);
      tag.setAttribute('data-zetsite-lp', '1');
      document.head.appendChild(tag);
    }
    tag.setAttribute('content', content);
  };

  setMeta('name', 'description', page.seo.metaDescription);
  setMeta('property', 'og:title', page.seo.metaTitle || page.title);
  setMeta('property', 'og:description', page.seo.metaDescription);
  if (page.seo.ogImage) setMeta('property', 'og:image', page.seo.ogImage);
  setMeta('name', 'twitter:card', page.seo.ogImage ? 'summary_large_image' : 'summary');
  setMeta('name', 'twitter:title', page.seo.metaTitle || page.title);
  setMeta('name', 'twitter:description', page.seo.metaDescription);
  if (page.seo.noindex) setMeta('name', 'robots', 'noindex, nofollow');

  if (page.seo.canonicalUrl) {
    let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"][data-zetsite-lp]');
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      link.setAttribute('data-zetsite-lp', '1');
      document.head.appendChild(link);
    }
    link.href = page.seo.canonicalUrl;
  }

  const scripts: HTMLElement[] = [];
  if (page.pixels.googleAnalyticsId) {
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtag/js?id=${page.pixels.googleAnalyticsId}`;
    s.setAttribute('data-zetsite-lp', '1');
    document.head.appendChild(s);
    const inline = document.createElement('script');
    inline.setAttribute('data-zetsite-lp', '1');
    inline.textContent = `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${page.pixels.googleAnalyticsId}');`;
    document.head.appendChild(inline);
    scripts.push(s, inline);
  }
  if (page.pixels.facebookPixelId) {
    // Through the shared pixel module (not a separate inline snippet), so
    // this page's pixel also receives AddToCart / InitiateCheckout /
    // Purchase, and can't race the store-wide pixel's loader.
    initMetaPixel(page.pixels.facebookPixelId);
  }
  if (page.pixels.tiktokPixelId) {
    const inline = document.createElement('script');
    inline.setAttribute('data-zetsite-lp', '1');
    inline.textContent = `!function(w,d,t){w.TiktokAnalyticsObject=t;var ttq=w[t]=w[t]||[];ttq.methods=["page","track","identify"];ttq.setAndDefer=function(t,e){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};for(var i=0;i<ttq.methods.length;i++)ttq.setAndDefer(ttq,ttq.methods[i]);ttq.load=function(e){var n="https://analytics.tiktok.com/i18n/pixel/events.js";ttq._i=ttq._i||{},ttq._i[e]=[],ttq._t=ttq._t||{},ttq._t[e]=+new Date,ttq._o=ttq._o||{},ttq._o[e]={};var o=d.createElement("script");o.type="text/javascript",o.async=!0,o.src=n+"?sdkid="+e+"&lib="+t;var a=d.getElementsByTagName("script")[0];a.parentNode.insertBefore(o,a)};ttq.load('${page.pixels.tiktokPixelId}');ttq.page();}(window,document,'ttq');`;
    document.head.appendChild(inline);
    scripts.push(inline);
  }

  let headCodeContainer: HTMLElement | null = null;
  if (page.headCode) {
    headCodeContainer = document.createElement('div');
    headCodeContainer.setAttribute('data-zetsite-lp', '1');
    headCodeContainer.style.display = 'none';
    headCodeContainer.innerHTML = page.headCode;
    document.head.appendChild(headCodeContainer);
  }

  return () => {
    document.head.querySelectorAll('[data-zetsite-lp]').forEach((el) => el.remove());
  };
}

export function LandingPage({ storeSlug }: { storeSlug: string }) {
  const { handle } = useParams<{ handle: string }>();
  const navigate = useNavigate();
  // What the server rendered, when it rendered this page.
  const [embedded] = useState(() => peekLandingPage(storeSlug, handle));
  const [embeddedHandle] = useState(handle);
  const [page, setPage] = useState<PublishedLandingPage | null | undefined>(
    () => embedded && applyContentOverrides(embedded, { returning: false }),
  );
  const [passwordRequired, setPasswordRequired] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [passwordError, setPasswordError] = useState(false);
  const tracked = useRef(false);
  const imported = page ? importedPageOf(page.sections) : null;
  const theme = useThemeById(page && !imported ? LANDING_PAGE_THEME_RENDERERS[page.themeId] : undefined);
  useAddToCartOnOrderCta(storeSlug, page);

  // Orders and tracking calls made while this page is on screen carry its id
  // (sale attribution + Conversions API events to this page's own pixel).
  const pageId = page?.id ?? null;
  useEffect(() => {
    setCurrentLandingPage(pageId);
    return () => setCurrentLandingPage(null);
  }, [pageId]);

  async function load(password?: string) {
    if (!handle) return;
    const params = new URLSearchParams(window.location.search);
    const previewToken = params.get('preview');

    if (previewToken) {
      const result = await fetchLandingPagePreview(storeSlug, handle, previewToken);
      setPage(result);
      return;
    }

    const result = await fetchLandingPage(storeSlug, handle, password);
    if (result.kind === 'ok') {
      setPasswordRequired(false);
      setPage(applyContentOverrides(result.page));
    } else if (result.kind === 'password-required') {
      setPasswordRequired(true);
      setPasswordError(!!password);
      setPage(null);
    } else {
      if (result.unavailableRedirect) {
        navigate('/', { replace: true });
        return;
      }
      setPage(null);
    }
  }

  useEffect(() => {
    if (embedded && embeddedHandle === handle) {
      // Already on screen; only a returning visitor's headline is left to apply.
      if (embedded.returningVisitorHeading) setPage(applyContentOverrides(embedded));
      return;
    }
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeSlug, handle]);

  useEffect(() => {
    if (!page) return;
    // Pixels, analytics and the view count wait until a prerendered page is really shown.
    return whenActivated(() => {
      const cleanup = injectHead(page);
      if (!tracked.current) {
        tracked.current = true;
        trackLandingPageEvent(storeSlug, page.id, 'view');
      }
      return cleanup;
    });
    // By id: swapping in a personalised headline must not load the pixels a second time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageId, storeSlug]);

  useEffect(() => {
    if (!page) return;
    function handleClick(e: MouseEvent) {
      // The first element in the path: an imported page's order form is in a shadow root, which hides it from e.target.
      const target = (e.composedPath()[0] as HTMLElement)?.closest?.('a,button');
      if (target) trackLandingPageEvent(storeSlug, page!.id, 'conversion');
    }
    document.addEventListener('click', handleClick);
    return () => document.removeEventListener('click', handleClick);
  }, [page, storeSlug]);

  if (page === undefined) {
    return <div className="px-6 py-24 text-center text-neutral-400">Loading…</div>;
  }

  if (passwordRequired) {
    return (
      <div className="mx-auto flex max-w-sm flex-col items-center gap-4 px-6 py-24 text-center">
        <p className="text-sm text-neutral-600">This page is password-protected.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            load(passwordInput);
          }}
          className="flex w-full flex-col gap-2"
        >
          <input
            type="password"
            value={passwordInput}
            onChange={(e) => setPasswordInput(e.target.value)}
            placeholder="Password"
            className="w-full rounded-md border border-neutral-300 px-3 py-2 text-sm"
          />
          {passwordError ? <p className="text-xs text-red-600">Incorrect password.</p> : null}
          <button type="submit" className="rounded-md bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-800">
            Continue
          </button>
        </form>
      </div>
    );
  }

  if (page === null) {
    return <div className="px-6 py-24 text-center text-neutral-400">This page isn&apos;t available.</div>;
  }

  if (imported) return <ImportedPage key={page.id} page={imported} storeSlug={storeSlug} />;

  if (!theme) {
    return <div className="px-6 py-24 text-center text-neutral-400">Loading…</div>;
  }

  return (
    <div className={THEME_SCOPE_CLASS} style={{ display: 'contents' }}>
      <ThemeDesignStyles settings={mergeGlobalSettings(theme.defaultGlobalSettings, page.globalSettings)} paintPage />
      {renderSections(page.sections, theme, storeSlug, { ignoreSchedule: !!new URLSearchParams(currentSearch()).get('preview') })}
    </div>
  );
}
