import { Router, type Router as RouterType } from 'express';
import { ObjectId } from 'mongodb';
import rateLimit from 'express-rate-limit';
import { requireAuth, type AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { getDb } from '../utils/db.js';
import { createUniqueHandle } from '../utils/slugify.js';
import { buildProductFields, serializeProduct } from '../services/productService.js';
import { importProduct, ImportError, MAX_PRODUCTS } from '../services/productImport.js';
import { scheduleCatalogSync } from '../utils/metaCatalog.js';
import { dispatchIntegrationWebhook } from '../utils/integrationWebhooks.js';

const router: RouterType = Router();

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
  res.json({ success: true, draft: rest });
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
      const { created, product, warnings } = await importProduct(db, storeId, item);
      dispatchIntegrationWebhook(storeId, created ? 'products/create' : 'products/update', serializeProduct(product));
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
    const fields = buildProductFields(req.body);

    const db = getDb();
    const storeId = new ObjectId(req.user!.storeId);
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

router.patch('/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  try {
    const fields = buildProductFields(req.body);

    const db = getDb();
    const storeId = new ObjectId(req.user!.storeId);
    const result = await db.collection('products').findOneAndUpdate(
      { _id: new ObjectId(req.params.id), storeId },
      { $set: { ...fields, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );

    if (!result) {
      res.status(404).json({ success: false, message: 'Product not found' });
      return;
    }

    const serialized = serializeProduct(result);
    dispatchIntegrationWebhook(storeId, 'products/update', serialized);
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
