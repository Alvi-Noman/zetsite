// Built on the shared section kit; this theme's look is the 'playful' design style.
import { createKitTestimonials, type KitTestimonialsSettings } from '@zetsite/theme-kit';

const kit = createKitTestimonials('playful');

export type TestimonialsSettings = KitTestimonialsSettings;
export const testimonialsSchema = kit.schema;
export const Testimonials = kit.Component;
