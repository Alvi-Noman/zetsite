import type { ThemeId } from '@zetsite/shared';

/** Themes a store can choose. */
export const AVAILABLE_THEMES: { id: ThemeId; name: string }[] = [
  { id: 'minimal', name: 'Minimal' },
  { id: 'bold', name: 'Bold' },
  { id: 'advertorial', name: 'Advertorial' },
  { id: 'funnel', name: 'Funnel' },
  { id: 'editorial', name: 'Editorial' },
  { id: 'ad-funnel', name: 'Ad Funnel' },
  { id: 'conversion-pro', name: 'Conversion Pro' },
  { id: 'classic', name: 'Classic' },
  { id: 'gym', name: 'Gym' },
  { id: 'organic', name: 'Organic' },
  { id: 'gadget', name: 'Gadget' },
];
export const AVAILABLE_THEME_IDS = new Set<string>(AVAILABLE_THEMES.map((t) => t.id));

/** A store's theme, or Classic when its theme has been taken away (e.g. the removed Zet themes). */
export function activeThemeOf(doc: { [key: string]: unknown } | null | undefined, fallback: ThemeId = 'minimal'): ThemeId {
  const id = doc?.activeThemeId;
  if (typeof id !== 'string') return fallback;
  return AVAILABLE_THEME_IDS.has(id) ? (id as ThemeId) : 'classic';
}
