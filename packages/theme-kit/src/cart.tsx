import { currentSearch, isServerRendered } from './pageData.js';
import { useCallback, useEffect, useState } from 'react';
import { createIdempotencyKey, sendStorefrontPixelEvent } from './api.js';
import { trackPixelAddToCart } from './metaPixel.js';

/**
 * Storefront cart, shared by every theme.
 *
 * Lives in localStorage (one cart per store) so it survives reloads and is
 * shared across tabs; components stay in sync through a window event.
 * Prices stored here are display-only snapshots — the order endpoint
 * re-prices every line from the database, so a stale or tampered cart can
 * never change what the shopper is actually charged.
 */

export interface CartLine {
  /** productId + variant — one line per distinct purchasable item. */
  key: string;
  productId: string;
  handle: string;
  title: string;
  image: string | null;
  variantIndex: number | null;
  variantLabel: string | null;
  unitPrice: number;
  compareAtPrice?: number | null;
  quantity: number;
  /** Stock at the time of adding, used to cap the quantity stepper. */
  maxQuantity?: number | null;
}

const CHANGE_EVENT = 'zs-cart-change';
const OPEN_EVENT = 'zs-cart-open';
const MAX_LINE_QTY = 99;

function storageKey(storeSlug: string) {
  return `zs-cart:${storeSlug}`;
}

export function readCart(storeSlug: string): CartLine[] {
  if (typeof window === 'undefined' || !storeSlug) return [];
  try {
    const raw = JSON.parse(window.localStorage.getItem(storageKey(storeSlug)) ?? '[]');
    return Array.isArray(raw) ? raw.filter((l) => l && typeof l.productId === 'string' && l.quantity > 0) : [];
  } catch {
    return [];
  }
}

function writeCart(storeSlug: string, lines: CartLine[]) {
  window.localStorage.setItem(storageKey(storeSlug), JSON.stringify(lines));
  window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: storeSlug }));
}

function clampQty(line: Pick<CartLine, 'maxQuantity'>, qty: number) {
  const cap = typeof line.maxQuantity === 'number' && line.maxQuantity > 0 ? Math.min(line.maxQuantity, MAX_LINE_QTY) : MAX_LINE_QTY;
  return Math.max(0, Math.min(cap, Math.round(qty)));
}

export function cartLineKey(productId: string, variantIndex: number | null) {
  return `${productId}:${variantIndex ?? '-'}`;
}

export function addToCart(storeSlug: string, line: Omit<CartLine, 'key'>, options: { open?: boolean } = {}) {
  const lines = readCart(storeSlug);
  const key = cartLineKey(line.productId, line.variantIndex);
  const existing = lines.find((l) => l.key === key);
  if (existing) {
    existing.quantity = clampQty(line, existing.quantity + line.quantity);
    Object.assign(existing, { unitPrice: line.unitPrice, image: line.image, maxQuantity: line.maxQuantity });
  } else {
    lines.push({ ...line, key, quantity: clampQty(line, line.quantity) });
  }
  writeCart(storeSlug, lines.filter((l) => l.quantity > 0));

  const eventId = createIdempotencyKey();
  trackPixelAddToCart(eventId, line.productId, line.unitPrice * line.quantity, 'BDT');
  sendStorefrontPixelEvent(storeSlug, {
    eventName: 'AddToCart',
    eventId,
    contentIds: [line.productId],
    value: line.unitPrice * line.quantity,
    numItems: line.quantity,
  });

  if (options.open !== false) openCart();
}

export function setCartQuantity(storeSlug: string, key: string, quantity: number) {
  const lines = readCart(storeSlug)
    .map((l) => (l.key === key ? { ...l, quantity: clampQty(l, quantity) } : l))
    .filter((l) => l.quantity > 0);
  writeCart(storeSlug, lines);
}

export function removeFromCart(storeSlug: string, key: string) {
  writeCart(storeSlug, readCart(storeSlug).filter((l) => l.key !== key));
}

export function clearCart(storeSlug: string) {
  writeCart(storeSlug, []);
}

export function openCart() {
  window.dispatchEvent(new CustomEvent(OPEN_EVENT));
}

export function useCart(storeSlug: string) {
  // The server can't see the shopper's cart, so a server-rendered page starts
  // empty and fills in from localStorage right after; `ready` tells the two apart.
  const [ready, setReady] = useState(() => !isServerRendered());
  const [lines, setLines] = useState<CartLine[]>(() => (isServerRendered() ? [] : readCart(storeSlug)));

  useEffect(() => {
    const sync = () => setLines(readCart(storeSlug));
    sync();
    setReady(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key === storageKey(storeSlug)) sync();
    };
    window.addEventListener(CHANGE_EVENT, sync);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, sync);
      window.removeEventListener('storage', onStorage);
    };
  }, [storeSlug]);

  const count = lines.reduce((n, l) => n + l.quantity, 0);
  const subtotal = lines.reduce((n, l) => n + l.unitPrice * l.quantity, 0);
  return {
    ready,
    lines,
    count,
    subtotal,
    setQuantity: useCallback((key: string, q: number) => setCartQuantity(storeSlug, key, q), [storeSlug]),
    remove: useCallback((key: string) => removeFromCart(storeSlug, key), [storeSlug]),
    clear: useCallback(() => clearCart(storeSlug), [storeSlug]),
  };
}

/**
 * Builds an in-store link. In local dev the store is picked with `?store=`,
 * which plain hrefs would drop — keep it on every internal navigation.
 */
export function storeHref(path: string): string {
  const store = new URLSearchParams(currentSearch()).get('store');
  if (!store) return path;
  const [base, query = ''] = path.split('?');
  const params = new URLSearchParams(query);
  params.set('store', store);
  return `${base}?${params.toString()}`;
}

export function formatMoney(value: number, currency = '৳'): string {
  const rounded = Math.round(value * 100) / 100;
  const text = Number.isInteger(rounded)
    ? rounded.toLocaleString('en-US')
    : rounded.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${currency}${text}`;
}

function BagIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 7h12l-1 13H7L6 7z" />
      <path d="M9 7V6a3 3 0 0 1 6 0v1" />
    </svg>
  );
}

/** Header cart button with an item-count badge; opens the cart drawer. */
export function CartIconButton({ storeSlug }: { storeSlug: string }) {
  const { count } = useCart(storeSlug);
  return (
    <button
      type="button"
      aria-label={`Cart, ${count} item${count === 1 ? '' : 's'}`}
      onClick={(e) => {
        e.preventDefault();
        openCart();
      }}
      className="relative rounded p-2 opacity-90 transition-opacity hover:opacity-100"
    >
      <BagIcon />
      {count > 0 ? (
        <span className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-current px-1 text-[10px] font-semibold leading-none">
          <span className="text-white mix-blend-difference">{count > 99 ? '99+' : count}</span>
        </span>
      ) : null}
    </button>
  );
}

export function QuantityStepper({
  value,
  onChange,
  max,
  size = 'md',
}: {
  value: number;
  onChange: (value: number) => void;
  max?: number | null;
  size?: 'sm' | 'md';
}) {
  const h = size === 'sm' ? 'h-8' : 'h-11';
  const atMax = typeof max === 'number' && max > 0 && value >= max;
  return (
    <div className={`inline-flex ${h} items-center rounded-md border border-neutral-300`}>
      <button type="button" aria-label="Decrease quantity" onClick={() => onChange(value - 1)} className="h-full w-9 text-lg text-neutral-600 hover:text-neutral-900">
        −
      </button>
      <input
        aria-label="Quantity"
        inputMode="numeric"
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value.replace(/\D/g, ''));
          if (Number.isFinite(n)) onChange(n);
        }}
        className="h-full w-10 border-x border-neutral-300 bg-transparent text-center text-sm focus:outline-none"
      />
      <button
        type="button"
        aria-label="Increase quantity"
        disabled={atMax}
        onClick={() => onChange(value + 1)}
        className="h-full w-9 text-lg text-neutral-600 hover:text-neutral-900 disabled:opacity-30"
      >
        +
      </button>
    </div>
  );
}

/**
 * Slide-out cart, mounted once by the storefront app. Opens on openCart()
 * (header icon, Add to cart).
 */
export function CartDrawer({ storeSlug, accentColor = '#111111', currency = '৳' }: { storeSlug: string; accentColor?: string; currency?: string }) {
  const [open, setOpen] = useState(false);
  const { lines, count, subtotal, setQuantity, remove } = useCart(storeSlug);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener(OPEN_EVENT, onOpen);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener(OPEN_EVENT, onOpen);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  useEffect(() => {
    document.body.style.overflow = open ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  return (
    <div className={`fixed inset-0 z-[60] overflow-hidden transition-[visibility] ${open ? "visible" : "pointer-events-none invisible delay-300"}`} aria-hidden={!open}>
      <button
        type="button"
        aria-label="Close cart"
        tabIndex={open ? 0 : -1}
        onClick={() => setOpen(false)}
        className={`absolute inset-0 bg-black/40 transition-opacity duration-200 ${open ? 'opacity-100' : 'opacity-0'}`}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Shopping cart"
        className={`absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-white text-neutral-900 shadow-2xl transition-transform duration-300 ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4">
          <h2 className="text-lg font-semibold">
            Your cart {count > 0 ? <span className="text-neutral-500">({count})</span> : null}
          </h2>
          <button type="button" aria-label="Close cart" onClick={() => setOpen(false)} className="rounded p-1 text-2xl leading-none text-neutral-500 hover:text-neutral-900">
            ×
          </button>
        </div>

        {lines.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
            <p className="text-neutral-500">Your cart is empty.</p>
            <button type="button" onClick={() => setOpen(false)} className="rounded-md px-6 py-3 text-sm font-medium text-white" style={{ backgroundColor: accentColor }}>
              Continue shopping
            </button>
          </div>
        ) : (
          <>
            <ul className="flex-1 divide-y divide-neutral-200 overflow-y-auto px-6">
              {lines.map((line) => (
                <li key={line.key} className="flex gap-4 py-5">
                  <a href={storeHref(`/products/${line.handle}`)} className="h-24 w-20 shrink-0 overflow-hidden rounded-md bg-neutral-100">
                    {line.image ? <img src={line.image} alt="" className="h-full w-full object-cover" /> : null}
                  </a>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex justify-between gap-3">
                      <a href={storeHref(`/products/${line.handle}`)} className="text-sm font-medium hover:underline">
                        {line.title}
                      </a>
                      <p className="shrink-0 text-sm font-medium">{formatMoney(line.unitPrice * line.quantity, currency)}</p>
                    </div>
                    {line.variantLabel ? <p className="mt-0.5 text-xs text-neutral-500">{line.variantLabel}</p> : null}
                    <div className="mt-auto flex items-center justify-between pt-3">
                      <QuantityStepper size="sm" value={line.quantity} max={line.maxQuantity} onChange={(q) => setQuantity(line.key, q)} />
                      <button type="button" onClick={() => remove(line.key)} className="text-xs text-neutral-500 underline-offset-2 hover:text-neutral-900 hover:underline">
                        Remove
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <div className="space-y-3 border-t border-neutral-200 px-6 py-5">
              <div className="flex justify-between text-base font-semibold">
                <span>Subtotal</span>
                <span>{formatMoney(subtotal, currency)}</span>
              </div>
              <p className="text-xs text-neutral-500">Delivery calculated at checkout. Cash on delivery available.</p>
              <a
                href={storeHref('/checkout')}
                className="block w-full rounded-md py-3.5 text-center text-sm font-semibold text-white transition-opacity hover:opacity-90"
                style={{ backgroundColor: accentColor }}
              >
                Checkout · {formatMoney(subtotal, currency)}
              </a>
              <a href={storeHref('/cart')} className="block text-center text-sm text-neutral-600 underline-offset-2 hover:underline">
                View cart
              </a>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
