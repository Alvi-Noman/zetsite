import { useState } from 'react';
import { addToCart, formatMoney, isSoldOut, productPrice, QuantityStepper, simpleStock, storeHref, type StorefrontProduct } from '@zetsite/theme-kit';

// The store's own buy box on a coded theme's product page: options, quantity,
// add to cart and buy now. It sits in a shadow root (see Isolated.tsx), so the
// theme's CSS can't break it; the button takes the theme's colour as --a / --af.

const WORDS = {
  bn: { option: 'অপশন', quantity: 'পরিমাণ', add: 'কার্টে যোগ করুন', buy: 'এখনই অর্ডার করুন', soldOut: 'স্টক শেষ', few: 'আর মাত্র {n}টি আছে', delivery: 'ডেলিভারি চার্জ চেকআউটে যোগ হবে। পণ্য হাতে পেয়ে টাকা দিন।' },
  en: { option: 'Option', quantity: 'Quantity', add: 'Add to cart', buy: 'Buy now', soldOut: 'Sold out', few: 'Only {n} left', delivery: 'Delivery is added at checkout. Pay when it arrives.' },
};

export const BUY_BOX_CSS = '.bb-a{background:var(--a);color:var(--af)}.bb-o{border-color:var(--a);color:var(--a)}.bb-on{background:var(--a);border-color:var(--a);color:var(--af)}';

const firstAvailable = (p: StorefrontProduct) => Math.max(0, p.variants.findIndex((v) => v.available > 0));

export function CodedBuyBox({ storeSlug, product, bangla }: { storeSlug: string; product: StorefrontProduct; bangla: boolean }) {
  const t = bangla ? WORDS.bn : WORDS.en;
  const [index, setIndex] = useState(() => firstAvailable(product));
  const [quantity, setQuantity] = useState(1);
  const variants = product.variants;
  const variant = variants[index];
  const hasVariants = variants.length > 0;
  const available = hasVariants ? (variant?.available ?? 0) : (simpleStock(product) ?? Infinity);
  const soldOut = hasVariants ? available <= 0 : isSoldOut(product);
  const price = variant?.price ?? productPrice(product);

  function add() {
    if (soldOut) return;
    addToCart(storeSlug, {
      productId: product.id,
      handle: product.handle,
      title: product.title,
      image: variant?.image ?? product.media?.[0]?.url ?? null,
      variantIndex: hasVariants ? index : null,
      variantLabel: variant?.label ?? null,
      unitPrice: price,
      compareAtPrice: product.compareAtPrice ?? null,
      quantity,
      maxQuantity: Number.isFinite(available) ? available : null,
    });
  }

  function buy() {
    if (soldOut) return;
    // Straight to checkout with this item, leaving the cart as it is.
    window.location.href = storeHref(`/checkout?buy=${encodeURIComponent(`${product.id}:${hasVariants ? index : '-'}:${quantity}`)}`);
  }

  return (
    <div className="space-y-4 text-left">
      {variants.length > 1 ? (
        <fieldset>
          <legend className="mb-2 text-sm font-semibold text-neutral-800">
            {product.options?.length ? product.options.map((o) => o.name).join(' / ') : t.option}: <span className="font-normal text-neutral-600">{variant?.label}</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {variants.map((v, i) => (
              <button
                key={v.label || i}
                type="button"
                aria-pressed={i === index}
                onClick={() => {
                  setIndex(i);
                  setQuantity(1);
                }}
                className={`min-w-[44px] rounded-lg border px-3.5 py-2 text-sm font-medium ${i === index ? 'bb-on' : 'border-neutral-300 bg-white text-neutral-800'} ${v.available > 0 ? '' : 'line-through opacity-50'}`}
              >
                {v.label}
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}
      {hasVariants && available > 0 && available <= 5 ? <p className="text-sm font-medium text-amber-700">{t.few.replace('{n}', String(available))}</p> : null}
      <div className="flex items-center gap-3">
        <span className="text-sm font-semibold text-neutral-800">{t.quantity}</span>
        <QuantityStepper value={quantity} onChange={setQuantity} max={hasVariants ? available : null} />
        {quantity > 1 ? <span className="text-sm text-neutral-600">{formatMoney(price * quantity)}</span> : null}
      </div>
      <div className="grid gap-2.5 sm:grid-cols-2">
        <button type="button" disabled={soldOut} onClick={buy} className="bb-a h-12 rounded-xl px-5 text-base font-semibold disabled:opacity-50">
          {soldOut ? t.soldOut : t.buy}
        </button>
        <button type="button" disabled={soldOut} onClick={add} className="bb-o h-12 rounded-xl border-2 bg-white px-5 text-base font-semibold disabled:opacity-50">
          {t.add}
        </button>
      </div>
      <p className="text-xs text-neutral-500">{t.delivery}</p>
    </div>
  );
}
