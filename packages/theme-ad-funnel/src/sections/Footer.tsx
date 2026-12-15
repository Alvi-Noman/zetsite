import { createStoreFooter, type StoreFooterSettings } from '@zetsite/theme-kit';

// The footer is implemented once in theme-kit (logo, about text, link columns,
// contact details, payment badges, bottom bar); this theme supplies its skin.
const footer = createStoreFooter({
  backgroundColor: '#2A1A10',
  textColor: '#FDEBD3',
  showBorder: false,
  className: 'font-medium',
});

export type FooterSettings = StoreFooterSettings;
export const footerSchema = footer.schema;
export const Footer = footer.Component;
