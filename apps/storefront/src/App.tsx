import { useEffect, useRef, useState } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { fetchStoreSlugByHost, fetchStorefrontPixelSettings, initMetaPixel, registerSelfHostedFont, releasePageData, rememberDiscountFromLink, startCheckoutProtection, trackPixelPageView, trackStorePageView } from '@zetsite/theme-kit';
import { resolveStoreSlug } from './lib/resolveSlug';
import { recordVisit } from './lib/recordVisit';
import { redirectToPrimaryHost } from './lib/primaryRedirect';
import { HomePage } from './pages/HomePage';
import { ProductPage } from './pages/ProductPage';
import { CollectionPage } from './pages/CollectionPage';
import { LandingPage } from './pages/LandingPage';
import { OrderConfirmationPage } from './pages/OrderConfirmationPage';
import { PopupRenderer } from './components/PopupRenderer';
import { StoreLayout, StoreShellProvider } from './components/StoreLayout';
import { CartPage } from './pages/CartPage';
import { CheckoutPage } from './pages/CheckoutPage';

// Inter is bundled (see main.tsx), so themes that pick Inter never fetch it
// again from Google. Here rather than in main.tsx so the server does the same.
registerSelfHostedFont('Inter', 'Inter Variable');

// Store-wide Meta Pixel — Home/Product/Collection/order-confirmation pages
// only. Landing pages inject their own pixel override directly (see
// LandingPage.tsx) since a landing page may run a different ad campaign's
// pixel than the main storefront.
function useStorePixel(storeSlug: string) {
  const location = useLocation();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (!storeSlug) return;
    let cancelled = false;
    fetchStorefrontPixelSettings(storeSlug).then((pixel) => {
      if (cancelled) return;
      if (pixel.enabled && pixel.pixelId) {
        initMetaPixel(pixel.pixelId);
        setReady(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [storeSlug]);

  // Skip the render where `ready` first flips true — initMetaPixel already
  // fired one PageView for the current path, so tracking again here would
  // double-count the initial view. Only genuine subsequent route changes
  // (SPA navigations, which don't reload the page/re-init the pixel) should
  // trigger this effect from then on.
  const isFirstReadyRender = useRef(true);
  useEffect(() => {
    if (!ready) return;
    if (isFirstReadyRender.current) {
      isFirstReadyRender.current = false;
      return;
    }
    trackPixelPageView();
  }, [ready, location.pathname]);
}

type Resolution = { status: 'ready'; slug: string } | { status: 'resolving' } | { status: 'notfound' };

// The store slug is readable straight off the hostname for a *.rootDomain
// tenant subdomain (resolveStoreSlug, synchronous). A merchant's own
// connected custom domain (e.g. shop.example.com) doesn't contain the slug
// anywhere, so that case falls back to asking the API which store owns this
// hostname — see storefrontRoutes.ts's /resolve-domain.
function useResolvedStoreSlug(initialSlug?: string): Resolution {
  const [state, setState] = useState<Resolution>(() => {
    const sync = initialSlug ?? resolveStoreSlug();
    return sync ? { status: 'ready', slug: sync } : { status: 'resolving' };
  });

  useEffect(() => {
    if (state.status !== 'resolving') return;
    let cancelled = false;
    fetchStoreSlugByHost(window.location.hostname).then((slug) => {
      if (cancelled) return;
      setState(slug ? { status: 'ready', slug } : { status: 'notfound' });
    });
    return () => {
      cancelled = true;
    };
  }, [state.status]);

  return state;
}

/**
 * `initialSlug` is set when the server already worked out which store this is
 * (see entry-server.tsx); `onLive` runs once the app responds to input.
 */
export default function App({ initialSlug, onLive }: { initialSlug?: string; onLive?: () => void }) {
  const resolution = useResolvedStoreSlug(initialSlug);
  const resolvedSlug = resolution.status === 'ready' ? resolution.slug : '';
  useEffect(() => {
    if (resolvedSlug) void redirectToPrimaryHost(resolvedSlug);
  }, [resolvedSlug]);
  useEffect(() => (resolvedSlug ? recordVisit(resolvedSlug) : undefined), [resolvedSlug]);
  // Times the order form and starts the bot check when a shopper first touches a field.
  useEffect(() => {
    if (resolvedSlug) startCheckoutProtection(resolvedSlug);
  }, [resolvedSlug]);
  useStorePixel(resolution.status === 'ready' ? resolution.slug : '');
  // A discount link (?discount=CODE) keeps its code for checkout.
  useEffect(() => rememberDiscountFromLink(), []);
  // The store's own analytics: one page view per page (theme-kit storeAnalytics.ts).
  const { pathname } = useLocation();
  useEffect(() => {
    if (resolvedSlug) trackStorePageView(resolvedSlug);
  }, [resolvedSlug, pathname]);
  // Runs after every page component's first effects: they've picked up the
  // data embedded by the server, and anything later should ask the API.
  useEffect(() => {
    releasePageData();
    onLive?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (resolution.status === 'resolving') {
    return <div className="min-h-screen flex items-center justify-center text-neutral-400">Loading…</div>;
  }

  if (resolution.status === 'notfound') {
    return (
      <div className="min-h-screen flex items-center justify-center text-center px-6 text-neutral-500">
        <p>
          No store found for this address.
          <br />
          Visit a tenant subdomain (e.g. <code>acme.zetsite.com</code>) to view a storefront.
        </p>
      </div>
    );
  }

  const storeSlug = resolution.slug;

  return (
    <StoreShellProvider storeSlug={storeSlug}>
      <Routes>
        <Route path="/" element={<HomePage storeSlug={storeSlug} />} />
        <Route
          path="/products/:handle"
          element={
            <StoreLayout storeSlug={storeSlug}>
              <ProductPage storeSlug={storeSlug} />
            </StoreLayout>
          }
        />
        <Route
          path="/collections/:handle"
          element={
            <StoreLayout storeSlug={storeSlug}>
              <CollectionPage storeSlug={storeSlug} />
            </StoreLayout>
          }
        />
        <Route
          path="/cart"
          element={
            <StoreLayout storeSlug={storeSlug} codedPage="cart">
              {/* Dark text: stays readable whatever the theme's page colour. */}
              <div className="bg-white">
                <CartPage storeSlug={storeSlug} />
              </div>
            </StoreLayout>
          }
        />
        <Route path="/checkout" element={<CheckoutPage storeSlug={storeSlug} />} />
        <Route path="/pages/:handle" element={<LandingPage storeSlug={storeSlug} />} />
        <Route path="/order-confirmed/:orderId" element={<div className="min-h-screen bg-white"><OrderConfirmationPage storeSlug={storeSlug} /></div>} />
      </Routes>
      <PopupRenderer storeSlug={storeSlug} />
    </StoreShellProvider>
  );
}
