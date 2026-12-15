// Built on the shared section kit; this theme's look is the 'press' design style.
import { createKitTestimonials, type KitTestimonialsSettings } from '@zetsite/theme-kit';

const kit = createKitTestimonials('press');

export type TestimonialsSettings = KitTestimonialsSettings;
export const testimonialsSchema = kit.schema;
export const Testimonials = kit.Component;
