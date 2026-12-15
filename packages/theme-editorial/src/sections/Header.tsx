import { createStoreHeader, type StoreHeaderSettings } from '@zetsite/theme-kit';

// The header is implemented once in theme-kit (logo upload + desktop/mobile
// sizing, layouts, mobile menu drawer, cart icon); this theme supplies its skin.
const header = createStoreHeader({
  backgroundColor: '#F7F3EC',
  textColor: '#1C1917',
  showBorder: true,
  borderClass: 'border-b border-[#1C1917]/15',
  storeNameClass: 'zs-font-heading text-3xl md:text-4xl font-medium leading-none tracking-[0.01em]',
  taglineClass: 'mt-1 text-[10px] uppercase tracking-[0.3em] opacity-60',
});

export type HeaderSettings = StoreHeaderSettings;
export const headerSchema = header.schema;
export const Header = header.Component;
