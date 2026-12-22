// The admin's Analytics and Marketing pages. Sales come from orders (cancelled
// ones never count); visits come from the store's tracker (utils/analytics.ts),
// which started counting when it shipped, so older periods show no sessions.
import { Router, type Router as RouterType } from 'express';
import { ObjectId, type Db } from 'mongodb';
import { requireAuth, type AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { getDb } from '../utils/db.js';
import { cleanTimeZone, localDay, msSinceMidnight } from '../utils/timeZone.js';

const router: RouterType = Router();

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const LIVE_MS = 5 * 60_000;
const RANGES = { today: 1, yesterday: 1, '7d': 7, '30d': 30, '90d': 90, '365d': 365 } as const;
type Range = keyof typeof RANGES;

interface Period {
  range: Range;
  start: Date;
  end: Date;
  prevStart: Date;
  hourly: boolean;
  /** Bucket labels, oldest first: YYYY-MM-DD, or 00..23 for one day. */
  buckets: string[];
  timeZone: string;
}

function periodOf(rangeParam: unknown, tzParam: unknown): Period {
  const timeZone = cleanTimeZone(tzParam);
  const range: Range = typeof rangeParam === 'string' && rangeParam in RANGES ? (rangeParam as Range) : '30d';
  const now = new Date();
  const startOfToday = new Date(now.getTime() - msSinceMidnight(now, timeZone));
  const days = RANGES[range];
  let start: Date;
  let end: Date;
  if (range === 'today') {
    start = startOfToday;
    end = now;
  } else if (range === 'yesterday') {
    start = new Date(startOfToday.getTime() - DAY_MS);
    end = startOfToday;
  } else {
    start = new Date(startOfToday.getTime() - (days - 1) * DAY_MS);
    end = now;
  }
  // The period before, as long. "Today" so far is compared with yesterday up to this time.
  const span = range === 'today' ? DAY_MS : days * DAY_MS;
  const prevStart = new Date(start.getTime() - span);
  const hourly = days === 1;
  const buckets = hourly
    ? Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0'))
    : Array.from({ length: days }, (_, i) => localDay(new Date(start.getTime() + i * DAY_MS + DAY_MS / 2), timeZone));
  return { range, start, end, prevStart, hourly, buckets, timeZone };
}

/** The previous period's end: for "today", the same time yesterday. */
const prevEnd = (p: Period) => (p.range === 'today' ? new Date(p.end.getTime() - DAY_MS) : p.start);

const bucketExpr = (field: string, p: Period) => ({
  $dateToString: { date: field, format: p.hourly ? '%H' : '%Y-%m-%d', timezone: p.timeZone },
});

const sold = (storeId: ObjectId, from: Date, to: Date) => ({ storeId, status: { $ne: 'cancelled' }, createdAt: { $gte: from, $lt: to } });
const visits = (storeId: ObjectId, from: Date, to: Date) => ({ storeId, startedAt: { $gte: from, $lt: to } });

async function orderTotals(db: Db, storeId: ObjectId, from: Date, to: Date) {
  const [row] = await db
    .collection('orders')
    .aggregate([
      { $match: sold(storeId, from, to) },
      {
        $group: {
          _id: null,
          sales: { $sum: '$total' },
          orders: { $sum: 1 },
          discounts: { $sum: { $ifNull: ['$discountTotal', 0] } },
          shipping: { $sum: { $ifNull: ['$shippingCost', 0] } },
          customers: { $addToSet: '$customerKey' },
        },
      },
    ])
    .toArray();
  return {
    sales: row?.sales ?? 0,
    orders: row?.orders ?? 0,
    discounts: row?.discounts ?? 0,
    shipping: row?.shipping ?? 0,
    customerKeys: ((row?.customers ?? []) as unknown[]).filter((k): k is string => typeof k === 'string' && !!k),
  };
}

async function sessionTotals(db: Db, storeId: ObjectId, from: Date, to: Date) {
  const [row] = await db
    .collection('analytics_sessions')
    .aggregate([
      { $match: visits(storeId, from, to) },
      {
        $group: {
          _id: null,
          sessions: { $sum: 1 },
          visitors: { $addToSet: '$visitorId' },
          cart: { $sum: { $cond: ['$cart', 1, 0] } },
          checkout: { $sum: { $cond: ['$checkout', 1, 0] } },
          converted: { $sum: { $cond: [{ $gt: [{ $ifNull: ['$orders', 0] }, 0] }, 1, 0] } },
          bounced: { $sum: { $cond: [{ $lte: ['$pageviews', 1] }, 1, 0] } },
          pageviews: { $sum: '$pageviews' },
        },
      },
      { $project: { _id: 0, sessions: 1, visitors: { $size: '$visitors' }, cart: 1, checkout: 1, converted: 1, bounced: 1, pageviews: 1 } },
    ])
    .toArray();
  return { sessions: 0, visitors: 0, cart: 0, checkout: 0, converted: 0, bounced: 0, pageviews: 0, ...row };
}

/** Customers who had ordered before, among those who ordered in the period. */
async function returningRate(db: Db, storeId: ObjectId, keys: string[], from: Date): Promise<number | null> {
  if (!keys.length) return null;
  const before = await db.collection('orders').distinct('customerKey', {
    storeId,
    customerKey: { $in: keys },
    createdAt: { $lt: from },
    status: { $ne: 'cancelled' },
  });
  return before.length / keys.length;
}

function series<T extends { _id: string }>(p: Period, rows: T[], pick: (row: T | undefined) => Record<string, number>) {
  const byBucket = new Map(rows.map((r) => [r._id, r]));
  return p.buckets.map((bucket) => ({ bucket, ...pick(byBucket.get(bucket)) }));
}

router.get('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.user!.storeId);
  const p = periodOf(req.query.range, req.query.tz);
  const pEnd = prevEnd(p);
  const sessions = db.collection('analytics_sessions');
  const orders = db.collection('orders');

  const [now, before, visitsNow, visitsBefore, salesByBucket, sessionsByBucket, prevSalesByBucket, devices, channels, landing, referrers, products, channelSales, firstSession] =
    await Promise.all([
      orderTotals(db, storeId, p.start, p.end),
      orderTotals(db, storeId, p.prevStart, pEnd),
      sessionTotals(db, storeId, p.start, p.end),
      sessionTotals(db, storeId, p.prevStart, pEnd),
      orders
        .aggregate([{ $match: sold(storeId, p.start, p.end) }, { $group: { _id: bucketExpr('$createdAt', p), sales: { $sum: '$total' }, orders: { $sum: 1 } } }])
        .toArray(),
      sessions
        .aggregate([{ $match: visits(storeId, p.start, p.end) }, { $group: { _id: bucketExpr('$startedAt', p), sessions: { $sum: 1 } } }])
        .toArray(),
      // The period before, laid over this one bucket by bucket.
      orders
        .aggregate([
          { $match: sold(storeId, p.prevStart, p.start) },
          { $group: { _id: { $floor: { $divide: [{ $subtract: ['$createdAt', p.prevStart] }, p.hourly ? HOUR_MS : DAY_MS] } }, sales: { $sum: '$total' } } },
        ])
        .toArray(),
      sessions
        .aggregate([
          { $match: visits(storeId, p.start, p.end) },
          { $group: { _id: '$device', sessions: { $sum: 1 }, converted: { $sum: { $cond: [{ $gt: [{ $ifNull: ['$orders', 0] }, 0] }, 1, 0] } } } },
          { $sort: { sessions: -1 } },
        ])
        .toArray(),
      sessions
        .aggregate([
          { $match: visits(storeId, p.start, p.end) },
          { $group: { _id: { channel: '$channel', type: '$channelType' }, sessions: { $sum: 1 } } },
          { $sort: { sessions: -1 } },
          { $limit: 8 },
        ])
        .toArray(),
      sessions
        .aggregate([
          { $match: visits(storeId, p.start, p.end) },
          {
            $group: {
              _id: '$landingPath',
              sessions: { $sum: 1 },
              converted: { $sum: { $cond: [{ $gt: [{ $ifNull: ['$orders', 0] }, 0] }, 1, 0] } },
            },
          },
          { $sort: { sessions: -1 } },
          { $limit: 8 },
        ])
        .toArray(),
      sessions
        .aggregate([
          { $match: { ...visits(storeId, p.start, p.end), referrer: { $type: 'string' } } },
          { $group: { _id: '$referrer', sessions: { $sum: 1 } } },
          { $sort: { sessions: -1 } },
          { $limit: 8 },
        ])
        .toArray(),
      orders
        .aggregate([
          { $match: sold(storeId, p.start, p.end) },
          { $project: { line: { $ifNull: ['$items', [{ productId: '$productId', title: null, quantity: '$quantity', lineTotal: '$subtotal' }]] } } },
          { $unwind: '$line' },
          { $match: { 'line.productId': { $ne: null } } },
          { $group: { _id: '$line.productId', title: { $last: '$line.title' }, sold: { $sum: '$line.quantity' }, sales: { $sum: '$line.lineTotal' } } },
          { $sort: { sales: -1 } },
          { $limit: 8 },
        ])
        .toArray(),
      orders
        .aggregate([
          { $match: sold(storeId, p.start, p.end) },
          { $group: { _id: { $ifNull: ['$attribution.channel', null] }, sales: { $sum: '$total' }, orders: { $sum: 1 } } },
          { $sort: { sales: -1 } },
        ])
        .toArray(),
      sessions.find({ storeId }).sort({ startedAt: 1 }).limit(1).project({ startedAt: 1 }).next(),
    ]);

  const productIds = products.map((r) => r._id).filter((id): id is ObjectId => id instanceof ObjectId);
  const productDocs = productIds.length
    ? await db.collection('products').find({ storeId, _id: { $in: productIds } }).project({ title: 1, media: 1 }).toArray()
    : [];
  const productById = new Map(productDocs.map((d) => [d._id.toString(), d]));
  const [returning, returningBefore] = await Promise.all([
    returningRate(db, storeId, now.customerKeys, p.start),
    returningRate(db, storeId, before.customerKeys, p.prevStart),
  ]);

  const prevByIndex = new Map(prevSalesByBucket.map((r) => [Number(r._id), r.sales as number]));
  const salesRows = series(p, salesByBucket as { _id: string; sales: number; orders: number }[], (r) => ({ sales: r?.sales ?? 0, orders: r?.orders ?? 0 }));
  const sessionRows = new Map((sessionsByBucket as { _id: string; sessions: number }[]).map((r) => [r._id, r.sessions]));

  const summary = (o: typeof now, v: typeof visitsNow, ret: number | null) => ({
    sales: o.sales,
    orders: o.orders,
    averageOrder: o.orders ? o.sales / o.orders : 0,
    discounts: o.discounts,
    sessions: v.sessions,
    visitors: v.visitors,
    conversionRate: v.sessions ? v.converted / v.sessions : null,
    returningRate: ret,
    bounceRate: v.sessions ? v.bounced / v.sessions : null,
    pageviews: v.pageviews,
  });

  res.json({
    success: true,
    analytics: {
      range: p.range,
      hourly: p.hourly,
      start: p.start,
      trackingSince: firstSession?.startedAt ?? null,
      current: summary(now, visitsNow, returning),
      previous: summary(before, visitsBefore, returningBefore),
      series: salesRows.map((row, i) => ({ ...row, previousSales: prevByIndex.get(i) ?? 0, sessions: sessionRows.get(row.bucket) ?? 0 })),
      funnel: { sessions: visitsNow.sessions, cart: visitsNow.cart, checkout: visitsNow.checkout, converted: visitsNow.converted },
      devices: devices.map((d) => ({ device: d._id ?? 'computer', sessions: d.sessions, converted: d.converted })),
      channels: channels.map((c) => ({ channel: c._id.channel, type: c._id.type, sessions: c.sessions })),
      landingPages: landing.map((l) => ({ path: l._id, sessions: l.sessions, converted: l.converted })),
      referrers: referrers.map((r) => ({ referrer: r._id, sessions: r.sessions })),
      products: products.map((r) => {
        const doc = productById.get(String(r._id));
        return {
          id: String(r._id),
          title: doc?.title ?? r.title ?? 'Deleted product',
          image: doc?.media?.find((m: any) => m.type === 'image')?.url ?? null,
          sold: r.sold,
          sales: r.sales,
        };
      }),
      salesByChannel: channelSales.map((c) => ({ channel: c._id ?? null, sales: c.sales, orders: c.orders })),
    },
  });
});

// Who is on the store right now: visits with a page view in the last 5 minutes.
router.get('/live', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.user!.storeId);
  const timeZone = cleanTimeZone(req.query.tz);
  const now = new Date();
  const startOfToday = new Date(now.getTime() - msSinceMidnight(now, timeZone));
  const sessions = db.collection('analytics_sessions');
  const [active, today, sales] = await Promise.all([
    sessions
      .find({ storeId, lastAt: { $gte: new Date(now.getTime() - LIVE_MS) } })
      .project({ _id: 0, lastPath: 1, device: 1, channel: 1, cart: 1, checkout: 1 })
      .limit(500)
      .toArray(),
    sessions.countDocuments({ storeId, startedAt: { $gte: startOfToday } }),
    orderTotals(db, storeId, startOfToday, now),
  ]);
  const pages = new Map<string, number>();
  for (const s of active) pages.set(s.lastPath, (pages.get(s.lastPath) ?? 0) + 1);
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    success: true,
    live: {
      visitors: active.length,
      inCart: active.filter((s) => s.cart && !s.checkout).length,
      inCheckout: active.filter((s) => s.checkout).length,
      pages: [...pages].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([path, visitors]) => ({ path, visitors })),
      sessionsToday: today,
      salesToday: sales.sales,
      ordersToday: sales.orders,
    },
  });
});

// The Marketing page: what each channel and campaign brought in.
router.get('/marketing', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.user!.storeId);
  const p = periodOf(req.query.range, req.query.tz);
  const pEnd = prevEnd(p);
  const sessions = db.collection('analytics_sessions');
  const orders = db.collection('orders');
  const converted = { $sum: { $cond: [{ $gt: [{ $ifNull: ['$orders', 0] }, 0] }, 1, 0] } };

  const byChannel = (from: Date, to: Date) =>
    Promise.all([
      sessions
        .aggregate([
          { $match: visits(storeId, from, to) },
          { $group: { _id: { channel: '$channel', type: '$channelType' }, sessions: { $sum: 1 }, converted } },
        ])
        .toArray(),
      orders
        .aggregate([
          { $match: { ...sold(storeId, from, to), attribution: { $type: 'object' } } },
          { $group: { _id: { channel: '$attribution.channel', type: '$attribution.channelType' }, orders: { $sum: 1 }, sales: { $sum: '$total' } } },
        ])
        .toArray(),
    ]);

  const [[chSessions, chOrders], [prevSessions, prevOrders], campaignSessions, campaignOrders, untracked] = await Promise.all([
    byChannel(p.start, p.end),
    byChannel(p.prevStart, pEnd),
    sessions
      .aggregate([
        { $match: { ...visits(storeId, p.start, p.end), 'utm.campaign': { $type: 'string' } } },
        {
          $group: {
            _id: { campaign: '$utm.campaign', source: { $ifNull: ['$utm.source', ''] }, medium: { $ifNull: ['$utm.medium', ''] } },
            sessions: { $sum: 1 },
            converted,
          },
        },
        { $sort: { sessions: -1 } },
        { $limit: 50 },
      ])
      .toArray(),
    orders
      .aggregate([
        { $match: { ...sold(storeId, p.start, p.end), 'attribution.utm.campaign': { $type: 'string' } } },
        {
          $group: {
            _id: {
              campaign: '$attribution.utm.campaign',
              source: { $ifNull: ['$attribution.utm.source', ''] },
              medium: { $ifNull: ['$attribution.utm.medium', ''] },
            },
            orders: { $sum: 1 },
            sales: { $sum: '$total' },
          },
        },
      ])
      .toArray(),
    orders.aggregate([{ $match: { ...sold(storeId, p.start, p.end), attribution: { $not: { $type: 'object' } } } }, { $group: { _id: null, orders: { $sum: 1 }, sales: { $sum: '$total' } } }]).toArray(),
  ]);

  const key = (id: { channel?: string; campaign?: string; source?: string; medium?: string }) => JSON.stringify(id);
  function merge(sessionRows: any[], orderRows: any[]) {
    const rows = new Map<string, { id: any; sessions: number; converted: number; orders: number; sales: number }>();
    for (const s of sessionRows) rows.set(key(s._id), { id: s._id, sessions: s.sessions, converted: s.converted, orders: 0, sales: 0 });
    for (const o of orderRows) {
      const row = rows.get(key(o._id)) ?? { id: o._id, sessions: 0, converted: 0, orders: 0, sales: 0 };
      row.orders = o.orders;
      row.sales = o.sales;
      rows.set(key(o._id), row);
    }
    return [...rows.values()].sort((a, b) => b.sales - a.sales || b.sessions - a.sessions);
  }

  const channels = merge(chSessions, chOrders);
  const totals = (rows: ReturnType<typeof merge>) => {
    const marketing = rows.filter((r) => r.id.type && r.id.type !== 'direct');
    const sum = (list: typeof rows, f: 'sessions' | 'converted' | 'orders' | 'sales') => list.reduce((n, r) => n + r[f], 0);
    return {
      sessions: sum(marketing, 'sessions'),
      orders: sum(marketing, 'orders'),
      sales: sum(marketing, 'sales'),
      conversionRate: sum(marketing, 'sessions') ? sum(marketing, 'converted') / sum(marketing, 'sessions') : null,
      allSessions: sum(rows, 'sessions'),
      allSales: sum(rows, 'sales'),
    };
  };

  res.json({
    success: true,
    marketing: {
      range: p.range,
      current: totals(channels),
      previous: totals(merge(prevSessions, prevOrders)),
      channels: channels.map((r) => ({
        channel: r.id.channel,
        type: r.id.type,
        sessions: r.sessions,
        orders: r.orders,
        sales: r.sales,
        conversionRate: r.sessions ? r.converted / r.sessions : null,
      })),
      campaigns: merge(campaignSessions, campaignOrders).map((r) => ({
        campaign: r.id.campaign,
        source: r.id.source || null,
        medium: r.id.medium || null,
        sessions: r.sessions,
        orders: r.orders,
        sales: r.sales,
        conversionRate: r.sessions ? r.converted / r.sessions : null,
      })),
      untracked: { orders: untracked[0]?.orders ?? 0, sales: untracked[0]?.sales ?? 0 },
    },
  });
});

export default router;
