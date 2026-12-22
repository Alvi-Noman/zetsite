import { Router, type Router as RouterType } from 'express';
import { ObjectId } from 'mongodb';
import { requireAuth, type AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { getDb } from '../utils/db.js';
import { dispatchIntegrationWebhook, getIntegrationConnection } from '../utils/integrationWebhooks.js';
import { customerKeyFor, syncCustomerQuietly } from '../utils/customers.js';

const router: RouterType = Router();

const ALLOWED_STATUSES = new Set(['new', 'confirmed', 'shipped', 'cancelled']);

router.get('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.user!.storeId);
  const orders = await db
    .collection('orders')
    .find({ storeId })
    .sort({ createdAt: -1 })
    .limit(200)
    .toArray();

  const productIds = [...new Set(orders.map((o) => o.productId?.toString()).filter(Boolean))].map(
    (id) => new ObjectId(id),
  );
  const products = productIds.length
    ? await db
        .collection('products')
        .find({ _id: { $in: productIds } })
        .project({ title: 1, media: 1 })
        .toArray()
    : [];
  const productById = new Map(products.map((p) => [p._id.toString(), p]));

  // Which of these orders' buyers are on the blocklist, by phone.
  const phones = [...new Set(orders.map((o) => o.signals?.phone).filter(Boolean))];
  const blockedPhones = phones.length
    ? new Set(
        (await db.collection('fraud_blocklist').find({ storeId, type: 'phone', value: { $in: phones } }).project({ value: 1 }).toArray()).map(
          (b) => b.value,
        ),
      )
    : new Set();

  res.json({
    success: true,
    orders: orders.map((o) => ({
      id: o._id.toString(),
      landingPageId: o.landingPageId ? o.landingPageId.toString() : null,
      productId: o.productId ? o.productId.toString() : null,
      productTitle: o.productId ? (productById.get(o.productId.toString())?.title ?? null) : null,
      productImage: o.productId ? (productById.get(o.productId.toString())?.media?.[0]?.url ?? null) : null,
      variantLabel: o.variantLabel ?? null,
      quantity: o.quantity,
      // All lines of a cart order (absent on legacy single-product orders).
      items: Array.isArray(o.items)
        ? o.items.map((i: any) => ({
            productId: i.productId?.toString?.() ?? null,
            title: i.title,
            image: i.image ?? null,
            variantLabel: i.variantLabel ?? null,
            quantity: i.quantity,
            unitPrice: i.unitPrice,
            lineTotal: i.lineTotal,
          }))
        : null,
      itemCount: typeof o.itemCount === 'number' ? o.itemCount : o.quantity,
      note: o.note ?? null,
      customer: o.customer,
      shippingLabel: o.shippingLabel,
      shippingCost: o.shippingCost,
      subtotal: o.subtotal,
      discount: o.discount ? { code: o.discount.code, amount: o.discount.amount } : null,
      total: o.total,
      status: o.status,
      // Where the order stands in zetsales, when it's managed there.
      fulfillment: o.fulfillment ?? null,
      // Fraud analysis (utils/fraud.ts); null on orders placed before it existed.
      risk: o.risk ? { score: o.risk.score, level: o.risk.level, reasons: o.risk.reasons, botCheck: o.risk.botCheck } : null,
      ip: o.signals?.ip ?? null,
      blocked: Boolean(o.signals?.phone && blockedPhones.has(o.signals.phone)),
      createdAt: o.createdAt,
    })),
  });
});

router.put('/:id/status', requireAuth, async (req: AuthenticatedRequest, res) => {
  const { status } = req.body ?? {};
  if (typeof status !== 'string' || !ALLOWED_STATUSES.has(status)) {
    res.status(400).json({ success: false, message: 'Invalid status' });
    return;
  }
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ success: false, message: 'Invalid order id' });
    return;
  }

  const db = getDb();
  const storeId = new ObjectId(req.user!.storeId);

  // While zetsales is connected it runs the orders. Changing one here too would
  // leave the two apps disagreeing about it.
  const managed = await getIntegrationConnection(storeId.toString()).catch(() => null);
  if (managed) {
    res.status(409).json({ success: false, message: 'This order is managed in ZetSales. Update it there.' });
    return;
  }

  const order = await db
    .collection('orders')
    .findOneAndUpdate({ _id: new ObjectId(req.params.id), storeId }, { $set: { status } }, { returnDocument: 'after' });

  if (!order) {
    res.status(404).json({ success: false, message: 'Order not found' });
    return;
  }
  // A cancelled order stops counting toward the customer's amount spent.
  syncCustomerQuietly(db, storeId, order.customerKey ?? customerKeyFor(order.customer));

  dispatchIntegrationWebhook(storeId, 'orders/updated', { id: req.params.id, status });
  res.json({ success: true });
});

export default router;
