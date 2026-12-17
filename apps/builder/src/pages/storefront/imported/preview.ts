// The page as shoppers will see it, in a frame that can't reach the admin
// (its scripts come from outside). A small script of ours inside reports
// clicks and typing with postMessage, so the page can be edited in place.
import type { ImportedPageSettings } from '@zetsite/shared';

/** Marks every element, so an edit in the frame can be repeated on the real code. */
export const ID = 'data-zs-i';

export type PartKind = 'text' | 'image' | 'part';

export type FromFrame =
  | { type: 'ready'; background: string; color: string }
  | { type: 'text'; id: string; html: string }
  | { type: 'select'; id: string; kind: PartKind }
  | { type: 'order' }
  | { type: 'clear' }
  | { type: 'scroll'; y: number };

export type ToFrame =
  | { type: 'mode'; edit: boolean }
  | { type: 'set'; id: string; attrs: Record<string, string | null> }
  | { type: 'button'; background: string; color: string }
  | { type: 'wider' }
  | { type: 'deselect' };

export interface SampleForm {
  title: string;
  price: string;
}

interface Start extends SampleForm {
  edit: boolean;
  y: number;
  background: string;
  color: string;
  ID: string;
}

// Runs inside the frame, sent as text: it can use nothing from outside itself,
// not even the admin's colour tokens.
function frameScript(START: Start) {
  const send = (m: object) => parent.postMessage(m, '*');
  // Storage is closed in a locked-down frame, and pages that use it would stop.
  for (const name of ['localStorage', 'sessionStorage']) {
    try {
      void window[name as 'localStorage'];
    } catch {
      const kept: Record<string, string> = {};
      const value = {
        getItem: (k: string) => kept[k] ?? null,
        setItem: (k: string, v: string) => void (kept[k] = String(v)),
        removeItem: (k: string) => void delete kept[k],
        clear: () => {},
      };
      Object.defineProperty(window, name, { value });
    }
  }

  let edit = START.edit;
  let selected: HTMLElement | null = null;
  let typing: HTMLElement | null = null;
  const box = (border: string) => {
    const el = document.createElement('div');
    el.style.cssText = `all:initial;position:fixed;z-index:2147483647;pointer-events:none;display:none;border-radius:4px;border:2px ${border} #3b82f6`;
    return el;
  };
  const hoverBox = box('dashed');
  const selectBox = box('solid');
  const around = (el: Element | null, frame: HTMLElement) => {
    const r = el?.getBoundingClientRect();
    frame.style.display = r && edit ? 'block' : 'none';
    if (r) Object.assign(frame.style, { left: `${r.left - 4}px`, top: `${r.top - 4}px`, width: `${r.width + 4}px`, height: `${r.height + 4}px` });
  };
  const slotOf = () => document.querySelector('[data-zetsite-order]');
  const hasText = (el: Element) => [...el.childNodes].some((n) => n.nodeType === 3 && !!n.nodeValue && !!n.nodeValue.trim());

  type Hit = { el: HTMLElement; kind: PartKind } | 'order' | null;
  function at(e: MouseEvent): Hit {
    const target = e.target as HTMLElement;
    if (!target.closest) return null;
    if (target.closest('[data-zetsite-order]')) return 'order';
    let el: HTMLElement | null = target;
    while (el && !el.hasAttribute(START.ID)) el = el.parentElement;
    if (!el) return null;
    if (el.tagName === 'IMG') return { el, kind: 'image' };
    // The whole sentence, not only the bold word that was clicked.
    let words: HTMLElement | null = hasText(el) ? el : null;
    while (words && words.parentElement && words.parentElement.hasAttribute(START.ID) && hasText(words.parentElement)) words = words.parentElement;
    if (words && !words.closest('svg')) return { el: words, kind: 'text' };
    // A picture under a see-through layer.
    const image = document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.tagName === 'IMG' && x.hasAttribute(START.ID));
    if (image) return { el: image as HTMLElement, kind: 'image' };
    return { el, kind: 'part' };
  }

  function select(el: HTMLElement | null, kind: PartKind = 'part') {
    if (typing && typing !== el) {
      typing.removeAttribute('contenteditable');
      typing = null;
    }
    selected = el;
    around(el, selectBox);
    if (el) send({ type: 'select', id: el.getAttribute(START.ID), kind });
    else send({ type: 'clear' });
  }

  // First on the window, so the page's own handlers don't run while editing.
  for (const name of ['click', 'submit', 'auxclick']) {
    window.addEventListener(
      name,
      (event) => {
        const e = event as MouseEvent;
        const target = e.target as Element;
        if (!edit) {
          // Links would leave the preview; places on the page are fine.
          const href = target.closest ? target.closest('a')?.getAttribute('href') : null;
          if (name === 'submit' || (href && !href.startsWith('#'))) e.preventDefault();
          else if (href && href.length > 1) {
            e.preventDefault();
            document.getElementById(href.slice(1))?.scrollIntoView({ behavior: 'smooth' });
          }
          return;
        }
        e.preventDefault();
        e.stopImmediatePropagation();
        if (name !== 'click') return;
        const hit = at(e);
        if (hit === 'order') {
          select(null);
          selected = slotOf() as HTMLElement | null;
          around(selected, selectBox);
          send({ type: 'order' });
        } else if (!hit) select(null);
        else if (hit.el !== typing) {
          select(hit.el, hit.kind);
          if (hit.kind !== 'text') return;
          typing = hit.el;
          typing.setAttribute('contenteditable', 'true');
          typing.focus({ preventScroll: true });
          const caret = document.caretRangeFromPoint ? document.caretRangeFromPoint(e.clientX, e.clientY) : null;
          if (caret) {
            getSelection()?.removeAllRanges();
            getSelection()?.addRange(caret);
          }
        }
      },
      true,
    );
  }
  window.addEventListener(
    'mousemove',
    (e) => {
      if (!edit) return;
      const hit = at(e);
      around(hit === 'order' ? slotOf() : hit ? hit.el : null, hoverBox);
    },
    true,
  );
  document.addEventListener('mouseleave', () => around(null, hoverBox));
  window.addEventListener(
    'input',
    () => {
      if (!typing) return;
      around(typing, selectBox);
      send({ type: 'text', id: typing.getAttribute(START.ID), html: typing.innerHTML });
    },
    true,
  );
  window.addEventListener(
    'keydown',
    (e) => {
      if (!typing) return;
      e.stopImmediatePropagation();
      if (e.key === 'Escape') select(null);
      else if (e.key === 'Enter') {
        e.preventDefault();
        document.execCommand('insertLineBreak');
      } else if (e.key === ' ' && typing.closest('button, summary')) {
        // There the space bar means "press".
        e.preventDefault();
        document.execCommand('insertText', false, ' ');
      }
    },
    true,
  );
  window.addEventListener(
    'paste',
    (e) => {
      if (!typing) return;
      e.preventDefault();
      document.execCommand('insertText', false, e.clipboardData?.getData('text/plain') ?? '');
    },
    true,
  );

  let timer: ReturnType<typeof setTimeout>;
  const moved = () => {
    around(null, hoverBox);
    around(selected, selectBox);
    clearTimeout(timer);
    timer = setTimeout(() => send({ type: 'scroll', y: scrollY }), 150);
  };
  window.addEventListener('scroll', moved, { passive: true, capture: true });
  window.addEventListener('resize', moved);

  let buy: HTMLElement | null = null;
  const paint = (background: string, color: string) => {
    if (buy) Object.assign(buy.style, { background: background || '#171717', color: color || '#ffffff' });
  };

  window.addEventListener('message', (e) => {
    if (e.source !== parent) return;
    const m = e.data as ToFrame;
    if (m.type === 'mode') {
      edit = m.edit;
      select(null);
      around(null, hoverBox);
    } else if (m.type === 'deselect') select(null);
    else if (m.type === 'button') paint(m.background, m.color);
    else if (m.type === 'wider') {
      const up = selected ? selected.parentElement : null;
      if (up && up.hasAttribute(START.ID)) select(up);
    } else if (m.type === 'set') {
      const el = document.querySelector(`[${START.ID}="${m.id}"]`);
      for (const name in m.attrs) {
        const value = m.attrs[name];
        if (value === null) el?.removeAttribute(name);
        else el?.setAttribute(name, value);
      }
      setTimeout(() => around(selected, selectBox), 300);
    }
  });

  document.addEventListener('DOMContentLoaded', () => {
    document.documentElement.append(hoverBox, selectBox);
    const slot = slotOf();
    if (slot) {
      const root = slot.attachShadow({ mode: 'open' });
      const field = 'border:1px solid #d4d4d4;border-radius:6px;padding:11px 12px;color:#737373;font-size:14px';
      root.innerHTML = `<div style="all:initial;display:block;box-sizing:border-box;font-family:inherit;max-width:512px;margin:0 auto;padding:26px;background:#fff;border:1px solid rgba(0,0,0,.1);border-radius:16px;color:#171717;line-height:1.5">
        <div data-t style="font-size:22px;font-weight:700;line-height:1.25;margin-bottom:18px"></div>
        <div style="display:grid;gap:12px">
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px"><div style="${field}">Full name</div><div style="${field}">Phone number</div></div>
          <div style="${field};min-height:40px">Delivery address</div>
          <div data-p style="text-align:right;font-weight:700;font-size:14px"></div>
          <div data-b style="border-radius:6px;padding:13px;text-align:center;font-weight:600;font-size:14px">Order now</div>
        </div></div>`;
      root.querySelector('[data-t]')!.textContent = START.title;
      root.querySelector('[data-p]')!.textContent = START.price;
      buy = root.querySelector('[data-b]');
      paint(START.background, START.color);
    }
    scrollTo({ top: START.y, behavior: 'instant' });
    // The page's own order button, so the form's can match it.
    const cta = [...document.querySelectorAll('a[href="#order"]')]
      .map((el) => getComputedStyle(el))
      .find((s) => s.backgroundImage.includes('gradient') || !/^(transparent|rgba\(.*, 0\))$/.test(s.backgroundColor));
    let background = cta ? cta.backgroundColor : '';
    if (cta && cta.backgroundImage.includes('gradient')) background = (cta.backgroundImage.match(/rgba?\([^)]*\)/) || [''])[0];
    send({ type: 'ready', background, color: cta ? cta.color : '' });
  });
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const attrs = (all: Record<string, string>) =>
  Object.entries(all)
    .map(([name, value]) => ` ${name}="${escape(value)}"`)
    .join('');

/** `bodyHtml` is the page's HTML with every element marked (ID). */
export function frameDocument(page: ImportedPageSettings, bodyHtml: string, sample: SampleForm, edit: boolean, y: number): string {
  const start: Start = { edit, y, ...sample, background: page.buttonColor, color: page.buttonTextColor, ID };
  const script = `(${frameScript.toString()})(${JSON.stringify(start).replace(/</g, '\\u003c')})`;
  return [
    `<!doctype html><html${attrs(page.htmlAttrs)}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">`,
    `<script>${script}</script>`,
    ...page.stylesheets.map((href) => `<link rel="stylesheet" href="${escape(href)}">`),
    `<style>[data-zetsite-order]{display:block}${page.css.replace(/<\/style/gi, '')}\n@media (prefers-reduced-motion:no-preference){html{scroll-behavior:smooth!important}}</style></head>`,
    `<body${attrs(page.bodyAttrs)}><div data-zs-page style="display:contents">${bodyHtml}</div></body></html>`,
  ].join('');
}
