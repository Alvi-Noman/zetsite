import type { BlockStyle, DeviceValues, PageBlock, PageSection, SectionContentWidth, SectionStyle } from '@zetsite/shared';
import { deriveImageVariants } from './media.js';
import { fontStack } from './themeDesign.js';

/**
 * Elementor-style per-section styling, implemented once for every theme.
 *
 * Rather than teaching ~30 section components × 9 themes about padding,
 * widths, grids and backgrounds, the section wrapper emits CSS scoped to the
 * section instance (`.zt-s-<id>`) that overrides the theme's own utility
 * classes only for the properties the merchant actually set.
 *
 * Structure the selectors rely on (both renderSections and the builder
 * canvas render it):
 *   <div class="zt-s-<id>">            ← wrapper: margins
 *     <div class="zs-root">            ← stable hook
 *       <section …>                    ← the theme component's root element
 *
 * Per-device values use container queries against the `zs-page` container
 * (the storefront's #root and the builder's device frame), so the builder's
 * tablet/mobile preview — which only narrows a div, not the viewport —
 * shows exactly what shoppers will see.
 */

export const ZS_PAGE_CONTAINER_STYLE = { containerType: 'inline-size', containerName: 'zs-page' } as const;

export const CONTENT_WIDTH_PX: Record<Exclude<SectionContentWidth, 'default' | 'full' | 'custom'>, number> = {
  narrow: 720,
  page: 1200,
  wide: 1440,
};

const TABLET_QUERY = '@container zs-page (max-width: 1023px)';
const MOBILE_QUERY = '@container zs-page (max-width: 767px)';

const SHADOWS: Record<NonNullable<SectionStyle['shadow']>, string> = {
  none: 'none',
  sm: '0 1px 3px rgba(0,0,0,0.08), 0 1px 2px rgba(0,0,0,0.04)',
  md: '0 6px 16px rgba(0,0,0,0.08), 0 2px 6px rgba(0,0,0,0.05)',
  lg: '0 20px 40px rgba(0,0,0,0.12), 0 6px 12px rgba(0,0,0,0.06)',
};

/** Section types whose layout is a grid/row of cards, so the "Cards & grid" controls apply. */
const GRID_SECTION_PATTERN =
  /collection|column|gallery|testimonial|logo|comparison|trust|feature|spec|proof|howItWorks|steps|swatch|faqGrid|checklist|rating/i;

export function sectionSupportsGrid(type: string): boolean {
  // Collection list has its own per-device columns/gap/carousel controls; a
  // spec sheet is a table, so rearranging its columns would break the rows.
  if (type === 'collectionList' || type === 'specSheet') return false;
  return GRID_SECTION_PATTERN.test(type);
}

function isNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function px(v: number): string {
  return `${Math.round(v * 100) / 100}px`;
}

type Device = keyof DeviceValues<number>;
type Rules = Record<Device, string[]>;

function emptyRules(): Rules {
  return { desktop: [], tablet: [], mobile: [] };
}

/** Pushes `selector { prop: value }` into each device bucket that has a value. */
function responsive(
  rules: Rules,
  selector: string,
  values: DeviceValues<number> | undefined,
  toDecls: (v: number) => string,
) {
  if (!values) return;
  for (const device of ['desktop', 'tablet', 'mobile'] as Device[]) {
    const v = values[device];
    if (isNum(v)) rules[device].push(`${selector}{${toDecls(v)}}`);
  }
}

function contentWidthValue(style: SectionStyle): string | null {
  switch (style.contentWidth) {
    case 'full':
      return 'none';
    case 'custom':
      return isNum(style.customWidth) && style.customWidth > 0 ? px(style.customWidth) : null;
    case 'narrow':
    case 'page':
    case 'wide':
      return px(CONTENT_WIDTH_PX[style.contentWidth]);
    default:
      return null;
  }
}

/** True when the style object sets anything at all. */
export function hasSectionStyle(style: SectionStyle | undefined): boolean {
  if (!style) return false;
  return Object.values(style).some((v) => {
    if (v == null || v === '') return false;
    if (typeof v === 'object') return Object.values(v).some((x) => x != null);
    return true;
  });
}

/** Builds the scoped CSS for one section's style overrides ('' when nothing is set). */
export function sectionStyleCss(section: PageSection): string {
  const style = section.style;
  if (!hasSectionStyle(style) || !style) return '';

  const scope = `.zt-s-${section.id}`;
  const root = `${scope} .zs-root>*`;
  // Outermost grid(s) inside the section only — ".zs-root" in the :not() keeps grids in the
  // surrounding page (e.g. the builder's own CSS-grid layout) from counting as ancestors.
  const grid = `${scope} .zs-root .grid:not(.zs-root .grid .grid)`;
  const rules = emptyRules();
  const base: string[] = [];

  // Spacing — padding replaces the theme's built-in padding on the section root.
  responsive(rules, root, style.paddingTop, (v) => `padding-top:${px(v)}!important`);
  responsive(rules, root, style.paddingBottom, (v) => `padding-bottom:${px(v)}!important`);
  responsive(rules, root, style.paddingX, (v) => `padding-left:${px(v)}!important;padding-right:${px(v)}!important`);
  responsive(rules, scope, style.marginTop, (v) => `margin-top:${px(v)}`);
  responsive(rules, scope, style.marginBottom, (v) => `margin-bottom:${px(v)}`);
  responsive(rules, root, style.minHeight, (v) => `min-height:${px(v)}!important`);

  // Content width — retargets the theme's centred max-width containers.
  const width = contentWidthValue(style);
  if (width) {
    base.push(`${scope} .zs-root .mx-auto[class*="max-w-"]{max-width:${width}!important}`);
    if (width === 'none') base.push(`${scope} .zs-root .mx-auto[class*="max-w-"]{width:100%}`);
  }
  if (style.layout === 'boxed') {
    const boxWidth = width && width !== 'none' ? width : px(CONTENT_WIDTH_PX.page);
    // min() keeps a 16px gutter on narrow screens so rounded boxed sections never touch the edge.
    base.push(`${root}{width:min(100% - 32px,${boxWidth});margin-left:auto!important;margin-right:auto!important}`);
  }

  // Cards & grid.
  const cardMax = isNum(style.cardMaxWidth) && style.cardMaxWidth > 0 ? px(style.cardMaxWidth) : null;
  responsive(rules, grid, style.columns, (v) => {
    const n = Math.max(1, Math.min(8, Math.round(v)));
    return `grid-template-columns:repeat(${n},minmax(0,${cardMax ?? '1fr'}))!important${cardMax ? ';justify-content:center' : ''}`;
  });
  if (cardMax && !style.columns) {
    base.push(`${grid}{grid-template-columns:repeat(auto-fit,minmax(min(100%,160px),${cardMax}))!important;justify-content:center}`);
  }
  responsive(rules, grid, style.cardGap, (v) => `gap:${px(v)}!important`);
  responsive(rules, `${scope} .zs-root .flex.overflow-x-auto`, style.cardGap, (v) => `gap:${px(v)}!important`);
  if (isNum(style.cardRadius)) {
    const r = px(style.cardRadius);
    base.push(`${grid}>*{border-radius:${r}!important;overflow:hidden}`);
    base.push(`${grid}>* [class*="rounded"]{border-radius:${r}!important}`);
  }

  // Background & colours.
  if (style.backgroundColor) base.push(`${root}{background-color:${style.backgroundColor}!important}`);
  if (style.backgroundImage) {
    const o = isNum(style.backgroundOverlay) ? Math.max(0, Math.min(1, style.backgroundOverlay)) : 0;
    const overlay = o > 0 ? `linear-gradient(rgba(0,0,0,${o}),rgba(0,0,0,${o})),` : '';
    const image = (url: string) => `background-image:${overlay}url("${url.replace(/"/g, '%22')}")!important`;
    base.push(`${root}{${image(style.backgroundImage)};background-size:cover!important;background-position:center!important}`);
    // The saved address is the 800px copy, which looks soft across a computer screen.
    const large = deriveImageVariants(style.backgroundImage)?.large;
    if (large) base.push(`@media(min-width:801px){${root}{${image(large)}}}`);
  }
  if (style.textColor) {
    base.push(`${root}{color:${style.textColor}!important}`);
    base.push(
      `${root} :where(h1,h2,h3,h4,h5,h6,p,li,blockquote,figcaption,label,summary,dt,dd):not(button *, [class*="bg-"] *){color:${style.textColor}!important}`,
    );
  }

  // Shape.
  if (isNum(style.borderRadius)) base.push(`${root}{border-radius:${px(style.borderRadius)}!important;overflow:hidden}`);
  if (style.shadow && style.shadow !== 'none') base.push(`${root}{box-shadow:${SHADOWS[style.shadow]}}`);

  return [
    ...base,
    ...rules.desktop,
    rules.tablet.length ? `${TABLET_QUERY}{${rules.tablet.join('')}}` : '',
    rules.mobile.length ? `${MOBILE_QUERY}{${rules.mobile.join('')}}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

// ---------------------------------------------------------------------------
// Blocks
// ---------------------------------------------------------------------------

export function blockCssScopeClass(block: Pick<PageBlock, 'id'>): string {
  return `zt-b-${block.id}`;
}

/**
 * Scoped CSS for one block's Style overrides. Targets `.zt-b-<id> > :last-child`:
 * on the storefront the wrapper holds only the block; in the builder canvas
 * the block follows the selection-outline overlay, so it is still last.
 */
export function blockStyleCss(block: PageBlock): string {
  const style: BlockStyle | undefined = block.style;
  if (!style || !hasSectionStyle(style as SectionStyle)) return '';
  const wrap = `.${blockCssScopeClass(block)}`;
  const el = `${wrap}>:last-child`;
  const rules = emptyRules();
  const base: string[] = [];
  const decl: string[] = [];

  if (style.align) {
    // The wrapper may be a flex item that shrinks to its content; stretch it so alignment is visible.
    base.push(`${wrap}{text-align:${style.align};align-self:stretch;width:100%}`);
    if (style.maxWidth || style.align !== 'left') decl.push(`margin-left:${style.align === 'left' ? '0' : 'auto'}!important;margin-right:${style.align === 'right' ? '0' : 'auto'}!important`);
    decl.push(`text-align:${style.align}!important`);
  }
  if (style.textColor) {
    decl.push(`color:${style.textColor}!important`);
    base.push(`${el} :where(h1,h2,h3,h4,h5,h6,p,span,li,a){color:${style.textColor}!important}`);
  }
  const family = fontStack(style.fontFamily);
  if (family) {
    decl.push(`font-family:${family}!important`);
    base.push(`${el} *{font-family:inherit!important}`);
  }
  if (isNum(style.fontWeight)) decl.push(`font-weight:${Math.round(style.fontWeight)}!important`);
  if (isNum(style.lineHeight)) decl.push(`line-height:${style.lineHeight}!important`);
  if (isNum(style.letterSpacing)) decl.push(`letter-spacing:${style.letterSpacing}em!important`);
  if (style.textTransform) decl.push(`text-transform:${style.textTransform}!important`);
  if (isNum(style.maxWidth) && style.maxWidth > 0) decl.push(`max-width:${px(style.maxWidth)}!important`);
  if (style.backgroundColor) decl.push(`background:${style.backgroundColor}!important`);
  if (style.borderColor || isNum(style.borderWidth)) {
    decl.push(`border-style:solid!important;border-width:${px(isNum(style.borderWidth) ? style.borderWidth : 1)}!important`);
    if (style.borderColor) decl.push(`border-color:${style.borderColor}!important`);
  }
  if (isNum(style.borderRadius)) decl.push(`border-radius:${px(style.borderRadius)}!important;overflow:hidden`);
  if (isNum(style.paddingX)) decl.push(`padding-left:${px(style.paddingX)}!important;padding-right:${px(style.paddingX)}!important`);
  if (isNum(style.paddingY)) decl.push(`padding-top:${px(style.paddingY)}!important;padding-bottom:${px(style.paddingY)}!important`);
  if (style.fullWidth) {
    base.push(`${wrap}{align-self:stretch;width:100%}`);
    decl.push('display:block!important;width:100%!important;text-align:center');
  }
  if (decl.length) base.push(`${el}{${decl.join(';')}}`);

  responsive(rules, el, style.fontSize, (v) => `font-size:${px(v)}!important`);
  responsive(rules, el, style.marginTop, (v) => `margin-top:${px(v)}!important`);
  responsive(rules, el, style.marginBottom, (v) => `margin-bottom:${px(v)}!important`);

  return [
    ...base,
    ...rules.desktop,
    rules.tablet.length ? `${TABLET_QUERY}{${rules.tablet.join('')}}` : '',
    rules.mobile.length ? `${MOBILE_QUERY}{${rules.mobile.join('')}}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** CSS for every styled block inside a section (emitted once per section). */
export function sectionBlocksCss(section: PageSection): string {
  return (section.blocks ?? []).map(blockStyleCss).filter(Boolean).join('\n');
}

// ---------------------------------------------------------------------------
// Phones
// ---------------------------------------------------------------------------

type MobileLayout = 'stack' | 'grid' | 'carousel';

/**
 * What "Auto" means on phones for each section type — chosen so a page
 * looks right without the merchant touching anything (e.g. a 4-up trust row
 * becomes a 2x2 grid instead of four squeezed columns).
 */
export function autoMobileLayout(section: PageSection): { layout: MobileLayout; visible?: number } | null {
  const t = section.type;
  // Modern landing sections (lp*) lay themselves out on phones.
  if (t.startsWith('lp')) return null;
  if (t === 'featuredCollection') return section.settings?.enableCarousel ? { layout: 'carousel', visible: 2.2 } : null;
  if (t === 'multiColumn' || /^features?$|trust|howItWorks|steps|spec|checklist/i.test(t)) return { layout: 'grid' };
  return null;
}

/** The section's outermost card container: a grid, or a horizontal flex scroller. */
function itemsSelector(scope: string): string {
  const box = ':is(.grid,.flex.overflow-x-auto)';
  return `${scope} .zs-root ${box}:not(.zs-root ${box} *)`;
}

/** Phone-only CSS for one section: card layout, text alignment, stacking order. */
export function sectionMobileCss(section: PageSection): string {
  if (section.type === 'collectionList') return ''; // has its own per-device controls
  const style = section.style ?? {};
  const scope = `.zt-s-${section.id}`;
  const root = `${scope} .zs-root>*`;
  const out: string[] = [];

  if (sectionSupportsGrid(section.type)) {
    const auto = autoMobileLayout(section);
    const chosen = style.mobileLayout && style.mobileLayout !== 'auto' ? style.mobileLayout : auto?.layout;
    if (chosen) {
      const items = itemsSelector(scope);
      const gap = isNum(style.cardGap?.mobile) ? style.cardGap!.mobile! : 16;
      const reset = `${items}>*{width:auto!important;max-width:none!important;flex-basis:auto!important;min-width:0}`;
      if (chosen === 'carousel') {
        const v = Math.max(1, Math.min(6, style.mobileCardsVisible ?? auto?.visible ?? 1.25));
        const gaps = Number.isInteger(v) ? v - 1 : Math.floor(v);
        out.push(
          `${items}{display:grid!important;grid-template-columns:none!important;grid-auto-flow:column!important;` +
            `grid-auto-columns:calc((100% - ${px(gap * gaps)}) / ${v})!important;gap:${px(gap)}!important;` +
            `overflow-x:auto!important;scroll-snap-type:x mandatory;scrollbar-width:none;overscroll-behavior-x:contain;` +
            // Bleed to the screen edge so swiping feels native, keeping the first card aligned with the page gutter.
            `margin-left:-24px!important;margin-right:-24px!important;padding-left:24px!important;padding-right:24px!important;scroll-padding-inline:24px}`,
          `${items}::-webkit-scrollbar{display:none}`,
          reset,
          `${items}>*{scroll-snap-align:start}`,
        );
      } else {
        const n = chosen === 'stack' ? 1 : Math.max(1, Math.min(4, Math.round(style.columns?.mobile ?? 2)));
        out.push(
          `${items}{display:grid!important;grid-auto-flow:row!important;grid-template-columns:repeat(${n},minmax(0,1fr))!important;gap:${px(gap)}!important;overflow:visible!important;margin-left:0!important;margin-right:0!important}`,
          reset,
        );
        // An odd item out on a 2-up grid spans the full row instead of leaving a hole.
        if (n === 2) out.push(`${items}>:last-child:nth-child(odd){grid-column:1/-1}`);
      }
    }
  }

  if (style.mobileTextAlign) {
    const a = style.mobileTextAlign;
    const flex = a === 'left' ? 'flex-start' : a === 'right' ? 'flex-end' : 'center';
    out.push(
      `${root}{text-align:${a}!important}`,
      `${root} :is(.text-left,.text-center,.text-right){text-align:${a}!important}`,
      `${root} .flex-col:is(.items-start,.items-center,.items-end){align-items:${flex}!important}`,
      `${root} :is(.justify-start,.justify-center,.justify-end):not(.grid){justify-content:${flex}!important}`,
    );
  }

  if (style.mobileReverse) {
    const box = ':is(.grid,.flex)';
    out.push(`${scope} .zs-root ${box}:not(.zs-root ${box} *){display:flex!important;flex-direction:column-reverse!important}`);
  }

  return out.length ? `${MOBILE_QUERY}{${out.join('')}}` : '';
}

/**
 * Page-wide phone defaults, emitted once per page: desktop-sized vertical
 * section padding is scaled down, and slideshow arrows give way to swiping.
 * A section's own Style-panel padding still wins (it is !important).
 */
export const ZS_MOBILE_BASE_CSS = `${MOBILE_QUERY}{
.zs-root>:is(.py-12){padding-top:2.5rem;padding-bottom:2.5rem}
.zs-root>:is(.py-16){padding-top:3rem;padding-bottom:3rem}
.zs-root>:is(.py-20){padding-top:3.5rem;padding-bottom:3.5rem}
.zs-root>:is(.py-24,.py-28,.py-32){padding-top:4rem;padding-bottom:4rem}
.zs-root :is([aria-label="Previous slide"],[aria-label="Next slide"]){display:none!important}
}`;
