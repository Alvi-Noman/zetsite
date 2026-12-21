import { useEffect, useMemo, useRef, useState } from 'react';
import {
  clearCart,
  createIdempotencyKey,
  currentSearch,
  fetchStorefrontCheckoutSettings,
  fetchStorefrontProducts,
  fetchStorefrontShippingSettings,
  formatMoney,
  readCart,
  sendStorefrontPixelEvent,
  simpleStock,
  storeHref,
  submitStorefrontOrder,
  trackPixelInitiateCheckout,
  useAbandonedCheckoutDraft,
  type CartLine,
  type CheckoutSettings,
  type ShippingOption,
  type StorefrontProduct,
} from '@zetsite/theme-kit';
import { useStoreShell } from '../components/StoreLayout';

const PIXEL_CURRENCY = 'BDT';

/** One line as the checkout shows it — re-priced from the live product. */
interface CheckoutLine {
  key: string;
  productId: string;
  title: string;
  image: string | null;
  variantIndex: number | null;
  variantLabel: string | null;
  unitPrice: number;
  quantity: number;
  /** Set when the line can't be ordered as-is (removed product, sold out, short stock). */
  problem: string | null;
}

/** `?buy=productId:variantIndex|-:qty` — Buy it now, which skips (and never touches) the cart. */
function parseBuyNow(): { productId: string; variantIndex: number | null; quantity: number } | null {
  const raw = new URLSearchParams(currentSearch()).get('buy');
  if (!raw) return null;
  const [productId, v, q] = raw.split(':');
  if (!productId) return null;
  const variantIndex = v && v !== '-' && Number.isInteger(Number(v)) ? Number(v) : null;
  const quantity = Math.max(1, Math.min(99, Number.parseInt(q ?? '1', 10) || 1));
  return { productId, variantIndex, quantity };
}

function resolveLine(
  base: { key: string; productId: string; variantIndex: number | null; quantity: number; fallback?: CartLine },
  products: Map<string, StorefrontProduct>,
): CheckoutLine {
  const product = products.get(base.productId);
  if (!product) {
    return {
      key: base.key,
      productId: base.productId,
      title: base.fallback?.title ?? 'Unavailable product',
      image: base.fallback?.image ?? null,
      variantIndex: base.variantIndex,
      variantLabel: base.fallback?.variantLabel ?? null,
      unitPrice: base.fallback?.unitPrice ?? 0,
      quantity: base.quantity,
      problem: 'No longer available',
    };
  }
  const hasVariants = product.variants.length > 0;
  const variantIndex = hasVariants ? Math.min(Math.max(base.variantIndex ?? 0, 0), product.variants.length - 1) : null;
  const variant = variantIndex !== null ? product.variants[variantIndex] : undefined;
  const available = hasVariants ? (typeof variant?.available === 'number' ? variant.available : null) : simpleStock(product);
  let problem: string | null = null;
  if (available !== null && available <= 0) problem = 'Sold out';
  else if (available !== null && base.quantity > available) problem = `Only ${available} left`;
  return {
    key: base.key,
    productId: product.id,
    title: product.title,
    image: variant?.image || product.media.find((m) => m.type?.startsWith('image'))?.url || product.media[0]?.url || null,
    variantIndex,
    variantLabel: variant?.label || null,
    unitPrice: variant?.price ?? product.price ?? 0,
    quantity: base.quantity,
    problem,
  };
}

export function CheckoutPage({ storeSlug }: { storeSlug: string }) {
  const shell = useStoreShell();
  const accent = shell?.accentColor ?? '#111111';
  const buyNow = useMemo(parseBuyNow, []);

  const [lines, setLines] = useState<CheckoutLine[] | null>(null);
  const [checkout, setCheckout] = useState<CheckoutSettings | null>(null);
  const [shippingOptions, setShippingOptions] = useState<ShippingOption[]>([]);
  const [shippingIndex, setShippingIndex] = useState(0);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [website, setWebsite] = useState('');
  const [status, setStatus] = useState<'idle' | 'submitting' | 'error'>('idle');
  const [error, setError] = useState('');
  const [summaryOpen, setSummaryOpen] = useState(false);
  const idempotencyKeyRef = useRef(createIdempotencyKey());

  useEffect(() => {
    document.title = 'Checkout';
    let cancelled = false;
    Promise.all([
      fetchStorefrontProducts(storeSlug),
      fetchStorefrontCheckoutSettings(storeSlug),
      fetchStorefrontShippingSettings(storeSlug),
    ]).then(([products, settings, shipping]) => {
      if (cancelled) return;
      const byId = new Map(products.map((p) => [p.id, p]));
      const bases = buyNow
        ? [{ key: 'buy-now', ...buyNow }]
        : readCart(storeSlug).map((l) => ({ key: l.key, productId: l.productId, variantIndex: l.variantIndex, quantity: l.quantity, fallback: l }));
      setLines(bases.map((b) => resolveLine(b, byId)));
      setCheckout(settings);
      setShippingOptions(shipping.options);
    });
    return () => {
      cancelled = true;
    };
  }, [storeSlug, buyNow]);

  const currency = checkout?.currency || '৳';
  const shipping = shippingOptions[shippingIndex] ?? shippingOptions[0];
  const orderable = (lines ?? []).filter((l) => !l.problem);
  const itemCount = orderable.reduce((n, l) => n + l.quantity, 0);
  const subtotal = orderable.reduce((n, l) => n + l.unitPrice * l.quantity, 0);
  const total = subtotal + (shipping?.cost ?? 0);
  const blocked = (lines ?? []).some((l) => l.problem);

  // InitiateCheckout fires on the first keystroke (real intent), matching
  // the single-product order panel — not on page load, not on submit.
  const startedRef = useRef(false);
  function markStarted() {
    if (startedRef.current || !orderable.length) return;
    startedRef.current = true;
    const eventId = createIdempotencyKey();
    trackPixelInitiateCheckout(eventId, orderable[0].productId, total, PIXEL_CURRENCY, itemCount);
    sendStorefrontPixelEvent(storeSlug, {
      eventName: 'InitiateCheckout',
      eventId,
      contentIds: orderable.map((l) => l.productId),
      value: total,
      numItems: itemCount,
      customerPhone: phone,
    });
  }
  const typed = (setter: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    markStarted();
    setter(e.target.value);
  };

  // The abandoned-checkout record is single-product; the first line is the
  // one a merchant follows up on.
  const first = orderable[0];
  const { markConverted } = useAbandonedCheckoutDraft(storeSlug, {
    key: idempotencyKeyRef.current,
    productId: first?.productId ?? '',
    variantIndex: first?.variantIndex ?? null,
    quantity: first?.quantity ?? 1,
    name,
    phone,
    address,
    shippingLabel: shipping?.label ?? '',
    shippingCost: shipping?.cost ?? 0,
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!orderable.length || blocked) {
      setStatus('error');
      setError(blocked ? 'Some items in your order need attention — update your cart first.' : 'Your order is empty.');
      return;
    }
    setStatus('submitting');
    setError('');
    const result = await submitStorefrontOrder(storeSlug, {
      items: orderable.map((l) => ({ productId: l.productId, variantIndex: l.variantIndex, quantity: l.quantity })),
      name: name.trim(),
      phone: phone.trim(),
      email: email.trim() || undefined,
      address: address.trim(),
      note: note.trim() || undefined,
      shippingLabel: shipping?.label ?? '',
      shippingCost: shipping?.cost ?? 0,
      idempotencyKey: idempotencyKeyRef.current,
      website,
    });
    if (result.ok && result.orderId) {
      markConverted();
      if (!buyNow) clearCart(storeSlug);
      window.location.href = storeHref(`/order-confirmed/${result.orderId}`);
    } else {
      setStatus('error');
      setError(result.message ?? 'Could not place order. Please try again.');
    }
  }

  const header = (
    <header className="border-b border-neutral-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <a href={storeHref('/')} className="flex items-center gap-3">
          {shell?.logoUrl ? (
            <img src={shell.logoUrl} alt={shell.storeName} className="h-9 w-auto max-w-[160px] object-contain" />
          ) : (
            <span className="text-xl font-semibold text-neutral-900">{shell?.storeName || 'Store'}</span>
          )}
        </a>
        {!buyNow ? (
          <a href={storeHref('/cart')} className="text-sm text-neutral-600 underline-offset-2 hover:underline">
            Back to cart
          </a>
        ) : null}
      </div>
    </header>
  );

  if (lines === null) {
    return (
      <div className="min-h-screen bg-white">
        {header}
        <div className="py-32 text-center text-neutral-400">Loading checkout…</div>
      </div>
    );
  }

  if (lines.length === 0) {
    return (
      <div className="min-h-screen bg-white">
        {header}
        <div className="mx-auto max-w-xl px-6 py-24 text-center">
          <h1 className="text-2xl font-semibold text-neutral-900">There’s nothing to check out</h1>
          <p className="mt-3 text-neutral-500">Your cart is empty.</p>
          <a href={storeHref('/')} className="mt-8 inline-block rounded-md px-8 py-3.5 text-sm font-semibold text-white" style={{ backgroundColor: accent }}>
            Continue shopping
          </a>
        </div>
      </div>
    );
  }

  const summary = (
    <div>
      <ul className="space-y-4">
        {lines.map((l) => (
          <li key={l.key} className="flex items-center gap-4">
            <div className="relative h-16 w-16 shrink-0 rounded-md border border-neutral-200 bg-white">
              {l.image ? <img src={l.image} alt="" className="h-full w-full rounded-md object-cover" /> : null}
              <span className="absolute -right-2 -top-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-neutral-600 px-1.5 text-[11px] font-semibold text-white">
                {l.quantity}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-neutral-900">{l.title}</p>
              {l.variantLabel ? <p className="text-xs text-neutral-500">{l.variantLabel}</p> : null}
              {l.problem ? <p className="text-xs font-medium text-red-600">{l.problem}</p> : null}
            </div>
            <p className={`text-sm ${l.problem ? 'text-neutral-400 line-through' : 'text-neutral-900'}`}>{formatMoney(l.unitPrice * l.quantity, currency)}</p>
          </li>
        ))}
      </ul>
      <dl className="mt-6 space-y-2 border-t border-neutral-200 pt-5 text-sm">
        <div className="flex justify-between">
          <dt className="text-neutral-600">Subtotal · {itemCount} item{itemCount === 1 ? '' : 's'}</dt>
          <dd className="text-neutral-900">{formatMoney(subtotal, currency)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-neutral-600">Delivery{shipping ? ` · ${shipping.label}` : ''}</dt>
          <dd className="text-neutral-900">{shipping && shipping.cost > 0 ? formatMoney(shipping.cost, currency) : 'Free'}</dd>
        </div>
      </dl>
      <div className="mt-5 flex items-baseline justify-between border-t border-neutral-200 pt-5">
        <span className="text-base font-semibold text-neutral-900">Total</span>
        <span className="text-2xl font-semibold text-neutral-900">{formatMoney(total, currency)}</span>
      </div>
    </div>
  );

  const inputClass =
    'w-full rounded-md border border-neutral-300 bg-white px-3.5 py-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:outline-none focus:ring-1 focus:ring-neutral-900';

  return (
    <div className="min-h-screen bg-white">
      {header}

      {/* Mobile: collapsible summary above the form, like every major checkout. */}
      <div className="border-b border-neutral-200 bg-neutral-50 lg:hidden">
        <button type="button" onClick={() => setSummaryOpen((o) => !o)} className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-4 text-sm">
          <span className="font-medium" style={{ color: accent }}>
            {summaryOpen ? 'Hide' : 'Show'} order summary {summaryOpen ? '▴' : '▾'}
          </span>
          <span className="text-base font-semibold text-neutral-900">{formatMoney(total, currency)}</span>
        </button>
        {summaryOpen ? <div className="px-6 pb-6">{summary}</div> : null}
      </div>

      <div className="mx-auto grid max-w-6xl lg:grid-cols-[1fr_420px]">
        <form onSubmit={handleSubmit} className="px-6 py-10 lg:border-r lg:border-neutral-200 lg:pr-12">
          <section>
            <h2 className="text-lg font-semibold text-neutral-900">Contact</h2>
            <div className="mt-4 space-y-3">
              <input className={inputClass} value={phone} onChange={typed(setPhone)} placeholder="Phone number" type="tel" autoComplete="tel" required />
              {checkout?.collectEmail ? (
                <input className={inputClass} value={email} onChange={typed(setEmail)} placeholder="Email (optional)" type="email" autoComplete="email" />
              ) : null}
            </div>
          </section>

          <section className="mt-10">
            <h2 className="text-lg font-semibold text-neutral-900">Delivery</h2>
            <div className="mt-4 space-y-3">
              <input className={inputClass} value={name} onChange={typed(setName)} placeholder="Full name" autoComplete="name" required />
              <textarea
                className={`${inputClass} min-h-[96px] resize-y`}
                value={address}
                onChange={typed(setAddress)}
                placeholder="Full address (house, road, area, city)"
                autoComplete="street-address"
                required
              />
              <textarea className={`${inputClass} min-h-[72px] resize-y`} value={note} onChange={typed(setNote)} placeholder="Order note (optional)" maxLength={500} />
            </div>
          </section>

          {shippingOptions.length ? (
            <section className="mt-10">
              <h2 className="text-lg font-semibold text-neutral-900">Shipping method</h2>
              <div className="mt-4 divide-y divide-neutral-200 overflow-hidden rounded-md border border-neutral-300">
                {shippingOptions.map((opt, i) => (
                  <label key={`${opt.label}-${i}`} className={`flex cursor-pointer items-center gap-3 px-4 py-4 text-sm ${i === shippingIndex ? 'bg-neutral-50' : ''}`}>
                    <input type="radio" name="shipping" checked={i === shippingIndex} onChange={() => setShippingIndex(i)} style={{ accentColor: accent }} />
                    <span className="flex-1 text-neutral-900">{opt.label}</span>
                    <span className="font-medium text-neutral-900">{opt.cost > 0 ? formatMoney(opt.cost, currency) : 'Free'}</span>
                  </label>
                ))}
              </div>
            </section>
          ) : null}

          <section className="mt-10">
            <h2 className="text-lg font-semibold text-neutral-900">Payment</h2>
            <div className="mt-4 rounded-md border border-neutral-300">
              <label className="flex items-center gap-3 bg-neutral-50 px-4 py-4 text-sm">
                <input type="radio" checked readOnly style={{ accentColor: accent }} />
                <span className="flex-1 font-medium text-neutral-900">{checkout?.codLabel || 'Cash on delivery'}</span>
                <span aria-hidden>💵</span>
              </label>
              <p className="border-t border-neutral-200 px-4 py-3 text-xs text-neutral-500">Pay with cash when your order arrives — no advance payment needed.</p>
            </div>
          </section>

          {/* Honeypot — hidden from people, filled only by bots. */}
          <input type="text" name="website" value={website} onChange={(e) => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden className="absolute -left-[9999px] h-0 w-0 opacity-0" />

          {status === 'error' && error ? <p className="mt-6 rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p> : null}

          <button
            type="submit"
            disabled={status === 'submitting' || blocked || !orderable.length}
            className="mt-8 w-full rounded-md py-4 text-base font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
            style={{ backgroundColor: accent }}
          >
            {status === 'submitting' ? 'Placing order…' : `${checkout?.submitButtonText || 'Place order'} · ${formatMoney(total, currency)}`}
          </button>
          <p className="mt-4 text-center text-xs text-neutral-500">🔒 Your details are only used to deliver this order.</p>
        </form>

        <aside className="hidden bg-neutral-50 px-10 py-10 lg:block">
          <div className="sticky top-10">{summary}</div>
        </aside>
      </div>
    </div>
  );
}
