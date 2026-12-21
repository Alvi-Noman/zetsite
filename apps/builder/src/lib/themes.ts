import type { PageSection, ThemeId } from '@zetsite/shared';
import type { Theme } from '@zetsite/theme-kit';
import { minimalTheme, starterTemplates as minimalTemplates, type StarterTemplate } from '@zetsite/theme-minimal';
import { boldTheme, starterTemplates as boldTemplates } from '@zetsite/theme-bold';
import { advertorialTheme, starterTemplates as advertorialTemplates } from '@zetsite/theme-advertorial';
import { funnelTheme, starterTemplates as funnelTemplates } from '@zetsite/theme-funnel';
import { editorialTheme, starterTemplates as editorialTemplates } from '@zetsite/theme-editorial';
import { adFunnelTheme, starterTemplates as adFunnelTemplates } from '@zetsite/theme-ad-funnel';
import { conversionProTheme, starterTemplates as conversionProTemplates } from '@zetsite/theme-conversion-pro';
import { productLaunchTheme, starterTemplates as productLaunchTemplates } from '@zetsite/theme-product-launch';
import { lookbookTheme, starterTemplates as lookbookTemplates } from '@zetsite/theme-lookbook';
import { classicTheme, starterTemplates as classicTemplates } from '@zetsite/theme-classic';
import { gymTheme, starterTemplates as gymTemplates } from '@zetsite/theme-gym';
import { organicTheme, starterTemplates as organicTemplates } from '@zetsite/theme-organic';
import { gadgetTheme, starterTemplates as gadgetTemplates } from '@zetsite/theme-gadget';
import { zetStarterTemplates, zetThemes } from '@zetsite/theme-zet/builder';

/** Every theme the builder can render, keyed by id. */
export const THEMES: Record<ThemeId, Theme> = {
  minimal: minimalTheme,
  bold: boldTheme,
  advertorial: advertorialTheme,
  funnel: funnelTheme,
  editorial: editorialTheme,
  'ad-funnel': adFunnelTheme,
  'conversion-pro': conversionProTheme,
  'product-launch': productLaunchTheme,
  lookbook: lookbookTheme,
  classic: classicTheme,
  gym: gymTheme,
  organic: organicTheme,
  gadget: gadgetTheme,
  ...zetThemes,
};

/** Each theme's starter homepages; the first is its recommended default. */
export const STARTER_TEMPLATES: Record<ThemeId, StarterTemplate[]> = {
  minimal: minimalTemplates,
  bold: boldTemplates,
  advertorial: advertorialTemplates,
  funnel: funnelTemplates,
  editorial: editorialTemplates,
  'ad-funnel': adFunnelTemplates,
  'conversion-pro': conversionProTemplates,
  'product-launch': productLaunchTemplates,
  lookbook: lookbookTemplates,
  classic: classicTemplates,
  gym: gymTemplates,
  organic: organicTemplates,
  gadget: gadgetTemplates,
  ...zetStarterTemplates,
};

export type { StarterTemplate };

/** The made-up shop name in a template's header. Where the footer repeats it, it stands for the store's own name. */
export const sampleStoreName = (template: StarterTemplate) => template.sections.find((s) => s.type === 'header')?.settings.storeName;

/**
 * A starter template as renderable sections, with the store's name in the
 * header. Ids are stable (derived from `key`) so scoped section CSS doesn't
 * churn between renders.
 */
export function templateSections(template: StarterTemplate, key: string, storeName = ''): PageSection[] {
  const sampleName = sampleStoreName(template);
  return template.sections.map((s, i) => {
    const settings = { ...s.settings };
    if (storeName && s.type === 'header' && 'storeName' in settings) settings.storeName = storeName;
    if (storeName && s.type === 'footer' && settings.wordmark) settings.wordmark = storeName;
    if (storeName && s.type === 'footer' && sampleName && settings.text === sampleName) settings.text = storeName;
    return {
      id: `tp-${key}-${i}`,
      type: s.type,
      settings,
      blocks: s.blocks?.map((b, j) => ({ id: `tp-${key}-${i}-${j}`, type: b.type, settings: { ...b.settings } })),
      ...(s.style ? { style: s.style } : {}),
    } as PageSection;
  });
}
