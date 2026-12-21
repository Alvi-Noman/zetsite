import { ShoppingCart } from 'lucide-react';
import { formatMoney, ResponsiveImage, storeHref, useQuickAdd, type ShopItem } from '@zetsite/theme-kit';
import { ORDER_NOW, type ZetLook } from './looks.js';
import { FILL, HIGHLIGHT, LINE } from './shared.js';

const CARD_SIZES = '(max-width: 767px) 46vw, (max-width: 1023px) 30vw, 300px';

export interface ZetCardProps {
  item: ShopItem;
  storeSlug: string;
  priority?: boolean;
  /** Order button text, when the section sets its own. */
  cta?: string;
}

/** "Order now" skips the cart. Products with options open first, so the shopper can choose. */
function orderHref(item: ShopItem): string {
  const p = item.product;
  if (!p || item.soldOut || p.variants.length > 1) return item.href;
  return storeHref(`/checkout?buy=${encodeURIComponent(`${p.id}:${p.variants.length ? 0 : '-'}:1`)}`);
}

export function createZetCard(look: ZetLook) {
  const boxed = look.card !== 'plain';
  const center = look.align === 'center';
  const background = look.card === 'border' ? '#ffffff' : look.card === 'soft' ? 'color-mix(in srgb, var(--zs-color-text) 4%, #ffffff)' : undefined;

  return function ZetCard({ item, storeSlug, priority, cta }: ZetCardProps) {
    const cart = useQuickAdd(storeSlug, item);
    const off = item.compareAt && item.price != null ? Math.round((1 - item.price / item.compareAt) * 100) : 0;
    return (
      <div
        className={`flex min-w-0 flex-col ${boxed ? 'overflow-hidden' : ''} ${center ? 'text-center' : ''}`}
        style={{ borderRadius: boxed ? look.radius : undefined, border: look.card === 'border' ? `1px solid ${LINE}` : undefined, backgroundColor: background }}
      >
        <a href={item.href} tabIndex={-1} aria-hidden className="relative block overflow-hidden bg-black/[.04]" style={{ aspectRatio: look.photo === 'portrait' ? '4 / 5' : '1', borderRadius: boxed ? 0 : look.radius }}>
          {item.image ? (
            <ResponsiveImage sizes={CARD_SIZES} src={item.image} alt="" priority={priority} className={`absolute inset-0 h-full w-full object-cover ${item.soldOut ? 'opacity-50' : ''}`} />
          ) : null}
          {item.soldOut ? (
            <span className="absolute left-2 top-2 rounded bg-white px-2 py-0.5 text-[13px] font-semibold text-neutral-900">স্টক শেষ</span>
          ) : off > 0 ? (
            <span className="absolute left-2 top-2 rounded px-2 py-0.5 text-[13px] font-semibold" style={HIGHLIGHT}>
              {off}% ছাড়
            </span>
          ) : null}
        </a>
        <div className={`flex flex-1 flex-col ${boxed ? 'p-2.5 md:p-3.5' : 'pt-3'}`}>
          <a href={item.href} className="line-clamp-2 text-[15px] font-medium leading-snug md:text-base">
            {item.title}
          </a>
          {item.chips.length ? (
            <p className="mt-1 truncate text-[13px] opacity-70">
              {look.optionsLabel ? `${look.optionsLabel}: ` : ''}
              {item.chips.join(look.optionsLabel ? ', ' : ' · ')}
            </p>
          ) : null}
          <div className="mt-auto pt-2">
            {item.price != null ? (
              <p className={`flex flex-wrap items-baseline gap-x-2 ${center ? 'justify-center' : ''}`}>
                <span className="text-[17px] font-bold tabular-nums md:text-lg" style={{ color: 'var(--zs-color-primary)' }}>
                  {formatMoney(item.price)}
                </span>
                {item.compareAt ? <s className="text-sm tabular-nums opacity-60">{formatMoney(item.compareAt)}</s> : null}
              </p>
            ) : null}
            <div className="mt-2.5 flex gap-1.5">
              <a href={orderHref(item)} aria-label={`${item.title}: ${item.soldOut ? 'বিস্তারিত' : cta || look.cta || ORDER_NOW}`} className="zs-btn flex h-11 min-w-0 flex-1 items-center justify-center px-2 text-[15px] font-semibold" style={FILL}>
                <span className="truncate">{item.soldOut ? 'বিস্তারিত' : cta || look.cta || ORDER_NOW}</span>
              </a>
              {look.actions === 'split' && !item.soldOut && !cart.needsChoice ? (
                <button
                  type="button"
                  aria-label={`${item.title} কার্টে যোগ করুন`}
                  onClick={() => cart.add(true)}
                  className="zs-btn flex h-11 w-11 shrink-0 items-center justify-center border"
                  style={{ borderColor: 'var(--zs-color-primary)', color: 'var(--zs-color-primary)' }}
                >
                  <ShoppingCart size={18} aria-hidden />
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </div>
    );
  };
}

export type ZetCardComponent = ReturnType<typeof createZetCard>;

const COLUMNS: Record<number, string> = { 2: 'lg:grid-cols-2', 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4', 5: 'lg:grid-cols-5', 6: 'lg:grid-cols-6' };
export const gridClass = (columns: number) => `grid grid-cols-2 gap-x-2.5 gap-y-4 sm:grid-cols-3 md:gap-x-4 md:gap-y-6 ${COLUMNS[Math.max(2, Math.min(6, columns))]}`;
