// Shared by the admin product routes (productRoutes.ts, cookie-authed) and
// the external integration routes (integrationRoutes.ts, token-authed) so
// both validate/serialize products identically instead of drifting apart.
import { ObjectId, type Db } from 'mongodb';
import { productSku, variantSku } from '@zetsite/shared/sku';

export interface ProductOption {
  name: string;
  values: string[];
}

export interface Variant {
  label: string;
  values: string[];
  price?: number;
  sku?: string;
  available: number;
  image?: string | null;
}

interface MediaVariants {
  thumbnail?: string;
  medium?: string;
  large?: string;
  original?: string;
  placeholder?: string;
  avif?: {
    thumbnail?: string;
    medium?: string;
    large?: string;
  };
}

interface Media {
  url: string;
  type: string;
  name?: string;
  variants?: MediaVariants;
}

export function serializeProduct(product: any) {
  return {
    id: product._id.toString(),
    title: product.title,
    handle: product.handle ?? '',
    description: product.description ?? '',
    media: product.media ?? [],
    category: product.category ?? '',
    price: product.price,
    compareAtPrice: product.compareAtPrice,
    sku: product.sku ?? '',
    // Stock of a product without options; null when it isn't counted (no limit).
    available: simpleStockOf(product),
    options: product.options ?? [],
    variants: product.variants ?? [],
    collections: product.collections ?? [],
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

/** A product without options counts its stock on itself; null means not counted (no limit). */
export function simpleStockOf(product: any): number | null {
  return (product?.variants ?? []).length === 0 && typeof product?.available === 'number' ? product.available : null;
}

function parseSimpleStock(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  const n = Number(value);
  if (!Number.isFinite(n) || n >= UNCOUNTED_FROM) return null;
  return Math.max(0, Math.floor(n));
}

export function buildProductFields(body: any) {
  const { title, description, media, category, price, compareAtPrice, sku, options, variants, collections, available } = body;

  if (!title || typeof title !== 'string' || !title.trim()) {
    throw new Error('Title is required');
  }

  const numericPrice = Number(price);
  if (price !== undefined && price !== null && price !== '' && Number.isNaN(numericPrice)) {
    throw new Error('Price must be a number');
  }

  const numericCompareAtPrice = Number(compareAtPrice);
  if (compareAtPrice !== undefined && compareAtPrice !== null && compareAtPrice !== '' && Number.isNaN(numericCompareAtPrice)) {
    throw new Error('Compare at price must be a number');
  }

  const cleanMedia: Media[] = Array.isArray(media)
    ? media
        .filter((m) => m && typeof m.url === 'string')
        .map((m) => ({
          url: m.url,
          type: typeof m.type === 'string' ? m.type : 'image',
          name: typeof m.name === 'string' ? m.name : undefined,
          variants:
            m.variants && typeof m.variants === 'object'
              ? {
                  thumbnail: typeof m.variants.thumbnail === 'string' ? m.variants.thumbnail : undefined,
                  medium: typeof m.variants.medium === 'string' ? m.variants.medium : undefined,
                  large: typeof m.variants.large === 'string' ? m.variants.large : undefined,
                  original: typeof m.variants.original === 'string' ? m.variants.original : undefined,
                  placeholder: typeof m.variants.placeholder === 'string' ? m.variants.placeholder : undefined,
                  avif:
                    m.variants.avif && typeof m.variants.avif === 'object'
                      ? {
                          thumbnail:
                            typeof m.variants.avif.thumbnail === 'string'
                              ? m.variants.avif.thumbnail
                              : undefined,
                          medium:
                            typeof m.variants.avif.medium === 'string' ? m.variants.avif.medium : undefined,
                          large:
                            typeof m.variants.avif.large === 'string' ? m.variants.avif.large : undefined,
                        }
                      : undefined,
                }
              : undefined,
        }))
    : [];

  const cleanOptions: ProductOption[] = Array.isArray(options)
    ? options
        .filter(
          (o) =>
            o &&
            typeof o.name === 'string' &&
            o.name.trim() &&
            Array.isArray(o.values) &&
            o.values.some((v: any) => typeof v === 'string' && v.trim()),
        )
        .map((o) => ({
          name: o.name.trim(),
          values: o.values
            .filter((v: any) => typeof v === 'string' && v.trim())
            .map((v: string) => v.trim()),
        }))
    : [];

  const cleanVariants: Variant[] = Array.isArray(variants)
    ? variants
        .filter((v) => v && typeof v.label === 'string' && Array.isArray(v.values))
        .map((v) => ({
          label: v.label,
          values: v.values.filter((x: any) => typeof x === 'string'),
          price: v.price !== undefined && v.price !== '' ? Number(v.price) : undefined,
          sku: typeof v.sku === 'string' ? v.sku : undefined,
          available: v.available !== undefined && v.available !== '' ? Number(v.available) || 0 : 0,
          image: typeof v.image === 'string' ? v.image : null,
        }))
    : [];

  const cleanCollections: string[] = Array.isArray(collections)
    ? Array.from(new Set(collections.filter((c) => typeof c === 'string' && ObjectId.isValid(c))))
    : [];

  return {
    title: title.trim(),
    description: typeof description === 'string' ? description : '',
    media: cleanMedia,
    category: typeof category === 'string' ? category : '',
    price: price !== undefined && price !== null && price !== '' ? numericPrice : undefined,
    compareAtPrice:
      compareAtPrice !== undefined && compareAtPrice !== null && compareAtPrice !== '' ? numericCompareAtPrice : undefined,
    sku: typeof sku === 'string' ? sku : '',
    options: cleanOptions,
    variants: cleanVariants,
    // Only a product without options keeps a count of its own; with options each variant does.
    // Left out when the request doesn't mention it, so a save that doesn't know about it keeps it.
    ...(body && 'available' in body ? { available: cleanVariants.length === 0 ? parseSimpleStock(available) : null } : {}),
    collections: cleanCollections,
  };
}

/** A product SKU no other product in the store has, starting with the store's name. */
export async function newProductSku(db: Db, storeId: ObjectId, title: string, productId?: ObjectId): Promise<string> {
  const store = await db.collection('stores').findOne({ _id: storeId }, { projection: { name: 1 } });
  let sku = productSku(title, store?.name);
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const clash = await db
      .collection('products')
      .findOne({ storeId, sku, ...(productId ? { _id: { $ne: productId } } : {}) }, { projection: { _id: 1 } });
    if (!clash) break;
    sku = productSku(title, store?.name);
  }
  return sku;
}

/**
 * Gives the product and each of its variants a SKU when it has none (see
 * @zetsite/shared/sku), whoever saved it: the admin, a spreadsheet, zetsales.
 * SKUs already set are never changed. Fills `fields` in and returns it.
 */
export async function withSkus<T extends { title?: string; sku?: string; options?: ProductOption[]; variants?: Variant[] }>(
  db: Db,
  storeId: ObjectId,
  fields: T,
  productId?: ObjectId,
): Promise<T> {
  const variants = fields.variants ?? [];
  if (fields.sku?.trim() && variants.every((v) => v.sku?.trim())) return fields;
  if (!fields.sku?.trim()) fields.sku = await newProductSku(db, storeId, fields.title ?? '', productId);
  const taken = new Set(variants.flatMap((v) => (v.sku?.trim() ? [v.sku.trim().toLowerCase()] : [])));
  for (const v of variants) {
    if (!v.sku?.trim()) v.sku = variantSku(fields.sku!, v.values, fields.options ?? [], taken);
  }
  return fields;
}

const variantKey = (values: unknown) => (Array.isArray(values) ? values.join('\u0001') : '');

/**
 * Fills an integration's product edit with what it left out, taken from the
 * product as it is now. zetsales doesn't know about collections, image sizes or
 * live stock, so without this every edit made there would wipe them here.
 */
export function mergeProductUpdate(current: any, body: any) {
  const merged = { ...body };
  for (const field of ['title', 'description', 'media', 'category', 'price', 'compareAtPrice', 'sku', 'options', 'variants', 'collections', 'available']) {
    if (merged[field] === undefined) merged[field] = current[field];
  }
  merged.collections = (merged.collections ?? []).map((id: unknown) => String(id));

  if (Array.isArray(body?.media)) {
    const mediaByUrl = new Map<string, any>((current.media ?? []).map((m: any) => [m.url, m]));
    merged.media = body.media.map((m: any) => mediaByUrl.get(m?.url) ?? m);
  }
  if (Array.isArray(body?.variants)) {
    const variantByKey = new Map<string, any>((current.variants ?? []).map((v: any) => [variantKey(v.values), v]));
    merged.variants = body.variants.map((v: any) =>
      v && v.available === undefined ? { ...v, available: variantByKey.get(variantKey(v.values))?.available } : v,
    );
  }
  return merged;
}

/** From here up a number means "don't count": zetsales sends it for products nobody gave a quantity. */
export const UNCOUNTED_FROM = 900_000;
/** What a product that isn't counted reads as over the zetsales connection. */
export const UNCOUNTED_STOCK = 999_999;

/** How a merchant's edit changed one variant's stock: by some units, or to a number when it wasn't counted before. */
export interface StockEdit {
  values: string[];
  by?: number;
  to?: number;
}

/**
 * A merchant's product edit with its stock worked out against the product as it
 * is now. The form sends the number it was opened with (`availableWas`), so an
 * order placed while it was open isn't undone: only the difference is applied.
 */
export function applyStockEdits(current: any, body: any): { body: any; edits: StockEdit[] } {
  const simpleNow = (current.variants ?? []).length === 0;
  const simpleAfter = !Array.isArray(body?.variants) || body.variants.length === 0;
  if (simpleNow && simpleAfter && body && 'available' in body) return applySimpleStockEdit(current, body);
  if (!Array.isArray(body?.variants)) return { body, edits: [] };
  const variantByKey = new Map<string, any>((current.variants ?? []).map((v: any) => [variantKey(v.values), v]));
  const edits: StockEdit[] = [];
  const variants = body.variants.map((v: any) => {
    const before = variantByKey.get(variantKey(v?.values));
    if (!before) return v;
    const now = Number(before.available) || 0;
    const wanted = v.available === undefined || v.available === '' ? now : Number(v.available) || 0;
    const was = typeof v.availableWas === 'number' ? v.availableWas : now;
    if (wanted === was) return { ...v, available: now };
    if (now >= UNCOUNTED_FROM || wanted >= UNCOUNTED_FROM) {
      if (wanted < UNCOUNTED_FROM) edits.push({ values: v.values, to: wanted });
      return { ...v, available: wanted };
    }
    const available = Math.max(0, now + wanted - was);
    if (available !== now) edits.push({ values: v.values, by: available - now });
    return { ...v, available };
  });
  return { body: { ...body, variants }, edits };
}

/** applyStockEdits for a product without options, whose count sits on the product itself. */
function applySimpleStockEdit(current: any, body: any): { body: any; edits: StockEdit[] } {
  const now = simpleStockOf(current);
  const wanted = parseSimpleStock(body.available);
  const was = body.availableWas === undefined ? now : parseSimpleStock(body.availableWas);
  if (wanted === was) return { body: { ...body, available: now }, edits: [] };
  // Turned off: no longer counted, so there's nothing for zetsales to follow.
  if (wanted === null) return { body: { ...body, available: null }, edits: [] };
  if (now === null || was === null) return { body: { ...body, available: wanted }, edits: [{ values: [], to: wanted }] };
  const available = Math.max(0, now + wanted - was);
  return { body: { ...body, available }, edits: available !== now ? [{ values: [], by: available - now }] : [] };
}
