// Pushes live product/order change events out to a connected integration
// (currently just zetsales) — the outbound half of the OAuth connection set
// up in auth-service's integrationController.ts. Mirrors zetsales' own
// inbound-webhook HMAC convention exactly (HMAC-SHA256 of the raw JSON body,
// base64-encoded) so its receiver needs no new verification style.
//
// Events go through an outbox collection instead of being sent once and
// forgotten: an order placed while zetsales is restarting or unreachable is
// retried until zetsales accepts it, so it can't silently go missing there.
import crypto from 'crypto';
import { ObjectId } from 'mongodb';
import { getDb } from './db.js';
import { publicUrls, withFullUrls, withProductUrl } from '../services/integrationUrls.js';

const AUTH_SERVICE_URL = process.env.AUTH_SERVICE_URL ?? 'http://auth-service:4002';
// Short, so an order placed right after connecting (or disconnecting) is
// handled by the new state rather than a stale one.
const CACHE_TTL_MS = 15_000;
const POLL_MS = 10_000;
const REQUEST_TIMEOUT_MS = 10_000;
// Long enough to cover a request in flight; a crash mid-send is retried after it.
const LEASE_MS = 60_000;
const MAX_BACKOFF_MS = 30 * 60_000;
const OUTBOX = 'integration_outbox';

export interface ConnectionInfo {
  webhookUrl: string | null;
  webhookEvents: string[];
}

interface OutboxDoc {
  _id: ObjectId;
  storeId: string;
  key: string;
  event: string;
  data: unknown;
  version: string;
  attempts: number;
  nextAttemptAt: Date;
  updatedAt: Date;
}

const cache = new Map<string, { info: ConnectionInfo | null; expiresAt: number }>();

/** The store's live connection, or null when nothing is connected. Throws if auth-service can't say. */
export async function getIntegrationConnection(storeId: string): Promise<ConnectionInfo | null> {
  const cached = cache.get(storeId);
  if (cached && cached.expiresAt > Date.now()) return cached.info;

  const response = await fetch(`${AUTH_SERVICE_URL}/api/v1/auth/integrations/internal/connections/${storeId}`, {
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error(`Connection lookup failed (${response.status})`);
  const data = (await response.json()) as { webhookUrl: string | null; webhookEvents: string[] };
  const info = data.webhookUrl ? { webhookUrl: data.webhookUrl, webhookEvents: data.webhookEvents ?? [] } : null;

  // "Not connected" isn't remembered: an order placed right after connecting would be
  // dropped on the word of an old answer, after the first import already read the orders.
  if (info) cache.set(storeId, { info, expiresAt: Date.now() + CACHE_TTL_MS });
  else cache.delete(storeId);
  return info;
}

/** Products and checkouts keep one pending event each (the newest wins), so a late retry can't bring back old details. */
function outboxKey(event: string, data: unknown): string {
  const id = (data as { id?: string } | null)?.id ?? crypto.randomUUID();
  if (event.startsWith('products/')) return `product:${id}`;
  return event.startsWith('checkouts/') ? `checkout:${id}` : `${event}:${id}`;
}

/** Events of one kind that the integration hasn't confirmed receiving yet. */
export async function undeliveredEvents(storeId: string, event: string): Promise<any[]> {
  const docs = await getDb().collection<OutboxDoc>(OUTBOX).find({ storeId, event }).toArray();
  return docs.map((d) => d.data);
}

/** Addresses are filled in when an event is sent, not when it's queued, so they're the store's current ones. */
async function publicData(doc: OutboxDoc): Promise<unknown> {
  if (doc.event === 'products/delete') return doc.data;
  const urls = await publicUrls(doc.storeId);
  return doc.event.startsWith('products/') ? withProductUrl(doc.data as { handle?: string }, urls) : withFullUrls(doc.data, urls);
}

async function enqueue(storeId: string, event: string, data: unknown): Promise<void> {
  if (!process.env.ZETSITE_WEBHOOK_SECRET) return;
  try {
    const connection = await getIntegrationConnection(storeId);
    if (!connection || !connection.webhookEvents.includes(event)) return;
  } catch {
    // Can't tell right now: queue it anyway, delivery checks the connection again.
  }
  const now = new Date();
  await getDb()
    .collection<OutboxDoc>(OUTBOX)
    .updateOne(
      { storeId, key: outboxKey(event, data) },
      { $set: { event, data, version: crypto.randomUUID(), attempts: 0, nextAttemptAt: now, updatedAt: now } },
      { upsert: true },
    );
}

async function deliver(doc: OutboxDoc): Promise<'done' | string> {
  const secret = process.env.ZETSITE_WEBHOOK_SECRET;
  if (!secret) return 'ZETSITE_WEBHOOK_SECRET is not set';
  try {
    const connection = await getIntegrationConnection(doc.storeId);
    if (!connection?.webhookUrl || !connection.webhookEvents.includes(doc.event)) return 'done';

    const body = JSON.stringify({ event: doc.event, storeId: doc.storeId, data: await publicData(doc) });
    const signature = crypto.createHmac('sha256', secret).update(body).digest('base64');
    const response = await fetch(connection.webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-ZetSite-Hmac-Sha256': signature },
      body,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return response.ok ? 'done' : `HTTP ${response.status}`;
  } catch (error) {
    return (error as Error).message;
  }
}

let running = false;
let rerun = false;

async function drain(): Promise<void> {
  if (running) {
    rerun = true;
    return;
  }
  running = true;
  try {
    const outbox = getDb().collection<OutboxDoc>(OUTBOX);
    do {
      rerun = false;
      for (;;) {
        const now = new Date();
        const doc = await outbox.findOneAndUpdate(
          { nextAttemptAt: { $lte: now } },
          { $set: { nextAttemptAt: new Date(now.getTime() + LEASE_MS) }, $inc: { attempts: 1 } },
          { sort: { nextAttemptAt: 1 }, returnDocument: 'after' },
        );
        if (!doc) break;
        const result = await deliver(doc);
        // Matching on version leaves a newer event for the same product in the queue.
        if (result === 'done') {
          await outbox.deleteOne({ _id: doc._id, version: doc.version });
        } else {
          const delay = Math.min(MAX_BACKOFF_MS, 5_000 * 2 ** Math.min(doc.attempts, 10));
          await outbox.updateOne(
            { _id: doc._id, version: doc.version },
            { $set: { nextAttemptAt: new Date(Date.now() + delay), lastError: result } as Partial<OutboxDoc> },
          );
          console.error(`[integration] ${doc.event} for store ${doc.storeId} not delivered (attempt ${doc.attempts}): ${result}`);
        }
      }
    } while (rerun);
  } finally {
    running = false;
  }
}

function drainQuietly() {
  drain().catch((error) => console.error('[integration] outbox failed:', error));
}

export async function createIntegrationIndexes(db: ReturnType<typeof getDb>) {
  await db.collection(OUTBOX).createIndex({ storeId: 1, key: 1 }, { unique: true });
  await db.collection(OUTBOX).createIndex({ nextAttemptAt: 1 });
  // Stop trying after two weeks; a resync from zetsales picks up anything older.
  await db.collection(OUTBOX).createIndex({ updatedAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 14 });
}

export function startIntegrationOutbox(): void {
  setInterval(drainQuietly, POLL_MS).unref();
  drainQuietly();
}

// Never blocks or fails the merchant's (or shopper's) own request: queueing
// and sending both happen in the background.
export function dispatchIntegrationWebhook(storeId: ObjectId | string, event: string, data: unknown): void {
  enqueue(storeId.toString(), event, data)
    .then(drainQuietly)
    .catch((error) => console.error(`[integration] could not queue ${event}:`, error));
}
