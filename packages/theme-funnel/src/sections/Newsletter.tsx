// Built on the shared section kit; this theme's look is the 'tech' design style.
import { createKitNewsletter, type KitNewsletterSettings } from '@zetsite/theme-kit';

const kit = createKitNewsletter('tech');

export type NewsletterSettings = KitNewsletterSettings;
export const newsletterSchema = kit.schema;
export const Newsletter = kit.Component;
