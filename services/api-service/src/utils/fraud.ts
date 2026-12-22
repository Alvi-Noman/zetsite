// Checkout fraud protection: every order placed on a store goes through
// `assessOrder` before any stock is reserved. It works the way Shopify's fraud
// analysis and Stripe Radar do, in three layers:
//
// 1. Hard stops: a phone, email, device or IP on the store's blocklist, a
//    failed bot check (Cloudflare Turnstile), or too many orders from one
//    phone or device (velocity limits).
// 2. A risk score from 0 to 100 built from signals (form filled too fast,
//    repeat orders, one device using many phones, fake-looking details,
//    blocked by other zetsite stores, an unusually large order...). Each
//    signal keeps a plain-language reason the merchant sees on the order.
// 3. The merchant's rule for high-risk orders: flag them (default) or block.
//
// Every store gets this with the defaults below, with nothing to switch on;
// Settings > Fraud protection changes them. Blocked attempts are logged for 30
// days so the merchant can see what was stopped.
import type { Request } from 'express';
import { ObjectId, type Db } from 'mongodb';
import { getDb } from './db.js';

export type RiskLevel = 'low' | 'medium' | 'high';
export type BlockType = 'phone' | 'email' | 'device' | 'ip';
export type BotCheck = 'passed' | 'missing' | 'expired' | 'failed' | 'unavailable' | 'off';

export interface RiskReason {
  code: string;
  label: string;
  points: number;
}

export interface OrderRisk {
  score: number;
  level: RiskLevel;
  reasons: RiskReason[];
  botCheck: BotCheck;
}

/** What the order keeps about where it came from, for velocity checks and blocking. */
export interface OrderSignals {
  phone: string;
  email: string | null;
  deviceId: string | null;
  ip: string | null;
  userAgent: string | null;
}

export interface FraudSettings {
  /** Run Cloudflare Turnstile on checkout (when the server has keys for it). */
  botCheck: boolean;
  /** What happens to an order scored high risk. */
  highRiskAction: 'flag' | 'block';
  /** 0 turns the limit off. */
  maxOrdersPerPhonePerDay: number;
  maxOrdersPerDevicePerHour: number;
}

export const DEFAULT_FRAUD_SETTINGS: FraudSettings = {
  botCheck: true,
  highRiskAction: 'flag',
  maxOrdersPerPhonePerDay: 5,
  maxOrdersPerDevicePerHour: 5,
};

export const MEDIUM_RISK_FROM = 30;
export const HIGH_RISK_FROM = 60;

const TURNSTILE_SITE_KEY = process.env.TURNSTILE_SITE_KEY ?? '';
const TURNSTILE_SECRET_KEY = process.env.TURNSTILE_SECRET_KEY ?? '';
export const turnstileConfigured = () => Boolean(TURNSTILE_SITE_KEY && TURNSTILE_SECRET_KEY);

/** Shown to the shopper. Says nothing about why, so a fraudster learns nothing. */
export const BLOCKED_MESSAGE = "We couldn't place this order. Please contact the store to order.";

// ---------------------------------------------------------------------------
// Settings

const clampInt = (v: unknown, fallback: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : fallback;

export function cleanFraudSettings(raw: any): FraudSettings {
  const d = DEFAULT_FRAUD_SETTINGS;
  return {
    botCheck: typeof raw?.botCheck === 'boolean' ? raw.botCheck : d.botCheck,
    highRiskAction: raw?.highRiskAction === 'block' ? 'block' : 'flag',
    maxOrdersPerPhonePerDay: clampInt(raw?.maxOrdersPerPhonePerDay, d.maxOrdersPerPhonePerDay, 100),
    maxOrdersPerDevicePerHour: clampInt(raw?.maxOrdersPerDevicePerHour, d.maxOrdersPerDevicePerHour, 100),
  };
}

export async function getFraudSettings(storeId: ObjectId): Promise<FraudSettings> {
  const doc = await getDb().collection('store_fraud').findOne({ storeId });
  return cleanFraudSettings(doc);
}

/** The site key the storefront needs to run the bot check, or null when it shouldn't. */
export function turnstileSiteKeyFor(settings: FraudSettings): string | null {
  return settings.botCheck && turnstileConfigured() ? TURNSTILE_SITE_KEY : null;
}

// ---------------------------------------------------------------------------
// Normalising what identifies a buyer

/**
 * The last 10 digits, so "+880 1712-345678" and "01712345678" are the same
 * phone. Collisions between countries within one store are vanishingly rare.
 */
export function phoneKey(phone: string): string {
  return phone.replace(/\D/g, '').slice(-10);
}

/** Lower case, no "+tag", and no dots for Gmail, so variations of one inbox match. */
export function emailKey(email: string): string | null {
  const at = email.trim().toLowerCase().lastIndexOf('@');
  if (at < 1) return null;
  const lower = email.trim().toLowerCase();
  let local = lower.slice(0, at).split('+')[0];
  let domain = lower.slice(at + 1);
  if (domain === 'googlemail.com') domain = 'gmail.com';
  if (domain === 'gmail.com') local = local.replace(/\./g, '');
  return local ? `${local}@${domain}` : null;
}

export function normaliseBlockValue(type: BlockType, value: string): string | null {
  const v = value.trim();
  if (!v) return null;
  if (type === 'phone') {
    const key = phoneKey(v);
    return key.length >= 6 ? key : null;
  }
  if (type === 'email') return emailKey(v);
  if (type === 'ip') return /^[0-9a-fA-F:.]{3,45}$/.test(v) ? v.toLowerCase() : null;
  return /^[A-Za-z0-9-]{8,64}$/.test(v) ? v : null;
}

const cleanDeviceId = (v: unknown) => (typeof v === 'string' && /^[A-Za-z0-9-]{8,64}$/.test(v) ? v : null);

// ---------------------------------------------------------------------------
// Checks on the details typed in

/** Hard validation: a clear message for the shopper, or null when fine. */
export function invalidDetails(input: { name: string; phone: string; email: string }): string | null {
  const digits = input.phone.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15 || /[^\d\s()+.-]/.test(input.phone)) return 'Please enter a valid phone number';
  if (!/\p{L}/u.test(input.name)) return 'Please enter your name';
  if (input.email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input.email)) return 'Please enter a valid email address';
  return null;
}

const JUNK_WORDS = new Set([
  'test', 'testing', 'tester', 'asdf', 'asdfgh', 'qwerty', 'qwer', 'abc', 'abcd', 'xyz', 'xxx', 'aaa', 'aaaa',
  'fake', 'none', 'null', 'name', 'demo', 'sample', 'example', 'hello', 'hi', 'no', 'na', 'n/a', 'user', 'admin',
  'jhjh', 'sdf', 'sdfsdf', 'dfg', 'zxcv', 'lol', 'abc abc',
]);

/** Latin-letter text that looks typed at random: no vowels, or one letter repeated. */
function looksMashed(text: string): boolean {
  const letters = text.toLowerCase().replace(/[^a-z]/g, '');
  if (letters.length < 4 || letters.length !== text.replace(/[\s.'-]/g, '').length) return false;
  if (!/[aeiouy]/.test(letters)) return true;
  if (/(.)\1{3,}/.test(letters)) return true;
  return new Set(letters).size <= 2;
}

function fakePhone(phone: string): boolean {
  const d = phone.replace(/\D/g, '').slice(-8);
  if (/^(\d)\1+$/.test(d)) return true;
  return '0123456789012345678'.includes(d) || '9876543210987654321'.includes(d);
}

/** Throwaway inboxes, the most common ones. */
const DISPOSABLE_EMAIL_DOMAINS = new Set([
  'mailinator.com', 'guerrillamail.com', 'guerrillamail.net', 'sharklasers.com', '10minutemail.com', 'tempmail.com',
  'temp-mail.org', 'temp-mail.io', 'yopmail.com', 'trashmail.com', 'getnada.com', 'dispostable.com', 'maildrop.cc',
  'throwawaymail.com', 'fakeinbox.com', 'mintemail.com', 'mohmal.com', 'emailondeck.com', 'tempail.com',
  'mailnesia.com', 'moakt.com', 'tempr.email', 'discard.email', 'spamgourmet.com', 'mytemp.email', 'burnermail.io',
]);

// ---------------------------------------------------------------------------
// Bot check

export async function verifyTurnstile(token: unknown, ip: string | null, settings: FraudSettings): Promise<BotCheck> {
  if (!settings.botCheck || !turnstileConfigured()) return 'off';
  if (typeof token !== 'string' || !token) return 'missing';
  try {
    const body = new URLSearchParams({ secret: TURNSTILE_SECRET_KEY, response: token.slice(0, 2048) });
    if (ip) body.set('remoteip', ip);
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body,
      signal: AbortSignal.timeout(3000),
    });
    const data: any = await res.json();
    if (data?.success) return 'passed';
    const codes: string[] = Array.isArray(data?.['error-codes']) ? data['error-codes'] : [];
    // A real shopper whose token went stale (or was sent twice) isn't a bot.
    if (codes.includes('timeout-or-duplicate')) return 'expired';
    if (codes.some((c) => c.startsWith('missing-input-secret') || c.startsWith('invalid-input-secret') || c === 'internal-error')) {
      return 'unavailable';
    }
    return 'failed';
  } catch {
    // Cloudflare unreachable: never stop real orders over our own outage.
    return 'unavailable';
  }
}

// ---------------------------------------------------------------------------
// The assessment

export interface AssessInput {
  storeId: ObjectId;
  req: Request;
  name: string;
  phone: string;
  email: string;
  address: string;
  note: string;
  total: number;
  maxLineQuantity: number;
  body: any;
}

export type Assessment =
  | { action: 'allow'; risk: OrderRisk; signals: OrderSignals }
  | { action: 'reject'; status: number; message: string; reason: string; risk: OrderRisk | null; signals: OrderSignals };

const HOUR = 60 * 60 * 1000;

export function signalsFor(req: Request, phone: string, email: string, body: any): OrderSignals {
  const ua = req.get('user-agent');
  return {
    phone: phoneKey(phone),
    email: email ? emailKey(email) : null,
    deviceId: cleanDeviceId(body?.deviceId),
    ip: req.ip ?? null,
    userAgent: ua ? ua.slice(0, 300) : null,
  };
}

function levelOf(score: number): RiskLevel {
  return score >= HIGH_RISK_FROM ? 'high' : score >= MEDIUM_RISK_FROM ? 'medium' : 'low';
}

export async function assessOrder(input: AssessInput): Promise<Assessment> {
  const db = getDb();
  const { storeId, req, body } = input;
  const settings = await getFraudSettings(storeId);
  const signals = signalsFor(req, input.phone, input.email, body);

  // Layer 1a: the store's own blocklist.
  const ids: { type: BlockType; value: string }[] = [{ type: 'phone', value: signals.phone }];
  if (signals.email) ids.push({ type: 'email', value: signals.email });
  if (signals.deviceId) ids.push({ type: 'device', value: signals.deviceId });
  if (signals.ip) ids.push({ type: 'ip', value: signals.ip.toLowerCase() });
  const blocked = await db.collection('fraud_blocklist').findOne({ storeId, $or: ids });
  if (blocked) {
    return { action: 'reject', status: 403, message: BLOCKED_MESSAGE, reason: `Blocked ${blocked.type}`, risk: null, signals };
  }

  // Layer 1b: bot check.
  const botCheck = await verifyTurnstile(body?.turnstileToken, signals.ip, settings);
  if (botCheck === 'failed') {
    return {
      action: 'reject',
      status: 403,
      message: "Your browser didn't pass our security check. Refresh the page and try again.",
      reason: 'Failed bot check',
      risk: null,
      signals,
    };
  }

  // Layer 1c and 2: history, counted in parallel.
  const now = Date.now();
  const day = new Date(now - 24 * HOUR);
  const hour = new Date(now - HOUR);
  const orders = db.collection('orders');
  const [phoneDay, deviceHour, ipHour, devicePhones, otherStoresBlocked, recentTotals] = await Promise.all([
    orders.countDocuments({ storeId, 'signals.phone': signals.phone, createdAt: { $gte: day } }),
    signals.deviceId ? orders.countDocuments({ storeId, 'signals.deviceId': signals.deviceId, createdAt: { $gte: hour } }) : 0,
    signals.ip ? orders.countDocuments({ storeId, 'signals.ip': signals.ip, createdAt: { $gte: hour } }) : 0,
    signals.deviceId
      ? orders.distinct('signals.phone', { storeId, 'signals.deviceId': signals.deviceId, createdAt: { $gte: day } })
      : Promise.resolve([] as string[]),
    // The network effect: how many other zetsite stores blocked this buyer.
    // Only a count crosses stores, never another store's data.
    db
      .collection('fraud_blocklist')
      .distinct('storeId', { storeId: { $ne: storeId }, $or: ids.filter((i) => i.type !== 'ip') })
      .then((s) => s.length),
    orders.find({ storeId, status: { $ne: 'cancelled' } }, { projection: { total: 1 } }).sort({ createdAt: -1 }).limit(100).toArray(),
  ]);

  if (settings.maxOrdersPerPhonePerDay && phoneDay >= settings.maxOrdersPerPhonePerDay) {
    return {
      action: 'reject',
      status: 429,
      message: "You've placed several orders today. Please contact the store to order more.",
      reason: 'Too many orders from this phone',
      risk: null,
      signals,
    };
  }
  if (settings.maxOrdersPerDevicePerHour && deviceHour >= settings.maxOrdersPerDevicePerHour) {
    return {
      action: 'reject',
      status: 429,
      message: "You've placed several orders in the last hour. Please wait a while and try again.",
      reason: 'Too many orders from this device',
      risk: null,
      signals,
    };
  }

  const reasons: RiskReason[] = [];
  const add = (code: string, label: string, points: number) => reasons.push({ code, label, points });

  // How the order was sent.
  if (botCheck === 'missing') add('bot_check_missing', 'The bot check did not run in the browser', 20);
  if (botCheck === 'expired') add('bot_check_expired', 'The bot check had expired or was used twice', 10);
  const formMs = typeof body?.formMs === 'number' && Number.isFinite(body.formMs) ? body.formMs : null;
  if (formMs === null) add('no_browser', "Not sent from the store's own checkout page", 25);
  else if (formMs < 3000) add('too_fast', `Form filled in ${(Math.max(0, formMs) / 1000).toFixed(1)} seconds`, 40);
  if (!signals.deviceId) add('no_device', 'No device id, so the browser may block storage or be automated', 10);

  // Repeats.
  if (phoneDay >= 2) add('phone_repeat', `${phoneDay} other orders from this phone in 24 hours`, 20);
  else if (phoneDay === 1) add('phone_repeat', 'Another order from this phone in the last 24 hours', 10);
  if (deviceHour >= 3) add('device_repeat', `${deviceHour} other orders from this device in the last hour`, 20);
  if (ipHour >= 5) add('ip_repeat', `${ipHour} other orders from this IP address in the last hour`, 15);
  const otherPhones = (devicePhones as string[]).filter((p) => p && p !== signals.phone).length;
  if (otherPhones >= 2) add('device_many_phones', `This device used ${otherPhones + 1} different phone numbers in 24 hours`, 35);

  // Network.
  if (otherStoresBlocked >= 3) add('blocked_elsewhere', `Blocked by ${otherStoresBlocked} other zetsite stores`, 50);
  else if (otherStoresBlocked >= 1) add('blocked_elsewhere', `Blocked by ${otherStoresBlocked === 1 ? 'another zetsite store' : `${otherStoresBlocked} other zetsite stores`}`, 30);

  // The details.
  const nameLower = input.name.trim().toLowerCase();
  if (JUNK_WORDS.has(nameLower) || nameLower.split(/\s+/).every((w) => JUNK_WORDS.has(w))) add('junk_name', `Name looks made up ("${input.name.slice(0, 40)}")`, 30);
  else if (looksMashed(input.name)) add('mashed_name', 'Name looks typed at random', 15);
  if (fakePhone(input.phone)) add('fake_phone', 'Phone number looks made up', 35);
  const addr = input.address.trim();
  if (addr.length < 10 || !/\p{L}/u.test(addr) || JUNK_WORDS.has(addr.toLowerCase())) add('short_address', 'Address is too short to deliver to', 15);
  else if (looksMashed(addr)) add('mashed_address', 'Address looks typed at random', 15);
  else if (addr.toLowerCase() === nameLower) add('address_is_name', 'Address is the same as the name', 20);
  if (signals.email && DISPOSABLE_EMAIL_DOMAINS.has(signals.email.split('@')[1])) add('disposable_email', 'Uses a throwaway email address', 20);
  if (input.note && looksMashed(input.note)) add('mashed_note', 'Note looks typed at random', 5);

  // Size.
  const totals = recentTotals.map((o) => Number(o.total) || 0).sort((a, b) => a - b);
  if (totals.length >= 20) {
    const median = totals[Math.floor(totals.length / 2)];
    if (median > 0 && input.total > median * 5) add('large_order', `${Math.round(input.total / median)}× this store's typical order`, 15);
  }
  if (input.maxLineQuantity >= 10) add('large_quantity', `${input.maxLineQuantity} of one item`, 10);

  const score = Math.min(100, reasons.reduce((s, r) => s + r.points, 0));
  const risk: OrderRisk = { score, level: levelOf(score), reasons: reasons.sort((a, b) => b.points - a.points), botCheck };

  if (risk.level === 'high' && settings.highRiskAction === 'block') {
    return { action: 'reject', status: 403, message: BLOCKED_MESSAGE, reason: 'High risk', risk, signals };
  }
  return { action: 'allow', risk, signals };
}

/** Keeps a stopped attempt for 30 days, for the merchant's "Blocked attempts" list. */
export async function logBlockedAttempt(
  db: Db,
  storeId: ObjectId,
  input: { name: string; phone: string; total: number; reason: string; signals: OrderSignals; risk: OrderRisk | null },
): Promise<void> {
  await db
    .collection('fraud_events')
    .insertOne({
      storeId,
      name: input.name.slice(0, 120),
      phone: input.phone.slice(0, 40),
      total: input.total,
      reason: input.reason,
      score: input.risk?.score ?? null,
      signals: input.signals,
      createdAt: new Date(),
    })
    .catch((err) => console.error('[fraud] failed to log a blocked attempt:', err));
}
