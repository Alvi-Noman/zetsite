// Built on the shared section kit; this theme's look is the 'minimal' design style.
import { createKitHeroSlideshow, type KitHeroSettings } from '@zetsite/theme-kit';

const kit = createKitHeroSlideshow('minimal');

export type HeroSlideshowSettings = KitHeroSettings;
export const heroSlideshowSchema = kit.schema;
export const HeroSlideshow = kit.Component;
