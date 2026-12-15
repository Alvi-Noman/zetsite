// Built on the shared section kit; this theme's look is the 'editorial' design style.
import { createKitNewsletter, type KitNewsletterSettings } from '@zetsite/theme-kit';

const kit = createKitNewsletter('editorial');

export type NewsletterSettings = KitNewsletterSettings;
export const newsletterSchema = kit.schema;
export const Newsletter = kit.Component;
