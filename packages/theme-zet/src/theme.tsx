import type { ZetThemeId } from '@zetsite/shared';
import { classicTheme } from '@zetsite/theme-classic';
import {
  createSectionRegistry,
  createShopCollectionPage,
  createShopSearchPage,
  createStoreProductTemplate,
  framed,
  SHOP_BLOCKS,
  SHOP_SECTIONS,
  type ShopListLabels,
  type ProductPageLabels,
  type Theme,
} from '@zetsite/theme-kit';
import { createZetCard, gridClass } from './card.js';
import { createHeader, topBarSection } from './header.js';
import { ORDER_NOW, ZET_LIME, type ZetLook } from './looks.js';
import {
  finderGroupBlock,
  finderSection,
  footerSection,
  infoTableSection,
  shortcutBlock,
  shortcutsSection,
  stepBlock,
  stepsSection,
  whyPanelSection,
  ZetHeading,
} from './sections.js';
import type { ZetDemo } from './shared.js';
import { createBanner, createCategories, createFlashSale, createProductRow, sideBannerBlock, slideBlock } from './shop.js';

const LIST_LABELS: ShopListLabels = {
  sort: 'সাজান',
  featured: 'নতুন আগে',
  priceLow: 'দাম: কম থেকে বেশি',
  priceHigh: 'দাম: বেশি থেকে কম',
  name: 'নাম অনুযায়ী',
  any: 'সব',
  inStock: 'স্টকে আছে',
  noMatch: 'এই ফিল্টারে কোনো পণ্য নেই',
  empty: 'এই ক্যাটাগরিতে এখনো কোনো পণ্য নেই',
  clear: 'ফিল্টার মুছুন',
  missing: 'ক্যাটাগরিটি পাওয়া যায়নি',
  back: 'হোমে ফিরে যান',
  searchTitle: 'খোঁজার ফলাফল',
  searchEmpty: 'কোনো পণ্য পাওয়া যায়নি। অন্য নামে খুঁজে দেখুন।',
};

const productLabels = (look: ZetLook): ProductPageLabels => ({
  home: 'হোম',
  save: '{n} সাশ্রয়',
  deliveryNote: 'ডেলিভারি চার্জ চেকআউটে যোগ হবে।',
  option: 'অপশন',
  soldOut: 'স্টক শেষ',
  soldOutNote: 'এই অপশনটি এখন স্টকে নেই।',
  lowStock: 'আর মাত্র {n}টি আছে',
  inStock: 'স্টকে আছে',
  addToCart: 'কার্টে যোগ করুন',
  buyNow: look.cta ?? ORDER_NOW,
  perks: look.perks ?? ['🚚 সারা দেশে ডেলিভারি', '💵 ক্যাশ অন ডেলিভারি', '🔒 নিরাপদ অর্ডার', '💬 ফোনে সহায়তা'],
  description: 'বিস্তারিত',
  noDescription: 'এখনো কোনো বিবরণ দেওয়া হয়নি।',
  delivery: 'ডেলিভারি',
  free: 'ফ্রি',
  payment: 'পেমেন্ট',
  paymentText: look.payment ?? 'পণ্য হাতে পেয়ে টাকা দিন।',
  share: 'শেয়ার করুন',
  copied: 'লিংক কপি হয়েছে ✓',
  related: 'আরও দেখুন',
  recent: 'সম্প্রতি দেখেছেন',
  missing: 'পণ্যটি এখন পাওয়া যাচ্ছে না',
  continueShopping: 'অন্য পণ্য দেখুন',
});

const TITLE = 'text-[26px] leading-[1.35] md:text-[34px]';

/** Looser lines than the shared sections' English headings use. */
const BANGLA_LINES = '[&_:is(h1,h2,h3)]:!leading-[1.35]';

/** Themes with a centred logo centre every section title too. */
const CENTERED_TITLES = '[&_.zet-title]:flex-col [&_.zet-title]:items-center [&_.zet-title]:text-center';

/**
 * Builds one industry theme from its look. `examples` are the products and
 * categories shown in the admin before a shop has its own.
 */
export function createZetTheme(id: ZetThemeId, name: string, look: ZetLook, examples: ZetDemo): Theme {
  const Card = createZetCard(look);
  const list = { look: 'panel' as const, Card, gridClass: gridClass(look.columns ?? 4), titleClass: TITLE, labels: LIST_LABELS };
  const button = 'zs-btn h-12 px-6 text-base font-semibold disabled:cursor-not-allowed disabled:opacity-50';

  return {
    id,
    name,
    sections: {
      ...classicTheme.sections,
      ...createSectionRegistry([
        ...SHOP_SECTIONS.map((def) => framed(def, BANGLA_LINES)),
        topBarSection,
        createHeader(look, examples),
        createBanner(look, examples),
        createCategories(look, examples),
        createProductRow(look, Card, examples),
        createFlashSale(look, Card, examples),
        ...[shortcutsSection, infoTableSection, stepsSection].map((def) => (look.header === 'center' ? framed(def, CENTERED_TITLES) : def)),
        finderSection,
        whyPanelSection,
        footerSection,
      ]),
    },
    blocks: {
      ...classicTheme.blocks,
      heading: { schema: classicTheme.blocks.heading.schema, Component: ZetHeading },
      ...createSectionRegistry([...SHOP_BLOCKS, slideBlock, sideBannerBlock, shortcutBlock, finderGroupBlock, stepBlock]),
    },
    globalSettingsSchema: classicTheme.globalSettingsSchema,
    defaultGlobalSettings: {
      colors: { primary: look.primary, background: '#ffffff', text: '#141414', accent: look.accent ?? ZET_LIME },
      // One family with Bangla and Latin letters drawn together, familiar from Bangladeshi sites.
      fonts: { heading: 'Hind Siliguri', body: 'Hind Siliguri' },
      typography: { headingWeight: 700, headingTracking: 0 },
      buttons: { radius: Math.min(look.radius, 12), case: 'none', weight: 600, shadow: 'none' },
      media: { radius: look.radius },
    },
    templates: {
      Product: createStoreProductTemplate({
        primaryButton: `${button} bg-[color:var(--zs-color-primary)] text-white`,
        secondaryButton: `${button} border border-[color:var(--zs-color-primary)] text-[color:var(--zs-color-primary)]`,
        selectedOption: 'border-[color:var(--zs-color-primary)] bg-[color:var(--zs-color-primary)] text-white',
        accentText: 'text-[color:var(--zs-color-primary)]',
        titleClass: 'text-[24px] leading-[1.35] text-[color:var(--zs-color-text)] md:text-[30px]',
        headingClass: 'text-[21px] leading-[1.35] text-[color:var(--zs-color-text)] md:text-[26px]',
        priceClass: 'text-[28px] font-bold tabular-nums text-[color:var(--zs-color-primary)]',
        frameClass: '',
        orderFirst: true,
        Card,
        labels: productLabels(look),
      }),
      Collection: createShopCollectionPage(list),
      Search: createShopSearchPage(list),
    },
  };
}
