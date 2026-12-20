// Reads a product from a page on another website: the merchant pastes a link
// and gets the Add product form filled in. Knows Shopify and WooCommerce stores
// (with their variants), and any page that describes its product to search
// engines. Alibaba hides its pages from servers; the browser extension is the
// way in there, unless SCRAPER_API_KEY is set.
import type { Db, ObjectId } from 'mongodb';
import { fetchRemoteFile } from '../utils/fetchRemote.js';
import { getPicture, type ProductMedia } from './productImport.js';

const MAX_IMAGES = 10;
const MAX_VARIANTS = 250;
const DOWNLOADS_AT_ONCE = 4;
/** With the page itself this stays inside the proxy's 60 seconds. */
const DOWNLOAD_MS = 20_000;
/** Every store sells in Taka (see storefrontRoutes.ts). */
const STORE_CURRENCY = 'BDT';

/** Something about the link; the message is for the merchant. */
export class LinkError extends Error {}

export interface ProductDraft {
  title: string;
  description: string;
  images: string[];
  price: number | null;
  compareAtPrice?: number | null;
  rawPriceText: string | null;
  supplierName: string | null;
  sourceUrl: string | null;
  confidence: string;
  warnings: string[];
  options: { name: string; values: string[] }[];
  variants: { optionValues: string[]; image: string | null; price?: number | null; sku?: string }[];
}

// ---------------------------------------------------------------- page reading

const character = (code: number) => (code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '');

function decode(text: string): string {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => character(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => character(Number(n)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

const line = (value: unknown) => decode(String(value ?? '').replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

const KEPT_TAGS = new Set(['p', 'br', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'u', 'h1', 'h2', 'h3', 'h4']);

/** A description with its paragraphs and lists, and nothing else: no scripts, links, styles or attributes. */
export function cleanDescription(value: unknown): string {
  return String(value ?? '')
    .replace(/<(script|style|noscript|iframe|template|svg)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .split(/(<[^>]*>)/)
    .map((part, i) => {
      if (i % 2 === 0) return part.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const tag = part.match(/^<(\/?)([a-z0-9]+)/i);
      return tag && KEPT_TAGS.has(tag[2].toLowerCase()) ? `<${tag[1]}${tag[2].toLowerCase()}>` : ' ';
    })
    .join('')
    .replace(/[ \t]+/g, ' ')
    .replace(/<(p|li|h[1-4]|strong|b|em|i|u)>\s*<\/\1>/g, '')
    .trim()
    .slice(0, 50_000);
}

/** Plain text from a page as paragraphs. */
function paragraphs(text: unknown): string {
  return decode(String(text ?? ''))
    .split(/\r?\n\s*\r?\n/)
    .map((p) => line(p).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'))
    .filter(Boolean)
    .map((p) => `<p>${p}</p>`)
    .join('');
}

function meta(html: string, ...names: string[]): string | null {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  for (const name of names) {
    for (const tag of tags) {
      const attribute = (key: string) => {
        const m = tag.match(new RegExp(`\\b${key}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'));
        return m ? (m[1] ?? m[2]) : null;
      };
      if ((attribute('property') ?? attribute('name') ?? attribute('itemprop'))?.toLowerCase() !== name) continue;
      const content = attribute('content');
      if (content) return decode(content).trim();
    }
  }
  return null;
}

const list = (value: any): any[] => (Array.isArray(value) ? value : value === undefined || value === null ? [] : [value]);
const isType = (entry: any, type: string) => list(entry?.['@type']).some((t) => String(t).toLowerCase() === type);

/** The product a page describes to search engines, if it does. */
function structuredProduct(html: string): any | null {
  const found: any[] = [];
  const walk = (entry: any, depth: number) => {
    if (!entry || typeof entry !== 'object' || depth > 4) return;
    if (Array.isArray(entry)) {
      entry.forEach((e) => walk(e, depth + 1));
      return;
    }
    if (isType(entry, 'product') || isType(entry, 'productgroup')) found.push(entry);
    walk(entry['@graph'], depth + 1);
    walk(entry.mainEntity, depth + 1);
  };
  for (const [, body] of html.matchAll(/<script\b[^>]*type=["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      walk(JSON.parse(body.trim()), 0);
    } catch {
      // Some pages write it wrongly; there may be another one.
    }
  }
  return found[0] ?? null;
}

function amount(value: unknown): number | null {
  if (value === undefined || value === null || value === '') return null;
  let text = String(value).replace(/[^\d.,]/g, '');
  // "1.299,00" and "1,299.00" are the same price.
  if (/,\d{1,2}$/.test(text)) text = text.replace(/\./g, '').replace(',', '.');
  const n = Number(text.replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
}

function absolute(address: unknown, base: string): string | null {
  const value = address && typeof address === 'object' ? ((address as any).url ?? (address as any).contentUrl) : address;
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(decode(value.trim()), base);
    return /^https?:$/.test(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}

const unique = (values: (string | null)[]) => [...new Set(values.filter((v): v is string => !!v))];

interface Found {
  title: string;
  description: string;
  images: string[];
  price: number | null;
  compareAtPrice?: number | null;
  currency: string | null;
  supplierName: string | null;
  options: ProductDraft['options'];
  variants: ProductDraft['variants'];
}

/** Options and variants, if they fit together; a page's odd ones are left out rather than guessed at. */
function choices(names: string[], rows: ProductDraft['variants']): Pick<Found, 'options' | 'variants'> {
  const usable = rows.filter((r) => r.optionValues.length === names.length && r.optionValues.every(Boolean)).slice(0, MAX_VARIANTS);
  if (!names.length || !usable.length) return { options: [], variants: [] };
  return { options: names.map((name, i) => ({ name, values: unique(usable.map((r) => r.optionValues[i])) })), variants: usable };
}

// --------------------------------------------------------------------- shops

/** Every Shopify store answers /products/<handle>.json with the whole product. */
async function fromShopify(url: URL): Promise<Found | null> {
  const handle = url.pathname.match(/\/products\/([^/]+)/)?.[1]?.replace(/\.(json|js)$/, '');
  if (!handle) return null;
  let p: any;
  try {
    const { body } = await fetchRemoteFile(`${url.origin}/products/${handle}.json`, 'application/json');
    p = JSON.parse(body.toString('utf8'))?.product;
  } catch {
    return null;
  }
  if (!p?.title || !Array.isArray(p.variants)) return null;
  const base = url.origin;
  const imageById = new Map<unknown, string | null>(list(p.images).map((i: any) => [i.id, absolute(i.src, base)]));
  const single = p.variants.length === 1 && /^default title$/i.test(p.variants[0].title ?? '');
  const names = single ? [] : list(p.options).map((o: any) => line(o.name));
  return {
    title: line(p.title),
    description: cleanDescription(p.body_html),
    images: unique(list(p.images).map((i: any) => absolute(i.src, base))),
    price: amount(p.variants[0]?.price),
    compareAtPrice: amount(p.variants[0]?.compare_at_price),
    currency: p.variants[0]?.price_currency ?? null,
    supplierName: line(p.vendor) || null,
    ...choices(
      names,
      p.variants.map((v: any) => ({
        optionValues: [v.option1, v.option2, v.option3].slice(0, names.length).map(line),
        price: amount(v.price),
        sku: line(v.sku) || undefined,
        image: imageById.get(v.image_id) ?? null,
      })),
    ),
  };
}

/** WooCommerce writes a product's variations into its add-to-cart form. */
function wooChoices(html: string, base: string): Pick<Found, 'options' | 'variants'> {
  const raw = html.match(/data-product_variations=(?:"([^"]+)"|'([^']+)')/i);
  if (!raw) return { options: [], variants: [] };
  try {
    const rows: any[] = JSON.parse(decode(raw[1] ?? raw[2]));
    if (!Array.isArray(rows) || !rows.length) return { options: [], variants: [] };
    const keys = Object.keys(rows[0].attributes ?? {});
    const readable = (text: string) => line(decodeURIComponent(text).replace(/[-_]+/g, ' ')).replace(/^./, (c) => c.toUpperCase());
    return choices(
      keys.map((k) => readable(k.replace(/^attribute_(pa_)?/, ''))),
      rows.map((r) => ({
        optionValues: keys.map((k) => (r.attributes?.[k] ? readable(String(r.attributes[k])) : '')),
        price: amount(r.display_price),
        sku: line(r.sku) || undefined,
        image: absolute(r.image?.full_src ?? r.image?.url, base),
      })),
    );
  } catch {
    return { options: [], variants: [] };
  }
}

const VARIES = ['size', 'color', 'material', 'pattern'];

export function fromPage(html: string, base: string): Found | null {
  const product = structuredProduct(html);
  const rows = list(product?.hasVariant);
  const offerOf = (p: any) => {
    const offer = list(p?.offers)[0];
    return { offer, price: amount(offer?.price ?? offer?.lowPrice ?? list(offer?.priceSpecification)[0]?.price) };
  };
  const own = offerOf(product);
  const { offer, price } = own.price ? own : offerOf(rows[0]);
  const isProduct = !!product || /^(og:)?product(\.item)?$/i.test(meta(html, 'og:type') ?? '') || !!meta(html, 'product:price:amount', 'og:price:amount');
  if (!isProduct) return null;
  const title = line(product?.name) || line(meta(html, 'og:title')) || line(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
  if (!title) return null;

  const woo = wooChoices(html, base);
  const used = VARIES.filter((k) => rows.length && rows.every((r) => typeof r?.[k] === 'string'));
  const described = choices(
    used.map((k) => k[0].toUpperCase() + k.slice(1)),
    rows.map((r) => ({
      optionValues: used.map((k) => line(r[k])),
      price: offerOf(r).price,
      sku: line(r.sku) || undefined,
      image: absolute(list(r.image)[0], base),
    })),
  );
  const text = product?.description ?? meta(html, 'og:description', 'description');
  return {
    title,
    description: /<(p|ul|ol|br|li)\b/i.test(String(text ?? '')) ? cleanDescription(text) : paragraphs(text),
    images: unique([...list(product?.image).map((i) => absolute(i, base)), absolute(meta(html, 'og:image:secure_url', 'og:image'), base)]),
    price: price ?? amount(meta(html, 'product:price:amount', 'og:price:amount', 'price')),
    currency:
      offer?.priceCurrency ??
      list(offer?.priceSpecification)[0]?.priceCurrency ??
      meta(html, 'product:price:currency', 'og:price:currency', 'pricecurrency'),
    supplierName:
      line(product?.brand?.name ?? (typeof product?.brand === 'string' ? product.brand : '')) || line(meta(html, 'og:site_name')) || null,
    ...(woo.variants.length ? woo : described),
  };
}

const CLOSED_SITES = /(^|\.)(alibaba|1688|aliexpress|taobao|tmall)\.com$/i;

async function readPage(url: URL): Promise<string> {
  const key = process.env.SCRAPER_API_KEY;
  if (key && CLOSED_SITES.test(url.hostname)) {
    const query = new URLSearchParams({ api_key: key, render: 'true', url: url.toString() });
    const response = await fetch(`https://api.scraperapi.com?${query}`, { signal: AbortSignal.timeout(25_000) }).catch(() => null);
    if (response?.ok) return response.text();
  }
  const { body } = await fetchRemoteFile(url.toString(), 'text/html,application/xhtml+xml');
  return body.toString('utf8');
}

// ------------------------------------------------------------------- pictures

/** Keeps a draft's pictures in this store's own library; one that can't be fetched is left out. */
export async function saveDraftPictures<T extends Pick<ProductDraft, 'images' | 'variants' | 'warnings'>>(
  db: Db,
  storeId: ObjectId,
  draft: T,
): Promise<T & { media: ProductMedia[] }> {
  const addresses = unique([...draft.images.slice(0, MAX_IMAGES), ...draft.variants.map((v) => v.image)]).slice(0, MAX_IMAGES * 2);
  const saved = new Map<string, ProductMedia>();
  const queue = [...addresses];
  const stopAt = Date.now() + DOWNLOAD_MS;
  await Promise.all(
    Array.from({ length: DOWNLOADS_AT_ONCE }, async () => {
      for (let address = queue.shift(); address && Date.now() < stopAt; address = queue.shift()) {
        try {
          saved.set(address, await getPicture(db, storeId, address, []));
        } catch {
          // Counted below.
        }
      }
    }),
  );
  const missing = addresses.length - saved.size;
  const media = addresses.flatMap((a) => saved.get(a) ?? []).filter((m, i, all) => all.findIndex((x) => x.url === m.url) === i);
  const note = missing === 1 ? 'One picture couldn’t be copied. Add it yourself.' : `${missing} pictures couldn’t be copied. Add them yourself.`;
  return {
    ...draft,
    media,
    variants: draft.variants.map((v) => {
      const picture = v.image ? saved.get(v.image) : undefined;
      return { ...v, image: picture ? (picture.variants?.thumbnail ?? picture.url) : null };
    }),
    warnings: missing ? [...draft.warnings, note] : draft.warnings,
  };
}

export async function importFromLink(db: Db, storeId: ObjectId, input: unknown) {
  let url: URL;
  try {
    const text = String(input ?? '').trim();
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    throw new LinkError('Paste the full link to a product page');
  }

  let found = await fromShopify(url);
  if (!found?.currency) {
    let html: string | null = null;
    try {
      html = await readPage(url);
    } catch {
      // Reported below, unless the product is already known and only its currency is missing.
    }
    let page = html ? fromPage(html, url.toString()) : null;
    // These sites answer a server with a stand-in page. No pictures means it isn't the real one.
    if (page && !page.images.length && CLOSED_SITES.test(url.hostname)) page = null;
    if (found) found.currency = page?.currency ?? null;
    else if (page) found = page;
    else if (CLOSED_SITES.test(url.hostname)) {
      throw new LinkError('This site shows its pages to people, not to our server. Use the browser extension: it imports the product while you look at it');
    } else if (!html) {
      throw new LinkError('That website didn’t let us open the page. Check the link, or add the product yourself');
    } else {
      throw new LinkError('We couldn’t find a product on that page. Open one product and paste its link');
    }
  }

  const warnings = ['Check the text and pictures. Only use what you have the right to use.'];
  const currency = found.currency?.toUpperCase() ?? null;
  const rawPriceText = found.price ? `${currency ? `${currency} ` : ''}${found.price}` : null;
  const foreign = !!currency && currency !== STORE_CURRENCY;
  if (!found.price) warnings.push('No price was found. Set your own.');
  else if (foreign) warnings.push(`The price there is ${rawPriceText}. Set your own in Taka.`);
  else if (!currency) warnings.push('We couldn’t tell which currency the price is in. Check it.');
  if (!found.images.length) warnings.push('No pictures were found. Add your own.');
  if (found.variants.length) warnings.push('Every variant starts with 0 in stock. Set how many you have.');

  const { currency: _currency, ...rest } = found;
  return saveDraftPictures(db, storeId, {
    ...rest,
    title: found.title.slice(0, 300),
    price: foreign ? null : found.price,
    compareAtPrice: foreign ? null : (found.compareAtPrice ?? null),
    variants: foreign ? found.variants.map((v) => ({ ...v, price: null })) : found.variants,
    rawPriceText,
    sourceUrl: url.toString(),
    confidence: found.price && found.images.length ? 'high' : 'medium',
    warnings,
  });
}
