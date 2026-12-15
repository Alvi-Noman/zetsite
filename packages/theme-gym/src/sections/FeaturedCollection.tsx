import { useEffect, useState } from 'react';
import { ExampleProductGrid } from '@zetsite/theme-kit';
import type { SectionComponentProps, SectionSchema } from '@zetsite/theme-kit';
import {
  fetchStorefrontCollection,
  fetchStorefrontProducts, peekProductGrid,
  type StorefrontProduct,
  ALIGN_FIELD,
  WIDTH_FIELD,
  gapField,
  ALIGN_CLASS,
  widthClass,
  IMAGE_ASPECT_FIELD,
  ASPECT_CLASS,
  PRODUCT_CARD_SIZES,
  ResponsiveImage,
  formatMoney,
  storeHref,
  type ContentAlign,
  type ContentWidth,
  type ImageAspect,
} from '@zetsite/theme-kit';

export interface FeaturedCollectionSettings {
  collectionHandle: string;
  limit: number;
  columns: '2' | '3' | '4';
  columnsMobile: '1' | '2';
  backgroundColor: string;
  align: ContentAlign;
  width: ContentWidth;
  gap: number;
  imageAspect: ImageAspect;
  showSecondaryImage: boolean;
  showSoldOutBadge: boolean;
  enableCarousel: boolean;
  showDescription: boolean;
  description: string;
}

export const featuredCollectionSchema: SectionSchema = {
  type: 'featuredCollection',
  label: 'Featured collection',
  allowedBlockTypes: ['collectionTitle', 'button'],
  defaultBlocks: [{ type: 'collectionTitle', settings: { fallbackText: 'Featured products' } }],
  fields: [
    { key: 'collectionHandle', type: 'collection', label: 'Collection', default: '', tab: 'content' },
    { key: 'limit', type: 'number', label: 'Max products', default: 8, tab: 'content' },
    { key: 'showDescription', type: 'boolean', label: 'Show description', default: false, tab: 'content' },
    { key: 'description', type: 'richtext', label: 'Description', default: '', tab: 'content' },
    {
      key: 'columns',
      type: 'select',
      label: 'Columns (desktop)',
      default: '4',
      tab: 'style',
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
      options: [
        { label: '1', value: '1' },
        { label: '2', value: '2' },
      ],
    },
    { key: 'enableCarousel', type: 'boolean', label: 'Show as carousel on desktop', default: false, tab: 'style' },
    { key: 'backgroundColor', type: 'color', label: 'Background color', default: '#0B0B0C', tab: 'style' },
    { ...IMAGE_ASPECT_FIELD, default: 'square' },
    {
      key: 'showSecondaryImage',
      type: 'boolean',
      label: 'Show second image on hover',
      default: true,
      tab: 'style',
    },
    { key: 'showSoldOutBadge', type: 'boolean', label: 'Show "Sold out" badge', default: true, tab: 'style' },
    ALIGN_FIELD,
    WIDTH_FIELD,
    gapField(1),
  ],
  defaultSettings: {
    collectionHandle: '',
    limit: 8,
    columns: '4',
    columnsMobile: '2',
    backgroundColor: '#0B0B0C',
    align: 'left',
    width: 'page',
    gap: 16,
    imageAspect: 'portrait',
    showSecondaryImage: true,
    showSoldOutBadge: true,
    enableCarousel: false,
    showDescription: false,
    description: '',
  },
};

const MOBILE_COLUMN_CLASS: Record<FeaturedCollectionSettings['columnsMobile'], string> = {
  '1': 'grid-cols-1',
  '2': 'grid-cols-2',
};

const DESKTOP_COLUMN_CLASS: Record<FeaturedCollectionSettings['columns'], string> = {
  '2': 'md:grid-cols-2',
  '3': 'md:grid-cols-3',
  '4': 'md:grid-cols-4',
};

function isSoldOut(product: StorefrontProduct): boolean {
  return product.variants.length > 0 && product.variants.every((v) => v.available <= 0);
}

interface CardData {
  href: string;
  title: string;
  image?: string;
  secondaryImage?: string;
  price: string | null;
  compareAt?: string | null;
  soldOut: boolean;
}

function toCard(product: StorefrontProduct, showSoldOutBadge: boolean, showSecondaryImage: boolean): CardData {
  const onSale = product.compareAtPrice != null && product.price != null && Number(product.compareAtPrice) > Number(product.price);
  return {
    href: storeHref(`/products/${product.handle}`),
    title: product.title,
    image: product.media?.[0]?.url,
    secondaryImage: showSecondaryImage ? product.media?.[1]?.url : undefined,
    price: product.price != null ? formatMoney(product.price) : null,
    compareAt: onSale ? formatMoney(product.compareAtPrice!) : null,
    soldOut: showSoldOutBadge && isSoldOut(product),
  };
}

/** Bold's product card: hard black frame, sale/sold-out tags, image swap and a quick-shop bar. */
function ProductCard({ card, aspectClass, priority }: { card: CardData; aspectClass: string; priority?: boolean }) {
  return (
    <a href={card.href} className="group flex h-full flex-col border-2 border-white/15 bg-[#0B0B0C] transition-transform duration-150 hover:-translate-y-1">
      <div className={`relative overflow-hidden border-b-2 border-white/15 bg-[#1C1C1F] ${aspectClass || 'aspect-square'}`}>
        {card.image ? (
          <ResponsiveImage
            src={card.image}
            sizes={PRODUCT_CARD_SIZES}
            priority={priority}
            alt={card.title}
            className={`absolute inset-0 h-full w-full object-cover transition-all duration-500 group-hover:scale-105 ${card.secondaryImage ? 'group-hover:opacity-0' : ''} ${card.soldOut ? 'grayscale' : ''}`}
          />
        ) : null}
        {card.secondaryImage ? (
          <ResponsiveImage src={card.secondaryImage} alt="" sizes={PRODUCT_CARD_SIZES} className="hidden [@media(hover:hover)]:block absolute inset-0 h-full w-full scale-105 object-cover opacity-0 transition-all duration-500 group-hover:scale-100 group-hover:opacity-100" />
        ) : null}
        {card.soldOut ? (
          <span className="absolute left-0 top-3 bg-[#1C1C1F] px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-widest text-white">Sold out</span>
        ) : card.compareAt ? (
          <span className="absolute left-0 top-3 bg-[var(--zs-color-accent,#FF3D2E)] px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-widest text-white">Sale</span>
        ) : null}
        {!card.soldOut ? (
          <span className="absolute inset-x-0 bottom-0 translate-y-full bg-[#1C1C1F] py-3 text-center text-xs font-extrabold uppercase tracking-[0.2em] text-white transition-transform duration-200 group-hover:translate-y-0">
            Shop now →
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 items-start justify-between gap-3 p-3.5">
        <p className="text-sm font-extrabold uppercase leading-snug tracking-wide text-white">{card.title}</p>
        {card.price ? (
          <p className="shrink-0 text-right text-sm font-bold text-white">
            {card.price}
            {card.compareAt ? <s className="block text-xs font-medium text-white/40">{card.compareAt}</s> : null}
          </p>
        ) : null}
      </div>
    </a>
  );
}

export function FeaturedCollection({
  settings,
  storeSlug,
  onFieldChange,
  blocks,
  renderBlocks,
  priority,
  demo,
}: SectionComponentProps<FeaturedCollectionSettings>) {
  const [products, setProducts] = useState<StorefrontProduct[]>(() => peekProductGrid(storeSlug, settings.collectionHandle, settings.limit).products);
  const [collectionName, setCollectionName] = useState<string | null>(() => peekProductGrid(storeSlug, settings.collectionHandle, settings.limit).collectionName);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (settings.collectionHandle) {
        const result = await fetchStorefrontCollection(storeSlug, settings.collectionHandle, settings.limit || 8);
        if (cancelled) return;
        setProducts((result?.products ?? []).slice(0, settings.limit || 8));
        setCollectionName(result?.collection.name ?? null);
      } else {
        const result = await fetchStorefrontProducts(storeSlug, settings.limit || 8);
        if (cancelled) return;
        setProducts(result.slice(0, settings.limit || 8));
        setCollectionName(null);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [storeSlug, settings.collectionHandle, settings.limit]);

  const titleBlock = (blocks ?? []).find((b) => b.type === 'collectionTitle');
  const titleText = collectionName ?? (titleBlock?.settings.fallbackText as string | undefined) ?? 'Featured products';
  const leftAligned = (settings.align ?? 'left') === 'left';
  const align = ALIGN_CLASS[settings.align] ?? ALIGN_CLASS.left;
  const aspectClass = ASPECT_CLASS[settings.imageAspect] ?? ASPECT_CLASS.portrait;
  const enableCarousel = settings.enableCarousel ?? false;
  const mobileCols = MOBILE_COLUMN_CLASS[settings.columnsMobile] ?? MOBILE_COLUMN_CLASS['2'];
  const desktopCols = DESKTOP_COLUMN_CLASS[settings.columns] ?? DESKTOP_COLUMN_CLASS['4'];
  const gap = settings.gap && settings.gap > 1 ? settings.gap : 16;
  const columns = Number(settings.columns) || 4;
  const widthCls = widthClass(settings.width, 'max-w-7xl');
  const cards = products.map((p) => toCard(p, settings.showSoldOutBadge ?? true, settings.showSecondaryImage ?? true));
  const showExamples = cards.length === 0 && !!(onFieldChange || demo);

  const renderCard = (card: CardData, i: number) =>
    enableCarousel ? (
      <div key={card.title + i} className="w-[72%] shrink-0 snap-start md:w-auto" style={{ flexBasis: `calc((100% - ${columns - 1} * ${gap}px) / ${columns})` }}>
        <ProductCard card={card} aspectClass={aspectClass} priority={priority && i === 0} />
      </div>
    ) : (
      <ProductCard key={card.title + i} card={card} aspectClass={aspectClass} priority={priority && i === 0} />
    );

  const listClass = enableCarousel ? `flex snap-x snap-mandatory overflow-x-auto pb-3 mx-auto ${widthCls}` : `grid ${mobileCols} ${desktopCols} mx-auto ${widthCls}`;

  return (
    <section className="px-5 py-16 md:px-10 md:py-24" style={{ backgroundColor: settings.backgroundColor }}>
      <div className={`mx-auto mb-10 flex ${widthCls} ${leftAligned ? 'flex-col gap-5 md:flex-row md:items-end md:justify-between' : `flex-col gap-4 ${align}`}`}>
        <div className={leftAligned ? '' : `flex flex-col gap-4 ${align}`}>
          {titleBlock ? (
            <h2 className="uppercase text-white" style={{ fontSize: 'clamp(36px, 5.5cqw, 76px)', lineHeight: 0.9 }}>
              {titleText}
            </h2>
          ) : null}
          {settings.showDescription && settings.description ? <p className="mt-3 max-w-xl text-sm font-medium text-white/60 md:text-base">{settings.description}</p> : null}
        </div>
        <div className="shrink-0">{renderBlocks?.((b) => b.type === 'button')}</div>
      </div>
      {showExamples ? (
        <ExampleProductGrid
          showNotice={!demo}
          count={Math.min(settings.limit || 8, enableCarousel ? 8 : columns)}
          gridClassName={listClass}
          aspectClass={aspectClass}
          gap={gap}
          renderCard={(p, i) =>
            renderCard({ href: '#', title: p.title, image: p.image, secondaryImage: settings.showSecondaryImage === false ? undefined : p.secondaryImage, price: p.price, compareAt: p.compareAt, soldOut: false }, i)
          }
        />
      ) : cards.length === 0 ? (
        <p className="text-center text-sm text-white/40">No products to show yet</p>
      ) : (
        <div className={listClass} style={{ gap }}>
          {cards.map((c, i) => renderCard(c, i))}
        </div>
      )}
    </section>
  );
}
