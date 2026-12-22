// Settings > Fraud protection, and blocking a buyer from an order. The checks
// themselves run on every order in utils/fraud.ts.
import { Router, type Router as RouterType } from 'express';
import { ObjectId } from 'mongodb';
import { requireAuth, type AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { getDb } from '../utils/db.js';
import { cleanFraudSettings, getFraudSettings, normaliseBlockValue, turnstileConfigured, type BlockType } from '../utils/fraud.js';

const router: RouterType = Router();

const BLOCK_TYPES = new Set<BlockType>(['phone', 'email', 'device', 'ip']);
const MAX_BLOCKLIST = 5000;

const serializeEntry = (e: any) => ({
  id: e._id.toString(),
  type: e.type as BlockType,
  value: e.value as string,
  label: (e.label as string) ?? e.value,
  orderId: e.orderId ? e.orderId.toString() : null,
  createdAt: e.createdAt,
});

router.get('/settings', requireAuth, async (req: AuthenticatedRequest, res) => {
  const settings = await getFraudSettings(new ObjectId(req.user!.storeId));
  res.json({ success: true, settings, botCheckAvailable: turnstileConfigured() });
});

router.put('/settings', requireAuth, async (req: AuthenticatedRequest, res) => {
  const storeId = new ObjectId(req.user!.storeId);
  const settings = cleanFraudSettings(req.body);
  await getDb()
    .collection('store_fraud')
    .updateOne({ storeId }, { $set: { ...settings, storeId, updatedAt: new Date() } }, { upsert: true });
  res.json({ success: true, settings, botCheckAvailable: turnstileConfigured() });
});

router.get('/blocklist', requireAuth, async (req: AuthenticatedRequest, res) => {
  const storeId = new ObjectId(req.user!.storeId);
  const entries = await getDb().collection('fraud_blocklist').find({ storeId }).sort({ createdAt: -1 }).limit(MAX_BLOCKLIST).toArray();
  res.json({ success: true, entries: entries.map(serializeEntry) });
});

router.post('/blocklist', requireAuth, async (req: AuthenticatedRequest, res) => {
  const storeId = new ObjectId(req.user!.storeId);
  const { type, value, label } = req.body ?? {};
  if (!BLOCK_TYPES.has(type) || typeof value !== 'string') {
    res.status(400).json({ success: false, message: 'Choose what to block and enter it' });
    return;
  }
  const normalised = normaliseBlockValue(type, value);
  if (!normalised) {
    res.status(400).json({ success: false, message: `That isn't a valid ${type === 'ip' ? 'IP address' : type}` });
    return;
  }
  const db = getDb();
  if ((await db.collection('fraud_blocklist').countDocuments({ storeId })) >= MAX_BLOCKLIST) {
    res.status(400).json({ success: false, message: `The blocklist is full (${MAX_BLOCKLIST} entries). Remove some first.` });
    return;
  }
  const entry = await db.collection('fraud_blocklist').findOneAndUpdate(
    { storeId, type, value: normalised },
    { $setOnInsert: { storeId, type, value: normalised, label: (typeof label === 'string' && label.trim() ? label : value).trim().slice(0, 120), orderId: null, createdAt: new Date() } },
    { upsert: true, returnDocument: 'after' },
  );
  res.status(201).json({ success: true, entry: serializeEntry(entry) });
});

router.delete('/blocklist/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    res.status(400).json({ success: false, message: 'Invalid id' });
    return;
  }
  const storeId = new ObjectId(req.user!.storeId);
  await getDb().collection('fraud_blocklist').deleteOne({ _id: new ObjectId(req.params.id), storeId });
  res.json({ success: true });
});

/** What blocking an order's buyer covers: phone, email and device. Not the IP, which many real shoppers can share. */
function orderIdentities(order: any): { type: BlockType; value: string; label: string }[] {
  const out: { type: BlockType; value: string; label: string }[] = [];
  const phone = order.signals?.phone ?? (order.customer?.phone ? normaliseBlockValue('phone', order.customer.phone) : null);
  if (phone) out.push({ type: 'phone', value: phone, label: order.customer?.phone ?? phone });
  const email = order.signals?.email ?? (order.customer?.email ? normaliseBlockValue('email', order.customer.email) : null);
  if (email) out.push({ type: 'email', value: email, label: order.customer?.email ?? email });
  if (order.signals?.deviceId) out.push({ type: 'device', value: order.signals.deviceId, label: `Device of ${order.customer?.name ?? 'this buyer'}` });
  return out;
}

async function findOrder(req: AuthenticatedRequest) {
  if (!ObjectId.isValid(req.params.id)) return null;
  return getDb().collection('orders').findOne({ _id: new ObjectId(req.params.id), storeId: new ObjectId(req.user!.storeId) });
}

router.post('/orders/:id/block', requireAuth, async (req: AuthenticatedRequest, res) => {
  const order = await findOrder(req);
  if (!order) {
    res.status(404).json({ success: false, message: 'Order not found' });
    return;
  }
  const storeId = order.storeId as ObjectId;
  const now = new Date();
  await Promise.all(
    orderIdentities(order).map((i) =>
      getDb()
        .collection('fraud_blocklist')
        .updateOne(
          { storeId, type: i.type, value: i.value },
          { $setOnInsert: { storeId, type: i.type, value: i.value, label: i.label.slice(0, 120), orderId: order._id, createdAt: now } },
          { upsert: true },
        ),
    ),
  );
  res.json({ success: true });
});

router.delete('/orders/:id/block', requireAuth, async (req: AuthenticatedRequest, res) => {
  const order = await findOrder(req);
  if (!order) {
    res.status(404).json({ success: false, message: 'Order not found' });
    return;
  }
  const ids = orderIdentities(order).map(({ type, value }) => ({ type, value }));
  if (ids.length) await getDb().collection('fraud_blocklist').deleteMany({ storeId: order.storeId, $or: ids });
  res.json({ success: true });
});

router.get('/events', requireAuth, async (req: AuthenticatedRequest, res) => {
  const storeId = new ObjectId(req.user!.storeId);
  const events = await getDb().collection('fraud_events').find({ storeId }).sort({ createdAt: -1 }).limit(100).toArray();
  res.json({
    success: true,
    events: events.map((e) => ({
      id: e._id.toString(),
      name: e.name,
      phone: e.phone,
      total: e.total,
      reason: e.reason,
      score: e.score ?? null,
      ip: e.signals?.ip ?? null,
      createdAt: e.createdAt,
    })),
  });
});

export default router;
