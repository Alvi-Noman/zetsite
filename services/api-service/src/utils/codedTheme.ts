import type { CodedPagePayload, CodedPartName, CodedTheme } from '@zetsite/shared';

/** A theme is stored twice (draft and published) in one store document. */
export const MAX_CODED_BYTES = 600_000;

const PARTS: CodedPartName[] = ['header', 'footer', 'home', 'product', 'collection'];
const ATTR = /^(class|lang|dir|data-[\w-]+)$/;
const COLOR = /^(#[0-9a-f]{3,8}|)$/i;

const text = (v: unknown) => (typeof v === 'string' ? v : '');
const attrs = (v: unknown): Record<string, string> =>
  v && typeof v === 'object'
    ? Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([k, x]) => ATTR.test(k) && typeof x === 'string').slice(0, 20) as [string, string][])
    : {};

/** The theme as the admin sent it, kept to known fields; null when it can't be used. */
export function sanitizeCodedTheme(input: unknown): CodedTheme | null {
  if (!input || typeof input !== 'object') return null;
  const t = input as Record<string, any>;
  const parts = Object.fromEntries(PARTS.map((p) => [p, text(t.parts?.[p])])) as Record<CodedPartName, string>;
  if (!parts.home.trim() || !parts.product.trim()) return null;
  const theme: CodedTheme = {
    parts,
    scripts: text(t.scripts),
    css: text(t.css),
    stylesheets: Array.isArray(t.stylesheets) ? t.stylesheets.filter((s: unknown) => typeof s === 'string' && /^https:\/\//.test(s)).slice(0, 10) : [],
    htmlAttrs: attrs(t.htmlAttrs),
    bodyAttrs: attrs(t.bodyAttrs),
    buttonColor: COLOR.test(text(t.buttonColor)) ? text(t.buttonColor) : '',
    buttonTextColor: COLOR.test(text(t.buttonTextColor)) ? text(t.buttonTextColor) : '',
  };
  return Buffer.byteLength(JSON.stringify(theme)) > MAX_CODED_BYTES ? null : theme;
}

/** Only what one page shows, so a page doesn't carry the whole theme. */
export function codedPage(theme: CodedTheme, page: string): CodedPagePayload | null {
  if (page !== 'cart' && page !== 'home' && page !== 'product' && page !== 'collection') return null;
  const { parts, ...rest } = theme;
  return { ...rest, header: parts.header, footer: parts.footer, html: page === 'cart' ? '' : parts[page] || (page === 'collection' ? parts.home : '') };
}
