import express, { Router, type Router as RouterType } from 'express';
import rateLimit from 'express-rate-limit';
import { ObjectId } from 'mongodb';
import bcrypt from 'bcryptjs';
import { getDb } from '../utils/db.js';
import { resolveStoreBySlug, type StoreScopedRequest } from '../middleware/storeSlugMiddleware.js';
import type { LandingPageThemeId } from '@zetsite/shared';
import { LANDING_PAGE_THEME_IDS, DEFAULT_LANDING_PAGE_THEME_ID } from '@zetsite/shared/landingThemes';
import { getCheckoutSettings } from './checkoutSettingsRoutes.js';
import { getShippingSettings, type ShippingOption } from './shippingSettingsRoutes.js';
import { getPixelSettings } from './pixelSettingsRoutes.js';
import { capiTargets, sendCapiEventToAll } from '../utils/metaCapi.js';
import { customisedGlobalSettings } from '../utils/themeSettings.js';
import { activeThemeOf } from '../utils/storeThemes.js';
import { codedPage, sanitizeCodedTheme } from '../utils/codedTheme.js';
import { dispatchIntegrationWebhook } from '../utils/integrationWebhooks.js';
import { serializeIntegrationOrder } from '../services/integrationOrder.js';
import { serializeIntegrationCheckout } from '../services/integrationCheckout.js';
import { simpleStockOf } from '../services/productService.js';
import { customerKeyFor, syncCustomerQuietly } from '../utils/customers.js';
import { recordHomepageSpeed } from '../utils/storefrontSpeed.js';
import { isRecordingFull, isRecordingOn, saveRecordingChunk } from '../utils/recordings.js';
import { claimDiscountUse, evaluateDiscount, releaseDiscountUse, type AppliedDiscount, type PricedLine } from '../utils/discounts.js';
import { attributionFor, recordSessionOrder, recordStoreEvent, validId } from '../utils/analytics.js';
import { assessOrder, getFraudSettings, invalidDetails, logBlockedAttempt, signalsFor, turnstileSiteKeyFor } from '../utils/fraud.js';


/** The store shows its coded theme (see themeRoutes.ts). */
const isCodedActive = (doc: any) => !!doc?.codedActive && !!doc?.coded?.published;
const router: RouterType = Router({ mergeParams: true });

// Per visitor IP. Generous because mobile carriers put many shoppers behind
// one shared address, and one page view makes several of these requests.
const storefrontLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 6000,
  standardHeaders: true,
  legacyHeaders: false,
});

// Tighter, dedicated limit for order placement — order spam/COD-fraud attempts
// shouldn't be able to hide inside the much larger page-view/analytics budget
// above, and legitimate page-view traffic shouldn't be able to exhaust a
// shopper's ability to check out.
const orderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
});

// Abandoned-checkout drafts autosave repeatedly as a shopper types (debounced
// client-side) plus a flush on tab-hide, so this needs a higher budget than
// order placement without being wide open.
const abandonedCheckoutLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: true,
  legacyHeaders: false,
});

// ViewContent fires once per product view and InitiateCheckout once per
// submit attempt, so real traffic stays well under this — sized close to
// storefrontLimiter's general page-view budget rather than orderLimiter's
// tight one, since these carry no fraud/spam cost the way order creation does.
const pixelEventLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
});

// One report per homepage visit; the low cap keeps one visitor from skewing a
// store's number.
const speedLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
});

// A visit being recorded sends a piece every few seconds. Counted apart from
// storefrontLimiter, so recording can never use up the requests shoppers need.
const recordingLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 3000,
  standardHeaders: true,
  legacyHeaders: false,
});

const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL ?? 'http://auth-service:4002';
const domainResolveCache = new Map<string, { slug: string | null; expiresAt: number }>();
// Short-lived on purpose: unlike the subdomain-lookup cache above, a custom
// domain can be disconnected from one store and immediately reconnected to a
// different one — a long TTL here would mean visitors briefly reaching the
// wrong tenant's storefront on that domain. This still absorbs bursty
// traffic without leaving a meaningful cross-tenant window open.
const DOMAIN_CACHE_TTL_MS = 30 * 1000;

const domainResolveLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 120,
  standardHeaders: true,
  legacyHeaders: false,
});

// The storefront app calls this once per session when it's loaded from a
// hostname that isn't a `*.<rootDomain>` subdomain — i.e. a merchant's
// connected custom domain — since the store slug can't be read off an
// arbitrary hostname the way it can off a subdomain. Registered ahead of the
// `/:slug` mount below so "resolve-domain" itself is never mistaken for a
// store slug.
router.get('/resolve-domain', domainResolveLimiter, async (req, res) => {
  const host = typeof req.query.host === 'string' ? req.query.host.toLowerCase().split(':')[0] : '';
  if (!host) {
    res.status(400).json({ success: false, message: 'host is required' });
    return;
  }

  const cached = domainResolveCache.get(host);
  if (cached && cached.expiresAt > Date.now()) {
    if (!cached.slug) {
      res.status(404).json({ success: false, message: 'No store connected to this domain' });
      return;
    }
    res.json({ success: true, slug: cached.slug });
    return;
  }

  let slug: string | null = null;
  try {
    const response = await fetch(`${AUTH_SERVICE_URL}/api/v1/auth/domains/resolve?host=${encodeURIComponent(host)}`);
    if (response.ok) {
      const data = (await response.json()) as { success: boolean; slug?: string };
      slug = data.slug ?? null;
    }
  } catch {
    slug = null;
  }

  domainResolveCache.set(host, { slug, expiresAt: Date.now() + DOMAIN_CACHE_TTL_MS });

  if (!slug) {
    res.status(404).json({ success: false, message: 'No store connected to this domain' });
    return;
  }
  res.json({ success: true, slug });
});

// Recordings of shoppers' visits (utils/recordings.ts). Before the line below
// on purpose: see recordingLimiter.
router.get('/:slug/recordings', recordingLimiter, resolveStoreBySlug, async (req: StoreScopedRequest, res) => {
  const storeId = new ObjectId(req.store!.id);
  const on = (await isRecordingOn(getDb(), storeId)) && !(await isRecordingFull(getDb(), storeId));
  res.setHeader('Cache-Control', 'no-store');
  res.json({ on });
});
router.post(
  '/:slug/recordings/:id',
  recordingLimiter,
  resolveStoreBySlug,
  express.raw({ type: 'application/octet-stream', limit: '1mb' }),
  async (req: StoreScopedRequest, res) => {
    const result = await saveRecordingChunk(getDb(), new ObjectId(req.store!.id), req.params.id, req.body, req.get('user-agent') ?? '');
    res.status(result === 'saved' ? 204 : result === 'stop' ? 410 : 400).end();
  },
);

// The store's visit tracker (utils/analytics.ts): a few small events per page.
// Counted apart from storefrontLimiter, so analytics can never use up the
// requests shoppers need.
const analyticsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1500,
  standardHeaders: true,
  legacyHeaders: false,
});
router.post('/:slug/events', analyticsLimiter, resolveStoreBySlug, async (req: StoreScopedRequest, res) => {
  const { type, sessionId, visitorId } = req.body ?? {};
  if (!['view', 'cart', 'checkout'].includes(type) || !validId(sessionId) || !validId(visitorId)) {
    res.status(400).end();
    return;
  }
  try {
    await recordStoreEvent(getDb(), new ObjectId(req.store!.id), {
      type,
      sessionId,
      visitorId,
      body: req.body,
      userAgent: req.get('user-agent') ?? '',
      host: req.hostname,
    });
  } catch (error) {
    console.error('Store event failed:', error);
  }
  res.status(204).end();
});

router.use('/:slug', storefrontLimiter, resolveStoreBySlug);

// The store's addresses, for the storefront to redirect any secondary address
// (old subdomain, default subdomain once a custom domain is primary, www/apex
// twin) to the primary one — Shopify's "redirect all traffic to primary".
router.get('/:slug/store', (req: StoreScopedRequest, res) => {
  res.set('Cache-Control', 'public, max-age=60');
  res.json({ success: true, store: req.store });
});

// Published content only changes on publish, so a short cache absorbs
// repeat/rapid page loads (re-navigation, bot crawls) without ever serving
// anything more than 30s stale — no invalidation logic needed on publish.
function setPublicCache(res: import('express').Response) {
  res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=300');
}

// Mirrors exactly what serializeProductSummary reads, so Mongo can trim
// fields server-side instead of fetching full documents just to discard most
// of each one in JS.
const PRODUCT_SUMMARY_PROJECTION = {
  title: 1,
  handle: 1,
  description: 1,
  media: 1,
  price: 1,
  compareAtPrice: 1,
  options: 1,
  variants: 1,
  available: 1,
  collections: 1,
} as const;

const PRODUCT_LIST_LIMIT = 200;

/** `?limit=N`, so a section showing 4 products doesn't download 200. */
function productListLimit(req: StoreScopedRequest): number {
  const limit = Math.floor(Number(req.query.limit));
  return limit >= 1 ? Math.min(limit, PRODUCT_LIST_LIMIT) : PRODUCT_LIST_LIMIT;
}

/** Newest first. Imported products share a createdAt, so _id keeps the order the same from page to page. */
const NEWEST_FIRST = { createdAt: -1, _id: -1 } as const;

// Sent with sendBeacon as the shopper leaves the homepage, hence POST and no body back.
router.post('/:slug/speed', speedLimiter, async (req: StoreScopedRequest, res) => {
  const ok = await recordHomepageSpeed(getDb(), new ObjectId(req.store!.id), req.body?.ms);
  res.status(ok ? 204 : 400).end();
});

function serializeProductSummary(product: any) {
  return {
    id: product._id.toString(),
    title: product.title,
    handle: product.handle ?? '',
    description: product.description ?? '',
    media: product.media ?? [],
    price: product.price,
    compareAtPrice: product.compareAtPrice,
    options: Array.isArray(product.options) ? product.options.map((o: any) => ({ name: o.name, values: o.values ?? [] })) : [],
    variants: product.variants ?? [],
    // Stock of a product without options; null when it isn't counted (no limit).
    available: simpleStockOf(product),
    collections: product.collections ?? [],
  };
}

router.get('/:slug/page/:page', async (req: StoreScopedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.store!.id);
  const [doc, themeDoc] = await Promise.all([
    db.collection('pages').findOne({ storeId, page: req.params.page }),
    db.collection('store_themes').findOne({ storeId }),
  ]);

  // A coded theme draws the homepage itself, published sections or not.
  const coded = req.params.page === 'home' && isCodedActive(themeDoc);
  if (!coded && (!doc || !doc.published?.sections)) {
    res.status(404).json({ success: false, message: 'Page not published' });
    return;
  }

  const activeThemeId = activeThemeOf(themeDoc);

  setPublicCache(res);
  res.json({
    success: true,
    page: req.params.page,
    sections: doc?.published?.sections ?? [],
    meta: doc?.meta ?? null,
    publishedAt: doc?.published?.publishedAt ?? null,
    themeId: activeThemeId,
    ...(coded ? { coded: true } : {}),
    globalSettings: customisedGlobalSettings(themeDoc?.globalSettings?.[activeThemeId]),
    store: req.store,
  });
});

// Staging preview: returns DRAFT sections (not yet published) gated by the
// per-store share token from GET /api/v1/pages/preview-token, so a work-in-
// progress page can be reviewed at a real URL before going live.
router.get('/:slug/preview/:page', async (req: StoreScopedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.store!.id);
  const token = typeof req.query.token === 'string' ? req.query.token : '';

  const themeDoc = await db.collection('store_themes').findOne({ storeId });
  if (!token || !themeDoc?.previewToken || token !== themeDoc.previewToken) {
    res.status(403).json({ success: false, message: 'Invalid preview token' });
    return;
  }

  const doc = await db.collection('pages').findOne({ storeId, page: req.params.page });
  const activeThemeId = activeThemeOf(themeDoc);

  res.json({
    success: true,
    page: req.params.page,
    sections: doc?.draft?.sections ?? [],
    meta: doc?.meta ?? null,
    themeId: activeThemeId,
    globalSettings: customisedGlobalSettings(themeDoc?.globalSettings?.[activeThemeId]),
    store: req.store,
  });
});

router.post('/:slug/form-submissions', async (req: StoreScopedRequest, res) => {
  const { formName, fields } = req.body ?? {};
  if (typeof formName !== 'string' || !formName.trim() || !fields || typeof fields !== 'object') {
    res.status(400).json({ success: false, message: 'formName and fields are required' });
    return;
  }

  const cleanFields: Record<string, string> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (typeof value === 'string') cleanFields[key.slice(0, 100)] = value.slice(0, 2000);
  }

  const db = getDb();
  await db.collection('form_submissions').insertOne({
    storeId: new ObjectId(req.store!.id),
    formName: formName.trim().slice(0, 100),
    fields: cleanFields,
    createdAt: new Date(),
  });

  res.status(201).json({ success: true });
});

// Public order-submit endpoint for the 'orderForm' section (theme-advertorial
// and beyond) — auth-free, store-scoped by :slug, same pattern as
// /form-submissions above, but writes to a dedicated `orders` collection
// with structured quantity/price/status fields instead of a generic field
// blob, so a real admin Orders list (orderRoutes.ts) can be built on top.
const MAX_TEXT_LEN = 200;
const MAX_QUANTITY = 999;
const MAX_IDEMPOTENCY_KEY_LEN = 100;

function matchShippingOption(options: ShippingOption[], label: unknown): ShippingOption | null {
  if (typeof label !== 'string' || !label.trim()) return null;
  const needle = label.trim().toLowerCase();
  return options.find((o) => o.label.toLowerCase() === needle) ?? null;
}

const MAX_LINE_ITEMS = 50;

interface LineInput {
  productId: string;
  variantIndex: unknown;
  quantity: number;
}

interface ResolvedLine {
  product: any;
  variantIndex: number | null;
  variant: any;
  quantity: number;
  unitPrice: number;
  /** Stock was taken off the product itself (one without options that counts its stock). */
  tookProductStock?: boolean;
}

/**
 * Normalises the request into line items. Cart checkouts send `items`;
 * the single-product order panel / landing-page order form send the legacy
 * top-level productId/variantIndex/quantity, which becomes a one-line order.
 */
function parseLineInputs(body: any): LineInput[] | string {
  const raw = Array.isArray(body?.items) ? body.items : [{ productId: body?.productId, variantIndex: body?.variantIndex, quantity: body?.quantity }];
  if (raw.length === 0) return 'Your cart is empty';
  if (raw.length > MAX_LINE_ITEMS) return 'Too many items in one order';
  const lines: LineInput[] = [];
  for (const item of raw) {
    if (!item || typeof item.productId !== 'string' || !ObjectId.isValid(item.productId)) return 'Invalid productId';
    const qty = Number(item.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QUANTITY) return 'Invalid quantity';
    lines.push({ productId: item.productId, variantIndex: item.variantIndex, quantity: qty });
  }
  return lines;
}

/** An order came out of this checkout, so it's no longer an abandoned one. */
async function clearDraft(db: ReturnType<typeof getDb>, storeId: ObjectId, key: string) {
  const draft = await db.collection('abandoned_checkouts').findOneAndDelete({ storeId, key });
  if (draft) dispatchIntegrationWebhook(storeId, 'checkouts/delete', { id: draft._id.toString() });
}

/** Gives back stock reserved for earlier lines when a later line (or the insert) fails. */
async function releaseStock(db: ReturnType<typeof getDb>, storeId: ObjectId, reserved: ResolvedLine[]) {
  for (const line of reserved) {
    if (line.variantIndex === null) {
      if (line.tookProductStock) {
        await db.collection('products').updateOne({ _id: line.product._id, storeId }, { $inc: { available: line.quantity } });
      }
      continue;
    }
    await db
      .collection('products')
      .updateOne({ _id: line.product._id, storeId }, { $inc: { [`variants.${line.variantIndex}.available`]: line.quantity } });
  }
}

// What the storefront's checkout needs to protect itself: the Cloudflare
// Turnstile site key, or null when the store turned the bot check off or this
// server has no keys. Fetched once, when a shopper first touches a form.
router.get('/:slug/checkout-protection', async (req: StoreScopedRequest, res) => {
  const settings = await getFraudSettings(new ObjectId(req.store!.id));
  res.set('Cache-Control', 'public, max-age=300');
  res.json({ success: true, turnstileSiteKey: turnstileSiteKeyFor(settings) });
});

/** The order's lines as the discount rules read them. */
function pricedLines(lines: ResolvedLine[]): PricedLine[] {
  return lines.map((l) => ({
    productId: l.product._id.toString(),
    collections: (l.product.collections ?? []).map(String),
    quantity: l.quantity,
    lineTotal: l.unitPrice * l.quantity,
  }));
}

// Few tries per shopper, so codes can't be guessed by trying many.
const discountLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many tries. Wait a few minutes and try again.' },
});

// Checks a discount code against the cart, so checkout can show what it takes
// off. The order route works it out again when the order is placed.
router.post('/:slug/discounts/check', discountLimiter, async (req: StoreScopedRequest, res) => {
  const parsed = parseLineInputs(req.body);
  if (typeof parsed === 'string') {
    res.status(400).json({ success: false, message: parsed });
    return;
  }
  const db = getDb();
  const storeId = new ObjectId(req.store!.id);
  const products = await db
    .collection('products')
    .find({ _id: { $in: [...new Set(parsed.map((l) => l.productId))].map((id) => new ObjectId(id)) }, storeId })
    .toArray();
  const byId = new Map(products.map((p) => [p._id.toString(), p]));
  const lines: PricedLine[] = [];
  for (const input of parsed) {
    const product = byId.get(input.productId);
    if (!product) continue;
    const variant = Array.isArray(product.variants) ? product.variants[Number(input.variantIndex)] : null;
    const unitPrice = typeof variant?.price === 'number' ? variant.price : typeof product.price === 'number' ? product.price : 0;
    lines.push({ productId: input.productId, collections: (product.collections ?? []).map(String), quantity: input.quantity, lineTotal: unitPrice * input.quantity });
  }
  const shippingSettings = await getShippingSettings(storeId);
  const shipping = matchShippingOption(shippingSettings.options, req.body?.shippingLabel) ?? shippingSettings.options[0];
  const result = await evaluateDiscount(db, storeId, req.body?.code, {
    lines,
    shippingCost: shipping?.cost ?? 0,
    currency: (await getCheckoutSettings(storeId)).currency,
  });
  if (!result.ok) {
    res.json({ success: true, ok: false, message: result.message });
    return;
  }
  const { code, type, amount, freeShipping } = result.discount;
  res.json({ success: true, ok: true, discount: { code, type, amount, freeShipping } });
});

router.post('/:slug/orders', orderLimiter, async (req: StoreScopedRequest, res) => {
  const {
    landingPageId,
    name,
    phone,
    address,
    email,
    shippingLabel,
    note,
    idempotencyKey,
    // Honeypot: a hidden field real shoppers never see or fill in. Any bot
    // that blindly fills every input on the page trips it; the request is
    // accepted (so the bot doesn't learn it was rejected) but never persisted.
    website,
    // The visit this order came from (utils/analytics.ts), for the Marketing page.
    analyticsSession,
    discountCode,
  } = req.body ?? {};

  const parsed = parseLineInputs(req.body);
  if (typeof parsed === 'string') {
    res.status(400).json({ success: false, message: parsed });
    return;
  }
  const cleanName = typeof name === 'string' ? name.trim().slice(0, MAX_TEXT_LEN) : '';
  const cleanPhone = typeof phone === 'string' ? phone.trim().slice(0, MAX_TEXT_LEN) : '';
  const cleanAddress = typeof address === 'string' ? address.trim().slice(0, 2000) : '';
  // Email is optional — unlike name/phone/address it's never required to place an order.
  const cleanEmail = typeof email === 'string' ? email.trim().slice(0, MAX_TEXT_LEN) : '';
  const cleanNote = typeof note === 'string' ? note.trim().slice(0, 1000) : '';
  if (!cleanName || !cleanPhone || !cleanAddress) {
    res.status(400).json({ success: false, message: 'name, phone and address are required' });
    return;
  }
  const invalid = invalidDetails({ name: cleanName, phone: cleanPhone, email: cleanEmail });
  if (invalid) {
    res.status(400).json({ success: false, message: invalid });
    return;
  }
  const cleanIdempotencyKey =
    typeof idempotencyKey === 'string' && idempotencyKey.trim() ? idempotencyKey.trim().slice(0, MAX_IDEMPOTENCY_KEY_LEN) : null;

  const db = getDb();
  const storeId = new ObjectId(req.store!.id);

  if (typeof website === 'string' && website.trim()) {
    // Silently "succeed" so the bot has no signal to adapt on.
    void logBlockedAttempt(db, storeId, {
      name: cleanName,
      phone: cleanPhone,
      total: 0,
      reason: 'Bot filled the hidden field',
      signals: signalsFor(req, cleanPhone, cleanEmail, req.body),
      risk: null,
    });
    res.status(201).json({ success: true, orderId: new ObjectId().toString() });
    return;
  }

  // Idempotency: a retried submit (double-click, back/forward, flaky network)
  // reuses the same key from the client, so replay it back instead of
  // creating a second order.
  if (cleanIdempotencyKey) {
    const existing = await db.collection('orders').findOne({ storeId, idempotencyKey: cleanIdempotencyKey });
    if (existing) {
      res.status(201).json({ success: true, orderId: existing._id.toString() });
      return;
    }
  }

  const productIds = [...new Set(parsed.map((l) => l.productId))].map((id) => new ObjectId(id));
  const products = await db.collection('products').find({ _id: { $in: productIds }, storeId }).toArray();
  const productById = new Map(products.map((p) => [p._id.toString(), p]));

  const lines: ResolvedLine[] = [];
  for (const input of parsed) {
    const product = productById.get(input.productId);
    if (!product) {
      res.status(404).json({ success: false, message: 'A product in your order is no longer available' });
      return;
    }
    const variants = Array.isArray(product.variants) ? product.variants : [];
    let resolvedVariantIndex: number | null = null;
    let variant: any = null;
    if (variants.length > 0) {
      const idx = Number(input.variantIndex);
      if (!Number.isInteger(idx) || idx < 0 || idx >= variants.length) {
        res.status(400).json({ success: false, message: `Please choose an option for ${product.title}` });
        return;
      }
      resolvedVariantIndex = idx;
      variant = variants[idx];
    }
    const unitPrice = typeof variant?.price === 'number' ? variant.price : typeof product.price === 'number' ? product.price : 0;
    lines.push({ product, variantIndex: resolvedVariantIndex, variant, quantity: input.quantity, unitPrice });
  }

  const shippingSettings = await getShippingSettings(storeId);
  const shippingOption = matchShippingOption(shippingSettings.options, shippingLabel);
  if (!shippingOption) {
    res.status(400).json({ success: false, message: 'Invalid shipping option' });
    return;
  }

  const subtotal = lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
  const customerKey = customerKeyFor({ phone: cleanPhone, email: cleanEmail, name: cleanName });

  // A discount code (utils/discounts.ts): worked out again here, whatever the checkout showed.
  let discount: AppliedDiscount | null = null;
  if (typeof discountCode === 'string' && discountCode.trim()) {
    const result = await evaluateDiscount(db, storeId, discountCode, {
      lines: pricedLines(lines),
      shippingCost: shippingOption.cost,
      customerKey,
      currency: (await getCheckoutSettings(storeId)).currency,
    });
    if (!result.ok) {
      res.status(400).json({ success: false, message: result.message, discountError: true });
      return;
    }
    discount = result.discount;
  }
  const discountTotal = discount?.amount ?? 0;
  const total = Math.max(0, subtotal - discountTotal + shippingOption.cost);
  const itemCount = lines.reduce((sum, l) => sum + l.quantity, 0);

  // Fraud protection (utils/fraud.ts): blocklist, bot check, velocity limits
  // and a risk score, before any stock is reserved.
  const assessment = await assessOrder({
    storeId,
    req,
    name: cleanName,
    phone: cleanPhone,
    email: cleanEmail,
    address: cleanAddress,
    note: cleanNote,
    total,
    maxLineQuantity: Math.max(...lines.map((l) => l.quantity)),
    body: req.body,
  });
  if (assessment.action === 'reject') {
    void logBlockedAttempt(db, storeId, {
      name: cleanName,
      phone: cleanPhone,
      total,
      reason: assessment.reason,
      signals: assessment.signals,
      risk: assessment.risk,
    });
    res.status(assessment.status).json({ success: false, message: assessment.message });
    return;
  }

  // Atomically reserve stock line by line: each filter re-checks
  // available >= qty at write time so concurrent orders can't oversell off a
  // stale read. If any line is short, release what earlier lines reserved.
  const reserved: ResolvedLine[] = [];
  for (const line of lines) {
    if (line.variantIndex === null) {
      // A product without options: limited only when it counts its stock.
      if (simpleStockOf(line.product) === null) {
        reserved.push(line);
        continue;
      }
      const taken = await db.collection('products').findOneAndUpdate(
        { _id: line.product._id, storeId, 'variants.0': { $exists: false }, available: { $gte: line.quantity } },
        { $inc: { available: -line.quantity } },
      );
      if (!taken) {
        await releaseStock(db, storeId, reserved);
        res.status(409).json({ success: false, message: `Not enough stock available for ${line.product.title}` });
        return;
      }
      reserved.push({ ...line, tookProductStock: true });
      continue;
    }
    const decremented = await db.collection('products').findOneAndUpdate(
      { _id: line.product._id, storeId, [`variants.${line.variantIndex}.available`]: { $gte: line.quantity } },
      { $inc: { [`variants.${line.variantIndex}.available`]: -line.quantity } },
    );
    if (!decremented) {
      await releaseStock(db, storeId, reserved);
      const label = line.variant?.label ? `${line.product.title} (${line.variant.label})` : line.product.title;
      res.status(409).json({ success: false, message: `Not enough stock available for ${label}` });
      return;
    }
    reserved.push(line);
  }

  // One use of the code, unless another order used it up in the meantime.
  if (discount && !(await claimDiscountUse(db, storeId, discount.id))) {
    await releaseStock(db, storeId, reserved);
    res.status(409).json({ success: false, message: 'This discount code has just been used up', discountError: true });
    return;
  }

  let resolvedLandingPageId: ObjectId | null = null;
  if (typeof landingPageId === 'string' && ObjectId.isValid(landingPageId)) {
    resolvedLandingPageId = new ObjectId(landingPageId);
  }

  const items = lines.map((l) => ({
    productId: l.product._id,
    title: l.product.title ?? '',
    image: l.product.media?.[0]?.url ?? null,
    variantIndex: l.variantIndex,
    variantLabel: l.variant?.label ?? null,
    sku: l.variant?.sku || l.product.sku || null,
    quantity: l.quantity,
    unitPrice: l.unitPrice,
    lineTotal: l.unitPrice * l.quantity,
  }));
  const first = lines[0];

  try {
    const orderCreatedAt = new Date();
    const order = {
      storeId,
      landingPageId: resolvedLandingPageId,
      items,
      itemCount,
      // Legacy single-product fields, mirrored from the first line so
      // existing readers (admin list, abandoned checkouts, zetsales) keep
      // working unchanged for one-item orders.
      productId: first.product._id,
      variantIndex: first.variantIndex,
      variantLabel: first.variant?.label ?? null,
      quantity: first.quantity,
      customer: { name: cleanName, phone: cleanPhone, address: cleanAddress, email: cleanEmail || null },
      // Links the order to its row in Customers (see utils/customers.ts).
      customerKey,
      note: cleanNote || null,
      shippingLabel: shippingOption.label,
      shippingCost: shippingOption.cost,
      subtotal,
      ...(discount
        ? { discount: { code: discount.code, codeLower: discount.codeLower, type: discount.type, amount: discount.amount }, discountTotal }
        : {}),
      total,
      status: 'new',
      idempotencyKey: cleanIdempotencyKey,
      // Fraud analysis (utils/fraud.ts): what identified the buyer, and the score.
      signals: assessment.signals,
      risk: assessment.risk,
      // Where the shopper came from: Facebook, Google, a campaign link...
      attribution: await attributionFor(db, storeId, analyticsSession).catch(() => null),
      createdAt: orderCreatedAt,
    };
    const result = await db.collection('orders').insertOne(order);
    // The client reuses its order idempotency key as the abandoned-checkout
    // draft key, so a successful order here means the draft converted —
    // remove it so it stops showing up as "abandoned".
    if (cleanIdempotencyKey) {
      await clearDraft(db, storeId, cleanIdempotencyKey);
    }
    syncCustomerQuietly(db, storeId, customerKey);
    if (order.attribution) void recordSessionOrder(db, storeId, order.attribution.sessionId, total).catch(() => {});
    // Server-side leg of Meta's dual Pixel + CAPI tracking. `event_id` is the
    // same order id the storefront's OrderConfirmationPage uses for its
    // client-side fbq('track','Purchase', ..., {eventID}) call, so Meta
    // deduplicates the two into a single conversion. Fired without awaiting
    // (and errors are swallowed inside sendPurchaseCapiEvent) so a Meta API
    // hiccup never delays or fails order placement.
    // Store pixel plus, for a landing-page order, that page's own pixel.
    capiTargets(storeId, resolvedLandingPageId)
      .then((targets) =>
        sendCapiEventToAll(targets, req, {
          eventName: 'Purchase',
          eventId: result.insertedId.toString(),
          // The storefront serves one currency (Taka) across every store —
          // see checkoutSettingsRoutes.ts's `currency` field, which is a
          // display symbol ("৳") rather than the ISO 4217 code Meta requires.
          eventSourceUrl: req.headers.referer ?? `https://${req.hostname}`,
          value: total,
          currency: 'BDT',
          contentIds: [...new Set(lines.map((l) => l.product._id.toString()))],
          numItems: itemCount,
          customerPhone: cleanPhone,
          customerEmail: cleanEmail || undefined,
          externalId: customerKey || undefined,
          firstName: cleanName,
        }),
      )
      .catch((err) => console.error('[metaCapi] failed to dispatch Purchase event:', err));
    dispatchIntegrationWebhook(storeId, 'orders/create', serializeIntegrationOrder({ ...order, _id: result.insertedId }));
    res.status(201).json({ success: true, orderId: result.insertedId.toString() });
  } catch (err: any) {
    // Duplicate idempotencyKey raced in between the pre-check above and this
    // insert (two near-simultaneous retries): give back the stock this losing
    // request reserved, then replay the winner's order.
    if (err?.code === 11000 && cleanIdempotencyKey) {
      await releaseStock(db, storeId, reserved);
      if (discount) await releaseDiscountUse(db, storeId, discount.id);
      const existing = await db.collection('orders').findOne({ storeId, idempotencyKey: cleanIdempotencyKey });
      if (existing) {
        await clearDraft(db, storeId, cleanIdempotencyKey);
        res.status(201).json({ success: true, orderId: existing._id.toString() });
        return;
      }
    }
    throw err;
  }
});

// Autosaves an in-progress checkout as a "draft" once the shopper has typed a
// phone number, so a merchant can follow up if they leave without ordering.
// Upserted repeatedly (debounced client-side, plus a flush on tab-hide) keyed
// by the same idempotency key the client will eventually submit the real
// order with — that's how POST /:slug/orders knows which draft to delete
// once it converts into a real order.
// POST rather than PUT despite being an upsert — navigator.sendBeacon (used
// for the tab-hide flush below) can only issue POST requests, and this
// endpoint needs to work from both a normal fetch and a beacon.
router.post('/:slug/abandoned-checkout', abandonedCheckoutLimiter, async (req: StoreScopedRequest, res) => {
  const { key, productId, variantIndex, quantity, name, phone, address, shippingLabel, shippingCost } = req.body ?? {};

  if (typeof key !== 'string' || !key.trim()) {
    res.status(400).json({ success: false, message: 'Invalid key' });
    return;
  }
  if (typeof productId !== 'string' || !ObjectId.isValid(productId)) {
    res.status(400).json({ success: false, message: 'Invalid productId' });
    return;
  }
  const cleanPhone = typeof phone === 'string' ? phone.trim().slice(0, MAX_TEXT_LEN) : '';
  // The whole point of this endpoint is "they typed a phone number" — a
  // draft with no phone yet isn't useful to a merchant and isn't tracked.
  if (!cleanPhone) {
    res.status(204).end();
    return;
  }

  const db = getDb();
  const storeId = new ObjectId(req.store!.id);
  const product = await db.collection('products').findOne({ _id: new ObjectId(productId), storeId });
  if (!product) {
    res.status(404).json({ success: false, message: 'Product not found' });
    return;
  }

  const variants = Array.isArray(product.variants) ? product.variants : [];
  const idx = Number(variantIndex);
  const resolvedVariantIndex = variants.length > 0 && Number.isInteger(idx) && idx >= 0 && idx < variants.length ? idx : null;
  const variant = resolvedVariantIndex !== null ? variants[resolvedVariantIndex] : null;

  const qty = Number(quantity);
  const cleanQuantity = Number.isInteger(qty) && qty >= 1 && qty <= MAX_QUANTITY ? qty : 1;
  const cleanName = typeof name === 'string' ? name.trim().slice(0, MAX_TEXT_LEN) : '';
  const cleanAddress = typeof address === 'string' ? address.trim().slice(0, 2000) : '';
  const shippingSettings = await getShippingSettings(storeId);
  const shippingOption = matchShippingOption(shippingSettings.options, shippingLabel);

  const unitPrice = typeof variant?.price === 'number' ? variant.price : typeof product.price === 'number' ? product.price : 0;
  const subtotal = unitPrice * cleanQuantity;
  const total = subtotal + (shippingOption?.cost ?? 0);

  const now = new Date();
  const draft = await db.collection('abandoned_checkouts').findOneAndUpdate(
    { storeId, key: key.trim().slice(0, MAX_IDEMPOTENCY_KEY_LEN) },
    {
      $set: {
        productId: product._id,
        variantIndex: resolvedVariantIndex,
        variantLabel: variant?.label ?? null,
        quantity: cleanQuantity,
        name: cleanName,
        phone: cleanPhone,
        address: cleanAddress,
        shippingLabel: shippingOption?.label ?? '',
        shippingCost: shippingOption?.cost ?? 0,
        subtotal,
        total,
        updatedAt: now,
      },
      $setOnInsert: { storeId, createdAt: now },
    },
    { upsert: true, returnDocument: 'after' },
  );
  if (draft) {
    dispatchIntegrationWebhook(storeId, 'checkouts/update', serializeIntegrationCheckout(draft, product));
  }

  res.status(204).end();
});

// Public order-confirmation lookup — the link a shopper lands on right after
// checkout. Guessing a valid id is infeasible (24-hex ObjectId), same trust
// model as e.g. Shopify/Stripe confirmation URLs, so no additional auth is
// layered on top of "you have the id" + it belonging to this store.
router.get('/:slug/orders/:id', async (req: StoreScopedRequest, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ success: false, message: 'Invalid order id' });
    return;
  }

  const db = getDb();
  const storeId = new ObjectId(req.store!.id);
  const order = await db.collection('orders').findOne({ _id: new ObjectId(req.params.id), storeId });
  if (!order) {
    res.status(404).json({ success: false, message: 'Order not found' });
    return;
  }

  const product = order.productId ? await db.collection('products').findOne({ _id: order.productId, storeId }) : null;
  const checkout = await getCheckoutSettings(storeId);

  res.json({
    success: true,
    order: {
      id: order._id.toString(),
      product: product
        ? { title: product.title, handle: product.handle ?? '', image: product.media?.[0]?.url ?? null }
        : { title: 'Item', handle: '', image: null },
      variantLabel: order.variantLabel ?? null,
      quantity: order.quantity,
      // Every line for cart orders; legacy single-product orders get one synthesised line.
      items: Array.isArray(order.items)
        ? order.items.map((i: any) => ({
            productId: i.productId?.toString?.() ?? null,
            title: i.title,
            image: i.image ?? null,
            variantLabel: i.variantLabel ?? null,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            lineTotal: i.lineTotal,
          }))
        : [
            {
              productId: order.productId?.toString?.() ?? null,
              title: product?.title ?? 'Item',
              image: product?.media?.[0]?.url ?? null,
              variantLabel: order.variantLabel ?? null,
              quantity: order.quantity,
              unitPrice: order.quantity ? order.subtotal / order.quantity : order.subtotal,
              lineTotal: order.subtotal,
            },
          ],
      note: order.note ?? null,
      customer: order.customer,
      shippingLabel: order.shippingLabel,
      shippingCost: order.shippingCost,
      subtotal: order.subtotal,
      discount: order.discount ? { code: order.discount.code, amount: order.discount.amount } : null,
      total: order.total,
      status: order.status,
      createdAt: order.createdAt,
    },
    checkout,
  });
});

function hashToBucket(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash % 100;
}

function isWithinSchedule(doc: any): boolean {
  const now = Date.now();
  const publishAt = doc.schedule?.publishAt ? new Date(doc.schedule.publishAt).getTime() : null;
  const unpublishAt = doc.schedule?.unpublishAt ? new Date(doc.schedule.unpublishAt).getTime() : null;
  if (publishAt && now < publishAt) return false;
  if (unpublishAt && now > unpublishAt) return false;
  return true;
}

function serializeLandingPage(doc: any, themeDoc: any) {
  const themeId: LandingPageThemeId = LANDING_PAGE_THEME_IDS.includes(doc.themeId) ? doc.themeId : DEFAULT_LANDING_PAGE_THEME_ID;
  return {
    id: doc._id.toString(),
    slug: doc.slug,
    title: doc.title,
    sections: doc.published?.sections ?? [],
    publishedAt: doc.published?.publishedAt ?? null,
    themeId,
    globalSettings: doc.design ?? customisedGlobalSettings(themeDoc?.landingGlobalSettings?.[themeId]),
    seo: doc.seo ?? { metaTitle: '', metaDescription: '', ogImage: '', canonicalUrl: '', noindex: false },
    pixels: doc.pixels ?? { googleAnalyticsId: '', facebookPixelId: '', tiktokPixelId: '' },
    headCode: doc.headCode ?? '',
    audienceVariants: doc.audienceVariants ?? [],
    returningVisitorHeading: doc.returningVisitorHeading ?? '',
  };
}

router.get('/:slug/landing/:handle', async (req: StoreScopedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.store!.id);
  const [doc, themeDoc] = await Promise.all([
    db.collection('landing_pages').findOne({ storeId, slug: req.params.handle }),
    db.collection('store_themes').findOne({ storeId }),
  ]);

  if (!doc || doc.status !== 'published' || !doc.published?.sections || !isWithinSchedule(doc)) {
    res.status(404).json({ success: false, message: 'Landing page not found', unavailableRedirect: !!doc?.unavailableRedirect });
    return;
  }

  if (doc.passwordHash) {
    const password = typeof req.query.pw === 'string' ? req.query.pw : '';
    const valid = password ? await bcrypt.compare(password, doc.passwordHash) : false;
    if (!valid) {
      res.status(401).json({ success: false, passwordRequired: true, message: 'Password required' });
      return;
    }
  }

  // A/B split: the "A" page (isVariant=false with a linked variant) sends a
  // deterministic share of visitors to the B document's content instead,
  // keyed by a stable per-visitor id so the same browser always sees the
  // same variant. No cookies/sessions on the server — the client supplies it.
  let servedDoc = doc;
  if (doc.abTest?.variantOfId && !doc.abTest.isVariant) {
    const visitorId = typeof req.query.visitor === 'string' ? req.query.visitor : '';
    const bucket = hashToBucket(`${doc._id.toString()}:${visitorId || Math.random()}`);
    if (visitorId && bucket >= (doc.abTest.trafficWeight ?? 50)) {
      const variantDoc = await db.collection('landing_pages').findOne({ _id: new ObjectId(doc.abTest.variantOfId), storeId });
      if (variantDoc?.status === 'published' && variantDoc.published?.sections) {
        servedDoc = variantDoc;
      }
    }
  }

  setPublicCache(res);
  res.json({ success: true, ...serializeLandingPage(servedDoc, themeDoc), store: req.store });
});

// Records a pageview or conversion event for a landing page — public,
// unauthenticated, called from the storefront on load / CTA click. No
// external analytics service involved; a lightweight built-in counter.
router.post('/:slug/landing/:id/track', async (req: StoreScopedRequest, res) => {
  const { type, utmSource } = req.body ?? {};
  if (type !== 'view' && type !== 'conversion') {
    res.status(400).json({ success: false, message: 'type must be "view" or "conversion"' });
    return;
  }
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ success: false, message: 'Invalid id' });
    return;
  }

  const db = getDb();
  const storeId = new ObjectId(req.store!.id);
  const landingPageId = new ObjectId(req.params.id);
  const doc = await db.collection('landing_pages').findOne({ _id: landingPageId, storeId });
  if (!doc) {
    res.status(404).json({ success: false, message: 'Landing page not found' });
    return;
  }

  const field = type === 'view' ? 'views' : 'conversions';
  await db.collection('landing_pages').updateOne({ _id: landingPageId }, { $inc: { [`analyticsTotals.${field}`]: 1 } });

  const dateKey = new Date().toISOString().slice(0, 10);
  const inc: Record<string, number> = { [field]: 1 };
  if (typeof utmSource === 'string' && utmSource.trim()) {
    const safeKey = utmSource.trim().slice(0, 40).replace(/[.$]/g, '_');
    inc[`utm.${safeKey}`] = 1;
  }
  await db
    .collection('landing_page_analytics')
    .updateOne({ landingPageId, date: dateKey }, { $set: { storeId }, $inc: inc }, { upsert: true });

  res.status(201).json({ success: true });
});

// Staging preview for an unpublished (or updated-but-unpublished) landing
// page draft, gated by the same per-store share token as page previews.
router.get('/:slug/landing-preview/:handle', async (req: StoreScopedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.store!.id);
  const token = typeof req.query.token === 'string' ? req.query.token : '';

  const themeDoc = await db.collection('store_themes').findOne({ storeId });
  if (!token || !themeDoc?.previewToken || token !== themeDoc.previewToken) {
    res.status(403).json({ success: false, message: 'Invalid preview token' });
    return;
  }

  const doc = await db.collection('landing_pages').findOne({ storeId, slug: req.params.handle });
  if (!doc) {
    res.status(404).json({ success: false, message: 'Landing page not found' });
    return;
  }
  const themeId: LandingPageThemeId = LANDING_PAGE_THEME_IDS.includes(doc.themeId) ? doc.themeId : DEFAULT_LANDING_PAGE_THEME_ID;

  res.json({
    success: true,
    id: doc._id.toString(),
    slug: doc.slug,
    title: doc.title,
    sections: doc.draft?.sections ?? [],
    themeId,
    globalSettings: doc.design ?? customisedGlobalSettings(themeDoc.landingGlobalSettings?.[themeId]),
    seo: doc.seo ?? { metaTitle: '', metaDescription: '', ogImage: '', canonicalUrl: '', noindex: false },
    pixels: doc.pixels ?? { googleAnalyticsId: '', facebookPixelId: '', tiktokPixelId: '' },
    headCode: doc.headCode ?? '',
    audienceVariants: doc.audienceVariants ?? [],
    returningVisitorHeading: doc.returningVisitorHeading ?? '',
    store: req.store,
  });
});

router.get('/:slug/theme', async (req: StoreScopedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.store!.id);
  const themeDoc = await db.collection('store_themes').findOne({ storeId });
  const activeThemeId = activeThemeOf(themeDoc);

  setPublicCache(res);
  res.json({
    success: true,
    themeId: activeThemeId,
    globalSettings: customisedGlobalSettings(themeDoc?.globalSettings?.[activeThemeId]),
    ...(isCodedActive(themeDoc) ? { coded: true } : {}),
  });
});

// One page of the store's coded theme: the shared header and footer, and that page's template.
router.get('/:slug/coded/:page', async (req: StoreScopedRequest, res) => {
  const themeDoc = await getDb().collection('store_themes').findOne({ storeId: new ObjectId(req.store!.id) });
  const theme = isCodedActive(themeDoc) ? sanitizeCodedTheme(themeDoc!.coded.published) : null;
  const page = theme ? codedPage(theme, req.params.page) : null;
  if (!page) {
    res.status(404).json({ success: false });
    return;
  }
  setPublicCache(res);
  res.json({ success: true, page });
});

// The one, store-wide checkout configuration every landing page's order
// form reads from (see checkoutSettingsRoutes.ts for the admin editor).
router.get('/:slug/checkout-settings', async (req: StoreScopedRequest, res) => {
  const storeId = new ObjectId(req.store!.id);
  const settings = await getCheckoutSettings(storeId);
  res.json({ success: true, settings });
});

// The one, store-wide set of delivery zones/rates every checkout surface
// reads from (see shippingSettingsRoutes.ts for the admin editor).
router.get('/:slug/shipping-settings', async (req: StoreScopedRequest, res) => {
  const storeId = new ObjectId(req.store!.id);
  const settings = await getShippingSettings(storeId);
  res.json({ success: true, settings });
});

// Only the pixel id (public by design — every Meta Pixel id is visible in
// the page source anyway) is exposed here; capiAccessToken never leaves the
// server (see pixelSettingsRoutes.ts).
router.get('/:slug/pixel-settings', async (req: StoreScopedRequest, res) => {
  const storeId = new ObjectId(req.store!.id);
  const settings = await getPixelSettings(storeId);
  res.json({ success: true, pixel: { enabled: settings.enabled, pixelId: settings.pixelId } });
});

const PIXEL_EVENT_NAMES = new Set(['AddToCart', 'ViewContent', 'InitiateCheckout']);
const MAX_PIXEL_EVENT_TEXT_LEN = 200;

// CAPI leg of AddToCart (order-now CTA clicked), ViewContent (product page
// view), and InitiateCheckout (order form's first keystroke), fired
// alongside the matching client-side fbq() call (metaPixel.ts) with a shared
// eventId for Meta's deduplication. Purchase is deliberately excluded here —
// it's only ever fired server-side from inside POST /:slug/orders, right
// after an order actually persists, so a client can't forge a fake sale
// event by hitting this endpoint directly.
router.post('/:slug/pixel-events', pixelEventLimiter, async (req: StoreScopedRequest, res) => {
  const { eventName, eventId, contentIds, value, numItems, customerPhone, landingPageId } = req.body ?? {};

  if (typeof eventName !== 'string' || !PIXEL_EVENT_NAMES.has(eventName)) {
    res.status(400).json({ success: false, message: 'Invalid eventName' });
    return;
  }
  if (typeof eventId !== 'string' || !eventId.trim()) {
    res.status(400).json({ success: false, message: 'Invalid eventId' });
    return;
  }
  if (!Array.isArray(contentIds) || contentIds.length === 0 || !contentIds.every((id) => typeof id === 'string' && ObjectId.isValid(id))) {
    res.status(400).json({ success: false, message: 'Invalid contentIds' });
    return;
  }
  const numericValue = Number(value);
  if (!Number.isFinite(numericValue) || numericValue < 0 || numericValue > 10_000_000) {
    res.status(400).json({ success: false, message: 'Invalid value' });
    return;
  }
  const numericItems = Number(numItems);
  if (!Number.isInteger(numericItems) || numericItems < 1 || numericItems > MAX_QUANTITY) {
    res.status(400).json({ success: false, message: 'Invalid numItems' });
    return;
  }

  const storeId = new ObjectId(req.store!.id);
  const targets = await capiTargets(storeId, typeof landingPageId === 'string' && ObjectId.isValid(landingPageId) ? new ObjectId(landingPageId) : null);
  sendCapiEventToAll(targets, req, {
    eventName: eventName as 'AddToCart' | 'ViewContent' | 'InitiateCheckout',
    eventId: eventId.trim().slice(0, MAX_PIXEL_EVENT_TEXT_LEN),
    eventSourceUrl: req.headers.referer ?? `https://${req.hostname}`,
    value: numericValue,
    currency: 'BDT',
    contentIds: contentIds.slice(0, 10),
    numItems: numericItems,
    customerPhone: typeof customerPhone === 'string' ? customerPhone.slice(0, MAX_PIXEL_EVENT_TEXT_LEN) : undefined,
    // Same external_id the Purchase event carries, so Meta ties the funnel together.
    externalId: typeof customerPhone === 'string' && customerPhone.trim() ? customerKeyFor({ phone: customerPhone }) || undefined : undefined,
  }).catch((err) => console.error('[metaCapi] failed to dispatch pixel event:', err));

  // Fire-and-forget from the client's perspective too — respond immediately
  // rather than waiting on the Graph API call above.
  res.status(202).json({ success: true });
});

router.get('/:slug/products', async (req: StoreScopedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.store!.id);
  const products = await db
    .collection('products')
    .find({ storeId }, { projection: PRODUCT_SUMMARY_PROJECTION })
    .sort(NEWEST_FIRST)
    .limit(productListLimit(req))
    .toArray();

  setPublicCache(res);
  res.json({ success: true, products: products.map(serializeProductSummary) });
});

router.get('/:slug/products/:handle', async (req: StoreScopedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.store!.id);
  const product = await db.collection('products').findOne({ storeId, handle: req.params.handle });

  if (!product) {
    res.status(404).json({ success: false, message: 'Product not found' });
    return;
  }

  setPublicCache(res);
  res.json({ success: true, product: serializeProductSummary(product) });
});

router.get('/:slug/collections', async (req: StoreScopedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.store!.id);
  const [collections, stats] = await Promise.all([
    db.collection('collections').find({ storeId }).sort({ name: 1 }).toArray(),
    // Per-collection product count + a cover image (the newest product's
    // first image), so collection tiles aren't blank boxes when a merchant
    // hasn't picked an image in the section settings.
    db
      .collection('products')
      .aggregate<{ _id: string; count: number; image: string | null }>([
        { $match: { storeId } },
        { $sort: { createdAt: -1 } },
        { $project: { collections: 1, image: { $arrayElemAt: ['$media.url', 0] } } },
        { $unwind: '$collections' },
        { $group: { _id: '$collections', count: { $sum: 1 }, image: { $first: '$image' } } },
      ])
      .toArray(),
  ]);
  const byId = new Map(stats.map((s) => [String(s._id), s]));

  setPublicCache(res);
  res.json({
    success: true,
    collections: collections.map((c) => {
      const stat = byId.get(c._id.toString());
      return {
        id: c._id.toString(),
        name: c.name,
        handle: c.handle ?? '',
        image: stat?.image ?? null,
        productCount: stat?.count ?? 0,
      };
    }),
  });
});

// `?limit=N&page=P` gives one page of the products. The handle "all" is every
// product in the store, unless the merchant has a collection with that handle.
router.get('/:slug/collections/:handle', async (req: StoreScopedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.store!.id);
  const collection = await db.collection('collections').findOne({ storeId, handle: req.params.handle });

  if (!collection && req.params.handle !== 'all') {
    res.status(404).json({ success: false, message: 'Collection not found' });
    return;
  }

  const filter = collection ? { storeId, collections: collection._id.toString() } : { storeId };
  const limit = productListLimit(req);
  const total = await db.collection('products').countDocuments(filter);
  const pages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(pages, Math.max(1, Math.floor(Number(req.query.page)) || 1));
  const products = await db
    .collection('products')
    .find(filter, { projection: PRODUCT_SUMMARY_PROJECTION })
    .sort(NEWEST_FIRST)
    .skip((page - 1) * limit)
    .limit(limit)
    .toArray();

  setPublicCache(res);
  res.json({
    success: true,
    collection: {
      id: collection?._id.toString() ?? 'all',
      name: collection?.name ?? 'All products',
      handle: collection ? (collection.handle ?? '') : 'all',
      productCount: total,
    },
    page,
    pages,
    products: products.map(serializeProductSummary),
  });
});

export default router;
