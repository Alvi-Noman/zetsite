import { useEffect, useState } from 'react';
import { peekStorefrontSearch, searchStorefrontProducts } from '../api.js';
import { storeHref } from '../cart.js';
import type { SearchTemplateProps } from '../types.js';
import { ShopCard, toShopItem } from './card.js';
import { SHOP_LIST_LABELS, shopGridClass, type ShopListOptions } from './collectionPage.js';

/** Search results. Mount it with the query as `key`, so a new search starts clean. */
export function createShopSearchPage({ look, Card, gridClass, titleClass, labels }: ShopListOptions) {
  const t = { ...SHOP_LIST_LABELS, ...labels };
  return function SearchResults({ storeSlug, query }: SearchTemplateProps) {
    const [products, setProducts] = useState(() => (query ? peekStorefrontSearch(storeSlug, query) : []));

    useEffect(() => {
      if (!query) return;
      let cancelled = false;
      searchStorefrontProducts(storeSlug, query).then((found) => !cancelled && setProducts(found));
      return () => {
        cancelled = true;
      };
    }, [storeSlug, query]);

    return (
      <div className="min-h-[70vh] px-4 pb-16 pt-8 md:px-8 md:pb-24 md:pt-12" style={{ color: 'var(--zs-color-text)' }}>
        <div className="mx-auto max-w-[1320px]">
          <h1 className={titleClass ?? 'text-3xl leading-tight md:text-4xl'}>
            {t.searchTitle}
            {query ? `: “${query}”` : ''}
          </h1>
          {products?.length ? (
            <div className={`mt-6 md:mt-9 ${gridClass ?? shopGridClass(look)}`}>
              {products.map(toShopItem).map((item, i) =>
                Card ? <Card key={item.key} item={item} storeSlug={storeSlug} priority={i < 2} /> : <ShopCard key={item.key} item={item} storeSlug={storeSlug} look={look} priority={i < 2} />,
              )}
            </div>
          ) : products ? (
            <div className="py-16 text-center">
              <p className="font-medium">{t.searchEmpty}</p>
              <a href={storeHref('/')} className="mt-2 inline-block text-sm underline">
                {t.back}
              </a>
            </div>
          ) : null}
        </div>
      </div>
    );
  };
}

/** For themes without a search page of their own. */
export const ShopSearchPage = createShopSearchPage({ look: 'panel' });
