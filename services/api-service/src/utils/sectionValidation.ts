import crypto from 'crypto';
import type { BlockStyle, DeviceValues, PageBlock, PageMeta, PageSection, SectionAnimation, SectionStyle, SectionVisibility } from '@zetsite/shared';

export const ANIMATIONS = new Set<SectionAnimation>([
  'none',
  'fade-in',
  'fade-up',
  'fade-down',
  'fade-left',
  'fade-right',
  'zoom-in',
  'slide-up',
]);
export const MAX_REVISIONS = 20;
/** A page keeps MAX_REVISIONS old versions in one 16 MB database document. */
const MAX_IMPORTED_BYTES = 450_000;

export function serializeSections(sections: PageSection[] | null | undefined) {
  return Array.isArray(sections) ? sections : [];
}

export function buildVisibility(input: any): SectionVisibility | undefined {
  if (!input || typeof input !== 'object') return undefined;
  return {
    desktop: input.desktop !== false,
    tablet: input.tablet !== false,
    mobile: input.mobile !== false,
  };
}

/** Whitelists a block's Style panel object; unknown keys and unsafe values are dropped. */
export function buildBlockStyle(input: any): BlockStyle | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const style: BlockStyle = {};
  if (['left', 'center', 'right'].includes(input.align)) style.align = input.align;
  if (['none', 'uppercase', 'capitalize', 'lowercase'].includes(input.textTransform)) style.textTransform = input.textTransform;
  for (const key of ['fontSize', 'marginTop', 'marginBottom'] as const) {
    const v = buildDeviceValues(input[key]);
    if (v) style[key] = v;
  }
  const ranges: Record<string, [number, number]> = {
    fontWeight: [100, 900],
    lineHeight: [0.5, 4],
    letterSpacing: [-0.2, 1],
    maxWidth: [0, 4000],
    borderWidth: [0, 20],
    borderRadius: [0, 999],
    paddingX: [0, 200],
    paddingY: [0, 200],
  };
  for (const [key, [min, max]] of Object.entries(ranges)) {
    const v = clampNumber(input[key], min, max);
    if (v !== undefined) (style as Record<string, unknown>)[key] = v;
  }
  for (const key of ['textColor', 'backgroundColor', 'borderColor'] as const) {
    if (typeof input[key] === 'string' && SAFE_COLOR.test(input[key].trim())) style[key] = input[key].trim();
  }
  if (typeof input.fontFamily === 'string' && /^[A-Za-z0-9 ]{1,48}$/.test(input.fontFamily.trim())) style.fontFamily = input.fontFamily.trim();
  if (input.fullWidth === true) style.fullWidth = true;
  return Object.keys(style).length ? style : undefined;
}

export function buildBlocksField(input: any): PageBlock[] | undefined {
  if (!Array.isArray(input)) return undefined;
  return input
    .filter((b) => b && typeof b === 'object' && typeof b.type === 'string' && b.type.trim())
    .map((b) => ({
      id: typeof b.id === 'string' && b.id ? b.id : crypto.randomUUID(),
      type: b.type,
      settings: b.settings && typeof b.settings === 'object' ? b.settings : {},
      ...(buildBlockStyle(b.style) ? { style: buildBlockStyle(b.style) } : {}),
    }));
}


const STYLE_DEVICE_KEYS = ['paddingTop', 'paddingBottom', 'paddingX', 'marginTop', 'marginBottom', 'minHeight', 'columns', 'cardGap'] as const;
const STYLE_NUMBER_KEYS = ['customWidth', 'cardMaxWidth', 'cardRadius', 'backgroundOverlay', 'borderRadius'] as const;
const CONTENT_WIDTHS = new Set(['default', 'narrow', 'page', 'wide', 'full', 'custom']);
const SHADOWS = new Set(['none', 'sm', 'md', 'lg']);
// Colours are interpolated into CSS: only plain hex / rgb(a) / hsl(a) / named colours pass.
const SAFE_COLOR = /^(#[0-9a-fA-F]{3,8}|(rgb|hsl)a?\([\d\s.,%]+\)|[a-zA-Z]{3,20})$/;
// Images are interpolated into url("..."): http(s) or same-origin paths only, no quotes/parens/backslashes.
const SAFE_URL = /^(https?:\/\/|\/)[^\s"'()\\<>]{1,2000}$/;

function clampNumber(v: unknown, min: number, max: number): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : undefined;
}

function buildDeviceValues(input: any): DeviceValues<number> | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const out: DeviceValues<number> = {};
  for (const d of ['desktop', 'tablet', 'mobile'] as const) {
    const v = clampNumber(input[d], -400, 4000);
    if (v !== undefined) out[d] = v;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Whitelists the Elementor-style Style panel object; unknown keys and unsafe values are dropped. */
export function buildSectionStyle(input: any): SectionStyle | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const style: SectionStyle = {};
  for (const key of STYLE_DEVICE_KEYS) {
    const v = buildDeviceValues(input[key]);
    if (v) style[key] = v;
  }
  for (const key of STYLE_NUMBER_KEYS) {
    const v = clampNumber(input[key], 0, 4000);
    if (v !== undefined) style[key] = v;
  }
  if (input.layout === 'boxed' || input.layout === 'full-bleed') style.layout = input.layout;
  if (CONTENT_WIDTHS.has(input.contentWidth)) style.contentWidth = input.contentWidth;
  if (SHADOWS.has(input.shadow)) style.shadow = input.shadow;
  if (['auto', 'stack', 'grid', 'carousel'].includes(input.mobileLayout)) style.mobileLayout = input.mobileLayout;
  const cardsVisible = clampNumber(input.mobileCardsVisible, 1, 6);
  if (cardsVisible !== undefined) style.mobileCardsVisible = cardsVisible;
  if (['left', 'center', 'right'].includes(input.mobileTextAlign)) style.mobileTextAlign = input.mobileTextAlign;
  if (input.mobileReverse === true) style.mobileReverse = true;
  for (const key of ['backgroundColor', 'textColor'] as const) {
    if (typeof input[key] === 'string' && SAFE_COLOR.test(input[key].trim())) style[key] = input[key].trim();
  }
  if (typeof input.backgroundImage === 'string' && SAFE_URL.test(input.backgroundImage.trim())) {
    style.backgroundImage = input.backgroundImage.trim();
  }
  return Object.keys(style).length ? style : undefined;
}

export function buildSectionsField(body: any): PageSection[] {
  const { sections } = body;
  if (!Array.isArray(sections)) {
    throw new Error('sections must be an array');
  }

  return sections.map((s, index) => {
    if (!s || typeof s !== 'object' || typeof s.type !== 'string' || !s.type.trim()) {
      throw new Error(`Section at index ${index} is missing a valid "type"`);
    }
    if (s.type === 'importedPage' && Buffer.byteLength(JSON.stringify(s.settings ?? {})) > MAX_IMPORTED_BYTES) {
      throw new Error('This page’s code is too big. Keep it under 400 KB, with pictures as links');
    }
    const section: PageSection = {
      id: typeof s.id === 'string' && s.id ? s.id : crypto.randomUUID(),
      type: s.type,
      settings: s.settings && typeof s.settings === 'object' ? s.settings : {},
    };
    const visibility = buildVisibility(s.visibility);
    if (visibility) section.visibility = visibility;
    if (typeof s.customClass === 'string' && s.customClass.trim()) {
      section.customClass = s.customClass.trim();
    }
    if (typeof s.sticky === 'boolean') section.sticky = s.sticky;
    if (typeof s.animation === 'string' && ANIMATIONS.has(s.animation as SectionAnimation)) {
      section.animation = s.animation;
    }
    if (typeof s.scheduleStart === 'string' || s.scheduleStart === null) section.scheduleStart = s.scheduleStart;
    if (typeof s.scheduleEnd === 'string' || s.scheduleEnd === null) section.scheduleEnd = s.scheduleEnd;
    if (typeof s.globalId === 'string' && s.globalId) section.globalId = s.globalId;
    if (typeof s.paddingTop === 'number') section.paddingTop = s.paddingTop;
    if (typeof s.paddingBottom === 'number') section.paddingBottom = s.paddingBottom;
    if (typeof s.dividerThickness === 'number') section.dividerThickness = s.dividerThickness;
    if (typeof s.dividerColor === 'string' && s.dividerColor.trim()) section.dividerColor = s.dividerColor;
    if (typeof s.customCss === 'string') section.customCss = s.customCss.slice(0, 5000);
    const style = buildSectionStyle(s.style);
    if (style) section.style = style;
    const blocks = buildBlocksField(s.blocks);
    if (blocks) section.blocks = blocks;
    return section;
  });
}

export function buildMeta(input: any): PageMeta | undefined {
  if (!input || typeof input !== 'object') return undefined;
  const meta: PageMeta = {};
  if (['delay', 'scroll', 'exit_intent'].includes(input.triggerType)) meta.triggerType = input.triggerType;
  if (typeof input.triggerValue === 'number') meta.triggerValue = input.triggerValue;
  return meta;
}
