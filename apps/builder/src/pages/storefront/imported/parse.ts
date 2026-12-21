// Turns a page's code, as Claude, Gemini or a developer hands it over, into what the
// store keeps (ImportedPageSettings): one HTML body, one stylesheet, pictures
// in the store's own files, and one place for the real order form.
import type { ImportedPageSettings } from '@zetsite/shared';
import { uploadFile } from '@/lib/media';

/** The code can't be used. The message is for the merchant; `ask` is what to tell the AI. */
export class CodeError extends Error {
  constructor(
    message: string,
    readonly ask = '',
  ) {
    super(message);
  }
}

export type PageCode = Pick<ImportedPageSettings, 'html' | 'css' | 'stylesheets' | 'htmlAttrs' | 'bodyAttrs'>;

export interface Imported {
  title: string;
  description: string;
  code: PageCode;
  /** What was put right on the way in. */
  fixes: string[];
}

export interface Check {
  text: string;
  ask: string;
}

const MAX_BYTES = 400_000;
export const ONE_FILE =
  'Give me the whole page as one plain HTML file: CSS in a <style> tag, small plain JavaScript in a <script> tag if needed. No React, JSX, Tailwind or other files.';

export const ORDER_SLOT = '[data-zetsite-order]';
/** The section the store adds around its order form. */
export const CHECKOUT = '[data-zetsite-checkout]';
const ORDER_WORDS = /order|buy|cart|checkout|অর্ডার|কিনুন|কিনতে/i;
const CONTACT_FIELDS = /phone|mobile|address|মোবাইল|ফোন|ঠিকানা/i;
export const PLACEHOLDER_HOSTS =
  /(placeholder\.com|placehold\.co|placehold\.it|placekitten\.com|picsum\.photos|dummyimage\.com|example\.(com|org)|your-?(image|site|domain|store))/i;

/** The HTML alone, without the chat text or ``` marks that get copied along. */
function codeOnly(input: string): string {
  const fenced = input.match(/```(?:html)?\s*\n([\s\S]*?)```/i);
  let code = (fenced && /<[a-z!]/i.test(fenced[1]) ? fenced[1] : input).replace(/^﻿/, '').trim();
  const start = code.search(/<!doctype html|<html[\s>]/i);
  if (start > 0) code = code.slice(start);
  const end = code.search(/<\/html>/i);
  if (end >= 0) code = code.slice(0, end + 7);
  if (!code) throw new CodeError('There’s no code here yet.');
  const isReact = /\bclassName=|^\s*import\s.+from\s+['"]|export\s+default\s|['"]use client['"]/m.test(code) && !/<html[\s>]/i.test(code);
  if (isReact) throw new CodeError('This is React code, and your store needs plain HTML. Ask the AI to convert it.', ONE_FILE);
  if (!/<[a-z][^>]*>/i.test(code)) throw new CodeError('This doesn’t look like HTML. Copy the whole code, from <!DOCTYPE html> to </html>.');
  return code;
}

function attributes(el: Element): Record<string, string> {
  return Object.fromEntries([...el.attributes].filter((a) => /^(class|lang|dir|data-[\w-]+)$/.test(a.name)).map((a) => [a.name, a.value]));
}

// --------------------------------------------------------------- Pictures

const LIBRARY = /^(?:https?:\/\/[^/]+)?(\/api\/uploads\/[^\s"')?#]+)/;

/** Points a picture at `url`. The store's own pictures get a small copy for phones and a large one for big screens. */
export function setPicture(img: Element, url: string) {
  const own = url.match(LIBRARY)?.[1];
  img.setAttribute('src', own ?? url);
  img.removeAttribute('srcset');
  const base = own?.match(/^(.*)-(?:md|lg|thumb)\.webp$/)?.[1];
  if (base) {
    img.setAttribute('src', `${base}-md.webp`);
    img.setAttribute('srcset', `${base}-md.webp 800w, ${base}-lg.webp 1600w`);
    if (!img.hasAttribute('sizes')) img.setAttribute('sizes', '(max-width: 800px) 100vw, 800px');
  }
  if (img.parentElement?.tagName === 'PICTURE') img.parentElement.querySelectorAll('source').forEach((s) => s.remove());
  img.removeAttribute(AI_PICTURE);
}

/** Where the AI wanted a picture it didn't have, it describes it here (see the prompt). */
export const AI_PICTURE = 'data-ai-picture';

/** A picture on the page: an <img>, or a background in the page's CSS or an element's style. */
export interface PagePicture {
  key: string;
  /** The <img>'s or styled element's number in the working copy; none for the page's CSS. */
  id?: string;
  where: 'img' | 'style' | 'css';
  url: string;
  missing: boolean;
  /** What the AI said the picture should show, for a missing one. */
  describe: string;
  alt: string;
}

const CSS_URL = /url\(\s*(['"]?)([^'")]+?)\1\s*\)/g;
const NOT_PICTURE = /\.(woff2?|ttf|otf|eot)(\?|#|$)|^#|^data:image\/svg/i;

function cssPictures(css: string): string[] {
  return [...css.matchAll(CSS_URL)].map((m) => m[2].trim()).filter((url) => !NOT_PICTURE.test(url));
}

/** Every picture on the page, missing ones first, each once. */
export function pagePictures(root: ParentNode, css: string, idAttr: string): PagePicture[] {
  const all: PagePicture[] = [];
  root.querySelectorAll('img').forEach((img, i) => {
    const url = img.getAttribute('src') ?? '';
    all.push({ key: `img${i}`, id: img.getAttribute(idAttr) ?? undefined, where: 'img', url, missing: isMissingPicture(url), describe: img.getAttribute(AI_PICTURE) ?? '', alt: img.getAttribute('alt') ?? '' });
  });
  root.querySelectorAll('[style*="url("]').forEach((el) => {
    for (const url of cssPictures(el.getAttribute('style') ?? '')) {
      all.push({ key: `style${all.length}`, id: el.getAttribute(idAttr) ?? undefined, where: 'style', url, missing: isMissingPicture(url), describe: '', alt: '' });
    }
  });
  for (const url of new Set(cssPictures(css))) all.push({ key: `css:${url}`, where: 'css', url, missing: isMissingPicture(url), describe: '', alt: '' });
  return [...all.filter((p) => p.missing), ...all.filter((p) => !p.missing)];
}

/** `images/Hero.JPG` and `hero.png` are both "hero": what a dropped file is matched on. */
export const pictureStem = (url: string) =>
  decodeURIComponent(url.split(/[?#]/)[0].split('/').pop() ?? '')
    .replace(/\.[a-z0-9]+$/i, '')
    .toLowerCase();

/** Puts `next` in place of `url` in CSS text. */
export const swapCssPicture = (css: string, url: string, next: string) =>
  css.replace(CSS_URL, (whole, _q, found: string) => (found.trim() === url ? `url("${next}")` : whole));

const PHOTO_DATA = /data:image\/(png|jpe?g|webp|gif|avif);base64,[a-z0-9+/=\s]+/gi;

/** Photos written into the code itself would make the page slow, so they move to the store's files. */
export async function movePhotos(doc: Document, css: string, onPhoto: (done: number, total: number) => void, name = 'Landing page picture'): Promise<{ css: string; moved: number }> {
  const found = new Set<string>();
  const collect = (s: string | null) => s?.match(PHOTO_DATA)?.forEach((d) => d.length > 3000 && found.add(d));
  const carriers = [...doc.querySelectorAll('[src^="data:image"], [style*="data:image"], [poster^="data:image"]')];
  for (const el of carriers) for (const name of ['src', 'style', 'poster']) collect(el.getAttribute(name));
  collect(css);
  if (!found.size) return { css, moved: 0 };

  const urls = new Map<string, string>();
  for (const data of found) {
    onPhoto(urls.size, found.size);
    const type = data.slice(5, data.indexOf(';'));
    const bytes = Uint8Array.from(atob(data.slice(data.indexOf(',') + 1).replace(/\s/g, '')), (c) => c.charCodeAt(0));
    const file = new File([bytes], `${name} ${urls.size + 1}.${type.split('/')[1]}`, { type });
    urls.set(data, (await uploadFile(file)).url);
  }
  const swap = (s: string) => s.replace(PHOTO_DATA, (d) => urls.get(d) ?? d);
  for (const el of carriers) {
    const src = el.getAttribute('src');
    const url = src ? urls.get(src) : undefined;
    if (url) {
      if (el.tagName === 'IMG') setPicture(el, url);
      else el.setAttribute('src', url);
    }
    for (const name of ['style', 'poster']) {
      const value = el.getAttribute(name);
      if (value) el.setAttribute(name, swap(value));
    }
  }
  return { css: swap(css), moved: urls.size };
}

/** The first picture loads right away and the rest when the shopper gets near them. */
function loadInOrder(doc: Document) {
  [...doc.images].forEach((img, i) => {
    const own = img.getAttribute('src')?.match(LIBRARY);
    if (own) setPicture(img, own[1]);
    img.setAttribute('decoding', 'async');
    if (i === 0) {
      img.setAttribute('fetchpriority', 'high');
      img.removeAttribute('loading');
    } else {
      img.setAttribute('loading', 'lazy');
      img.removeAttribute('fetchpriority');
    }
  });
}

// ------------------------------------------------------------- Order form

export const takesOrders = (form: Element) =>
  !!form.querySelector('input[type="tel"]') ||
  [...form.querySelectorAll('input, textarea')].some((f) => CONTACT_FIELDS.test(`${f.getAttribute('name')} ${f.id} ${f.getAttribute('placeholder')}`));

/** Text a part has besides `inner`, to tell a section that only holds a form from one that says more. */
const textBeside = (part: Element, inner: Element) => (part.textContent ?? '').length - (inner.textContent ?? '').length;

/**
 * The checkout is the same on every page: the AI writes only the selling part,
 * and the store's order form always goes at the end of it, above any footer.
 * A form the AI made anyway is taken out, since it can't send orders.
 */
function placeOrderForm(doc: Document, fixes: string[]) {
  const { body } = doc;
  body.querySelectorAll(`${CHECKOUT}, ${ORDER_SLOT}`).forEach((el) => el.remove());

  const own = [...body.querySelectorAll('form')].filter(takesOrders);
  for (const form of own) {
    const part = form.closest('section');
    // A section that is only the form and a heading goes with it.
    if (part && part !== body && textBeside(part, form) < 160 && !part.querySelector('img')) part.remove();
    else form.remove();
  }
  if (own.length) fixes.push('The code had its own order form, which can’t send you orders. It’s taken out; your checkout is at the end of the page.');

  doc.getElementById('order')?.removeAttribute('id');
  const section = doc.createElement('section');
  section.setAttribute('data-zetsite-checkout', '');
  section.setAttribute('style', 'padding:48px 16px');
  const slot = doc.createElement('div');
  slot.setAttribute('data-zetsite-order', '');
  slot.id = 'order';
  section.append(slot);
  const footer = [...body.querySelectorAll('footer')].pop();
  const lastPart = [...body.children].filter((el) => !/^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT)$/.test(el.tagName)).pop();
  if (footer && footer.parentElement) footer.before(section);
  else if (lastPart) lastPart.after(section);
  else body.append(section);

  let redirected = 0;
  for (const link of body.querySelectorAll('a[href^="#"]')) {
    const id = link.getAttribute('href')!.slice(1);
    if (id === 'order') continue;
    const target = id ? doc.getElementById(id) : null;
    if (target || !ORDER_WORDS.test(`${id} ${link.textContent}`)) continue;
    link.setAttribute('href', '#order');
    redirected += 1;
  }
  if (redirected) fixes.push(`${redirected === 1 ? '1 button now goes' : `${redirected} buttons now go`} to the checkout.`);
}

// ----------------------------------------------------------------- Import

const isWeb = (url: string | null): url is string => !!url && /^(https?:)?\/\//.test(url);
const full = (url: string) => (url.startsWith('//') ? `https:${url}` : url);

/** The parts every page made as code shares: its document with styles taken out, and those styles. */
export function readCode(input: string) {
  const doc = new DOMParser().parseFromString(codeOnly(input), 'text/html');
  const stylesheets: string[] = [];
  const missing: string[] = [];

  let css = '';
  for (const el of doc.querySelectorAll('style, link[rel~="stylesheet"]')) {
    const href = el.getAttribute('href');
    const media = el.getAttribute('media');
    if (el.tagName === 'STYLE') css += media && media !== 'all' ? `@media ${media}{${el.textContent}}\n` : `${el.textContent}\n`;
    else if (isWeb(href)) stylesheets.push(full(href));
    else missing.push(href ?? 'a CSS file');
    el.remove();
  }
  css = css.replace(/@import\s+(?:url\(\s*)?["']?(https?:[^"')]+)["']?\s*\)?[^;]*;/gi, (_m, url) => {
    stylesheets.push(url);
    return '';
  });
  for (const script of doc.querySelectorAll('script[src]')) {
    const src = script.getAttribute('src');
    if (isWeb(src)) script.setAttribute('src', full(src));
    else {
      missing.push(src ?? 'a script');
      script.remove();
    }
  }
  if (missing.length) {
    throw new CodeError(`This page needs other files that aren’t in the code: ${missing.slice(0, 3).join(', ')}. Ask the AI for one file.`, ONE_FILE);
  }

  // Scripts in <head> come first in the body instead.
  doc.body.prepend(...doc.head.querySelectorAll('script'));
  const title = doc.title.trim();
  const description = doc.querySelector('meta[name="description"]')?.getAttribute('content')?.trim() ?? '';
  doc.body.querySelectorAll('title, meta, base, link[rel~="icon"]').forEach((el) => {
    if (!el.closest('svg')) el.remove();
  });
  for (const [name, el] of [['html', doc.documentElement], ['body', doc.body]] as const) {
    const style = el.getAttribute('style');
    if (style) css += `${name}{${style}}\n`;
  }
  // In the store the page sits one level inside <body>.
  css = css.replace(/(^|[\s,{}])body\s*>\s*/g, '$1[data-zs-page]>');
  return { doc, css, stylesheets, title, description };
}

export const photosMoved = (moved: number) =>
  moved === 1
    ? '1 picture was inside the code. It’s in your Files now, so the page loads faster.'
    : `${moved} pictures were inside the code. They’re in your Files now, so the page loads faster.`;

export async function importCode(input: string, onPhoto: (done: number, total: number) => void = () => {}): Promise<Imported> {
  const { doc, css, stylesheets, title, description } = readCode(input);
  const fixes: string[] = [];
  placeOrderForm(doc, fixes);
  const photos = await movePhotos(doc, css, onPhoto);
  if (photos.moved) fixes.push(photosMoved(photos.moved));
  loadInOrder(doc);

  const code: PageCode = {
    html: doc.body.innerHTML.trim(),
    css: photos.css.trim(),
    stylesheets: [...new Set(stylesheets)],
    htmlAttrs: attributes(doc.documentElement),
    bodyAttrs: attributes(doc.body),
  };
  if (new Blob([code.html, code.css]).size > MAX_BYTES) {
    throw new CodeError(
      'This code is too big for a fast page. Keep it under 400 KB.',
      'Make the code shorter: under 400 KB in total, with no pictures or fonts written into the code.',
    );
  }
  return { title, description, code, fixes };
}

// ----------------------------------------------------------------- Checks

export const isMissingPicture = (src: string | null) =>
  !src || !(/^(https?:)?\/\//.test(src) || src.startsWith('/api/uploads/') || src.startsWith('data:')) || PLACEHOLDER_HOSTS.test(src);

/** What still needs the merchant's attention. */
export function checkPage(code: PageCode, root: ParentNode): Check[] {
  const checks: Check[] = [];
  const missing = [...root.querySelectorAll('img')].filter((img) => isMissingPicture(img.getAttribute('src'))).length;
  if (missing) {
    checks.push({
      text: missing === 1 ? '1 picture is missing. Add it under Pictures.' : `${missing} pictures are missing. Add them under Pictures.`,
      ask: 'Use only the picture links I gave you. Some pictures point to files that don’t exist.',
    });
  }
  if (!root.querySelector('a[href="#order"]')) {
    checks.push({
      text: 'No button leads to the checkout.',
      ask: 'Make every order button a link to the checkout: <a href="#order">.',
    });
  }
  if ([...root.querySelectorAll('form')].some(takesOrders)) {
    checks.push({
      text: 'The page has another form asking for a phone or address. What shoppers type there won’t reach you.',
      ask: 'Remove your own order form. My store adds its own checkout at the end of the page.',
    });
  }
  const scripts = [...root.querySelectorAll('script[src]')].map((s) => s.getAttribute('src')!);
  if ([...scripts, ...code.stylesheets].some((s) => /tailwind/.test(s))) {
    checks.push({
      text: 'It uses Tailwind from another website, which makes the page slow.',
      ask: 'Don’t use Tailwind. Write plain CSS in a <style> tag with the same look.',
    });
  }
  const others = [...scripts, ...code.stylesheets].filter((s) => !/tailwind|fonts\.googleapis\.com/.test(s));
  if (others.length) {
    const hosts = [...new Set(others.map((s) => new URL(s, 'https://x').hostname))];
    checks.push({
      text: `It loads extra files from ${hosts.slice(0, 3).join(', ')}, which makes the page slower.`,
      ask: `Don’t load anything from ${hosts.join(', ')}. Use plain CSS, plain JavaScript and inline SVG icons.`,
    });
  }
  return checks;
}
