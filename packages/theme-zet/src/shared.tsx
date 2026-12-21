import { useEffect, useState, type ReactNode } from 'react';
import {
  demoImage,
  Editable,
  fetchStorefrontCollection,
  fetchStorefrontCollections,
  fetchStorefrontProducts,
  peekStorefrontCollection,
  peekStorefrontCollections,
  peekStorefrontProducts,
  storeHref,
  type SectionComponentProps,
  type ShopSample,
  type StorefrontCollection,
  type StorefrontProduct,
} from '@zetsite/theme-kit';

/** Example categories and products for the admin's previews. Empty on live stores. */
export interface ZetDemo {
  categories: { name: string; photo: string }[];
  samples: ShopSample[];
}

/** Quiet band behind every other section: a breath of the theme's own colour. */
export const TINT = 'color-mix(in srgb, var(--zs-color-primary) 6%, #ffffff)';
export const LINE = 'color-mix(in srgb, var(--zs-color-text) 14%, transparent)';
export const FILL = { backgroundColor: 'var(--zs-color-primary)', color: '#ffffff' };
export const HIGHLIGHT = { backgroundColor: 'var(--zs-color-accent)', color: '#141414' };

type Change = ((key: string, value: string) => void) | undefined;

export function Shell({ background, children, className = 'py-7 md:py-10' }: { background?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`px-4 md:px-6 ${className}`} style={{ backgroundColor: background || undefined, color: 'var(--zs-color-text)' }}>
      <div className="mx-auto max-w-[1280px]">{children}</div>
    </section>
  );
}

/** Section title. Line height leaves room for Bangla vowel signs above and below the line. */
export function Title({ heading, text, onFieldChange, center, children }: { heading?: string; text?: string; onFieldChange?: Change; center?: boolean; children?: ReactNode }) {
  if (!heading && !text && !children) return null;
  return (
    <div className={`zet-title mb-4 flex gap-4 md:mb-6 ${center ? 'flex-col items-center text-center' : 'items-end justify-between'}`}>
      <div className="min-w-0 max-w-2xl">
        {heading ? <Editable as="h2" fieldKey="heading" value={heading} onFieldChange={onFieldChange} className="text-[21px] leading-[1.35] md:text-[28px]" /> : null}
        {text ? <Editable as="p" fieldKey="text" value={text} onFieldChange={onFieldChange} className="mt-1 text-[15px] leading-relaxed opacity-75" /> : null}
      </div>
      {children}
    </div>
  );
}

/** The store's collections that have products; undefined while loading. */
export function useCollections(storeSlug: string, wanted = true): StorefrontCollection[] | undefined {
  const [all, setAll] = useState(() => (wanted ? peekStorefrontCollections(storeSlug) : undefined));
  useEffect(() => {
    if (!wanted) return;
    let cancelled = false;
    fetchStorefrontCollections(storeSlug).then((c) => !cancelled && setAll(c));
    return () => {
      cancelled = true;
    };
  }, [storeSlug, wanted]);
  return all?.filter((c) => c.productCount !== 0);
}

export interface Category {
  key: string;
  name: string;
  image?: string;
  href: string;
}

const demoCategories = (demo: ZetDemo): Category[] => demo.categories.map((c) => ({ key: c.name, name: c.name, image: demoImage(c.photo, 400, 400), href: '#' }));

/** The store's categories, or the examples when a preview has none to show. */
export function useCategories(storeSlug: string, demo: ZetDemo, previewing: boolean, wanted = true): { items: Category[]; examples: boolean } {
  const collections = useCollections(storeSlug, wanted);
  if (collections?.length) {
    return { items: collections.map((c) => ({ key: c.id, name: c.name, image: c.image ?? undefined, href: storeHref(`/collections/${c.handle}`) })), examples: false };
  }
  return previewing && wanted ? { items: demoCategories(demo), examples: true } : { items: [], examples: false };
}

const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** Where a shortcut leads: its own link, else the collection with the same name, else the homepage. */
export function shortcutHref(url: string | undefined, label: string, collections: StorefrontCollection[] | undefined): string {
  if (url && url !== '/') return url.startsWith('/') ? storeHref(url) : url;
  const match = collections?.find((c) => sameName(c.name, label));
  return storeHref(match ? `/collections/${match.handle}` : '/');
}

export interface ProductSource {
  collectionHandle?: string;
  /** 'newest', or 'c1', 'c2'... for the store's first, second... collection. */
  source?: string;
}

interface LoadedRow {
  handle: string;
  name: string;
  products: StorefrontProduct[] | undefined;
}

/** Products for a row. `products` is undefined while loading; `name` is the collection's name. */
export function useRowProducts(storeSlug: string, { collectionHandle, source }: ProductSource, limit: number) {
  const nth = collectionHandle ? 0 : Number(/^c(\d+)$/.exec(source ?? '')?.[1] ?? 0);
  const collections = useCollections(storeSlug, nth > 0);
  const automatic = nth ? collections?.[nth - 1] : undefined;
  const handle = collectionHandle || automatic?.handle || '';
  const ready = !nth || !!automatic;
  const [loaded, setLoaded] = useState<LoadedRow>({ handle: '', name: '', products: undefined });

  // What the server sent with the page, read during render so both sides match.
  let embedded: LoadedRow | undefined;
  if (ready && !loaded.products) {
    if (handle) {
      const found = peekStorefrontCollection(storeSlug, handle, limit);
      if (found !== undefined) embedded = { handle, name: found?.collection.name ?? '', products: found?.products ?? [] };
    } else {
      const products = peekStorefrontProducts(storeSlug, limit);
      if (products) embedded = { handle, name: '', products };
    }
  }

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    if (embedded) setLoaded(embedded);
    const request = handle
      ? fetchStorefrontCollection(storeSlug, handle, limit).then((r) => ({ name: r?.collection.name ?? '', products: r?.products ?? [] }))
      : fetchStorefrontProducts(storeSlug, limit).then((products) => ({ name: '', products }));
    request.then((r) => !cancelled && setLoaded({ handle, ...r }));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeSlug, handle, limit, ready]);

  const row = embedded ?? loaded;
  const noSuchCollection = nth > 0 && !!collections && !automatic;
  return {
    handle,
    name: automatic?.name ?? row.name,
    products: noSuchCollection ? [] : row.handle === handle ? row.products?.slice(0, limit) : undefined,
  };
}

export const isPreview = (p: Pick<SectionComponentProps, 'onFieldChange' | 'demo'>) => !!p.onFieldChange || !!p.demo;

export function ExampleNote({ children }: { children: string }) {
  return <p className="mb-4 text-[13px] opacity-70">{children}</p>;
}

/** A dialable number, or null for an empty field or the "01XXXXXXXXX" placeholder. */
export function phoneDigits(value: string | undefined): string | null {
  if (!value || /x/i.test(value)) return null;
  const digits = value.replace(/[০-৯]/g, (d) => String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/\D/g, '');
  return digits.length >= 8 ? digits : null;
}
