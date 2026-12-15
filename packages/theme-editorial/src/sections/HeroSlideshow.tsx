// Built on the shared section kit; this theme's look is the 'editorial' design style.
import { createKitHeroSlideshow, type KitHeroSettings } from '@zetsite/theme-kit';

const kit = createKitHeroSlideshow('editorial');

export type HeroSlideshowSettings = KitHeroSettings;
export const heroSlideshowSchema = kit.schema;
export const HeroSlideshow = kit.Component;
