import { useEffect, useRef, useState } from 'react';
import { fetchStorefrontCollection, fetchStorefrontCollections, fetchStorefrontProducts, peekProductGrid, peekStorefrontCollections, type StorefrontProduct } from '../api.js';
import { storeHref } from '../cart.js';
import type { SectionComponentProps, SectionDefinition, SettingField } from '../types.js';
import { ShopCard, sampleItem, toShopItem, type ShopCardLook, type ShopSample } from './card.js';
import { defaultsOf, shopColorFields, shopTitleFields, ShopShell, ShopTitle } from './shared.js';

/**
 * One product grid with a tab per collection, so shoppers browse the whole
 * catalogue without leaving the page. A tab loads when it's pointed at, before
 * the click, so switching feels instant.
 */

interface ProductTabsSettings {
  heading: string;
  text: string;
  allLabel: string;
  tabs: { collection?: string; label?: string }[];
  limit: number;
  columns: number;
  backgroundColor: string;
  textColor: string;
}

interface Tab {
  /** Collection handle; empty for every product. */
  handle: string;
  label: string;
}

const MAX_AUTO_TABS = 5;

function useTabs(storeSlug: string, settings: ProductTabsSettings): Tab[] {
  const picked = (settings.tabs ?? []).filter((t) => t.collection);
  const [collections, setCollections] = useState(() => peekStorefrontCollections(storeSlug) ?? []);
  useEffect(() => {
    let cancelled = false;
    fetchStorefrontCollections(storeSlug).then((c) => !cancelled && setCollections(c));
    return () => {
      cancelled = true;
    };
  }, [storeSlug]);
  const tabs = picked.length
    ? picked.map((t) => ({ handle: t.collection!, label: t.label || collections.find((c) => c.handle === t.collection)?.name || t.collection! }))
    : collections
        .filter((c) => c.productCount !== 0)
        .slice(0, MAX_AUTO_TABS)
        .map((c) => ({ handle: c.handle, label: c.name }));
  return settings.allLabel || !tabs.length ? [{ handle: '', label: settings.allLabel || 'All' }, ...tabs] : tabs;
}

export function createProductTabs({ look, heading, text, samples }: { look: ShopCardLook; heading: string; text: string; samples: ShopSample[] }): SectionDefinition {
  const fields: SettingField[] = [
    ...shopTitleFields(heading, text),
    { key: 'allLabel', type: 'text', label: 'First tab (all products)', default: 'All', tab: 'content', help: 'Leave empty to show only your collections.' },
    {
      key: 'tabs',
      type: 'repeater',
      label: 'Collections to show as tabs',
      default: [],
      tab: 'content',
      help: 'Leave empty to use your first five collections.',
      itemFields: [
        { key: 'collection', type: 'collection', label: 'Collection' },
        { key: 'label', type: 'text', label: 'Tab name (optional)' },
      ],
      itemDefault: { collection: '', label: '' },
    },
    { key: 'limit', type: 'number', label: 'Products per tab', default: look === 'market' ? 10 : 8, min: 2, max: 24, unit: '', tab: 'content' },
    { key: 'columns', type: 'number', label: 'Columns on desktop', default: look === 'market' ? 5 : 4, min: 2, max: 6, unit: '', tab: 'style' },
    ...shopColorFields(),
  ];

  function ProductTabs({ settings, storeSlug, onFieldChange, demo, priority }: SectionComponentProps<ProductTabsSettings>) {
    const limit = Number(settings.limit) || 8;
    const tabs = useTabs(storeSlug, settings);
    const [active, setActive] = useState<string | null>(null);
    const current = tabs.find((t) => t.handle === active) ?? tabs[0];
    const [loaded, setLoaded] = useState<Record<string, StorefrontProduct[]>>(() => {
      const first = peekProductGrid(storeSlug, current.handle, limit).products;
      return first.length ? { [current.handle]: first } : {};
    });
    const requested = useRef(new Set<string>());

    function load(handle: string) {
      const id = `${storeSlug}:${handle}:${limit}`;
      if (requested.current.has(id)) return;
      requested.current.add(id);
      const result = handle ? fetchStorefrontCollection(storeSlug, handle, limit).then((r) => r?.products ?? []) : fetchStorefrontProducts(storeSlug, limit);
      result.then((products) => setLoaded((all) => ({ ...all, [handle]: products.slice(0, limit) })));
    }
    useEffect(() => load(current.handle), [storeSlug, current.handle, limit]);

    // Until a new tab's products arrive the previous ones stay up: no blank flash.
    const [lastShown, setLastShown] = useState(current.handle);
    useEffect(() => {
      if (loaded[current.handle]) setLastShown(current.handle);
    }, [loaded, current.handle]);
    const products = loaded[current.handle] ?? loaded[lastShown] ?? [];

    const previewing = !!onFieldChange || !!demo;
    const storeIsEmpty = !Object.values(loaded).some((list) => list.length);
    const useSamples = previewing && storeIsEmpty;
    const [sampleTab, setSampleTab] = useState('All');
    if (storeIsEmpty && !previewing) return null;

    const groups = ['All', ...new Set(samples.map((s) => s.group))];
    const items = useSamples ? samples.filter((s) => sampleTab === 'All' || s.group === sampleTab).slice(0, limit).map(sampleItem) : products.map(toShopItem);
    const shownTabs = useSamples
      ? groups.map((g) => ({ id: g, label: g, selected: g === sampleTab, pick: () => setSampleTab(g), warm: undefined }))
      : tabs.map((t) => ({ id: t.handle, label: t.label, selected: t === current, pick: () => setActive(t.handle), warm: () => load(t.handle) }));
    const columns = Math.max(2, Math.min(6, Number(settings.columns) || 4));
    const quietTab = look === 'market' ? 'color-mix(in srgb, var(--zs-color-primary) 9%, transparent)' : '#ffffff';

    return (
      <ShopShell settings={settings}>
        <ShopTitle heading={settings.heading} text={settings.text} onFieldChange={onFieldChange}>
          {shownTabs.length > 1 ? (
            <div role="tablist" aria-label="Collections" className="-mx-4 flex shrink-0 gap-2 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:max-w-[60%] md:flex-wrap md:justify-end md:overflow-visible md:px-0">
              {shownTabs.map((t) => (
                <button
                  key={t.id || 'all'}
                  type="button"
                  role="tab"
                  aria-selected={t.selected}
                  onClick={t.pick}
                  onPointerEnter={t.warm}
                  className={`h-10 shrink-0 whitespace-nowrap px-4 text-sm font-semibold ${look === 'market' ? 'rounded-full' : 'rounded-xl'}`}
                  style={t.selected ? { backgroundColor: 'var(--zs-color-primary)', color: '#ffffff' } : { backgroundColor: quietTab }}
                >
                  {t.label}
                </button>
              ))}
            </div>
          ) : null}
        </ShopTitle>
        {useSamples && !demo ? <p className="mb-5 text-[13px] opacity-60">Example products. Yours appear here as soon as you add them.</p> : null}
        {items.length ? (
          <div
            className={`grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-[repeat(var(--cols),minmax(0,1fr))] ${look === 'market' ? 'gap-x-3.5 gap-y-8 md:gap-x-5 md:gap-y-10' : 'gap-2.5 md:gap-4'}`}
            style={{ ['--cols' as string]: columns }}
          >
            {items.map((item, i) => (
              <ShopCard key={item.key} item={item} storeSlug={storeSlug} look={look} priority={priority && i < 2} />
            ))}
          </div>
        ) : (
          <p className="py-10 text-center text-sm opacity-60">Nothing here right now.</p>
        )}
        {!useSamples && current.handle && products.length >= limit ? (
          <div className="mt-8 flex justify-center">
            <a href={storeHref(`/collections/${current.handle}`)} className="zs-btn inline-flex h-12 items-center border border-current px-7 text-sm font-semibold">
              See all {current.label}
            </a>
          </div>
        ) : null}
      </ShopShell>
    );
  }

  return {
    schema: { type: 'productTabs', label: 'Product tabs', fields, defaultSettings: defaultsOf(fields) },
    Component: ProductTabs,
  };
}
