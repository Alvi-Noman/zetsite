import type { ThemeGlobalSettings } from '@zetsite/shared';

/**
 * Theme design settings (colors, fonts, typography, buttons) — validation and
 * the "has the merchant customised this?" rule.
 *
 * Font names are interpolated into storefront CSS and a Google Fonts URL, so
 * they are restricted to letters, digits and spaces; colors must be hex.
 */

const HEX = /^#[0-9a-fA-F]{3,8}$/;
const FONT_NAME = /^[A-Za-z0-9 ]{1,48}$/;

/**
 * What every store used to be seeded with regardless of theme. A stored value
 * identical to this was never customised by the merchant, so it is treated as
 * "unset" and the theme's own designed defaults apply instead.
 */
const LEGACY_SEED = JSON.stringify({
  colors: { primary: '#111111', background: '#ffffff', text: '#111111', accent: '#2563eb' },
  fonts: { heading: 'Inter', body: 'Inter' },
});

export function customisedGlobalSettings(raw: unknown): ThemeGlobalSettings | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const legacyShape = JSON.stringify({ colors: r.colors, fonts: r.fonts });
  if (legacyShape === LEGACY_SEED && !r.typography && !r.buttons && !r.media) return null;
  return raw as ThemeGlobalSettings;
}

function num(v: unknown, min: number, max: number): number | undefined {
  const n = typeof v === 'string' ? Number(v) : v;
  if (typeof n !== 'number' || !Number.isFinite(n)) return undefined;
  return Math.min(max, Math.max(min, n));
}

function font(v: unknown): string | undefined {
  return typeof v === 'string' && FONT_NAME.test(v.trim()) ? v.trim() : undefined;
}

function color(v: unknown, fallback: string): string {
  return typeof v === 'string' && HEX.test(v.trim()) ? v.trim() : fallback;
}

function compact<T extends Record<string, unknown>>(o: T): T | undefined {
  const out = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
  return Object.keys(out).length ? out : undefined;
}

/** Whitelists a design-settings payload; returns null when it is unusable. */
export function sanitizeGlobalSettings(input: any): ThemeGlobalSettings | null {
  if (!input || typeof input !== 'object') return null;
  const c = input.colors ?? {};
  const f = input.fonts ?? {};
  const t = input.typography ?? {};
  const b = input.buttons ?? {};
  const m = input.media ?? {};
  const out: ThemeGlobalSettings = {
    colors: {
      primary: color(c.primary, '#111111'),
      background: color(c.background, '#ffffff'),
      text: color(c.text, '#111111'),
      accent: color(c.accent, '#2563eb'),
    },
    fonts: {
      heading: font(f.heading) ?? 'Inter',
      body: font(f.body) ?? 'Inter',
      ...(font(f.button) ? { button: font(f.button) } : {}),
      ...(font(f.nav) ? { nav: font(f.nav) } : {}),
    },
  };
  const typography = compact({
    headingWeight: num(t.headingWeight, 100, 900),
    headingCase: ['none', 'uppercase', 'capitalize'].includes(t.headingCase) ? (t.headingCase as 'none') : undefined,
    headingTracking: num(t.headingTracking, -0.1, 0.3),
  });
  if (typography) out.typography = typography;
  const buttons = compact({
    radius: num(b.radius, 0, 999),
    case: ['none', 'uppercase'].includes(b.case) ? (b.case as 'none') : undefined,
    weight: num(b.weight, 100, 900),
    tracking: num(b.tracking, -0.1, 0.3),
    shadow: ['none', 'soft', 'hard'].includes(b.shadow) ? (b.shadow as 'none') : undefined,
  });
  if (buttons) out.buttons = buttons;
  const media = compact({ radius: num(m.radius, 0, 64) });
  if (media) out.media = media;
  return out;
}
