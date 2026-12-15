import type { PageSection, ThemeGlobalSettings, ThemeId } from '@zetsite/shared';
import {
  buildLandingSections,
  landingTemplatesFor,
  mergeGlobalSettings,
  LANDING_DEMO_PRODUCTS,
  type LandingCategory,
  type LandingProductInput,
  type LandingTemplate,
} from '@zetsite/theme-kit';
import { THEMES, templateSections } from '@/lib/themes';
import type { ImageVariants } from '@/components/ui';

/** The store's active theme and its current design, for the "your store style" templates. */
export interface StoreStyle {
  themeId: ThemeId;
  themeName: string;
  design: ThemeGlobalSettings;
}

/** A product as the builder's /products API returns it. */
export interface BuilderProduct {
  id: string;
  title: string;
  handle: string;
  description?: string;
  category?: string;
  price?: number;
  compareAtPrice?: number;
  media: { url: string; type: string; variants?: ImageVariants }[];
}

export function toLandingProduct(p: BuilderProduct): LandingProductInput {
  return {
    title: p.title,
    handle: p.handle,
    description: p.description,
    images: p.media.filter((m) => m.type === 'image').map((m) => m.url),
    price: p.price,
    compareAtPrice: p.compareAtPrice,
  };
}

/** The renderer package that draws a landing category (both register the lp* sections). */
export function landingTheme(category: LandingCategory) {
  return THEMES[category];
}

export function templatesFor(category: LandingCategory, store: StoreStyle | null): LandingTemplate[] {
  return landingTemplatesFor(category, store ?? undefined);
}

export function templatePageSections(template: LandingTemplate, product: LandingProductInput | null, key: string, brand: string): PageSection[] {
  const sections = buildLandingSections(template, product ?? LANDING_DEMO_PRODUCTS[template.category], brand || 'Your brand');
  return templateSections({ id: template.id, name: template.name, sections }, key, brand);
}

/** A template's design layered over the renderer's defaults. */
export function templateDesign(template: LandingTemplate): ThemeGlobalSettings {
  return mergeGlobalSettings(landingTheme(template.category).defaultGlobalSettings, template.design);
}
