// Discount codes, like Shopify's: a percentage or an amount off, or free
// shipping, on the whole order or on chosen products or collections, with an
// optional minimum, usage limit and dates. The admin makes them
// (routes/discountRoutes.ts); the store checks one at checkout and the order
// route applies it. The amount is always worked out here, never taken from
// the browser.
import { ObjectId, type Db } from 'mongodb';

export type DiscountType = 'percentage' | 'fixed' | 'free_shipping';
export type AppliesTo = 'order' | 'products' | 'collections';
export type Minimum = { type: 'none' } | { type: 'amount'; value: number } | { type: 'quantity'; value: number };

export interface DiscountDoc {
  _id: ObjectId;
  storeId: ObjectId;
  code: string;
  codeLower: string;
  type: DiscountType;
  /** Percent (1–100) or an amount in the store's currency; 0 for free shipping. */
  value: number;
  appliesTo: AppliesTo;
  productIds: string[];
  collectionIds: string[];
  minimum: Minimum;
  /** Uses in total; null for no limit. */
  usageLimit: number | null;
  oncePerCustomer: boolean;
  startsAt: Date;
  endsAt: Date | null;
  /** Turned off by the merchant. */
  disabled: boolean;
  usageCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export async function createDiscountIndexes(db: Db) {
  await db.collection('discounts').createIndex({ storeId: 1, codeLower: 1 }, { unique: true });
  await db.collection('discounts').createIndex({ storeId: 1, createdAt: -1 });
  await db.collection('orders').createIndex({ storeId: 1, 'discount.codeLower': 1, customerKey: 1 }, { sparse: true });
}

export class DiscountInputError extends Error {}

const CODE = /^[A-Za-z0-9_-]{2,40}$/;

/** Checks and cleans what the admin sent. Throws DiscountInputError with a message for the merchant. */
export function cleanDiscountInput(body: any) {
  const code = typeof body?.code === 'string' ? body.code.trim() : '';
  if (!CODE.test(code)) throw new DiscountInputError('Use 2 to 40 letters, numbers, dashes or underscores for the code');
  const type: DiscountType = ['percentage', 'fixed', 'free_shipping'].includes(body?.type) ? body.type : 'percentage';
  const value = type === 'free_shipping' ? 0 : Number(body?.value);
  if (type !== 'free_shipping' && (!Number.isFinite(value) || value <= 0)) throw new DiscountInputError('Enter how much the discount takes off');
  if (type === 'percentage' && value > 100) throw new DiscountInputError('A percentage can’t be more than 100');

  const appliesTo: AppliesTo = type === 'free_shipping' ? 'order' : ['order', 'products', 'collections'].includes(body?.appliesTo) ? body.appliesTo : 'order';
  const ids = (list: unknown) => (Array.isArray(list) ? [...new Set(list.filter((id): id is string => typeof id === 'string' && ObjectId.isValid(id)))].slice(0, 500) : []);
  const productIds = appliesTo === 'products' ? ids(body?.productIds) : [];
  const collectionIds = appliesTo === 'collections' ? ids(body?.collectionIds) : [];
  if (appliesTo === 'products' && !productIds.length) throw new DiscountInputError('Pick at least one product');
  if (appliesTo === 'collections' && !collectionIds.length) throw new DiscountInputError('Pick at least one collection');

  let minimum: Minimum = { type: 'none' };
  const minValue = Number(body?.minimum?.value);
  if (body?.minimum?.type === 'amount' || body?.minimum?.type === 'quantity') {
    if (!Number.isFinite(minValue) || minValue <= 0) throw new DiscountInputError('Enter the minimum');
    minimum = body.minimum.type === 'amount' ? { type: 'amount', value: minValue } : { type: 'quantity', value: Math.ceil(minValue) };
  }

  const limit = body?.usageLimit === null || body?.usageLimit === '' || body?.usageLimit === undefined ? null : Math.floor(Number(body.usageLimit));
  if (limit !== null && (!Number.isFinite(limit) || limit < 1)) throw new DiscountInputError('The usage limit must be 1 or more');

  const date = (v: unknown) => {
    if (v === null || v === undefined || v === '') return null;
    const d = new Date(String(v));
    return Number.isNaN(d.getTime()) ? undefined : d;
  };
  const startsAt = date(body?.startsAt) ?? new Date();
  const endsAt = date(body?.endsAt);
  if (endsAt === undefined) throw new DiscountInputError('That end date isn’t a date');
  if (endsAt && endsAt <= startsAt) throw new DiscountInputError('The end date must be after the start');

  return {
    code,
    codeLower: code.toLowerCase(),
    type,
    value,
    appliesTo,
    productIds,
    collectionIds,
    minimum,
    usageLimit: limit,
    oncePerCustomer: body?.oncePerCustomer === true,
    startsAt,
    endsAt: endsAt ?? null,
    disabled: body?.disabled === true,
  };
}

export function discountStatus(d: Pick<DiscountDoc, 'disabled' | 'startsAt' | 'endsAt' | 'usageLimit' | 'usageCount'>, now = new Date()) {
  if (d.disabled) return 'disabled';
  if (d.startsAt > now) return 'scheduled';
  if (d.endsAt && d.endsAt <= now) return 'expired';
  if (d.usageLimit !== null && d.usageCount >= d.usageLimit) return 'used_up';
  return 'active';
}

export function serializeDiscount(d: DiscountDoc) {
  return {
    id: d._id.toString(),
    code: d.code,
    type: d.type,
    value: d.value,
    appliesTo: d.appliesTo,
    productIds: d.productIds ?? [],
    collectionIds: d.collectionIds ?? [],
    minimum: d.minimum ?? { type: 'none' },
    usageLimit: d.usageLimit ?? null,
    oncePerCustomer: !!d.oncePerCustomer,
    startsAt: d.startsAt,
    endsAt: d.endsAt ?? null,
    disabled: !!d.disabled,
    usageCount: d.usageCount ?? 0,
    status: discountStatus(d),
    createdAt: d.createdAt,
  };
}

/** One line of the order being priced. */
export interface PricedLine {
  productId: string;
  collections: string[];
  quantity: number;
  lineTotal: number;
}

export interface AppliedDiscount {
  id: ObjectId;
  code: string;
  codeLower: string;
  type: DiscountType;
  /** Taken off the order; for free shipping, the shipping cost. */
  amount: number;
  freeShipping: boolean;
}

export type DiscountResult = { ok: true; discount: AppliedDiscount } | { ok: false; message: string };

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Works out what a code takes off this order, or why it can't be used.
 * `customerKey` is known only when the order is placed; "once per customer"
 * is checked then.
 */
export async function evaluateDiscount(
  db: Db,
  storeId: ObjectId,
  rawCode: unknown,
  order: { lines: PricedLine[]; shippingCost: number; customerKey?: string | null; currency?: string },
): Promise<DiscountResult> {
  const code = typeof rawCode === 'string' ? rawCode.trim().toLowerCase() : '';
  if (!code) return { ok: false, message: 'Enter a discount code' };
  const d = await db.collection<DiscountDoc>('discounts').findOne({ storeId, codeLower: code.slice(0, 40) });
  const status = d ? discountStatus(d) : 'missing';
  if (!d || status === 'missing' || status === 'disabled') return { ok: false, message: 'This discount code doesn’t work' };
  if (status === 'scheduled') return { ok: false, message: 'This discount code isn’t active yet' };
  if (status === 'expired') return { ok: false, message: 'This discount code has expired' };
  if (status === 'used_up') return { ok: false, message: 'This discount code has been used up' };

  const eligible = order.lines.filter((l) =>
    d.appliesTo === 'products' ? d.productIds.includes(l.productId) : d.appliesTo === 'collections' ? l.collections.some((c) => d.collectionIds.includes(c)) : true,
  );
  if (!eligible.length) return { ok: false, message: 'This discount code doesn’t apply to these items' };
  const eligibleTotal = eligible.reduce((n, l) => n + l.lineTotal, 0);
  const eligibleQuantity = eligible.reduce((n, l) => n + l.quantity, 0);
  const currency = order.currency ?? '৳';
  if (d.minimum.type === 'amount' && eligibleTotal < d.minimum.value) {
    return { ok: false, message: `Spend ${currency}${round(d.minimum.value - eligibleTotal).toLocaleString('en-IN')} more to use this code` };
  }
  if (d.minimum.type === 'quantity' && eligibleQuantity < d.minimum.value) {
    return { ok: false, message: `Add ${d.minimum.value - eligibleQuantity} more ${d.minimum.value - eligibleQuantity === 1 ? 'item' : 'items'} to use this code` };
  }
  if (d.oncePerCustomer && order.customerKey) {
    const used = await db
      .collection('orders')
      .findOne({ storeId, 'discount.codeLower': d.codeLower, customerKey: order.customerKey, status: { $ne: 'cancelled' } }, { projection: { _id: 1 } });
    if (used) return { ok: false, message: 'You’ve already used this discount code' };
  }

  const amount =
    d.type === 'free_shipping' ? order.shippingCost : d.type === 'percentage' ? round((eligibleTotal * d.value) / 100) : round(Math.min(d.value, eligibleTotal));
  return { ok: true, discount: { id: d._id, code: d.code, codeLower: d.codeLower, type: d.type, amount, freeShipping: d.type === 'free_shipping' } };
}

/** Takes one use of the code, unless it's used up in the meantime. */
export async function claimDiscountUse(db: Db, storeId: ObjectId, id: ObjectId): Promise<boolean> {
  const taken = await db.collection<DiscountDoc>('discounts').findOneAndUpdate(
    { _id: id, storeId, disabled: { $ne: true }, $or: [{ usageLimit: null }, { $expr: { $lt: ['$usageCount', '$usageLimit'] } }] },
    { $inc: { usageCount: 1 } },
  );
  return !!taken;
}

export async function releaseDiscountUse(db: Db, storeId: ObjectId, id: ObjectId) {
  await db.collection<DiscountDoc>('discounts').updateOne({ _id: id, storeId, usageCount: { $gt: 0 } }, { $inc: { usageCount: -1 } });
}
