// Customers are built from orders (checkout is guest COD: name, phone,
// address, optional email), one per store per phone number, plus any the
// merchant adds by hand. Each customer document carries its order stats
// (count, amount spent, first/last order) so the admin list can filter, sort
// and paginate in Mongo instead of re-scanning every order per request.
//
// Stats are recomputed from the orders themselves (never incremented), so a
// retried write or a status change can't drift them:
// - on every new order (storefrontRoutes.ts)
// - on every order status change (orderRoutes.ts)
// - once per store, lazily, to backfill orders placed before this existed.
import type { Db, ObjectId } from 'mongodb';

/**
 * Bangladeshi mobile numbers arrive as 01712345678, +8801712345678,
 * 8801712345678, 1712345678 or with spaces/dashes — all the same person.
 * Normalised to the local 11-digit form when it looks Bangladeshi; any
 * other number keeps its digits (with a leading + if it had one).
 */
export function normalizePhone(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  let digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (digits.startsWith('880') && digits.length === 13) return `0${digits.slice(3)}`;
  if (digits.length === 10 && digits.startsWith('1')) return `0${digits}`;
  if (digits.length === 11 && digits.startsWith('01')) return digits;
  return trimmed.startsWith('+') ? `+${digits}` : digits;
}

/** The identity a customer is merged on: phone, else email, else name. */
export function customerKeyFor(c: { phone?: unknown; email?: unknown; name?: unknown } | null | undefined): string {
  const phone = normalizePhone(c?.phone);
  if (phone) return `phone:${phone}`;
  const email = typeof c?.email === 'string' ? c.email.trim().toLowerCase() : '';
  if (email) return `email:${email}`;
  const name = typeof c?.name === 'string' ? c.name.trim().toLowerCase() : '';
  return name ? `name:${name}` : '';
}

interface OrderStats {
  ordersCount: number;
  cancelledCount: number;
  amountSpent: number;
  firstOrderAt: Date | null;
  lastOrderAt: Date | null;
  latest: any | null;
}

async function statsFor(db: Db, storeId: ObjectId, key: string): Promise<OrderStats> {
  const [row] = await db
    .collection('orders')
    .aggregate([
      { $match: { storeId, customerKey: key } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: null,
          ordersCount: { $sum: 1 },
          cancelledCount: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 1, 0] } },
          // Cancelled COD orders were never paid, so they don't count as spent.
          amountSpent: { $sum: { $cond: [{ $eq: ['$status', 'cancelled'] }, 0, { $ifNull: ['$total', 0] }] } },
          firstOrderAt: { $min: '$createdAt' },
          lastOrderAt: { $max: '$createdAt' },
          latest: { $first: { customer: '$customer', shippingLabel: '$shippingLabel', id: '$_id' } },
        },
      },
    ])
    .toArray();
  if (!row) return { ordersCount: 0, cancelledCount: 0, amountSpent: 0, firstOrderAt: null, lastOrderAt: null, latest: null };
  return row as unknown as OrderStats;
}

/** Recomputes (or creates) the customer for `key` from that customer's orders. */
export async function syncCustomer(db: Db, storeId: ObjectId, key: string): Promise<void> {
  if (!key) return;
  const stats = await statsFor(db, storeId, key);
  const existing = await db.collection('customers').findOne({ storeId, key });
  if (!existing && !stats.ordersCount) return;

  const now = new Date();
  const set: Record<string, unknown> = {
    ordersCount: stats.ordersCount,
    cancelledCount: stats.cancelledCount,
    amountSpent: stats.amountSpent,
    firstOrderAt: stats.firstOrderAt,
    lastOrderAt: stats.lastOrderAt,
    lastOrderId: stats.latest?.id ?? null,
    updatedAt: now,
  };
  // Contact details follow the most recent order until the merchant edits
  // them by hand (profileLocked), so a typo fixed in the admin sticks.
  const c = stats.latest?.customer;
  if (c && !existing?.profileLocked) {
    const name = typeof c.name === 'string' ? c.name.trim() : '';
    set.name = name;
    set.nameLower = name.toLowerCase();
    set.phone = normalizePhone(c.phone) || existing?.phone || '';
    set.email = (typeof c.email === 'string' && c.email.trim()) || existing?.email || '';
    set.address = typeof c.address === 'string' ? c.address.trim() : existing?.address ?? '';
  }
  if (stats.latest?.shippingLabel) set.zone = stats.latest.shippingLabel;

  const update = {
    $set: set,
    $setOnInsert: { storeId, key, tags: [], note: '', source: 'order', profileLocked: false, createdAt: stats.firstOrderAt ?? now },
  };
  try {
    await db.collection('customers').updateOne({ storeId, key }, update, { upsert: true });
  } catch (err: any) {
    // Two orders from the same new customer at once: the other upsert won,
    // so this one is now a plain update.
    if (err?.code !== 11000) throw err;
    await db.collection('customers').updateOne({ storeId, key }, { $set: set });
  }
}

/** Fire-and-forget wrapper so a customer-sync hiccup never fails an order. */
export function syncCustomerQuietly(db: Db, storeId: ObjectId, key: string): void {
  syncCustomer(db, storeId, key).catch((err) => console.error('customer sync failed', err));
}

const SYNC_VERSION = 1;

/**
 * One-time (per store) backfill: stamps `customerKey` on orders that predate
 * it and builds every customer from them. Later orders keep customers in
 * sync on their own, so this only does real work the first time.
 */
export async function ensureCustomersSynced(db: Db, storeId: ObjectId): Promise<void> {
  const marker = await db.collection('customer_sync').findOne({ storeId });
  if (marker && marker.version >= SYNC_VERSION) return;

  const unkeyed = db.collection('orders').find({ storeId, customerKey: { $exists: false } }).project({ customer: 1 });
  for await (const o of unkeyed) {
    await db.collection('orders').updateOne({ _id: o._id }, { $set: { customerKey: customerKeyFor(o.customer) } });
  }
  const keys = (await db.collection('orders').distinct('customerKey', { storeId })) as string[];
  for (const key of keys) await syncCustomer(db, storeId, key);

  await db.collection('customer_sync').updateOne({ storeId }, { $set: { version: SYNC_VERSION, syncedAt: new Date() } }, { upsert: true });
}
