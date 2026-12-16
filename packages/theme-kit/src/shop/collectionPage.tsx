import { useEffect, useMemo, useState } from 'react';
import { fetchStorefrontCollection, peekStorefrontCollection, type StorefrontProduct } from '../api.js';
import { storeHref } from '../cart.js';
import type { CollectionTemplateProps } from '../types.js';
import { ShopCard, toShopItem, type ShopCardLook, type ShopItem } from './card.js';

type Sort = 'featured' | 'price-asc' | 'price-desc' | 'title';

const SORTS: { value: Sort; label: string }[] = [
  { value: 'featured', label: 'Featured' },
  { value: 'price-asc', label: 'Price, low to high' },
  { value: 'price-desc', label: 'Price, high to low' },
  { value: 'title', label: 'Name, A to Z' },
];

const NO_PRODUCTS: StorefrontProduct[] = [];

function arrange(items: ShopItem[], sort: Sort): ShopItem[] {
  if (sort === 'featured') return items;
  if (sort === 'title') return [...items].sort((a, b) => a.title.localeCompare(b.title));
  const direction = sort === 'price-asc' ? 1 : -1;
  return [...items].sort((a, b) => ((a.price ?? 0) - (b.price ?? 0)) * direction);
}

/** Collection page built on ShopCard: option filters, an in-stock switch and sorting. */
export function createShopCollectionPage({ look }: { look: ShopCardLook }) {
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
          <p className="text-lg font-medium">This collection isn’t available</p>
          <a href={storeHref('/')} className="mt-3 inline-block text-sm underline">
            Back to the store
          </a>
        </div>
      );
    }

    const control = `h-11 max-w-full border border-black/15 bg-white px-3.5 text-sm font-medium text-neutral-900 ${look === 'market' ? 'rounded-full' : 'rounded-xl'}`;
    return (
      <div className="px-4 pb-16 pt-8 md:px-8 md:pb-24 md:pt-12" style={{ color: 'var(--zs-color-text)' }}>
        <div className="mx-auto max-w-[1320px]">
          <h1 className="leading-[1.05]" style={{ fontSize: 'clamp(32px, 5vw, 56px)' }}>
            {data.collection.name}
          </h1>
          <div className="mb-7 mt-6 flex flex-wrap items-center gap-2 md:mb-9">
            {filters.map((f) => (
              <select key={f.name} aria-label={f.name} value={picked[f.name] ?? ''} onChange={(e) => setPicked({ ...picked, [f.name]: e.target.value })} className={control}>
                <option value="">{f.name}: any</option>
                {f.values.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
            ))}
            <label className={`${control} flex cursor-pointer items-center gap-2`}>
              <input type="checkbox" checked={inStock} onChange={(e) => setInStock(e.target.checked)} style={{ accentColor: 'var(--zs-color-primary)' }} />
              In stock
            </label>
            <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className={`${control} md:ml-auto`}>
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
          {shown.length ? (
            <div className={`grid grid-cols-2 sm:grid-cols-3 ${look === 'market' ? 'gap-x-3.5 gap-y-8 md:gap-x-5 md:gap-y-10 lg:grid-cols-5' : 'gap-2.5 md:gap-4 lg:grid-cols-4'}`}>
              {shown.map((item, i) => (
                <ShopCard key={item.key} item={item} storeSlug={storeSlug} look={look} priority={i < 2} />
              ))}
            </div>
          ) : (
            <div className="py-16 text-center">
              <p className="font-medium">{products.length ? 'Nothing matches those filters' : 'No products in this collection yet'}</p>
              {products.length ? (
                <button
                  type="button"
                  className="mt-2 text-sm underline"
                  onClick={() => {
                    setPicked({});
                    setInStock(false);
                  }}
                >
                  Clear filters
                </button>
              ) : null}
            </div>
          )}
        </div>
      </div>
    );
  };
}
