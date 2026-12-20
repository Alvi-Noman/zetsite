// Products as a spreadsheet: one row per product, or one per variant. Exported
// files import back as they are, and Shopify's product CSV is understood too.
//
// Importing compares each product with the store and sends only what differs.
// Empty cells and missing columns mean "leave it", and nothing is deleted.

import { isUncounted } from '@/lib/stock';

export type Cell = string | number | boolean | Date | null | undefined;

export interface StoreProduct {
  id: string;
  title: string;
  description?: string;
  category?: string;
  price?: number | null;
  compareAtPrice?: number | null;
  sku?: string;
  collections?: string[];
  media?: { url: string }[];
  options?: { name: string; values: string[] }[];
  variants?: { label: string; values?: string[]; price?: number | null; sku?: string; available?: number; image?: string | null }[];
}

export interface StoreCollection {
  id: string;
  name: string;
}

export interface ImportVariant {
  values: string[];
  price?: number;
  sku?: string;
  available?: number;
  image?: string;
}

/** What services/api-service/src/services/productImport.ts accepts. */
export interface ImportProduct {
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

export interface PlannedProduct {
  /** Row numbers as the spreadsheet shows them. */
  rows: number[];
  title: string;
  kind: 'new' | 'update' | 'same' | 'problem';
  problem?: string;
  /** What will change, in words. */
  changes: string[];
  payload: ImportProduct;
  /** Pictures to look up or download. */
  pictures: number;
}

export interface Plan {
  products: PlannedProduct[];
  notes: string[];
}

/** The whole file can't be used. The message is for the merchant. */
export class SheetError extends Error {}

const MAX_ROWS = 20_000;
/** The most text Excel allows in one cell. */
const MAX_CELL = 32_767;

// ---------------------------------------------------------------- Columns

// The first match wins, so our own names come before other platforms'.
const COLUMNS = {
  id: ['productid', 'id'],
  handle: ['handle'],
  title: ['title', 'producttitle', 'productname', 'name'],
  description: ['description', 'bodyhtml', 'body'],
  category: ['category', 'type', 'producttype', 'productcategory'],
  collections: ['collections', 'collection', 'categories'],
  price: ['price', 'regularprice', 'sellingprice'],
  compareAtPrice: ['compareatprice', 'compareprice', 'variantcompareatprice'],
  sku: ['sku'],
  variantPrice: ['variantprice'],
  variantSku: ['variantsku'],
  stock: ['stock', 'quantity', 'qty', 'variantinventoryqty', 'inventory'],
  variantImage: ['variantimage'],
  images: ['images', 'image', 'imagesrc', 'imageurl', 'imagelink', 'photos', 'pictures'],
} as const;
type Key = keyof typeof COLUMNS;

const plainHeader = (cell: Cell) => String(cell ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

interface Columns {
  at: Partial<Record<Key, number>>;
  options: { name?: number; value: number }[];
  ignored: string[];
}

function findColumns(header: Cell[]): Columns {
  const names = header.map(plainHeader);
  const at: Columns['at'] = {};
  for (const key of Object.keys(COLUMNS) as Key[]) {
    for (const alias of COLUMNS[key]) {
      const i = names.indexOf(alias);
      if (i >= 0) {
        at[key] = i;
        break;
      }
    }
  }
  const options: Columns['options'] = [];
  for (let n = 1; n <= 10; n++) {
    const value = names.indexOf(`option${n}value`);
    if (value < 0) break;
    const name = names.indexOf(`option${n}name`);
    options.push({ value, name: name < 0 ? undefined : name });
  }
  if (at.title === undefined && at.id === undefined) {
    throw new SheetError('The first row needs column names, with at least “Title”. Download the example to see how it looks.');
  }
  const used = new Set<number | undefined>([...Object.values(at), ...options.flatMap((o) => [o.name, o.value])]);
  return { at, options, ignored: header.flatMap((h, i) => (text(h) && !used.has(i) ? [text(h)] : [])) };
}

// ------------------------------------------------------------------ Cells

function text(cell: Cell): string {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date) return cell.toISOString().slice(0, 10);
  return String(cell).replace(/\r\n?/g, '\n').trim();
}

/** Reads "1,250", "৳ 1250" and "১২৫০" as numbers. Undefined for an empty cell, null when it isn't a number. */
export function toNumber(cell: Cell): number | undefined | null {
  if (typeof cell === 'number') return cell;
  const raw = text(cell);
  if (!raw) return undefined;
  const s = raw.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6)).replace(/৳|\$|bdt|taka|tk\.?|[,\s]|\/-$/gi, '');
  return /^-?(\d+\.?\d*|\.\d+)$/.test(s) ? Number(s) : null;
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The file may come from someone else, and descriptions are shown as HTML in the admin, so code in them is dropped. */
function withoutCode(html: string): string {
  const { body } = new DOMParser().parseFromString(html, 'text/html');
  body.querySelectorAll('script, object, embed, base, meta, link, form').forEach((el) => el.remove());
  for (const el of body.querySelectorAll('*')) {
    for (const { name, value } of [...el.attributes]) {
      // eslint-disable-next-line no-control-regex
      if (/^on|^srcdoc$/i.test(name) || /^(javascript|data:text|vbscript)/i.test(value.replace(/[\u0000-\u0020]/g, ''))) el.removeAttribute(name);
    }
  }
  return body.innerHTML.trim();
}

/** Descriptions are HTML; plain typing becomes paragraphs. */
function toHtml(s: string): string {
  if (/<\/?[a-z][^>]*>/i.test(s)) return withoutCode(s);
  return s
    .split(/\n{2,}/)
    .map((p) => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

/** A Google Drive share link opens a page; this is the same file's own address. */
function directLink(url: string): string {
  const drive = url.match(/^https:\/\/drive\.google\.com\/(?:file\/d\/([\w-]+)|(?:open|uc)\?(?:.*&)?id=([\w-]+))/);
  if (drive) return `https://drive.google.com/uc?export=download&id=${drive[1] ?? drive[2]}`;
  return url.replace(/^(https:\/\/www\.dropbox\.com\/.*[?&])dl=0/, '$1raw=1');
}

const splitLinks = (s: string) =>
  s
    .split(/\n|[,;]\s*(?=https?:|\/)/)
    .map((l) => l.trim())
    .filter(Boolean);
const isLink = (s: string) => /^https?:\/\/\S+$/i.test(s) || /^\/api\/uploads\/\S+$/.test(s);

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
type StoreVariant = NonNullable<StoreProduct['variants']>[number];
const valuesOf = (v: StoreVariant) => (v.values?.length ? v.values : [v.label]);
const optionNamesOf = (p: StoreProduct) =>
  p.options?.length ? p.options.map((o) => o.name) : p.variants?.length ? valuesOf(p.variants[0]).map((_, i) => `Option ${i + 1}`) : [];

// ----------------------------------------------------------------- Export

const FIRST = ['Product ID', 'Title', 'Description', 'Category', 'Collections', 'Price', 'Compare at price', 'SKU'];
const LAST = ['Variant price', 'Variant SKU', 'Stock', 'Variant image', 'Images'];

const absolute = (url: string, origin: string) => (url.startsWith('/') ? origin + url : url);

/** The store's products as rows, with column names first. */
export function toRows(products: StoreProduct[], collections: StoreCollection[], origin: string): { rows: Cell[][]; tooLong: number } {
  const names = new Map(collections.map((c) => [c.id, c.name]));
  const optionCount = products.reduce((most, p) => Math.max(most, optionNamesOf(p).length), 2);
  const optionHeaders = Array.from({ length: optionCount }, (_, i) => [`Option ${i + 1} name`, `Option ${i + 1} value`]).flat();
  let tooLong = 0;
  // Left empty rather than cut short: importing an empty cell changes nothing.
  const fit = (s: string) => {
    if (s.length <= MAX_CELL) return s;
    tooLong += 1;
    return '';
  };

  const rows: Cell[][] = [[...FIRST, ...optionHeaders, ...LAST]];
  for (const p of products) {
    const optionNames = optionNamesOf(p);
    const variants = p.variants?.length ? p.variants : [null];
    variants.forEach((v, i) => {
      const values = v ? valuesOf(v) : [];
      const first = i === 0;
      rows.push([
        p.id,
        p.title,
        first ? fit(p.description ?? '') : '',
        first ? p.category : '',
        first ? fit((p.collections ?? []).flatMap((id) => names.get(id) ?? []).join(', ')) : '',
        first ? p.price : null,
        first ? p.compareAtPrice : null,
        first ? p.sku : '',
        ...Array.from({ length: optionCount }, (_, n) => (values[n] ? [optionNames[n] ?? '', values[n]] : ['', ''])).flat(),
        v?.price ?? null,
        v?.sku ?? '',
        v && !isUncounted(v.available) ? (v.available ?? 0) : null,
        v?.image ? absolute(v.image, origin) : '',
        first ? fit((p.media ?? []).map((m) => absolute(m.url, origin)).join('\n')) : '',
      ]);
    });
  }
  return { rows, tooLong };
}

// ----------------------------------------------------------------- Import

interface Row {
  n: number;
  cells: Cell[];
}

export function planImport(data: Cell[][], products: StoreProduct[], collections: StoreCollection[], origin: string): Plan {
  const start = data.findIndex((r) => r.some((c) => text(c)));
  if (start < 0) throw new SheetError('This file is empty.');
  const columns = findColumns(data[start]);
  const cell = (row: Row, key: Key): Cell => (columns.at[key] === undefined ? undefined : row.cells[columns.at[key]!]);
  const rows = data
    .map((cells, i) => ({ n: i + 1, cells }))
    .slice(start + 1)
    .filter((r) => r.cells.some((c) => text(c)));
  if (!rows.length) throw new SheetError('This file has column names but no products under them.');
  if (rows.length > MAX_ROWS) throw new SheetError(`This file has ${rows.length.toLocaleString()} rows. Split it into files of up to ${MAX_ROWS.toLocaleString()}.`);

  const byId = new Map(products.map((p) => [p.id, p]));
  const byTitle = new Map<string, StoreProduct[]>();
  for (const p of products) {
    const title = p.title.trim().toLowerCase();
    byTitle.set(title, [...(byTitle.get(title) ?? []), p]);
  }

  // Which rows belong together: by Product ID, else Shopify's handle, else the
  // title. A row with none of them continues the one above.
  const idOfTitle = new Map<string, string>();
  for (const row of rows) {
    const id = text(cell(row, 'id'));
    const title = text(cell(row, 'title')).toLowerCase();
    if (id && title && !idOfTitle.has(title)) idOfTitle.set(title, id);
  }
  const groups = new Map<string, Row[]>();
  let last: string | null = null;
  for (const row of rows) {
    const id = text(cell(row, 'id'));
    const handle = text(cell(row, 'handle'));
    const title = text(cell(row, 'title')).toLowerCase();
    let key: string;
    if (id) key = `id:${id}`;
    else if (handle) key = `handle:${handle.toLowerCase()}`;
    else if (title && idOfTitle.has(title)) key = `id:${idOfTitle.get(title)}`;
    else if (title) key = `title:${title}`;
    else key = last ?? `row:${row.n}`;
    last = key;
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }

  const notes: string[] = [];
  let untracked = 0;

  const planned = [...groups].map(([key, group]): PlannedProduct => {
    const firstText = (k: Key) => group.map((r) => text(cell(r, k))).find(Boolean) ?? '';
    const sheetTitle = firstText('title');
    const plan: PlannedProduct = { rows: group.map((r) => r.n), title: sheetTitle, kind: 'problem', changes: [], payload: {}, pictures: 0 };
    const problem = (message: string): PlannedProduct => ({ ...plan, kind: 'problem', problem: message });

    let current: StoreProduct | undefined;
    if (key.startsWith('id:')) {
      current = byId.get(key.slice(3));
      if (!current) return problem('No product in your store has this Product ID. To add it as a new product, empty that cell.');
    } else if (sheetTitle) {
      const matches = byTitle.get(sheetTitle.toLowerCase()) ?? [];
      if (matches.length > 1) return problem(`${matches.length} of your products have this title. Fill in Product ID to say which one.`);
      current = matches[0];
    }
    if (!current && !sheetTitle) return problem('A new product needs a title.');
    plan.title = current?.title ?? sheetTitle;
    const payload: ImportProduct = current ? { id: current.id } : {};

    // Rows of one product may repeat its details; an edited one wins.
    const changedText = (k: Key, now: string | undefined) => {
      const was = text(now);
      return group.map((r) => text(cell(r, k))).find((s) => s && s !== was);
    };
    const set = <K extends keyof ImportProduct>(k: K, value: ImportProduct[K] | undefined, label: string) => {
      if (value === undefined) return;
      payload[k] = value;
      plan.changes.push(label);
    };

    if (!current) payload.title = sheetTitle;
    // Without an ID the title only finds the product, in any capitals.
    else if (key.startsWith('id:')) set('title', changedText('title', current.title), 'Title');
    const description = changedText('description', current?.description);
    if (description && toHtml(description) !== text(current?.description)) set('description', toHtml(description), 'Description');
    set('category', changedText('category', current?.category), 'Category');

    const currentCollections = (current?.collections ?? []).flatMap((id) => collections.find((c) => c.id === id)?.name ?? []);
    const collectionCell = changedText('collections', currentCollections.join(', '));
    if (collectionCell) {
      const wanted = [...new Set(collectionCell.split(/[,\n]/).map((s) => s.trim()).filter(Boolean))];
      const differs = wanted.length !== currentCollections.length || wanted.some((w) => !currentCollections.some((c) => same(c, w)));
      if (differs) set('collections', wanted, 'Collections');
    }

    // Shopify gives single products one option called "Title / Default Title".
    const valuesIn = (r: Row) => {
      const values = columns.options.map((o) => text(r.cells[o.value]));
      return values[0] === 'Default Title' ? [] : values;
    };
    const withOptions = group.filter((r) => valuesIn(r).some(Boolean));
    const without = group.filter((r) => !valuesIn(r).some(Boolean));
    const names = current ? optionNamesOf(current) : [];

    const numberIn = (r: Row, k: Key, label: string): number | undefined => {
      const value = toNumber(cell(r, k));
      if (value === null) throw new SheetError(`${label} in row ${r.n} isn’t a number: “${text(cell(r, k))}”.`);
      if (value !== undefined && value < 0) {
        // Shopify counts oversold stock below zero.
        if (k === 'stock') return 0;
        throw new SheetError(`${label} in row ${r.n} is below 0.`);
      }
      return k === 'stock' && value !== undefined ? Math.floor(value) : value;
    };

    try {
      const changedNumber = (k: Key, label: string, now: number | null | undefined) =>
        group.map((r) => numberIn(r, k, label)).find((v) => v !== undefined && v !== now);
      const single = !withOptions.length && !current?.variants?.length;
      let price = changedNumber('price', 'Price', current?.price);
      // Shopify has prices on variants only. The product's own is what cards show.
      if (price === undefined && (single || !current) && group.every((r) => numberIn(r, 'price', 'Price') === undefined)) {
        price = changedNumber('variantPrice', 'Variant price', current?.price);
      }
      set('price', price, 'Price');
      set('compareAtPrice', changedNumber('compareAtPrice', 'Compare at price', current?.compareAtPrice), 'Compare at price');
      set('sku', changedText('sku', current?.sku) ?? (single && !firstText('sku') ? changedText('variantSku', current?.sku) : undefined), 'SKU');

      const details: Key[] = ['price', 'compareAtPrice', 'sku', 'variantPrice', 'variantSku', 'stock'];
      const hasDetails = without.filter((r) => details.some((k) => text(cell(r, k))));
      if (!withOptions.length && hasDetails.length > 1) {
        return problem(`Rows ${hasDetails.map((r) => r.n).join(' and ')} are the same product. Keep one, or fill in the option columns if they are variants.`);
      }

      if (withOptions.length) {
        const optionCount = Math.max(...withOptions.map((r) => valuesIn(r).reduce((most, v, i) => (v ? i + 1 : most), 0)));
        const optionNames = Array.from({ length: optionCount }, (_, i) => {
          const column = columns.options[i].name;
          const typed = column === undefined ? '' : (group.map((r) => text(r.cells[column])).find(Boolean) ?? '');
          return typed || names[i] || '';
        });
        const unnamed = optionNames.findIndex((n) => !n);
        if (unnamed >= 0) return problem(`Fill in “Option ${unnamed + 1} name”, such as Size.`);
        if (names.length && (names.length !== optionCount || !names.every((n, i) => same(n, optionNames[i])))) {
          return problem(`This product’s options are ${names.join(' and ')}. Use the same ones, in that order.`);
        }

        const variants: ImportVariant[] = [];
        const seen = new Set<string>();
        let added = 0;
        const what = new Set<string>();
        for (const r of withOptions) {
          const values = valuesIn(r).slice(0, optionCount);
          if (values.some((v) => !v)) return problem(`Row ${r.n} needs a value for ${optionNames.join(' and ')}.`);
          const id = JSON.stringify(values).toLowerCase();
          if (seen.has(id)) return problem(`${values.join(' / ')} is in the sheet twice.`);
          seen.add(id);
          const now = current?.variants?.find((v) => valuesOf(v).length === optionCount && valuesOf(v).every((x, i) => same(x, values[i])));
          const variant: ImportVariant = { values };
          const variantPrice = numberIn(r, 'variantPrice', 'Variant price');
          if (variantPrice !== undefined && variantPrice !== now?.price) variant.price = variantPrice;
          const sku = text(cell(r, 'variantSku'));
          if (sku && sku !== text(now?.sku)) variant.sku = sku;
          const stock = numberIn(r, 'stock', 'Stock');
          if (stock !== undefined && stock !== now?.available) variant.available = stock;
          const image = text(cell(r, 'variantImage'));
          if (image && absolute(image, origin) !== absolute(now?.image ?? '', origin)) {
            if (!isLink(image)) return problem(`Variant image in row ${r.n} must be a link that starts with https://.`);
            variant.image = directLink(absolute(image, origin));
          }
          if (now && Object.keys(variant).length === 1) continue;
          if (!now) added += 1;
          else {
            if (variant.price !== undefined) what.add('Variant price');
            if (variant.sku !== undefined) what.add('Variant SKU');
            if (variant.available !== undefined) what.add('Stock');
            if (variant.image) what.add('Variant image');
          }
          variants.push(variant);
        }
        if (variants.length) {
          payload.optionNames = optionNames;
          payload.variants = variants;
          plan.changes.push(...what);
          if (added) plan.changes.push(`${added} ${current ? 'new ' : ''}${added === 1 ? 'variant' : 'variants'}`);
        }
      } else if (without.some((r) => numberIn(r, 'stock', 'Stock') !== undefined)) {
        if (current?.variants?.length) return problem(`Fill in ${names.join(' and ')} to say which variant the stock is for.`);
        untracked += 1;
      }
    } catch (error) {
      if (error instanceof SheetError) return problem(error.message);
      throw error;
    }

    const links = [...new Set(group.flatMap((r) => splitLinks(text(cell(r, 'images')))))];
    const bad = links.find((l) => !isLink(l));
    if (bad) return problem(`Pictures must be links that start with https://. This one isn’t: “${bad.slice(0, 80)}”.`);
    const currentLinks = (current?.media ?? []).map((m) => absolute(m.url, origin));
    const wanted = links.map((l) => absolute(l, origin));
    if (wanted.length && wanted.join('\n') !== currentLinks.join('\n')) {
      set('images', wanted.map(directLink), wanted.length === 1 ? '1 picture' : `${wanted.length} pictures`);
    }
    plan.pictures =
      (payload.images ?? []).filter((l) => !currentLinks.includes(l)).length + new Set((payload.variants ?? []).flatMap((v) => v.image ?? [])).size;

    plan.payload = payload;
    plan.kind = !current ? 'new' : plan.changes.length ? 'update' : 'same';
    return plan;
  });

  if (columns.ignored.length) notes.push(`These columns aren’t used: ${columns.ignored.slice(0, 12).join(', ')}${columns.ignored.length > 12 ? ' and more' : ''}.`);
  if (untracked) {
    notes.push(`Stock is kept per variant, so it’s skipped for ${untracked === 1 ? '1 product' : `${untracked.toLocaleString()} products`} without options.`);
  }
  return { products: planned, notes };
}

// ------------------------------------------------------------------ Files

export function parseCsv(input: string): string[][] {
  const firstLine = input.slice(0, input.search(/\r|\n|$/));
  const separator = [',', ';', '\t'].map((s) => ({ s, n: firstLine.split(s).length })).sort((a, b) => b.n - a.n)[0].s;
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let quoted = false;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c !== '"') value += c;
      else if (input[i + 1] === '"') {
        value += '"';
        i += 1;
      } else quoted = false;
    } else if (c === '"' && value === '') quoted = true;
    else if (c === separator) {
      row.push(value);
      value = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && input[i + 1] === '\n') i += 1;
      rows.push([...row, value]);
      row = [];
      value = '';
    } else value += c;
  }
  if (value || row.length) rows.push([...row, value]);
  return rows;
}

function decode(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder('windows-1252').decode(bytes);
  }
}

export async function readFile(file: File): Promise<Cell[][]> {
  if (file.size > 30 * 1024 * 1024) throw new SheetError('This file is over 30 MB. Split it into smaller files.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  // .xlsx files are zip files, whatever they are called.
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) {
    const { readSheet } = await import('read-excel-file/browser');
    try {
      return (await readSheet(file)) as Cell[][];
    } catch {
      throw new SheetError('We couldn’t read this file. Open it in Excel or Google Sheets and save it again as .xlsx.');
    }
  }
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new SheetError('This is an old .xls file. Open it in Excel and save it as .xlsx.');
  if (!/\.(csv|tsv|txt)$/i.test(file.name)) throw new SheetError('Choose an Excel (.xlsx) or CSV file.');
  return parseCsv(decode(bytes));
}

const WIDTHS: Record<string, number> = { 'Product ID': 27, Title: 36, Description: 40, Collections: 24, Images: 60, 'Variant image': 30 };

const HELP = [
  'One row is one product. A product with sizes or colours has one row for each variant, with the same Product ID or title.',
  'Product ID says which product to change. Leave it empty for a new product.',
  'Empty cells are left as they are in your store. You can also delete columns that you don’t want to change, such as Stock.',
  'Importing never deletes products or variants.',
  'Images are links that start with https://, one per line in the cell. The first one is the main picture.',
  'Collections are separated by commas. New ones are created for you.',
  'Stock is kept for each variant, so it needs the option columns.',
];

async function download(rows: Cell[][], fileName: string) {
  const { default: writeExcelFile } = await import('write-excel-file/browser');
  const header = rows[0].map(String);
  const data = [
    header.map((value) => ({ value, type: String, fontWeight: 'bold' as const })),
    // Text is always written as text, so Excel keeps SKUs like 00123 and never runs a formula.
    ...rows.slice(1).map((r) =>
      r.map((c) => (typeof c === 'number' ? { value: c, type: Number, alignVertical: 'top' as const } : c ? { value: String(c), type: String, alignVertical: 'top' as const } : null)),
    ),
  ];
  await writeExcelFile([
    { data, sheet: 'Products', columns: header.map((h) => ({ width: WIDTHS[h] ?? 16 })), stickyRowsCount: 1 },
    { data: HELP.map((value) => [{ value, type: String, wrap: true }]), sheet: 'How it works', columns: [{ width: 100 }] },
  ]).toFile(fileName);
}

export async function exportProducts(products: StoreProduct[], collections: StoreCollection[], storeName: string): Promise<{ tooLong: number }> {
  const { rows, tooLong } = toRows(products, collections, window.location.origin);
  const name = storeName.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'store';
  await download(rows, `${name} products ${new Date().toISOString().slice(0, 10)}.xlsx`);
  return { tooLong };
}

export function downloadExample() {
  return download(
    [
      [...FIRST, 'Option 1 name', 'Option 1 value', 'Option 2 name', 'Option 2 value', ...LAST],
      ['', 'Canvas tote', 'Holds a laptop and lunch.', 'Bags', 'New arrivals', 650, null, 'TOTE-01', '', '', '', '', null, '', null, '', ''],
      ['', 'Cotton panjabi', 'Soft cotton for Eid.', 'Menswear', 'Eid, New arrivals', 1850, 2200, '', 'Size', 'M', '', '', null, 'PNJ-M', 20, '', ''],
      ['', 'Cotton panjabi', '', '', '', null, null, '', 'Size', 'L', '', '', null, 'PNJ-L', 15, '', ''],
    ],
    'zetsite product example.xlsx',
  );
}
