import { MongoClient } from 'mongodb';
import { env } from '@zetsite/config/validateEnv';

export const client = new MongoClient(env.MONGODB_URI);

export async function connectDb() {
  console.log('Connecting to MongoDB...');
  await client.connect();
  console.log('Connected to MongoDB!');
  const db = client.db();
  await db.collection('users').createIndex({ email: 1 }, { unique: true });
  await db.collection('stores').createIndex({ slug: 1 }, { unique: true });
  await db.collection('custom_domains').createIndex({ domain: 1 }, { unique: true });
  await db.collection('custom_domains').createIndex({ storeId: 1 });
  // Only for live tokens: an ended connection has none, and a plain unique index
  // allows just one document without it, so a second store couldn't disconnect.
  const tokenIndex = await db.collection('integration_connections').indexes().catch(() => []);
  if (tokenIndex.some((i) => i.name === 'accessTokenHash_1' && !i.partialFilterExpression)) {
    await db.collection('integration_connections').dropIndex('accessTokenHash_1');
  }
  await db
    .collection('integration_connections')
    .createIndex({ accessTokenHash: 1 }, { unique: true, partialFilterExpression: { accessTokenHash: { $type: 'string' } } });
  await db.collection('integration_connections').createIndex({ storeId: 1, appId: 1 });
  await db.collection('integration_auth_codes').createIndex({ code: 1 }, { unique: true });
  // Single-use, short-lived codes — TTL cleanup means an expired-but-unused code
  // just disappears rather than needing an explicit sweep.
  await db.collection('integration_auth_codes').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await db.collection('password_resets').createIndex({ tokenHash: 1 }, { unique: true });
  await db.collection('password_resets').createIndex({ userId: 1 });
  await db.collection('password_resets').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await db.collection('signup_codes').createIndex({ email: 1 }, { unique: true });
  await db.collection('signup_codes').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
}

export function getDb() {
  return client.db();
}
