import { money as format } from '@/lib/format';
import type { PageLanguage, PagePictureNote, PromptProduct } from './prompt';

const money = (amount: number) => format(amount, '৳');

export interface PromptCollection {
  name: string;
  handle: string;
}

/** Products shown to the AI as examples. The store fills in the real ones. */
const SAMPLE_PRODUCTS = 8;

/** Everything an AI (Claude, Gemini...) needs to write a whole store theme that imports without changes. */
export function buildThemePrompt({
  storeName,
  language,
  wishes,
  origin,
  products,
  collections,
  extra = [],
}: {
  storeName: string;
  language: PageLanguage;
  wishes: string;
  origin: string;
  products: PromptProduct[];
  collections: PromptCollection[];
  extra?: PagePictureNote[];
}): string {
  const link = (url: string) => (url.startsWith('/') ? origin + url : url);
  const sample = products.slice(0, SAMPLE_PRODUCTS);
  const productLines = sample.map((p) => {
    const picture = p.media?.find((m) => m.type !== 'video' && m.type !== '3d');
    const was = p.price && p.compareAtPrice && p.compareAtPrice > p.price ? `, was ${money(p.compareAtPrice)}` : '';
    return `- ${p.title}${p.price ? `: ${money(p.price)}${was}` : ''}${picture ? `, picture ${link(picture.url)}` : ''} (link /products/${p.handle})`;
  });
  const collectionLines = collections.slice(0, 20).map((c) => `- ${c.name} (link /collections/${c.handle}, handle ${c.handle})`);

  return [
    `Design a complete online store theme for my shop "${storeName}" in Bangladesh. Most shoppers are on their phones, often coming from Facebook, and pay cash on delivery.`,
    '',
    'ABOUT MY SHOP',
    sample.length ? `Some of my products (my store fills in the real ones, with their real prices and pictures):\n${productLines.join('\n')}` : 'I haven’t added products yet. Design for typical products of this kind of shop.',
    collectionLines.length ? `My collections:\n${collectionLines.join('\n')}` : 'Collections: none yet.',
    ...(extra.length
      ? ['', 'MY PICTURES FOR THE THEME (use these links exactly, where they fit best: banners, logo, sections)', ...extra.map((m, i) => `${i + 1}. ${link(m.url)}${m.note.trim() ? ` (${m.note.trim()})` : ''}`)]
      : []),
    '',
    'WHAT I WANT',
    `Language: ${language}`,
    wishes.trim() || 'A clean, modern design that fits my products and makes shoppers trust the shop.',
    '',
    'HOW THE FILE IS BUILT',
    'Give me ONE complete HTML file, from <!DOCTYPE html> to </html>, holding all the pages of the theme one after another. My store cuts it into parts and shows the header, one page and the footer together. Mark the parts exactly like this:',
    '<header data-zs-part="header"> the top of every page: logo or shop name, menu, a link to the cart </header>',
    '<main data-zs-part="home"> the homepage </main>',
    '<main data-zs-part="product"> the page of one product </main>',
    '<main data-zs-part="collection"> the page listing one collection’s products </main>',
    '<footer data-zs-part="footer"> the bottom of every page </footer>',
    '',
    'REAL PRODUCTS: my store fills these tags with live data, so never type product names, prices or product pictures yourself.',
    '1. A product list: <div data-zs-products="newest" data-zs-limit="8"> with exactly ONE product card inside. The store repeats the card for each product. Other lists: "sale" (products with a discount), "collection:HANDLE" (one collection, with a handle from my list), "related" (on the product page), "this-collection" (on the collection page). Put sections that only make sense with products, like a sale section, inside an element with data-zs-hide-empty, so they disappear when empty.',
    '2. Inside a card, and on the product page itself, use these fields: data-zs="title", data-zs="price", data-zs="compare-price" (the old price, crossed out), data-zs="discount" (write the text with {n} for the percent, like "{n}% off"), <img data-zs="image"> and <img data-zs="image-2"> (second picture, for a hover effect), <a data-zs="link"> (goes to the product), data-zs="description" (product page only), data-zs="sold-out" and data-zs="in-stock" (shown only when that is true), and <button data-zs="add-to-cart"> on cards.',
    '3. Collection lists: <div data-zs-collections data-zs-limit="6"> with ONE card inside, using <a data-zs="link">, <img data-zs="image">, data-zs="title" and data-zs="count" (number of products). On the collection page, data-zs="title" and data-zs="count" outside a list show that collection.',
    '4. On the product page, show the product’s pictures with <img data-zs="image"> and a picture strip: <div data-zs-images> with ONE <img> inside. Then put <div data-zs-buy></div> right under the price: my store puts its own buy box there, with options, quantity, Order now and Add to cart. Do not make those buttons yourself.',
    '5. Anywhere: data-zs="store-name", data-zs="year", and in the header <a href="/cart" data-zs="cart-link">…<span data-zs="cart-count">0</span></a>.',
    '6. Links: the homepage is "/", a collection is "/collections/HANDLE", a product page is reached with data-zs="link". Use real collection handles from my list in the menu.',
    '7. To link to every product in the shop, use "/collections/all". Do not build page numbers or a "load more" button on the collection page: my store adds page numbers under the products by itself.',
    '8. Put the colour of the main buttons on <body>, like <body data-zs-button-color="#111111" data-zs-button-text="#ffffff">, so the buy box matches.',
    '',
    'RULES',
    '1. CSS goes in one <style> tag. If you need JavaScript (a menu button, a slider), use a short plain <script> tag. No React, JSX, Tailwind, icon packs or other libraries. Google Fonts are fine.',
    '2. Do not build a cart, checkout, order form or phone and address fields: my store has its own.',
    '3. Design for a 390px wide phone first, then make it look good on a computer. Nothing may scroll sideways. The header menu must work on phones.',
    '4. Keep it fast: no pictures written into the code, and icons as small inline SVG.',
    '5. Be honest. Do not invent reviews, ratings, customer numbers, discounts, countdowns, certificates or guarantees.',
    '6. Where the theme needs a picture I haven’t given you (a banner, a background), don’t use stock photo or placeholder links. Use an <img> tag (not a CSS background) like this, numbered ai-1, ai-2 and so on: <img src="ai-1.jpg" alt="short description" data-ai-picture="detailed description to make this picture with an image AI: subject, setting, light, style, and shape such as 16:9 or square">. I will make them and add them later.',
    '7. After the code, tell me in a few lines what you made, and anything you need from me.',
  ].join('\n');
}
