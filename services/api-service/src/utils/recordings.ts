import { gunzip, gzip } from 'zlib';
import { promisify } from 'util';
import { Binary, ObjectId, type Db } from 'mongodb';

// Recordings of shoppers' visits (see apps/storefront/src/lib/recorder.ts for
// what is recorded; everything a shopper types is already hidden before it
// leaves their browser). One `recordings` document per visit holds what the
// admin list shows; the replay itself arrives in pieces, kept gzipped in
// `recording_chunks`. Both disappear by themselves after KEEP_DAYS.

export const KEEP_DAYS = 7;
const KEEP_MS = KEEP_DAYS * 24 * 60 * 60 * 1000;
/** How long a deleted recording can still be brought back with Undo. */
const UNDO_MS = 60 * 1000;

const MAX_RAW_BYTES = 8 * 1024 * 1024;
const MAX_RECORDING_BYTES = 5 * 1024 * 1024;
/** A visit can't keep adding to one recording for longer than this. */
const MAX_VISIT_MS = 45 * 60 * 1000;
const MAX_PAGES = 60;
// Recordings share the server's disk with the stores themselves, so they stop
// well before they could fill it. New ones resume as old ones expire.
const MAX_STORE_BYTES = 3 * 1024 ** 3;
const MAX_TOTAL_BYTES = 60 * 1024 ** 3;

const gunzipAsync = promisify(gunzip);
const gzipAsync = promisify(gzip);

export interface RecordingDoc {
  /** Random, made by the shopper's browser for this visit. */
  _id: string;
  storeId: ObjectId;
  startedAt: Date;
  expiresAt: Date;
  /** The shopper's own clock, only used to work out the length. */
  firstAt: number;
  lastAt: number;
  device: 'phone' | 'tablet' | 'computer';
  /** Website the shopper came from, e.g. "facebook.com". */
  source?: string;
  pages: { path: string; at: number }[];
  clicks: number;
  bytes: number;
  checkout?: boolean;
  ordered?: boolean;
  deleted?: boolean;
}

interface ChunkDoc {
  recordingId: string;
  storeId: ObjectId;
  expiresAt: Date;
  from: number;
  data: Binary;
}

export const recordings = (db: Db) => db.collection<RecordingDoc>('recordings');
const chunks = (db: Db) => db.collection<ChunkDoc>('recording_chunks');
const settings = (db: Db) => db.collection<{ storeId: ObjectId; enabled: boolean }>('recording_settings');

export async function createRecordingIndexes(db: Db) {
  await recordings(db).createIndex({ storeId: 1, startedAt: -1 });
  await recordings(db).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await chunks(db).createIndex({ recordingId: 1, from: 1 });
  await chunks(db).createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await settings(db).createIndex({ storeId: 1 }, { unique: true });
}

/** On for every store until the merchant turns it off. */
export async function isRecordingOn(db: Db, storeId: ObjectId): Promise<boolean> {
  return (await settings(db).findOne({ storeId }))?.enabled ?? true;
}

export async function setRecordingOn(db: Db, storeId: ObjectId, enabled: boolean) {
  await settings(db).updateOne({ storeId }, { $set: { enabled } }, { upsert: true });
}

const roomCache = new Map<string, { full: boolean; until: number }>();

/** True when this store, or the server as a whole, has no room for new recordings. */
export async function isRecordingFull(db: Db, storeId: ObjectId): Promise<boolean> {
  const key = storeId.toString();
  const cached = roomCache.get(key);
  if (cached && cached.until > Date.now()) return cached.full;
  const sum = { $group: { _id: null, bytes: { $sum: '$bytes' } } };
  const [store] = await recordings(db).aggregate<{ bytes: number }>([{ $match: { storeId } }, sum]).toArray();
  const [all] = await chunks(db)
    .aggregate<{ storageStats: { size: number } }>([{ $collStats: { storageStats: {} } }])
    .toArray()
    .catch(() => []);
  const full = (store?.bytes ?? 0) >= MAX_STORE_BYTES || (all?.storageStats.size ?? 0) >= MAX_TOTAL_BYTES;
  roomCache.set(key, { full, until: Date.now() + 60_000 });
  return full;
}

interface ReplayEvent {
  type: number;
  timestamp: number;
  data?: { tag?: unknown; payload?: { path?: unknown; from?: unknown }; source?: unknown; type?: unknown };
}

function deviceFrom(userAgent: string): RecordingDoc['device'] {
  if (/ipad|tablet/i.test(userAgent) || (/android/i.test(userAgent) && !/mobile/i.test(userAgent))) return 'tablet';
  return /mobi|iphone|android/i.test(userAgent) ? 'phone' : 'computer';
}

/** What the admin list needs to know, read from the replay events themselves. */
function summarise(events: ReplayEvent[]) {
  let firstAt = Infinity;
  let lastAt = 0;
  let clicks = 0;
  let source: string | undefined;
  const pages: RecordingDoc['pages'] = [];
  for (const e of events) {
    firstAt = Math.min(firstAt, e.timestamp);
    lastAt = Math.max(lastAt, e.timestamp);
    // rrweb: 3 = something changed, source 2 = mouse or touch, type 2 = click.
    if (e.type === 3 && e.data?.source === 2 && e.data.type === 2) clicks += 1;
    if (e.type === 5 && e.data?.tag === 'page' && typeof e.data.payload?.path === 'string') {
      pages.push({ path: e.data.payload.path.slice(0, 200), at: e.timestamp });
      if (typeof e.data.payload.from === 'string') source = e.data.payload.from.slice(0, 100);
    }
  }
  return { firstAt, lastAt, clicks, source, pages };
}

/**
 * Stores one piece of a recording.
 * - `saved`
 * - `stop`: this visit shouldn't send any more (switched off, full, too long)
 * - `invalid`: not a piece of a recording
 */
export async function saveRecordingChunk(
  db: Db,
  storeId: ObjectId,
  id: string,
  body: unknown,
  userAgent: string,
): Promise<'saved' | 'stop' | 'invalid'> {
  if (!/^[a-f0-9]{32}$/.test(id) || !Buffer.isBuffer(body) || body.length < 3) return 'invalid';

  const existing = await recordings(db).findOne({ _id: id });
  if (existing && !existing.storeId.equals(storeId)) return 'invalid';
  if (existing && (existing.deleted || existing.bytes >= MAX_RECORDING_BYTES)) return 'stop';
  if (existing && Date.now() - existing.startedAt.getTime() > MAX_VISIT_MS) return 'stop';
  if (!(await isRecordingOn(db, storeId))) return 'stop';
  if (!existing && (await isRecordingFull(db, storeId))) return 'stop';

  // Pieces sent while the page was closing arrive as plain text.
  const zipped = body[0] === 0x1f && body[1] === 0x8b;
  let events: ReplayEvent[];
  let data: Buffer;
  try {
    const raw = zipped ? await gunzipAsync(body, { maxOutputLength: MAX_RAW_BYTES }) : body;
    const text = raw.toString('utf8');
    events = JSON.parse(text);
    // readRecording joins pieces by their brackets.
    if (!Array.isArray(events) || !events.length || text[0] !== '[' || text[text.length - 1] !== ']') return 'invalid';
    if (!events.every((e) => e && typeof e === 'object' && typeof e.type === 'number' && Number.isFinite(e.timestamp))) return 'invalid';
    data = zipped ? body : await gzipAsync(body);
  } catch {
    return 'invalid';
  }

  const { firstAt, lastAt, clicks, source, pages } = summarise(events);
  const startedAt = existing?.startedAt ?? new Date();
  const expiresAt = new Date(startedAt.getTime() + KEEP_MS);
  const seen = (start: string) => pages.some((p) => p.path.startsWith(start));

  await recordings(db).updateOne(
    { _id: id, storeId },
    {
      $setOnInsert: { startedAt, expiresAt, device: deviceFrom(userAgent) },
      $min: { firstAt },
      $max: { lastAt },
      $inc: { clicks, bytes: data.length },
      $push: { pages: { $each: pages, $sort: { at: 1 }, $slice: MAX_PAGES } },
      ...(source || seen('/checkout') || seen('/order-confirmed')
        ? {
            $set: {
              ...(source ? { source } : {}),
              ...(seen('/checkout') ? { checkout: true } : {}),
              ...(seen('/order-confirmed') ? { ordered: true } : {}),
            },
          }
        : {}),
    },
    { upsert: true },
  );
  await chunks(db).insertOne({ recordingId: id, storeId, expiresAt, from: firstAt, data: new Binary(data) });
  return 'saved';
}

/** The whole replay as JSON text, piece by piece, oldest first. */
export async function* readRecording(db: Db, storeId: ObjectId, id: string): AsyncGenerator<string> {
  let separator = '[';
  for await (const chunk of chunks(db).find({ recordingId: id, storeId }).sort({ from: 1, _id: 1 })) {
    const raw = await gunzipAsync(Buffer.from(chunk.data.buffer), { maxOutputLength: MAX_RAW_BYTES });
    yield separator + raw.toString('utf8').slice(1, -1);
    separator = ',';
  }
  yield separator === '[' ? '[]' : ']';
}

/** Hides the recording now; the database removes it for good a minute later. */
export async function deleteRecording(db: Db, storeId: ObjectId, id: string): Promise<boolean> {
  const expiresAt = new Date(Date.now() + UNDO_MS);
  const result = await recordings(db).updateOne({ _id: id, storeId }, { $set: { deleted: true, expiresAt } });
  await chunks(db).updateMany({ recordingId: id, storeId }, { $set: { expiresAt } });
  return result.matchedCount > 0;
}

export async function restoreRecording(db: Db, storeId: ObjectId, id: string): Promise<boolean> {
  const doc = await recordings(db).findOne({ _id: id, storeId });
  if (!doc) return false;
  const expiresAt = new Date(doc.startedAt.getTime() + KEEP_MS);
  await chunks(db).updateMany({ recordingId: id, storeId }, { $set: { expiresAt } });
  await recordings(db).updateOne({ _id: id, storeId }, { $set: { expiresAt }, $unset: { deleted: '' } });
  return true;
}
