// The admin's Discounts page (utils/discounts.ts has the rules).
import { Router, type Router as RouterType } from 'express';
import { ObjectId } from 'mongodb';
import { requireAuth, type AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { getDb } from '../utils/db.js';
import { cleanDiscountInput, DiscountInputError, serializeDiscount, type DiscountDoc } from '../utils/discounts.js';

const router: RouterType = Router();

const discounts = () => getDb().collection<DiscountDoc>('discounts');

router.get('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const storeId = new ObjectId(req.user!.storeId);
  const [list, sales] = await Promise.all([
    discounts().find({ storeId }).sort({ createdAt: -1 }).toArray(),
    // What each code brought in, from orders that weren't cancelled.
    getDb()
      .collection('orders')
      .aggregate([
        { $match: { storeId, status: { $ne: 'cancelled' }, 'discount.codeLower': { $type: 'string' } } },
        { $group: { _id: '$discount.codeLower', orders: { $sum: 1 }, sales: { $sum: '$total' }, discounted: { $sum: '$discountTotal' } } },
      ])
      .toArray(),
  ]);
  const byCode = new Map(sales.map((s) => [s._id as string, s]));
  res.json({
    success: true,
    discounts: list.map((d) => {
      const s = byCode.get(d.codeLower);
      return { ...serializeDiscount(d), orders: s?.orders ?? 0, sales: s?.sales ?? 0, discounted: s?.discounted ?? 0 };
    }),
  });
});

router.post('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const storeId = new ObjectId(req.user!.storeId);
  try {
    const fields = cleanDiscountInput(req.body);
    const now = new Date();
    const doc = { _id: new ObjectId(), storeId, ...fields, usageCount: 0, createdAt: now, updatedAt: now };
    await discounts().insertOne(doc);
    res.status(201).json({ success: true, discount: serializeDiscount(doc) });
  } catch (error: any) {
    if (error?.code === 11000) {
      res.status(409).json({ success: false, message: 'You already have a discount with this code' });
      return;
    }
    if (error instanceof DiscountInputError) {
      res.status(400).json({ success: false, message: error.message });
      return;
    }
    console.error('Discount save failed:', error);
    res.status(500).json({ success: false, message: 'Couldn’t save the discount. Try again.' });
  }
});

router.patch('/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    res.status(404).json({ success: false, message: 'Discount not found' });
    return;
  }
  const storeId = new ObjectId(req.user!.storeId);
  try {
    const current = await discounts().findOne({ _id: new ObjectId(req.params.id), storeId });
    if (!current) {
      res.status(404).json({ success: false, message: 'Discount not found' });
      return;
    }
    // Turning it on or off alone keeps everything else as it is.
    const fields = Object.keys(req.body ?? {}).length === 1 && typeof req.body.disabled === 'boolean'
      ? { disabled: req.body.disabled }
      : cleanDiscountInput(req.body);
    const updated = await discounts().findOneAndUpdate(
      { _id: current._id, storeId },
      { $set: { ...fields, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
    res.json({ success: true, discount: serializeDiscount(updated!) });
  } catch (error: any) {
    if (error?.code === 11000) {
      res.status(409).json({ success: false, message: 'You already have a discount with this code' });
      return;
    }
    if (error instanceof DiscountInputError) {
      res.status(400).json({ success: false, message: error.message });
      return;
    }
    console.error('Discount save failed:', error);
    res.status(500).json({ success: false, message: 'Couldn’t save the discount. Try again.' });
  }
});

router.delete('/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  if (!ObjectId.isValid(req.params.id)) {
    res.status(404).json({ success: false, message: 'Discount not found' });
    return;
  }
  const result = await discounts().deleteOne({ _id: new ObjectId(req.params.id), storeId: new ObjectId(req.user!.storeId) });
  if (!result.deletedCount) {
    res.status(404).json({ success: false, message: 'Discount not found' });
    return;
  }
  res.json({ success: true });
});

export default router;
