import { Router, type Router as RouterType } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import { ObjectId } from 'mongodb';
import { requireAuth, type AuthenticatedRequest } from '../middleware/authMiddleware.js';
import { getDb } from '../utils/db.js';
import { serializeMedia } from '../utils/media.js';
import { BadFileError, saveFile } from '../services/fileService.js';

const router: RouterType = Router();

const MAX_UPLOAD_MB = 50;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_MB * 1024 * 1024 },
});

const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  // Per store, and enough to add a few dozen products with photos in one go.
  limit: 300,
  keyGenerator: (req) => (req as AuthenticatedRequest).user!.storeId,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'That’s a lot of uploads at once. Wait a few minutes, then carry on.' },
});

router.post('/', requireAuth, uploadLimiter, (req: AuthenticatedRequest, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) {
      const tooBig = err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE';
      res.status(tooBig ? 413 : 400).json({ success: false, message: tooBig ? `Files can be up to ${MAX_UPLOAD_MB} MB` : err.message });
      return;
    }
    if (!req.file) {
      res.status(400).json({ success: false, message: 'No file uploaded' });
      return;
    }

    try {
      const { buffer, mimetype } = req.file;
      // multer reads file names as latin1, which garbles Bangla ones.
      const name = Buffer.from(req.file.originalname, 'latin1').toString('utf8').slice(0, 200);
      const doc = await saveFile(getDb(), new ObjectId(req.user!.storeId), { buffer, name, mimetype });
      res.status(201).json({ success: true, file: serializeMedia(doc) });
    } catch (error) {
      res.status(error instanceof BadFileError ? 400 : 500).json({ success: false, message: (error as Error).message });
    }
  });
});

export default router;
