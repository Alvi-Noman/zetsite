// Admin customers: a Shopify-style list (saved views, search, filters, sort,
// pagination, CSV export, bulk tagging) and a per-customer detail with order
// history. Customers are built from orders — see utils/customers.ts.
import { Router, type Router as RouterType } from 'express';
import { ObjectId, type Filter, type Document, type Sort } from 'mongodb';
import { requireAuth, type AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { getDb } from '../utils/db.js';
import { customerKeyFor, ensureCustomersSynced, normalizePhone } from '../utils/customers.js';

const router: RouterType = Router();

const DAY = 24 * 60 * 60 * 1000;
const PAGE_SIZE = 50;
const MAX_TAGS = 30;

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function num(v: unknown): number | null {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function cleanTags(input: unknown): string[] {
  const list = Array.isArray(input) ? input : typeof input === 'string' ? input.split(',') : [];
  const out: string[] = [];
  for (const t of list) {
    const tag = typeof t === 'string' ? t.trim().slice(0, 40) : '';
    if (tag && !out.some((x) => x.toLowerCase() === tag.toLowerCase())) out.push(tag);
  }
  return out.slice(0, MAX_TAGS);
}

export const CUSTOMER_VIEWS = ['all', 'new', 'returning', 'inactive', 'cancelled'] as const;
type View = (typeof CUSTOMER_VIEWS)[number];

function viewFilter(view: View, now: number): Filter<Document> {
  switch (view) {
    case 'new':
      return { firstOrderAt: { $gte: new Date(now - 30 * DAY) } };
    case 'returning':
      return { ordersCount: { $gte: 2 } };
    case 'inactive':
      return { lastOrderAt: { $lt: new Date(now - 90 * DAY) } };
    case 'cancelled':
      return { cancelledCount: { $gte: 1 } };
    default:
      return {};
  }
}

/** Everything except the saved view — shared by the list, its view counts and the export. */
function buildFilter(storeId: ObjectId, q: Record<string, unknown>, now: number): Filter<Document> {
  const and: Filter<Document>[] = [{ storeId }];

  const search = typeof q.q === 'string' ? q.q.trim().slice(0, 100) : '';
  if (search) {
    const rx = { $regex: escapeRegex(search), $options: 'i' };
    const or: Filter<Document>[] = [{ name: rx }, { email: rx }, { address: rx }, { phone: rx }, { tags: rx }];
    const phone = normalizePhone(search);
    if (phone.replace(/\D/g, '').length >= 4) or.push({ phone: { $regex: escapeRegex(phone.replace(/^0/, '')) } });
    and.push({ $or: or });
  }

  const minSpent = num(q.minSpent);
  const maxSpent = num(q.maxSpent);
  if (minSpent !== null || maxSpent !== null) {
    and.push({ amountSpent: { ...(minSpent !== null ? { $gte: minSpent } : {}), ...(maxSpent !== null ? { $lte: maxSpent } : {}) } });
  }
  const minOrders = num(q.minOrders);
  const maxOrders = num(q.maxOrders);
  if (minOrders !== null || maxOrders !== null) {
    and.push({ ordersCount: { ...(minOrders !== null ? { $gte: minOrders } : {}), ...(maxOrders !== null ? { $lte: maxOrders } : {}) } });
  }

  const lastOrder = typeof q.lastOrder === 'string' ? q.lastOrder : '';
  if (lastOrder === 'none') and.push({ $or: [{ lastOrderAt: null }, { lastOrderAt: { $exists: false } }] });
  else if (lastOrder === 'over90') and.push({ lastOrderAt: { $lt: new Date(now - 90 * DAY) } });
  else if (['7', '30', '90'].includes(lastOrder)) and.push({ lastOrderAt: { $gte: new Date(now - Number(lastOrder) * DAY) } });

  const since = typeof q.since === 'string' ? q.since : '';
  if (['7', '30', '90', '365'].includes(since)) and.push({ createdAt: { $gte: new Date(now - Number(since) * DAY) } });

  const zones = typeof q.zone === 'string' && q.zone ? q.zone.split('|').filter(Boolean).slice(0, 20) : [];
  if (zones.length) and.push({ zone: { $in: zones } });

  const tags = cleanTags(q.tags);
  if (tags.length) and.push({ tags: { $in: tags } });

  if (q.hasEmail === 'yes') and.push({ email: { $nin: ['', null] } });
  else if (q.hasEmail === 'no') and.push({ $or: [{ email: '' }, { email: null }, { email: { $exists: false } }] });

  return { $and: and };
}

const SORTS: Record<string, Sort> = {
  last_order_desc: { lastOrderAt: -1, _id: -1 },
  last_order_asc: { lastOrderAt: 1, _id: 1 },
  spent_desc: { amountSpent: -1, _id: -1 },
  spent_asc: { amountSpent: 1, _id: 1 },
  orders_desc: { ordersCount: -1, _id: -1 },
  orders_asc: { ordersCount: 1, _id: 1 },
  name_asc: { nameLower: 1, _id: 1 },
  name_desc: { nameLower: -1, _id: -1 },
  created_desc: { createdAt: -1, _id: -1 },
  created_asc: { createdAt: 1, _id: 1 },
};

function serialize(c: any) {
  return {
    id: c._id.toString(),
    name: c.name ?? '',
    phone: c.phone ?? '',
    email: c.email ?? '',
    address: c.address ?? '',
    zone: c.zone ?? '',
    tags: c.tags ?? [],
    note: c.note ?? '',
    source: c.source ?? 'order',
    ordersCount: c.ordersCount ?? 0,
    cancelledCount: c.cancelledCount ?? 0,
    amountSpent: c.amountSpent ?? 0,
    firstOrderAt: c.firstOrderAt ?? null,
    lastOrderAt: c.lastOrderAt ?? null,
    createdAt: c.createdAt,
  };
}

function parseView(v: unknown): View {
  return CUSTOMER_VIEWS.includes(v as View) ? (v as View) : 'all';
}

router.get('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.user!.storeId);
  await ensureCustomersSynced(db, storeId);

  const now = Date.now();
  const base = buildFilter(storeId, req.query, now);
  const view = parseView(req.query.view);
  const filter = { $and: [base, viewFilter(view, now)] };
  const sort = SORTS[String(req.query.sort)] ?? SORTS.last_order_desc;
  const page = Math.max(1, Math.floor(num(req.query.page) ?? 1));

  const col = db.collection('customers');
  const [rows, total, viewCounts, zones, tags, storeTotal] = await Promise.all([
    col.find(filter).sort(sort).skip((page - 1) * PAGE_SIZE).limit(PAGE_SIZE).toArray(),
    col.countDocuments(filter),
    Promise.all(CUSTOMER_VIEWS.map((v) => col.countDocuments({ $and: [base, viewFilter(v, now)] }))),
    col.distinct('zone', { storeId }),
    col.distinct('tags', { storeId }),
    col.countDocuments({ storeId }),
  ]);

  res.json({
    success: true,
    customers: rows.map(serialize),
    total,
    page,
    pageSize: PAGE_SIZE,
    storeTotal,
    viewCounts: Object.fromEntries(CUSTOMER_VIEWS.map((v, i) => [v, viewCounts[i]])),
    facets: { zones: (zones as string[]).filter(Boolean).sort(), tags: (tags as string[]).filter(Boolean).sort((a, b) => a.localeCompare(b)) },
  });
});

function csvCell(v: unknown): string {
  let s = v === null || v === undefined ? '' : v instanceof Date ? v.toISOString() : String(v);
  // Neutralise spreadsheet formula injection from customer-typed text.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

router.get('/export', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.user!.storeId);
  await ensureCustomersSynced(db, storeId);
  const now = Date.now();
  const filter = { $and: [buildFilter(storeId, req.query, now), viewFilter(parseView(req.query.view), now)] };
  const sort = SORTS[String(req.query.sort)] ?? SORTS.last_order_desc;
  const rows = await db.collection('customers').find(filter).sort(sort).limit(50000).toArray();

  const header = ['Name', 'Phone', 'Email', 'Address', 'Delivery zone', 'Orders', 'Cancelled orders', 'Amount spent', 'First order', 'Last order', 'Customer since', 'Tags', 'Note'];
  const lines = [header.join(',')];
  for (const c of rows) {
    lines.push(
      [c.name, c.phone, c.email, c.address, c.zone, c.ordersCount ?? 0, c.cancelledCount ?? 0, c.amountSpent ?? 0, c.firstOrderAt, c.lastOrderAt, c.createdAt, (c.tags ?? []).join(', '), c.note]
        .map(csvCell)
        .join(','),
    );
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="customers-${new Date().toISOString().slice(0, 10)}.csv"`);
  // BOM so Excel opens Bangla names as UTF-8.
  res.send(`﻿${lines.join('\r\n')}`);
});

router.post('/', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.user!.storeId);
  await ensureCustomersSynced(db, storeId);
  const body = req.body ?? {};
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
  const phone = normalizePhone(body.phone);
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase().slice(0, 200) : '';
  if (!name) {
    res.status(400).json({ success: false, message: 'Name is required' });
    return;
  }
  if (!phone && !email) {
    res.status(400).json({ success: false, message: 'Add a phone number or an email' });
    return;
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ success: false, message: 'Enter a valid email' });
    return;
  }
  const key = customerKeyFor({ phone, email, name });
  if (await db.collection('customers').findOne({ storeId, key })) {
    res.status(409).json({ success: false, message: 'A customer with this phone number already exists' });
    return;
  }
  const now = new Date();
  const doc = {
    storeId,
    key,
    name,
    nameLower: name.toLowerCase(),
    phone,
    email,
    address: typeof body.address === 'string' ? body.address.trim().slice(0, 2000) : '',
    zone: '',
    tags: cleanTags(body.tags),
    note: typeof body.note === 'string' ? body.note.trim().slice(0, 5000) : '',
    source: 'manual',
    profileLocked: true,
    ordersCount: 0,
    cancelledCount: 0,
    amountSpent: 0,
    firstOrderAt: null,
    lastOrderAt: null,
    createdAt: now,
    updatedAt: now,
  };
  const result = await db.collection('customers').insertOne(doc);
  res.status(201).json({ success: true, customer: serialize({ ...doc, _id: result.insertedId }) });
});

router.post('/bulk-tags', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.user!.storeId);
  const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).filter((id: unknown) => typeof id === 'string' && ObjectId.isValid(id)).slice(0, 500).map((id: string) => new ObjectId(id));
  const add = cleanTags(req.body?.add);
  const remove = cleanTags(req.body?.remove);
  if (!ids.length || (!add.length && !remove.length)) {
    res.status(400).json({ success: false, message: 'Pick customers and tags' });
    return;
  }
  const col = db.collection('customers');
  if (add.length) await col.updateMany({ storeId, _id: { $in: ids } }, { $addToSet: { tags: { $each: add } }, $set: { updatedAt: new Date() } });
  if (remove.length) await col.updateMany({ storeId, _id: { $in: ids } }, { $pull: { tags: { $in: remove } } as any, $set: { updatedAt: new Date() } });
  res.json({ success: true });
});

async function findOwned(storeId: ObjectId, id: string) {
  if (!ObjectId.isValid(id)) return null;
  return getDb().collection('customers').findOne({ _id: new ObjectId(id), storeId });
}

router.get('/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.user!.storeId);
  const customer = await findOwned(storeId, req.params.id);
  if (!customer) {
    res.status(404).json({ success: false, message: 'Customer not found' });
    return;
  }
  const orders = await db.collection('orders').find({ storeId, customerKey: customer.key }).sort({ createdAt: -1 }).limit(100).toArray();
  res.json({
    success: true,
    customer: serialize(customer),
    orders: orders.map((o) => {
      const items = Array.isArray(o.items) && o.items.length ? o.items : [{ title: 'Item', quantity: o.quantity ?? 1, variantLabel: o.variantLabel ?? null, image: null }];
      return {
        id: o._id.toString(),
        createdAt: o.createdAt,
        status: o.status,
        total: o.total ?? 0,
        shippingLabel: o.shippingLabel ?? '',
        address: o.customer?.address ?? '',
        items: items.map((i: any) => ({ title: i.title, quantity: i.quantity, variantLabel: i.variantLabel ?? null, image: i.image ?? null })),
      };
    }),
  });
});

router.put('/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.user!.storeId);
  const customer = await findOwned(storeId, req.params.id);
  if (!customer) {
    res.status(404).json({ success: false, message: 'Customer not found' });
    return;
  }
  const body = req.body ?? {};
  const set: Record<string, unknown> = { updatedAt: new Date() };

  if (typeof body.name === 'string') {
    const name = body.name.trim().slice(0, 120);
    if (!name) {
      res.status(400).json({ success: false, message: 'Name is required' });
      return;
    }
    set.name = name;
    set.nameLower = name.toLowerCase();
    set.profileLocked = true;
  }
  if (typeof body.email === 'string') {
    const email = body.email.trim().toLowerCase().slice(0, 200);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      res.status(400).json({ success: false, message: 'Enter a valid email' });
      return;
    }
    set.email = email;
    set.profileLocked = true;
  }
  if (typeof body.address === 'string') {
    set.address = body.address.trim().slice(0, 2000);
    set.profileLocked = true;
  }
  if (typeof body.phone === 'string') {
    const phone = normalizePhone(body.phone);
    if (phone !== customer.phone) {
      // Orders are matched to a customer by phone, so the number of a
      // customer who has orders is fixed — a new number is a new customer.
      if ((customer.ordersCount ?? 0) > 0) {
        res.status(400).json({ success: false, message: 'The phone number of a customer with orders can’t be changed' });
        return;
      }
      const key = customerKeyFor({ phone, email: (set.email as string) ?? customer.email, name: (set.name as string) ?? customer.name });
      if (await db.collection('customers').findOne({ storeId, key, _id: { $ne: customer._id } })) {
        res.status(409).json({ success: false, message: 'A customer with this phone number already exists' });
        return;
      }
      set.phone = phone;
      set.key = key;
    }
  }
  if (body.tags !== undefined) set.tags = cleanTags(body.tags);
  if (typeof body.note === 'string') set.note = body.note.trim().slice(0, 5000);

  await db.collection('customers').updateOne({ _id: customer._id, storeId }, { $set: set });
  const updated = await db.collection('customers').findOne({ _id: customer._id, storeId });
  res.json({ success: true, customer: serialize(updated) });
});

router.delete('/:id', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.user!.storeId);
  const customer = await findOwned(storeId, req.params.id);
  if (!customer) {
    res.status(404).json({ success: false, message: 'Customer not found' });
    return;
  }
  // Same rule as Shopify: a customer with order history stays, so the
  // orders keep pointing at someone.
  if ((customer.ordersCount ?? 0) > 0) {
    res.status(400).json({ success: false, message: 'Customers with orders can’t be deleted' });
    return;
  }
  await db.collection('customers').deleteOne({ _id: customer._id, storeId });
  res.json({ success: true });
});

export default router;
