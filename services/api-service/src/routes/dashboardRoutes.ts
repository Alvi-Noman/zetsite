import { Router, type Router as RouterType } from 'express';
import { ObjectId } from 'mongodb';
import { requireAuth, type AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { getDb } from '../utils/db.js';
import { getHomepageSpeed } from '../utils/storefrontSpeed.js';

const router: RouterType = Router();

const DAY_MS = 24 * 60 * 60 * 1000;
/** Two 30-day periods, so the chart can compare one with the one before. */
const DAYS = 60;

function cleanTimeZone(tz: unknown): string {
  if (typeof tz !== 'string' || tz.length > 64) return 'Asia/Dhaka';
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return tz;
  } catch {
    return 'Asia/Dhaka';
  }
}

/** YYYY-MM-DD in the merchant's time zone, matching Mongo's $dateToString. */
function localDay(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}

function msSinceMidnight(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: 'numeric', minute: 'numeric', second: 'numeric', hourCycle: 'h23' })
    .formatToParts(date)
    .reduce<Record<string, number>>((acc, p) => ({ ...acc, [p.type]: Number(p.value) }), {});
  return ((parts.hour * 60 + parts.minute) * 60 + parts.second) * 1000;
}

// Everything the admin home page shows, in one request. Cancelled orders never
// count as sales.
router.get('/summary', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.user!.storeId);
  const timeZone = cleanTimeZone(req.query.tz);
  const now = new Date();
  const startOfToday = new Date(now.getTime() - msSinceMidnight(now, timeZone));
  const since = new Date(startOfToday.getTime() - (DAYS - 1) * DAY_MS);
  const last30 = new Date(startOfToday.getTime() - 29 * DAY_MS);

  const orders = db.collection('orders');
  const sold = { storeId, status: { $ne: 'cancelled' } };
  const totals = {
    sales: { $sum: '$total' },
    orders: { $sum: 1 },
    items: { $sum: { $ifNull: ['$itemCount', { $ifNull: ['$quantity', 1] }] } },
  };

  const [byDay, yesterdayRows, recent, waiting, newOrders, readyToShip, best, sources, speed] = await Promise.all([
    orders
      .aggregate([
        { $match: { ...sold, createdAt: { $gte: since } } },
        { $group: { _id: { $dateToString: { date: '$createdAt', format: '%Y-%m-%d', timezone: timeZone } }, ...totals } },
      ])
      .toArray(),
    // Yesterday only up to this time of day, so a morning isn't compared with a whole day.
    orders
      .aggregate([
        {
          $match: {
            ...sold,
            createdAt: { $gte: new Date(startOfToday.getTime() - DAY_MS), $lte: new Date(now.getTime() - DAY_MS) },
          },
        },
        { $group: { _id: null, ...totals } },
      ])
      .toArray(),
    orders.find({ storeId }).sort({ createdAt: -1 }).limit(6).toArray(),
    orders.find({ storeId, status: 'new' }).sort({ createdAt: -1 }).limit(4).toArray(),
    orders.countDocuments({ storeId, status: 'new' }),
    orders.countDocuments({ storeId, status: 'confirmed' }),
    orders
      .aggregate([
        { $match: { ...sold, createdAt: { $gte: last30 } } },
        {
          // Orders from before carts existed carry one product at the top level.
          $project: {
            line: { $ifNull: ['$items', [{ productId: '$productId', quantity: '$quantity', lineTotal: '$subtotal' }]] },
          },
        },
        { $unwind: '$line' },
        { $match: { 'line.productId': { $ne: null } } },
        { $group: { _id: '$line.productId', sold: { $sum: '$line.quantity' }, sales: { $sum: '$line.lineTotal' } } },
        { $sort: { sales: -1 } },
        { $limit: 4 },
      ])
      .toArray(),
    orders
      .aggregate([
        { $match: { ...sold, createdAt: { $gte: last30 } } },
        { $group: { _id: { $ifNull: ['$landingPageId', null] }, orders: { $sum: 1 } } },
        { $sort: { orders: -1 } },
      ])
      .toArray(),
    getHomepageSpeed(db, storeId),
  ]);

  const productIds = new Map<string, ObjectId>();
  for (const id of [...best.map((b) => b._id), ...[...recent, ...waiting].map((o) => o.productId)]) {
    if (id) productIds.set(id.toString(), id);
  }
  const pageIds = sources.map((s) => s._id).filter(Boolean);
  const [products, landingPages] = await Promise.all([
    productIds.size
      ? db
          .collection('products')
          .find({ storeId, _id: { $in: [...productIds.values()] } })
          .project({ title: 1, media: 1 })
          .toArray()
      : [],
    pageIds.length
      ? db
          .collection('landing_pages')
          .find({ storeId, _id: { $in: pageIds } })
          .project({ title: 1 })
          .toArray()
      : [],
  ]);
  const productById = new Map(products.map((p) => [p._id.toString(), p]));
  const pageById = new Map(landingPages.map((p) => [p._id.toString(), p]));

  const dayById = new Map(byDay.map((d) => [d._id as string, d]));
  const daily = Array.from({ length: DAYS }, (_, i) => {
    // Noon, so a daylight-saving shift can't land on a neighbouring date.
    const date = localDay(new Date(since.getTime() + i * DAY_MS + DAY_MS / 2), timeZone);
    const d = dayById.get(date);
    return { date, sales: d?.sales ?? 0, orders: d?.orders ?? 0, items: d?.items ?? 0 };
  });
  const { date: _date, ...today } = daily[DAYS - 1];
  const yesterday = yesterdayRows[0];

  const orderSummary = (o: any) => ({
    id: o._id.toString(),
    customerName: o.customer?.name ?? '',
    title: o.items?.[0]?.title || productById.get(o.productId?.toString())?.title || 'Item',
    itemCount: o.itemCount ?? o.quantity ?? 1,
    total: o.total ?? 0,
    status: o.status,
    createdAt: o.createdAt,
  });

  // The three busiest landing pages by name, the rest together, and the store itself.
  const pages = sources.filter((s) => s._id);
  const restOrders = pages.slice(3).reduce((sum, s) => sum + s.orders, 0);
  const storeOrders = sources.find((s) => !s._id)?.orders ?? 0;

  res.json({
    success: true,
    summary: {
      today,
      yesterday: { sales: yesterday?.sales ?? 0, orders: yesterday?.orders ?? 0, items: yesterday?.items ?? 0 },
      daily,
      newOrders,
      readyToShip,
      waiting: waiting.map(orderSummary),
      recent: recent.map(orderSummary),
      bestSellers: best.map((b) => {
        const product = productById.get(b._id.toString());
        return {
          id: b._id.toString(),
          title: product?.title ?? 'Deleted product',
          image: product?.media?.find((m: any) => m.type === 'image')?.url ?? null,
          sold: b.sold,
          sales: b.sales,
        };
      }),
      sources: [
        ...(storeOrders ? [{ label: 'Online store', orders: storeOrders }] : []),
        ...pages.slice(0, restOrders ? 2 : 3).map((s) => ({
          label: pageById.get(s._id.toString())?.title ?? 'Deleted landing page',
          orders: s.orders,
        })),
        ...(restOrders ? [{ label: 'Other landing pages', orders: restOrders + pages[2].orders }] : []),
      ],
      speed,
    },
  });
});

export default router;
