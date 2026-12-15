import { createStoreHeader, type StoreHeaderSettings } from '@zetsite/theme-kit';

// The header is implemented once in theme-kit (logo upload + desktop/mobile
// sizing, layouts, mobile menu drawer, cart icon); this theme supplies its skin.
const header = createStoreHeader({
  backgroundColor: '#ffffff',
  textColor: '#111111',
  showBorder: true,
  borderClass: 'border-b border-black/[0.06]',
  storeNameClass: 'text-[17px] font-semibold tracking-[-0.02em]',
  taglineClass: 'text-xs opacity-60',
});

export type HeaderSettings = StoreHeaderSettings;
export const headerSchema = header.schema;
export const Header = header.Component;
