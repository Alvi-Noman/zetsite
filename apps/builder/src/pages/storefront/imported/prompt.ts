import { money as format } from '@/lib/format';

const money = (amount: number) => format(amount, '৳');

export interface PromptProduct {
  id: string;
  /** The store looks products up by handle, so order forms save it. */
  handle: string;
  title: string;
  description?: string;
  price?: number | null;
  compareAtPrice?: number | null;
  media?: { url: string; type?: string }[];
  variants?: { label: string; price?: number | null }[];
}

export const LANGUAGES = ['Bangla', 'English', 'Bangla with common English words'] as const;
export type PageLanguage = (typeof LANGUAGES)[number];

const plain = (html: string) => (new DOMParser().parseFromString(html, 'text/html').body.textContent ?? '').replace(/\s+/g, ' ').trim();

/** Everything an AI (Claude, Gemini...) needs to write a page that imports without changes. */
export function buildPrompt({
  product,
  storeName,
  language,
  wishes,
  origin,
}: {
  product: PromptProduct;
  storeName: string;
  language: PageLanguage;
  wishes: string;
  origin: string;
}): string {
  const about = plain(product.description ?? '').slice(0, 2000);
  const pictures = (product.media ?? []).filter((m) => m.type !== 'video' && m.type !== '3d').slice(0, 12);
  const variants = (product.variants ?? []).filter((v) => v.label);
  const was = product.price && product.compareAtPrice && product.compareAtPrice > product.price ? ` (was ${money(product.compareAtPrice)})` : '';
  return [
    `Make a landing page that sells this product from my online store "${storeName}" in Bangladesh. Most shoppers come from Facebook ads, on their phones, and pay cash on delivery.`,
    '',
    'PRODUCT',
    `Name: ${product.title}`,
    ...(product.price ? [`Price: ${money(product.price)}${was}`] : []),
    ...(variants.length ? [`Options: ${variants.map((v) => v.label).join(', ')}`] : []),
    ...(about ? [`About: ${about}`] : []),
    pictures.length
      ? `Pictures (use only these links):\n${pictures.map((m) => `- ${m.url.startsWith('/') ? origin + m.url : m.url}`).join('\n')}`
      : 'Pictures: none yet. Design the page without photos.',
    '',
    'WHAT I WANT',
    `Language: ${language}`,
    wishes.trim() || 'A modern, bold design that fits the product.',
    '',
    'RULES',
    '1. Give me one complete HTML file, from <!DOCTYPE html> to </html>. CSS goes in one <style> tag. If you need JavaScript, use a short plain <script> tag. No React, JSX, Tailwind, icon packs or other libraries. Google Fonts are fine.',
    '2. Make only the selling part of the page. My store adds its own checkout at the end, below everything you make: a white card with the order form, cash on delivery and delivery charges. So do not build an order form, cart, checkout, price summary or phone and address fields.',
    '3. Every order button is a link to the checkout: <a href="#order">. Do not use id="order" yourself.',
    '4. Design for a 390px wide phone first, then make it look good on a computer. Nothing may scroll sideways.',
    '5. Keep it fast: no slider libraries, no pictures written into the code, and icons as small inline SVG.',
    '6. Be honest. Do not invent reviews, ratings, customer numbers, discounts, countdowns, certificates or guarantees. If something is missing, tell me after the code.',
    '7. Set a good <title> and <meta name="description">.',
  ].join('\n');
}
