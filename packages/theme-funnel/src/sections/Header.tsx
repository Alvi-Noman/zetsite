import { createStoreHeader, type StoreHeaderSettings } from '@zetsite/theme-kit';

// The header is implemented once in theme-kit (logo upload + desktop/mobile
// sizing, layouts, mobile menu drawer, cart icon); this theme supplies its skin.
const header = createStoreHeader({
  backgroundColor: '#0A0A12',
  textColor: '#ffffff',
  showBorder: true,
  borderClass: 'border-b border-white/10',
  storeNameClass: 'text-lg font-bold tracking-[-0.03em]',
  taglineClass: 'text-xs opacity-50',
  drawerLinkClass: 'border-b border-white/10 py-3 text-base font-medium',
});

export type HeaderSettings = StoreHeaderSettings;
export const headerSchema = header.schema;
export const Header = header.Component;
