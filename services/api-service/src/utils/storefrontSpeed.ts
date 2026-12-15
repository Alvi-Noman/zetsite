import type { Db, ObjectId } from 'mongodb';

// How fast a store's homepage opens for real shoppers. The storefront reports
// each visit's Largest Contentful Paint (nothing that identifies the visitor),
// and the admin home page shows the 75th percentile: the same measure and
// percentile Google uses, where 2.5 s or less is "good".

const COLLECTION = 'storefront_speed';
const KEEP_DAYS = 28;
const MIN_MS = 20;
const MAX_MS = 60_000;

export async function createSpeedIndexes(db: Db) {
  await db.collection(COLLECTION).createIndex({ storeId: 1, ms: 1 });
  await db.collection(COLLECTION).createIndex({ createdAt: 1 }, { expireAfterSeconds: KEEP_DAYS * 24 * 60 * 60 });
}

/** Returns false when the reported value can't be a real page load. */
export async function recordHomepageSpeed(db: Db, storeId: ObjectId, value: unknown): Promise<boolean> {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < MIN_MS || value > MAX_MS) return false;
  await db.collection(COLLECTION).insertOne({ storeId, ms: Math.round(value), createdAt: new Date() });
  return true;
}

export async function getHomepageSpeed(db: Db, storeId: ObjectId): Promise<{ ms: number; visits: number } | null> {
  const collection = db.collection(COLLECTION);
  const visits = await collection.countDocuments({ storeId });
  if (!visits) return null;
  const [row] = await collection
    .find({ storeId })
    .sort({ ms: 1 })
    .skip(Math.ceil(visits * 0.75) - 1)
    .limit(1)
    .toArray();
  return row ? { ms: row.ms, visits } : null;
}
