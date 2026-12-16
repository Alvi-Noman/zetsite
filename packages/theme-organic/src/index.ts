import { classicTheme } from '@zetsite/theme-classic';
import {
  createCollectionList,
  createProductTabs,
  createSectionRegistry,
  createShopCollectionPage,
  createStoreFooter,
  createStoreHeader,
  createStoreProductTemplate,
  SHOP_BLOCKS,
  SHOP_SECTIONS,
  ShopHeading,
  framed,
  type Theme,
} from '@zetsite/theme-kit';
import { harvestStepBlock, harvestTimelineSection, seasonCalendarSection, seasonItemBlock } from './sections/season.js';
import { ORGANIC_SAMPLES, starterTemplates } from './starterTemplates.js';

const collectionList = createCollectionList({
  sectionClass: 'px-4 py-10 md:px-8 md:py-14',
  headingClass: 'mb-6 md:mb-8',
  labelClass: 'text-[15px] font-semibold',
  placeholderClass: 'bg-[#EEF4E4]',
  defaults: { shape: 'circle', aspect: 'square', labelPosition: 'below', labelAlign: 'center', width: 'full' },
});

/** Organic food store. General sections come from Classic; the shop front, calendar and timeline are its own. */
export const organicTheme: Theme = {
  id: 'organic',
  name: 'Organic',
  sections: {
    ...classicTheme.sections,
    ...createSectionRegistry([
      ...SHOP_SECTIONS,
      createProductTabs({ look: 'market', heading: 'Fresh in today', text: '', samples: ORGANIC_SAMPLES }),
      seasonCalendarSection,
      harvestTimelineSection,
      framed({ schema: collectionList.schema, Component: collectionList.CollectionList }, 'mx-auto max-w-[1384px]'),
      framed(createStoreHeader({
        backgroundColor: '#ffffff',
        textColor: '#17301C',
        showBorder: false,
        storeNameClass: 'zs-font-heading text-[26px] font-extrabold leading-none tracking-[-0.03em] text-[color:var(--zs-color-primary)]',
        taglineClass: 'text-xs opacity-70',
      }), 'mx-auto max-w-[1384px] md:px-2'),
      createStoreFooter({ backgroundColor: '#17301C', textColor: '#EEF4E4', showBorder: false, className: 'overflow-hidden', wordmarkScale: 124 }),
    ]),
  },
  blocks: {
    ...classicTheme.blocks,
    heading: { schema: classicTheme.blocks.heading.schema, Component: ShopHeading },
    ...createSectionRegistry([...SHOP_BLOCKS, seasonItemBlock, harvestStepBlock]),
  },
  globalSettingsSchema: classicTheme.globalSettingsSchema,
  defaultGlobalSettings: {
    // Market morning: white pages, leaf green, turmeric for offers, round everything.
    colors: { primary: '#1F6B3A', background: '#ffffff', text: '#17301C', accent: '#F4B41A' },
    fonts: { heading: 'Bricolage Grotesque', body: 'Figtree' },
    typography: { headingWeight: 800, headingTracking: -0.025 },
    buttons: { radius: 999, case: 'none', weight: 600, shadow: 'none' },
    media: { radius: 20 },
  },
  templates: {
    Product: createStoreProductTemplate({
      primaryButton: 'h-12 rounded-full bg-[color:var(--zs-color-primary)] px-8 text-[15px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40',
      secondaryButton: 'h-12 rounded-full border-2 border-[color:var(--zs-color-primary)] px-8 text-[15px] font-semibold text-[color:var(--zs-color-primary)]',
      selectedOption: 'border-[color:var(--zs-color-primary)] bg-[color:var(--zs-color-primary)] text-white',
      accentText: 'text-[color:var(--zs-color-primary)]',
      titleClass: 'text-4xl leading-[1.05] text-[color:var(--zs-color-text)]',
      headingClass: 'text-2xl text-[color:var(--zs-color-text)]',
      frameClass: 'rounded-[28px]',
    }),
    Collection: createShopCollectionPage({ look: 'market' }),
  },
};

export { starterTemplates };
