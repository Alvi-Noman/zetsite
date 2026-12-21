// A whole store theme made as code (CodedTheme in @zetsite/shared): one HTML
// file from the AI, split into the parts the store puts together per page.
// The store fills the data-zs tags with real products (theme-kit's coded.ts)
// and adds its own buy box, cart and checkout.
import type { CodedPartName, CodedTheme } from '@zetsite/shared';
import { CodeError, isMissingPicture, movePhotos, ONE_FILE, photosMoved, readCode, setPicture, takesOrders, type Check } from './parse';

export const PART = 'data-zs-part';
/** In the order they are kept and copied back out. */
export const PART_ORDER: CodedPartName[] = ['header', 'home', 'product', 'collection', 'footer'];
const MAX_BYTES = 600_000;
const HEX = /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i;

/** Filled in by the store: a field, or a picture in a product's picture strip. */
export const isBoundPicture = (img: Element) => img.hasAttribute('data-zs') || !!img.closest('[data-zs-images]');

export interface ImportedTheme {
  theme: CodedTheme;
  fixes: string[];
}

const ASK_PARTS =
  'Mark each part of the theme with data-zs-part: <header data-zs-part="header">, <main data-zs-part="home">, <main data-zs-part="product">, <main data-zs-part="collection"> and <footer data-zs-part="footer">, all in one HTML file. Give me the complete file again.';

/** The part's own fields, not those of the product cards inside it. */
const ownField = (part: Element, field: string) =>
  [...part.querySelectorAll(`[data-zs="${field}"]`)].find((el) => !el.closest('[data-zs-products], [data-zs-collections]'));

function findParts(body: HTMLElement): Map<CodedPartName, Element> {
  const found = new Map<CodedPartName, Element>();
  for (const el of body.querySelectorAll(`[${PART}]`)) {
    const name = (el.getAttribute(PART) ?? '').trim().toLowerCase() as CodedPartName;
    if (PART_ORDER.includes(name) && !found.has(name) && !el.parentElement?.closest(`[${PART}]`)) {
      el.setAttribute(PART, name);
      found.set(name, el);
    }
  }
  // A header or footer the AI didn't mark.
  for (const name of ['header', 'footer'] as const) {
    if (found.has(name)) continue;
    const el = [...body.querySelectorAll(name)].find((e) => !e.closest(`[${PART}]`));
    if (el) {
      el.setAttribute(PART, name);
      found.set(name, el);
    }
  }
  return found;
}

/** A collection page made from the homepage's product cards, for a theme that has none. */
function collectionFrom(doc: Document, home: Element): Element {
  const main = doc.createElement('main');
  main.setAttribute(PART, 'collection');
  main.setAttribute('style', 'display:block;max-width:1200px;margin:0 auto;padding:32px 16px');
  main.innerHTML = '<h1 data-zs="title" style="margin:0 0 24px"></h1>';
  const list = home.querySelector('[data-zs-products]');
  const copy = list ? (list.cloneNode(false) as Element) : doc.createElement('div');
  copy.setAttribute('data-zs-products', 'this-collection');
  copy.setAttribute('data-zs-limit', '48');
  const card = list?.firstElementChild;
  if (card) copy.append(card.cloneNode(true));
  else {
    copy.setAttribute('style', 'display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:16px');
    copy.innerHTML = '<a data-zs="link"><img data-zs="image" alt="" style="width:100%;aspect-ratio:1;object-fit:cover"><div data-zs="title"></div><div data-zs="price"></div></a>';
  }
  main.append(copy);
  return main;
}

/** The store's buy box goes under the price, unless the AI already said where. */
function placeBuyBox(doc: Document, product: Element, fixes: string[]) {
  // The store's buy box does this; the AI's own buttons there would add the wrong option.
  const own = [...product.querySelectorAll('[data-zs="add-to-cart"]')].filter((el) => !el.closest('[data-zs-products]'));
  own.forEach((el) => el.remove());
  if (own.length) fixes.push('The product page had its own cart button. Your store’s buy box, with options and Order now, is used instead.');
  const slots = [...product.querySelectorAll('[data-zs-buy]')];
  slots.slice(1).forEach((el) => el.remove());
  if (slots.length) return;
  const slot = doc.createElement('div');
  slot.setAttribute('data-zs-buy', '');
  const price = ownField(product, 'price') ?? ownField(product, 'title');
  const after = price && price.parentElement && price.parentElement !== product ? price.parentElement : price;
  if (after) after.after(slot);
  else product.append(slot);
}

/** First picture of each page right away; the header's too; the rest when the shopper gets near them. */
function loadInOrder(parts: Map<CodedPartName, Element>) {
  for (const [name, part] of parts) {
    const own = [...part.querySelectorAll('img')].filter((img) => !isBoundPicture(img) && !img.closest('[data-zs-products], [data-zs-collections]'));
    own.forEach((img, i) => {
      const src = img.getAttribute('src');
      if (src?.includes('/api/uploads/')) setPicture(img, src);
      img.setAttribute('decoding', 'async');
      const early = name === 'header' || (i === 0 && name !== 'footer');
      if (early) img.removeAttribute('loading');
      else img.setAttribute('loading', 'lazy');
      if (early && name !== 'header') img.setAttribute('fetchpriority', 'high');
      else img.removeAttribute('fetchpriority');
    });
  }
}

function attributes(el: Element): Record<string, string> {
  return Object.fromEntries([...el.attributes].filter((a) => /^(class|lang|dir|data-[\w-]+)$/.test(a.name)).map((a) => [a.name, a.value]));
}

export async function importTheme(input: string, onPhoto: (done: number, total: number) => void = () => {}): Promise<ImportedTheme> {
  const { doc, css, stylesheets } = readCode(input);
  const fixes: string[] = [];
  const parts = findParts(doc.body);
  const home = parts.get('home');
  const product = parts.get('product');
  if (!home || !product) {
    throw new CodeError('This code doesn’t say which part is the homepage and which is the product page. Ask the AI to mark them.', ASK_PARTS);
  }
  if (!parts.has('collection')) {
    parts.set('collection', collectionFrom(doc, home));
    fixes.push('The code had no collection page, so one was made from your homepage’s product cards.');
  }

  // Scripts run once the page is in, wherever the AI put them.
  const scripts = [...doc.querySelectorAll('script')].filter((s) => !s.closest('svg'));
  const scriptHtml = scripts.map((s) => s.outerHTML).join('\n');
  scripts.forEach((s) => s.remove());

  let forms = 0;
  for (const part of parts.values()) {
    for (const form of part.querySelectorAll('form')) {
      if (!takesOrders(form)) continue;
      form.remove();
      forms += 1;
    }
  }
  if (forms) fixes.push('The code had its own order form, which can’t send you orders. It’s taken out; shoppers order through your cart and checkout.');
  placeBuyBox(doc, product, fixes);

  const photos = await movePhotos(doc, css, onPhoto, 'Theme picture');
  if (photos.moved) fixes.push(photosMoved(photos.moved));
  loadInOrder(parts);

  const bodyAttrs = attributes(doc.body);
  const color = (name: string) => (HEX.test(bodyAttrs[name] ?? '') ? bodyAttrs[name] : '');
  const theme: CodedTheme = {
    parts: Object.fromEntries(PART_ORDER.map((name) => [name, parts.get(name)?.outerHTML ?? ''])) as Record<CodedPartName, string>,
    scripts: scriptHtml,
    css: photos.css.trim(),
    stylesheets: [...new Set(stylesheets)].slice(0, 10),
    htmlAttrs: attributes(doc.documentElement),
    bodyAttrs,
    buttonColor: color('data-zs-button-color'),
    buttonTextColor: color('data-zs-button-text'),
  };
  if (themeBytes(theme) > MAX_BYTES) {
    throw new CodeError(
      'This theme is too big for a fast store. Keep it under 600 KB.',
      'Make the code shorter: under 600 KB in total, with no pictures or fonts written into the code.',
    );
  }
  return { theme, fixes };
}

export const themeBytes = (theme: CodedTheme) => new Blob([...Object.values(theme.parts), theme.css, theme.scripts]).size;

// ----------------------------------------------------------------- Checks

/** What still needs the merchant's attention. `root` holds every part. */
export function checkTheme(theme: CodedTheme, root: ParentNode): Check[] {
  const checks: Check[] = [];
  const missing = [...root.querySelectorAll('img')].filter((img) => !isBoundPicture(img) && isMissingPicture(img.getAttribute('src'))).length;
  if (missing) {
    checks.push({
      text: missing === 1 ? '1 picture is missing. Add it under Pictures.' : `${missing} pictures are missing. Add them under Pictures.`,
      ask: 'Use only the picture links I gave you. Some pictures point to files that don’t exist.',
    });
  }
  const home = root.querySelector(`[${PART}="home"]`);
  if (home && !home.querySelector('[data-zs-products]')) {
    checks.push({
      text: 'The homepage doesn’t show your products.',
      ask: 'Show my products on the homepage with a product list: <div data-zs-products="newest" data-zs-limit="8"> holding one product card with data-zs="image", "title", "price" and "link".',
    });
  }
  const header = root.querySelector(`[${PART}="header"]`);
  if (!header?.querySelector('a[href="/cart"], [data-zs="cart-link"]')) {
    checks.push({
      text: 'The header has no link to the cart.',
      ask: 'Add a cart link to the header: <a href="/cart" data-zs="cart-link">Cart <span data-zs="cart-count">0</span></a>.',
    });
  }
  if ([...root.querySelectorAll('form')].some(takesOrders)) {
    checks.push({
      text: 'The theme has a form asking for a phone or address. What shoppers type there won’t reach you.',
      ask: 'Remove your own order form. My store has its own cart and checkout.',
    });
  }
  const sources = [...theme.scripts.matchAll(/<script[^>]*\ssrc="([^"]+)"/gi)].map((m) => m[1]);
  if ([...sources, ...theme.stylesheets].some((s) => /tailwind/.test(s))) {
    checks.push({
      text: 'It uses Tailwind from another website, which makes the store slow.',
      ask: 'Don’t use Tailwind. Write plain CSS in a <style> tag with the same look.',
    });
  }
  const others = [...sources, ...theme.stylesheets].filter((s) => !/tailwind|fonts\.googleapis\.com/.test(s));
  if (others.length) {
    const hosts = [...new Set(others.map((s) => new URL(s, 'https://x').hostname))];
    checks.push({
      text: `It loads extra files from ${hosts.slice(0, 3).join(', ')}, which makes the store slower.`,
      ask: `Don’t load anything from ${hosts.join(', ')}. Use plain CSS, plain JavaScript and inline SVG icons.`,
    });
  }
  return checks;
}

/** The theme as one HTML file again, to carry on with in the AI. */
export function themeFile(theme: CodedTheme, storeName: string): string {
  const doc = document.implementation.createHTMLDocument(storeName);
  const apply = (el: Element, attrs: Record<string, string>) => Object.entries(attrs).forEach(([name, value]) => el.setAttribute(name, value));
  apply(doc.documentElement, theme.htmlAttrs);
  apply(doc.body, theme.bodyAttrs);
  if (theme.buttonColor) doc.body.setAttribute('data-zs-button-color', theme.buttonColor);
  if (theme.buttonTextColor) doc.body.setAttribute('data-zs-button-text', theme.buttonTextColor);
  const charset = doc.createElement('meta');
  charset.setAttribute('charset', 'utf-8');
  doc.head.prepend(charset);
  const viewport = doc.createElement('meta');
  viewport.name = 'viewport';
  viewport.content = 'width=device-width, initial-scale=1';
  doc.head.append(viewport);
  for (const href of theme.stylesheets) {
    const link = doc.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    doc.head.append(link);
  }
  const style = doc.createElement('style');
  style.textContent = `\n${theme.css.replace(/\[data-zs-page\]>/g, 'body > ')}\n`;
  doc.head.append(style);
  doc.body.innerHTML = `\n${PART_ORDER.map((name) => theme.parts[name]).filter(Boolean).join('\n\n')}\n${theme.scripts}\n`.replace(
    /(["\s,])\/api\/uploads\//g,
    `$1${window.location.origin}/api/uploads/`,
  );
  return `<!DOCTYPE html>\n${doc.documentElement.outerHTML}`;
}
