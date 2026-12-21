// Saves products read from a spreadsheet. The admin reads the file and works
// out what changed (apps/builder/src/pages/products/sheet.ts); this checks and
// applies it. Only fields that are present change, and nothing is ever
// deleted: not products, and not a product's variants.
import { ObjectId, type Db } from 'mongodb';
import { createUniqueHandle } from '../utils/slugify.js';
import { media as library, type MediaDoc } from '../utils/media.js';
import { fetchRemoteFile } from '../utils/fetchRemote.js';
import { saveFile } from './fileService.js';
import { buildProductFields, newProductSku, UNCOUNTED_FROM, withSkus, type ProductOption, type StockEdit, type Variant } from './productService.js';
import { variantSku } from '@zetsite/shared/sku';

export const MAX_PRODUCTS = 25;
const MAX_IMAGES = 50;
const MAX_VARIANTS = 500;
const DOWNLOADS_AT_ONCE = 4;
/** Stops starting downloads then, so the answer beats the proxy's 60 seconds. */
const DOWNLOAD_MS = 30_000;

/** Something wrong with the merchant's data; the message is for them. */
export class ImportError extends Error {}

interface ImportVariant {
  values: string[];
  price?: number;
  sku?: string;
  available?: number;
  image?: string;
}

interface ImportProduct {
  id?: string;
  title?: string;
  description?: string;
  category?: string;
  collections?: string[];
  price?: number;
  compareAtPrice?: number;
  sku?: string;
  images?: string[];
  optionNames?: string[];
  variants?: ImportVariant[];
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);
const strings = (v: unknown, max: number, count: number) =>
  Array.isArray(v) ? v.map((x) => str(x, max) ?? '').filter(Boolean).slice(0, count) : undefined;

function number(v: unknown, what: string): number | undefined {
  if (v === undefined || v === null) return undefined;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 1e9) throw new ImportError(`${what} must be a number, 0 or more`);
  return v;
}

function clean(input: any): ImportProduct {
  if (!input || typeof input !== 'object') throw new ImportError('This product is empty');
  if (input.id !== undefined && (typeof input.id !== 'string' || !ObjectId.isValid(input.id))) throw new ImportError('The Product ID isn’t one of ours');
  const variants = Array.isArray(input.variants) ? input.variants : undefined;
  if (variants && variants.length > MAX_VARIANTS) throw new ImportError(`A product can have up to ${MAX_VARIANTS} variants`);
  return {
    id: input.id,
    title: str(input.title, 300),
    description: str(input.description, 100_000),
    category: str(input.category, 200),
    collections: strings(input.collections, 200, 50),
    price: number(input.price, 'Price'),
    compareAtPrice: number(input.compareAtPrice, 'Compare at price'),
    sku: str(input.sku, 200),
    images: strings(input.images, 2000, MAX_IMAGES),
    optionNames: strings(input.optionNames, 100, 10),
    variants: variants?.map((v: any) => ({
      values: strings(v?.values, 200, 10) ?? [],
      price: number(v?.price, 'Variant price'),
      sku: str(v?.sku, 200),
      available: number(v?.available, 'Stock'),
      image: str(v?.image, 2000),
    })),
  };
}

const LOCAL_FILE = /\/api\/uploads\/([0-9a-f]{64})(-(?:thumb|md|lg|orig)\.(?:webp|avif)|-anim\.webp|\.(?:mp4|webm|mov|glb|gltf))$/;
/** The saved address of one of our own files, whichever size was linked to. */
function localUrl(address: string): string | null {
  const m = address.split(/[?#]/)[0].match(LOCAL_FILE);
  if (!m) return null;
  return `/api/uploads/${m[1]}${/^-(?:thumb|md|lg|orig)/.test(m[2]) ? '-md.webp' : m[2]}`;
}

export type ProductMedia = Pick<MediaDoc, 'url' | 'type' | 'name' | 'variants'>;

/** Finds or downloads one picture. Files already in the store's library are reused. */
export async function getPicture(db: Db, storeId: ObjectId, address: string, existing: ProductMedia[]): Promise<ProductMedia> {
  const pick = ({ url, type, name, variants }: ProductMedia) => ({ url, type, name, variants });
  const kept = existing.find((m) => m.url === address || (localUrl(address) !== null && localUrl(m.url) === localUrl(address)));
  if (kept) return kept;
  const local = localUrl(address);
  const known = await library(db).findOne({ storeId, ...(local ? { url: local } : { sourceUrl: address }), deletedAt: { $exists: false } });
  if (known) return pick(known);
  const { body, mimetype, name } = await fetchRemoteFile(address);
  return pick(await saveFile(db, storeId, { buffer: body, mimetype, name, sourceUrl: address }));
}

async function collectionIds(db: Db, storeId: ObjectId, names: string[]): Promise<string[]> {
  const ids: string[] = [];
  for (const name of names) {
    const found = await db.collection('collections').findOne({ storeId, name }, { collation: { locale: 'en', strength: 2 } });
    if (found) {
      ids.push(found._id.toString());
      continue;
    }
    const handle = await createUniqueHandle(db, 'collections', storeId, name);
    ids.push((await db.collection('collections').insertOne({ storeId, name, handle, createdAt: new Date() })).insertedId.toString());
  }
  return [...new Set(ids)];
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const valuesOf = (v: Variant) => (v.values?.length ? v.values : [v.label]);

export interface ImportResult {
  created: boolean;
  product: any;
  warnings: string[];
  /** Stock this changed on variants that already existed. */
  edits: StockEdit[];
}

export async function importProduct(db: Db, storeId: ObjectId, input: unknown): Promise<ImportResult> {
  const item = clean(input);
  const products = db.collection('products');
  const current = item.id ? await products.findOne({ _id: new ObjectId(item.id), storeId }) : null;
  if (item.id && !current) throw new ImportError('No product has this Product ID. Leave it empty to add a new product');
  if (!current && !item.title) throw new ImportError('A new product needs a title');

  const warnings: string[] = [];
  const set: Record<string, unknown> = {};
  for (const key of ['title', 'description', 'category', 'price', 'compareAtPrice', 'sku'] as const) {
    if (item[key] !== undefined && item[key] !== '') set[key] = item[key];
  }

  // Variants first: it can refuse the product, and then nothing was downloaded for it.
  const variants: Variant[] = current?.variants ?? [];
  let options: ProductOption[] = current?.options ?? [];
  const added: Variant[] = [];
  const changes: { index: number; from: ImportVariant }[] = [];
  if (item.variants?.length) {
    const names = item.optionNames ?? [];
    if (!names.length) throw new ImportError('Give each option a name, such as Size');
    if (options.length && (options.length !== names.length || !options.every((o, i) => same(o.name, names[i])))) {
      throw new ImportError(`This product’s options are ${options.map((o) => o.name).join(' and ')}. Use the same ones, in that order`);
    }
    for (const v of item.variants) {
      if (v.values.length !== names.length) throw new ImportError(`Every variant needs a value for ${names.join(' and ')}`);
      const matches = (other: Variant) => valuesOf(other).length === v.values.length && valuesOf(other).every((x, i) => same(x, v.values[i]));
      if (added.some(matches)) throw new ImportError(`${v.values.join(' / ')} is in the sheet twice`);
      const index = variants.findIndex(matches);
      if (index >= 0) changes.push({ index, from: v });
      else added.push({ label: v.values.join(' / '), values: v.values, price: v.price, sku: v.sku ?? '', available: v.available ?? 0, image: null });
    }
    if (variants.length + added.length > MAX_VARIANTS) throw new ImportError(`A product can have up to ${MAX_VARIANTS} variants`);
    if (!options.length || added.length) {
      const all = [...variants.map(valuesOf), ...added.map((v) => v.values)];
      options = names.map((name, i) => {
        const values = [...(options[i]?.values ?? [])];
        for (const row of all) if (row[i] && !values.some((x) => same(x, row[i]))) values.push(row[i]);
        return { name: options[i]?.name ?? name, values };
      });
      set.options = options;
    }
  }

  // Pictures.
  const existing: ProductMedia[] = current?.media ?? [];
  const addresses = [...new Set([...(item.images ?? []), ...(item.variants ?? []).flatMap((v) => (v.image ? [v.image] : []))])].slice(0, MAX_IMAGES);
  const pictures = new Map<string, ProductMedia>();
  const queue = [...addresses];
  const stopAt = Date.now() + DOWNLOAD_MS;
  await Promise.all(
    Array.from({ length: DOWNLOADS_AT_ONCE }, async () => {
      for (let address = queue.shift(); address; address = queue.shift()) {
        try {
          if (Date.now() > stopAt) throw new Error('Out of time');
          pictures.set(address, await getPicture(db, storeId, address, existing));
        } catch {
          warnings.push(`Couldn’t get this picture: ${address}`);
        }
      }
    }),
  );
  if (addresses.length) {
    // The sheet's list replaces the old one, unless something in it is missing or it lists none.
    const listed = addresses.flatMap((a) => pictures.get(a) ?? []);
    const keepOld = !item.images?.length || warnings.length > 0;
    const next = [...(keepOld ? existing : []), ...listed].filter((m, i, all) => all.findIndex((x) => x.url === m.url) === i);
    if (next.length) set.media = next;
  }
  const thumb = (address: string | undefined) => {
    const picture = address ? pictures.get(address) : undefined;
    return picture ? (picture.variants?.thumbnail ?? picture.url) : undefined;
  };

  if (item.collections?.length) set.collections = await collectionIds(db, storeId, item.collections);

  const imageOf = (v: Variant) => thumb(item.variants?.find((x) => x.image && x.values.every((value, i) => same(value, valuesOf(v)[i] ?? '')))?.image);
  for (const v of added) v.image = imageOf(v) ?? null;

  const now = new Date();
  if (!current) {
    const fields = await withSkus(db, storeId, buildProductFields({ ...set, variants: added }));
    const handle = await createUniqueHandle(db, 'products', storeId, fields.title);
    const { insertedId } = await products.insertOne({ storeId, handle, ...fields, createdAt: now, updatedAt: now }, { ignoreUndefined: true });
    return { created: true, product: await products.findOne({ _id: insertedId }), warnings, edits: [] };
  }

  // New variants get SKUs from the product's, which it gets too if it has none.
  if (added.some((v) => !v.sku?.trim())) {
    let base = (set.sku as string | undefined)?.trim() || current.sku?.trim();
    if (!base) base = set.sku = await newProductSku(db, storeId, String(set.title ?? current.title), current._id);
    const taken = new Set<string>([...variants, ...added].flatMap((v) => (v.sku?.trim() ? [v.sku.trim().toLowerCase()] : [])));
    for (const v of added) if (!v.sku?.trim()) v.sku = variantSku(base, v.values, options, taken);
  }

  // One value at a time, so an order taking stock in the same moment isn't undone.
  for (const { index, from } of changes) {
    for (const key of ['price', 'sku', 'available'] as const) {
      if (from[key] !== undefined && from[key] !== '') set[`variants.${index}.${key}`] = from[key];
    }
    const image = thumb(from.image);
    if (image) set[`variants.${index}.image`] = image;
  }
  if (variants.length || !added.length) added.forEach((v, i) => (set[`variants.${variants.length + i}`] = v));
  else set.variants = added;
  const product = await products.findOneAndUpdate({ _id: current._id, storeId }, { $set: { ...set, updatedAt: now } }, { returnDocument: 'after', ignoreUndefined: true });
  if (!product) throw new ImportError('This product was deleted');
  const edits = changes.flatMap(({ index, from }): StockEdit[] => {
    const before = variants[index].available ?? 0;
    if (from.available === undefined || from.available === before) return [];
    const values = valuesOf(variants[index]);
    return [before >= UNCOUNTED_FROM ? { values, to: from.available } : { values, by: from.available - before }];
  });
  return { created: false, product, warnings, edits };
}
