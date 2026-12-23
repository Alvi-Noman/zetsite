import { MongoClient } from 'mongodb';
import { env } from '@zetsite/config/validateEnv';
import { createUniqueHandle } from './slugify.js';
import { createSpeedIndexes } from './storefrontSpeed.js';
import { createMediaIndexes } from './media.js';
import { createRecordingIndexes } from './recordings.js';
import { createAnalyticsIndexes } from './analytics.js';
import { createDiscountIndexes } from './discounts.js';
import { createIntegrationIndexes } from './integrationWebhooks.js';

export const client = new MongoClient(env.MONGODB_URI);

// Backfills a `handle` on documents created before the field existed, so the
// unique index below can be built and public /:handle storefront routes work
// for pre-existing data too.
async function backfillHandles(db: ReturnType<MongoClient['db']>, collectionName: string, nameField: string) {
  const missing = await db
    .collection(collectionName)
    .find({ handle: { $exists: false } })
    .toArray();

  for (const doc of missing) {
    const handle = await createUniqueHandle(db, collectionName, doc.storeId, doc[nameField] ?? collectionName, doc._id);
    await db.collection(collectionName).updateOne({ _id: doc._id }, { $set: { handle } });
  }
}

export async function connectDb() {
  console.log('Connecting to MongoDB...');
  await client.connect();
  console.log('Connected to MongoDB!');
  const db = client.db();

  await backfillHandles(db, 'products', 'title');
  await backfillHandles(db, 'collections', 'name');

  await db.collection('products').createIndex({ storeId: 1, createdAt: -1 });
  // The storefront's lists: newest first, in the same order on every page.
  await db.collection('products').createIndex({ storeId: 1, createdAt: -1, _id: -1 });
  await db
    .collection('products')
    .createIndex({ storeId: 1, handle: 1 }, { unique: true, partialFilterExpression: { handle: { $type: 'string' } } });
  // Supports the collection-detail storefront route's products-in-collection
  // lookup (find({ storeId, collections: <id> })), otherwise a full scan.
  await db.collection('products').createIndex({ storeId: 1, collections: 1 });
  await db.collection('collections').createIndex({ storeId: 1, name: 1 }, { unique: true });
  await db
    .collection('collections')
    .createIndex({ storeId: 1, handle: 1 }, { unique: true, partialFilterExpression: { handle: { $type: 'string' } } });
  await db.collection('pages').createIndex({ storeId: 1, page: 1 }, { unique: true });
  await db.collection('landing_pages').createIndex({ storeId: 1, slug: 1 }, { unique: true });
  await db.collection('landing_pages').createIndex({ storeId: 1, updatedAt: -1 });
  await db.collection('landing_pages').createIndex({ storeId: 1, sourceProductId: 1 });
  await db.collection('landing_page_analytics').createIndex({ landingPageId: 1, date: 1 }, { unique: true });
  await db.collection('landing_page_analytics').createIndex({ storeId: 1, date: 1 });
  await db.collection('landing_page_templates').createIndex({ storeId: 1, createdAt: -1 });
  await db.collection('store_themes').createIndex({ storeId: 1 }, { unique: true });
  await db.collection('global_sections').createIndex({ storeId: 1, createdAt: -1 });
  await db.collection('form_submissions').createIndex({ storeId: 1, createdAt: -1 });
  await db.collection('orders').createIndex({ storeId: 1, createdAt: -1 });
  await db
    .collection('orders')
    .createIndex(
      { storeId: 1, idempotencyKey: 1 },
      { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } },
    );
  // Customers (see utils/customers.ts): one per store per phone/email key,
  // plus the sorts the admin list offers.
  await db.collection('orders').createIndex({ storeId: 1, customerKey: 1, createdAt: -1 });
  // Fraud protection (utils/fraud.ts): velocity counts per phone, device and IP,
  // the blocklist (also counted across stores), and 30 days of blocked attempts.
  await db.collection('orders').createIndex({ storeId: 1, 'signals.phone': 1, createdAt: -1 });
  await db.collection('orders').createIndex({ storeId: 1, 'signals.deviceId': 1, createdAt: -1 }, { sparse: true });
  await db.collection('orders').createIndex({ storeId: 1, 'signals.ip': 1, createdAt: -1 }, { sparse: true });
  await db.collection('store_fraud').createIndex({ storeId: 1 }, { unique: true });
  await db.collection('fraud_blocklist').createIndex({ storeId: 1, type: 1, value: 1 }, { unique: true });
  await db.collection('fraud_blocklist').createIndex({ type: 1, value: 1 });
  await db.collection('fraud_events').createIndex({ storeId: 1, createdAt: -1 });
  await db.collection('fraud_events').createIndex({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 });
  await db.collection('customers').createIndex({ storeId: 1, key: 1 }, { unique: true });
  await db.collection('customers').createIndex({ storeId: 1, lastOrderAt: -1 });
  await db.collection('customers').createIndex({ storeId: 1, amountSpent: -1 });
  await db.collection('customers').createIndex({ storeId: 1, ordersCount: -1 });
  await db.collection('customers').createIndex({ storeId: 1, createdAt: -1 });
  await db.collection('customers').createIndex({ storeId: 1, nameLower: 1 });
  await db.collection('customers').createIndex({ storeId: 1, tags: 1 });
  await db.collection('customer_sync').createIndex({ storeId: 1 }, { unique: true });
  // Meta catalogue settings (utils/metaCatalog.ts); the public feed is looked up by token.
  await db.collection('meta_catalog').createIndex({ storeId: 1 }, { unique: true });
  await db.collection('meta_catalog').createIndex({ feedToken: 1 }, { unique: true });
  await db.collection('abandoned_checkouts').createIndex({ storeId: 1, key: 1 }, { unique: true });
  await db.collection('abandoned_checkouts').createIndex({ storeId: 1, updatedAt: -1 });
  // Auto-purge stale drafts that never convert or get manually dismissed —
  // 30 days is long enough for a merchant follow-up window without the
  // collection growing forever.
  await db.collection('abandoned_checkouts').createIndex({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 30 });
  await createSpeedIndexes(db);
  await createRecordingIndexes(db);
  await createAnalyticsIndexes(db);
  await createDiscountIndexes(db);
  await db.collection('orders').createIndex({ storeId: 1, 'attribution.channel': 1, createdAt: -1 }, { sparse: true });
  await createMediaIndexes(db);
  await createIntegrationIndexes(db);
  await db.collection('store_pixels').createIndex({ storeId: 1 }, { unique: true });
  // Single-use handoff for the browser extension's Alibaba import (see productRoutes.ts's
  // /imports/draft endpoints) — never read twice, so 24h is just a safety net against a draft
  // nobody ever opens rather than a real usage window.
  await db.collection('pending_import_drafts').createIndex({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 });
}

export function getDb() {
  return client.db();
}
