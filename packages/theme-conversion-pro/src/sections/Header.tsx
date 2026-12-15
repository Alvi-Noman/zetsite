import { createStoreHeader, type StoreHeaderSettings } from '@zetsite/theme-kit';

// The header is implemented once in theme-kit (logo upload + desktop/mobile
// sizing, layouts, mobile menu drawer, cart icon); this theme supplies its skin.
const header = createStoreHeader({
  backgroundColor: '#ffffff',
  textColor: '#0B1F1D',
  showBorder: true,
  borderClass: 'border-b border-black/[0.06] shadow-[0_6px_20px_-18px_rgba(10,40,40,.5)]',
  storeNameClass: 'text-xl font-extrabold tracking-[-0.03em]',
  taglineClass: 'text-xs font-medium opacity-60',
});

export type HeaderSettings = StoreHeaderSettings;
export const headerSchema = header.schema;
export const Header = header.Component;
