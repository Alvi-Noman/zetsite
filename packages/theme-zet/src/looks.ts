import type { ZetThemeId } from '@zetsite/shared';

/**
 * What makes one industry theme look different from the next. Everything here
 * ships to shoppers, so keep it small; example products, photos and homepage
 * text are in content/, which only the admin loads.
 */
export interface ZetLook {
  /** Buttons, prices and the menu bar. Must carry white text. */
  primary: string;
  /** Small highlights with dark text on them: discount tags. zetsite's lime unless the trade has its own colour. */
  accent?: string;
  /** Logo left with a wide search box, or a centred logo for boutique shops. */
  header: 'search' | 'center';
  nav: 'primary' | 'dark' | 'light';
  /** Banner alone, with two small banners beside it, or with the category list beside it. */
  hero: 'wide' | 'side' | 'menu';
  categories: 'circle' | 'square' | 'card';
  /** Product photo shape. */
  photo: 'square' | 'portrait';
  card: 'border' | 'plain' | 'soft';
  align: 'left' | 'center';
  /** Order button with a cart button beside it, or the order button alone. */
  actions: 'split' | 'full';
  radius: number;
  columns?: number;
  /** Shows option values on the card after this word, e.g. sizes. */
  optionsLabel?: string;
  /** Order button text. */
  cta?: string;
  /** Payment note on the product page, where cash on delivery isn't the rule. */
  payment?: string;
  perks?: string[];
}

export const ZET_LIME = '#C8FF2E';
export const ORDER_NOW = 'অর্ডার করুন';

export const ZET_LOOKS: Record<ZetThemeId, ZetLook> = {
  'zet-gadget': { primary: '#1557D6', header: 'search', nav: 'primary', hero: 'side', categories: 'square', photo: 'square', card: 'border', align: 'left', actions: 'split', radius: 10 },
  'zet-fashion': { primary: '#8C1C3A', header: 'center', nav: 'light', hero: 'wide', categories: 'card', photo: 'portrait', card: 'plain', align: 'center', actions: 'full', radius: 0, optionsLabel: 'সাইজ' },
  'zet-shoes': { primary: '#C2410C', header: 'search', nav: 'dark', hero: 'wide', categories: 'card', photo: 'square', card: 'soft', align: 'left', actions: 'full', radius: 14, optionsLabel: 'সাইজ' },
  'zet-fit': { primary: '#141414', header: 'search', nav: 'dark', hero: 'wide', categories: 'square', photo: 'square', card: 'border', align: 'left', actions: 'split', radius: 4 },
  'zet-cover': { primary: '#6D28D9', header: 'search', nav: 'light', hero: 'wide', categories: 'circle', photo: 'portrait', card: 'soft', align: 'center', actions: 'full', radius: 16, columns: 5 },
  'zet-china': {
    primary: '#C81E1E',
    header: 'search',
    nav: 'primary',
    hero: 'menu',
    categories: 'square',
    photo: 'square',
    card: 'border',
    align: 'left',
    actions: 'full',
    radius: 6,
    columns: 5,
    cta: 'প্রি-অর্ডার করুন',
    payment: 'প্রি-অর্ডারের জন্য কিছু টাকা অগ্রিম দিতে হতে পারে, বাকিটা পণ্য হাতে পেয়ে। অর্ডারের পর আমরা ফোনে বিস্তারিত জানাব।',
    perks: ['🚢 চীন থেকে আমদানি', '📦 সারা দেশে ডেলিভারি', '🔍 পাঠানোর আগে যাচাই', '💬 ফোনে আপডেট'],
  },
  'zet-beauty': { primary: '#BE185D', header: 'center', nav: 'light', hero: 'wide', categories: 'circle', photo: 'square', card: 'plain', align: 'center', actions: 'full', radius: 18 },
  'zet-home': { primary: '#0F766E', header: 'search', nav: 'primary', hero: 'side', categories: 'card', photo: 'square', card: 'border', align: 'left', actions: 'split', radius: 8 },
  'zet-kids': { primary: '#1F2A44', accent: '#FFC928', header: 'search', nav: 'light', hero: 'wide', categories: 'circle', photo: 'square', card: 'soft', align: 'center', actions: 'full', radius: 22 },
  'zet-food': { primary: '#15803D', header: 'search', nav: 'primary', hero: 'wide', categories: 'circle', photo: 'square', card: 'border', align: 'center', actions: 'full', radius: 12, optionsLabel: 'ওজন' },
  'zet-bags': { primary: '#8A5A2B', header: 'center', nav: 'light', hero: 'wide', categories: 'card', photo: 'portrait', card: 'plain', align: 'left', actions: 'full', radius: 2, columns: 3 },
  'zet-mart': { primary: '#1E3A8A', header: 'search', nav: 'primary', hero: 'menu', categories: 'square', photo: 'square', card: 'border', align: 'left', actions: 'split', radius: 6, columns: 5 },
  'zet-modest': { primary: '#6B2153', header: 'center', nav: 'light', hero: 'wide', categories: 'circle', photo: 'portrait', card: 'plain', align: 'center', actions: 'full', radius: 8, optionsLabel: 'লম্বা' },
  'zet-jewel': { primary: '#7A5B12', header: 'center', nav: 'dark', hero: 'wide', categories: 'circle', photo: 'square', card: 'plain', align: 'center', actions: 'full', radius: 0 },
  'zet-attar': { primary: '#92400E', header: 'center', nav: 'dark', hero: 'wide', categories: 'square', photo: 'portrait', card: 'soft', align: 'center', actions: 'full', radius: 6, optionsLabel: 'পরিমাণ' },
  'zet-books': { primary: '#5B3A1E', header: 'search', nav: 'light', hero: 'side', categories: 'square', photo: 'portrait', card: 'plain', align: 'left', actions: 'split', radius: 4, columns: 5 },
  'zet-grocery': { primary: '#2C741D', header: 'search', nav: 'light', hero: 'menu', categories: 'circle', photo: 'square', card: 'border', align: 'left', actions: 'split', radius: 12, columns: 5, optionsLabel: 'ওজন' },
  'zet-auto': { primary: '#991B1B', header: 'search', nav: 'dark', hero: 'wide', categories: 'square', photo: 'square', card: 'border', align: 'left', actions: 'split', radius: 2 },
  'zet-furniture': { primary: '#5A3D28', header: 'center', nav: 'light', hero: 'wide', categories: 'card', photo: 'square', card: 'plain', align: 'left', actions: 'full', radius: 4, columns: 3 },
  'zet-plants': { primary: '#14532D', header: 'search', nav: 'light', hero: 'wide', categories: 'circle', photo: 'portrait', card: 'soft', align: 'center', actions: 'full', radius: 20 },
  'zet-watch': { primary: '#1F2937', header: 'center', nav: 'dark', hero: 'wide', categories: 'card', photo: 'square', card: 'soft', align: 'center', actions: 'full', radius: 2 },
  'zet-computer': { primary: '#0B647F', header: 'search', nav: 'dark', hero: 'menu', categories: 'square', photo: 'square', card: 'border', align: 'left', actions: 'split', radius: 6, columns: 5 },
  'zet-electric': { primary: '#0369A1', header: 'search', nav: 'primary', hero: 'side', categories: 'square', photo: 'square', card: 'border', align: 'left', actions: 'split', radius: 8 },
  'zet-pets': { primary: '#A34709', header: 'search', nav: 'light', hero: 'wide', categories: 'circle', photo: 'square', card: 'soft', align: 'left', actions: 'split', radius: 18 },
  'zet-cake': { primary: '#B4235A', header: 'center', nav: 'light', hero: 'wide', categories: 'circle', photo: 'square', card: 'soft', align: 'center', actions: 'full', radius: 20, optionsLabel: 'ওজন' },
  'zet-craft': { primary: '#9A3324', header: 'center', nav: 'light', hero: 'wide', categories: 'card', photo: 'portrait', card: 'plain', align: 'left', actions: 'full', radius: 0, columns: 3 },
  'zet-gift': { primary: '#BE123C', header: 'search', nav: 'primary', hero: 'side', categories: 'circle', photo: 'square', card: 'border', align: 'center', actions: 'full', radius: 14 },
  'zet-sports': { primary: '#0B7A3E', header: 'search', nav: 'dark', hero: 'wide', categories: 'card', photo: 'portrait', card: 'soft', align: 'left', actions: 'full', radius: 4, optionsLabel: 'সাইজ' },
  'zet-islamic': { primary: '#065F46', header: 'center', nav: 'primary', hero: 'wide', categories: 'circle', photo: 'square', card: 'border', align: 'center', actions: 'full', radius: 8 },
  'zet-tools': { primary: '#1C1917', accent: '#FFB703', header: 'search', nav: 'dark', hero: 'menu', categories: 'square', photo: 'square', card: 'border', align: 'left', actions: 'split', radius: 2 },
};
