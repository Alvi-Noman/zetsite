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

/** A picture the merchant added for this page, with what it's for. */
export interface PagePictureNote {
  url: string;
  note: string;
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
  extra = [],
}: {
  product: PromptProduct;
  storeName: string;
  language: PageLanguage;
  wishes: string;
  origin: string;
  extra?: PagePictureNote[];
}): string {
  const link = (url: string) => (url.startsWith('/') ? origin + url : url);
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
      ? `Product pictures (use these links exactly):\n${pictures.map((m) => `- ${link(m.url)}`).join('\n')}`
      : 'Product pictures: none yet.',
    ...(extra.length
      ? ['', 'MY PICTURES FOR THIS PAGE (use these links exactly, where they fit best)', ...extra.map((m, i) => `${i + 1}. ${link(m.url)}${m.note.trim() ? ` (${m.note.trim()})` : ''}`)]
      : []),
    '',
    'WHAT I WANT',
    `Language: ${language}`,
    wishes.trim() || 'A modern, bold design that fits the product.',
    '',
    'RULES',
    '1. Give me one complete HTML file, from <!DOCTYPE html> to </html>. CSS goes in one <style> tag. If you need JavaScript, use a short plain <script> tag. No React, JSX, Tailwind, icon packs or other libraries. Google Fonts are fine.',
    '2. Make only the selling part of the page. My store adds its own checkout at the end, below everything you make: the product, order form, delivery charges and cash on delivery, on a white card. So do not build an order form, cart, checkout, price summary or phone and address fields.',
    '3. Every order button is a link to the checkout: <a href="#order">. Do not use id="order" yourself.',
    '4. Design for a 390px wide phone first, then make it look good on a computer. Nothing may scroll sideways.',
    '5. Keep it fast: no slider libraries, no pictures written into the code, and icons as small inline SVG.',
    '6. Be honest. Do not invent reviews, ratings, customer numbers, discounts, countdowns, certificates or guarantees. If something is missing, tell me after the code.',
    '7. Set a good <title> and <meta name="description">.',
    '8. Where the page needs a picture I haven\'t given you, don\'t use stock photo or placeholder links. Use an <img> tag (not a CSS background) like this, numbered ai-1, ai-2 and so on: <img src="ai-1.jpg" alt="short description" data-ai-picture="detailed description to make this picture with an image AI: subject, setting, light, style, and shape such as square or 4:5">. Never show the product itself in these; I will make them and add them later.',
  ].join('\n');
}
