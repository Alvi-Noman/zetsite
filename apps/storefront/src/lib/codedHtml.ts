import { fillCoded, type CodedData } from '@zetsite/theme-kit';

/** A parsed piece of HTML: its root, and the HTML again after changes. */
export type ParseHtml = (html: string) => { root: Element; html: () => string };

// The browser's own parser. The rendering server has no DOM and sets its own (entry-server.tsx).
let parse: ParseHtml = (html) => {
  const template = document.createElement('template');
  template.innerHTML = html;
  const root = document.createElement('div');
  root.append(template.content);
  return { root, html: () => root.innerHTML };
};

export function setHtmlParser(next: ParseHtml) {
  parse = next;
}

/** A coded theme's HTML with the store's data in it. */
export function fillCodedHtml(html: string, data: CodedData): string {
  if (!html) return '';
  const page = parse(html);
  fillCoded(page.root, data);
  return page.html();
}
