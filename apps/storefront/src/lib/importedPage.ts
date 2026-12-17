import type { ImportedPageSettings, PageSection } from '@zetsite/shared';

/** The code of a landing page that was imported whole, or null for one made of sections. */
export function importedPageOf(sections: PageSection[]): ImportedPageSettings | null {
  const first = sections[0];
  if (first?.type !== 'importedPage') return null;
  const s = first.settings as Partial<ImportedPageSettings>;
  return {
    productId: s.productId ?? '',
    html: s.html ?? '',
    css: s.css ?? '',
    stylesheets: Array.isArray(s.stylesheets) ? s.stylesheets : [],
    htmlAttrs: s.htmlAttrs ?? {},
    bodyAttrs: s.bodyAttrs ?? {},
    buttonColor: s.buttonColor ?? '',
    buttonTextColor: s.buttonTextColor ?? '',
  };
}

const ALLOWED = /^(class|lang|dir|data-[\w-]+)$/;
export const pageAttrs = (attrs: Record<string, string>) => Object.entries(attrs).filter(([name]) => ALLOWED.test(name));

export const attrsHtml = (attrs: Record<string, string>) =>
  pageAttrs(attrs)
    .map(([name, value]) => ` ${name}="${String(value).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}"`)
    .join('');
