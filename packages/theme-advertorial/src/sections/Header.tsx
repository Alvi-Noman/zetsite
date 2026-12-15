import { createStoreHeader, type StoreHeaderSettings } from '@zetsite/theme-kit';

// The header is implemented once in theme-kit (logo upload + desktop/mobile
// sizing, layouts, mobile menu drawer, cart icon); this theme supplies its skin.
const header = createStoreHeader({
  backgroundColor: '#ffffff',
  textColor: '#111111',
  showBorder: true,
  borderClass: 'border-b-4 border-double border-neutral-900',
  storeNameClass: 'zs-font-heading text-3xl md:text-[34px] font-black leading-none tracking-[-0.02em]',
  taglineClass: 'mt-1 text-[11px] font-semibold uppercase tracking-[0.18em] opacity-60',
});

export type HeaderSettings = StoreHeaderSettings;
export const headerSchema = header.schema;
export const Header = header.Component;
