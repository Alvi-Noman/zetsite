import fs from 'fs';
import path from 'path';
import { ObjectId, type Db, type Filter } from 'mongodb';

// Each store's library of uploaded files: one `media` document per file, saved
// on every upload, so a merchant can find and reuse it later. The files stay
// on disk under their content hash, which stores share when they upload the
// same picture. So deleting from the library only removes this store's entry,
// never the file: pages and other stores may still show it.

export const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');
export const PAGE_SIZE = 60;
/** How long a deleted entry is kept, for Undo. */
const UNDO_SECONDS = 60 * 60;

export type MediaType = 'image' | 'video' | '3d';
export const MEDIA_TYPES: MediaType[] = ['image', 'video', '3d'];

export interface ImageVariants {
  thumbnail: string;
  medium: string;
  large: string;
  original: string;
  placeholder?: string;
  avif: { thumbnail: string; medium: string; large: string };
}

export interface MediaDoc {
  _id: ObjectId;
  storeId: ObjectId;
  /** The address saved into pages and products. Unique within a store. */
  url: string;
  type: MediaType;
  name: string;
  variants?: ImageVariants;
  width?: number;
  height?: number;
  bytes?: number;
  /** Where a product import downloaded it from, so importing again doesn't. */
  sourceUrl?: string;
  createdAt: Date;
  deletedAt?: Date;
}

export const media = (db: Db) => db.collection<MediaDoc>('media');

export async function createMediaIndexes(db: Db) {
  await media(db).createIndex({ storeId: 1, url: 1 }, { unique: true });
  await media(db).createIndex({ storeId: 1, createdAt: -1, _id: -1 });
  await media(db).createIndex({ storeId: 1, sourceUrl: 1 }, { partialFilterExpression: { sourceUrl: { $type: 'string' } } });
  await media(db).createIndex({ deletedAt: 1 }, { expireAfterSeconds: UNDO_SECONDS });
  await db.collection('media_sync').createIndex({ storeId: 1 }, { unique: true });
}

type NewMedia = Omit<MediaDoc, '_id' | 'storeId' | 'createdAt' | 'deletedAt'>;

/** Saves an upload. The same file again moves to the top, under the name it already has. */
export async function addMedia(db: Db, storeId: ObjectId, { name, ...file }: NewMedia): Promise<MediaDoc> {
  const save = () =>
    media(db).findOneAndUpdate(
      { storeId, url: file.url },
      { $set: { ...file, createdAt: new Date() }, $setOnInsert: { name }, $unset: { deletedAt: '' } },
      { upsert: true, returnDocument: 'after', ignoreUndefined: true },
    );
  // Two copies of one file uploading together can both try to insert.
  const doc = await save().catch((error) => {
    if (error?.code === 11000) return save();
    throw error;
  });
  return doc!;
}

export function serializeMedia(doc: MediaDoc) {
  return {
    id: doc._id.toString(),
    url: doc.url,
    type: doc.type,
    name: doc.name,
    variants: doc.variants,
    width: doc.width ?? null,
    height: doc.height ?? null,
    bytes: doc.bytes ?? null,
    createdAt: doc.createdAt,
  };
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** One page of the library, newest first. `before` is the last item's cursor from the page above it. */
export async function listMedia(db: Db, storeId: ObjectId, { search, type, before }: { search?: string; type?: MediaType; before?: string }) {
  const all: Filter<MediaDoc> = { storeId, deletedAt: { $exists: false } };
  if (search) all.name = { $regex: escapeRegex(search), $options: 'i' };
  const page: Filter<MediaDoc> = type ? { ...all, type } : { ...all };
  const [ms, id] = before?.split('_') ?? [];
  if (id && ObjectId.isValid(id) && Number.isFinite(Number(ms))) {
    const at = new Date(Number(ms));
    page.$or = [{ createdAt: { $lt: at } }, { createdAt: at, _id: { $lt: new ObjectId(id) } }];
  }
  const [docs, groups] = await Promise.all([
    media(db)
      .find(page)
      .sort({ createdAt: -1, _id: -1 })
      .limit(PAGE_SIZE + 1)
      .toArray(),
    media(db)
      .aggregate<{ _id: MediaType; n: number }>([{ $match: all }, { $group: { _id: '$type', n: { $sum: 1 } } }])
      .toArray(),
  ]);
  const files = docs.slice(0, PAGE_SIZE);
  const last = files[files.length - 1];
  const counts = { all: 0, image: 0, video: 0, '3d': 0 };
  for (const g of groups) {
    counts[g._id] = g.n;
    counts.all += g.n;
  }
  return {
    files: files.map(serializeMedia),
    next: docs.length > PAGE_SIZE ? `${last.createdAt.getTime()}_${last._id}` : null,
    counts,
  };
}

const UPLOAD = /\/api\/uploads\/([0-9a-f]{64})(?:-(?:thumb|md|lg|orig)\.(?:webp|avif)|\.(mp4|webm|mov|glb|gltf))/g;

interface Found {
  hash: string;
  ext?: string;
  name?: string;
  at: Date;
}

function fileFromHash({ hash, ext, name }: Found): NewMedia | null {
  const file = (suffix: string) => `/api/uploads/${hash}${suffix}`;
  // Skips files that are no longer on disk. The size is the biggest copy we kept.
  const bytes = (suffix: string) => fs.statSync(path.join(UPLOAD_DIR, `${hash}${suffix}`), { throwIfNoEntry: false })?.size;
  if (!bytes(ext ? `.${ext}` : '-md.webp')) return null;
  if (ext) {
    const type = ext === 'glb' || ext === 'gltf' ? '3d' : 'video';
    return { url: file(`.${ext}`), type, name: name || (type === 'video' ? 'Video' : '3D model'), bytes: bytes(`.${ext}`) };
  }
  return {
    url: file('-md.webp'),
    type: 'image',
    name: name || 'Picture',
    bytes: bytes('-orig.webp'),
    variants: {
      thumbnail: file('-thumb.webp'),
      medium: file('-md.webp'),
      large: file('-lg.webp'),
      original: file('-orig.webp'),
      avif: { thumbnail: file('-thumb.avif'), medium: file('-md.avif'), large: file('-lg.avif') },
    },
  };
}

/**
 * Uploads made before the library existed weren't listed anywhere. The first
 * time a store opens its library, add what its products and pages are using.
 */
export async function importExistingMedia(db: Db, storeId: ObjectId) {
  if (await db.collection('media_sync').findOne({ storeId })) return;

  const found = new Map<string, Found>();
  const add = (hash: string, ext: string | undefined, name: string | undefined, at: unknown) => {
    const date = at instanceof Date ? at : new Date();
    const known = found.get(hash);
    if (!known) found.set(hash, { hash, ext, name, at: date });
    else if (!known.name && name) known.name = name;
  };

  for await (const product of db.collection('products').find({ storeId }).project({ media: 1, title: 1, description: 1, createdAt: 1 })) {
    for (const m of Array.isArray(product.media) ? product.media : []) {
      for (const [, hash, ext] of String(m?.url ?? '').matchAll(UPLOAD)) add(hash, ext, m.name || product.title, product.createdAt);
    }
    for (const [, hash, ext] of String(product.description ?? '').matchAll(UPLOAD)) add(hash, ext, product.title, product.createdAt);
  }
  for (const [collection, nameKey] of [
    ['pages', null],
    ['landing_pages', 'title'],
    ['landing_page_templates', 'name'],
    ['global_sections', 'label'],
    ['store_themes', null],
    ['collections', 'name'],
  ] as const) {
    for await (const doc of db.collection(collection).find({ storeId })) {
      const name = nameKey && typeof doc[nameKey] === 'string' ? doc[nameKey] : undefined;
      for (const [, hash, ext] of JSON.stringify(doc).matchAll(UPLOAD)) add(hash, ext, name, doc.createdAt ?? doc.updatedAt);
    }
  }

  const writes = [...found.values()].flatMap((f) => {
    const file = fileFromHash(f);
    if (!file) return [];
    return [{ updateOne: { filter: { storeId, url: file.url }, update: { $setOnInsert: { ...file, createdAt: f.at } }, upsert: true } }];
  });
  if (writes.length) await media(db).bulkWrite(writes, { ordered: false, ignoreUndefined: true });
  await db.collection('media_sync').updateOne({ storeId }, { $set: { syncedAt: new Date() } }, { upsert: true });
}
