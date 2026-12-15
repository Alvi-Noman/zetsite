// Server-side leg of Meta's dual Pixel + Conversions API tracking
// (https://developers.facebook.com/docs/marketing-api/conversions-api). Meta
// itself recommends running both: the browser pixel for fast client-side
// signal, and this server call so events survive ad blockers / ITP cookie
// loss, deduplicated against the browser event via a shared `event_id`. This
// posts directly to the Graph API — no SDK dependency needed for a handful
// of fields.
import { createHash } from 'node:crypto';
import type { Request } from 'express';
import { ObjectId } from 'mongodb';
import { getPixelSettings, type PixelSettings } from '../routes/pixelSettingsRoutes.js';
import { getDb } from './db.js';
import { normalizePhone } from './customers.js';

const GRAPH_API_VERSION = 'v21.0';

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

// Meta requires email/phone hashed as normalized lowercase (email) or
// digits-only (phone) SHA-256 — un-normalized hashes just fail to match.
function hashEmail(email: string): string | null {
  const normalized = email.trim().toLowerCase();
  return normalized ? sha256(normalized) : null;
}

// Meta matches phones as digits *with* the country code and no leading
// zero/plus ("8801712345678"). Shoppers here type local numbers
// ("01712345678"), and hashing those as-is never matches a Facebook
// account, so local Bangladeshi numbers get the 880 prefix first.
export function metaPhoneDigits(phone: string): string {
  const normalized = normalizePhone(phone);
  if (/^01\d{9}$/.test(normalized)) return `880${normalized.slice(1)}`;
  return normalized.replace(/\D/g, '');
}

function hashPhone(phone: string): string | null {
  const digits = metaPhoneDigits(phone);
  return digits ? sha256(digits) : null;
}

function clientIp(req: Request): string | undefined {
  // Trust the leftmost X-Forwarded-For hop (set by our own Caddy/nginx edge)
  // over req.ip, which can resolve to the proxy's address in this topology.
  const forwarded = req.headers['x-forwarded-for'];
  const first = Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0];
  return first?.trim() || req.ip;
}

export type CapiEventName = 'AddToCart' | 'ViewContent' | 'InitiateCheckout' | 'Purchase';

export interface CapiEventInput {
  eventName: CapiEventName;
  eventId: string;
  eventSourceUrl: string;
  value: number;
  currency: string;
  contentIds: string[];
  numItems: number;
  customerPhone?: string;
  customerEmail?: string;
  /** Stable shopper id (our customer key); sent hashed as external_id. */
  externalId?: string;
  /** Shopper's first name, sent hashed as fn. */
  firstName?: string;
}

/**
 * Every pixel an event should reach server-side: the store-wide pixel, plus
 * the landing page's own campaign pixel when the event came from a landing
 * page that has one. A landing pixel uses its own Conversions API token
 * (Meta issues tokens per pixel); without one it tries the store's token,
 * which works when that token's system user also has access to the pixel.
 */
export async function capiTargets(storeId: ObjectId, landingPageId?: ObjectId | null): Promise<PixelSettings[]> {
  const store = await getPixelSettings(storeId);
  const targets: PixelSettings[] = store.enabled ? [store] : [];
  if (!landingPageId) return targets;

  const page = await getDb()
    .collection('landing_pages')
    .findOne({ _id: landingPageId, storeId }, { projection: { 'pixels.facebookPixelId': 1, facebookCapi: 1 } });
  const pixelId = String(page?.pixels?.facebookPixelId ?? '').trim();
  if (!/^\d{5,20}$/.test(pixelId) || targets.some((t) => t.pixelId === pixelId)) return targets;
  const token = String(page?.facebookCapi?.accessToken ?? '').trim() || store.capiAccessToken;
  if (token) targets.push({ enabled: true, pixelId, capiAccessToken: token, testEventCode: store.testEventCode });
  return targets;
}

/** Sends one event to every target pixel (same event_id, so each dedupes with its browser event). */
export async function sendCapiEventToAll(targets: PixelSettings[], req: Request, input: CapiEventInput): Promise<void> {
  await Promise.all(targets.map((t) => sendCapiEvent(t, req, input)));
}

// Fire-and-forget: tracking should never fail or slow down the request it's
// attached to, so callers should not await this on the critical path
// (log-and-continue instead).
export async function sendCapiEvent(settings: PixelSettings, req: Request, input: CapiEventInput): Promise<void> {
  if (!settings.enabled || !settings.pixelId || !settings.capiAccessToken) return;

  const userData: Record<string, unknown> = {
    client_ip_address: clientIp(req),
    client_user_agent: req.headers['user-agent'],
  };
  const fbp = req.cookies?._fbp;
  const fbc = req.cookies?._fbc;
  if (typeof fbp === 'string' && fbp) userData.fbp = fbp;
  if (typeof fbc === 'string' && fbc) userData.fbc = fbc;
  if (input.customerEmail) {
    const hashed = hashEmail(input.customerEmail);
    if (hashed) userData.em = [hashed];
  }
  if (input.customerPhone) {
    const hashed = hashPhone(input.customerPhone);
    if (hashed) userData.ph = [hashed];
  }
  if (input.externalId) userData.external_id = [sha256(input.externalId)];
  const firstName = input.firstName?.trim().split(/\s+/)[0]?.toLowerCase();
  if (firstName) userData.fn = [sha256(firstName)];
  // Every store sells in Bangladesh; the country improves match quality.
  if (input.customerPhone || input.customerEmail) userData.country = [sha256('bd')];

  const body = {
    data: [
      {
        event_name: input.eventName,
        event_time: Math.floor(Date.now() / 1000),
        event_id: input.eventId,
        event_source_url: input.eventSourceUrl,
        action_source: 'website',
        user_data: userData,
        custom_data: {
          currency: input.currency,
          value: input.value,
          content_ids: input.contentIds,
          content_type: 'product',
          num_items: input.numItems,
        },
      },
    ],
    ...(settings.testEventCode ? { test_event_code: settings.testEventCode } : {}),
  };

  const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${settings.pixelId}/events?access_token=${encodeURIComponent(settings.capiAccessToken)}`;

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      console.error(`[metaCapi] ${input.eventName} event for pixel ${settings.pixelId} rejected (${res.status}): ${text}`);
    }
  } catch (err) {
    console.error(`[metaCapi] ${input.eventName} event request failed:`, err);
  }
}
