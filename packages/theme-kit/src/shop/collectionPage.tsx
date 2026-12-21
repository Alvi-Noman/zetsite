import { useEffect, useMemo, useState, type ComponentType } from 'react';
import { fetchStorefrontCollection, peekStorefrontCollection, type StorefrontProduct } from '../api.js';
import { storeHref } from '../cart.js';
import type { CollectionTemplateProps } from '../types.js';
import { ShopCard, toShopItem, type ShopCardLook, type ShopItem } from './card.js';

type Sort = 'featured' | 'price-asc' | 'price-desc' | 'title';

/** Wording of the product list pages, so a theme can put them in Bangla. */
export interface ShopListLabels {
  sort: string;
  featured: string;
  priceLow: string;
  priceHigh: string;
  name: string;
  any: string;
  inStock: string;
  noMatch: string;
  empty: string;
  clear: string;
  missing: string;
  back: string;
  searchTitle: string;
  searchEmpty: string;
}

export const SHOP_LIST_LABELS: ShopListLabels = {
  sort: 'Sort by',
  featured: 'Featured',
  priceLow: 'Price, low to high',
  priceHigh: 'Price, high to low',
  name: 'Name, A to Z',
  any: 'any',
  inStock: 'In stock',
  noMatch: 'Nothing matches those filters',
  empty: 'No products in this collection yet',
  clear: 'Clear filters',
  missing: 'This collection isn’t available',
  back: 'Back to the store',
  searchTitle: 'Search results',
  searchEmpty: 'No products match that search',
};

export interface ShopListOptions {
  look: ShopCardLook;
  /** A theme's own card, instead of ShopCard in `look`. */
  Card?: ComponentType<{ item: ShopItem; storeSlug: string; priority?: boolean }>;
  gridClass?: string;
  titleClass?: string;
  labels?: Partial<ShopListLabels>;
}

export const shopGridClass = (look: ShopCardLook) =>
  `grid grid-cols-2 sm:grid-cols-3 ${look === 'market' ? 'gap-x-3.5 gap-y-8 md:gap-x-5 md:gap-y-10 lg:grid-cols-5' : 'gap-2.5 md:gap-4 lg:grid-cols-4'}`;

const NO_PRODUCTS: StorefrontProduct[] = [];

function arrange(items: ShopItem[], sort: Sort): ShopItem[] {
  if (sort === 'featured') return items;
  if (sort === 'title') return [...items].sort((a, b) => a.title.localeCompare(b.title));
  const direction = sort === 'price-asc' ? 1 : -1;
  return [...items].sort((a, b) => ((a.price ?? 0) - (b.price ?? 0)) * direction);
}

/** Collection page built on ShopCard: option filters, an in-stock switch and sorting. */
export function createShopCollectionPage({ look, Card, gridClass, titleClass, labels }: ShopListOptions) {
  const t = { ...SHOP_LIST_LABELS, ...labels };
  const sorts: { value: Sort; label: string }[] = [
    { value: 'featured', label: t.featured },
    { value: 'price-asc', label: t.priceLow },
    { value: 'price-desc', label: t.priceHigh },
    { value: 'title', label: t.name },
  ];
  return function CollectionPage({ storeSlug, handle }: CollectionTemplateProps) {
    const [data, setData] = useState(() => peekStorefrontCollection(storeSlug, handle));
    const [sort, setSort] = useState<Sort>('featured');
    const [inStock, setInStock] = useState(false);
    const [picked, setPicked] = useState<Record<string, string>>({});

    useEffect(() => {
      let cancelled = false;
      fetchStorefrontCollection(storeSlug, handle).then((r) => !cancelled && setData(r));
      return () => {
        cancelled = true;
      };
    }, [storeSlug, handle]);

    const products = data?.products ?? NO_PRODUCTS;
    const filters = useMemo(() => {
      const byName = new Map<string, Set<string>>();
      for (const p of products) {
        for (const option of p.options ?? []) {
          const values = byName.get(option.name) ?? new Set<string>();
          option.values.forEach((v) => values.add(v));
          byName.set(option.name, values);
        }
      }
      return [...byName].filter(([, values]) => values.size > 1).map(([name, values]) => ({ name, values: [...values] }));
    }, [products]);
    const shown = useMemo(() => {
      const matches = products.filter((p) => Object.entries(picked).every(([name, value]) => !value || p.options?.some((o) => o.name === name && o.values.includes(value))));
      return arrange(
        matches.map(toShopItem).filter((i) => !inStock || !i.soldOut),
        sort,
      );
    }, [products, picked, inStock, sort]);

    if (data === undefined) return <div className="min-h-[70vh]" />;
    if (data === null) {
      return (
        <div className="px-6 py-24 text-center">
          <p className="text-lg font-medium">{t.missing}</p>
          <a href={storeHref('/')} className="mt-3 inline-block text-sm underline">
            {t.back}
          </a>
        </div>
      );
    }

    const control = `h-11 max-w-full border border-black/15 bg-white px-3.5 text-sm font-medium text-neutral-900 ${look === 'market' ? 'rounded-full' : 'rounded-xl'}`;
    return (
      <div className="px-4 pb-16 pt-8 md:px-8 md:pb-24 md:pt-12" style={{ color: 'var(--zs-color-text)' }}>
        <div className="mx-auto max-w-[1320px]">
          <h1 className={titleClass ?? 'leading-[1.05]'} style={titleClass ? undefined : { fontSize: 'clamp(32px, 5vw, 56px)' }}>
            {data.collection.name}
          </h1>
          <div className="mb-7 mt-6 flex flex-wrap items-center gap-2 md:mb-9">
            {filters.map((f) => (
              <select key={f.name} aria-label={f.name} value={picked[f.name] ?? ''} onChange={(e) => setPicked({ ...picked, [f.name]: e.target.value })} className={control}>
                <option value="">{f.name}: {t.any}</option>
                {f.values.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            ))}
            <label className={`${control} flex cursor-pointer items-center gap-2`}>
              <input type="checkbox" checked={inStock} onChange={(e) => setInStock(e.target.checked)} style={{ accentColor: 'var(--zs-color-primary)' }} />
              {t.inStock}
            </label>
            <select aria-label={t.sort} value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={`${control} md:ml-auto`}>
              {sorts.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          {shown.length ? (
            <div className={gridClass ?? shopGridClass(look)}>
              {shown.map((item, i) =>
                Card ? <Card key={item.key} item={item} storeSlug={storeSlug} priority={i < 2} /> : <ShopCard key={item.key} item={item} storeSlug={storeSlug} look={look} priority={i < 2} />,
              )}
            </div>
          ) : (
            <div className="py-16 text-center">
              <p className="font-medium">{products.length ? t.noMatch : t.empty}</p>
              {products.length ? (
                <button
                  type="button"
                  className="mt-2 text-sm underline"
                  onClick={() => {
                    setPicked({});
                    setInStock(false);
                  }}
                >
                  {t.clear}
                </button>
              ) : null}
            </div>
          )}
        </div>
      </div>
    );
  };
}
