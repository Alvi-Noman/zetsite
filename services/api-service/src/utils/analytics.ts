// Store analytics: one document per visit ("session", like Shopify's) in
// `analytics_sessions`, written by the store's own tracker
// (packages/theme-kit/src/storeAnalytics.ts). It holds no personal data: a
// random visitor id, where the visit came from, the device, how far it got
// (cart, checkout, order) and what it bought. The Analytics and Marketing
// pages read it (routes/analyticsRoutes.ts).
import { ObjectId, type Db } from 'mongodb';

/** A visit ends after this long without a page view, as in Shopify and Google Analytics. */
export const SESSION_GAP_MS = 30 * 60_000;
/** Kept for comparing one year with the last. */
const KEEP_DAYS = 400;

export type ChannelType = 'direct' | 'paid' | 'social' | 'search' | 'email' | 'referral';

export interface SessionDoc {
  _id?: ObjectId;
  storeId: ObjectId;
  sessionId: string;
  visitorId: string;
  startedAt: Date;
  lastAt: Date;
  expiresAt: Date;
  /** Visited this store before. */
  returning: boolean;
  device: 'phone' | 'tablet' | 'computer';
  landingPath: string;
  lastPath: string;
  referrer: string | null;
  channel: string;
  channelType: ChannelType;
  utm: { source?: string; medium?: string; campaign?: string; content?: string; term?: string };
  pageviews: number;
  cart?: boolean;
  checkout?: boolean;
  orders?: number;
  sales?: number;
}

export interface Landing {
  path: string;
  referrer: string | null;
  utm: SessionDoc['utm'];
  /** Ad click ids in the landing address: fbclid, gclid, ttclid. */
  clickIds: string[];
}

export async function createAnalyticsIndexes(db: Db) {
  const sessions = db.collection('analytics_sessions');
  await sessions.createIndex({ storeId: 1, sessionId: 1 }, { unique: true });
  await sessions.createIndex({ storeId: 1, startedAt: -1 });
  await sessions.createIndex({ storeId: 1, lastAt: -1 });
  await sessions.createIndex({ storeId: 1, visitorId: 1 });
  await sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
}

const clip = (value: unknown, max = 120): string | undefined =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : undefined;

export function cleanPath(value: unknown): string {
  const path = typeof value === 'string' && value.startsWith('/') ? value.split(/[?#]/)[0].slice(0, 200) : '/';
  // Order numbers are private and make every confirmation page different.
  return path.startsWith('/order-confirmed') ? '/order-confirmed' : path;
}

export function cleanLanding(body: any): Landing {
  const utm = body?.utm && typeof body.utm === 'object' ? body.utm : {};
  let referrer: string | null = null;
  try {
    const host = new URL(String(body?.referrer)).hostname.replace(/^(www|m|l|lm|mobile)\./, '');
    referrer = host ? host.slice(0, 100) : null;
  } catch {
    referrer = null;
  }
  return {
    path: cleanPath(body?.path),
    referrer,
    utm: {
      source: clip(utm.source)?.toLowerCase(),
      medium: clip(utm.medium)?.toLowerCase(),
      campaign: clip(utm.campaign),
      content: clip(utm.content),
      term: clip(utm.term),
    },
    clickIds: Array.isArray(body?.clickIds) ? body.clickIds.filter((c: unknown) => ['fbclid', 'gclid', 'ttclid'].includes(String(c))) : [],
  };
}

const SOCIAL: [RegExp, string][] = [
  [/(^|\.)(facebook|fb)\.(com|me)$|messenger\.com$/, 'Facebook'],
  [/(^|\.)instagram\.com$/, 'Instagram'],
  [/(^|\.)tiktok\.com$/, 'TikTok'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'],
  [/(^|\.)(twitter\.com|x\.com|t\.co)$/, 'X'],
  [/(^|\.)whatsapp\.com$|wa\.me$/, 'WhatsApp'],
  [/(^|\.)pinterest\./, 'Pinterest'],
  [/(^|\.)linkedin\.com$|lnkd\.in$/, 'LinkedIn'],
];
const SEARCH: [RegExp, string][] = [
  [/(^|\.)google\./, 'Google'],
  [/(^|\.)bing\.com$/, 'Bing'],
  [/(^|\.)(yahoo|duckduckgo|yandex|baidu)\./, 'Other search'],
];
const SOURCE_NAMES: Record<string, string> = {
  fb: 'Facebook', facebook: 'Facebook', meta: 'Facebook', ig: 'Instagram', instagram: 'Instagram',
  google: 'Google', tiktok: 'TikTok', youtube: 'YouTube', whatsapp: 'WhatsApp', email: 'Email', newsletter: 'Email', sms: 'SMS',
};

const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Names the channel a visit came from, Shopify-style: Facebook, Google, Direct... and whether it was paid. */
export function channelOf(landing: Landing, ownHost?: string): { channel: string; channelType: ChannelType } {
  const { utm, clickIds } = landing;
  const referrer = landing.referrer && landing.referrer !== ownHost ? landing.referrer : null;
  const paidMedium = /^(cpc|ppc|paid|paid_?social|paidsocial|ads?|cpm|display|retargeting)$/.test(utm.medium ?? '');
  const sourceName = utm.source ? SOURCE_NAMES[utm.source] ?? title(utm.source) : undefined;

  if (utm.medium === 'email' || sourceName === 'Email') return { channel: 'Email', channelType: 'email' };
  if (utm.medium === 'sms' || sourceName === 'SMS') return { channel: 'SMS', channelType: 'email' };
  if (clickIds.includes('gclid')) return { channel: 'Google', channelType: 'paid' };
  if (clickIds.includes('ttclid')) return { channel: 'TikTok', channelType: 'paid' };
  if (sourceName && paidMedium) return { channel: sourceName, channelType: 'paid' };
  // Meta adds fbclid to every outbound link, ads and posts alike; a utm medium says which.
  if (clickIds.includes('fbclid')) return { channel: sourceName === 'Instagram' ? 'Instagram' : 'Facebook', channelType: paidMedium ? 'paid' : 'social' };
  if (sourceName) {
    const known = [...SOCIAL, ...SEARCH].find(([, name]) => name === sourceName);
    return { channel: sourceName, channelType: known ? (SEARCH.some(([, n]) => n === sourceName) ? 'search' : 'social') : 'referral' };
  }
  if (referrer) {
    const social = SOCIAL.find(([re]) => re.test(referrer));
    if (social) return { channel: social[1], channelType: 'social' };
    const search = SEARCH.find(([re]) => re.test(referrer));
    if (search) return { channel: search[1], channelType: 'search' };
    return { channel: referrer, channelType: 'referral' };
  }
  return { channel: 'Direct', channelType: 'direct' };
}

export function deviceFrom(userAgent: string): SessionDoc['device'] {
  if (/ipad|tablet/i.test(userAgent) || (/android/i.test(userAgent) && !/mobile/i.test(userAgent))) return 'tablet';
  return /mobi|iphone|android/i.test(userAgent) ? 'phone' : 'computer';
}

const ID = /^[A-Za-z0-9-]{8,64}$/;
export const validId = (value: unknown): value is string => typeof value === 'string' && ID.test(value);

/**
 * One event from the store's tracker: a page view (which starts the visit when
 * it's new), an add to cart, or reaching checkout.
 */
export async function recordStoreEvent(
  db: Db,
  storeId: ObjectId,
  input: { type: string; sessionId: string; visitorId: string; body: any; userAgent: string; host?: string },
) {
  const sessions = db.collection<SessionDoc>('analytics_sessions');
  const now = new Date();
  const path = cleanPath(input.body?.path);
  const filter = { storeId, sessionId: input.sessionId };

  if (input.type === 'view') {
    const landing = cleanLanding(input.body);
    const { channel, channelType } = channelOf(landing, input.host?.replace(/^www\./, ''));
    const result = await sessions.updateOne(
      filter,
      {
        $setOnInsert: {
          storeId,
          sessionId: input.sessionId,
          visitorId: input.visitorId,
          startedAt: now,
          expiresAt: new Date(now.getTime() + KEEP_DAYS * 86_400_000),
          returning: false,
          device: deviceFrom(input.userAgent),
          landingPath: landing.path,
          referrer: landing.referrer,
          channel,
          channelType,
          utm: landing.utm,
        },
        $set: { lastAt: now, lastPath: path },
        $inc: { pageviews: 1 },
      },
      { upsert: true },
    );
    if (result.upsertedId) {
      const before = await sessions.findOne(
        { storeId, visitorId: input.visitorId, _id: { $ne: result.upsertedId } },
        { projection: { _id: 1 } },
      );
      if (before) await sessions.updateOne({ _id: result.upsertedId }, { $set: { returning: true } });
    }
    return;
  }

  if (input.type === 'cart' || input.type === 'checkout') {
    // Reaching checkout means the shopper wanted it, even on a one-page funnel with no cart.
    const set = input.type === 'cart' ? { cart: true } : { cart: true, checkout: true };
    await sessions.updateOne(filter, { $set: { ...set, lastAt: now } });
  }
}

/** What an order keeps about the visit it came from, for the Marketing page. */
export interface OrderAttribution {
  sessionId: string;
  channel: string;
  channelType: ChannelType;
  referrer: string | null;
  landingPath: string;
  utm: SessionDoc['utm'];
}

export async function attributionFor(db: Db, storeId: ObjectId, sessionId: unknown): Promise<OrderAttribution | null> {
  if (!validId(sessionId)) return null;
  const session = await db.collection<SessionDoc>('analytics_sessions').findOne({ storeId, sessionId });
  if (!session) return null;
  return {
    sessionId,
    channel: session.channel,
    channelType: session.channelType,
    referrer: session.referrer,
    landingPath: session.landingPath,
    utm: session.utm ?? {},
  };
}

/** Marks the visit as having ordered, once the order is saved. */
export async function recordSessionOrder(db: Db, storeId: ObjectId, sessionId: string, total: number) {
  await db
    .collection<SessionDoc>('analytics_sessions')
    .updateOne({ storeId, sessionId }, { $set: { cart: true, checkout: true, lastAt: new Date() }, $inc: { orders: 1, sales: total } });
}
