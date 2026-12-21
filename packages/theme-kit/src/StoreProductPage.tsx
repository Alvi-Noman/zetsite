import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import type { ProductTemplateProps } from './types.js';
import {
  createIdempotencyKey,
  fetchStorefrontCheckoutSettings, peekStorefrontCheckoutSettings,
  fetchStorefrontProduct,
  peekStorefrontProduct,
  fetchStorefrontProducts,
  fetchStorefrontShippingSettings, peekStorefrontShippingSettings,
  sendStorefrontPixelEvent,
  type CheckoutSettings,
  type ShippingSettings,
  type StorefrontProduct,
} from './api.js';
import { currentPageUrl } from './pageData.js';
import { trackPixelViewContent } from './metaPixel.js';
import { ResponsiveImage } from './ResponsiveImage.js';
import { addToCart, formatMoney, QuantityStepper, storeHref } from './cart.js';
import { toShopItem, type ShopItem } from './shop/card.js';

/**
 * Industry-standard product page shared by every theme. Themes pass a skin
 * (button/accent/heading classes) so each keeps its look. Covers: media
 * gallery with thumbnails, variant images and zoom; compare-at pricing with
 * savings; option buttons with sold-out states; stock messaging; quantity;
 * Add to cart + Buy it now; delivery estimate from the store's real shipping
 * zones; description/delivery/payment accordions; share; related and
 * recently viewed products; a sticky buy bar; Product JSON-LD for SEO; and
 * the Meta ViewContent event.
 */

/** Wording of the product page, so a theme can put it in Bangla. `{n}` is replaced by a number or amount. */
export interface ProductPageLabels {
  home: string;
  save: string;
  deliveryNote: string;
  option: string;
  soldOut: string;
  soldOutNote: string;
  lowStock: string;
  inStock: string;
  addToCart: string;
  buyNow: string;
  /** Four short promises under the buttons. */
  perks: string[];
  description: string;
  noDescription: string;
  delivery: string;
  free: string;
  payment: string;
  paymentText: string;
  share: string;
  copied: string;
  related: string;
  recent: string;
  missing: string;
  continueShopping: string;
}

const PRODUCT_LABELS: ProductPageLabels = {
  home: 'Home',
  save: 'Save {n}',
  deliveryNote: 'Delivery charge calculated at checkout.',
  option: 'Option',
  soldOut: 'Sold out',
  soldOutNote: 'Sold out — this option is currently unavailable.',
  lowStock: 'Only {n} left — order soon',
  inStock: 'In stock, ready to ship',
  addToCart: 'Add to cart',
  buyNow: 'Buy it now',
  perks: ['🚚 Nationwide delivery', '💵 Cash on delivery', '🔒 Secure checkout', '💬 Real human support'],
  description: 'Description',
  noDescription: 'No description yet.',
  delivery: 'Delivery',
  free: 'Free',
  payment: 'Payment',
  paymentText: 'Pay with cash when your order arrives — no advance payment needed.',
  share: 'Share this product',
  copied: 'Link copied ✓',
  related: 'You may also like',
  recent: 'Recently viewed',
  missing: 'This product isn’t available',
  continueShopping: 'Continue shopping',
};

export interface StoreProductSkin {
  labels?: Partial<ProductPageLabels>;
  /** Put "Buy it now" first, above add to cart, and in the sticky bar. */
  orderFirst?: boolean;
  /** Price classes (default: plain dark text). */
  priceClass?: string;
  /** A theme's own card for related products. */
  Card?: ComponentType<{ item: ShopItem; storeSlug: string }>;

  /** Primary CTA (Add to cart). Full class string incl. hover/disabled. */
  primaryButton: string;
  /** Secondary CTA (Buy it now). */
  secondaryButton: string;
  /** Classes for the selected option button. */
  selectedOption: string;
  /** Text-colour class used for accents (sale badge, links). */
  accentText: string;
  titleClass: string;
  headingClass: string;
  /** Classes for media frames (rounding / borders). */
  frameClass: string;
}

const RECENT_KEY = (slug: string) => `zs-recent:${slug}`;

function rememberRecentlyViewed(storeSlug: string, productId: string) {
  try {
    const ids: string[] = JSON.parse(localStorage.getItem(RECENT_KEY(storeSlug)) ?? '[]');
    const next = [productId, ...ids.filter((id) => id !== productId)].slice(0, 12);
    localStorage.setItem(RECENT_KEY(storeSlug), JSON.stringify(next));
    return ids.filter((id) => id !== productId);
  } catch {
    return [];
  }
}

function productJsonLd(product: StorefrontProduct, price: number | undefined, url: string) {
  const inStock = product.variants.length === 0 || product.variants.some((v) => v.available > 0);
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    image: product.media.filter((m) => m.type?.startsWith('image') ?? true).map((m) => m.url),
    description: product.description?.replace(/<[^>]+>/g, ' ').trim().slice(0, 5000) || undefined,
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: 'BDT',
      price: price ?? 0,
      availability: inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
    },
  }).replace(/</g, '\\u003c');
}

/** Start on the first in-stock option rather than a sold-out one. */
function firstAvailableVariant(product: StorefrontProduct | null | undefined): number {
  return Math.max(0, product?.variants.findIndex((v) => v.available > 0) ?? 0);
}

function imagesOf(product: StorefrontProduct | null | undefined) {
  return (product?.media ?? []).filter((m) => !m.type || m.type.startsWith('image'));
}

function Accordion({ title, children, defaultOpen = false }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  return (
    <details className="group border-b border-neutral-200" open={defaultOpen}>
      <summary className="flex cursor-pointer list-none items-center justify-between py-4 text-sm font-medium text-neutral-900">
        {title}
        <span className="text-lg text-neutral-400 transition-transform group-open:rotate-45">+</span>
      </summary>
      <div className="pb-5 text-sm leading-relaxed text-neutral-600">{children}</div>
    </details>
  );
}

function ProductCard({ product, currency, frameClass }: { product: StorefrontProduct; currency: string; frameClass: string }) {
  const img = product.media?.[0]?.url;
  const onSale = product.compareAtPrice != null && product.price != null && product.compareAtPrice > product.price;
  return (
    <a href={storeHref(`/products/${product.handle}`)} className="group block">
      <div className={`relative aspect-[4/5] overflow-hidden bg-neutral-100 ${frameClass}`}>
        {img ? <ResponsiveImage src={img} alt={product.title} sizes="(max-width: 640px) 50vw, 300px" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" /> : null}
        {onSale ? <span className="absolute left-2 top-2 rounded bg-white px-2 py-0.5 text-[11px] font-semibold text-neutral-900">Sale</span> : null}
      </div>
      <p className="mt-3 text-sm font-medium text-neutral-900">{product.title}</p>
      {product.price != null ? (
        <p className="text-sm text-neutral-600">
          {formatMoney(product.price, currency)}
          {onSale ? <span className="ml-2 text-neutral-400 line-through">{formatMoney(product.compareAtPrice!, currency)}</span> : null}
        </p>
      ) : null}
    </a>
  );
}

export function createStoreProductTemplate(skin: StoreProductSkin) {
  const t = { ...PRODUCT_LABELS, ...skin.labels };
  return function ProductTemplate({ storeSlug, handle }: ProductTemplateProps) {
    const [product, setProduct] = useState<StorefrontProduct | null | undefined>(() => peekStorefrontProduct(storeSlug, handle));
    const [allProducts, setAllProducts] = useState<StorefrontProduct[]>([]);
    const [checkout, setCheckout] = useState<CheckoutSettings | null>(() => peekStorefrontCheckoutSettings(storeSlug));
    const [shipping, setShipping] = useState<ShippingSettings | null>(() => peekStorefrontShippingSettings(storeSlug));
    const [variantIndex, setVariantIndex] = useState(() => firstAvailableVariant(product));
    const [quantity, setQuantity] = useState(1);
    const [mediaIndex, setMediaIndex] = useState(() => {
      const image = product?.variants?.[firstAvailableVariant(product)]?.image;
      return image ? Math.max(0, imagesOf(product).findIndex((m) => m.url === image)) : 0;
    });
    const [zoomOpen, setZoomOpen] = useState(false);
    const [recentIds, setRecentIds] = useState<string[]>([]);
    const [stickyVisible, setStickyVisible] = useState(false);
    const [copied, setCopied] = useState(false);
    const buyBoxRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
      let cancelled = false;
      setProduct(peekStorefrontProduct(storeSlug, handle));
      fetchStorefrontProduct(storeSlug, handle).then((p) => {
        if (cancelled) return;
        setProduct(p);
        if (p) {
          setVariantIndex(firstAvailableVariant(p));
          setRecentIds(rememberRecentlyViewed(storeSlug, p.id));
          document.title = p.title;
        }
      });
      fetchStorefrontProducts(storeSlug).then((ps) => !cancelled && setAllProducts(ps));
      fetchStorefrontCheckoutSettings(storeSlug).then((c) => !cancelled && setCheckout(c));
      fetchStorefrontShippingSettings(storeSlug).then((s) => !cancelled && setShipping(s));
      return () => {
        cancelled = true;
      };
    }, [storeSlug, handle]);

    // Meta ViewContent (browser pixel + server CAPI share an event id for dedupe).
    useEffect(() => {
      if (!product) return;
      const eventId = createIdempotencyKey();
      const value = product.variants[0]?.price ?? product.price ?? 0;
      trackPixelViewContent(eventId, product.id, value, 'BDT');
      sendStorefrontPixelEvent(storeSlug, { eventName: 'ViewContent', eventId, contentIds: [product.id], value, numItems: 1 });
    }, [storeSlug, product]);

    useEffect(() => {
      const node = buyBoxRef.current;
      if (!node) return;
      const observer = new IntersectionObserver(([entry]) => setStickyVisible(!entry.isIntersecting && entry.boundingClientRect.top < 0), { threshold: 0 });
      observer.observe(node);
      return () => observer.disconnect();
    }, [product]);

    const variant = product?.variants?.[variantIndex];
    const images = useMemo(() => imagesOf(product), [product]);

    // Switching option shows that option's image, when it has one.
    useEffect(() => {
      if (!variant?.image) return;
      const i = images.findIndex((m) => m.url === variant.image);
      if (i >= 0) setMediaIndex(i);
    }, [variant, images]);

    const related = useMemo(() => {
      if (!product) return [];
      const others = allProducts.filter((p) => p.id !== product.id);
      const same = others.filter((p) => p.collections.some((c) => product.collections.includes(c)));
      return (same.length ? same : others).slice(0, 4);
    }, [allProducts, product]);
    const recent = useMemo(
      () => recentIds.map((id) => allProducts.find((p) => p.id === id)).filter((p): p is StorefrontProduct => !!p).slice(0, 4),
      [recentIds, allProducts],
    );

    if (product === undefined) {
      return (
        <div className="mx-auto grid max-w-6xl gap-10 px-6 py-10 md:grid-cols-2">
          <div className={`aspect-square animate-pulse bg-neutral-100 ${skin.frameClass}`} />
          <div className="space-y-4">
            <div className="h-8 w-2/3 animate-pulse rounded bg-neutral-100" />
            <div className="h-6 w-1/4 animate-pulse rounded bg-neutral-100" />
            <div className="h-12 w-full animate-pulse rounded bg-neutral-100" />
          </div>
        </div>
      );
    }
    if (product === null) {
      return (
        <div className="px-6 py-24 text-center">
          <p className="text-lg font-medium text-neutral-900">{t.missing}</p>
          <a href={storeHref('/')} className={`mt-3 inline-block text-sm underline ${skin.accentText}`}>
            {t.continueShopping}
          </a>
        </div>
      );
    }

    const currency = checkout?.currency || '৳';
    const hasVariants = product.variants.length > 0;
    const price = variant?.price ?? product.price ?? 0;
    const compareAt = product.compareAtPrice != null && product.compareAtPrice > price ? product.compareAtPrice : null;
    const savingsPct = compareAt ? Math.round(((compareAt - price) / compareAt) * 100) : 0;
    const available = hasVariants ? (variant?.available ?? 0) : Infinity;
    const soldOut = hasVariants && available <= 0;
    const lowStock = hasVariants && available > 0 && available <= 5;
    const maxQty = hasVariants ? available : null;
    const mainImage = images[mediaIndex]?.url ?? images[0]?.url;
    const shippingOptions = shipping?.options ?? [];
    const pageUrl = currentPageUrl();
    const card = (p: StorefrontProduct) =>
      skin.Card ? <skin.Card key={p.id} item={toShopItem(p)} storeSlug={storeSlug} /> : <ProductCard key={p.id} product={p} currency={currency} frameClass={skin.frameClass} />;

    function lineForCart() {
      return {
        productId: product!.id,
        handle: product!.handle,
        title: product!.title,
        image: variant?.image ?? images[0]?.url ?? null,
        variantIndex: hasVariants ? variantIndex : null,
        variantLabel: variant?.label ?? null,
        unitPrice: price,
        compareAtPrice: compareAt,
        quantity,
        maxQuantity: maxQty,
      };
    }

    function handleAddToCart() {
      if (soldOut) return;
      addToCart(storeSlug, lineForCart());
    }

    function handleBuyNow() {
      if (soldOut) return;
      // Buy it now skips the cart: checkout with just this item, leaving the cart untouched.
      const buy = `${product!.id}:${hasVariants ? variantIndex : '-'}:${quantity}`;
      window.location.href = storeHref(`/checkout?buy=${encodeURIComponent(buy)}`);
    }

    async function share() {
      try {
        if (navigator.share) await navigator.share({ title: product!.title, url: pageUrl });
        else {
          await navigator.clipboard.writeText(pageUrl);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }
      } catch {
        /* user cancelled */
      }
    }

    return (
      <div className="pb-24">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: productJsonLd(product, price, pageUrl) }} />

        <nav aria-label="Breadcrumb" className="mx-auto max-w-6xl px-6 pt-6 text-xs text-neutral-500">
          <a href={storeHref('/')} className="hover:text-neutral-900">
            {t.home}
          </a>
          <span className="mx-1.5">/</span>
          <span className="text-neutral-900">{product.title}</span>
        </nav>

        <div className="mx-auto grid max-w-6xl gap-10 px-6 py-8 md:grid-cols-[1.15fr_1fr] lg:gap-16">
          {/* Media gallery */}
          <div className="md:sticky md:top-6 md:self-start">
            <button
              type="button"
              onClick={() => mainImage && setZoomOpen(true)}
              className={`relative block aspect-square w-full cursor-zoom-in overflow-hidden bg-neutral-100 ${skin.frameClass}`}
              aria-label="Zoom image"
            >
              {mainImage ? <ResponsiveImage src={mainImage} alt={product.title} className="h-full w-full object-cover" priority /> : null}
              {compareAt ? (
                <span className="absolute left-3 top-3 rounded bg-white px-2.5 py-1 text-xs font-semibold text-neutral-900 shadow-sm">−{savingsPct}%</span>
              ) : null}
              {soldOut ? <span className="absolute right-3 top-3 rounded bg-neutral-900 px-2.5 py-1 text-xs font-semibold text-white">{t.soldOut}</span> : null}
            </button>
            {images.length > 1 ? (
              <div className="mt-3 grid grid-cols-5 gap-2">
                {images.map((m, i) => (
                  <button
                    key={m.url}
                    type="button"
                    aria-label={`Show image ${i + 1}`}
                    onClick={() => setMediaIndex(i)}
                    className={`aspect-square overflow-hidden bg-neutral-100 ${skin.frameClass} ring-2 ring-offset-1 transition ${
                      i === mediaIndex ? 'ring-neutral-900' : 'ring-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <ResponsiveImage src={m.url} alt="" sizes="(max-width: 640px) 20vw, 120px" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          {/* Buy box */}
          <div>
            <h1 className={skin.titleClass}>{product.title}</h1>
            <div className="mt-3 flex flex-wrap items-baseline gap-3">
              <span className={skin.priceClass ?? 'text-2xl font-semibold text-neutral-900'}>{formatMoney(price, currency)}</span>
              {compareAt ? (
                <>
                  <span className="text-lg text-neutral-400 line-through">{formatMoney(compareAt, currency)}</span>
                  <span className={`text-sm font-semibold ${skin.accentText}`}>{t.save.replace('{n}', formatMoney(compareAt - price, currency))}</span>
                </>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-neutral-500">{t.deliveryNote}</p>

            {hasVariants && product.variants.length > 1 ? (
              <fieldset className="mt-6">
                <legend className="mb-2 text-sm font-medium text-neutral-900">
                  {product.options?.length ? product.options.map((o) => o.name).join(' / ') : t.option}: <span className="font-normal text-neutral-600">{variant?.label}</span>
                </legend>
                <div className="flex flex-wrap gap-2">
                  {product.variants.map((v, i) => {
                    const out = v.available <= 0;
                    return (
                      <button
                        key={i}
                        type="button"
                        aria-pressed={i === variantIndex}
                        onClick={() => {
                          setVariantIndex(i);
                          setQuantity(1);
                        }}
                        className={`min-w-[3rem] rounded-md border px-4 py-2 text-sm transition-colors ${
                          i === variantIndex ? skin.selectedOption : 'border-neutral-300 text-neutral-800 hover:border-neutral-900'
                        } ${out ? 'text-neutral-400 line-through decoration-1' : ''}`}
                      >
                        {v.label}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ) : null}

            <div className="mt-5 text-sm">
              {soldOut ? (
                <p className="font-medium text-red-600">{t.soldOutNote}</p>
              ) : lowStock ? (
                <p className="flex items-center gap-2 font-medium text-amber-700">
                  <span className="h-2 w-2 rounded-full bg-amber-500" /> {t.lowStock.replace('{n}', String(available))}
                </p>
              ) : (
                <p className="flex items-center gap-2 text-neutral-600">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" /> {t.inStock}
                </p>
              )}
            </div>

            <div ref={buyBoxRef} className="mt-6 space-y-3">
              <div className="flex gap-3">
                <QuantityStepper value={quantity} max={maxQty} onChange={(q) => setQuantity(Math.max(1, Math.min(q, maxQty ?? 99, 99)))} />
                <button type="button" disabled={soldOut} onClick={skin.orderFirst ? handleBuyNow : handleAddToCart} className={`flex-1 ${skin.primaryButton}`}>
                  {soldOut ? t.soldOut : skin.orderFirst ? t.buyNow : t.addToCart}
                </button>
              </div>
              {!soldOut ? (
                <button type="button" onClick={skin.orderFirst ? handleAddToCart : handleBuyNow} className={`w-full ${skin.secondaryButton}`}>
                  {skin.orderFirst ? t.addToCart : t.buyNow}
                </button>
              ) : null}
            </div>

            <ul className="mt-6 grid grid-cols-2 gap-3 text-xs text-neutral-600">
              {t.perks.map((perk) => (
                <li key={perk} className="flex items-center gap-2 rounded-md bg-neutral-50 px-3 py-2.5">
                  {perk}
                </li>
              ))}
            </ul>

            <div className="mt-8 border-t border-neutral-200">
              <Accordion title={t.description} defaultOpen>
                {product.description ? (
                  <div className="prose prose-sm prose-neutral max-w-none" dangerouslySetInnerHTML={{ __html: product.description }} />
                ) : (
                  <p>{t.noDescription}</p>
                )}
              </Accordion>
              {shippingOptions.length ? (
                <Accordion title={t.delivery}>
                  <ul className="space-y-1.5">
                    {shippingOptions.map((o) => (
                      <li key={o.label} className="flex justify-between gap-4">
                        <span>{o.label}</span>
                        <span className="font-medium text-neutral-900">{o.cost > 0 ? formatMoney(o.cost, currency) : t.free}</span>
                      </li>
                    ))}
                  </ul>
                </Accordion>
              ) : null}
              <Accordion title={t.payment}>
                {t.paymentText}
              </Accordion>
            </div>

            <button type="button" onClick={share} className="mt-5 text-sm text-neutral-600 underline-offset-2 hover:text-neutral-900 hover:underline">
              {copied ? t.copied : t.share}
            </button>
          </div>
        </div>

        {related.length > 0 ? (
          <section className="mx-auto max-w-6xl border-t border-neutral-200 px-6 py-14">
            <h2 className={`mb-8 ${skin.headingClass}`}>{t.related}</h2>
            <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
              {related.map(card)}
            </div>
          </section>
        ) : null}

        {recent.length > 0 ? (
          <section className="mx-auto max-w-6xl px-6 pb-14">
            <h2 className={`mb-8 ${skin.headingClass}`}>{t.recent}</h2>
            <div className="grid grid-cols-2 gap-6 md:grid-cols-4">
              {recent.map(card)}
            </div>
          </section>
        ) : null}

        {/* Sticky buy bar once the main buttons scroll out of view */}
        <div
          className={`fixed inset-x-0 bottom-0 z-40 border-t border-neutral-200 bg-white/95 px-4 py-3 shadow-[0_-8px_24px_rgba(0,0,0,0.08)] backdrop-blur transition-transform duration-300 ${
            stickyVisible ? 'translate-y-0' : 'translate-y-full'
          }`}
        >
          <div className="mx-auto flex max-w-6xl items-center gap-4">
            {mainImage ? <ResponsiveImage src={mainImage} alt="" sizes="48px" className={`hidden h-12 w-12 object-cover sm:block ${skin.frameClass}`} /> : null}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-neutral-900">{product.title}</p>
              <p className="text-sm text-neutral-600">
                {formatMoney(price, currency)}
                {variant?.label && product.variants.length > 1 ? ` · ${variant.label}` : ''}
              </p>
            </div>
            <button type="button" disabled={soldOut} onClick={skin.orderFirst ? handleBuyNow : handleAddToCart} className={`shrink-0 ${skin.primaryButton}`}>
              {soldOut ? t.soldOut : skin.orderFirst ? t.buyNow : t.addToCart}
            </button>
          </div>
        </div>

        {zoomOpen && mainImage ? (
          <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/90 p-4" role="dialog" aria-modal="true" aria-label="Image zoom" onClick={() => setZoomOpen(false)}>
            <img src={mainImage} alt={product.title} className="max-h-full max-w-full object-contain" />
            <button type="button" aria-label="Close" className="absolute right-4 top-4 text-3xl leading-none text-white">
              ×
            </button>
          </div>
        ) : null}
      </div>
    );
  };
}
