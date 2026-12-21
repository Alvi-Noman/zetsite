// Fills a coded theme's HTML with the store's real data.
//
// A coded theme is HTML written by an AI or a developer (see CodedTheme in
// @zetsite/shared). Where it shows store data it says so with attributes:
//
//   data-zs-products="newest | sale | collection:HANDLE | related | this-collection"
//       A product list. Its first element is the card, repeated per product.
//       data-zs-limit="8" sets how many.
//   data-zs-collections   A list of collections, same idea. data-zs-limit too.
//   data-zs-images        On a product page: the first element is repeated per picture.
//   data-zs="..."         A field: title, price, compare-price, discount, image,
//                         image-2, link, description, add-to-cart, sold-out, count,
//                         store-name, cart-count, year.
//   data-zs-hide-empty    Removed when the lists inside it have nothing to show.
//   data-zs-buy           On a product page: where the store puts its buy box.
//
// The same code runs in the store (also on the server) and in the admin's
// preview, on any DOM: the browser's, or one the server parses.

import { formatMoney } from './cart.js';
import type { StorefrontCollection, StorefrontProduct } from './api.js';

export type CodedListKey = string;

export interface CodedData {
  storeName: string;
  currency?: string;
  /** Product lists by key: "newest", "sale", "collection:HANDLE", "related", "this-collection". */
  lists: Record<CodedListKey, StorefrontProduct[] | undefined>;
  collections?: StorefrontCollection[];
  /** The product a product page is about. */
  product?: StorefrontProduct | null;
  /** The collection a collection page is about. */
  collection?: StorefrontCollection | null;
  /** Where links go; the store passes its own (custom domain or ?store=). */
  href?: (path: string) => string;
}

export interface CodedNeeds {
  /** Each list once, with the most products any use of it asks for. */
  lists: { key: CodedListKey; limit: number }[];
  collections: boolean;
}

const DEFAULT_LIMIT = 8;
const MAX_LIMIT = 48;
const LIST = '[data-zs-products], [data-zs-collections], [data-zs-images]';
const ATTR_RE = /data-zs-(products|collections|limit)\s*=\s*("([^"]*)"|'([^']*)')|data-zs-collections(?=[\s>/])/g;

const limitOf = (value: string | null | undefined) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.min(MAX_LIMIT, Math.round(n)) : DEFAULT_LIMIT;
};

/** What a template asks for, read from the HTML text so the data can load before anything is parsed. */
export function codedNeeds(...htmls: string[]): CodedNeeds {
  const lists = new Map<string, number>();
  let collections = false;
  for (const html of htmls) {
    // One tag at a time, so a list's limit stays with it.
    for (const tag of html.match(/<[a-z][^>]*data-zs-(?:products|collections)[^>]*>/gi) ?? []) {
      let key = '';
      let limit = DEFAULT_LIMIT;
      for (const m of tag.matchAll(ATTR_RE)) {
        const value = (m[3] ?? m[4] ?? '').trim();
        if (m[1] === 'products') key = value || 'newest';
        else if (m[1] === 'limit') limit = limitOf(value);
        else collections = true;
      }
      if (key) lists.set(key, Math.max(lists.get(key) ?? 0, limit));
    }
  }
  return { lists: [...lists].map(([key, limit]) => ({ key, limit })), collections };
}

// --------------------------------------------------------------- Values

export const productPrice = (p: StorefrontProduct) => p.variants?.[0]?.price ?? p.price ?? 0;

const compareAtOf = (p: StorefrontProduct) => {
  const price = productPrice(p);
  return p.compareAtPrice != null && p.compareAtPrice > price ? p.compareAtPrice : null;
};

export const isSoldOut = (p: StorefrontProduct) => p.variants.length > 0 && !p.variants.some((v) => v.available > 0);

const pictures = (p: StorefrontProduct) => (p.media ?? []).filter((m) => !/video|3d/.test(m.type ?? ''));

/** Products on sale, from a longer list. */
export const onSale = (products: StorefrontProduct[]) => products.filter((p) => compareAtOf(p) != null);

const OWN_PICTURE = /^(?:https?:\/\/[^/]+)?(\/api\/uploads\/[^\s"')?#]+)/;

/** Points a picture at `url`; the store's own pictures get a small copy for phones and a large one for big screens. */
export function setCodedPicture(img: Element, url: string, alt?: string) {
  const own = url.match(OWN_PICTURE)?.[1];
  const base = own?.match(/^(.*)-(?:md|lg|thumb)\.webp$/)?.[1];
  img.setAttribute('src', base ? `${base}-md.webp` : (own ?? url));
  if (base) {
    img.setAttribute('srcset', `${base}-md.webp 800w, ${base}-lg.webp 1600w`);
    if (!img.hasAttribute('sizes')) img.setAttribute('sizes', '(max-width: 800px) 100vw, 800px');
  } else img.removeAttribute('srcset');
  if (alt !== undefined && !img.getAttribute('alt')) img.setAttribute('alt', alt);
  if (img.parentElement?.tagName === 'PICTURE') img.parentElement.querySelectorAll('source').forEach((s) => s.remove());
}

// --------------------------------------------------------------- Filling

type Item = { kind: 'product'; product: StorefrontProduct } | { kind: 'collection'; collection: StorefrontCollection } | { kind: 'picture'; url: string; alt: string };

/** Fields of `root` that belong to it, not to a list inside it. */
function ownFields(root: Element): Element[] {
  const all = [...root.querySelectorAll('[data-zs]')];
  if (root.hasAttribute('data-zs')) all.unshift(root);
  return all.filter((el) => {
    const list = el.parentElement?.closest(LIST);
    return !list || !root.contains(list) || list === root;
  });
}

function setText(el: Element, text: string) {
  el.textContent = text;
}

function fillProduct(el: Element, field: string, p: StorefrontProduct, data: CodedData) {
  const href = data.href ?? ((path: string) => path);
  const money = (n: number) => formatMoney(n, data.currency ?? '৳');
  const compareAt = compareAtOf(p);
  const images = pictures(p);
  switch (field) {
    case 'title':
      return setText(el, p.title);
    case 'price':
      return setText(el, money(productPrice(p)));
    case 'compare-price':
      return compareAt == null ? el.remove() : setText(el, money(compareAt));
    case 'discount': {
      if (compareAt == null) return el.remove();
      const percent = String(Math.round(((compareAt - productPrice(p)) / compareAt) * 100));
      const text = el.textContent ?? '';
      return setText(el, text.includes('{n}') ? text.split('{n}').join(percent) : `-${percent}%`);
    }
    case 'image':
    case 'image-2': {
      const picture = images[field === 'image' ? 0 : 1] ?? (field === 'image-2' ? null : undefined);
      if (field === 'image-2' && !picture) return el.remove();
      if (picture && el.tagName === 'IMG') setCodedPicture(el, picture.url, p.title);
      else if (picture) el.setAttribute('style', `${el.getAttribute('style') ?? ''};background-image:url("${picture.url.replace(/["\\]/g, '')}")`);
      return;
    }
    case 'link':
      return el.setAttribute('href', href(`/products/${p.handle}`));
    case 'description':
      el.innerHTML = p.description ?? '';
      return;
    case 'add-to-cart':
      el.setAttribute('data-zs-add', p.handle);
      if (isSoldOut(p)) el.setAttribute('disabled', '');
      return;
    case 'sold-out':
      return isSoldOut(p) ? undefined : el.remove();
    case 'in-stock':
      return isSoldOut(p) ? el.remove() : undefined;
  }
}

function fillCollection(el: Element, field: string, c: StorefrontCollection, data: CodedData) {
  const href = data.href ?? ((path: string) => path);
  switch (field) {
    case 'title':
      return setText(el, c.name);
    case 'image':
      if (!c.image) return el.tagName === 'IMG' ? el.remove() : undefined;
      if (el.tagName === 'IMG') setCodedPicture(el, c.image, c.name);
      else el.setAttribute('style', `${el.getAttribute('style') ?? ''};background-image:url("${c.image.replace(/["\\]/g, '')}")`);
      return;
    case 'link':
      return el.setAttribute('href', href(`/collections/${c.handle}`));
    case 'count':
      return c.productCount == null ? undefined : setText(el, String(c.productCount));
  }
}

function fillStore(el: Element, field: string, data: CodedData) {
  if (field === 'store-name') setText(el, data.storeName);
  else if (field === 'year') setText(el, String(new Date().getFullYear()));
  else if (field === 'cart-count') setText(el, '0');
}

function fillFields(root: Element, item: Item | null, data: CodedData) {
  if (item?.kind === 'picture') {
    // A picture strip's item is often just <img>, or holds one with no data-zs.
    const img = root.tagName === 'IMG' ? root : (root.querySelector('img[data-zs="image"]') ?? root.querySelector('img'));
    if (img) setCodedPicture(img, item.url, item.alt);
    return;
  }
  for (const el of ownFields(root)) {
    const field = (el.getAttribute('data-zs') ?? '').trim();
    if (field === 'store-name' || field === 'year' || field === 'cart-count') fillStore(el, field, data);
    else if (item?.kind === 'product') fillProduct(el, field, item.product, data);
    else if (item?.kind === 'collection') fillCollection(el, field, item.collection, data);
  }
}

function itemsFor(list: Element, data: CodedData, page: Item | null): Item[] {
  const limit = limitOf(list.getAttribute('data-zs-limit'));
  if (list.hasAttribute('data-zs-images')) {
    if (page?.kind !== 'product') return [];
    return pictures(page.product).map((m) => ({ kind: 'picture', url: m.url, alt: page.product.title }));
  }
  if (list.hasAttribute('data-zs-collections')) {
    return (data.collections ?? []).filter((c) => c.productCount !== 0).slice(0, limit).map((collection) => ({ kind: 'collection', collection }));
  }
  const key = (list.getAttribute('data-zs-products') ?? '').trim() || 'newest';
  let products = data.lists[key] ?? [];
  if (key === 'related' && page?.kind === 'product') products = products.filter((p) => p.handle !== page.product.handle);
  return products.slice(0, limit).map((product) => ({ kind: 'product', product }));
}

/**
 * Fills `root` (a page's HTML, parsed) with `data`. `page` is what the page is
 * about: a product page's product or a collection page's collection.
 */
export function fillCoded(root: Element, data: CodedData) {
  if (data.href) {
    for (const a of [...root.querySelectorAll('a[href^="/"]')]) {
      const href = a.getAttribute('href')!;
      if (!href.startsWith('//')) a.setAttribute('href', data.href(href));
    }
  }
  const page: Item | null = data.product ? { kind: 'product', product: data.product } : data.collection ? { kind: 'collection', collection: data.collection } : null;
  fillFields(root, page, data);
  // Outer lists first; a card's own lists are filled with it.
  const lists = [...root.querySelectorAll(LIST)].filter((l) => !l.parentElement?.closest(LIST) || !root.contains(l.parentElement.closest(LIST)));
  for (const list of lists) fillList(list, data, page);
  for (const part of [...root.querySelectorAll('[data-zs-hide-empty]')]) {
    const inside = [...part.querySelectorAll(LIST)];
    if (inside.length && inside.every((l) => !l.firstElementChild)) part.remove();
  }
}

function fillList(list: Element, data: CodedData, page: Item | null) {
  const card = list.firstElementChild;
  const items = itemsFor(list, data, page);
  [...list.childNodes].forEach((n) => n.remove());
  if (!card) return;
  items.forEach((item, i) => {
    const copy = card.cloneNode(true) as Element;
    fillFields(copy, item, data);
    for (const inner of [...copy.querySelectorAll(LIST)]) fillList(inner, data, item);
    if (i > 3) copy.querySelectorAll('img').forEach((img) => img.setAttribute('loading', 'lazy'));
    list.append(copy);
  });
}
