import { analyticsOrderFields } from './storeAnalytics.js';
import { checkoutProtectionFields } from './checkoutProtection.js';
import { peekPageData } from './pageData.js';
import type { PageMeta, PageSection } from '@zetsite/shared';

export interface StorefrontVariant {
  label: string;
  values: string[];
  price?: number;
  sku?: string;
  available: number;
  image?: string | null;
}

export interface StorefrontProduct {
  id: string;
  title: string;
  handle: string;
  description: string;
  media: { url: string; type: string; name?: string }[];
  price?: number;
  compareAtPrice?: number;
  /** Option names (e.g. Size, Colour) — variant labels are built from these. */
  options?: { name: string; values: string[] }[];
  variants: StorefrontVariant[];
  /** Stock of a product without options; null or missing when it isn't counted (no limit). */
  available?: number | null;
  collections: string[];
}

/** How many of a product without options can be ordered; null when there's no limit. */
export const simpleStock = (p: StorefrontProduct): number | null =>
  p.variants.length === 0 && typeof p.available === 'number' ? p.available : null;

/** Nothing of it can be ordered: every option is out, or, without options, its counted stock is. */
export const productSoldOut = (p: StorefrontProduct): boolean =>
  p.variants.length > 0 ? !p.variants.some((v) => v.available > 0) : (simpleStock(p) ?? 1) <= 0;

export interface StorefrontCollection {
  id: string;
  name: string;
  handle: string;
  /** Cover image — the newest product's first image (list endpoint only). */
  image?: string | null;
  productCount?: number;
}

async function get<T>(path: string): Promise<T | null> {
  // Same object the first render used, so React sees no change.
  const embedded = peekPageData<T>(path);
  if (embedded !== undefined) return embedded;
  try {
    const res = await fetch(path, { credentials: 'omit' });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

// Used when the storefront is loaded from a hostname that isn't a
// `*.<rootDomain>` subdomain — i.e. a merchant's connected custom domain —
// since the store slug can't be read off an arbitrary hostname the way it
// can off a subdomain.
export async function fetchStoreSlugByHost(host: string): Promise<string | null> {
  const data = await get<{ success: boolean; slug: string }>(
    `/api/v1/storefront/resolve-domain?host=${encodeURIComponent(host)}`,
  );
  return data?.slug ?? null;
}

const limitQuery = (limit?: number) => (limit ? `?limit=${limit}` : '');
const productsPath = (storeSlug: string, limit?: number) => `/api/v1/storefront/${storeSlug}/products${limitQuery(limit)}`;
const productPath = (storeSlug: string, handle: string) => `/api/v1/storefront/${storeSlug}/products/${handle}`;
const collectionPath = (storeSlug: string, handle: string, limit?: number, page?: number) =>
  `/api/v1/storefront/${storeSlug}/collections/${handle}${limitQuery(limit)}${limit && page && page > 1 ? `&page=${page}` : ''}`;

export interface StorefrontCollectionPage {
  collection: StorefrontCollection;
  products: StorefrontProduct[];
  /** Which page of the products this is, and how many there are at this `limit`. */
  page?: number;
  pages?: number;
}

/** Newest products first; pass `limit` when only a few are shown. */
export async function fetchStorefrontProducts(storeSlug: string, limit?: number): Promise<StorefrontProduct[]> {
  const data = await get<{ success: boolean; products: StorefrontProduct[] }>(productsPath(storeSlug, limit));
  return data?.products ?? [];
}

export function peekStorefrontProducts(storeSlug: string, limit?: number): StorefrontProduct[] | undefined {
  const data = peekPageData<{ products: StorefrontProduct[] }>(productsPath(storeSlug, limit));
  return data === undefined ? undefined : (data?.products ?? []);
}

/** A collection and its products, newest first. The handle "all" is every product in the store. */
export async function fetchStorefrontCollection(
  storeSlug: string,
  handle: string,
  limit?: number,
  page?: number,
): Promise<StorefrontCollectionPage | null> {
  if (!handle) return null;
  const data = await get<StorefrontCollectionPage>(collectionPath(storeSlug, handle, limit, page));
  if (!data) return null;
  return { collection: data.collection, products: data.products, page: data.page, pages: data.pages };
}

export function peekStorefrontCollection(
  storeSlug: string,
  handle: string,
  limit?: number,
  page?: number,
): StorefrontCollectionPage | null | undefined {
  if (!handle) return null;
  return peekPageData<StorefrontCollectionPage>(collectionPath(storeSlug, handle, limit, page));
}

/** First-render state for a product grid showing a collection, or the whole store when no collection is set. */
export function peekProductGrid(storeSlug: string, collectionHandle: string | undefined, limit: number) {
  const max = limit || 8;
  if (collectionHandle) {
    const result = peekStorefrontCollection(storeSlug, collectionHandle, max);
    return { products: (result?.products ?? []).slice(0, max), collectionName: result?.collection.name ?? null };
  }
  return { products: (peekStorefrontProducts(storeSlug, max) ?? []).slice(0, max), collectionName: null };
}

export async function fetchStorefrontCollections(storeSlug: string): Promise<StorefrontCollection[]> {
  const data = await get<{ success: boolean; collections: StorefrontCollection[] }>(
    `/api/v1/storefront/${storeSlug}/collections`,
  );
  return data?.collections ?? [];
}

export function peekStorefrontCollections(storeSlug: string): StorefrontCollection[] | undefined {
  const data = peekPageData<{ collections: StorefrontCollection[] }>(`/api/v1/storefront/${storeSlug}/collections`);
  return data === undefined ? undefined : (data?.collections ?? []);
}

export interface PreviewPageResponse {
  page: string;
  sections: PageSection[];
  meta: PageMeta | null;
  themeId: string;
}

export async function fetchPreviewPage(
  storeSlug: string,
  page: string,
  token: string,
): Promise<PreviewPageResponse | null> {
  return get<PreviewPageResponse>(`/api/v1/storefront/${storeSlug}/preview/${page}?token=${encodeURIComponent(token)}`);
}

export async function fetchStorefrontThemeId(storeSlug: string): Promise<string> {
  const data = await get<{ success: boolean; themeId: string }>(`/api/v1/storefront/${storeSlug}/theme`);
  return data?.themeId ?? 'minimal';
}

export function peekStorefrontThemeId(storeSlug: string): string | undefined {
  const data = peekPageData<{ themeId: string }>(`/api/v1/storefront/${storeSlug}/theme`);
  return data === undefined ? undefined : (data?.themeId ?? 'minimal');
}

export async function fetchStorefrontProduct(
  storeSlug: string,
  handle: string,
): Promise<StorefrontProduct | null> {
  const data = await get<{ success: boolean; product: StorefrontProduct }>(productPath(storeSlug, handle));
  return data?.product ?? null;
}

export function peekStorefrontProduct(storeSlug: string, handle: string | undefined): StorefrontProduct | null | undefined {
  if (!handle) return null;
  const data = peekPageData<{ product: StorefrontProduct }>(productPath(storeSlug, handle));
  return data === undefined ? undefined : (data?.product ?? null);
}

export async function submitStorefrontForm(
  storeSlug: string,
  formName: string,
  fields: Record<string, string>,
): Promise<boolean> {
  try {
    const res = await fetch(`/api/v1/storefront/${storeSlug}/form-submissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ formName, fields }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * The one, store-wide checkout configuration every landing page's order
 * form reads from — edited once in the builder's Settings > Checkout page
 * (see checkoutSettingsRoutes.ts), never per-page or per-theme. Delivery
 * zones/rates live separately in ShippingSettings (Settings > Shipping and
 * delivery) rather than here, matching Shopify's own split.
 */
export interface CheckoutSettings {
  currency: string;
  codLabel: string;
  submitButtonText: string;
  successMessage: string;
  // Merchant-controlled — whether the order form asks for an (always
  // optional) email address at all.
  collectEmail: boolean;
}

const DEFAULT_CHECKOUT_SETTINGS: CheckoutSettings = {
  currency: '৳',
  codLabel: 'Cash on delivery',
  submitButtonText: 'Place order',
  successMessage: "Order received — we'll be in touch to confirm.",
  collectEmail: false,
};

export async function fetchStorefrontCheckoutSettings(storeSlug: string): Promise<CheckoutSettings> {
  const data = await get<{ success: boolean; settings: CheckoutSettings }>(
    `/api/v1/storefront/${storeSlug}/checkout-settings`,
  );
  return data?.settings ?? DEFAULT_CHECKOUT_SETTINGS;
}

export function peekStorefrontCheckoutSettings(storeSlug: string): CheckoutSettings | null {
  const data = peekPageData<{ settings: CheckoutSettings }>(`/api/v1/storefront/${storeSlug}/checkout-settings`);
  return data === undefined ? null : (data?.settings ?? DEFAULT_CHECKOUT_SETTINGS);
}

export interface ShippingOption {
  label: string;
  cost: number;
}

/**
 * The one, store-wide set of delivery zones/rates every checkout surface
 * reads from — edited once in the builder's Settings > Shipping and
 * delivery page (see shippingSettingsRoutes.ts). Defaults to "Inside Dhaka" /
 * "Outside Dhaka" (the two zones nearly every Bangladesh COD store prices
 * delivery by) until a merchant customizes it.
 */
export interface ShippingSettings {
  options: ShippingOption[];
}

const DEFAULT_SHIPPING_SETTINGS: ShippingSettings = {
  options: [
    { label: 'Inside Dhaka', cost: 0 },
    { label: 'Outside Dhaka', cost: 0 },
  ],
};

export async function fetchStorefrontShippingSettings(storeSlug: string): Promise<ShippingSettings> {
  const data = await get<{ success: boolean; settings: ShippingSettings }>(
    `/api/v1/storefront/${storeSlug}/shipping-settings`,
  );
  return data?.settings ?? DEFAULT_SHIPPING_SETTINGS;
}

export function peekStorefrontShippingSettings(storeSlug: string): ShippingSettings | null {
  const data = peekPageData<{ settings: ShippingSettings }>(`/api/v1/storefront/${storeSlug}/shipping-settings`);
  return data === undefined ? null : (data?.settings ?? DEFAULT_SHIPPING_SETTINGS);
}

export interface StorefrontPixelSettings {
  enabled: boolean;
  pixelId: string;
}

const DEFAULT_PIXEL_SETTINGS: StorefrontPixelSettings = { enabled: false, pixelId: '' };

// Store-wide Meta Pixel id, used by App.tsx to inject the base fbq('init')
// + PageView tag across Home/Product/Collection/order-confirmation pages
// (landing pages use their own per-page pixel override instead — see
// LandingPage.tsx). The matching server-side Conversions API access token
// never appears here — it's read directly from the database by api-service.
export async function fetchStorefrontPixelSettings(storeSlug: string): Promise<StorefrontPixelSettings> {
  const data = await get<{ success: boolean; pixel: StorefrontPixelSettings }>(
    `/api/v1/storefront/${storeSlug}/pixel-settings`,
  );
  return data?.pixel ?? DEFAULT_PIXEL_SETTINGS;
}

// Server-side leg for the two funnel events fired ahead of Purchase —
// ViewContent (product page view) and InitiateCheckout (order form
// submitted) — sent alongside the matching client-side fbq() call in
// metaPixel.ts so both dedupe into one event via the shared eventId. Fired
// without awaiting by callers; failures are swallowed by the endpoint
// itself, never surfaced to the shopper.
// The landing page currently on screen (set by the storefront's LandingPage).
// Every order form lives inside some theme section that has no idea which
// page it's on, so orders and tracking calls pick the id up from here — it's
// what attributes a sale to its landing page and routes Conversions API
// events to that page's own pixel.
let currentLandingPageId: string | null = null;

export function setCurrentLandingPage(id: string | null): void {
  currentLandingPageId = id;
}

export async function sendStorefrontPixelEvent(
  storeSlug: string,
  input: {
    eventName: 'AddToCart' | 'ViewContent' | 'InitiateCheckout';
    eventId: string;
    contentIds: string[];
    value: number;
    numItems: number;
    customerPhone?: string;
  },
): Promise<void> {
  try {
    await fetch(`/api/v1/storefront/${storeSlug}/pixel-events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...(currentLandingPageId ? { landingPageId: currentLandingPageId } : {}), ...input }),
    });
  } catch {
    /* best-effort — a dropped tracking call should never surface to the shopper */
  }
}

export interface StorefrontOrderLine {
  productId: string;
  variantIndex: number | null;
  quantity: number;
}

export interface StorefrontOrderPayload {
  /** Single-product orders (order panel / landing pages). Omit when sending `items`. */
  productId?: string;
  variantIndex?: number | null;
  landingPageId?: string | null;
  quantity?: number;
  /** Cart checkout: every line of the order. */
  items?: StorefrontOrderLine[];
  /** Optional delivery/order note from the shopper. */
  note?: string;
  name: string;
  phone: string;
  address: string;
  // Optional — unlike name/phone/address, never required to place an order.
  email?: string;
  shippingLabel: string;
  shippingCost: number;
  // Stable per-submission key so a retried request (double-click, browser
  // back/forward, flaky network) replays the original order instead of
  // creating a duplicate. Generate once per form attempt and reuse it across
  // retries of that same attempt.
  idempotencyKey: string;
  // Hidden honeypot field — must stay empty; only a bot filling every input
  // blindly would populate it.
  website?: string;
  /** A discount code the shopper applied; the server works out the amount again. */
  discountCode?: string;
}

export async function submitStorefrontOrder(
  storeSlug: string,
  payload: StorefrontOrderPayload,
): Promise<{ ok: boolean; message?: string; orderId?: string; discountError?: boolean }> {
  try {
    // Device id, form timing and the bot check token (see checkoutProtection.ts).
    const protection = await checkoutProtectionFields(storeSlug);
    // The visit it came from, so the sale is credited to its channel (storeAnalytics.ts).
    const analytics = analyticsOrderFields();
    const res = await fetch(`/api/v1/storefront/${storeSlug}/orders`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(currentLandingPageId && !payload.landingPageId ? { landingPageId: currentLandingPageId } : {}),
        ...payload,
        ...protection,
        ...analytics,
      }),
    });
    const data = await res.json().catch(() => null);
    if (res.ok) return { ok: true, orderId: data?.orderId };
    return { ok: false, message: data?.message ?? 'Could not place order', discountError: data?.discountError === true };
  } catch {
    return { ok: false, message: 'Could not place order' };
  }
}

export interface AppliedStorefrontDiscount {
  code: string;
  type: 'percentage' | 'fixed' | 'free_shipping';
  /** Taken off the order; for free shipping, the shipping cost. */
  amount: number;
  freeShipping: boolean;
}

/** Checks a discount code against the order, for checkout to show what it takes off. */
export async function checkStorefrontDiscount(
  storeSlug: string,
  input: { code: string; items: StorefrontOrderLine[]; shippingLabel?: string },
): Promise<{ ok: true; discount: AppliedStorefrontDiscount } | { ok: false; message: string }> {
  try {
    const res = await fetch(`/api/v1/storefront/${storeSlug}/discounts/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    const data = await res.json().catch(() => null);
    if (data?.ok && data.discount) return { ok: true, discount: data.discount };
    return { ok: false, message: data?.message ?? 'Couldn’t check this code. Try again.' };
  } catch {
    return { ok: false, message: 'Couldn’t check this code. Try again.' };
  }
}

const DISCOUNT_KEY = 'zs_discount';

/**
 * A discount link (`?discount=CODE`, like Shopify's): keeps the code for this
 * visit so checkout applies it. Call once when the store loads.
 */
export function rememberDiscountFromLink(): void {
  if (typeof window === 'undefined') return;
  const code = new URLSearchParams(window.location.search).get('discount');
  if (!code || !/^[A-Za-z0-9_-]{2,40}$/.test(code)) return;
  try {
    sessionStorage.setItem(DISCOUNT_KEY, code);
  } catch {
    /* private mode */
  }
}

/** The code from a discount link, or one the shopper applied earlier in this visit. */
export function savedDiscountCode(): string | null {
  try {
    return typeof window === 'undefined' ? null : sessionStorage.getItem(DISCOUNT_KEY);
  } catch {
    return null;
  }
}

export function saveDiscountCode(code: string | null): void {
  try {
    if (code) sessionStorage.setItem(DISCOUNT_KEY, code);
    else sessionStorage.removeItem(DISCOUNT_KEY);
  } catch {
    /* private mode */
  }
}

export function createIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export interface StorefrontOrderConfirmation {
  id: string;
  product: { title: string; handle: string; image: string | null };
  variantLabel: string | null;
  quantity: number;
  items: { productId?: string | null; title: string; image: string | null; variantLabel: string | null; quantity: number; unitPrice: number; lineTotal: number }[];
  note: string | null;
  customer: { name: string; phone: string; address: string; email: string | null };
  shippingLabel: string;
  shippingCost: number;
  subtotal: number;
  /** Taken off by a discount code. */
  discount?: { code: string; amount: number } | null;
  total: number;
  status: 'new' | 'confirmed' | 'shipped' | 'cancelled';
  createdAt: string;
}

export async function fetchStorefrontOrder(
  storeSlug: string,
  orderId: string,
): Promise<{ order: StorefrontOrderConfirmation; checkout: CheckoutSettings } | null> {
  const data = await get<{ success: boolean; order: StorefrontOrderConfirmation; checkout: CheckoutSettings }>(
    `/api/v1/storefront/${storeSlug}/orders/${orderId}`,
  );
  if (!data) return null;
  return { order: data.order, checkout: data.checkout };
}

export function peekStorefrontOrder(storeSlug: string, orderId: string): { order: StorefrontOrderConfirmation; checkout: CheckoutSettings } | null | undefined {
  const data = peekPageData<{ order: StorefrontOrderConfirmation; checkout: CheckoutSettings }>(`/api/v1/storefront/${storeSlug}/orders/${orderId}`);
  return data ? { order: data.order, checkout: data.checkout } : data;
}
