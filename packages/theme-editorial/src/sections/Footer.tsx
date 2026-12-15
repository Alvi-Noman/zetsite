import { createStoreFooter, type StoreFooterSettings } from '@zetsite/theme-kit';

// The footer is implemented once in theme-kit (logo, about text, link columns,
// contact details, payment badges, bottom bar); this theme supplies its skin.
const footer = createStoreFooter({
  backgroundColor: '#1C1917',
  textColor: '#E7E1D6',
  showBorder: false,
  className: 'tracking-wide',
});

export type FooterSettings = StoreFooterSettings;
export const footerSchema = footer.schema;
export const Footer = footer.Component;
