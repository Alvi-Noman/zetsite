import type { CSSProperties, ReactNode } from 'react';
import type { SectionComponentProps, SectionSchema, SettingField } from '../types.js';
import { ALIGN_FIELD, ASPECT_CLASS, IMAGE_ASPECT_FIELD, WIDTH_FIELD, gapField, widthClass, type ContentAlign, type ContentWidth, type ImageAspect } from '../layout.js';
import { PRODUCT_CARD_SIZES, ResponsiveImage } from '../ResponsiveImage.js';
import {
  ACCENT,
  ArrowIcon,
  CheckIcon,
  INK,
  PRIMARY,
  Stars,
  TECH_BG,
  exampleCards,
  kitStyleField,
  mix,
  pastel,
  productToCard,
  resolveStyle,
  useStoreProducts,
  type KitCard,
  type KitStyle,
} from './shared.js';

/**
 * Featured collection (product grid) in six design languages. Section
 * heading/intro, card design and section surface all change with the style.
 */

export interface KitProductsSettings {
  style?: KitStyle;
  collectionHandle?: string;
  limit?: number;
  columns?: '2' | '3' | '4';
  columnsMobile?: '1' | '2';
  enableCarousel?: boolean;
  backgroundColor?: string;
  imageAspect?: ImageAspect;
  showSecondaryImage?: boolean;
  showSoldOutBadge?: boolean;
  showRating?: boolean;
  showDescription?: boolean;
  description?: string;
  eyebrow?: string;
  align?: ContentAlign;
  width?: ContentWidth;
  gap?: number;
}

const DEFAULT_ASPECT: Record<KitStyle, ImageAspect> = {
  minimal: 'portrait',
  editorial: 'portrait',
  press: 'square',
  tech: 'square',
  playful: 'square',
  clinical: 'portrait',
};

function productFields(defaultStyle: KitStyle): SettingField[] {
  return [
    kitStyleField(defaultStyle),
    { key: 'collectionHandle', type: 'collection', label: 'Collection', default: '', tab: 'content' },
    { key: 'limit', type: 'number', label: 'Max products', default: 8, min: 1, max: 24, tab: 'content' },
    { key: 'eyebrow', type: 'text', label: 'Small label above the title', default: '', tab: 'content' },
    { key: 'showDescription', type: 'boolean', label: 'Show description', default: false, tab: 'content' },
    { key: 'description', type: 'richtext', label: 'Description', default: '', tab: 'content' },
    {
      key: 'columns',
      type: 'select',
      label: 'Columns (desktop)',
      default: '4',
      tab: 'style',
      display: 'buttons',
      options: [
        { label: '2', value: '2' },
        { label: '3', value: '3' },
        { label: '4', value: '4' },
      ],
    },
    {
      key: 'columnsMobile',
      type: 'select',
      label: 'Columns (mobile)',
      default: '2',
      tab: 'style',
      display: 'buttons',
      options: [
        { label: '1', value: '1' },
        { label: '2', value: '2' },
      ],
    },
    { key: 'enableCarousel', type: 'boolean', label: 'Show as a swipeable row', default: false, tab: 'style' },
    { key: 'backgroundColor', type: 'color', label: 'Background color', tab: 'style' },
    { ...IMAGE_ASPECT_FIELD, default: DEFAULT_ASPECT[defaultStyle] },
    { key: 'showSecondaryImage', type: 'boolean', label: 'Show second image on hover', default: true, tab: 'style' },
    { key: 'showRating', type: 'boolean', label: 'Show star ratings', default: true, tab: 'style', visibleWhen: { key: 'style', in: ['press', 'tech', 'playful', 'clinical'] } },
    { key: 'showSoldOutBadge', type: 'boolean', label: 'Show "Sold out" badge', default: true, tab: 'style' },
    ALIGN_FIELD,
    WIDTH_FIELD,
    gapField(24),
  ];
}

interface CardProps {
  card: KitCard;
  i: number;
  aspect: string;
  rating: boolean;
}

function Img({ card, className, secondary }: { card: KitCard; className: string; secondary?: boolean }) {
  const src = secondary ? card.secondaryImage : card.image;
  if (!src) return null;
  return <ResponsiveImage src={src} alt={secondary ? '' : card.title} sizes={PRODUCT_CARD_SIZES} className={className} />;
}

/** Image box with optional hover swap to the second photo. */
function Media({ card, aspect, className = '', style, children }: { card: KitCard; aspect: string; className?: string; style?: CSSProperties; children?: ReactNode }) {
  return (
    <div className={`relative overflow-hidden ${aspect || 'aspect-square'} ${className}`} style={style}>
      <Img
        card={card}
        className={`absolute inset-0 h-full w-full object-cover transition-all duration-700 group-hover:scale-[1.04] ${card.secondaryImage ? 'group-hover:opacity-0' : ''} ${card.soldOut ? 'grayscale' : ''}`}
      />
      {card.secondaryImage ? <Img card={card} secondary className="hidden [@media(hover:hover)]:block absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-700 group-hover:opacity-100" /> : null}
      {children}
    </div>
  );
}

function Price({ card, className = '', compareClass = 'opacity-50' }: { card: KitCard; className?: string; compareClass?: string }) {
  if (!card.price) return null;
  return (
    <span className={className}>
      {card.price}
      {card.compareAt ? <s className={`ml-2 font-normal ${compareClass}`}>{card.compareAt}</s> : null}
    </span>
  );
}

function MinimalCard({ card, aspect }: CardProps) {
  return (
    <a href={card.href} className="group block">
      <Media card={card} aspect={aspect} className="bg-[#F3F1EC]">
        {card.soldOut ? <span className="absolute left-3 top-3 bg-white px-2 py-1 text-[11px] uppercase tracking-wider">Sold out</span> : null}
        {!card.soldOut && card.compareAt ? <span className="absolute left-3 top-3 bg-white px-2 py-1 text-[11px] uppercase tracking-wider">Sale</span> : null}
        <span className="absolute bottom-3 right-3 flex h-10 w-10 translate-y-2 items-center justify-center rounded-full bg-white text-lg text-neutral-900 opacity-0 shadow-sm transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100" aria-hidden>
          +
        </span>
      </Media>
      <div className="mt-3 flex items-start justify-between gap-3 text-sm">
        <span className="text-neutral-900">{card.title}</span>
        <Price card={card} className="shrink-0 text-neutral-600" />
      </div>
    </a>
  );
}

function EditorialCard({ card, aspect }: CardProps) {
  return (
    <a href={card.href} className="group block text-center">
      <Media card={card} aspect={aspect} className="bg-[#EDE7DD]" />
      <h3 className="zs-font-heading mt-5 text-xl leading-snug">{card.title}</h3>
      <Price card={card} className="mt-1.5 block text-xs uppercase tracking-[0.2em] text-neutral-500" />
      <span className="mt-3 inline-block border-b border-current pb-0.5 text-[11px] uppercase tracking-[0.25em] opacity-0 transition-opacity group-hover:opacity-100">Discover</span>
    </a>
  );
}

function PressCard({ card, i, aspect, rating }: CardProps) {
  return (
    <a href={card.href} className="group flex h-full flex-col border-t-2 border-neutral-900 pt-4">
      <div className="mb-3 flex items-baseline justify-between">
        <span className="zs-font-heading text-3xl leading-none text-neutral-300">No. {i + 1}</span>
        {i === 0 ? (
          <span className="text-[10px] font-extrabold uppercase tracking-[0.18em]" style={{ color: PRIMARY }}>
            Editor’s pick
          </span>
        ) : card.compareAt ? (
          <span className="text-[10px] font-extrabold uppercase tracking-[0.18em]" style={{ color: PRIMARY }}>
            On sale
          </span>
        ) : null}
      </div>
      <Media card={card} aspect={aspect} className="rounded-md bg-neutral-100" />
      {rating ? (
        <span className="mt-3 flex items-center gap-1.5 text-xs text-neutral-500">
          <Stars rating={card.rating} size={12} color={PRIMARY} /> {card.reviews} reviews
        </span>
      ) : null}
      <h3 className="zs-font-heading mt-2 text-lg leading-snug text-neutral-900 group-hover:underline">{card.title}</h3>
      <div className="mt-auto flex items-center justify-between pt-3">
        <Price card={card} className="text-base font-bold" compareClass="text-neutral-400" />
        <span className="flex items-center gap-1 text-xs font-bold uppercase tracking-wider" style={{ color: PRIMARY }}>
          Shop <ArrowIcon size={12} />
        </span>
      </div>
    </a>
  );
}

function TechCard({ card, aspect, rating }: CardProps) {
  return (
    <a href={card.href} className="group flex h-full flex-col rounded-2xl border border-black/[0.06] bg-white p-2.5 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_24px_50px_-20px_rgba(20,10,60,.35)]">
      <Media card={card} aspect={aspect} className="rounded-xl" style={{ background: `linear-gradient(160deg, ${mix(PRIMARY, 10)}, #f4f4f8)` }}>
        {card.discount ? (
          <span className="absolute left-2.5 top-2.5 rounded-md px-2 py-1 text-[11px] font-bold text-white" style={{ backgroundColor: PRIMARY }}>
            −{card.discount}%
          </span>
        ) : null}
      </Media>
      <div className="flex flex-1 flex-col px-1.5 pb-1 pt-3">
        <div className="flex items-center gap-2 text-[11px] font-medium text-neutral-500">
          <span className={`h-1.5 w-1.5 rounded-full ${card.soldOut ? 'bg-neutral-400' : 'bg-emerald-500'}`} />
          {card.soldOut ? 'Out of stock' : 'In stock · ships today'}
          {rating ? <span className="ml-auto flex items-center gap-1 text-neutral-700">★ {card.rating.toFixed(1)}</span> : null}
        </div>
        <h3 className="mt-1.5 text-[15px] font-semibold leading-snug text-neutral-900">{card.title}</h3>
        <div className="mt-auto flex items-center justify-between pt-3">
          <Price card={card} className="text-base font-bold text-neutral-900" />
          <span className="flex h-9 w-9 items-center justify-center rounded-lg text-white transition-transform group-hover:scale-110" style={{ backgroundColor: TECH_BG }} aria-hidden>
            <ArrowIcon size={14} />
          </span>
        </div>
      </div>
    </a>
  );
}

function PlayfulCard({ card, i, aspect, rating }: CardProps) {
  return (
    <a
      href={card.href}
      className="group flex h-full flex-col rounded-[28px] border-2 p-2.5 shadow-[0_0_0_0_currentColor] transition-all duration-200 hover:-translate-y-1 hover:shadow-[6px_6px_0_0_currentColor]"
      style={{ backgroundColor: pastel(i), borderColor: INK, color: INK }}
    >
      <Media card={card} aspect={aspect} className="rounded-[22px] border-2 bg-white" style={{ borderColor: INK }}>
        {card.compareAt ? (
          <span className="absolute right-2 top-2 rotate-6 rounded-full border-2 px-2.5 py-1 text-xs font-extrabold" style={{ backgroundColor: ACCENT, borderColor: INK }}>
            {card.discount ? `${card.discount}% off` : 'Sale'}
          </span>
        ) : null}
      </Media>
      <div className="flex flex-1 flex-col px-2 pb-1.5 pt-3">
        {rating ? (
          <span className="flex items-center gap-1 text-xs font-bold">
            <Stars rating={card.rating} size={12} color="currentColor" /> ({card.reviews})
          </span>
        ) : null}
        <h3 className="zs-font-heading mt-1 text-lg font-bold leading-tight">{card.title}</h3>
        <div className="mt-auto flex items-center justify-between pt-3">
          <Price card={card} className="-rotate-2 rounded-full border-2 bg-white px-3 py-1 text-sm font-extrabold" />
          <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 bg-white text-lg font-bold transition-transform group-hover:rotate-90" style={{ borderColor: INK }} aria-hidden>
            +
          </span>
        </div>
      </div>
    </a>
  );
}

function ClinicalCard({ card, aspect, rating }: CardProps) {
  return (
    <a href={card.href} className="group flex h-full flex-col rounded-3xl bg-white p-3 shadow-[0_12px_40px_-18px_rgba(10,40,40,.28)] ring-1 ring-black/[0.04] transition-shadow hover:shadow-[0_20px_50px_-18px_rgba(10,40,40,.4)]">
      <Media card={card} aspect={aspect} className="rounded-2xl" style={{ backgroundColor: mix(PRIMARY, 8) }}>
        <span className="absolute left-2.5 top-2.5 flex flex-col gap-1.5">
          {card.discount ? (
            <span className="rounded-full px-2.5 py-1 text-[11px] font-bold text-white" style={{ backgroundColor: ACCENT }}>
              Save {card.discount}%
            </span>
          ) : null}
          {card.soldOut ? <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold">Sold out</span> : null}
        </span>
      </Media>
      <div className="flex flex-1 flex-col px-1.5 pt-3.5">
        {rating ? (
          <span className="flex items-center gap-1.5 text-xs font-semibold text-neutral-600">
            <Stars rating={card.rating} size={13} /> {card.rating.toFixed(1)} ({card.reviews})
          </span>
        ) : null}
        <h3 className="mt-1.5 text-base font-bold leading-snug">{card.title}</h3>
        <Price card={card} className="mt-1 text-lg font-extrabold" compareClass="text-sm text-neutral-400" />
        <span className="mt-auto pt-3">
          <span className="flex w-full items-center justify-center gap-2 rounded-xl py-3 text-sm font-bold text-white transition-opacity group-hover:opacity-90" style={{ backgroundColor: PRIMARY }}>
            {card.soldOut ? 'View product' : 'Add to cart'}
          </span>
        </span>
      </div>
    </a>
  );
}

const CARDS: Record<KitStyle, (p: CardProps) => ReactNode> = {
  minimal: MinimalCard,
  editorial: EditorialCard,
  press: PressCard,
  tech: TechCard,
  playful: PlayfulCard,
  clinical: ClinicalCard,
};

const SECTION_BG: Record<KitStyle, string> = {
  minimal: '#ffffff',
  editorial: '#F7F3EC',
  press: '#ffffff',
  tech: '#F3F3F7',
  playful: '#ffffff',
  clinical: '#ffffff',
};

/** Section heading row, per style. */
function Header({
  style,
  title,
  eyebrow,
  description,
  actions,
  align,
  widthCls,
}: {
  style: KitStyle;
  title: ReactNode;
  eyebrow?: string;
  description?: string;
  actions?: ReactNode;
  align: ContentAlign;
  widthCls: string;
}) {
  const centred = style === 'editorial' || style === 'playful' || style === 'clinical' || align === 'center';
  const titleStyle: Record<KitStyle, { className: string; style: CSSProperties }> = {
    minimal: { className: 'text-neutral-900', style: { fontSize: 'clamp(24px, 2.4cqw, 34px)', fontWeight: 500, letterSpacing: '-0.02em' } },
    editorial: { className: '', style: { fontSize: 'clamp(32px, 4cqw, 56px)', fontWeight: 500, lineHeight: 1.05 } },
    press: { className: 'text-neutral-900', style: { fontSize: 'clamp(28px, 3cqw, 44px)', lineHeight: 1.05 } },
    tech: { className: 'text-neutral-900', style: { fontSize: 'clamp(30px, 3.4cqw, 50px)', letterSpacing: '-0.035em', lineHeight: 1.05 } },
    playful: { className: '', style: { fontSize: 'clamp(34px, 4.4cqw, 64px)', lineHeight: 1, letterSpacing: '-0.02em' } },
    clinical: { className: '', style: { fontSize: 'clamp(28px, 3.2cqw, 46px)', letterSpacing: '-0.03em', lineHeight: 1.08 } },
  };
  const t = titleStyle[style];
  return (
    <div className={`mx-auto mb-10 md:mb-12 ${widthCls} ${centred ? 'text-center' : 'flex flex-col gap-4 md:flex-row md:items-end md:justify-between'}`}>
      <div className={centred ? 'mx-auto max-w-2xl' : ''}>
        {style === 'press' ? <div className="mb-4 h-1 w-14" style={{ backgroundColor: PRIMARY }} /> : null}
        {eyebrow ? (
          <p
            className={`mb-3 text-xs uppercase ${style === 'editorial' ? 'tracking-[0.35em] text-neutral-500' : style === 'press' || style === 'clinical' ? 'font-bold tracking-[0.18em]' : style === 'tech' ? 'font-semibold tracking-[0.15em]' : 'tracking-[0.2em] text-neutral-500'}`}
            style={style === 'press' || style === 'clinical' || style === 'tech' ? { color: PRIMARY } : undefined}
          >
            {style === 'editorial' ? `— ${eyebrow} —` : eyebrow}
          </p>
        ) : null}
        <h2 className={t.className} style={t.style}>
          {title}
        </h2>
        {style === 'playful' ? (
          <svg className="mx-auto mt-2 h-3 w-40" viewBox="0 0 160 12" fill="none" aria-hidden style={{ color: ACCENT }}>
            <path d="M2 8c20-8 30 6 52 0s32-8 52 0 32 6 52-2" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
          </svg>
        ) : null}
        {description ? <p className={`mt-4 text-base text-neutral-600 ${centred ? 'mx-auto max-w-xl' : 'max-w-xl'}`}>{description}</p> : null}
      </div>
      {actions ? <div className={centred ? 'mt-6' : 'shrink-0'}>{actions}</div> : null}
    </div>
  );
}

const MOBILE_COLS = { '1': 'grid-cols-1', '2': 'grid-cols-2' } as const;
const DESKTOP_COLS = { '2': 'md:grid-cols-2', '3': 'md:grid-cols-3', '4': 'md:grid-cols-4' } as const;

export function createKitFeaturedCollection(defaultStyle: KitStyle) {
  const fields = productFields(defaultStyle);
  const schema: SectionSchema = {
    type: 'featuredCollection',
    label: 'Featured collection',
    allowedBlockTypes: ['collectionTitle', 'button'],
    defaultBlocks: [{ type: 'collectionTitle', settings: { fallbackText: 'Featured products' } }],
    fields,
    defaultSettings: Object.fromEntries(fields.filter((f) => f.default !== undefined).map((f) => [f.key, f.default])),
  };

  function FeaturedCollection({ settings, storeSlug, onFieldChange, blocks, renderBlocks, demo }: SectionComponentProps<KitProductsSettings>) {
    const style = resolveStyle(settings.style, defaultStyle);
    const limit = settings.limit || 8;
    const { products, collectionName } = useStoreProducts(storeSlug, settings.collectionHandle, limit);
    const titleBlock = (blocks ?? []).find((b) => b.type === 'collectionTitle');
    const title = collectionName ?? (titleBlock?.settings.fallbackText as string | undefined) ?? 'Featured products';
    const columns = Number(settings.columns) || 4;
    const gap = settings.gap ?? (style === 'minimal' ? 20 : 24);
    const widthCls = widthClass(settings.width, 'max-w-7xl');
    const aspect = ASPECT_CLASS[settings.imageAspect ?? DEFAULT_ASPECT[style]] ?? ASPECT_CLASS.portrait;
    const showSecondary = settings.showSecondaryImage ?? true;
    const real = products.map((p) => productToCard(p, showSecondary, settings.showSoldOutBadge ?? true));
    const showExamples = real.length === 0 && !!(onFieldChange || demo);
    const cards = showExamples ? exampleCards(settings.enableCarousel ? 8 : Math.min(limit, columns), !demo, showSecondary) : real;
    const Card = CARDS[style];
    const rating = settings.showRating ?? true;
    const carousel = settings.enableCarousel ?? false;

    return (
      <section className="px-5 py-16 md:px-10 md:py-24" style={{ backgroundColor: settings.backgroundColor || SECTION_BG[style], color: INK }}>
        <Header
          style={style}
          title={titleBlock ? title : null}
          eyebrow={settings.eyebrow}
          description={settings.showDescription ? settings.description : undefined}
          actions={renderBlocks?.((b) => b.type === 'button')}
          align={settings.align ?? 'left'}
          widthCls={widthCls}
        />
        {showExamples && !demo ? <p className="mb-6 text-center text-xs text-neutral-500">Example products — add products to your store to replace these</p> : null}
        {cards.length === 0 ? (
          <p className="text-center text-sm text-neutral-400">No products to show yet</p>
        ) : carousel ? (
          <div className={`mx-auto flex snap-x snap-mandatory overflow-x-auto pb-4 ${widthCls}`} style={{ gap }}>
            {cards.map((c, i) => (
              <div key={c.key} className="w-[72%] shrink-0 snap-start md:w-auto" style={{ flexBasis: `calc((100% - ${columns - 1} * ${gap}px) / ${columns})` }}>
                <Card card={c} i={i} aspect={aspect} rating={rating} />
              </div>
            ))}
          </div>
        ) : (
          <div className={`mx-auto grid ${MOBILE_COLS[settings.columnsMobile ?? '2'] ?? 'grid-cols-2'} ${DESKTOP_COLS[settings.columns ?? '4'] ?? 'md:grid-cols-4'} ${widthCls}`} style={{ gap }}>
            {cards.map((c, i) => (
              <Card key={c.key} card={c} i={i} aspect={aspect} rating={rating} />
            ))}
          </div>
        )}
        {style === 'clinical' && cards.length ? (
          <p className="mx-auto mt-8 flex max-w-7xl items-center justify-center gap-2 text-sm text-neutral-500">
            <CheckIcon size={14} /> Free delivery over ৳2,500 · 60-day money-back guarantee
          </p>
        ) : null}
      </section>
    );
  }
  return { schema, Component: FeaturedCollection };
}
