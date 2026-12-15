// Built on the shared section kit; this theme's look is the 'tech' design style.
import { createKitTestimonials, type KitTestimonialsSettings } from '@zetsite/theme-kit';

const kit = createKitTestimonials('tech');

export type TestimonialsSettings = KitTestimonialsSettings;
export const testimonialsSchema = kit.schema;
export const Testimonials = kit.Component;
