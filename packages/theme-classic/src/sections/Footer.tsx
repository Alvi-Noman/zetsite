import { createStoreFooter, type StoreFooterSettings } from '@zetsite/theme-kit';

// The footer is implemented once in theme-kit (logo, about text, link columns,
// contact details, payment badges, bottom bar); this theme supplies its skin.
const footer = createStoreFooter({
  backgroundColor: '#F3F3F3',
  textColor: '#3A3A3A',
  showBorder: true,
});

export type FooterSettings = StoreFooterSettings;
export const footerSchema = footer.schema;
export const Footer = footer.Component;
