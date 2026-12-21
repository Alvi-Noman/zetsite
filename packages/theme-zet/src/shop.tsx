import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  CoverImage,
  dataBlock,
  dealEnd,
  defaultsOf,
  Editable,
  initialNow,
  MOBILE_IMAGE_FIELD,
  ResponsiveImage,
  sampleItem,
  storeHref,
  toShopItem,
  useSlidePhotos,
  type SectionComponentProps,
  type SectionDefinition,
  type SettingField,
  type ShopItem,
} from '@zetsite/theme-kit';
import { gridClass, type ZetCardComponent } from './card.js';
import { ORDER_NOW, type ZetLook } from './looks.js';
import { ExampleNote, FILL, isPreview, LINE, Shell, TINT, Title, useCategories, useRowProducts, type Category, type ZetDemo } from './shared.js';

// =============================================================================
// Banner: sliding pictures, with small banners or the category list beside them

interface SlideData {
  imageUrl?: string;
  mobileImageUrl?: string;
  heading?: string;
  subheading?: string;
  buttonText?: string;
  buttonUrl?: string;
}

/** Same fields as the other themes' slides, plus banners that already have their text in the picture. */
export const slideBlock = dataBlock('slide', 'Banner', [
  { key: 'imageUrl', type: 'image', label: 'Picture', default: '', tab: 'content', help: 'Best size 1600 × 700 px.' },
  MOBILE_IMAGE_FIELD,
  { key: 'heading', type: 'text', label: 'Heading', default: 'নতুন কালেকশন', tab: 'content', help: 'Leave the texts empty if your picture already has them.' },
  { key: 'subheading', type: 'text', label: 'Text', default: '', tab: 'content' },
  { key: 'buttonText', type: 'text', label: 'Button text', default: '', tab: 'content' },
  { key: 'buttonUrl', type: 'url', label: 'Link', default: '/', tab: 'content' },
]);

export const sideBannerBlock = dataBlock('sideBanner', 'Small banner', [
  { key: 'imageUrl', type: 'image', label: 'Picture', default: '', tab: 'content', help: 'Best size 800 × 450 px.' },
  { key: 'heading', type: 'text', label: 'Text', default: 'অফার দেখুন', tab: 'content' },
  { key: 'buttonUrl', type: 'url', label: 'Link', default: '/', tab: 'content' },
]);

interface BannerSettings {
  layout: 'wide' | 'side' | 'menu';
  intervalSeconds: number;
  autoplay: boolean;
  cornerRadius: number;
}

const SLIDE_SHADE = 'linear-gradient(90deg, rgba(0,0,0,.72), rgba(0,0,0,.42) 48%, rgba(0,0,0,0) 85%)';
const SMALL_SHADE = 'linear-gradient(to top, rgba(0,0,0,.72), rgba(0,0,0,0) 65%)';
const MENU_ROWS = 9;

function CategoryMenu({ items, radius }: { items: Category[]; radius: number }) {
  return (
    <nav aria-label="সব ক্যাটাগরি" className="hidden w-[240px] shrink-0 overflow-hidden border bg-white lg:block" style={{ borderColor: LINE, borderRadius: radius }}>
      <p className="px-4 py-3 text-[15px] font-semibold" style={FILL}>
        সব ক্যাটাগরি
      </p>
      <ul>
        {items.slice(0, MENU_ROWS).map((c) => (
          <li key={c.key}>
            <a href={c.href} className="flex items-center justify-between gap-2 px-4 py-[9px] text-[15px] hover:bg-black/[.04]">
              <span className="truncate">{c.name}</span>
              <ChevronRight size={16} className="shrink-0 opacity-50" aria-hidden />
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function createBanner(look: ZetLook, examples: ZetDemo): SectionDefinition {
  const fields: SettingField[] = [
    {
      key: 'layout',
      type: 'select',
      label: 'Layout',
      default: look.hero,
      tab: 'style',
      options: [
        { label: 'Banner only', value: 'wide' },
        { label: 'With two small banners', value: 'side' },
        { label: 'With category list', value: 'menu' },
      ],
    },
    { key: 'cornerRadius', type: 'number', label: 'Corner radius', default: look.radius, min: 0, max: 40, unit: 'px', tab: 'style' },
    { key: 'autoplay', type: 'boolean', label: 'Change banners automatically', default: true, tab: 'style' },
    { key: 'intervalSeconds', type: 'number', label: 'Change every', default: 5, min: 2, max: 15, unit: 's', tab: 'style', visibleWhen: { key: 'autoplay', in: [true] } },
  ];

  function Banner({ settings: s, blocks, storeSlug, onFieldChange, demo, priority }: SectionComponentProps<BannerSettings>) {
    const slides = (blocks ?? []).filter((b) => b.type === 'slide').map((b) => b.settings as SlideData);
    const small = (blocks ?? []).filter((b) => b.type === 'sideBanner').map((b) => b.settings as SlideData);
    const [position, setPosition] = useState(0);
    const [held, setHeld] = useState(false);
    const index = slides.length ? position % slides.length : 0;
    const showPhoto = useSlidePhotos(index);
    const withMenu = s.layout === 'menu';
    const categories = useCategories(storeSlug, examples, isPreview({ onFieldChange, demo }), withMenu);
    const radius = s.cornerRadius ?? look.radius;

    useEffect(() => {
      if (s.autoplay === false || held || slides.length < 2 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const timer = setInterval(() => setPosition((i) => i + 1), (Number(s.intervalSeconds) || 5) * 1000);
      return () => clearInterval(timer);
    }, [s.autoplay, s.intervalSeconds, held, slides.length]);

    if (!slides.length) return onFieldChange ? <Shell>Add a banner to this section</Shell> : null;
    const go = (by: number) => setPosition((index + by + slides.length) % slides.length);
    const arrow = 'absolute top-1/2 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/90 text-neutral-900 hover:bg-white md:flex';

    return (
      <Shell className="py-3 md:py-5">
        <div className="flex gap-4">
          {withMenu && categories.items.length ? <CategoryMenu items={categories.items} radius={radius} /> : null}
          <div className={`grid min-w-0 flex-1 gap-2.5 md:gap-4 ${s.layout === 'side' && small.length ? 'md:grid-cols-[2fr_1fr]' : ''}`}>
            <div className="relative overflow-hidden bg-neutral-200" style={{ borderRadius: radius }} onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)}>
              {/* Every slide sits in the same grid cell, so the tallest one sets the height and nothing jumps. */}
              <div className="grid">
                {slides.map((slide, i) => {
                  const first = !!priority && i === 0;
                  const text = !!(slide.heading || slide.subheading || slide.buttonText);
                  const Heading = first ? 'h1' : 'p';
                  return (
                    <div
                      key={i}
                      aria-hidden={i !== index}
                      className={`relative flex min-h-[230px] items-center [grid-area:1/1] ${s.layout === 'wide' ? 'md:min-h-[440px]' : 'md:min-h-[410px]'} ${i === index ? '' : 'invisible'}`}
                    >
                      {showPhoto(i) ? <CoverImage src={slide.imageUrl} mobileSrc={slide.mobileImageUrl} overlay={text ? SLIDE_SHADE : undefined} priority={first} eager /> : null}
                      {slide.buttonUrl && !slide.buttonText ? <a href={slide.buttonUrl} className="absolute inset-0" aria-label={slide.heading || 'অফার দেখুন'} /> : null}
                      {text ? (
                        <div className="pointer-events-none relative max-w-[86%] px-5 py-8 text-white md:max-w-[66%] md:pl-[76px] md:pr-0">
                          {slide.heading ? <Heading className="zs-font-heading text-[25px] font-bold leading-[1.35] md:text-[42px]">{slide.heading}</Heading> : null}
                          {slide.subheading ? <p className="mt-1.5 text-[15px] leading-relaxed md:mt-2 md:text-lg">{slide.subheading}</p> : null}
                          {slide.buttonText ? (
                            <a href={slide.buttonUrl || '/'} className="zs-btn pointer-events-auto mt-4 inline-flex h-11 items-center px-6 text-[15px] font-semibold md:mt-6 md:h-12 md:px-8 md:text-base" style={FILL}>
                              {slide.buttonText}
                            </a>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
              {slides.length > 1 ? (
                <>
                  <button type="button" aria-label="আগের ব্যানার" onClick={() => go(-1)} className={`${arrow} left-3`}>
                    <ChevronLeft size={20} aria-hidden />
                  </button>
                  <button type="button" aria-label="পরের ব্যানার" onClick={() => go(1)} className={`${arrow} right-3`}>
                    <ChevronRight size={20} aria-hidden />
                  </button>
                  <div className="absolute inset-x-0 bottom-1 flex justify-center">
                    {slides.map((_, i) => (
                      <button key={i} type="button" aria-label={`ব্যানার ${i + 1}`} aria-current={i === index} onClick={() => setPosition(i)} className="p-2">
                        <span className={`block h-2 rounded-full ${i === index ? 'w-6 bg-white' : 'w-2 bg-white/55'}`} />
                      </button>
                    ))}
                  </div>
                </>
              ) : null}
            </div>
            {s.layout === 'side' && small.length ? (
              <div className="grid grid-cols-2 gap-2.5 md:grid-cols-1 md:gap-4">
                {small.slice(0, 2).map((b, i) => (
                  <a key={i} href={b.buttonUrl || '/'} className="relative flex min-h-[110px] items-end overflow-hidden bg-neutral-200 md:min-h-[150px]" style={{ borderRadius: radius }}>
                    <CoverImage src={b.imageUrl} overlay={b.heading ? SMALL_SHADE : undefined} sizes="(max-width: 767px) 60vw, 33vw" />
                    {b.heading ? <span className="relative p-3 text-[15px] font-semibold leading-snug text-white md:p-5 md:text-xl">{b.heading}</span> : null}
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </Shell>
    );
  }

  return {
    schema: {
      type: 'heroSlideshow',
      label: 'Banner',
      allowedBlockTypes: ['slide', 'sideBanner'],
      defaultBlocks: [{ type: 'slide' }],
      fields,
      defaultSettings: defaultsOf(fields),
    },
    Component: Banner,
  };
}

// =============================================================================
// Categories

interface CategoriesSettings {
  heading: string;
  source: 'all' | 'selected';
  items: { collection?: string; label?: string; image?: string }[];
  limit: number;
  look: 'circle' | 'square' | 'card';
  backgroundColor: string;
}

/** Large tiles fill one row where they can, so the last one isn't left on its own. */
const CARD_COLUMNS: Record<number, string> = { 3: 'md:grid-cols-3', 5: 'md:grid-cols-3 lg:grid-cols-5', 6: 'md:grid-cols-3 lg:grid-cols-6' };

export function createCategories(look: ZetLook, examples: ZetDemo): SectionDefinition {
  const fields: SettingField[] = [
    { key: 'heading', type: 'text', label: 'Heading', default: 'ক্যাটাগরি', tab: 'content' },
    {
      key: 'source',
      type: 'select',
      label: 'Show',
      default: 'all',
      tab: 'content',
      display: 'buttons',
      options: [
        { label: 'All collections', value: 'all' },
        { label: 'Hand-picked', value: 'selected' },
      ],
    },
    {
      key: 'items',
      type: 'repeater',
      label: 'Collections',
      default: [],
      tab: 'content',
      visibleWhen: { key: 'source', in: ['selected'] },
      itemFields: [
        { key: 'collection', type: 'collection', label: 'Collection' },
        { key: 'label', type: 'text', label: 'Name (optional)' },
        { key: 'image', type: 'image', label: 'Picture (optional)' },
      ],
      itemDefault: { collection: '', label: '', image: '' },
    },
    { key: 'limit', type: 'number', label: 'Maximum to show', default: 12, min: 2, max: 24, unit: '', tab: 'content' },
    {
      key: 'look',
      type: 'select',
      label: 'Picture shape',
      default: look.categories,
      tab: 'style',
      display: 'buttons',
      options: [
        { label: 'Round', value: 'circle' },
        { label: 'Square', value: 'square' },
        { label: 'Large', value: 'card' },
      ],
    },
    { key: 'backgroundColor', type: 'color', label: 'Background', default: '', tab: 'style' },
  ];

  function Categories({ settings: s, storeSlug, onFieldChange, demo }: SectionComponentProps<CategoriesSettings>) {
    const { items: all, examples: areExamples } = useCategories(storeSlug, examples, isPreview({ onFieldChange, demo }));
    const picks = s.source === 'selected' ? (s.items ?? []).filter((i) => i.collection) : [];
    const items = picks.length
      ? picks.map((p) => {
          const href = storeHref(`/collections/${p.collection}`);
          const match = all.find((c) => c.href === href);
          return { key: p.collection!, name: p.label || match?.name || p.collection!, image: p.image || match?.image, href };
        })
      : all;
    const shown = items.slice(0, Number(s.limit) || 12);
    if (!shown.length) return null;
    const shape = s.look ?? look.categories;

    const tiles =
      shape === 'card' ? (
        <div className={`grid grid-cols-2 gap-2.5 md:gap-4 ${CARD_COLUMNS[shown.length] ?? 'md:grid-cols-4'}`}>
          {shown.map((c) => (
            <a key={c.key} href={c.href} className={`relative flex items-end overflow-hidden bg-neutral-200 ${look.photo === 'portrait' ? 'aspect-[4/5]' : 'aspect-[5/4]'} max-md:[&:last-child:nth-child(odd)]:col-span-2 max-md:[&:last-child:nth-child(odd)]:aspect-[5/2]`} style={{ borderRadius: look.radius }}>
              {c.image ? <ResponsiveImage src={c.image} alt="" sizes="(max-width: 767px) 46vw, 300px" className="absolute inset-0 h-full w-full object-cover" /> : null}
              <span className="absolute inset-0" style={{ backgroundImage: SMALL_SHADE }} />
              <span className="relative p-3 text-[17px] font-semibold leading-snug text-white md:p-5 md:text-xl">{c.name}</span>
            </a>
          ))}
        </div>
      ) : (
        <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:flex-wrap md:justify-center md:gap-x-6 md:gap-y-5 md:overflow-visible md:px-0">
          {shown.map((c) => (
            <a key={c.key} href={c.href} className={`shrink-0 text-center ${shape === 'circle' ? 'w-[82px] md:w-[124px]' : 'w-[96px] md:w-[138px]'}`}>
              <span
                className="block aspect-square overflow-hidden border bg-white"
                style={{ borderColor: LINE, borderRadius: shape === 'circle' ? 999 : Math.max(look.radius, 4) }}
              >
                {c.image ? <ResponsiveImage src={c.image} alt="" sizes="140px" className="h-full w-full object-cover" /> : null}
              </span>
              <span className="mt-2 block text-[14px] font-medium leading-snug md:text-[15px]">{c.name}</span>
            </a>
          ))}
        </div>
      );

    return (
      <Shell background={s.backgroundColor}>
        <Title heading={s.heading} onFieldChange={onFieldChange} center={look.header === 'center'} />
        {areExamples && onFieldChange ? <ExampleNote>Example categories. Your collections appear here once they have products.</ExampleNote> : null}
        {tiles}
      </Shell>
    );
  }

  return {
    schema: { type: 'collectionList', label: 'Categories', fields, defaultSettings: defaultsOf(fields) },
    Component: Categories,
  };
}

// =============================================================================
// Product rows

interface RowSettings {
  heading: string;
  source: string;
  collectionHandle: string;
  limit: number;
  columns: number;
  allText: string;
  buttonText: string;
  backgroundColor: string;
  /** Set by the starter homepage so example rows don't all show the same products. */
  exampleGroup?: string;
}

const NTH = ['1st', '2nd', '3rd', '4th', '5th', '6th'];

/** Which products to show. Newest first by default, so a row is never empty in a shop that has products. */
const sourceFields = (newest = 'Newest products'): SettingField[] => [
  {
    key: 'source',
    type: 'select',
    label: 'Products',
    default: 'newest',
    tab: 'content',
    options: [{ label: newest, value: 'newest' }, ...NTH.map((n, i) => ({ label: `Your ${n} collection`, value: `c${i + 1}` }))],
  },
  { key: 'collectionHandle', type: 'collection', label: 'Or choose a collection', default: '', tab: 'content' },
];

export function createProductRow(look: ZetLook, Card: ZetCardComponent, examples: ZetDemo): SectionDefinition {
  const perRow = look.columns ?? 4;
  const fields: SettingField[] = [
    { key: 'heading', type: 'text', label: 'Heading', default: '', tab: 'content', help: 'Leave empty to use the collection’s name.' },
    ...sourceFields(),
    { key: 'limit', type: 'number', label: 'Products to show', default: perRow * 2, min: 2, max: 24, unit: '', tab: 'content' },
    { key: 'buttonText', type: 'text', label: 'Order button text', default: look.cta ?? ORDER_NOW, tab: 'content' },
    { key: 'allText', type: 'text', label: '"See all" text', default: 'সব দেখুন', tab: 'content' },
    { key: 'columns', type: 'number', label: 'Columns on desktop', default: perRow, min: 2, max: 6, unit: '', tab: 'style' },
    { key: 'backgroundColor', type: 'color', label: 'Background', default: '', tab: 'style' },
  ];

  function ProductRow({ settings: s, storeSlug, onFieldChange, demo, priority }: SectionComponentProps<RowSettings>) {
    const limit = Number(s.limit) || perRow * 2;
    const row = useRowProducts(storeSlug, s, limit);
    const useExamples = !row.products?.length && isPreview({ onFieldChange, demo });
    let items: ShopItem[] = (row.products ?? []).map(toShopItem);
    if (useExamples) {
      // Examples of the row's own kind first, then others to fill it.
      const own = examples.samples.filter((p) => p.group === s.exampleGroup);
      items = [...own, ...examples.samples.filter((p) => !own.includes(p))].slice(0, limit).map(sampleItem);
    }
    if (!items.length) return null;
    const center = look.header === 'center';
    const all =
      row.handle && s.allText && !useExamples ? (
        <a href={storeHref(`/collections/${row.handle}`)} className={`shrink-0 text-[15px] font-semibold underline-offset-4 hover:underline ${center ? 'max-md:hidden' : ''}`} style={{ color: 'var(--zs-color-primary)' }}>
          {s.allText}
        </a>
      ) : null;
    return (
      <Shell background={s.backgroundColor}>
        <Title heading={s.heading || (useExamples ? s.exampleGroup : row.name) || 'আমাদের পণ্য'} onFieldChange={onFieldChange} center={center}>
          {all}
        </Title>
        {useExamples && onFieldChange ? <ExampleNote>Example products. Yours appear here as soon as you add them.</ExampleNote> : null}
        <div className={gridClass(Number(s.columns) || perRow)}>
          {items.map((item, i) => (
            <Card key={item.key} item={item} storeSlug={storeSlug} cta={s.buttonText} priority={priority && i < 2} />
          ))}
        </div>
      </Shell>
    );
  }

  return {
    schema: { type: 'featuredCollection', label: 'Products', fields, defaultSettings: defaultsOf(fields) },
    Component: ProductRow,
  };
}

// =============================================================================
// Flash sale: discounted products under a running clock

interface FlashSettings extends RowSettings {
  endsAt: string;
}

/** How many products to look through for discounted ones. */
const DISCOUNT_POOL = 48;

function FlashClock({ left }: { left: number }) {
  const seconds = Math.max(0, Math.floor(left / 1000));
  const parts = [
    ['দিন', Math.floor(seconds / 86400)],
    ['ঘণ্টা', Math.floor(seconds / 3600) % 24],
    ['মিনিট', Math.floor(seconds / 60) % 60],
    ['সেকেন্ড', seconds % 60],
  ] as const;
  return (
    <div role="timer" className="flex gap-1.5">
      {parts.map(([label, value]) => (
        <div key={label} className="min-w-[52px] rounded px-1.5 py-1 text-center" style={FILL}>
          <p className="text-lg font-bold leading-tight tabular-nums">{String(value).padStart(2, '0')}</p>
          <p className="text-xs leading-tight">{label}</p>
        </div>
      ))}
    </div>
  );
}

export function createFlashSale(look: ZetLook, Card: ZetCardComponent, examples: ZetDemo): SectionDefinition {
  const perRow = look.columns ?? 4;
  const fields: SettingField[] = [
    { key: 'heading', type: 'text', label: 'Heading', default: 'ফ্ল্যাশ সেল', tab: 'content' },
    ...sourceFields('All products with a discount'),
    { key: 'endsAt', type: 'text', label: 'Sale ends at', default: '', tab: 'content', help: 'For example 2027-01-31 23:59, Bangladesh time. The section hides itself after that. Leave empty for no clock.' },
    { key: 'limit', type: 'number', label: 'Products to show', default: perRow, min: 2, max: 12, unit: '', tab: 'content' },
    { key: 'buttonText', type: 'text', label: 'Order button text', default: look.cta ?? ORDER_NOW, tab: 'content' },
    { key: 'backgroundColor', type: 'color', label: 'Background', default: '', tab: 'style' },
  ];

  function FlashSale({ settings: s, storeSlug, onFieldChange, demo }: SectionComponentProps<FlashSettings>) {
    const row = useRowProducts(storeSlug, s, DISCOUNT_POOL);
    const end = dealEnd(s.endsAt);
    const [now, setNow] = useState(initialNow);
    useEffect(() => {
      if (end == null) return;
      setNow(Date.now());
      const timer = setInterval(() => setNow(Date.now()), 1000);
      return () => clearInterval(timer);
    }, [end]);

    const limit = Number(s.limit) || perRow;
    const previewing = isPreview({ onFieldChange, demo });
    if (end != null && end <= now && !previewing) return null;
    // Only real discounts: a product with no "compare at" price never shows here.
    let items = (row.products ?? []).map(toShopItem).filter((i) => i.compareAt && !i.soldOut);
    const useExamples = !items.length && previewing;
    if (useExamples) items = examples.samples.filter((p) => p.compareAt).map(sampleItem);
    if (!items.length) return null;

    return (
      <Shell background={s.backgroundColor || TINT}>
        <div className={`mb-4 flex flex-wrap items-center gap-x-5 gap-y-3 md:mb-6 ${look.header === 'center' ? 'justify-center' : ''}`}>
          <Editable as="h2" fieldKey="heading" value={s.heading} onFieldChange={onFieldChange} className="text-[21px] leading-[1.35] md:text-[28px]" />
          {end != null && end > now ? <FlashClock left={end - now} /> : null}
        </div>
        {useExamples && onFieldChange ? <ExampleNote>Example products. Products with a “compare at” price appear here.</ExampleNote> : null}
        <div className={gridClass(perRow)}>
          {items.slice(0, limit).map((item) => (
            <Card key={item.key} item={item} storeSlug={storeSlug} cta={s.buttonText} />
          ))}
        </div>
      </Shell>
    );
  }

  return {
    schema: { type: 'flashSale', label: 'Flash sale', fields, defaultSettings: defaultsOf(fields) },
    Component: FlashSale,
  };
}

