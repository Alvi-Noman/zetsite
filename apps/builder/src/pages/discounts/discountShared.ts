import { money } from '@/lib/format';

export type DiscountStatus = 'active' | 'scheduled' | 'expired' | 'used_up' | 'disabled';

export interface Discount {
  id: string;
  code: string;
  type: 'percentage' | 'fixed' | 'free_shipping';
  value: number;
  appliesTo: 'order' | 'products' | 'collections';
  productIds: string[];
  collectionIds: string[];
  minimum: { type: 'none' } | { type: 'amount' | 'quantity'; value: number };
  usageLimit: number | null;
  oncePerCustomer: boolean;
  startsAt: string;
  endsAt: string | null;
  disabled: boolean;
  usageCount: number;
  status: DiscountStatus;
  orders: number;
  sales: number;
  discounted: number;
}

export const STATUS: Record<DiscountStatus, { label: string; tone: 'success' | 'info' | 'neutral' | 'warning' }> = {
  active: { label: 'Active', tone: 'success' },
  scheduled: { label: 'Scheduled', tone: 'info' },
  expired: { label: 'Expired', tone: 'neutral' },
  used_up: { label: 'Used up', tone: 'warning' },
  disabled: { label: 'Off', tone: 'neutral' },
};

/** "10% off 3 products · Minimum ৳600 · Once per customer", like Shopify's summary. */
export function describeDiscount(
  d: Pick<Discount, 'type' | 'value' | 'appliesTo' | 'productIds' | 'collectionIds' | 'minimum' | 'oncePerCustomer' | 'usageLimit'>,
  currency: string,
): string {
  const target =
    d.appliesTo === 'products'
      ? `${d.productIds.length} ${d.productIds.length === 1 ? 'product' : 'products'}`
      : d.appliesTo === 'collections'
        ? `${d.collectionIds.length} ${d.collectionIds.length === 1 ? 'collection' : 'collections'}`
        : 'entire order';
  const parts = [
    d.type === 'free_shipping' ? 'Free shipping' : d.type === 'percentage' ? `${d.value}% off ${target}` : `${money(d.value, currency)} off ${target}`,
  ];
  if (d.minimum.type === 'amount') parts.push(`Minimum ${money(d.minimum.value, currency)}`);
  if (d.minimum.type === 'quantity') parts.push(`Minimum ${d.minimum.value} items`);
  if (d.usageLimit !== null) parts.push(`${d.usageLimit} uses`);
  if (d.oncePerCustomer) parts.push('Once per customer');
  return parts.join(' · ');
}

/** A link that applies the code at checkout (Shopify's "shareable link"). */
export function discountLink(host: string, code: string): string {
  return `https://${host}/?discount=${encodeURIComponent(code)}`;
}

/** A code that's easy to read out: no 0/O or 1/I. */
export function randomCode(): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  return [...bytes].map((b) => letters[b % letters.length]).join('');
}
