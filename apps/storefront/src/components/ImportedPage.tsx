import { useEffect, useRef, useState } from 'react';
import { fetchStorefrontProduct, peekStorefrontProduct, type StorefrontProduct } from '@zetsite/theme-kit';
import type { ImportedPageSettings } from '@zetsite/shared';
import { pageAttrs } from '../lib/importedPage';
import { InShadow, leaveStylesToPage } from './Isolated';
import { CHECKOUT_CSS, ImportedCheckout } from './ImportedCheckout';

/** Scripts put in the page by React never run by themselves; the server's HTML runs them natively. */
export async function runScripts(root: HTMLElement) {
  // They may wait for an event that has already happened.
  const late = (target: Document | Window) => {
    const add = target.addEventListener;
    target.addEventListener = function (this: unknown, type: string, listener: EventListener, options?: AddEventListenerOptions) {
      if ((type === 'DOMContentLoaded' || type === 'load') && typeof listener === 'function') setTimeout(() => listener.call(target, new Event(type)));
      else add.call(target, type, listener, options);
    } as typeof add;
    return () => {
      target.addEventListener = add;
    };
  };
  const restore = [late(document), late(window)];
  const onload = window.onload;
  try {
    for (const old of root.querySelectorAll('script')) {
      const script = document.createElement('script');
      for (const { name, value } of old.attributes) script.setAttribute(name, value);
      script.textContent = old.textContent;
      script.async = false;
      const loaded = old.src ? new Promise((resolve) => (script.onload = script.onerror = resolve)) : null;
      old.replaceWith(script);
      await loaded;
    }
  } finally {
    restore.forEach((r) => r());
  }
  if (window.onload && window.onload !== onload) window.onload(new Event('load'));
}

function useProduct(storeSlug: string, productId: string) {
  const [product, setProduct] = useState<StorefrontProduct | null | undefined>(() => peekStorefrontProduct(storeSlug, productId));
  useEffect(() => {
    if (product || !productId) return;
    let cancelled = false;
    fetchStorefrontProduct(storeSlug, productId).then((p) => {
      if (!cancelled) setProduct(p);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeSlug, productId]);
  return product;
}

const COLOR = /^(#[0-9a-f]{3,8}|(rgb|hsl)a?\([\d\s.,%/]+\)|[a-z]{3,20})$/i;

function OrderForm({ page, storeSlug }: { page: ImportedPageSettings; storeSlug: string }) {
  const product = useProduct(storeSlug, page.productId);
  const lang = page.htmlAttrs.lang ?? '';
  if (!product) {
    if (product !== null) return null;
    return <p className="p-6 text-center text-sm text-neutral-500">{/^bn/i.test(lang) ? 'এই পণ্যটি এখন পাওয়া যাচ্ছে না।' : 'This product isn’t available right now.'}</p>;
  }
  return <ImportedCheckout storeSlug={storeSlug} product={product} lang={lang} />;
}

/** While a page made as code is on screen, its styles and <html>/<body> attributes rule the document. */
export function usePageOwnsDocument(page: { htmlAttrs: Record<string, string>; bodyAttrs: Record<string, string> } | null | undefined) {
  const on = !!page;
  useEffect(() => {
    if (!page) return;
    const restore = leaveStylesToPage();
    const changed = ([[document.documentElement, page.htmlAttrs], [document.body, page.bodyAttrs]] as const).map(([el, attrs]) => {
      const before = el.getAttribute('class');
      if (el === document.body) el.removeAttribute('class');
      pageAttrs(attrs).forEach(([name, value]) => el.setAttribute(name, value));
      return () => (before === null ? el.removeAttribute('class') : el.setAttribute('class', before));
    });
    const app = document.getElementById('root');
    if (app) app.style.display = 'contents';
    return () => {
      restore();
      changed.forEach((undo) => undo());
      if (app) app.style.display = '';
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);
}

const SLIDE = '@media (prefers-reduced-motion:no-preference){html{scroll-behavior:smooth!important}}';

/** A landing page imported as code, with our order form where the code asks for it. */
export function ImportedPage({ page, storeSlug }: { page: ImportedPageSettings; storeSlug: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [slot, setSlot] = useState<Element | null>(null);
  // On the server's HTML the page is already on screen and its scripts have run.
  const [alreadyRan] = useState(() => typeof document !== 'undefined' && !!document.querySelector('[data-zs-page]'));
  // Asked for during the first render so the server sends the product along.
  peekStorefrontProduct(storeSlug, page.productId);

  usePageOwnsDocument(page);

  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    setSlot(root.querySelector('[data-zetsite-order]'));
    if (alreadyRan || root.dataset.ran) return;
    root.dataset.ran = '1';
    void runScripts(root);
  }, [alreadyRan]);

  const background = COLOR.test(page.buttonColor) ? page.buttonColor : '#171717';
  const color = COLOR.test(page.buttonTextColor) ? page.buttonTextColor : '#ffffff';

  return (
    <>
      {page.stylesheets.map((href) => (
        <link key={href} rel="stylesheet" href={href} />
      ))}
      {/* Room for the form, so the page doesn't jump when it appears; order buttons slide down to it, whatever the page's CSS says. */}
      <style dangerouslySetInnerHTML={{ __html: `[data-zetsite-order]{display:block;min-height:420px}${page.css.replace(/<\/style/gi, '')}\n${SLIDE}` }} />
      <div ref={ref} data-zs-page="" style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: page.html }} />
      {slot ? (
        <InShadow host={slot} css={`.zs-in{--a:${background};--af:${color}}${CHECKOUT_CSS}`}>
          <OrderForm page={page} storeSlug={storeSlug} />
        </InShadow>
      ) : null}
    </>
  );
}
