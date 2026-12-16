import { useCallback, useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { SectionComponentProps, SectionSchema, SettingField } from './types.js';
import { fetchStorefrontCollections, peekStorefrontCollections, type StorefrontCollection } from './api.js';
import { ALIGN_CLASS, ALIGN_FIELD, WIDTH_FIELD, widthClass, type ContentAlign, type ContentWidth } from './layout.js';
import { CARD_SHAPE_OPTIONS, SQUARE_ONLY_SHAPES, cardShapeStyle, shapeDefaultAspect, type CardShape } from './shapes.js';
import { DEMO_PHOTOS, demoImage } from './defaultHomepage.js';
import { storeHref } from './cart.js';
import { ResponsiveImage } from './ResponsiveImage.js';

/**
 * Collection list ("Shop by category") shared by every theme. Each theme
 * passes a skin (type + spacing); everything else is merchant-controlled:
 * all vs. hand-picked collections (unlimited), grid or carousel separately on
 * desktop and mobile, columns per device, gaps, mask shapes with corner
 * radius and border, label placement, hover effect, autoplay.
 */

type Layout = 'grid' | 'carousel';
type LabelPosition = 'below' | 'overlay-bottom' | 'overlay-center' | 'hidden';
type Aspect = 'auto' | 'square' | 'portrait' | 'tall' | 'landscape' | 'wide';

export interface CollectionListItem {
  collection?: string;
  label?: string;
  image?: string;
}

export interface CollectionListSettings {
  source: 'all' | 'selected';
  limit: number;
  items: CollectionListItem[];
  layoutDesktop: Layout;
  layoutMobile: Layout;
  columnsDesktop?: number;
  columnsTablet: number;
  columnsMobile: number;
  peekMobile: boolean;
  gapDesktop?: number;
  gapMobile: number;
  showArrows: boolean;
  showDots: boolean;
  autoplay: number;
  shape: CardShape;
  aspect?: Aspect;
  cornerRadius: number;
  borderWidth: number;
  borderColor: string;
  hover: 'zoom' | 'lift' | 'none';
  labelPosition: LabelPosition;
  labelSize: 'sm' | 'md' | 'lg';
  labelAlign: 'left' | 'center';
  overlayOpacity: number;
  showCount: boolean;
  align: ContentAlign;
  width: ContentWidth;
  // Legacy keys (sections saved before the redesign).
  columns?: string;
  gap?: number;
  imageAspect?: string;
}

export interface CollectionListSkin {
  /** Outer <section> classes: padding/background. */
  sectionClass: string;
  /** Space between the heading blocks and the tiles. */
  headingClass: string;
  /** Typography for tile labels (weight, case, tracking, family). */
  labelClass: string;
  /** Background for tiles with no image. */
  placeholderClass: string;
  /** Theme-specific starting values. */
  defaults?: Partial<CollectionListSettings>;
}

const ASPECT_RATIO: Record<Exclude<Aspect, 'auto'>, string> = {
  square: '1 / 1',
  portrait: '4 / 5',
  tall: '2 / 3',
  landscape: '4 / 3',
  wide: '16 / 9',
};

const LEGACY_ASPECT: Record<string, Aspect> = { square: 'square', portrait: 'portrait', landscape: 'landscape', natural: 'auto' };

const EXAMPLES = [
  { name: 'New arrivals', photo: DEMO_PHOTOS.rackNeutral },
  { name: 'Best sellers', photo: DEMO_PHOTOS.flatlay },
  { name: 'Home & living', photo: DEMO_PHOTOS.livingYellowChair },
  { name: 'Self-care', photo: DEMO_PHOTOS.serum },
  { name: 'Accessories', photo: DEMO_PHOTOS.tote },
  { name: 'Footwear', photo: DEMO_PHOTOS.sneakersColor },
  { name: 'Audio', photo: DEMO_PHOTOS.headphonesYellow },
  { name: 'Coffee', photo: DEMO_PHOTOS.latte },
];

const CAROUSEL_ON: { key: string; in: unknown[] }[] = [
  { key: 'layoutDesktop', in: ['carousel'] },
  { key: 'layoutMobile', in: ['carousel'] },
];

function collectionListFields(defaults: Required<Pick<CollectionListSettings, 'columnsDesktop' | 'gapDesktop' | 'aspect'>>): SettingField[] {
  return [
    // ── Content ──
    {
      key: 'source',
      type: 'select',
      label: 'Show',
      display: 'buttons',
      group: 'Collections',
      options: [
        { label: 'All collections', value: 'all' },
        { label: 'Hand-picked', value: 'selected' },
      ],
    },
    {
      key: 'limit',
      type: 'number',
      label: 'Maximum to show',
      min: 0,
      max: 48,
      unit: '',
      help: '0 shows every collection.',
      group: 'Collections',
      visibleWhen: { key: 'source', in: ['all'] },
    },
    {
      key: 'items',
      type: 'repeater',
      label: 'Collections',
      group: 'Collections',
      help: 'Add as many as you like, in any order. Title and image are optional overrides.',
      visibleWhen: { key: 'source', in: ['selected'] },
      itemDefault: { collection: '', label: '', image: '' },
      itemFields: [
        { key: 'collection', type: 'collection', label: 'Collection' },
        { key: 'label', type: 'text', label: 'Custom title (optional)' },
        { key: 'image', type: 'image', label: 'Custom image (optional)' },
      ],
    },
    { key: 'showCount', type: 'boolean', label: 'Show product count', group: 'Collections' },

    // ── Style: layout ──
    {
      key: 'layoutDesktop',
      type: 'select',
      label: 'Desktop layout',
      tab: 'style',
      display: 'buttons',
      group: 'Layout',
      options: [
        { label: 'Grid', value: 'grid' },
        { label: 'Carousel', value: 'carousel' },
      ],
    },
    {
      key: 'layoutMobile',
      type: 'select',
      label: 'Mobile layout',
      tab: 'style',
      display: 'buttons',
      group: 'Layout',
      options: [
        { label: 'Grid', value: 'grid' },
        { label: 'Carousel', value: 'carousel' },
      ],
    },
    { key: 'columnsDesktop', type: 'number', label: 'Cards per row — desktop', tab: 'style', group: 'Layout', min: 1, max: 8, unit: '', default: defaults.columnsDesktop },
    { key: 'columnsTablet', type: 'number', label: 'Cards per row — tablet', tab: 'style', group: 'Layout', min: 1, max: 6, unit: '' },
    { key: 'columnsMobile', type: 'number', label: 'Cards per row — mobile', tab: 'style', group: 'Layout', min: 1, max: 4, unit: '' },
    {
      key: 'peekMobile',
      type: 'boolean',
      label: 'Peek next card on mobile',
      tab: 'style',
      group: 'Layout',
      help: 'Shows part of the next card so shoppers know they can swipe.',
      visibleWhen: { key: 'layoutMobile', in: ['carousel'] },
    },
    { key: 'gapDesktop', type: 'number', label: 'Gap — desktop', tab: 'style', group: 'Layout', min: 0, max: 80, default: defaults.gapDesktop },
    { key: 'gapMobile', type: 'number', label: 'Gap — mobile', tab: 'style', group: 'Layout', min: 0, max: 48 },
    { ...WIDTH_FIELD, group: 'Layout' },
    { ...ALIGN_FIELD, label: 'Heading alignment', group: 'Layout' },

    // ── Style: carousel ──
    { key: 'showArrows', type: 'boolean', label: 'Arrows (desktop)', tab: 'style', group: 'Carousel', visibleWhen: CAROUSEL_ON },
    { key: 'showDots', type: 'boolean', label: 'Dots', tab: 'style', group: 'Carousel', visibleWhen: CAROUSEL_ON },
    {
      key: 'autoplay',
      type: 'number',
      label: 'Autoplay',
      tab: 'style',
      group: 'Carousel',
      min: 0,
      max: 10,
      unit: 's',
      help: '0 turns autoplay off. Pauses while hovered.',
      visibleWhen: CAROUSEL_ON,
    },

    // ── Style: shape ──
    { key: 'shape', type: 'select', label: 'Shape', tab: 'style', group: 'Shape', display: 'shapes', options: CARD_SHAPE_OPTIONS },
    {
      key: 'aspect',
      type: 'select',
      label: 'Aspect ratio',
      tab: 'style',
      group: 'Shape',
      default: defaults.aspect,
      visibleWhen: { key: 'shape', in: ['rectangle', 'pill', 'arch', 'leaf', 'blob'] },
      options: [
        { label: 'Auto (fits the shape)', value: 'auto' },
        { label: 'Square 1:1', value: 'square' },
        { label: 'Portrait 4:5', value: 'portrait' },
        { label: 'Tall 2:3', value: 'tall' },
        { label: 'Landscape 4:3', value: 'landscape' },
        { label: 'Wide 16:9', value: 'wide' },
      ],
    },
    {
      key: 'cornerRadius',
      type: 'number',
      label: 'Corner radius',
      tab: 'style',
      group: 'Shape',
      min: 0,
      max: 64,
      visibleWhen: { key: 'shape', in: ['rectangle', 'arch', 'leaf'] },
    },
    { key: 'borderWidth', type: 'number', label: 'Border', tab: 'style', group: 'Shape', min: 0, max: 16 },
    { key: 'borderColor', type: 'color', label: 'Border color', tab: 'style', group: 'Shape' },
    {
      key: 'hover',
      type: 'select',
      label: 'Hover effect',
      tab: 'style',
      group: 'Shape',
      display: 'buttons',
      options: [
        { label: 'Zoom', value: 'zoom' },
        { label: 'Lift', value: 'lift' },
        { label: 'None', value: 'none' },
      ],
    },

    // ── Style: labels ──
    {
      key: 'labelPosition',
      type: 'select',
      label: 'Title position',
      tab: 'style',
      group: 'Titles',
      options: [
        { label: 'Below the image', value: 'below' },
        { label: 'On the image — bottom', value: 'overlay-bottom' },
        { label: 'On the image — centered', value: 'overlay-center' },
        { label: 'Hidden', value: 'hidden' },
      ],
    },
    {
      key: 'labelSize',
      type: 'select',
      label: 'Title size',
      tab: 'style',
      group: 'Titles',
      display: 'buttons',
      options: [
        { label: 'S', value: 'sm' },
        { label: 'M', value: 'md' },
        { label: 'L', value: 'lg' },
      ],
    },
    {
      key: 'labelAlign',
      type: 'select',
      label: 'Title alignment',
      tab: 'style',
      group: 'Titles',
      display: 'buttons',
      options: [
        { label: 'Left', value: 'left' },
        { label: 'Center', value: 'center' },
      ],
    },
    {
      key: 'overlayOpacity',
      type: 'number',
      label: 'Image darkening',
      tab: 'style',
      group: 'Titles',
      min: 0,
      max: 80,
      unit: '%',
      visibleWhen: { key: 'labelPosition', in: ['overlay-bottom', 'overlay-center'] },
    },
  ];
}

const BASE_DEFAULTS: Omit<CollectionListSettings, 'columnsDesktop' | 'gapDesktop' | 'aspect'> & {
  columnsDesktop: number;
  gapDesktop: number;
  aspect: Aspect;
} = {
  source: 'all',
  limit: 0,
  items: [],
  layoutDesktop: 'grid',
  layoutMobile: 'carousel',
  columnsDesktop: 4,
  columnsTablet: 3,
  columnsMobile: 2,
  peekMobile: true,
  gapDesktop: 24,
  gapMobile: 12,
  showArrows: true,
  showDots: true,
  autoplay: 0,
  shape: 'rectangle',
  aspect: 'auto',
  cornerRadius: 12,
  borderWidth: 0,
  borderColor: '#e5e5e5',
  hover: 'zoom',
  labelPosition: 'below',
  labelSize: 'md',
  labelAlign: 'center',
  overlayOpacity: 35,
  showCount: true,
  align: 'center',
  width: 'page',
};

const clampInt = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

interface Tile {
  key: string;
  name: string;
  href?: string;
  image?: string | null;
  count?: number;
}

/** Label font sizes in px: [desktop, mobile]. Overlay titles run larger. */
const LABEL_PX = {
  below: { sm: [14, 13], md: [16, 14], lg: [20, 16] },
  overlay: { sm: [16, 14], md: [20, 16], lg: [28, 20] },
} as const;

function trackCss(layout: Layout, cols: number, gap: number, peek: boolean): string {
  if (layout === 'grid') {
    return `display:grid;grid-auto-flow:row;grid-auto-columns:auto;grid-template-columns:repeat(${cols},minmax(0,1fr));gap:${gap}px;overflow:visible;`;
  }
  const visible = peek ? cols + 0.35 : cols;
  const gaps = peek ? cols : cols - 1;
  return `display:grid;grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:calc((100% - ${gaps * gap}px) / ${visible});gap:${gap}px;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none;overscroll-behavior-x:contain;`;
}

export function createCollectionList(skin: CollectionListSkin) {
  const defaults = { ...BASE_DEFAULTS, ...skin.defaults } as typeof BASE_DEFAULTS;
  // Keys that older saved sections express through legacy fields stay out of
  // defaultSettings, so the registry's defaults-merge can't mask them.
  const { columnsDesktop, gapDesktop, aspect, ...mergedDefaults } = defaults;

  const schema: SectionSchema = {
    type: 'collectionList',
    label: 'Collection list',
    allowedBlockTypes: ['heading'],
    defaultBlocks: [{ type: 'heading', settings: { text: 'Shop by category', size: 'md' } }],
    // Every control shows the value actually in effect, even when the
    // section has never saved that key.
    fields: collectionListFields({ columnsDesktop, gapDesktop, aspect }).map((f) => ({
      ...f,
      default: f.default ?? (mergedDefaults as Record<string, unknown>)[f.key],
    })),
    defaultSettings: mergedDefaults,
  };

  function CollectionList({ settings: s, storeSlug, renderBlocks, onFieldChange, demo }: SectionComponentProps<CollectionListSettings>) {
    const isBuilder = Boolean(onFieldChange);
    // Builder canvas and theme previews both show example tiles for an empty store.
    const showExamples = isBuilder || Boolean(demo);
    const [collections, setCollections] = useState<StorefrontCollection[] | null>(() => peekStorefrontCollections(storeSlug) ?? null);
    const scope = `zcl-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;

    useEffect(() => {
      let cancelled = false;
      fetchStorefrontCollections(storeSlug).then((cs) => {
        if (!cancelled) setCollections(cs);
      });
      return () => {
        cancelled = true;
      };
    }, [storeSlug]);

    // ── normalise (incl. pre-redesign settings) ──
    const colsD = clampInt(s.columnsDesktop ?? (s.columns ? Number(s.columns) : undefined), 1, 8, columnsDesktop);
    const colsT = clampInt(s.columnsTablet, 1, 6, Math.min(colsD, 3));
    const colsM = clampInt(s.columnsMobile, 1, 4, 2);
    const tileSizes = `(max-width: 767px) ${Math.round(100 / colsM)}vw, (max-width: 1023px) ${Math.round(100 / colsT)}vw, ${Math.round(100 / colsD)}vw`;
    const gapD = clampInt(s.gapDesktop ?? s.gap, 0, 120, gapDesktop);
    const gapM = clampInt(s.gapMobile, 0, 80, 12);
    const aspectKey: Aspect = s.aspect ?? (s.imageAspect ? LEGACY_ASPECT[s.imageAspect] : undefined) ?? aspect;
    const shape: CardShape = CARD_SHAPE_OPTIONS.some((o) => o.value === s.shape) ? s.shape : 'rectangle';
    const ratio =
      aspectKey === 'auto' || SQUARE_ONLY_SHAPES.includes(shape) ? shapeDefaultAspect(shape) : ASPECT_RATIO[aspectKey] ?? '4 / 5';
    const [rw, rh] = ratio.split('/').map((n) => Number(n.trim()));
    const shapeStyle = cardShapeStyle(shape, Number(s.cornerRadius ?? 12), rw / rh || 1);
    const borderWidth = clampInt(s.borderWidth, 0, 16, 0);
    const labelPosition: LabelPosition = s.labelPosition ?? 'below';
    const overlay = labelPosition === 'overlay-bottom' || labelPosition === 'overlay-center';
    const labelSize = s.labelSize ?? 'md';
    const [fsD, fsM] = LABEL_PX[overlay ? 'overlay' : 'below'][labelSize] ?? LABEL_PX.below.md;
    const layoutD: Layout = s.layoutDesktop === 'carousel' ? 'carousel' : 'grid';
    const layoutM: Layout = s.layoutMobile === 'grid' ? 'grid' : 'carousel';
    const anyCarousel = layoutD === 'carousel' || layoutM === 'carousel';

    // ── resolve tiles ──
    let tiles: Tile[] = [];
    let examples = false;
    if (collections) {
      const byHandle = new Map(collections.map((c) => [c.handle, c]));
      if (s.source === 'selected') {
        tiles = (Array.isArray(s.items) ? s.items : []).flatMap((item, i): Tile[] => {
          const c = item.collection ? byHandle.get(item.collection) : undefined;
          if (!c && !isBuilder) return [];
          return [
            {
              key: `${i}-${item.collection ?? ''}`,
              name: item.label || c?.name || 'Choose a collection',
              href: c ? storeHref(`/collections/${c.handle}`) : undefined,
              image: item.image || c?.image,
              count: c?.productCount,
            },
          ];
        });
      } else {
        const limit = clampInt(s.limit, 0, 500, 0);
        tiles = (limit ? collections.slice(0, limit) : collections).map((c) => ({
          key: c.id,
          name: c.name,
          href: storeHref(`/collections/${c.handle}`),
          image: c.image,
          count: c.productCount,
        }));
      }
      if (tiles.length === 0 && showExamples) {
        examples = true;
        const n = s.source === 'all' && s.limit ? Math.min(s.limit, EXAMPLES.length) : Math.max(colsD, 4);
        tiles = EXAMPLES.slice(0, Math.min(n, EXAMPLES.length)).map((e) => ({ key: e.name, name: e.name, image: demoImage(e.photo, 800, 1000), count: 12 }));
      }
    }

    // Nothing to show on the live store: hide the section entirely rather
    // than leave an orphaned heading.
    if (collections && tiles.length === 0 && !showExamples) return null;

    const mobile = '@container zs-page (max-width:767px)';
    const tablet = '@container zs-page (max-width:1023px)';
    const navDisplay = (l: Layout) => (l === 'carousel' ? 'flex' : 'none');
    const css = `
.${scope} .zcl-track{${trackCss(layoutD, colsD, gapD, false)}}
.${scope} .zcl-track::-webkit-scrollbar{display:none}
.${scope} .zcl-track>*{scroll-snap-align:start;min-width:0}
.${scope} .zcl-nav{display:${navDisplay(layoutD)}}
.${scope} .zcl-label{font-size:${fsD}px}
${tablet}{.${scope} .zcl-track{${trackCss(layoutD, colsT, Math.round((gapD + gapM) / 2), false)}}}
${mobile}{.${scope} .zcl-track{${trackCss(layoutM, colsM, gapM, layoutM === 'carousel' && s.peekMobile !== false)}}.${scope} .zcl-nav{display:${navDisplay(layoutM)}}.${scope} .zcl-arrow{display:none}.${scope} .zcl-label{font-size:${fsM}px}}
.${scope} .zcl-media img{transition:transform .6s cubic-bezier(.2,.7,.2,1)}
${s.hover === 'zoom' ? `.${scope} .zcl-tile:hover .zcl-media img{transform:scale(1.07)}` : ''}
${s.hover === 'lift' ? `.${scope} .zcl-tile{transition:transform .25s ease,filter .25s ease}.${scope} .zcl-tile:hover{transform:translateY(-4px);filter:drop-shadow(0 10px 18px rgba(0,0,0,.14))}` : ''}
`;

    const align = ALIGN_CLASS[s.align] ?? ALIGN_CLASS.center;
    const labelAlign = s.labelAlign === 'left' ? 'text-left items-start' : 'text-center items-center';
    const overlayOpacity = clampInt(s.overlayOpacity, 0, 90, 35) / 100;
    const frameStyle: CSSProperties = {
      ...shapeStyle,
      aspectRatio: ratio,
      padding: borderWidth || undefined,
      background: borderWidth ? s.borderColor || '#e5e5e5' : undefined,
    };

    return (
      <section className={`${skin.sectionClass} ${scope}`}>
        <style>{css}</style>
        <div className={`flex flex-col ${skin.headingClass} ${align}`}>{renderBlocks?.()}</div>
        <div className={`mx-auto ${widthClass(s.width, 'max-w-6xl')}`}>
          {examples && isBuilder ? (
            <p className="mb-5 text-center text-xs text-neutral-500">
              Example collections — create collections under Products › Collections to show your own.
            </p>
          ) : null}
          {collections === null ? (
            <div className="zcl-track">
              {Array.from({ length: colsD }, (_, i) => (
                <div key={i} className={`${skin.placeholderClass} animate-pulse`} style={{ ...shapeStyle, aspectRatio: ratio }} />
              ))}
            </div>
          ) : (
            <Carousel
              enabled={anyCarousel}
              autoplay={clampInt(s.autoplay, 0, 30, 0)}
              showArrows={s.showArrows !== false}
              showDots={s.showDots !== false}
              count={tiles.length}
            >
              {tiles.map((t) => {
                const Wrapper = t.href && !isBuilder ? 'a' : 'div';
                return (
                  <Wrapper key={t.key} href={t.href && !isBuilder ? t.href : undefined} className="zcl-tile group block">
                    <div style={frameStyle} className="relative">
                      <div className={`zcl-media relative h-full w-full overflow-hidden ${skin.placeholderClass}`} style={shapeStyle}>
                        {t.image ? (
                          <ResponsiveImage src={t.image} alt={t.name} sizes={tileSizes} className="absolute inset-0 h-full w-full object-cover" />
                        ) : (
                          <span className="absolute inset-0 flex items-center justify-center text-4xl font-semibold text-neutral-400">
                            {t.name.charAt(0).toUpperCase()}
                          </span>
                        )}
                        {overlay ? (
                          <div
                            className={`absolute inset-0 flex flex-col p-[8%] text-white ${labelAlign} ${
                              labelPosition === 'overlay-center' ? 'justify-center' : 'justify-end'
                            }`}
                            style={{
                              background:
                                labelPosition === 'overlay-center'
                                  ? `rgba(0,0,0,${overlayOpacity})`
                                  : `linear-gradient(to top, rgba(0,0,0,${Math.min(0.9, overlayOpacity * 1.8)}), rgba(0,0,0,0) 60%)`,
                            }}
                          >
                            <span className={`zcl-label leading-tight ${skin.labelClass}`}>{t.name}</span>
                            {s.showCount && t.count !== undefined ? <span className="mt-1 text-xs opacity-80">{countLabel(t.count)}</span> : null}
                          </div>
                        ) : null}
                      </div>
                    </div>
                    {labelPosition === 'below' ? (
                      <div className={`mt-3 flex flex-col ${labelAlign}`}>
                        <span className={`zcl-label leading-snug text-neutral-900 ${skin.labelClass} group-hover:underline underline-offset-4`}>{t.name}</span>
                        {s.showCount && t.count !== undefined ? <span className="mt-0.5 text-xs text-neutral-500">{countLabel(t.count)}</span> : null}
                      </div>
                    ) : null}
                  </Wrapper>
                );
              })}
            </Carousel>
          )}
        </div>
      </section>
    );
  }

  return { schema, CollectionList };
}

function countLabel(n: number) {
  return `${n} product${n === 1 ? '' : 's'}`;
}

/**
 * Scrollable track + arrows/dots. Always renders the track; whether it's a
 * grid or a scroller at each breakpoint is decided by the section's CSS, and
 * the nav row hides itself wherever the layout is a grid.
 */
function Carousel({
  enabled,
  autoplay,
  showArrows,
  showDots,
  count,
  children,
}: {
  enabled: boolean;
  autoplay: number;
  showArrows: boolean;
  showDots: boolean;
  count: number;
  children: ReactNode;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [state, setState] = useState({ index: 0, pages: 1, atStart: true, atEnd: true });
  const hoverRef = useRef(false);

  const step = useCallback(() => {
    const track = trackRef.current;
    const first = track?.firstElementChild as HTMLElement | null;
    if (!track || !first) return 0;
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    return first.getBoundingClientRect().width + gap;
  }, []);

  const measure = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const st = step() || 1;
    const max = track.scrollWidth - track.clientWidth;
    setState({
      index: Math.round(track.scrollLeft / st),
      pages: max > 2 ? Math.round(max / st) + 1 : 1,
      atStart: track.scrollLeft <= 2,
      atEnd: track.scrollLeft >= max - 2,
    });
  }, [step]);

  useEffect(() => {
    if (!enabled) return;
    const track = trackRef.current;
    if (!track) return;
    measure();
    track.addEventListener('scroll', measure, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    ro?.observe(track);
    return () => {
      track.removeEventListener('scroll', measure);
      ro?.disconnect();
    };
  }, [enabled, measure, count]);

  useEffect(() => {
    if (!enabled || !autoplay) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => {
      const track = trackRef.current;
      if (!track || hoverRef.current || document.hidden) return;
      const max = track.scrollWidth - track.clientWidth;
      if (max <= 2) return;
      if (track.scrollLeft >= max - 2) track.scrollTo({ left: 0, behavior: 'smooth' });
      else track.scrollBy({ left: step(), behavior: 'smooth' });
    }, autoplay * 1000);
    return () => window.clearInterval(id);
  }, [enabled, autoplay, step]);

  const go = (dir: -1 | 1) => trackRef.current?.scrollBy({ left: dir * step(), behavior: 'smooth' });
  const arrowClass =
    'zcl-arrow flex h-10 w-10 items-center justify-center rounded-full border border-neutral-300 bg-white text-neutral-900 transition-opacity hover:border-neutral-900 disabled:opacity-30';

  return (
    <div onMouseEnter={() => (hoverRef.current = true)} onMouseLeave={() => (hoverRef.current = false)}>
      <div ref={trackRef} className="zcl-track">
        {children}
      </div>
      {enabled && (showArrows || showDots) && state.pages > 1 ? (
        <div className="zcl-nav mt-6 items-center justify-center gap-4">
          {showArrows ? (
            <button type="button" aria-label="Previous" className={arrowClass} disabled={state.atStart} onClick={() => go(-1)}>
              ‹
            </button>
          ) : null}
          {showDots ? (
            <div className="flex items-center gap-1.5">
              {Array.from({ length: state.pages }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-label={`Go to slide ${i + 1}`}
                  onClick={() => trackRef.current?.scrollTo({ left: i * step(), behavior: 'smooth' })}
                  className={`h-1.5 rounded-full transition-all ${i === state.index ? 'w-6 bg-neutral-900' : 'w-1.5 bg-neutral-300'}`}
                />
              ))}
            </div>
          ) : null}
          {showArrows ? (
            <button type="button" aria-label="Next" className={arrowClass} disabled={state.atEnd} onClick={() => go(1)}>
              ›
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
