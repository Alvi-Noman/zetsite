import type { ThemeGlobalSettings } from '@zetsite/shared';

/**
 * Theme-wide design layer: fonts for every typographic role (headings, body,
 * buttons, navigation), heading treatment, button shape/shadow and image
 * corner radius — applied over a theme's sections without touching them.
 *
 * Everything is scoped to the `.zs-theme` wrapper (storefront shell, builder
 * canvas, theme previews), so the admin UI around it is never affected.
 * The CSS beats Tailwind utility classes on specificity, which is how a
 * merchant's font choice overrides a section's built-in `font-serif` etc.
 */

export type FontCategory = 'sans' | 'serif' | 'display' | 'mono' | 'script';

export interface FontDef {
  name: string;
  category: FontCategory;
  /** Weights available on Google Fonts; requested weights are clamped to these. */
  weights: number[];
}

const range = (from: number, to: number) => [100, 200, 300, 400, 500, 600, 700, 800, 900].filter((w) => w >= from && w <= to);

/** Curated Google Fonts, grouped by role-friendly category. */
export const FONT_LIBRARY: FontDef[] = [
  // Sans
  { name: 'Inter', category: 'sans', weights: range(100, 900) },
  { name: 'DM Sans', category: 'sans', weights: range(100, 900) },
  { name: 'Manrope', category: 'sans', weights: range(200, 800) },
  { name: 'Plus Jakarta Sans', category: 'sans', weights: range(200, 800) },
  { name: 'Space Grotesk', category: 'sans', weights: range(300, 700) },
  { name: 'Archivo', category: 'sans', weights: range(100, 900) },
  { name: 'Outfit', category: 'sans', weights: range(100, 900) },
  { name: 'Figtree', category: 'sans', weights: range(300, 900) },
  { name: 'Work Sans', category: 'sans', weights: range(100, 900) },
  { name: 'Poppins', category: 'sans', weights: range(100, 900) },
  { name: 'Montserrat', category: 'sans', weights: range(100, 900) },
  { name: 'Rubik', category: 'sans', weights: range(300, 900) },
  { name: 'Sora', category: 'sans', weights: range(100, 800) },
  { name: 'Lexend', category: 'sans', weights: range(100, 900) },
  { name: 'Jost', category: 'sans', weights: range(100, 900) },
  { name: 'Karla', category: 'sans', weights: range(200, 800) },
  { name: 'Bricolage Grotesque', category: 'sans', weights: range(200, 800) },
  { name: 'Barlow', category: 'sans', weights: range(100, 900) },
  // One family with both Latin and Bangla letters
  { name: 'Hind Siliguri', category: 'sans', weights: range(300, 700) },
  // Display
  { name: 'Anton', category: 'display', weights: [400] },
  { name: 'Bebas Neue', category: 'display', weights: [400] },
  { name: 'Archivo Black', category: 'display', weights: [400] },
  { name: 'Oswald', category: 'display', weights: range(200, 700) },
  { name: 'Big Shoulders Display', category: 'display', weights: range(100, 900) },
  { name: 'Barlow Condensed', category: 'display', weights: range(100, 900) },
  { name: 'Syne', category: 'display', weights: range(400, 800) },
  { name: 'Unbounded', category: 'display', weights: range(200, 900) },
  // Serif
  { name: 'Playfair Display', category: 'serif', weights: range(400, 900) },
  { name: 'Cormorant Garamond', category: 'serif', weights: range(300, 700) },
  { name: 'DM Serif Display', category: 'serif', weights: [400] },
  { name: 'Instrument Serif', category: 'serif', weights: [400] },
  { name: 'Fraunces', category: 'serif', weights: range(100, 900) },
  { name: 'Bodoni Moda', category: 'serif', weights: range(400, 900) },
  { name: 'Libre Baskerville', category: 'serif', weights: [400, 700] },
  { name: 'Lora', category: 'serif', weights: range(400, 700) },
  { name: 'EB Garamond', category: 'serif', weights: range(400, 800) },
  { name: 'Young Serif', category: 'serif', weights: [400] },
  { name: 'Gloock', category: 'serif', weights: [400] },
  // Mono
  { name: 'Space Mono', category: 'mono', weights: [400, 700] },
  { name: 'JetBrains Mono', category: 'mono', weights: range(100, 800) },
  { name: 'IBM Plex Mono', category: 'mono', weights: range(100, 700) },
  // Script
  { name: 'Caveat', category: 'script', weights: range(400, 700) },
];

export const FONT_CATEGORY_LABEL: Record<FontCategory, string> = {
  sans: 'Sans serif',
  display: 'Display',
  serif: 'Serif',
  mono: 'Monospace',
  script: 'Handwritten',
};

// Most library fonts are Latin-only. Noto Sans Bengali (self-hosted by the
// storefront and the builder) sits in every stack so Bangla text always
// renders in a proper Bangla typeface: browsers fall back per character, so
// English keeps the chosen font and only Bangla characters use Noto.
export const BANGLA_FONT = '"Noto Sans Bengali"';

// Fonts the host app already ships itself (e.g. the storefront bundles Inter
// as "Inter Variable"). Keyed by lower-cased library name -> local family.
// They're skipped in Google Fonts URLs (no second download of the same font)
// and their local family is put first in the font stack.
const SELF_HOSTED = new Map<string, string>();

/** Declare that `name` is already self-hosted under the CSS family `family`. */
export function registerSelfHostedFont(name: string, family: string): void {
  SELF_HOSTED.set(name.trim().toLowerCase(), family);
}

const FALLBACK_STACK: Record<FontCategory, string> = {
  sans: `ui-sans-serif, system-ui, -apple-system, "Segoe UI", ${BANGLA_FONT}, sans-serif`,
  display: `Impact, "Arial Narrow", ui-sans-serif, ${BANGLA_FONT}, sans-serif`,
  serif: `ui-serif, Georgia, "Times New Roman", ${BANGLA_FONT}, serif`,
  mono: `ui-monospace, SFMono-Regular, Menlo, ${BANGLA_FONT}, monospace`,
  script: `${BANGLA_FONT}, cursive`,
};

const SAFE_FONT = /^[A-Za-z0-9 ]{1,48}$/;
const SAFE_COLOR = /^#[0-9a-fA-F]{3,8}$/;

export function findFont(name: string | undefined): FontDef | undefined {
  if (!name) return undefined;
  const key = name.trim().toLowerCase();
  return FONT_LIBRARY.find((f) => f.name.toLowerCase() === key);
}

/** CSS font-family value for a font name (quoted, with a category fallback). */
export function fontStack(name: string | undefined, fallbackCategory: FontCategory = 'sans'): string | undefined {
  if (!name || !SAFE_FONT.test(name.trim())) return undefined;
  const def = findFont(name);
  // Bangla font straight after the chosen one, before system fonts, so a
  // system font with patchy Bangla coverage never gets picked first.
  const local = SELF_HOSTED.get(name.trim().toLowerCase());
  const family = `"${def?.name ?? name.trim()}"`;
  return `${local ? `"${local}", ` : ''}${family}, ${BANGLA_FONT}, ${FALLBACK_STACK[def?.category ?? fallbackCategory]}`;
}

const WANTED_WEIGHTS = [300, 400, 500, 600, 700, 800, 900];

/**
 * Google Fonts stylesheet URL(s) for a set of font names. Library fonts go in
 * one request with weights they actually have (Google rejects the whole URL
 * when one weight is missing); free-typed custom names each get their own
 * request so a typo can never break the others.
 */
export function googleFontsHrefs(names: (string | undefined)[]): string[] {
  const unique = [
    ...new Set(
      names
        .filter((n): n is string => !!n && SAFE_FONT.test(n.trim()) && !SELF_HOSTED.has(n.trim().toLowerCase()))
        .map((n) => n.trim()),
    ),
  ];
  const known: FontDef[] = [];
  const custom: string[] = [];
  for (const n of unique) {
    const def = findFont(n);
    if (def) known.push(def);
    else custom.push(n);
  }
  const hrefs: string[] = [];
  if (known.length) {
    const families = known
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((f) => {
        const weights = f.weights.filter((w) => WANTED_WEIGHTS.includes(w));
        const family = f.name.replace(/ /g, '+');
        return weights.length > 1 ? `family=${family}:wght@${weights.join(';')}` : `family=${family}`;
      });
    hrefs.push(`https://fonts.googleapis.com/css2?${families.join('&')}&display=swap`);
  }
  for (const n of custom) hrefs.push(`https://fonts.googleapis.com/css2?family=${n.replace(/ /g, '+')}:wght@400;700&display=swap`);
  return hrefs;
}

/** Theme defaults with the merchant's saved overrides layered on top. */
export function mergeGlobalSettings(
  defaults: ThemeGlobalSettings,
  stored: Partial<ThemeGlobalSettings> | null | undefined,
): ThemeGlobalSettings {
  if (!stored) return defaults;
  return {
    colors: { ...defaults.colors, ...(stored.colors ?? {}) },
    fonts: { ...defaults.fonts, ...(stored.fonts ?? {}) },
    typography: { ...(defaults.typography ?? {}), ...(stored.typography ?? {}) },
    buttons: { ...(defaults.buttons ?? {}), ...(stored.buttons ?? {}) },
    media: { ...(defaults.media ?? {}), ...(stored.media ?? {}) },
  };
}

export const THEME_SCOPE_CLASS = 'zs-theme';

const HEADINGS = ':is(h1,h2,h3,h4,h5,h6)';
/**
 * Call-to-action buttons: padded links/buttons with a fill or outline. Icon
 * buttons, steppers and variant chips (which carry aria-label/aria-pressed)
 * are excluded. `.zs-btn` opts any element in explicitly.
 */
const BUTTONS =
  ':is(:is(a,button)[class*="px-"][class*="py-"]:is([class*="bg-"],[class*="border"]):not([aria-label]):not([aria-pressed]):not([role="tab"]),.zs-btn)';

/** The scoped stylesheet for a design-settings object. */
export function themeDesignCss(settings: ThemeGlobalSettings, scope = `.${THEME_SCOPE_CLASS}`): string {
  const s = scope;
  const body = fontStack(settings.fonts?.body) ?? FALLBACK_STACK.sans;
  const heading = fontStack(settings.fonts?.heading) ?? body;
  const button = fontStack(settings.fonts?.button) ?? body;
  const nav = fontStack(settings.fonts?.nav) ?? body;
  const c = settings.colors ?? ({} as ThemeGlobalSettings['colors']);
  const color = (v: string | undefined, f: string) => (v && SAFE_COLOR.test(v) ? v : f);
  const t = settings.typography ?? {};
  const b = settings.buttons ?? {};
  const m = settings.media ?? {};

  const rules: string[] = [];
  rules.push(
    `${s}{--zs-font-heading:${heading};--zs-font-body:${body};--zs-font-button:${button};--zs-font-nav:${nav};` +
      `--zs-color-primary:${color(c.primary, '#111111')};--zs-color-accent:${color(c.accent, '#111111')};` +
      `--zs-color-bg:${color(c.background, '#ffffff')};--zs-color-text:${color(c.text, '#111111')};` +
      `font-family:var(--zs-font-body);font-synthesis:none;-webkit-font-smoothing:antialiased;background-color:var(--zs-color-bg);}`,
  );
  // Section markup picks families with Tailwind classes; remap them to the theme's roles.
  rules.push(`${s} .font-sans{font-family:inherit}`);
  rules.push(`${s} :is(.font-serif,.zs-font-heading){font-family:var(--zs-font-heading)}`);
  rules.push(`${s} :is(input,select,textarea){font-family:inherit}`);

  const h: string[] = ['font-family:var(--zs-font-heading)'];
  if (typeof t.headingWeight === 'number') h.push(`font-weight:${Math.round(t.headingWeight)}`);
  if (t.headingCase && t.headingCase !== 'none') h.push(`text-transform:${t.headingCase}`);
  else if (t.headingCase === 'none') h.push('text-transform:none');
  if (typeof t.headingTracking === 'number') h.push(`letter-spacing:${t.headingTracking}em`);
  rules.push(`${s} ${HEADINGS}{${h.join(';')}}`);
  rules.push(`${s} ${HEADINGS} *{font-family:inherit}`);

  rules.push(`${s} :is(header nav a,[data-zs-nav] a){font-family:var(--zs-font-nav)}`);

  const btn: string[] = ['font-family:var(--zs-font-button)'];
  if (typeof b.radius === 'number') btn.push(`border-radius:${b.radius >= 999 ? '9999px' : `${b.radius}px`}`);
  if (b.case === 'uppercase') btn.push('text-transform:uppercase');
  else if (b.case === 'none') btn.push('text-transform:none');
  if (typeof b.weight === 'number') btn.push(`font-weight:${Math.round(b.weight)}`);
  if (typeof b.tracking === 'number') btn.push(`letter-spacing:${b.tracking}em`);
  if (b.shadow === 'soft') btn.push('box-shadow:0 8px 20px -6px rgba(0,0,0,.28)');
  if (b.shadow === 'hard') btn.push('box-shadow:4px 4px 0 0 var(--zs-btn-shadow,var(--zs-color-accent))');
  btn.push('transition:transform .15s ease,box-shadow .15s ease,background-color .15s ease,color .15s ease');
  rules.push(`${s} ${BUTTONS}{${btn.join(';')}}`);
  if (b.shadow === 'hard') {
    rules.push(`${s} ${BUTTONS}:hover{transform:translate(-2px,-2px);box-shadow:6px 6px 0 0 var(--zs-btn-shadow,var(--zs-color-accent))}`);
    rules.push(`${s} ${BUTTONS}:active{transform:translate(2px,2px);box-shadow:0 0 0 0 transparent}`);
  }
  if (b.shadow === 'soft') rules.push(`${s} ${BUTTONS}:hover{transform:translateY(-1px)}`);

  if (typeof m.radius === 'number') {
    // Product/collection image frames (aspect-ratio boxes that clip an image).
    rules.push(`${s} [class*="aspect-"][class*="overflow-hidden"]:not([style*="clip-path"]):not([style*="border-radius"]){border-radius:${m.radius}px}`);
  }
  return rules.join('\n');
}

/**
 * Loads the theme's fonts and emits its design CSS. Render it next to (not
 * around) the content; the content must sit inside `.zs-theme`.
 */
export function ThemeDesignStyles({ settings, scope, paintPage }: { settings: ThemeGlobalSettings; scope?: string; paintPage?: boolean }) {
  const hrefs = googleFontsHrefs([settings.fonts?.heading, settings.fonts?.body, settings.fonts?.button, settings.fonts?.nav]);
  const bg = settings.colors?.background;
  return (
    <>
      {hrefs.map((href) => (
        <link key={href} rel="stylesheet" href={href} />
      ))}
      <style>{themeDesignCss(settings, scope)}</style>
      {/* The live storefront wraps the page in a display:contents scope, which can't paint, so the page body takes the theme background. */}
      {paintPage && bg && SAFE_COLOR.test(bg) ? <style>{`body{background-color:${bg}}`}</style> : null}
    </>
  );
}

/** Font-family CSS (plus its webfont import) for one block's Style-panel font. */
export function blockFontImport(name: string | undefined): string {
  if (!name || !SAFE_FONT.test(name.trim())) return '';
  return googleFontsHrefs([name]).map((href) => `@import url("${href}");`).join('\n');
}
