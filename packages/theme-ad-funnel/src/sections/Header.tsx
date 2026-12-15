import { createStoreHeader, type StoreHeaderSettings } from '@zetsite/theme-kit';

// The header is implemented once in theme-kit (logo upload + desktop/mobile
// sizing, layouts, mobile menu drawer, cart icon); this theme supplies its skin.
const header = createStoreHeader({
  backgroundColor: '#FFFBF5',
  textColor: '#2A1A10',
  showBorder: true,
  borderClass: 'border-b-2 border-[#2A1A10]',
  storeNameClass: 'zs-font-heading text-2xl font-black tracking-[-0.02em]',
  taglineClass: 'text-xs font-semibold opacity-60',
});

export type HeaderSettings = StoreHeaderSettings;
export const headerSchema = header.schema;
export const Header = header.Component;
