// The admin's side of shopper recordings. Stores send them in through
// storefrontRoutes.ts's /:slug/recordings.
import { Router, type Router as RouterType } from 'express';
import { ObjectId, type Db, type Filter } from 'mongodb';
import { requireAuth, type AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { getDb } from '../utils/db.js';
import {
  deleteRecording,
  isRecordingFull,
  isRecordingOn,
  KEEP_DAYS,
  readRecording,
  recordings,
  restoreRecording,
  setRecordingOn,
  type RecordingDoc,
} from '../utils/recordings.js';

const router: RouterType = Router();
router.use(requireAuth);

const PAGE_SIZE = 50;

const RESULTS: Record<string, Filter<RecordingDoc>> = {
  ordered: { ordered: true },
  checkout: { checkout: true, ordered: { $ne: true } },
  left: { checkout: { $ne: true }, ordered: { $ne: true } },
};
const DEVICES = ['phone', 'tablet', 'computer'];

/** Names for the product, collection and landing pages in these visits, by path. */
async function pageNames(db: Db, storeId: ObjectId, docs: RecordingDoc[]): Promise<Record<string, string>> {
  const paths = [...new Set(docs.flatMap((d) => d.pages.map((p) => p.path)))];
  const names: Record<string, string> = {};
  await Promise.all(
    [
      { prefix: '/products/', collection: 'products', key: 'handle', name: 'title' },
      { prefix: '/collections/', collection: 'collections', key: 'handle', name: 'name' },
      { prefix: '/pages/', collection: 'landing_pages', key: 'slug', name: 'title' },
    ].map(async ({ prefix, collection, key, name }) => {
      const keys = paths.filter((p) => p.startsWith(prefix)).map((p) => p.slice(prefix.length));
      if (!keys.length) return;
      const found = await db
        .collection(collection)
        .find({ storeId, [key]: { $in: keys } })
        .project({ [key]: 1, [name]: 1 })
        .toArray();
      for (const doc of found) if (doc[name]) names[prefix + doc[key]] = doc[name];
    }),
  );
  return names;
}

function serialize(doc: RecordingDoc, names: Record<string, string>) {
  return {
    id: doc._id,
    startedAt: doc.startedAt,
    expiresAt: doc.expiresAt,
    seconds: Math.max(0, Math.round((doc.lastAt - doc.firstAt) / 1000)),
    device: doc.device,
    source: doc.source ?? null,
    pages: doc.pages.map((p) => ({ path: p.path, name: names[p.path] ?? null, at: p.at })),
    clicks: doc.clicks,
    result: doc.ordered ? 'ordered' : doc.checkout ? 'checkout' : 'left',
  };
}

router.get('/', async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.user!.storeId);
  const filter: Filter<RecordingDoc> = { storeId, deleted: { $ne: true } };
  const list: Filter<RecordingDoc> = { ...filter, ...(RESULTS[String(req.query.result)] ?? {}) };
  if (DEVICES.includes(String(req.query.device))) list.device = req.query.device as RecordingDoc['device'];
  const before = new Date(String(req.query.before ?? ''));
  if (!Number.isNaN(before.getTime())) list.startedAt = { $lt: before };

  const [docs, [totals], enabled, full] = await Promise.all([
    recordings(db).find(list).sort({ startedAt: -1 }).limit(PAGE_SIZE + 1).toArray(),
    recordings(db)
      .aggregate<{ all: number; ordered: number; checkout: number; ms: number }>([
        { $match: filter },
        {
          $group: {
            _id: null,
            all: { $sum: 1 },
            ordered: { $sum: { $cond: ['$ordered', 1, 0] } },
            checkout: { $sum: { $cond: [{ $and: ['$checkout', { $not: ['$ordered'] }] }, 1, 0] } },
            ms: { $avg: { $subtract: ['$lastAt', '$firstAt'] } },
          },
        },
      ])
      .toArray(),
    isRecordingOn(db, storeId),
    isRecordingFull(db, storeId),
  ]);
  const page = docs.slice(0, PAGE_SIZE);
  const { all = 0, ordered = 0, checkout = 0, ms = 0 } = totals ?? {};
  const names = await pageNames(db, storeId, page);
  res.json({
    success: true,
    recordings: page.map((d) => serialize(d, names)),
    more: docs.length > PAGE_SIZE,
    counts: { all, ordered, checkout, left: all - ordered - checkout },
    averageSeconds: Math.round(ms / 1000),
    enabled,
    full,
    keepDays: KEEP_DAYS,
  });
});

router.put('/settings', async (req: AuthenticatedRequest, res) => {
  if (typeof req.body?.enabled !== 'boolean') {
    res.status(400).json({ success: false, message: 'enabled must be true or false' });
    return;
  }
  await setRecordingOn(getDb(), new ObjectId(req.user!.storeId), req.body.enabled);
  res.json({ success: true });
});

router.get('/:id', async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.user!.storeId);
  const doc = await recordings(db).findOne({ _id: req.params.id, storeId, deleted: { $ne: true } });
  if (!doc) {
    res.status(404).json({ success: false, message: 'Recording not found' });
    return;
  }
  res.json({ success: true, recording: serialize(doc, await pageNames(db, storeId, [doc])) });
});

router.get('/:id/events', async (req: AuthenticatedRequest, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.type('application/json');
  try {
    for await (const part of readRecording(getDb(), new ObjectId(req.user!.storeId), req.params.id)) res.write(part);
    res.end();
  } catch (error) {
    console.error('Could not read recording', req.params.id, error);
    res.destroy();
  }
});

router.delete('/:id', async (req: AuthenticatedRequest, res) => {
  const ok = await deleteRecording(getDb(), new ObjectId(req.user!.storeId), req.params.id);
  res.status(ok ? 200 : 404).json({ success: ok });
});

router.post('/:id/restore', async (req: AuthenticatedRequest, res) => {
  const ok = await restoreRecording(getDb(), new ObjectId(req.user!.storeId), req.params.id);
  res.status(ok ? 200 : 404).json({ success: ok });
});

export default router;
