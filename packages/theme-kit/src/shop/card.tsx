import type { StorefrontProduct } from '../api.js';
import { addToCart, formatMoney, storeHref, useCart } from '../cart.js';
import { demoImage } from '../defaultHomepage.js';
import { ResponsiveImage } from '../ResponsiveImage.js';

/**
 * Product cards that sell from the grid: the shopper adds to the cart without
 * opening the product page. Two looks:
 *   market — grocery style: round "+" that becomes a − 2 + stepper
 *   panel  — electronics style: white panel, spec chips, full-width button
 */

export type ShopCardLook = 'market' | 'panel';

export interface ShopItem {
  key: string;
  href: string;
  title: string;
  image?: string;
  price: number | null;
  compareAt: number | null;
  soldOut: boolean;
  /** Short facts next to the title: the product's option values. */
  chips: string[];
  /** Missing on example cards. */
  product?: StorefrontProduct;
}

/** An example product for the builder and theme previews; shoppers never see these. */
export interface ShopSample {
  /** Tab the example sits under. */
  group: string;
  title: string;
  /** Unsplash photo id. */
  photo: string;
  price: number;
  compareAt?: number;
  chips: string[];
}

export function toShopItem(p: StorefrontProduct): ShopItem {
  const price = p.variants[0]?.price ?? p.price ?? null;
  return {
    key: p.id,
    href: storeHref(`/products/${p.handle}`),
    title: p.title,
    image: p.media?.[0]?.url,
    price,
    compareAt: p.compareAtPrice != null && price != null && p.compareAtPrice > price ? p.compareAtPrice : null,
    soldOut: p.variants.length > 0 && p.variants.every((v) => v.available <= 0),
    chips: (p.options ?? []).flatMap((o) => o.values).slice(0, 4),
    product: p,
  };
}

export function sampleItem(s: ShopSample): ShopItem {
  return { key: s.title, href: '#', title: s.title, image: demoImage(s.photo, 600, 600), price: s.price, compareAt: s.compareAt ?? null, soldOut: false, chips: s.chips };
}

const CARD_SIZES = '(max-width: 767px) 46vw, (max-width: 1023px) 30vw, 310px';

/** Adds straight from the card when there's nothing to choose; otherwise the card links to the product page. */
export function useQuickAdd(storeSlug: string, item: ShopItem) {
  const { lines, setQuantity } = useCart(storeSlug);
  const p = item.product;
  const variant = p?.variants[0];
  const variantIndex = variant ? 0 : null;
  const line = p ? lines.find((l) => l.productId === p.id && l.variantIndex === variantIndex) : undefined;
  return {
    needsChoice: !!p && p.variants.length > 1,
    quantity: line?.quantity ?? 0,
    max: line?.maxQuantity ?? null,
    add(open: boolean) {
      if (!p || item.price == null) return;
      addToCart(
        storeSlug,
        {
          productId: p.id,
          handle: p.handle,
          title: p.title,
          image: variant?.image ?? item.image ?? null,
          variantIndex,
          variantLabel: variant?.label ?? null,
          unitPrice: item.price,
          compareAtPrice: item.compareAt,
          quantity: 1,
          maxQuantity: variant ? variant.available : null,
        },
        { open },
      );
    },
    change(by: number) {
      if (line) setQuantity(line.key, line.quantity + by);
    },
  };
}

function Sign({ plus }: { plus?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
      <path d={plus ? 'M10 4v12M4 10h12' : 'M4 10h12'} />
    </svg>
  );
}

function Price({ item, className }: { item: ShopItem; className: string }) {
  if (item.price == null) return <span />;
  return (
    <p className={className}>
      {formatMoney(item.price)}
      {item.compareAt ? <s className="ml-1.5 text-[0.75em] font-normal opacity-50">{formatMoney(item.compareAt)}</s> : null}
    </p>
  );
}

function Flag({ item, className }: { item: ShopItem; className: string }) {
  const off = item.compareAt && item.price != null ? Math.round((1 - item.price / item.compareAt) * 100) : 0;
  if (item.soldOut) return <span className={`bg-white text-neutral-900 ${className}`}>Sold out</span>;
  if (off < 1) return null;
  return (
    <span className={className} style={{ backgroundColor: 'var(--zs-color-accent)', color: '#141414' }}>
      {off}% off
    </span>
  );
}

const PRIMARY_FILL = { backgroundColor: 'var(--zs-color-primary)', color: '#ffffff' };

export function ShopCard({ item, storeSlug, look, priority }: { item: ShopItem; storeSlug: string; look: ShopCardLook; priority?: boolean }) {
  const cart = useQuickAdd(storeSlug, item);
  const photo = item.image ? (
    <ResponsiveImage sizes={CARD_SIZES} src={item.image} alt={item.title} priority={priority} className={`absolute inset-0 h-full w-full object-cover ${item.soldOut ? 'opacity-50' : ''}`} />
  ) : null;

  if (look === 'market') {
    const round = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-full';
    return (
      <div className="flex min-w-0 flex-col">
        <a href={item.href} className="relative block aspect-square overflow-hidden bg-black/[.04]">
          {photo}
          <Flag item={item} className="absolute left-2.5 top-2.5 rounded-full px-2.5 py-1 text-xs font-bold" />
        </a>
        <a href={item.href} className="mt-3 line-clamp-2 text-[15px] font-semibold leading-snug">
          {item.title}
        </a>
        {item.chips.length ? <p className="mt-0.5 truncate text-[13px] opacity-60">{item.chips.join(' · ')}</p> : null}
        <div className="mt-auto flex min-h-[50px] items-center justify-between gap-2 pt-2.5">
          <Price item={item} className="min-w-0 text-[17px] font-bold tabular-nums" />
          {item.soldOut ? null : cart.needsChoice ? (
            <a href={item.href} className="flex h-10 shrink-0 items-center rounded-full border border-current px-3.5 text-sm font-semibold" aria-label={`Choose an option for ${item.title}`}>
              Choose
            </a>
          ) : cart.quantity > 0 ? (
            <div className="flex items-center rounded-full" style={PRIMARY_FILL}>
              <button type="button" className={round} aria-label={`One less ${item.title}`} onClick={() => cart.change(-1)}>
                <Sign />
              </button>
              <span className="min-w-4 text-center text-sm font-bold tabular-nums" aria-live="polite">
                {cart.quantity}
              </span>
              <button type="button" className={`${round} disabled:opacity-40`} aria-label={`One more ${item.title}`} disabled={cart.max != null && cart.quantity >= cart.max} onClick={() => cart.change(1)}>
                <Sign plus />
              </button>
            </div>
          ) : (
            <button type="button" className={round} style={PRIMARY_FILL} aria-label={`Add ${item.title} to cart`} onClick={() => cart.add(false)}>
              <Sign plus />
            </button>
          )}
        </div>
      </div>
    );
  }

  const action = 'zs-btn mt-3.5 flex h-11 w-full items-center justify-center text-sm font-semibold';
  return (
    <div className="flex min-w-0 flex-col rounded-[20px] bg-white p-2.5 text-[color:var(--zs-color-text)] md:p-3">
      <a href={item.href} className="relative block aspect-square overflow-hidden bg-neutral-100" style={{ borderRadius: 12 }}>
        {photo}
        <Flag item={item} className="absolute left-2 top-2 rounded-lg px-2 py-1 text-xs font-bold" />
      </a>
      <div className="flex flex-1 flex-col px-1 pb-1 pt-3.5 md:px-2">
        <a href={item.href} className="line-clamp-2 text-[15px] font-medium leading-snug">
          {item.title}
        </a>
        {item.chips.length ? (
          <ul className="mt-2 flex h-6 flex-wrap gap-1 overflow-hidden">
            {item.chips.map((c) => (
              <li key={c} className="flex h-6 items-center whitespace-nowrap rounded-md bg-neutral-100 px-1.5 text-xs text-neutral-600">
                {c}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="mt-auto">
          <Price item={item} className="pt-2.5 text-lg font-bold tabular-nums" />
          {item.soldOut || cart.needsChoice ? (
            <a href={item.href} className={`${action} border border-neutral-300`}>
              {item.soldOut ? 'See details' : 'Choose options'}
            </a>
          ) : (
            <button type="button" className={action} style={PRIMARY_FILL} onClick={() => cart.add(true)}>
              Add to cart
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
