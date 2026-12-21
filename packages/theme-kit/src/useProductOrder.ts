import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  fetchStorefrontCheckoutSettings, peekStorefrontCheckoutSettings,
  fetchStorefrontShippingSettings, peekStorefrontShippingSettings,
  submitStorefrontOrder,
  sendStorefrontPixelEvent,
  createIdempotencyKey,
  productSoldOut,
  type StorefrontProduct,
  type StorefrontVariant,
  type CheckoutSettings,
  type ShippingOption,
} from './api.js';
import { useAbandonedCheckoutDraft } from './useAbandonedCheckoutDraft.js';
import { trackPixelViewContent, trackPixelInitiateCheckout } from './metaPixel.js';

// Meta's pixel/CAPI value+currency fields want an ISO 4217 code, not the
// display symbol (e.g. "৳") stored in CheckoutSettings.currency — this
// storefront only ever prices in Taka today.
const PIXEL_CURRENCY = 'BDT';

/**
 * Everything a one-product order form does, without its looks: the store's
 * checkout and delivery settings, the shopper's details, ad tracking,
 * the abandoned-checkout draft, and sending the order (variant-aware
 * pricing/stock, idempotency key, honeypot). ProductOrderPanel and the
 * imported-page checkout both draw their own form around it, so both
 * behave identically server-side.
 */
export function useProductOrder({
  storeSlug,
  product,
  variant,
  variantIndex,
}: {
  storeSlug: string;
  product: StorefrontProduct;
  variant: StorefrontVariant | undefined;
  variantIndex: number;
}) {
  const [checkout, setCheckout] = useState<CheckoutSettings | null>(() => peekStorefrontCheckoutSettings(storeSlug));
  const [shippingSettings, setShippingSettings] = useState(() => peekStorefrontShippingSettings(storeSlug));
  const [quantity, setQuantity] = useState(1);
  const [shippingIndex, setShippingIndex] = useState(0);
  const [name, setNameState] = useState('');
  const [phone, setPhoneState] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddressState] = useState('');
  const [website, setWebsite] = useState(''); // honeypot — real shoppers never see or fill this
  const [status, setStatus] = useState<'idle' | 'submitting' | 'sent' | 'error'>('idle');
  const [error, setError] = useState('');
  const idempotencyKeyRef = useRef(createIdempotencyKey());

  useEffect(() => {
    let cancelled = false;
    fetchStorefrontCheckoutSettings(storeSlug).then((c) => {
      if (!cancelled) setCheckout(c);
    });
    return () => {
      cancelled = true;
    };
  }, [storeSlug]);

  useEffect(() => {
    let cancelled = false;
    fetchStorefrontShippingSettings(storeSlug).then((s) => {
      if (!cancelled) setShippingSettings(s);
    });
    return () => {
      cancelled = true;
    };
  }, [storeSlug]);

  // ViewContent — fired once per product page view, matching the id sent to
  // the server-side CAPI event below so Meta dedupes the two into one event.
  // Guarded per product so a re-run of the effect (React StrictMode, a
  // remount) can't send a second ViewContent for the same view.
  const viewTracked = useRef<string | null>(null);
  useEffect(() => {
    if (viewTracked.current === product.id) return;
    viewTracked.current = product.id;
    const eventId = createIdempotencyKey();
    const value = variant?.price ?? product.price ?? 0;
    trackPixelViewContent(eventId, product.id, value, PIXEL_CURRENCY);
    sendStorefrontPixelEvent(storeSlug, {
      eventName: 'ViewContent',
      eventId,
      contentIds: [product.id],
      value,
      numItems: 1,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeSlug, product.id]);

  const currency = checkout?.currency || '৳';
  const shippingOptions: ShippingOption[] = shippingSettings?.options?.length ? shippingSettings.options : [{ label: 'Inside Dhaka', cost: 0 }];
  const hasVariants = product.variants.length > 0;
  const price = variant?.price ?? product.price ?? 0;
  const outOfStock = hasVariants ? typeof variant?.available === 'number' && variant.available <= 0 : productSoldOut(product);
  const shipping = shippingOptions[shippingIndex] ?? shippingOptions[0];
  const subtotal = price * quantity;
  const total = subtotal + (shipping?.cost ?? 0);

  // InitiateCheckout — fired the moment the shopper starts filling in the
  // order form (first keystroke in any of name/phone/address), not on
  // submit. Someone who fills the form but abandons before submitting is a
  // valuable retargeting audience that a submit-time-only event would miss
  // entirely, so this fires as early as real purchase intent shows up.
  const checkoutStartedRef = useRef(false);
  function markCheckoutStarted() {
    if (checkoutStartedRef.current) return;
    checkoutStartedRef.current = true;
    const eventId = createIdempotencyKey();
    trackPixelInitiateCheckout(eventId, product.id, total, PIXEL_CURRENCY, quantity);
    sendStorefrontPixelEvent(storeSlug, {
      eventName: 'InitiateCheckout',
      eventId,
      contentIds: [product.id],
      value: total,
      numItems: quantity,
      customerPhone: phone,
    });
  }
  function setName(v: string) {
    markCheckoutStarted();
    setNameState(v);
  }
  function setPhone(v: string) {
    markCheckoutStarted();
    setPhoneState(v);
  }
  function setAddress(v: string) {
    markCheckoutStarted();
    setAddressState(v);
  }

  const { markConverted } = useAbandonedCheckoutDraft(storeSlug, {
    key: idempotencyKeyRef.current,
    productId: product.id,
    variantIndex: hasVariants ? variantIndex : null,
    quantity,
    name,
    phone,
    address,
    shippingLabel: shipping?.label ?? '',
    shippingCost: shipping?.cost ?? 0,
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (outOfStock) {
      setError('This item is out of stock.');
      setStatus('error');
      return;
    }
    setStatus('submitting');
    setError('');
    const result = await submitStorefrontOrder(storeSlug, {
      productId: product.id,
      variantIndex: hasVariants ? variantIndex : null,
      quantity,
      name,
      phone,
      email,
      address,
      shippingLabel: shipping?.label ?? '',
      shippingCost: shipping?.cost ?? 0,
      idempotencyKey: idempotencyKeyRef.current,
      website,
    });
    if (result.ok && result.orderId) {
      markConverted();
      window.location.href = `/order-confirmed/${result.orderId}?store=${encodeURIComponent(storeSlug)}`;
    } else if (result.ok) {
      setStatus('sent');
    } else {
      setStatus('error');
      setError(result.message ?? 'Could not place order. Please try again.');
    }
  }

  return {
    checkout,
    currency,
    shippingOptions,
    shippingIndex,
    setShippingIndex,
    shipping,
    quantity,
    setQuantity,
    name,
    setName,
    phone,
    setPhone,
    email,
    setEmail,
    address,
    setAddress,
    website,
    setWebsite,
    status,
    error,
    submit,
    price,
    subtotal,
    total,
    outOfStock,
  };
}
