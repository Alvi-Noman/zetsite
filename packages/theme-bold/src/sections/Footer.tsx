import { createStoreFooter, type StoreFooterSettings } from '@zetsite/theme-kit';

// The footer is implemented once in theme-kit (logo, about text, link columns,
// contact details, payment badges, bottom bar); this theme supplies its skin.
const footer = createStoreFooter({
  backgroundColor: '#000000',
  textColor: '#ffffff',
  showBorder: false,
  className: 'tracking-wide font-medium overflow-hidden',
});

export type FooterSettings = StoreFooterSettings;
export const footerSchema = footer.schema;
export const Footer = footer.Component;
