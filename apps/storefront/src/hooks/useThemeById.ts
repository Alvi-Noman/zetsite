import { useEffect, useState } from 'react';
import { ZET_THEME_IDS } from '@zetsite/shared/zetThemes';
import type { ZetThemeId } from '@zetsite/shared';
import type { Theme, ThemeId } from '@zetsite/theme-kit';

// Dynamic imports so Vite emits one chunk per theme package — a tenant's
// browser only ever downloads the single theme it actually uses instead of
// all 9 (previously statically imported into one THEMES map here).
const THEME_LOADERS: Record<ThemeId, () => Promise<Theme>> = {
  minimal: () => import('@zetsite/theme-minimal').then((m) => m.minimalTheme),
  bold: () => import('@zetsite/theme-bold').then((m) => m.boldTheme),
  advertorial: () => import('@zetsite/theme-advertorial').then((m) => m.advertorialTheme),
  funnel: () => import('@zetsite/theme-funnel').then((m) => m.funnelTheme),
  editorial: () => import('@zetsite/theme-editorial').then((m) => m.editorialTheme),
  'ad-funnel': () => import('@zetsite/theme-ad-funnel').then((m) => m.adFunnelTheme),
  'conversion-pro': () => import('@zetsite/theme-conversion-pro').then((m) => m.conversionProTheme),
  'product-launch': () => import('@zetsite/theme-product-launch').then((m) => m.productLaunchTheme),
  lookbook: () => import('@zetsite/theme-lookbook').then((m) => m.lookbookTheme),
  classic: () => import('@zetsite/theme-classic').then((m) => m.classicTheme),
  gym: () => import('@zetsite/theme-gym').then((m) => m.gymTheme),
  organic: () => import('@zetsite/theme-organic').then((m) => m.organicTheme),
  gadget: () => import('@zetsite/theme-gadget').then((m) => m.gadgetTheme),
  // One package, so one download, for all of zetsite's industry themes.
  ...(Object.fromEntries(ZET_THEME_IDS.map((id) => [id, () => import('@zetsite/theme-zet').then((m) => m.zetThemes[id])])) as Record<ZetThemeId, () => Promise<Theme>>),
};

const loaded: Partial<Record<ThemeId, Theme>> = {};

/** Every theme, for the rendering server to load once at startup. */
export const ALL_THEME_IDS = Object.keys(THEME_LOADERS) as ThemeId[];

/** Starts downloading a theme's code without rendering anything (e.g. as soon as the page data names it). */
export function preloadTheme(themeId: ThemeId): Promise<Theme> {
  const loader = THEME_LOADERS[themeId] ?? THEME_LOADERS.minimal;
  return loader().then((theme) => (loaded[themeId] = theme));
}

/**
 * Resolves and lazy-loads the theme package for `themeId`. Undefined while
 * loading. Pass undefined while the page data is still loading: nothing is
 * downloaded until the real theme id is known (pass 'minimal' explicitly as
 * the fallback), so a page never fetches a theme it won't use.
 */
export function useThemeById(themeId: ThemeId | undefined): Theme | undefined {
  const [theme, setTheme] = useState<Theme | undefined>(() => (themeId ? loaded[themeId] : undefined));

  useEffect(() => {
    if (!themeId) {
      setTheme(undefined);
      return;
    }
    if (loaded[themeId]) {
      setTheme(loaded[themeId]);
      return;
    }
    let cancelled = false;
    setTheme(undefined);
    preloadTheme(themeId).then((t) => {
      if (!cancelled) setTheme(t);
    });
    return () => {
      cancelled = true;
    };
  }, [themeId]);

  return theme;
}
