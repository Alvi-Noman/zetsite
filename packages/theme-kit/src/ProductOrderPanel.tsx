import type { StorefrontProduct, StorefrontVariant } from './api.js';
import { useProductOrder } from './useProductOrder.js';

function money(currency: string, value: number): string {
  return `${currency || '৳'}${value.toFixed(2)}`;
}

export interface ProductOrderPanelClassNames {
  /** Full class string for the primary submit/order button (bg, hover, rounding, weight, etc). */
  button: string;
  /** Text-color class for price emphasis, e.g. "text-emerald-700". */
  accentText: string;
  /** Full literal focus-state class for text inputs, e.g. "focus:border-emerald-600" — must be a
   * complete class string (not built by string interpolation) so Tailwind's content scanner in the
   * theme package that supplies it can see and generate it. */
  accentFocus: string;
}

export interface ProductOrderPanelProps {
  storeSlug: string;
  product: StorefrontProduct;
  variant: StorefrontVariant | undefined;
  variantIndex: number;
  classNames: ProductOrderPanelClassNames;
}

/**
 * The single real "buy" surface on a storefront product page — every theme's
 * ProductTemplate renders this in place of a plain, unwired "Order now"
 * button so the standard Home -> Collection -> Product browsing path has a
 * working checkout (previously only landing pages built with an OrderForm
 * section could actually take an order). Mirrors OrderForm.tsx's fields and
 * submission contract (variant-aware pricing/stock, idempotency key,
 * honeypot) so both entry points behave identically server-side.
 */
export function ProductOrderPanel({ storeSlug, product, variant, variantIndex, classNames }: ProductOrderPanelProps) {
  const {
    checkout, currency, shippingOptions, shippingIndex, setShippingIndex, quantity, setQuantity,
    name, setName, phone, setPhone, email, setEmail, address, setAddress, website, setWebsite,
    status, error, submit: handleSubmit, total, outOfStock,
  } = useProductOrder({ storeSlug, product, variant, variantIndex });

  if (status === 'sent') {
    return (
      <p className="mt-6 rounded-lg border border-neutral-200 bg-neutral-50 px-5 py-6 text-center text-sm font-semibold text-neutral-800">
        {checkout?.successMessage || "Order received — we'll be in touch to confirm."}
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-6 space-y-3">
      <input
        type="text"
        name="zts_hp_check"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
        tabIndex={-1}
        autoComplete="off"
        className="hidden"
        aria-hidden="true"
      />

      <div className="grid grid-cols-2 gap-3">
        <input
          required
          placeholder="Full name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          className={`w-full rounded-md border border-neutral-300 px-3 py-2.5 text-sm focus:outline-none ${classNames.accentFocus}`}
        />
        <input
          required
          type="tel"
          placeholder="Phone number"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className={`w-full rounded-md border border-neutral-300 px-3 py-2.5 text-sm focus:outline-none ${classNames.accentFocus}`}
        />
      </div>
      {checkout?.collectEmail ? (
        <input
          type="email"
          placeholder="Email (optional)"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={`w-full rounded-md border border-neutral-300 px-3 py-2.5 text-sm focus:outline-none ${classNames.accentFocus}`}
        />
      ) : null}
      <textarea
        required
        rows={2}
        placeholder="Delivery address"
        value={address}
        onChange={(e) => setAddress(e.target.value)}
        className={`w-full rounded-md border border-neutral-300 px-3 py-2.5 text-sm focus:outline-none ${classNames.accentFocus}`}
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex items-center rounded-md border border-neutral-300">
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            className="px-3 py-2 text-sm font-bold text-neutral-700 hover:bg-neutral-50"
            aria-label="Decrease quantity"
          >
            −
          </button>
          <span className="w-10 text-center text-sm font-semibold text-neutral-900">{quantity}</span>
          <button
            type="button"
            onClick={() => setQuantity((q) => Math.min(99, q + 1))}
            className="px-3 py-2 text-sm font-bold text-neutral-700 hover:bg-neutral-50"
            aria-label="Increase quantity"
          >
            +
          </button>
        </div>

        {shippingOptions.length > 1 ? (
          <select
            value={shippingIndex}
            onChange={(e) => setShippingIndex(Number(e.target.value))}
            className="rounded-md border border-neutral-300 px-3 py-2 text-sm"
          >
            {shippingOptions.map((opt, i) => (
              <option key={i} value={i}>
                {opt.label} — {money(currency, opt.cost || 0)}
              </option>
            ))}
          </select>
        ) : null}

        <span className={`ml-auto text-sm font-bold ${classNames.accentText}`}>{money(currency, total)}</span>
      </div>

      <p className="rounded-md bg-neutral-50 px-3 py-2 text-xs font-medium text-neutral-600">
        {checkout?.codLabel || 'Cash on delivery'} — pay when your order arrives.
      </p>

      {status === 'error' && error ? <p className="text-sm font-medium text-red-600">{error}</p> : null}

      <button type="submit" disabled={status === 'submitting' || outOfStock} className={`w-full ${classNames.button}`}>
        {outOfStock ? 'Out of stock' : status === 'submitting' ? 'Placing order…' : checkout?.submitButtonText || 'Order now'}
      </button>
    </form>
  );
}
