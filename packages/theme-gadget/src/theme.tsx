import { classicTheme } from '@zetsite/theme-classic';
import {
  createCollectionList,
  createProductTabs,
  createSectionRegistry,
  createShopCollectionPage,
  createStoreFooter,
  createStoreHeader,
  createStoreProductTemplate,
  framed,
  SHOP_BLOCKS,
  SHOP_SECTIONS,
  ShopHeading,
  type ProductTemplateProps,
  type Theme,
} from '@zetsite/theme-kit';
import { hotspotBlock, hotspotsSection, specModelBlock, specSheetSection } from './sections/tech.js';
import { GADGET_SAMPLES, starterTemplates } from './starterTemplates.js';

const baseHeader = createStoreHeader({
  backgroundColor: '#ffffff',
  textColor: '#15171A',
  showBorder: false,
  storeNameClass: 'zs-font-heading text-[22px] font-bold leading-none tracking-[-0.04em]',
  taglineClass: 'text-xs opacity-70',
});

/** The header floats on the grey page as a rounded white panel. */
const header = framed(baseHeader, 'px-4 pt-3 md:px-8 md:pt-4 [&>header]:mx-auto [&>header]:max-w-[1320px] [&>header]:rounded-[20px]');

const BaseProduct = createStoreProductTemplate({
  primaryButton: 'h-12 rounded-xl bg-[color:var(--zs-color-primary)] px-8 text-[15px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40',
  secondaryButton: 'h-12 rounded-xl border border-neutral-300 px-8 text-[15px] font-semibold text-[color:var(--zs-color-text)]',
  selectedOption: 'border-[color:var(--zs-color-primary)] bg-[color:var(--zs-color-primary)] text-white',
  accentText: 'text-[color:var(--zs-color-text)]',
  titleClass: 'text-3xl leading-[1.08] text-[color:var(--zs-color-text)] md:text-4xl',
  headingClass: 'text-2xl text-[color:var(--zs-color-text)]',
  frameClass: 'rounded-[20px]',
});

function Product(props: ProductTemplateProps) {
  return (
    <div className="px-4 pb-10 pt-3 md:px-8 md:pt-4">
      <div className="mx-auto max-w-[1320px] rounded-[24px] bg-white">
        <BaseProduct {...props} />
      </div>
    </div>
  );
}

const collectionList = createCollectionList({
  sectionClass: 'px-4 py-10 md:px-8 md:py-14',
  headingClass: 'mb-6 md:mb-8',
  labelClass: 'text-[15px] font-semibold',
  placeholderClass: 'bg-white',
  defaults: { cornerRadius: 20, aspect: 'square', labelPosition: 'overlay-bottom', width: 'full' },
});

/** Electronics store. General sections come from Classic; the shop front, hotspots and spec sheet are its own. */
export const gadgetTheme: Theme = {
  id: 'gadget',
  name: 'Gadget',
  sections: {
    ...classicTheme.sections,
    ...createSectionRegistry([
      ...SHOP_SECTIONS,
      createProductTabs({ look: 'panel', heading: 'Selling fast', text: '', samples: GADGET_SAMPLES }),
      hotspotsSection,
      specSheetSection,
      framed({ schema: collectionList.schema, Component: collectionList.CollectionList }, 'mx-auto max-w-[1384px]'),
      header,
      createStoreFooter({ backgroundColor: '#15171A', textColor: '#EDEEF0', showBorder: false, className: 'overflow-hidden', wordmarkScale: 120 }),
    ]),
  },
  blocks: {
    ...classicTheme.blocks,
    heading: { schema: classicTheme.blocks.heading.schema, Component: ShopHeading },
    ...createSectionRegistry([...SHOP_BLOCKS, hotspotBlock, specModelBlock]),
  },
  globalSettingsSchema: classicTheme.globalSettingsSchema,
  defaultGlobalSettings: {
    // Workbench: grey page, white panels, near-black buttons, one orange signal colour.
    // A single typeface keeps the download small.
    colors: { primary: '#15171A', background: '#E9EAEC', text: '#15171A', accent: '#FF7A1A' },
    fonts: { heading: 'Archivo', body: 'Archivo' },
    typography: { headingWeight: 700, headingTracking: -0.025 },
    buttons: { radius: 12, case: 'none', weight: 600, shadow: 'none' },
    media: { radius: 20 },
  },
  templates: { Product, Collection: createShopCollectionPage({ look: 'panel' }) },
};

export { starterTemplates };
