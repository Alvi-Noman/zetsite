// The store's file library. Files are added by uploadRoutes.ts.
import { Router, type Router as RouterType } from 'express';
import { ObjectId } from 'mongodb';
import { requireAuth, type AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { getDb } from '../utils/db.js';
import { importExistingMedia, listMedia, media, MEDIA_TYPES, serializeMedia } from '../utils/media.js';

const router: RouterType = Router();
router.use(requireAuth);

const text = (v: unknown) => (typeof v === 'string' ? v.trim() : '');

/** Matches this file only when it belongs to the signed-in store. */
function ownFile(req: AuthenticatedRequest) {
  return ObjectId.isValid(req.params.id) ? { _id: new ObjectId(req.params.id), storeId: new ObjectId(req.user!.storeId) } : null;
}

router.get('/', async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const storeId = new ObjectId(req.user!.storeId);
  try {
    await importExistingMedia(db, storeId);
  } catch (error) {
    // Newer uploads can still be listed; the import runs again next time.
    console.error('Could not import existing media for store', req.user!.storeId, error);
  }
  const list = await listMedia(db, storeId, {
    search: text(req.query.search).slice(0, 100),
    type: MEDIA_TYPES.find((t) => t === req.query.type),
    before: text(req.query.before),
  });
  res.json({ success: true, ...list });
});

router.patch('/:id', async (req: AuthenticatedRequest, res) => {
  const name = text(req.body?.name).slice(0, 200);
  if (!name) {
    res.status(400).json({ success: false, message: 'Give the file a name' });
    return;
  }
  const own = ownFile(req);
  const doc = own && (await media(getDb()).findOneAndUpdate(own, { $set: { name } }, { returnDocument: 'after' }));
  if (!doc) {
    res.status(404).json({ success: false, message: 'File not found' });
    return;
  }
  res.json({ success: true, file: serializeMedia(doc) });
});

router.delete('/:id', async (req: AuthenticatedRequest, res) => {
  const own = ownFile(req);
  const result = own && (await media(getDb()).updateOne(own, { $set: { deletedAt: new Date() } }));
  res.status(result?.matchedCount ? 200 : 404).json({ success: !!result?.matchedCount });
});

router.post('/:id/restore', async (req: AuthenticatedRequest, res) => {
  const own = ownFile(req);
  const result = own && (await media(getDb()).updateOne(own, { $unset: { deletedAt: '' } }));
  res.status(result?.matchedCount ? 200 : 404).json({ success: !!result?.matchedCount });
});

export default router;
