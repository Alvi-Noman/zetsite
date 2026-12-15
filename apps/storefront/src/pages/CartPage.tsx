import { useEffect, useState } from 'react';
import { fetchStorefrontCheckoutSettings, formatMoney, QuantityStepper, storeHref, useCart } from '@zetsite/theme-kit';
import { useStoreShell } from '../components/StoreLayout';

export function CartPage({ storeSlug }: { storeSlug: string }) {
  const { ready, lines, count, subtotal, setQuantity, remove } = useCart(storeSlug);
  const shell = useStoreShell();
  const accent = shell?.accentColor ?? '#111111';
  const [currency, setCurrency] = useState('৳');

  useEffect(() => {
    document.title = 'Your cart';
    fetchStorefrontCheckoutSettings(storeSlug).then((c) => setCurrency(c.currency || '৳'));
  }, [storeSlug]);

  // Until the browser has read the cart, don't claim it's empty.
  if (!ready) {
    return <div className="px-6 py-24 text-center text-neutral-400">Loading your cart…</div>;
  }

  if (lines.length === 0) {
    return (
      <div className="mx-auto max-w-xl px-6 py-24 text-center">
        <h1 className="text-3xl font-semibold text-neutral-900">Your cart is empty</h1>
        <p className="mt-3 text-neutral-500">Looks like you haven’t added anything yet.</p>
        <a href={storeHref('/')} className="mt-8 inline-block rounded-md px-8 py-3.5 text-sm font-semibold text-white" style={{ backgroundColor: accent }}>
          Continue shopping
        </a>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-6 py-12">
      <div className="flex items-baseline justify-between">
        <h1 className="text-3xl font-semibold text-neutral-900">
          Your cart <span className="text-lg font-normal text-neutral-500">({count} item{count === 1 ? '' : 's'})</span>
        </h1>
        <a href={storeHref('/')} className="text-sm text-neutral-600 underline-offset-2 hover:underline">
          Continue shopping
        </a>
      </div>

      <div className="mt-10 grid gap-12 lg:grid-cols-[1fr_380px]">
        <div>
          <div className="hidden grid-cols-[1fr_140px_120px] border-b border-neutral-200 pb-3 text-xs uppercase tracking-wide text-neutral-500 md:grid">
            <span>Product</span>
            <span>Quantity</span>
            <span className="text-right">Total</span>
          </div>
          <ul className="divide-y divide-neutral-200">
            {lines.map((line) => (
              <li key={line.key} className="grid grid-cols-[auto_1fr] gap-4 py-6 md:grid-cols-[1fr_140px_120px] md:items-center">
                <div className="flex gap-4 md:col-span-1">
                  <a href={storeHref(`/products/${line.handle}`)} className="h-28 w-24 shrink-0 overflow-hidden rounded-md bg-neutral-100">
                    {line.image ? <img src={line.image} alt="" className="h-full w-full object-cover" /> : null}
                  </a>
                  <div className="min-w-0">
                    <a href={storeHref(`/products/${line.handle}`)} className="font-medium text-neutral-900 hover:underline">
                      {line.title}
                    </a>
                    {line.variantLabel ? <p className="mt-1 text-sm text-neutral-500">{line.variantLabel}</p> : null}
                    <p className="mt-1 text-sm text-neutral-600">{formatMoney(line.unitPrice, currency)}</p>
                    <button type="button" onClick={() => remove(line.key)} className="mt-2 text-xs text-neutral-500 underline-offset-2 hover:text-neutral-900 hover:underline">
                      Remove
                    </button>
                  </div>
                </div>
                <div className="col-start-2 md:col-start-auto">
                  <QuantityStepper value={line.quantity} max={line.maxQuantity} onChange={(q) => setQuantity(line.key, q)} />
                </div>
                <p className="col-start-2 font-medium text-neutral-900 md:col-start-auto md:text-right">{formatMoney(line.unitPrice * line.quantity, currency)}</p>
              </li>
            ))}
          </ul>
        </div>

        <aside className="h-fit rounded-xl bg-neutral-50 p-6 lg:sticky lg:top-6">
          <h2 className="text-lg font-semibold text-neutral-900">Order summary</h2>
          <dl className="mt-5 space-y-3 text-sm">
            <div className="flex justify-between">
              <dt className="text-neutral-600">Subtotal</dt>
              <dd className="font-medium text-neutral-900">{formatMoney(subtotal, currency)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-neutral-600">Delivery</dt>
              <dd className="text-neutral-500">Calculated at checkout</dd>
            </div>
          </dl>
          <div className="mt-5 flex justify-between border-t border-neutral-200 pt-5 text-base font-semibold text-neutral-900">
            <span>Estimated total</span>
            <span>{formatMoney(subtotal, currency)}</span>
          </div>
          <a
            href={storeHref('/checkout')}
            className="mt-6 block w-full rounded-md py-4 text-center text-sm font-semibold text-white transition-opacity hover:opacity-90"
            style={{ backgroundColor: accent }}
          >
            Proceed to checkout
          </a>
          <ul className="mt-5 space-y-2 text-xs text-neutral-500">
            <li>💵 Cash on delivery available</li>
            <li>🔒 Secure checkout</li>
            <li>🚚 Nationwide delivery</li>
          </ul>
        </aside>
      </div>
    </div>
  );
}
