import { randomUUID } from 'crypto';
import { Router, type Router as RouterType } from 'express';
import { ObjectId } from 'mongodb';
import rateLimit from 'express-rate-limit';
import { requireAuth, type AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { getDb } from '../utils/db.js';
import { createUniqueHandle } from '../utils/slugify.js';
import { applyStockEdits, buildProductFields, serializeProduct, UNCOUNTED_FROM, withSkus, type StockEdit } from '../services/productService.js';
import { importProduct, ImportError, MAX_PRODUCTS } from '../services/productImport.js';
import { importFromLink, LinkError, saveDraftPictures } from '../services/linkImport.js';
import { scheduleCatalogSync } from '../utils/metaCatalog.js';
import { dispatchIntegrationWebhook } from '../utils/integrationWebhooks.js';

const router: RouterType = Router();

/** Tells a connected zetsales which stock the merchant changed here, so its own count follows. */
function reportStockEdits(storeId: ObjectId, productId: string, edits: StockEdit[]) {
  if (edits.length) dispatchIntegrationWebhook(storeId, 'stock/adjusted', { id: randomUUID(), productId, edits });
}

router.get('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const products = await db
    .collection('products')
    .find({ storeId: new ObjectId(req.user!.storeId) })
    .sort({ createdAt: -1 })
    .toArray();

  res.json({ success: true, products: products.map(serializeProduct) });
});

router.get('/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  let product;
  try {
    product = await db.collection('products').findOne({
      _id: new ObjectId(req.params.id),
      storeId: new ObjectId(req.user!.storeId),
    });
  } catch {
    res.status(400).json({ success: false, message: 'Invalid product id' });
    return;
  }

  if (!product) {
    res.status(404).json({ success: false, message: 'Product not found' });
    return;
  }

  res.json({ success: true, product: serializeProduct(product) });
});

// Short-lived handoff used by the ZetSite Product Importer browser extension: it scrapes an
// Alibaba product-detail page's own DOM client-side (bypassing the CAPTCHA wall a server-side
// fetch would hit) and hands the draft to this admin UI via a pending-draft pointer instead of
// duplicating the Add Product form's review/publish UI inside the extension itself. Single-use —
// GET deletes it, so opening the same link twice 404s the second time.
router.post('/imports/draft', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { title, description, images, price, rawPriceText, supplierName, sourceUrl, confidence, warnings, options, variants } =
    req.body ?? {};

  if (typeof title !== 'string' || !title.trim()) {
    res.status(400).json({ success: false, message: 'title is required' });
    return;
  }

  const db = getDb();
  const { insertedId } = await db.collection('pending_import_drafts').insertOne({
    storeId: new ObjectId(req.user!.storeId),
    title: title.trim(),
    description: typeof description === 'string' ? description : '',
    images: Array.isArray(images) ? images.filter((u: unknown) => typeof u === 'string') : [],
    price: typeof price === 'number' ? price : null,
    rawPriceText: typeof rawPriceText === 'string' ? rawPriceText : null,
    supplierName: typeof supplierName === 'string' ? supplierName : null,
    sourceUrl: typeof sourceUrl === 'string' ? sourceUrl : null,
    confidence: typeof confidence === 'string' ? confidence : 'low',
    warnings: Array.isArray(warnings) ? warnings.filter((w: unknown) => typeof w === 'string') : [],
    options: Array.isArray(options) ? options : [],
    variants: Array.isArray(variants) ? variants : [],
    createdAt: new Date(),
  });

  res.json({ success: true, id: insertedId.toString() });
});

router.get('/imports/draft/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    res.status(404).json({ success: false, message: 'Import draft not found or expired' });
    return;
  }

  const db = getDb();
  const draft = await db.collection('pending_import_drafts').findOneAndDelete({
    _id: new ObjectId(req.params.id),
    storeId: new ObjectId(req.user!.storeId),
  });

  if (!draft) {
    res.status(404).json({ success: false, message: 'Import draft not found or expired' });
    return;
  }

  const { _id, storeId, createdAt, ...rest } = draft;
  // The extension reads prices in dollars, and stores sell in Taka.
  if (typeof rest.price === 'number') {
    rest.warnings = [...(rest.warnings ?? []), `The supplier’s price is ${rest.rawPriceText ?? `$${rest.price}`}. Set your own in Taka.`];
    rest.price = null;
  }
  // Its pictures are links to the supplier's site, which don't last. Keep copies.
  res.json({ success: true, draft: await saveDraftPictures(db, storeId, rest as any).catch(() => rest) });
});

const linkLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  keyGenerator: (req) => (req as AuthenticatedRequest).user!.storeId,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'That’s a lot of links at once. Wait a few minutes and try again.' },
});

// Reads a product from a page on another website. Only its pictures are saved:
// the answer fills in the Add product form for the merchant to check.
router.post('/imports/link', requireAuth, linkLimiter, async (req: AuthenticatedRequest, res) => {
  try {
    res.json({ success: true, draft: await importFromLink(getDb(), new ObjectId(req.user!.storeId), req.body?.url) });
  } catch (error) {
    if (!(error instanceof LinkError)) console.error('Link import failed:', error);
    res.status(400).json({ success: false, message: error instanceof LinkError ? error.message : 'We couldn’t read that page. Check the link and try again' });
  }
});

const importLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 1000,
  keyGenerator: (req) => (req as AuthenticatedRequest).user!.storeId,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'That’s a lot of importing at once. Wait a few minutes, then import the file again.' },
});

// A few products from a spreadsheet at a time, with an answer for each, so one
// bad product doesn't hold up the rest.
router.post('/import', requireAuth, importLimiter, async (req: AuthenticatedRequest, res) => {
  const items: unknown[] = Array.isArray(req.body?.products) ? req.body.products : [];
  if (!items.length || items.length > MAX_PRODUCTS) {
    res.status(400).json({ success: false, message: `Send 1 to ${MAX_PRODUCTS} products at a time` });
    return;
  }
  const db = getDb();
  const storeId = new ObjectId(req.user!.storeId);
  const results = [];
  for (const item of items) {
    try {
      const { created, product, warnings, edits } = await importProduct(db, storeId, item);
      dispatchIntegrationWebhook(storeId, created ? 'products/create' : 'products/update', serializeProduct(product));
      reportStockEdits(storeId, product._id.toString(), edits);
      results.push({ ok: true, created, warnings });
    } catch (error) {
      if (!(error instanceof ImportError)) console.error('Product import failed:', error);
      results.push({ ok: false, message: error instanceof ImportError ? error.message : 'Something went wrong. Try this one again' });
    }
  }
  if (results.some((r) => r.ok)) scheduleCatalogSync(storeId);
  res.json({ success: true, results });
});

router.post('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const storeId = new ObjectId(req.user!.storeId);
    const fields = await withSkus(db, storeId, buildProductFields(req.body));
    const handle = await createUniqueHandle(db, 'products', storeId, fields.title);
    const now = new Date();
    const result = await db.collection('products').insertOne({
      storeId,
      handle,
      ...fields,
      createdAt: now,
      updatedAt: now,
    });

    const product = await db.collection('products').findOne({ _id: result.insertedId });
    const serialized = serializeProduct(product);
    dispatchIntegrationWebhook(storeId, 'products/create', serialized);
    scheduleCatalogSync(storeId);
    res.status(201).json({ success: true, product: serialized });
  } catch (error) {
    res.status(400).json({ success: false, message: (error as Error).message });
  }
});

// Copies a product, like Shopify's Duplicate: the merchant picks what comes
// along. Price, description, options and variants always do.
router.post('/:id/duplicate', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    res.status(404).json({ success: false, message: 'Product not found' });
    return;
  }
  const db = getDb();
  const storeId = new ObjectId(req.user!.storeId);
  const source = await db.collection('products').findOne({ _id: new ObjectId(req.params.id), storeId });
  if (!source) {
    res.status(404).json({ success: false, message: 'Product not found' });
    return;
  }
  const body = req.body ?? {};
  const keep = (name: string, fallback: boolean) => (typeof body[name] === 'boolean' ? body[name] : fallback);
  const media = keep('media', true);
  const skus = keep('skus', false);
  const stock = keep('stock', false);
  const collections = keep('collections', true);
  // A count left behind starts at 0; a product that isn't counted stays that way.
  const startStock = (n: unknown) => (typeof n === 'number' && !stock && n < UNCOUNTED_FROM ? 0 : n);

  try {
    const fields = await withSkus(
      db,
      storeId,
      buildProductFields({
        title: typeof body.title === 'string' && body.title.trim() ? body.title : `Copy of ${source.title}`,
        description: source.description,
        media: media ? source.media : [],
        category: source.category,
        price: source.price,
        compareAtPrice: source.compareAtPrice,
        sku: skus ? source.sku : '',
        options: source.options,
        variants: (source.variants ?? []).map((v: any) => ({
          ...v,
          // A price left empty may be stored as null, which would read as 0.
          price: v.price ?? undefined,
          sku: skus ? v.sku : undefined,
          available: startStock(v.available),
          image: media ? v.image : null,
        })),
        collections: collections ? (source.collections ?? []).map(String) : [],
        available: typeof source.available === 'number' ? startStock(source.available) : null,
      }),
    );
    const handle = await createUniqueHandle(db, 'products', storeId, fields.title);
    const now = new Date();
    const { insertedId } = await db.collection('products').insertOne({ storeId, handle, ...fields, createdAt: now, updatedAt: now });
    const serialized = serializeProduct(await db.collection('products').findOne({ _id: insertedId }));
    dispatchIntegrationWebhook(storeId, 'products/create', serialized);
    scheduleCatalogSync(storeId);
    res.status(201).json({ success: true, product: serialized });
  } catch (error) {
    res.status(400).json({ success: false, message: (error as Error).message });
  }
});

const MAX_BULK = 500;

// Several products at once from the products list: delete them, or add them
// to a collection or take them out of one.
router.post('/bulk', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { action, ids, collectionId } = req.body ?? {};
  const productIds = Array.isArray(ids) ? [...new Set(ids.filter((id: unknown) => typeof id === 'string' && ObjectId.isValid(id)))] : [];
  if (!productIds.length || productIds.length > MAX_BULK) {
    res.status(400).json({ success: false, message: `Pick 1 to ${MAX_BULK} products` });
    return;
  }
  const db = getDb();
  const storeId = new ObjectId(req.user!.storeId);
  const filter = { storeId, _id: { $in: productIds.map((id) => new ObjectId(id as string)) } };

  if (action === 'delete') {
    const result = await db.collection('products').deleteMany(filter);
    for (const id of productIds) dispatchIntegrationWebhook(storeId, 'products/delete', { id });
    scheduleCatalogSync(storeId);
    res.json({ success: true, count: result.deletedCount });
    return;
  }

  if (action === 'addToCollection' || action === 'removeFromCollection') {
    const collection =
      typeof collectionId === 'string' && ObjectId.isValid(collectionId)
        ? await db.collection('collections').findOne({ _id: new ObjectId(collectionId), storeId }, { projection: { _id: 1 } })
        : null;
    if (!collection) {
      res.status(404).json({ success: false, message: 'Collection not found' });
      return;
    }
    const change = action === 'addToCollection' ? { $addToSet: { collections: collectionId } } : { $pull: { collections: collectionId } };
    const result = await db.collection('products').updateMany(filter, { ...change, $set: { updatedAt: new Date() } } as any);
    const changed = await db.collection('products').find(filter).toArray();
    for (const product of changed) dispatchIntegrationWebhook(storeId, 'products/update', serializeProduct(product));
    scheduleCatalogSync(storeId);
    res.json({ success: true, count: result.modifiedCount });
    return;
  }

  res.status(400).json({ success: false, message: 'Unknown action' });
});

router.patch('/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const db = getDb();
    const storeId = new ObjectId(req.user!.storeId);
    const filter = { _id: new ObjectId(req.params.id), storeId };
    // Matching on the stock makes sure no order took any in between; if one did, work it out again.
    let result = null;
    let edits: StockEdit[] = [];
    for (let attempt = 0; attempt < 5 && !result; attempt += 1) {
      const current = await db.collection('products').findOne(filter);
      if (!current) break;
      const edited = applyStockEdits(current, req.body);
      edits = edited.edits;
      const unchanged = {
        ...filter,
        ...(current.variants ? { variants: current.variants } : {}),
        // A product without options counts its stock on itself.
        ...(typeof current.available === 'number' ? { available: current.available } : {}),
      };
      result = await db.collection('products').findOneAndUpdate(
        unchanged,
        { $set: { ...(await withSkus(db, storeId, buildProductFields(edited.body), current._id)), updatedAt: new Date() } },
        { returnDocument: 'after' },
      );
    }

    if (!result) {
      res.status(404).json({ success: false, message: 'Product not found' });
      return;
    }

    const serialized = serializeProduct(result);
    dispatchIntegrationWebhook(storeId, 'products/update', serialized);
    reportStockEdits(storeId, req.params.id, edits);
    scheduleCatalogSync(storeId);
    res.json({ success: true, product: serialized });
  } catch (error) {
    res.status(400).json({ success: false, message: (error as Error).message });
  }
});

router.delete('/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.user!.storeId);
  let result;
  try {
    result = await db.collection('products').deleteOne({
      _id: new ObjectId(req.params.id),
      storeId,
    });
  } catch {
    res.status(400).json({ success: false, message: 'Invalid product id' });
    return;
  }

  if (result.deletedCount === 0) {
    res.status(404).json({ success: false, message: 'Product not found' });
    return;
  }

  dispatchIntegrationWebhook(storeId, 'products/delete', { id: req.params.id });
  scheduleCatalogSync(storeId);
  res.json({ success: true });
});

export default router;
