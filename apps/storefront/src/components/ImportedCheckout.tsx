import { useState, type ReactNode } from 'react';
import { deriveImageVariants, useProductOrder, type StorefrontProduct } from '@zetsite/theme-kit';

// The checkout at the end of every imported landing page. It lives in a
// shadow root (see Isolated.tsx), so the page's CSS can't reach it; the
// layout and accent colour come from CHECKOUT_CSS below plus the store's
// own stylesheet.

const WORDS = {
  bn: {
    heading: 'আপনার অর্ডার',
    sub: 'নিচের তথ্য দিন, পণ্য হাতে পেয়ে টাকা দিন।',
    option: 'অপশন',
    quantity: 'পরিমাণ',
    details: 'আপনার তথ্য',
    name: 'আপনার নাম',
    phone: 'মোবাইল নম্বর',
    email: 'ইমেইল (ঐচ্ছিক)',
    address: 'সম্পূর্ণ ঠিকানা',
    addressHint: 'বাসা ও রোড, এলাকা, থানা, জেলা',
    delivery: 'ডেলিভারি এলাকা',
    payment: 'পেমেন্ট',
    cod: 'ক্যাশ অন ডেলিভারি',
    codSub: 'পণ্য হাতে পেয়ে টাকা দিন',
    summary: 'অর্ডার সামারি',
    subtotal: 'পণ্যের দাম',
    shipping: 'ডেলিভারি চার্জ',
    free: 'ফ্রি',
    total: 'সর্বমোট',
    save: 'সাশ্রয়',
    order: 'অর্ডার কনফার্ম করুন',
    placing: 'অর্ডার হচ্ছে…',
    soldOut: 'স্টক শেষ',
    unavailable: 'এই পণ্যটি এখন পাওয়া যাচ্ছে না।',
  },
  en: {
    heading: 'Complete your order',
    sub: 'Fill in your details and pay when it arrives.',
    option: 'Option',
    quantity: 'Quantity',
    details: 'Your details',
    name: 'Full name',
    phone: 'Phone number',
    email: 'Email (optional)',
    address: 'Full address',
    addressHint: 'House and road, area, thana, district',
    delivery: 'Delivery area',
    payment: 'Payment',
    cod: 'Cash on delivery',
    codSub: 'Pay when your order arrives',
    summary: 'Order summary',
    subtotal: 'Subtotal',
    shipping: 'Delivery',
    free: 'Free',
    total: 'Total',
    save: 'Save',
    order: 'Place order',
    placing: 'Placing order…',
    soldOut: 'Out of stock',
    unavailable: 'This product isn’t available right now.',
  },
};
type Words = (typeof WORDS)['en'];

/** The checkout's own layout, plus the page's button colour as `--a` (and the text on it as `--af`). */
export const CHECKOUT_CSS = `
.co{max-width:1040px;margin:0 auto;background:#fff;color:#171717;border-radius:28px;overflow:hidden;box-shadow:0 1px 2px rgba(0,0,0,.06),0 24px 64px -24px rgba(0,0,0,.28);text-align:left}
.co-grid{display:grid;grid-template-areas:"product" "details" "totals"}
.co-product{grid-area:product}.co-details{grid-area:details}.co-totals{grid-area:totals}
@media (min-width:900px){
  .co-grid{grid-template-columns:minmax(0,1fr) 400px;grid-template-rows:auto 1fr;grid-template-areas:"details product" "details totals"}
  .co-side{background:#fafafa;border-left:1px solid #ededed}
}
.co-a{background:var(--a);color:var(--af)}
.co-a:hover:not(:disabled){filter:brightness(.94)}
.co-field{border:1px solid #d4d4d4;background:#fff}
.co-field:focus{outline:none;border-color:var(--a);box-shadow:0 0 0 4px rgba(0,0,0,.06);box-shadow:0 0 0 4px color-mix(in srgb,var(--a) 22%,transparent)}
.co-pick{border:1px solid #e5e5e5;background:#fff}
.co-pick:hover{border-color:#a3a3a3}
.co-pick[aria-checked="true"],.co-pick[aria-pressed="true"]{border-color:var(--a);box-shadow:inset 0 0 0 1px var(--a);background:#fafafa;background:color-mix(in srgb,var(--a) 7%,#fff)}
.co-dot{border:2px solid #d4d4d4}
[aria-checked="true"] .co-dot{border:6px solid var(--a)}
`;

function Icon({ d, size = 18 }: { d: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      <path d={d} />
    </svg>
  );
}
const ICONS = {
  user: 'M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10z',
  phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2z',
  mail: 'M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM22 6l-10 7L2 6',
  pin: 'M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  cash: 'M3 6h18v12H3zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 9v.01M18 15v.01',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  check: 'M20 6 9 17l-5-5',
};

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-4 flex items-center gap-3 text-[17px] font-bold leading-tight">
        <span className="co-a flex h-7 w-7 items-center justify-center rounded-full text-[13px] font-bold">{n}</span>
        {title}
      </h3>
      {children}
    </section>
  );
}

function Field({ label, icon, children }: { label: string; icon: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[13px] font-semibold text-neutral-700">{label}</span>
      <span className="relative block">
        <span className="pointer-events-none absolute left-4 top-[15px] text-neutral-400">
          <Icon d={icon} />
        </span>
        {children}
      </span>
    </label>
  );
}

const INPUT = 'co-field block w-full rounded-xl py-3 pl-12 pr-4 text-[16px] text-neutral-900 placeholder:text-neutral-400';

export function ImportedCheckout({ storeSlug, product, lang }: { storeSlug: string; product: StorefrontProduct; lang: string }) {
  const bangla = /^bn/i.test(lang);
  const t: Words = bangla ? WORDS.bn : WORDS.en;
  const [variantIndex, setVariantIndex] = useState(() => Math.max(0, product.variants.findIndex((v) => v.available > 0)));
  const variant = product.variants[variantIndex];
  const o = useProductOrder({ storeSlug, product, variant, variantIndex });

  const number = (n: number) => n.toLocaleString(bangla ? 'bn-BD' : 'en-US', { maximumFractionDigits: 2 });
  const money = (n: number) => `${o.currency}${number(n)}`;
  const compareAt = product.compareAtPrice && product.compareAtPrice > o.price ? product.compareAtPrice : 0;
  const picture = variant?.image || product.media.find((m) => m.type !== 'video' && m.type !== '3d')?.url;
  const thumb = deriveImageVariants(picture ?? undefined)?.medium ?? picture;
  const optionName = product.options?.length === 1 ? product.options[0].name : t.option;
  const codLabel = !o.checkout?.codLabel || o.checkout.codLabel === 'Cash on delivery' ? t.cod : o.checkout.codLabel;
  const buttonText = o.checkout?.submitButtonText && o.checkout.submitButtonText !== 'Place order' ? o.checkout.submitButtonText : t.order;

  if (o.status === 'sent') {
    return (
      <div className="co px-6 py-12 text-center">
        <span className="co-a mx-auto flex h-12 w-12 items-center justify-center rounded-full">
          <Icon d={ICONS.check} size={22} />
        </span>
        <p className="mt-4 text-lg font-semibold">{o.checkout?.successMessage || 'Order received.'}</p>
      </div>
    );
  }

  return (
    <div className="co">
      <header className="border-b border-neutral-200 px-5 py-6 sm:px-8">
        <h2 className="text-[24px] font-bold leading-tight sm:text-[28px]">{t.heading}</h2>
        <p className="mt-1.5 text-[15px] text-neutral-600">{t.sub}</p>
      </header>

      <form onSubmit={o.submit} className="co-grid">
        <input
          type="text"
          name="zts_hp_check"
          value={o.website}
          onChange={(e) => o.setWebsite(e.target.value)}
          tabIndex={-1}
          autoComplete="off"
          className="hidden"
          aria-hidden="true"
        />

        {/* The product, its options and how many. */}
        <div className="co-product co-side px-5 pt-6 sm:px-8 sm:pt-8">
          <div className="flex gap-4">
            {thumb ? (
              <img src={thumb} alt="" width={88} height={88} className="h-[88px] w-[88px] shrink-0 rounded-2xl bg-white object-cover ring-1 ring-black/5" />
            ) : null}
            <div className="min-w-0 flex-1">
              <p className="text-[16px] font-semibold leading-snug">{product.title}</p>
              {product.variants.length > 1 && variant ? <p className="mt-0.5 text-[13px] text-neutral-500">{variant.label}</p> : null}
              <p className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                <span className="text-[20px] font-bold">{money(o.price)}</span>
                {compareAt ? (
                  <>
                    <span className="text-[14px] text-neutral-400 line-through">{money(compareAt)}</span>
                    <span className="co-a rounded-full px-2 py-0.5 text-[12px] font-bold">
                      {t.save} {number(Math.round(((compareAt - o.price) / compareAt) * 100))}%
                    </span>
                  </>
                ) : null}
              </p>
            </div>
          </div>

          {product.variants.length > 1 ? (
            <div className="mt-6">
              <p className="mb-2 text-[13px] font-semibold text-neutral-700">{optionName}</p>
              <div className="flex flex-wrap gap-2">
                {product.variants.map((v, i) => {
                  const soldOut = v.available <= 0;
                  return (
                    <button
                      key={v.label + i}
                      type="button"
                      aria-pressed={i === variantIndex}
                      disabled={soldOut}
                      onClick={() => setVariantIndex(i)}
                      className={`co-pick min-w-[52px] rounded-xl px-4 py-2.5 text-[15px] font-semibold ${soldOut ? 'cursor-not-allowed text-neutral-300 line-through' : 'text-neutral-900'}`}
                    >
                      {v.label}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="mt-6 flex items-center justify-between gap-4">
            <p className="text-[13px] font-semibold text-neutral-700">{t.quantity}</p>
            <div className="flex items-center rounded-full border border-neutral-300 bg-white">
              <button type="button" onClick={() => o.setQuantity((q) => Math.max(1, q - 1))} aria-label="−" className="flex h-11 w-11 items-center justify-center rounded-full text-xl text-neutral-700 hover:bg-neutral-100">
                −
              </button>
              <span className="w-8 text-center text-[16px] font-bold">{number(o.quantity)}</span>
              <button type="button" onClick={() => o.setQuantity((q) => Math.min(99, q + 1))} aria-label="+" className="flex h-11 w-11 items-center justify-center rounded-full text-xl text-neutral-700 hover:bg-neutral-100">
                +
              </button>
            </div>
          </div>
        </div>

        {/* Who it's for, where it goes, how it's paid. */}
        <div className="co-details space-y-8 px-5 py-8 sm:px-8">
          <Step n={1} title={t.details}>
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={t.name} icon={ICONS.user}>
                  <input required autoComplete="name" value={o.name} onChange={(e) => o.setName(e.target.value)} className={INPUT} />
                </Field>
                <Field label={t.phone} icon={ICONS.phone}>
                  <input required type="tel" inputMode="tel" autoComplete="tel" placeholder="01XXXXXXXXX" value={o.phone} onChange={(e) => o.setPhone(e.target.value)} className={INPUT} />
                </Field>
              </div>
              {o.checkout?.collectEmail ? (
                <Field label={t.email} icon={ICONS.mail}>
                  <input type="email" autoComplete="email" value={o.email} onChange={(e) => o.setEmail(e.target.value)} className={INPUT} />
                </Field>
              ) : null}
              <Field label={t.address} icon={ICONS.pin}>
                <textarea required rows={3} autoComplete="street-address" placeholder={t.addressHint} value={o.address} onChange={(e) => o.setAddress(e.target.value)} className={`${INPUT} resize-none`} />
              </Field>
            </div>
          </Step>

          <Step n={2} title={t.delivery}>
            <div role="radiogroup" aria-label={t.delivery} className="grid gap-2.5 sm:grid-cols-2">
              {o.shippingOptions.map((opt, i) => (
                <button
                  key={opt.label + i}
                  type="button"
                  role="radio"
                  aria-checked={i === o.shippingIndex}
                  onClick={() => o.setShippingIndex(i)}
                  className="co-pick flex items-center gap-3 rounded-xl px-4 py-3.5 text-left"
                >
                  <span className="co-dot h-5 w-5 shrink-0 rounded-full bg-white" />
                  <span className="min-w-0 flex-1 text-[15px] font-semibold">{opt.label}</span>
                  <span className="text-[14px] font-semibold text-neutral-600">{opt.cost ? money(opt.cost) : t.free}</span>
                </button>
              ))}
            </div>
          </Step>

          <Step n={3} title={t.payment}>
            <div role="radiogroup" aria-label={t.payment}>
              <div role="radio" aria-checked="true" className="co-pick flex items-center gap-3 rounded-xl px-4 py-3.5">
                <span className="co-dot h-5 w-5 shrink-0 rounded-full bg-white" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-semibold">{codLabel}</span>
                  <span className="block text-[13px] text-neutral-500">{t.codSub}</span>
                </span>
                <span className="text-neutral-500">
                  <Icon d={ICONS.cash} size={22} />
                </span>
              </div>
            </div>
          </Step>
        </div>

        {/* What it all costs, and the button. */}
        <div className="co-totals co-side px-5 pb-8 sm:px-8 sm:pb-8 min-[900px]:pt-2">
          <div className="rounded-2xl border border-neutral-200 bg-white p-5">
            <p className="mb-4 text-[15px] font-bold">{t.summary}</p>
            <dl className="space-y-2.5 text-[15px]">
              <div className="flex justify-between gap-4">
                <dt className="text-neutral-600">
                  {t.subtotal} × {number(o.quantity)}
                </dt>
                <dd className="font-semibold">{money(o.subtotal)}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-neutral-600">{t.shipping}</dt>
                <dd className="font-semibold">{o.shipping?.cost ? money(o.shipping.cost) : t.free}</dd>
              </div>
              <div className="flex items-baseline justify-between gap-4 border-t border-dashed border-neutral-300 pt-3.5">
                <dt className="text-[16px] font-bold">{t.total}</dt>
                <dd className="text-[24px] font-extrabold leading-none">{money(o.total)}</dd>
              </div>
            </dl>

            {o.status === 'error' && o.error ? <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-[14px] font-medium text-red-700">{o.error}</p> : null}

            <button
              type="submit"
              disabled={o.status === 'submitting' || o.outOfStock}
              className="co-a mt-5 flex h-14 w-full items-center justify-center gap-2 rounded-2xl px-5 text-[17px] font-bold disabled:cursor-not-allowed disabled:opacity-60"
            >
              {o.outOfStock ? t.soldOut : o.status === 'submitting' ? t.placing : buttonText}
              {o.outOfStock || o.status === 'submitting' ? null : <Icon d={ICONS.arrow} size={20} />}
            </button>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-[13px] text-neutral-500">
              <Icon d={ICONS.cash} size={16} />
              {t.codSub}
            </p>
          </div>
        </div>
      </form>
    </div>
  );
}

