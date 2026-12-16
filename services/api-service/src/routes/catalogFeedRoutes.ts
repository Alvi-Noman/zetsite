// Public, token-addressed product feed for Meta catalogues (and anything
// else that reads the same CSV format), plus JPEG copies of product images —
// see utils/metaCatalog.ts.
import fs from 'node:fs';
import path from 'node:path';
import { Router, type Router as RouterType } from 'express';
import rateLimit from 'express-rate-limit';
import sharp from 'sharp';
import { getDb } from '../utils/db.js';
import { UPLOAD_DIR } from '../utils/media.js';
import { buildFeed, feedCsv, fetchStoreInfo, publicAppUrl, type MetaCatalogDoc } from '../utils/metaCatalog.js';

const router: RouterType = Router();

const feedLimiter = rateLimit({ windowMs: 60 * 1000, limit: 60, standardHeaders: true, legacyHeaders: false });

router.get('/img/:file', feedLimiter, async (req, res) => {
  const m = /^([a-f0-9]{64})\.jpg$/.exec(req.params.file);
  if (!m) {
    res.status(404).end();
    return;
  }
  const out = path.join(UPLOAD_DIR, `${m[1]}-catalog.jpg`);
  try {
    if (!fs.existsSync(out)) {
      const source = ['orig', 'lg', 'md'].map((v) => path.join(UPLOAD_DIR, `${m[1]}-${v}.webp`)).find((p) => fs.existsSync(p));
      if (!source) {
        res.status(404).end();
        return;
      }
      // Meta recommends at least 500×500 and caps at 8 MB; 1600px JPEG is plenty.
      const jpg = await sharp(source).resize({ width: 1600, height: 1600, fit: 'inside', withoutEnlargement: true }).flatten({ background: '#ffffff' }).jpeg({ quality: 88 }).toBuffer();
      await fs.promises.writeFile(out, jpg);
    }
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(out);
  } catch {
    res.status(404).end();
  }
});

router.get('/:file', feedLimiter, async (req, res) => {
  const m = /^([a-f0-9]{48})\.csv$/.exec(req.params.file);
  const col = getDb().collection<MetaCatalogDoc>('meta_catalog');
  const doc = m ? await col.findOne({ feedToken: m[1] }) : null;
  if (!doc) {
    res.status(404).send('Feed not found');
    return;
  }
  const store = await fetchStoreInfo(doc.storeId.toString());
  if (!store) {
    res.status(404).send('Store not found');
    return;
  }
  const { rows } = await buildFeed(doc.storeId, store, publicAppUrl(req));
  // Lets the admin show when Meta last pulled the catalogue.
  if (/facebook|meta/i.test(String(req.headers['user-agent'] ?? ''))) {
    col.updateOne({ _id: (doc as any)._id }, { $set: { feedLastFetchedAt: new Date() } }).catch(() => {});
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  res.send(feedCsv(rows));
});

export default router;
