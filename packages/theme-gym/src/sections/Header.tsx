import { createStoreHeader, type StoreHeaderSettings } from '@zetsite/theme-kit';

// The header is implemented once in theme-kit (logo upload + desktop/mobile
// sizing, layouts, mobile menu drawer, cart icon); this theme supplies its skin.
const header = createStoreHeader({
  backgroundColor: '#0B0B0C',
  textColor: '#ffffff',
  showBorder: true,
  borderClass: 'border-b border-white/10',
  storeNameClass: 'zs-font-heading text-3xl uppercase leading-none tracking-tight',
  taglineClass: 'text-[10px] font-bold uppercase tracking-[0.2em] opacity-60',
});

export type HeaderSettings = StoreHeaderSettings;
export const headerSchema = header.schema;
export const Header = header.Component;
