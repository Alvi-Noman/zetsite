// Read/write API for a connected external integration (currently zetsales),
// authenticated by the OAuth access token minted in auth-service's
// integrationController.ts. Deliberately separate from productRoutes.ts /
// orderRoutes.ts (cookie-authed, used by the builder's own admin UI) even
// though it shares their validation/serialization logic (productService.ts)
// — this is also the receiving side of zetsales' own writes, so it must
// never itself dispatch an outbound webhook (see integrationWebhooks.ts
// call sites in productRoutes.ts/orderRoutes.ts/storefrontRoutes.ts) or the
// two systems would echo-loop.
import { Router, type Response, type Router as RouterType } from 'express';
import { ObjectId } from 'mongodb';
import { requireIntegrationToken, type IntegrationScopedRequest } from '../middleware/integrationAuthMiddleware.js';
import { getDb } from '../utils/db.js';
import { createUniqueHandle } from '../utils/slugify.js';
import { buildProductFields, mergeProductUpdate, serializeProduct, simpleStockOf, UNCOUNTED_FROM, UNCOUNTED_STOCK, withSkus } from '../services/productService.js';
import { serializeIntegrationOrder } from '../services/integrationOrder.js';
import { serializeIntegrationCheckout } from '../services/integrationCheckout.js';
import { customerKeyFor, syncCustomerQuietly } from '../utils/customers.js';
import { scheduleCatalogSync } from '../utils/metaCatalog.js';
import { undeliveredEvents } from '../utils/integrationWebhooks.js';
import { publicUrls, withFullUrls, withLocalUrls, withProductUrl } from '../services/integrationUrls.js';

const router: RouterType = Router();

const ALLOWED_ORDER_STATUSES = new Set(['new', 'confirmed', 'shipped', 'cancelled']);
const PAGE_SIZE = 50;

function paginationFromQuery(req: IntegrationScopedRequest) {
  const page = Math.max(1, Number(req.query.page) || 1);
  return { page, skip: (page - 1) * PAGE_SIZE, limit: PAGE_SIZE };
}

/** The store's addresses, or an answer asking zetsales to try again. */
async function urlsOr503(req: IntegrationScopedRequest, res: Response) {
  try {
    return await publicUrls(req.integration!.storeId);
  } catch {
    res.status(503).json({ success: false, message: 'Try again in a moment' });
    return null;
  }
}

router.get('/store', requireIntegrationToken, async (req: IntegrationScopedRequest, res) => {
  const urls = await urlsOr503(req, res);
  if (urls) res.json({ success: true, name: urls.name, url: urls.store });
});

router.get('/collections', requireIntegrationToken, async (req: IntegrationScopedRequest, res) => {
  const collections = await getDb().collection('collections').find({ storeId: new ObjectId(req.integration!.storeId) }).sort({ name: 1 }).toArray();
  res.json({ success: true, collections: collections.map((c) => ({ id: c._id.toString(), name: c.name, handle: c.handle ?? null })) });
});

router.get('/products', requireIntegrationToken, async (req: IntegrationScopedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.integration!.storeId);
  const { page, skip, limit } = paginationFromQuery(req);
  const urls = await urlsOr503(req, res);
  if (!urls) return;

  const [products, total] = await Promise.all([
    db.collection('products').find({ storeId }).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
    db.collection('products').countDocuments({ storeId }),
  ]);

  res.json({ success: true, products: products.map((p) => withProductUrl(serializeProduct(p), urls)), page, total, hasMore: skip + products.length < total });
});

router.post('/products', requireIntegrationToken, async (req: IntegrationScopedRequest, res) => {
  const urls = await urlsOr503(req, res);
  if (!urls) return;
  try {
    const db = getDb();
    const storeId = new ObjectId(req.integration!.storeId);
    const fields = await withSkus(db, storeId, buildProductFields(withLocalUrls(req.body)));
    const handle = await createUniqueHandle(db, 'products', storeId, fields.title);
    const now = new Date();
    const result = await db.collection('products').insertOne({ storeId, handle, ...fields, createdAt: now, updatedAt: now });
    const product = await db.collection('products').findOne({ _id: result.insertedId });
    scheduleCatalogSync(storeId);
    res.status(201).json({ success: true, product: withProductUrl(serializeProduct(product), urls) });
  } catch (error) {
    res.status(400).json({ success: false, message: (error as Error).message });
  }
});

router.patch('/products/:id', requireIntegrationToken, async (req: IntegrationScopedRequest, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ success: false, message: 'Invalid product id' });
    return;
  }
  const urls = await urlsOr503(req, res);
  if (!urls) return;
  try {
    const body = withLocalUrls(req.body);
    const db = getDb();
    const storeId = new ObjectId(req.integration!.storeId);
    const filter = { _id: new ObjectId(req.params.id), storeId };
    // Stock kept from the current product must still be current when it's
    // written back, or an order placed in between would get its stock returned.
    // Matching on `variants` catches that; try again with the fresh product.
    let result = null;
    for (let attempt = 0; attempt < 5 && !result; attempt += 1) {
      const current = await db.collection('products').findOne(filter);
      if (!current) break;
      result = await db.collection('products').findOneAndUpdate(
        current.variants ? { ...filter, variants: current.variants } : filter,
        { $set: { ...(await withSkus(db, storeId, buildProductFields(mergeProductUpdate(current, body)), current._id)), updatedAt: new Date() } },
        { returnDocument: 'after' },
      );
    }
    if (!result) {
      res.status(404).json({ success: false, message: 'Product not found' });
      return;
    }
    scheduleCatalogSync(storeId);
    res.json({ success: true, product: withProductUrl(serializeProduct(result), urls) });
  } catch (error) {
    res.status(400).json({ success: false, message: (error as Error).message });
  }
});

router.delete('/products/:id', requireIntegrationToken, async (req: IntegrationScopedRequest, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ success: false, message: 'Invalid product id' });
    return;
  }
  const db = getDb();
  const storeId = new ObjectId(req.integration!.storeId);
  const result = await db.collection('products').deleteOne({ _id: new ObjectId(req.params.id), storeId });
  if (result.deletedCount === 0) {
    res.status(404).json({ success: false, message: 'Product not found' });
    return;
  }
  scheduleCatalogSync(storeId);
  res.json({ success: true });
});

// Stock. zetsales counts what's on the shelf and tells this side how many of
// each variant can be sold. Orders take stock off here first and reach zetsales
// a moment later, so it's also told about orders (and stock edits) it may not
// have seen yet; it takes those into account instead of undoing them.
const RECENT_MS = 10 * 60_000;

router.get('/products/:id/stock', requireIntegrationToken, async (req: IntegrationScopedRequest, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ success: false, message: 'Invalid product id' });
    return;
  }
  const db = getDb();
  const storeId = new ObjectId(req.integration!.storeId);
  const productId = new ObjectId(req.params.id);
  // The count is read before the orders: an order placed in between is listed
  // but not yet counted off here, and the conditional write below then refuses.
  const product = await db.collection('products').findOne({ _id: productId, storeId }, { projection: { variants: 1, available: 1 } });
  if (!product) {
    res.status(404).json({ success: false, message: 'Product not found' });
    return;
  }
  const [recent, undelivered, edits] = await Promise.all([
    db
      .collection('orders')
      .find({
        storeId,
        createdAt: { $gte: new Date(Date.now() - RECENT_MS) },
        status: { $ne: 'cancelled' },
        $or: [{ productId }, { 'items.productId': productId }],
      })
      .toArray(),
    undeliveredEvents(req.integration!.storeId, 'orders/create'),
    undeliveredEvents(req.integration!.storeId, 'stock/adjusted'),
  ]);
  const orders = new Map<string, any>([...undelivered, ...recent.map(serializeIntegrationOrder)].map((o) => [o.id, o]));
  // A product without options is shown as one variant with no option values, at position 0, so
  // zetsales keeps it in step the same way. Not counted reads as UNCOUNTED_STOCK, like a variant.
  const simple = (product.variants ?? []).length === 0;
  const simpleStock = simpleStockOf(product);
  res.json({
    success: true,
    variants: simple
      ? [{ values: [], available: simpleStock ?? UNCOUNTED_STOCK }]
      : (product.variants ?? []).map((v: any) => ({ values: v.values ?? [], available: v.available ?? 0 })),
    orders: [...orders.values()]
      .map((o) => ({
        id: o.id,
        lines: (o.items ?? [o])
          .filter((l: any) => l.productId === req.params.id && (simple || l.variantIndex !== null))
          .map((l: any) => ({ variantIndex: simple ? 0 : l.variantIndex, quantity: l.quantity })),
      }))
      .filter((o) => o.lines.length),
    edits: edits.filter((e) => e.productId === req.params.id),
  });
});

router.patch('/products/:id/stock', requireIntegrationToken, async (req: IntegrationScopedRequest, res) => {
  const changes: any[] = Array.isArray(req.body?.variants) ? req.body.variants : [];
  const isCount = (n: unknown) => Number.isInteger(n) && (n as number) >= 0;
  const valid = (c: any) => isCount(c?.index) && isCount(c?.available) && typeof c?.expected === 'number' && Array.isArray(c?.values) && c.values.every((v: unknown) => typeof v === 'string');
  if (!ObjectId.isValid(req.params.id) || !changes.every(valid)) {
    res.status(400).json({ success: false, message: 'Invalid stock update' });
    return;
  }
  const db = getDb();
  const storeId = new ObjectId(req.integration!.storeId);
  const refused: number[] = [];
  for (const { index, values, expected, available } of changes) {
    // Only if nothing sold, and no variant moved, since the count was read.
    const simple = index === 0 && values.length === 0;
    const result = simple
      ? await db.collection('products').updateOne(
          {
            _id: new ObjectId(req.params.id),
            storeId,
            'variants.0': { $exists: false },
            // Not counted yet reads as UNCOUNTED_STOCK; the field itself is missing or null.
            available: expected >= UNCOUNTED_FROM ? { $in: [null, expected] } : expected,
          },
          { $set: { available, updatedAt: new Date() } },
        )
      : await db.collection('products').updateOne(
          { _id: new ObjectId(req.params.id), storeId, [`variants.${index}.available`]: expected, [`variants.${index}.values`]: values },
          { $set: { [`variants.${index}.available`]: available, updatedAt: new Date() } },
        );
    if (!result.matchedCount) refused.push(index);
  }
  if (refused.length < changes.length) scheduleCatalogSync(storeId);
  res.json({ success: true, refused });
});

// Checkouts a shopper started but didn't finish (placing the order deletes them). zetsales reads
// these when a store is connected or resynced; after that, `checkouts/*` events keep it current.
router.get('/checkouts', requireIntegrationToken, async (req: IntegrationScopedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.integration!.storeId);
  const { page, skip, limit } = paginationFromQuery(req);
  const urls = await urlsOr503(req, res);
  if (!urls) return;

  const [drafts, total] = await Promise.all([
    db.collection('abandoned_checkouts').find({ storeId }).sort({ updatedAt: -1 }).skip(skip).limit(limit).toArray(),
    db.collection('abandoned_checkouts').countDocuments({ storeId }),
  ]);
  const productIds = [...new Set(drafts.map((d) => d.productId).filter(Boolean).map(String))].map((id) => new ObjectId(id));
  const products = await db.collection('products').find({ _id: { $in: productIds }, storeId }).toArray();
  const productById = new Map(products.map((p) => [p._id.toString(), p]));

  res.json({
    success: true,
    checkouts: drafts.map((d) => withFullUrls(serializeIntegrationCheckout(d, productById.get(String(d.productId))), urls)),
    page,
    total,
    hasMore: skip + drafts.length < total,
  });
});

router.get('/orders', requireIntegrationToken, async (req: IntegrationScopedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.integration!.storeId);
  const { page, skip, limit } = paginationFromQuery(req);
  const urls = await urlsOr503(req, res);
  if (!urls) return;

  const [orders, total] = await Promise.all([
    db.collection('orders').find({ storeId }).sort({ createdAt: -1 }).skip(skip).limit(limit).toArray(),
    db.collection('orders').countDocuments({ storeId }),
  ]);

  res.json({
    success: true,
    orders: orders.map((o) => withFullUrls(serializeIntegrationOrder(o), urls)),
    page,
    total,
    hasMore: skip + orders.length < total,
  });
});

router.patch('/orders/:id/status', requireIntegrationToken, async (req: IntegrationScopedRequest, res) => {
  const { status, stage, courier, trackingId } = req.body ?? {};
  if (typeof status !== 'string' || !ALLOWED_ORDER_STATUSES.has(status)) {
    res.status(400).json({ success: false, message: 'Invalid status' });
    return;
  }
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ success: false, message: 'Invalid order id' });
    return;
  }

  const db = getDb();
  const storeId = new ObjectId(req.integration!.storeId);
  const text = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, 120) : null);
  const order = await db.collection('orders').findOneAndUpdate(
    { _id: new ObjectId(req.params.id), storeId },
    {
      $set: {
        status,
        // zetsales' own, finer-grained stage (Out for Delivery, Delivered...)
        // and parcel details, shown next to the order in the admin.
        ...(text(stage) ? { fulfillment: { stage: text(stage), courier: text(courier), trackingId: text(trackingId), updatedAt: new Date() } } : {}),
      },
    },
    { returnDocument: 'after' },
  );

  if (!order) {
    res.status(404).json({ success: false, message: 'Order not found' });
    return;
  }
  // A cancelled order stops counting toward the customer's amount spent.
  syncCustomerQuietly(db, storeId, order.customerKey ?? customerKeyFor(order.customer));
  res.json({ success: true });
});

export default router;
