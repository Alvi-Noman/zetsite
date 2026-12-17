// Turns an uploaded or downloaded file into what stores serve, and lists it in
// the store's library. Used by uploadRoutes.ts and the product import.
import path from 'path';
import crypto from 'crypto';
import fs from 'fs';
import sharp from 'sharp';
import { fileTypeFromBuffer } from 'file-type';
import type { Db, ObjectId } from 'mongodb';
import { addMedia, UPLOAD_DIR, type ImageVariants, type MediaDoc } from '../utils/media.js';

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED_IMAGE_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']);
const ALLOWED_VIDEO_MIME = new Set(['video/mp4', 'video/webm', 'video/quicktime']);
const ALLOWED_MODEL_EXT = new Set(['glb', 'gltf']);

const IMAGE_WIDTHS = {
  thumbnail: 200,
  medium: 800,
  large: 1600,
};

/** A file we can't use; the message is for the merchant. */
export class BadFileError extends Error {}

function sha256(buffer: Buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

async function writeIfMissing(filename: string, buffer: Buffer): Promise<string> {
  const filePath = path.join(UPLOAD_DIR, filename);
  if (!fs.existsSync(filePath)) {
    await fs.promises.writeFile(filePath, buffer);
  }
  return `/api/uploads/${filename}`;
}

// Re-encodes to WebP (fallback) and AVIF (preferred, ~20-30% smaller) at
// three widths, plus a full-size WebP "original" and a tiny base64 blur
// placeholder (LQIP). Content-addressed by hash so identical uploads dedupe
// and URLs are safe to cache forever.
async function processImage(buffer: Buffer): Promise<ImageVariants> {
  const hash = sha256(buffer);
  const normalized = sharp(buffer).rotate();

  const [
    thumbnailBuf,
    mediumBuf,
    largeBuf,
    originalBuf,
    placeholderBuf,
    thumbnailAvifBuf,
    mediumAvifBuf,
    largeAvifBuf,
  ] = await Promise.all([
    normalized.clone().resize({ width: IMAGE_WIDTHS.thumbnail, withoutEnlargement: true }).webp({ quality: 70 }).toBuffer(),
    normalized.clone().resize({ width: IMAGE_WIDTHS.medium, withoutEnlargement: true }).webp({ quality: 78 }).toBuffer(),
    normalized.clone().resize({ width: IMAGE_WIDTHS.large, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer(),
    normalized.clone().webp({ quality: 88 }).toBuffer(),
    normalized.clone().resize({ width: 24 }).webp({ quality: 20 }).toBuffer(),
    normalized.clone().resize({ width: IMAGE_WIDTHS.thumbnail, withoutEnlargement: true }).avif({ quality: 50 }).toBuffer(),
    normalized.clone().resize({ width: IMAGE_WIDTHS.medium, withoutEnlargement: true }).avif({ quality: 55 }).toBuffer(),
    normalized.clone().resize({ width: IMAGE_WIDTHS.large, withoutEnlargement: true }).avif({ quality: 60 }).toBuffer(),
  ]);

  const [thumbnail, medium, large, original, avifThumbnail, avifMedium, avifLarge] = await Promise.all([
    writeIfMissing(`${hash}-thumb.webp`, thumbnailBuf),
    writeIfMissing(`${hash}-md.webp`, mediumBuf),
    writeIfMissing(`${hash}-lg.webp`, largeBuf),
    writeIfMissing(`${hash}-orig.webp`, originalBuf),
    writeIfMissing(`${hash}-thumb.avif`, thumbnailAvifBuf),
    writeIfMissing(`${hash}-md.avif`, mediumAvifBuf),
    writeIfMissing(`${hash}-lg.avif`, largeAvifBuf),
  ]);

  return {
    thumbnail,
    medium,
    large,
    original,
    placeholder: `data:image/webp;base64,${placeholderBuf.toString('base64')}`,
    avif: { thumbnail: avifThumbnail, medium: avifMedium, large: avifLarge },
  };
}

/**
 * A moving GIF, kept moving as an animated WebP (far smaller than the GIF).
 * One size only, named so it's never mistaken for a picture with variants.
 * Returns null for a GIF with a single frame, which is an ordinary picture.
 */
async function processAnimation(buffer: Buffer): Promise<string | null> {
  const { pages = 1 } = await sharp(buffer).metadata();
  if (pages < 2) return null;
  const animated = await sharp(buffer, { animated: true })
    .resize({ width: IMAGE_WIDTHS.medium, withoutEnlargement: true })
    .webp({ quality: 75 })
    .toBuffer();
  return writeIfMissing(`${sha256(buffer)}-anim.webp`, animated);
}

/** Width and height as seen, after a phone photo's rotation is applied. */
async function imageSize(buffer: Buffer): Promise<{ width?: number; height?: number }> {
  const { width, height, orientation = 1 } = await sharp(buffer).metadata();
  return orientation >= 5 ? { width: height, height: width } : { width, height };
}

/** Saves a file and returns its library entry. Throws BadFileError for one that can't be used. */
export async function saveFile(
  db: Db,
  storeId: ObjectId,
  file: { buffer: Buffer; name: string; /** What the sender said it is, if its bytes don't tell. */ mimetype?: string; sourceUrl?: string },
): Promise<MediaDoc> {
  const { buffer, name, sourceUrl } = file;
  const add = (saved: Pick<MediaDoc, 'url' | 'type' | 'variants' | 'width' | 'height'>) =>
    addMedia(db, storeId, { ...saved, name, bytes: buffer.length, sourceUrl });

  // Sniff real bytes rather than trusting the client-supplied Content-Type.
  const detected = await fileTypeFromBuffer(buffer);
  const mime = detected?.mime ?? file.mimetype ?? '';
  const originalExt = path.extname(name).slice(1).toLowerCase();

  if (ALLOWED_IMAGE_MIME.has(mime)) {
    let variants: ImageVariants | undefined;
    let animation: string | null = null;
    let dimensions: { width?: number; height?: number };
    try {
      dimensions = await imageSize(buffer);
      if (mime === 'image/gif') animation = await processAnimation(buffer);
      if (!animation) variants = await processImage(buffer);
    } catch {
      // sharp rejects anything it can't actually decode, regardless of
      // what the client claimed the content-type was — this is the real
      // validation gate, not just the MIME sniff above.
      throw new BadFileError('Invalid or corrupted image file');
    }
    return add({ url: animation ?? variants!.medium, type: 'image', variants, ...dimensions });
  }
  if (ALLOWED_VIDEO_MIME.has(mime)) {
    return add({ url: await writeIfMissing(`${sha256(buffer)}.${detected?.ext ?? 'mp4'}`, buffer), type: 'video' });
  }
  if (ALLOWED_MODEL_EXT.has(originalExt)) {
    return add({ url: await writeIfMissing(`${sha256(buffer)}.${originalExt}`, buffer), type: '3d' });
  }
  if (mime === 'image/heic' || mime === 'image/heif') {
    throw new BadFileError('iPhone HEIC photos aren’t supported. Save it as a JPEG and try again');
  }
  throw new BadFileError('Use a JPEG, PNG, WebP, AVIF or GIF image, or an MP4, WebM or MOV video');
}
