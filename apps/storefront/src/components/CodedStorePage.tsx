import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  addToCart,
  codedExtrasCss,
  codedNeeds,
  currentSearch,
  fetchStorefrontCollection,
  fetchStorefrontCollections,
  fetchStorefrontProduct,
  fetchStorefrontProducts,
  onSale,
  openCart,
  peekStorefrontCollection,
  peekStorefrontCollections,
  peekStorefrontProduct,
  peekStorefrontProducts,
  productPrice,
  simpleStock,
  storeHref,
  useCart,
  type CodedData,
  type StorefrontCollection,
  type StorefrontCollectionPage,
  type StorefrontProduct,
} from '@zetsite/theme-kit';
import type { CodedPagePayload } from '@zetsite/shared';
import { fetchCodedPage, peekCodedPage } from '../lib/api';
import { fillCodedHtml } from '../lib/codedHtml';
import { runScripts, usePageOwnsDocument } from './ImportedPage';
import { InShadow } from './Isolated';
import { BUY_BOX_CSS, CodedBuyBox } from './CodedBuyBox';
import { useStoreShell } from './StoreLayout';

// A page of the store's coded theme (see CodedTheme in @zetsite/shared): the
// theme's header, the page's template and its footer, filled with the store's
// data. The buy box, cart and checkout are the store's own.

export type CodedPageKind = 'home' | 'product' | 'collection' | 'cart';

/** Products the "sale" list picks from. */
const SALE_POOL = 48;
/** Products a collection page loads when its template has no "this-collection" list. */
const PAGE_COLLECTION_LIMIT = 48;
const COLOR = /^#[0-9a-f]{3,8}$/i;

interface Source {
  key: string;
  peek: () => unknown;
  fetch: () => Promise<unknown>;
}

function sourcesFor(storeSlug: string, payload: CodedPagePayload, page: CodedPageKind, handle: string, pageNumber: number): Source[] {
  const needs = codedNeeds(payload.header, payload.html, payload.footer);
  const sources: Source[] = [];
  const newest = (limit: number) => ({ key: `newest:${limit}`, peek: () => peekStorefrontProducts(storeSlug, limit), fetch: () => fetchStorefrontProducts(storeSlug, limit) });
  if (page === 'product') sources.push({ key: 'product', peek: () => peekStorefrontProduct(storeSlug, handle), fetch: () => fetchStorefrontProduct(storeSlug, handle) });
  if (page === 'collection') {
    // One page holds what the theme's list shows, so no product falls between two pages.
    const size = needs.lists.find((l) => l.key === 'this-collection')?.limit ?? PAGE_COLLECTION_LIMIT;
    sources.push({ key: 'collection', peek: () => peekStorefrontCollection(storeSlug, handle, size, pageNumber), fetch: () => fetchStorefrontCollection(storeSlug, handle, size, pageNumber) });
  }
  if (needs.collections) sources.push({ key: 'collections', peek: () => peekStorefrontCollections(storeSlug), fetch: () => fetchStorefrontCollections(storeSlug) });
  for (const { key, limit } of needs.lists) {
    // One more than is shown tells whether "See all" is needed.
    if (key === 'newest') sources.push({ ...newest(limit + 1), key: `list:${key}` });
    else if (key === 'sale') sources.push({ ...newest(SALE_POOL), key: `list:${key}` });
    else if (key === 'related') sources.push({ ...newest(limit + 1), key: `list:${key}` });
    else if (key.startsWith('collection:')) {
      const h = key.slice('collection:'.length).trim();
      sources.push({
        key: `list:${key}`,
        peek: () => {
          const found = peekStorefrontCollection(storeSlug, h, limit + 1);
          return found === undefined ? undefined : (found?.products ?? []);
        },
        fetch: () => fetchStorefrontCollection(storeSlug, h, limit + 1).then((r) => r?.products ?? []),
      });
    }
  }
  return sources;
}

function useCodedPayload(storeSlug: string, page: CodedPageKind) {
  const [payload, setPayload] = useState(() => peekCodedPage(storeSlug, page));
  useEffect(() => {
    if (payload !== undefined) return;
    let cancelled = false;
    fetchCodedPage(storeSlug, page).then((p) => !cancelled && setPayload(p));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeSlug, page]);
  return payload;
}

const NOT_FOUND = {
  product: ['এই পণ্যটি এখন পাওয়া যাচ্ছে না।', 'This product isn’t available right now.'],
  collection: ['এই ক্যাটাগরিটি পাওয়া যায়নি।', 'This collection wasn’t found.'],
};

export function CodedStorePage({ storeSlug, page, handle = '', children }: { storeSlug: string; page: CodedPageKind; handle?: string; children?: ReactNode }) {
  const payload = useCodedPayload(storeSlug, page);
  const shell = useStoreShell();
  const pageNumber = Math.max(1, Math.floor(Number(new URLSearchParams(currentSearch()).get('page'))) || 1);
  const sources = useMemo(() => (payload ? sourcesFor(storeSlug, payload, page, handle, pageNumber) : []), [storeSlug, payload, page, handle, pageNumber]);
  // The server's data is only there until the browser takes over, so what is read from it is kept.
  const [fetched, setFetched] = useState<Record<string, unknown>>({});
  const peeked = useRef<Record<string, unknown>>({});
  const valueOf = (s: Source) => {
    if (s.key in fetched) return fetched[s.key];
    if (!(s.key in peeked.current)) {
      const value = s.peek();
      if (value !== undefined) peeked.current[s.key] = value;
    }
    return peeked.current[s.key];
  };
  const values = Object.fromEntries(sources.map((s) => [s.key, valueOf(s)]));
  const ready = !!payload && sources.every((s) => values[s.key] !== undefined);

  useEffect(() => {
    let cancelled = false;
    for (const s of sources) {
      if (valueOf(s) !== undefined) continue;
      s.fetch().then((v) => !cancelled && setFetched((all) => ({ ...all, [s.key]: v ?? null })));
    }
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sources]);

  const product = (values.product as StorefrontProduct | null | undefined) ?? null;
  const pageCollection = values.collection as StorefrontCollectionPage | null | undefined;
  const bangla = /^bn/i.test(payload?.htmlAttrs.lang ?? '');

  const html = useMemo(() => {
    if (!ready || !payload) return '';
    const lists: CodedData['lists'] = {};
    for (const [key, value] of Object.entries(values)) if (key.startsWith('list:')) lists[key.slice(5)] = (value as StorefrontProduct[] | null) ?? [];
    if (lists.sale) lists.sale = onSale(lists.sale);
    if (pageCollection) lists['this-collection'] = pageCollection.products;
    const collection = pageCollection?.collection ?? null;
    const data: CodedData = {
      storeName: shell?.storeName ?? '',
      lists,
      collections: (values.collections as StorefrontCollection[] | null) ?? [],
      product: page === 'product' ? product : null,
      collection: page !== 'collection' ? null : bangla && collection?.id === 'all' ? { ...collection, name: 'সব পণ্য' } : collection,
      href: storeHref,
      seeAll: page === 'home',
      pages: page === 'collection' ? { page: pageCollection?.page ?? 1, pages: pageCollection?.pages ?? 1 } : undefined,
      bangla,
    };
    const fill = (part: string) => fillCodedHtml(part, data);
    let main: string;
    if (page === 'cart') main = '<main data-zs-cart-slot style="display:block;min-height:60vh"></main>';
    else if ((page === 'product' && !product) || (page === 'collection' && !pageCollection)) {
      const words = NOT_FOUND[page][bangla ? 0 : 1];
      main = `<main style="padding:96px 16px;text-align:center"><p>${words}</p><p style="margin-top:12px"><a href="${storeHref('/')}">${bangla ? 'হোমে ফিরে যান' : 'Back to the homepage'}</a></p></main>`;
    } else main = fill(payload.html);
    return fill(payload.header) + main + fill(payload.footer) + payload.scripts;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, payload, fetched, shell?.storeName]);

  usePageOwnsDocument(payload);
  const ref = useRef<HTMLDivElement>(null);
  // On the server's HTML the page is already on screen and its scripts have run.
  const [alreadyRan] = useState(() => typeof document !== 'undefined' && !!document.querySelector('[data-zs-page]'));
  const [slots, setSlots] = useState<{ buy: Element | null; cart: Element | null }>({ buy: null, cart: null });

  useEffect(() => {
    const root = ref.current;
    if (!root || !html) return;
    setSlots({ buy: root.querySelector('[data-zs-buy]'), cart: root.querySelector('[data-zs-cart-slot]') });
    if (alreadyRan || root.dataset.ran === html.length.toString()) return;
    root.dataset.ran = html.length.toString();
    void runScripts(root);
  }, [html, alreadyRan]);

  // The theme's own buttons: add to cart, and the cart icon opens the cart.
  const known = useRef<Record<string, StorefrontProduct>>({});
  known.current = Object.fromEntries(
    [...Object.values(values).flatMap((v) => (Array.isArray(v) ? v : [])), ...(pageCollection?.products ?? []), ...(product ? [product] : [])]
      .filter((p): p is StorefrontProduct => !!p && typeof p === 'object' && 'handle' in p)
      .map((p) => [p.handle, p]),
  );
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const click = (e: MouseEvent) => {
      const target = e.target as Element;
      if (target.closest?.('[data-zs="cart-link"]')) {
        e.preventDefault();
        openCart();
        return;
      }
      const button = target.closest?.('[data-zs-add]');
      if (!button) return;
      e.preventDefault();
      const p = known.current[button.getAttribute('data-zs-add') ?? ''];
      if (!p) return;
      // A product with options is chosen on its own page.
      if (p.variants.length > 1) {
        window.location.href = storeHref(`/products/${p.handle}`);
        return;
      }
      const variant = p.variants[0];
      addToCart(storeSlug, {
        productId: p.id,
        handle: p.handle,
        title: p.title,
        image: variant?.image ?? p.media?.[0]?.url ?? null,
        variantIndex: variant ? 0 : null,
        variantLabel: variant?.label ?? null,
        unitPrice: productPrice(p),
        compareAtPrice: p.compareAtPrice ?? null,
        quantity: 1,
        maxQuantity: variant ? variant.available : simpleStock(p),
      });
    };
    root.addEventListener('click', click);
    return () => root.removeEventListener('click', click);
  }, [storeSlug]);

  const { count, ready: cartReady } = useCart(storeSlug);
  useEffect(() => {
    if (!cartReady) return;
    ref.current?.querySelectorAll('[data-zs="cart-count"]').forEach((el) => {
      el.textContent = String(count);
      el.toggleAttribute('data-zs-empty', count === 0);
    });
  }, [count, cartReady, html]);

  if (!payload) return null;
  const background = COLOR.test(payload.buttonColor) ? payload.buttonColor : '#171717';
  const color = COLOR.test(payload.buttonTextColor) ? payload.buttonTextColor : '#ffffff';

  return (
    <>
      {payload.stylesheets.map((href) => (
        <link key={href} rel="stylesheet" href={href} />
      ))}
      <style dangerouslySetInnerHTML={{ __html: `[data-zs-buy]{display:block;min-height:200px}${codedExtrasCss(background, color)}${payload.css.replace(/<\/style/gi, '')}` }} />
      <div ref={ref} data-zs-page="" style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: html }} />
      {slots.buy && product ? (
        <InShadow host={slots.buy} css={`.zs-in{--a:${background};--af:${color}}${BUY_BOX_CSS}`}>
          <CodedBuyBox storeSlug={storeSlug} product={product} bangla={bangla} />
        </InShadow>
      ) : null}
      {slots.cart && children ? <InShadow host={slots.cart}>{children}</InShadow> : null}
    </>
  );
}
