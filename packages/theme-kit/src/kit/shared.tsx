import { useEffect, useState } from 'react';
import { fetchStorefrontCollection, fetchStorefrontProducts, peekProductGrid, type StorefrontProduct } from '../api.js';
import { formatMoney, storeHref } from '../cart.js';
import { exampleProducts } from '../ExampleCards.js';
import type { SettingField } from '../types.js';

/**
 * Shared building blocks for the "section kits": homepage sections that come
 * in several complete design languages. Each storefront theme picks its own
 * language as the default; merchants can switch any section's "Design style".
 */

export type KitStyle = 'minimal' | 'editorial' | 'press' | 'tech' | 'playful' | 'clinical';

export const KIT_STYLE_OPTIONS: { label: string; value: KitStyle }[] = [
  { label: 'Minimal — clean & airy', value: 'minimal' },
  { label: 'Editorial — serif magazine', value: 'editorial' },
  { label: 'Press — news & stories', value: 'press' },
  { label: 'Tech — dark & glowing', value: 'tech' },
  { label: 'Playful — pastel & stickers', value: 'playful' },
  { label: 'Clinical — trust & reviews', value: 'clinical' },
];

export function kitStyleField(defaultStyle: KitStyle): SettingField {
  return {
    key: 'style',
    type: 'select',
    label: 'Design style',
    default: defaultStyle,
    tab: 'style',
    options: KIT_STYLE_OPTIONS,
    help: 'Each theme has its own default; switch to mix looks.',
  };
}

export function resolveStyle(value: unknown, fallback: KitStyle): KitStyle {
  return KIT_STYLE_OPTIONS.some((o) => o.value === value) ? (value as KitStyle) : fallback;
}

/** Brand color helpers (CSS variables set by the theme design layer). */
export const PRIMARY = 'var(--zs-color-primary,#111111)';
export const ACCENT = 'var(--zs-color-accent,#111111)';
export const INK = 'var(--zs-color-text,#111111)';
export const mix = (color: string, pct: number, other = 'white') => `color-mix(in srgb, ${color} ${pct}%, ${other})`;

/** Dark surface used by the "tech" language. */
export const TECH_BG = '#0A0A12';

/** Pastel card colours for the "playful" language, cycled by index. */
export const PASTELS = ['#FDE7C7', '#DDEFD3', '#F9D9E0', '#DCE7FA', '#F3E1FB', '#FFF0B8'];
export const pastel = (i: number) => PASTELS[((i % PASTELS.length) + PASTELS.length) % PASTELS.length];

export function Stars({ rating = 5, size = 14, color = '#F5A524' }: { rating?: number; size?: number; color?: string }) {
  const n = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <span className="inline-flex gap-0.5" aria-label={`${n} out of 5 stars`} style={{ color }}>
      {Array.from({ length: 5 }, (_, i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 20 20" fill={i < n ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={1.4} aria-hidden>
          <path d="M10 1.8l2.5 5.2 5.7.8-4.1 4 1 5.7L10 14.8l-5.1 2.7 1-5.7-4.1-4 5.7-.8z" />
        </svg>
      ))}
    </span>
  );
}

export function CheckIcon({ size = 16, className = '' }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={2.4} className={className} aria-hidden>
      <path d="M4 10.5l4 4 8-9" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function ArrowIcon({ size = 16, dir = 'right' }: { size?: number; dir?: 'left' | 'right' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden style={dir === 'left' ? { transform: 'scaleX(-1)' } : undefined}>
      <path d="M3 10h13M11 5l5 5-5 5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Products

export interface KitCard {
  key: string;
  href: string;
  title: string;
  image?: string;
  secondaryImage?: string;
  price: string | null;
  compareAt: string | null;
  /** Whole-percent discount when on sale. */
  discount: number | null;
  soldOut: boolean;
  /** Demo/social-proof rating shown by review-forward styles. */
  rating: number;
  reviews: number;
  /** Real store product (false = example card). */
  real: boolean;
}

function pseudoReviews(seed: string): number {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return 40 + (h % 460);
}

export function productToCard(p: StorefrontProduct, showSecondaryImage: boolean, showSoldOutBadge: boolean): KitCard {
  const onSale = p.compareAtPrice != null && p.price != null && Number(p.compareAtPrice) > Number(p.price);
  return {
    key: p.id,
    href: storeHref(`/products/${p.handle}`),
    title: p.title,
    image: p.media?.[0]?.url,
    secondaryImage: showSecondaryImage ? p.media?.[1]?.url : undefined,
    price: p.price != null ? formatMoney(p.price) : null,
    compareAt: onSale ? formatMoney(p.compareAtPrice!) : null,
    discount: onSale ? Math.round((1 - Number(p.price) / Number(p.compareAtPrice)) * 100) : null,
    soldOut: showSoldOutBadge && p.variants.length > 0 && p.variants.every((v) => v.available <= 0),
    rating: 5,
    reviews: pseudoReviews(p.id),
    real: true,
  };
}

const num = (s: string) => Number(s.replace(/[^0-9.]/g, ''));

export function exampleCards(count: number, labelled: boolean, showSecondaryImage: boolean): KitCard[] {
  return exampleProducts(count, labelled).map((p, i) => ({
    key: `example-${i}`,
    href: '#',
    title: p.title,
    image: p.image,
    secondaryImage: showSecondaryImage ? p.secondaryImage : undefined,
    price: p.price,
    compareAt: p.compareAt ?? null,
    discount: p.compareAt ? Math.round((1 - num(p.price) / num(p.compareAt)) * 100) : null,
    soldOut: false,
    rating: i % 3 === 2 ? 4 : 5,
    reviews: 120 + i * 37,
    real: false,
  }));
}

/** Loads a collection's (or the whole store's) products for a product grid. */
export function useStoreProducts(storeSlug: string, collectionHandle: string | undefined, limit: number) {
  const [products, setProducts] = useState<StorefrontProduct[]>(() => peekProductGrid(storeSlug, collectionHandle, limit).products);
  const [collectionName, setCollectionName] = useState<string | null>(() => peekProductGrid(storeSlug, collectionHandle, limit).collectionName);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (collectionHandle) {
        const result = await fetchStorefrontCollection(storeSlug, collectionHandle, limit || 8);
        if (cancelled) return;
        setProducts((result?.products ?? []).slice(0, limit || 8));
        setCollectionName(result?.collection.name ?? null);
      } else {
        const result = await fetchStorefrontProducts(storeSlug, limit || 8);
        if (cancelled) return;
        setProducts(result.slice(0, limit || 8));
        setCollectionName(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [storeSlug, collectionHandle, limit]);
  return { products, collectionName };
}

/** Cycles through slides/quotes with optional autoplay. */
export function useRotator(count: number, intervalMs: number, autoplay: boolean, paused: boolean) {
  const [index, setIndex] = useState(0);
  const running = autoplay && count > 1 && !paused;
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % count), intervalMs);
    return () => clearInterval(t);
  }, [running, count, intervalMs, index]);
  const safe = count ? Math.min(index, count - 1) : 0;
  return { index: safe, setIndex: (i: number) => setIndex(((i % count) + count) % count), running };
}

export const pad2 = (n: number) => String(n).padStart(2, '0');
