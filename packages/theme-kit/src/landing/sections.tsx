// Modern landing-page sections (lp*), shared by the Lookbook and Problem
// Solver landing renderers. Every section takes a `style` (see styles.ts) and
// reads colours/fonts from the page's design settings, so one template
// catalogue can produce very different-looking pages from the same parts.
import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { PageBlock, SectionComponentProps, SectionDefinition, SectionSchema, SettingField } from '../types.js';
import { Editable } from '../Editable.js';
import { ResponsiveImage } from '../ResponsiveImage.js';
import { ICON_MAP, ICON_FIELD_OPTIONS } from '../icons.js';
import { ProductOrderPanel } from '../ProductOrderPanel.js';
import { VariantPicker } from '../VariantPicker.js';
import { fetchStorefrontProduct, peekStorefrontProduct, type StorefrontProduct } from '../api.js';
import { formatMoney } from '../cart.js';
import { parseVideoUrl, videoEmbedUrl, youtubeThumbnail } from '../video.js';
import {
  ACC,
  BG,
  FG,
  H1,
  H2,
  PRI,
  cardStyle,
  landingStyleField,
  line,
  lines,
  numeralClass,
  parseMoney,
  tint,
  tokensOf,
  wash,
  type LandingTokens,
} from './styles.js';

type S = Record<string, any>;
type Props = SectionComponentProps<S>;
type T = ReturnType<typeof tokensOf>;

const defaultsOf = (fields: SettingField[]) => Object.fromEntries(fields.filter((f) => f.default !== undefined).map((f) => [f.key, f.default]));
const pad2 = (n: number) => String(n).padStart(2, '0');
const blocksOf = (blocks: PageBlock[] | undefined, type: string) => (blocks ?? []).filter((b) => b.type === type).map((b) => b.settings as S);

function DataBlock(_props: SectionComponentProps) {
  return null;
}

// -----------------------------------------------------------------------------
// Shared pieces

type Tone = 'base' | 'tint' | 'band' | 'invert';

function toneStyle(t: LandingTokens, tone: Tone): CSSProperties {
  if (tone === 'tint') return { background: tint(t.card === 'pastel' ? 0 : 4), color: FG };
  if (tone === 'band') return { background: t.bandBg, color: t.bandFg };
  if (tone === 'invert') return { background: FG, color: BG };
  return { background: BG, color: FG };
}

function Shell({ t, tone = 'base', s, id, children, className = '', width = 'max-w-7xl' }: { t: T; tone?: Tone; s: S; id?: string; children: ReactNode; className?: string; width?: string }) {
  const style: CSSProperties = { ...toneStyle(t, tone) };
  if (s.backgroundColor) style.background = s.backgroundColor;
  if (s.textColor) style.color = s.textColor;
  return (
    <section id={id} className={`relative px-5 py-16 md:px-10 md:py-24 ${className}`} style={style}>
      <div className={`mx-auto ${width}`}>{children}</div>
    </section>
  );
}

function Eyebrow({ t, text, onDark = false }: { t: T; text?: string; onDark?: boolean }) {
  if (!text) return null;
  switch (t.eyebrow) {
    case 'italic':
      return <p className="zs-font-heading mb-4 text-lg italic opacity-70 md:text-xl">{text}</p>;
    case 'pill':
      return (
        <p className="mb-5 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold" style={{ background: onDark ? 'rgba(255,255,255,.14)' : wash(PRI, 10), color: onDark ? 'inherit' : PRI }}>
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: onDark ? 'currentColor' : ACC }} />
          {text}
        </p>
      );
    case 'mono':
      return (
        <p className="mb-5 font-mono text-xs uppercase tracking-[0.2em]" style={{ color: onDark ? 'inherit' : ACC }}>
          [ {text} ]
        </p>
      );
    case 'rule':
      return (
        <p className="mb-5 flex items-center gap-3 text-xs font-bold uppercase tracking-[0.22em]" style={{ color: onDark ? 'inherit' : ACC }}>
          <span className="h-0.5 w-8" style={{ background: 'currentColor' }} />
          {text}
        </p>
      );
    case 'tag':
      return (
        <p className="mb-5 inline-block px-2.5 py-1 text-[11px] font-extrabold uppercase tracking-[0.14em]" style={onDark ? { background: BG, color: FG } : { background: t.bandBg, color: t.bandFg }}>
          {text}
        </p>
      );
    default:
      return <p className="mb-4 text-[11px] font-semibold uppercase tracking-[0.24em] opacity-60">{text}</p>;
  }
}

function Intro({ t, s, p, className = '', center, size }: { t: T; s: S; p: Props; className?: string; center?: boolean; size?: string }) {
  const c = center ?? t.center;
  if (!s.eyebrow && !s.heading && !s.text) return null;
  return (
    <div className={`mb-10 md:mb-14 ${c ? 'mx-auto max-w-3xl text-center' : 'max-w-3xl'} ${className}`}>
      <Eyebrow t={t} text={s.eyebrow} onDark={false} />
      {s.heading ? <Editable as="h2" value={s.heading} fieldKey="heading" onFieldChange={p.onFieldChange} className={`zs-font-heading ${size ?? H2[t.scale]}`} /> : null}
      {s.text ? <Editable as="p" value={s.text} fieldKey="text" onFieldChange={p.onFieldChange} multiline className={`mt-5 text-base leading-relaxed opacity-75 md:text-lg ${c ? 'mx-auto max-w-2xl' : 'max-w-2xl'}`} /> : null}
    </div>
  );
}

function Cta({ t, label, href, className = '', invert = false }: { t: T; label?: string; href?: string; className?: string; invert?: boolean }) {
  if (!label) return null;
  const style: CSSProperties = invert ? { background: BG, color: FG } : { background: t.ctaBg, color: t.ctaFg };
  return (
    <a href={href || '#order'} className={`zs-btn inline-flex items-center justify-center gap-2 px-7 py-4 text-sm font-semibold transition-transform hover:-translate-y-0.5 ${className}`} style={style}>
      {label}
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
        <path d="M5 12h14M13 6l6 6-6 6" />
      </svg>
    </a>
  );
}

function Stars({ n = 5, size = 15, color = '#F5A524' }: { n?: number; size?: number; color?: string }) {
  return (
    <span className="inline-flex gap-0.5" aria-label={`${n} out of 5 stars`}>
      {[0, 1, 2, 3, 4].map((i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 20 20" fill={i < Math.round(n) ? color : 'none'} stroke={color} strokeWidth="1.2" aria-hidden="true">
          <path d="M10 1.6l2.6 5.3 5.8.8-4.2 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.6 7.7l5.8-.8z" />
        </svg>
      ))}
    </span>
  );
}

function Img({ src, t, className = '', ratio = 'aspect-[4/5]', priority }: { src?: string; t: T; className?: string; ratio?: string; priority?: boolean }) {
  return (
    <div className={`overflow-hidden ${ratio} ${className}`} style={{ borderRadius: t.media, background: tint(8) }}>
      {src ? <ResponsiveImage src={src} alt="" priority={priority} className="h-full w-full object-cover" /> : null}
    </div>
  );
}

function Check({ size = 18, color = 'currentColor' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

function Cross({ size = 18, color = 'currentColor' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

const introFields = (eyebrow: string, heading: string, text = ''): SettingField[] => [
  { key: 'eyebrow', type: 'text', label: 'Eyebrow', default: eyebrow, tab: 'content' },
  { key: 'heading', type: 'text', label: 'Heading', default: heading, tab: 'content' },
  { key: 'text', type: 'richtext', label: 'Intro text', default: text, tab: 'content' },
];

const styleFields: SettingField[] = [
  landingStyleField('minimal'),
  { key: 'backgroundColor', type: 'color', label: 'Background', tab: 'style' },
  { key: 'textColor', type: 'color', label: 'Text color', tab: 'style' },
];

function schemaOf(type: string, label: string, fields: SettingField[], blocks?: { allowed: string[]; defaults: { type: string; settings?: Record<string, unknown> }[] }): SectionSchema {
  const all = [...fields, ...styleFields];
  return {
    type,
    label,
    ...(blocks ? { allowedBlockTypes: blocks.allowed, defaultBlocks: blocks.defaults } : {}),
    fields: all,
    defaultSettings: defaultsOf(all),
  };
}

function blockSchema(type: string, label: string, fields: SettingField[]): SectionDefinition {
  return { schema: { type, label, fields, defaultSettings: defaultsOf(fields) }, Component: DataBlock };
}

// =============================================================================
// Hero

function PriceRow({ s, t }: { s: S; t: T }) {
  const price = parseMoney(s.price);
  const compare = parseMoney(s.compareAtPrice);
  if (!price) return null;
  const save = compare && compare > price ? Math.round((1 - price / compare) * 100) : 0;
  return (
    <div className="flex flex-wrap items-baseline gap-3">
      <span className="text-2xl font-bold md:text-3xl">{formatMoney(price)}</span>
      {save > 0 && <span className="text-lg line-through opacity-45">{formatMoney(compare!)}</span>}
      {save > 0 && (
        <span className="px-2 py-0.5 text-xs font-bold uppercase tracking-wide" style={{ background: t.bandBg, color: t.bandFg, borderRadius: Math.min(t.radius, 999) }}>
          Save {save}%
        </span>
      )}
    </div>
  );
}

function RatingRow({ s }: { s: S }) {
  if (!s.rating) return null;
  return (
    <div className="flex items-center gap-2 text-sm">
      <Stars n={Number(s.rating) || 5} />
      <span className="font-semibold">{s.rating}</span>
      {s.reviewCount ? <span className="opacity-60">· {s.reviewCount}</span> : null}
    </div>
  );
}

function Highlights({ s, inline = false }: { s: S; inline?: boolean }) {
  const items = lines(s.highlights);
  if (!items.length) return null;
  return (
    <ul className={inline ? 'flex flex-wrap justify-center gap-x-6 gap-y-2 text-sm' : 'space-y-2.5 text-[15px]'}>
      {items.map((h) => (
        <li key={h} className="flex items-start gap-2.5">
          <span className="mt-0.5 shrink-0" style={{ color: ACC }}>
            <Check size={17} />
          </span>
          <span className="opacity-85">{h}</span>
        </li>
      ))}
    </ul>
  );
}

const heroFields: SettingField[] = [
  {
    key: 'layout',
    type: 'select',
    label: 'Layout',
    default: 'split',
    tab: 'style',
    display: 'buttons',
    options: [
      { label: 'Split', value: 'split' },
      { label: 'Full bleed', value: 'fullbleed' },
      { label: 'Editorial', value: 'editorial' },
      { label: 'Centered', value: 'centered' },
    ],
  },
  { key: 'eyebrow', type: 'text', label: 'Eyebrow', default: 'New season', tab: 'content' },
  { key: 'heading', type: 'text', label: 'Heading', default: 'Made to be lived in', tab: 'content' },
  { key: 'subheading', type: 'richtext', label: 'Subheading', default: 'A short line on what makes this product worth it.', tab: 'content' },
  { key: 'highlights', type: 'richtext', label: 'Highlights (one per line)', default: '', tab: 'content' },
  { key: 'videoUrl', type: 'url', label: 'Sales video (VSL) link — YouTube, Facebook, Vimeo or .mp4. Replaces the main image.', default: '', tab: 'content' },
  {
    key: 'videoRatio',
    type: 'select',
    label: 'Video shape',
    default: 'landscape',
    tab: 'content',
    display: 'buttons',
    options: [
      { label: 'Landscape', value: 'landscape' },
      { label: 'Vertical', value: 'vertical' },
      { label: 'Square', value: 'square' },
    ],
  },
  { key: 'imageUrl', type: 'image', label: 'Main image (video poster when a video is set)', tab: 'content' },
  { key: 'image2Url', type: 'image', label: 'Second image', tab: 'content' },
  { key: 'price', type: 'text', label: 'Price', default: '', tab: 'content' },
  { key: 'compareAtPrice', type: 'text', label: 'Compare-at price', default: '', tab: 'content' },
  { key: 'rating', type: 'text', label: 'Rating', default: '4.9', tab: 'content' },
  { key: 'reviewCount', type: 'text', label: 'Rating caption', default: '1,200+ reviews', tab: 'content' },
  { key: 'badge', type: 'text', label: 'Image badge', default: '', tab: 'content' },
  { key: 'ctaLabel', type: 'text', label: 'Button text', default: 'Shop now', tab: 'content' },
  { key: 'ctaUrl', type: 'url', label: 'Button link', default: '#order', tab: 'content' },
  { key: 'secondaryLabel', type: 'text', label: 'Secondary link text', default: '', tab: 'content' },
  { key: 'secondaryUrl', type: 'url', label: 'Secondary link', default: '#details', tab: 'content' },
];

function Badge({ t, text }: { t: T; text?: string }) {
  if (!text) return null;
  const round = t.style === 'playful' || t.style === 'clinical' || t.style === 'tech';
  return (
    <span
      className={`absolute left-4 top-4 z-10 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[0.14em] ${round ? 'rounded-full' : ''}`}
      style={{ background: t.bandBg, color: t.bandFg }}
    >
      {text}
    </span>
  );
}

/** Split heroes give the heading half the page, so the largest scale steps down. */
const H1_SPLIT: Record<LandingTokens['scale'], string> = { md: H1.md, lg: H1.lg, xl: 'text-[2.2rem] sm:text-5xl md:text-6xl leading-[0.95]' };

function HeroCopy({ s, t, p, light = false, center = false, split = false }: { s: S; t: T; p: Props; light?: boolean; center?: boolean; split?: boolean }) {
  return (
    <div className={`flex flex-col gap-6 ${center ? 'items-center text-center' : 'items-start'}`}>
      <Eyebrow t={t} text={s.eyebrow} onDark={light} />
      <Editable as="h1" value={s.heading || ''} fieldKey="heading" onFieldChange={p.onFieldChange} className={`zs-font-heading -mt-2 [overflow-wrap:anywhere] ${split ? H1_SPLIT[t.scale] : H1[t.scale]}`} />
      {s.subheading ? (
        <Editable as="p" value={s.subheading} fieldKey="subheading" onFieldChange={p.onFieldChange} multiline className={`max-w-xl text-base leading-relaxed opacity-80 md:text-lg`} />
      ) : null}
      <RatingRow s={s} />
      <Highlights s={s} inline={center} />
      <PriceRow s={s} t={t} />
      <div className={`flex flex-wrap items-center gap-5 ${center ? 'justify-center' : ''}`}>
        <Cta t={t} label={s.ctaLabel} href={s.ctaUrl} invert={light && ['minimal', 'editorial', 'classic'].includes(t.style)} />
        {s.secondaryLabel ? (
          <a href={s.secondaryUrl || '#details'} className="text-sm font-semibold underline underline-offset-4 opacity-80 hover:opacity-100">
            {s.secondaryLabel}
          </a>
        ) : null}
      </div>
    </div>
  );
}

const VIDEO_RATIO: Record<string, string> = { landscape: 'aspect-video', vertical: 'aspect-[9/16]', square: 'aspect-square' };

/**
 * Sales video (VSL) in place of the hero image: a poster with a play button
 * that swaps to the player on tap, so the page stays fast and the video
 * starts with sound (browsers only allow that after a tap).
 */
function HeroVideo({ s, t, className = '' }: { s: Props['settings']; t: T; className?: string }) {
  const [playing, setPlaying] = useState(false);
  const url = String(s.videoUrl || '').trim();
  const source = parseVideoUrl(url);
  const ratio = VIDEO_RATIO[s.videoRatio] ?? VIDEO_RATIO.landscape;
  const poster = s.imageUrl || youtubeThumbnail(source) || '';
  const embed = videoEmbedUrl(source, { autoplay: true, muted: false });
  const narrow = s.videoRatio === 'vertical' ? 'mx-auto w-full max-w-sm' : s.videoRatio === 'square' ? 'mx-auto w-full max-w-xl' : 'w-full';
  return (
    <div className={`relative overflow-hidden ${ratio} ${narrow} ${className}`} style={{ borderRadius: t.media, background: '#000' }}>
      {playing ? (
        embed ? (
          <iframe className="absolute inset-0 h-full w-full" src={embed} title="Sales video" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen />
        ) : (
          <video className="absolute inset-0 h-full w-full object-contain" src={url} poster={poster || undefined} autoPlay controls playsInline />
        )
      ) : (
        <button type="button" onClick={() => setPlaying(true)} aria-label="Play video" className="group absolute inset-0 h-full w-full">
          {poster ? <ResponsiveImage src={poster} alt="" className="absolute inset-0 h-full w-full object-cover" /> : null}
          <span className="absolute inset-0" style={{ background: 'rgba(0,0,0,.25)' }} />
          <span className="absolute left-1/2 top-1/2 flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full shadow-2xl transition-transform group-hover:scale-110" style={{ background: ACC, color: '#fff' }}>
            <svg width="30" height="30" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M8 5.5v13l11-6.5z" />
            </svg>
          </span>
        </button>
      )}
    </div>
  );
}

function LpHero(p: Props) {
  const s = p.settings;
  const t = tokensOf(s);
  const hasVideo = !!String(s.videoUrl || '').trim();
  // A full-bleed background can't hold a sales video, so it shows as centered.
  const layout = hasVideo && s.layout === 'fullbleed' ? 'centered' : s.layout || 'split';

  if (layout === 'fullbleed') {
    return (
      <section className="relative flex min-h-[88vh] items-end overflow-hidden px-5 pb-14 pt-32 text-white md:px-10 md:pb-20" style={{ background: '#111' }}>
        {s.imageUrl ? <ResponsiveImage src={s.imageUrl} alt="" priority={p.priority} className="absolute inset-0 h-full w-full object-cover" /> : null}
        <div className="absolute inset-0" style={{ background: 'linear-gradient(90deg, rgba(0,0,0,.62) 0%, rgba(0,0,0,.3) 55%, rgba(0,0,0,.08) 100%), linear-gradient(180deg, rgba(0,0,0,0) 45%, rgba(0,0,0,.55) 100%)' }} />
        <div className="relative mx-auto w-full max-w-7xl">
          <div className="max-w-3xl">
            <HeroCopy s={s} t={t} p={p} light />
          </div>
        </div>
      </section>
    );
  }

  if (layout === 'editorial') {
    return (
      <Shell t={t} s={s} className="!pt-12 md:!pt-16">
        <div className="mb-10 grid items-end gap-6 md:grid-cols-12">
          <div className="md:col-span-8">
            <Eyebrow t={t} text={s.eyebrow} />
            <Editable as="h1" value={s.heading || ''} fieldKey="heading" onFieldChange={p.onFieldChange} className={`zs-font-heading ${H1.xl}`} />
          </div>
          <div className="space-y-5 md:col-span-4 md:pb-3">
            {s.subheading ? <Editable as="p" value={s.subheading} fieldKey="subheading" onFieldChange={p.onFieldChange} multiline className="text-base leading-relaxed opacity-75" /> : null}
            <RatingRow s={s} />
            <PriceRow s={s} t={t} />
            <Cta t={t} label={s.ctaLabel} href={s.ctaUrl} />
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-12 md:gap-6">
          <div className="relative md:col-span-8">
            <Badge t={t} text={s.badge} />
            {hasVideo ? <HeroVideo s={s} t={t} /> : <Img src={s.imageUrl} t={t} ratio="aspect-[4/3] md:aspect-[16/11]" priority={p.priority} />}
          </div>
          <div className="flex flex-col justify-between gap-6 md:col-span-4">
            <Img src={s.image2Url || s.imageUrl} t={t} ratio="aspect-[4/5]" />
            <Highlights s={s} />
          </div>
        </div>
      </Shell>
    );
  }

  if (layout === 'centered') {
    return (
      <Shell t={t} s={s} className="!pt-14 md:!pt-20">
        <div className="mx-auto max-w-4xl">
          <HeroCopy s={s} t={t} p={p} center />
        </div>
        <div className="relative mt-12 md:mt-16">
          {hasVideo ? (
            <div className="relative mx-auto max-w-4xl">
              <Badge t={t} text={s.badge} />
              <HeroVideo s={s} t={t} />
            </div>
          ) : (
            <>
              <Badge t={t} text={s.badge} />
              <Img src={s.imageUrl} t={t} ratio="aspect-[4/3] md:aspect-[21/9]" priority={p.priority} />
            </>
          )}
          {s.image2Url && !hasVideo ? (
            <div className="absolute -bottom-8 right-6 hidden w-48 shadow-2xl md:block" style={{ borderRadius: t.media, border: `6px solid ${BG}` }}>
              <Img src={s.image2Url} t={t} ratio="aspect-square" />
            </div>
          ) : null}
        </div>
      </Shell>
    );
  }

  // split
  return (
    <Shell t={t} s={s} className="!pt-10 md:!pt-14">
      <div className="grid items-center gap-10 md:grid-cols-2 md:gap-16">
        <div className="order-2 min-w-0 md:order-1">
          <HeroCopy s={s} t={t} p={p} split />
        </div>
        <div className="relative order-1 md:order-2">
          <Badge t={t} text={s.badge} />
          {hasVideo ? <HeroVideo s={s} t={t} /> : <Img src={s.imageUrl} t={t} ratio="aspect-[4/5]" priority={p.priority} />}
          {s.image2Url && !hasVideo ? (
            <div className="absolute -bottom-6 -left-6 hidden w-40 md:block lg:w-48" style={{ borderRadius: t.media, border: `6px solid ${BG}`, boxShadow: '0 20px 40px -16px rgba(0,0,0,.35)' }}>
              <Img src={s.image2Url} t={t} ratio="aspect-square" />
            </div>
          ) : null}
        </div>
      </div>
    </Shell>
  );
}

// =============================================================================
// Ticker (scrolling strip)

function LpTicker({ settings: s }: Props) {
  const t = tokensOf(s);
  const items = lines(s.items);
  if (!items.length) return null;
  const run = [...items, ...items, ...items, ...items];
  const sep = t.style === 'editorial' || t.style === 'noir' ? '—' : t.style === 'tech' ? '/' : '✦';
  return (
    <section className="overflow-hidden py-4" style={{ background: s.backgroundColor || t.bandBg, color: s.textColor || t.bandFg }}>
      <style>{'@keyframes zs-lp-tick{from{transform:translateX(0)}to{transform:translateX(-50%)}}'}</style>
      <div className="flex w-max gap-8 whitespace-nowrap" style={{ animation: `zs-lp-tick ${Math.max(12, Number(s.speed) || 40)}s linear infinite` }}>
        {[run, run].map((group, gi) => (
          <div key={gi} className="flex gap-8" aria-hidden={gi === 1}>
            {group.map((item, i) => (
              <span key={i} className={`flex items-center gap-8 text-sm ${t.scale === 'xl' ? 'zs-font-heading text-lg uppercase md:text-xl' : 'font-semibold uppercase tracking-[0.16em]'}`}>
                {item}
                <span className="opacity-60">{sep}</span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </section>
  );
}

// =============================================================================
// Look grid (lookbook)

function LpLookGrid(p: Props) {
  const s = p.settings;
  const t = tokensOf(s);
  const looks = blocksOf(p.blocks, 'lpLook');
  const scroll = s.layout === 'scroll';
  const SPANS = ['md:col-span-7', 'md:col-span-5 md:mt-24', 'md:col-span-4', 'md:col-span-4 md:mt-12', 'md:col-span-4', 'md:col-span-5', 'md:col-span-7 md:-mt-16'];
  const RATIOS = ['aspect-[4/5]', 'aspect-[3/4]', 'aspect-[3/4]', 'aspect-[3/4]', 'aspect-[3/4]', 'aspect-[4/5]', 'aspect-[4/3]'];
  return (
    <Shell t={t} s={s} tone={s.tone || 'base'} width={scroll ? 'max-w-none' : 'max-w-7xl'}>
      <div className={scroll ? 'mx-auto max-w-7xl' : ''}>
        <Intro t={t} s={s} p={p} />
      </div>
      {scroll ? (
        <div className="-mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-4 md:-mx-10 md:gap-6 md:px-10">
          {looks.map((l, i) => (
            <figure key={i} className="w-[72vw] shrink-0 snap-start sm:w-[44vw] md:w-[30vw] lg:w-[24vw]">
              <Img src={l.imageUrl} t={t} ratio="aspect-[3/4]" />
              <Caption t={t} i={i} l={l} />
            </figure>
          ))}
        </div>
      ) : (
        <div className="grid gap-x-6 gap-y-10 md:grid-cols-12">
          {looks.map((l, i) => (
            <figure key={i} className={SPANS[i % SPANS.length]}>
              <Img src={l.imageUrl} t={t} ratio={RATIOS[i % RATIOS.length]} />
              <Caption t={t} i={i} l={l} />
            </figure>
          ))}
        </div>
      )}
      {s.ctaLabel ? (
        <div className={`mt-12 ${t.center ? 'text-center' : ''}`}>
          <Cta t={t} label={s.ctaLabel} href={s.ctaUrl} />
        </div>
      ) : null}
    </Shell>
  );
}

function Caption({ t, i, l }: { t: T; i: number; l: S }) {
  return (
    <figcaption className="mt-3 flex items-baseline justify-between gap-4 text-sm">
      <span className="flex items-baseline gap-3">
        <span className={`${numeralClass(t)} text-xs opacity-50`}>{t.numerals === 'serif' ? `No. ${pad2(i + 1)}` : `LOOK ${pad2(i + 1)}`}</span>
        <span className="font-medium">{l.caption}</span>
      </span>
      {l.note ? <span className="text-xs opacity-55">{l.note}</span> : null}
    </figcaption>
  );
}

// =============================================================================
// Chapters (alternating image + story)

function LpChapters(p: Props) {
  const s = p.settings;
  const t = tokensOf(s);
  const items = blocksOf(p.blocks, 'lpChapter');
  return (
    <Shell t={t} s={s} tone={s.tone || 'base'} id="details">
      <Intro t={t} s={s} p={p} />
      <div className="space-y-16 md:space-y-28">
        {items.map((c, i) => {
          const flip = i % 2 === 1;
          return (
            <div key={i} className="grid items-center gap-8 md:grid-cols-12 md:gap-14">
              <div className={`md:col-span-7 ${flip ? 'md:order-2' : ''}`}>
                <Img src={c.imageUrl} t={t} ratio={i % 3 === 1 ? 'aspect-[4/5]' : 'aspect-[5/4]'} />
              </div>
              <div className={`md:col-span-5 ${flip ? 'md:order-1' : ''}`}>
                <span className={`${numeralClass(t)} block text-5xl md:text-7xl`} style={{ color: t.numerals === 'serif' ? undefined : ACC, opacity: t.numerals === 'serif' ? 0.35 : 1 }}>
                  {pad2(i + 1)}
                </span>
                {c.eyebrow ? <p className="mt-4 text-xs font-semibold uppercase tracking-[0.2em] opacity-60">{c.eyebrow}</p> : null}
                <h3 className={`zs-font-heading mt-3 ${t.scale === 'xl' ? 'text-3xl md:text-5xl' : 'text-2xl md:text-4xl'} leading-tight`}>{c.heading}</h3>
                <p className="mt-4 text-base leading-relaxed opacity-75">{c.text}</p>
              </div>
            </div>
          );
        })}
      </div>
    </Shell>
  );
}

// =============================================================================
// Callouts (product image with detail notes around it)

function LpCallouts(p: Props) {
  const s = p.settings;
  const t = tokensOf(s);
  const items = blocksOf(p.blocks, 'lpCallout');
  const half = Math.ceil(items.length / 2);
  const col = (list: S[], offset: number, right: boolean) => (
    <div className="space-y-8 md:space-y-14">
      {list.map((c, i) => (
        <div key={i} className={`flex gap-4 ${right ? 'md:flex-row' : 'md:flex-row-reverse md:text-right'}`}>
          <span className={`${numeralClass(t)} flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm`} style={{ background: t.bandBg, color: t.bandFg }}>
            {offset + i + 1}
          </span>
          <div>
            <h4 className="text-base font-semibold">{c.title}</h4>
            <p className="mt-1.5 text-sm leading-relaxed opacity-70">{c.text}</p>
          </div>
        </div>
      ))}
    </div>
  );
  return (
    <Shell t={t} s={s} tone={s.tone || 'tint'}>
      <Intro t={t} s={s} p={p} center />
      <div className="grid items-center gap-10 md:grid-cols-[1fr_1.15fr_1fr] md:gap-12">
        <div className="order-2 md:order-1">{col(items.slice(0, half), 0, false)}</div>
        <div className="order-1 md:order-2">
          <div className="relative">
            <Img src={s.imageUrl} t={t} ratio="aspect-[4/5]" />
            <span className="pointer-events-none absolute inset-3 border" style={{ borderColor: 'rgba(255,255,255,.55)', borderRadius: Math.max(0, t.media - 6) }} />
          </div>
        </div>
        <div className="order-3">{col(items.slice(half), half, true)}</div>
      </div>
    </Shell>
  );
}

// =============================================================================
// Benefits (icon cards)

function LpBenefits(p: Props) {
  const s = p.settings;
  const t = tokensOf(s);
  const items = blocksOf(p.blocks, 'lpBenefit');
  const cols = Number(s.columns) === 4 ? 'md:grid-cols-2 lg:grid-cols-4' : 'md:grid-cols-3';
  return (
    <Shell t={t} s={s} tone={s.tone || 'base'} id={s.anchor || undefined}>
      <Intro t={t} s={s} p={p} />
      <div className={`grid gap-4 md:gap-5 ${cols}`}>
        {items.map((b, i) => {
          const Icon = b.icon ? ICON_MAP[b.icon] : undefined;
          return (
            <div key={i} className={`flex flex-col gap-4 ${t.card === 'plain' ? 'border-t pt-6' : 'p-6 md:p-7'}`} style={t.card === 'plain' ? { borderColor: line() } : cardStyle(t, i)}>
              {Icon ? (
                <span
                  className="flex h-11 w-11 items-center justify-center"
                  style={{
                    borderRadius: t.radius >= 16 ? 14 : t.radius,
                    background: t.card === 'pastel' ? 'rgba(255,255,255,.65)' : t.card === 'hard' ? ACC : wash(ACC, 14),
                    color: t.card === 'pastel' ? '#2A1A10' : t.card === 'hard' ? PRI : ACC,
                  }}
                >
                  <Icon size={21} strokeWidth={1.8} />
                </span>
              ) : (
                <span className={`${numeralClass(t)} text-3xl opacity-50`}>{pad2(i + 1)}</span>
              )}
              <h3 className="text-lg font-semibold leading-snug">{b.title}</h3>
              <p className="text-sm leading-relaxed opacity-70">{b.text}</p>
            </div>
          );
        })}
      </div>
    </Shell>
  );
}

// =============================================================================
// Pain points -> solution (problem solver)

function LpPainPoints(p: Props) {
  const s = p.settings;
  const t = tokensOf(s);
  const pains = blocksOf(p.blocks, 'lpPain');
  return (
    <Shell t={t} s={s} tone={s.tone || 'tint'}>
      <Intro t={t} s={s} p={p} center />
      <div className="mx-auto grid max-w-5xl gap-3 sm:grid-cols-2">
        {pains.map((x, i) => (
          <div key={i} className="flex items-start gap-3.5 p-5" style={{ ...cardStyle({ ...t, card: t.card === 'pastel' || t.card === 'plain' ? 'line' : t.card }), background: BG }}>
            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full" style={{ background: 'rgba(229,72,77,.12)', color: '#E5484D' }}>
              <Cross size={13} />
            </span>
            <p className="text-[15px] leading-snug">{x.text}</p>
          </div>
        ))}
      </div>
      {s.solutionHeading ? (
        <>
          <div className="my-12 flex justify-center md:my-16" aria-hidden="true">
            <span className="flex h-12 w-12 items-center justify-center rounded-full" style={{ background: t.ctaBg, color: t.ctaFg }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4">
                <path d="M12 5v14M6 13l6 6 6-6" />
              </svg>
            </span>
          </div>
          <div className="grid items-center gap-10 md:grid-cols-2 md:gap-16">
            <Img src={s.imageUrl} t={t} ratio="aspect-[5/4]" />
            <div>
              <Eyebrow t={t} text={s.solutionEyebrow} />
              <h3 className={`zs-font-heading ${H2[t.scale]}`}>{s.solutionHeading}</h3>
              <p className="mt-5 text-base leading-relaxed opacity-75 md:text-lg">{s.solutionText}</p>
              <ul className="mt-6 space-y-3">
                {lines(s.solutionPoints).map((pt) => (
                  <li key={pt} className="flex items-start gap-3 text-[15px]">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full" style={{ background: wash(ACC, 16), color: ACC }}>
                      <Check size={13} />
                    </span>
                    {pt}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </>
      ) : null}
    </Shell>
  );
}

// =============================================================================
// Steps (how it works)

function LpSteps(p: Props) {
  const s = p.settings;
  const t = tokensOf(s);
  const steps = blocksOf(p.blocks, 'lpStep');
  return (
    <Shell t={t} s={s} tone={s.tone || 'base'}>
      <Intro t={t} s={s} p={p} />
      <ol className={`relative grid grid-cols-1 gap-10 md:gap-8 ${steps.length >= 4 ? 'md:grid-cols-4' : 'md:grid-cols-3'}`}>
        <span className="absolute left-0 right-0 top-6 hidden h-px md:block" style={{ background: line(18) }} aria-hidden="true" />
        {steps.map((st, i) => (
          <li key={i} className="relative">
            <span
              className={`${numeralClass(t)} relative flex h-12 w-12 items-center justify-center text-lg`}
              style={{ background: i === 0 || t.card !== 'line' ? t.ctaBg : BG, color: i === 0 || t.card !== 'line' ? t.ctaFg : FG, border: `1px solid ${line(30)}`, borderRadius: t.radius >= 16 ? 999 : t.radius }}
            >
              {i + 1}
            </span>
            {st.imageUrl ? <Img src={st.imageUrl} t={t} ratio="aspect-[4/3]" className="mt-6" /> : null}
            <h3 className="mt-6 text-xl font-semibold">{st.title}</h3>
            <p className="mt-2 text-sm leading-relaxed opacity-70">{st.text}</p>
          </li>
        ))}
      </ol>
    </Shell>
  );
}

// =============================================================================
// Stats band

function LpStats(p: Props) {
  const s = p.settings;
  const t = tokensOf(s);
  const stats = blocksOf(p.blocks, 'lpStat');
  return (
    <Shell t={t} s={s} tone={s.tone || 'band'}>
      {s.heading ? (
        <div className={`mb-12 ${t.center ? 'mx-auto max-w-3xl text-center' : 'max-w-3xl'}`}>
          <Eyebrow t={t} text={s.eyebrow} onDark />
          <h2 className={`zs-font-heading ${H2[t.scale]}`}>{s.heading}</h2>
        </div>
      ) : null}
      <div className={`grid grid-cols-2 gap-y-10 ${stats.length >= 4 ? 'md:grid-cols-4' : 'md:grid-cols-3'}`}>
        {stats.map((x, i) => (
          <div key={i} className={`px-4 ${t.center ? 'text-center' : ''} ${i > 0 ? 'md:border-l' : ''}`} style={{ borderColor: 'color-mix(in srgb, currentColor 22%, transparent)' }}>
            <p className={`${numeralClass(t)} text-5xl md:text-7xl`}>{x.value}</p>
            <p className="mx-auto mt-3 max-w-[16rem] text-sm leading-snug opacity-80">{x.label}</p>
          </div>
        ))}
      </div>
      {s.note ? <p className={`mt-10 text-xs opacity-60 ${t.center ? 'text-center' : ''}`}>{s.note}</p> : null}
    </Shell>
  );
}

// =============================================================================
// Comparison (us vs them)

function Mark({ v, us, t }: { v?: string; us: boolean; t: T }) {
  const val = (v ?? '').trim().toLowerCase();
  if (val === 'yes' || val === 'true') {
    return (
      <span className="inline-flex h-7 w-7 items-center justify-center rounded-full" style={us ? { background: t.ctaBg, color: t.ctaFg } : { background: line(10) }}>
        <Check size={14} />
      </span>
    );
  }
  if (val === 'no' || val === 'false' || !val) {
    return (
      <span className="inline-flex h-7 w-7 items-center justify-center rounded-full opacity-45" style={{ background: line(8) }}>
        <Cross size={12} />
      </span>
    );
  }
  return <span className={`text-sm ${us ? 'font-semibold' : 'opacity-60'}`}>{v}</span>;
}

function LpCompare(p: Props) {
  const s = p.settings;
  const t = tokensOf(s);
  const rows = blocksOf(p.blocks, 'lpCompareRow');
  return (
    <Shell t={t} s={s} tone={s.tone || 'base'} width="max-w-4xl">
      <Intro t={t} s={s} p={p} center />
      <div className="overflow-hidden" style={{ ...cardStyle({ ...t, card: t.card === 'pastel' || t.card === 'plain' || t.card === 'fill' ? 'line' : t.card }), background: BG }}>
        <div className="grid grid-cols-[1.4fr_1fr_1fr] items-center text-sm font-semibold">
          <div className="px-4 py-4 md:px-6" />
          <div className="px-3 py-4 text-center" style={{ background: t.ctaBg, color: t.ctaFg }}>
            {s.usLabel}
          </div>
          <div className="px-3 py-4 text-center opacity-60">{s.themLabel}</div>
        </div>
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[1.4fr_1fr_1fr] items-center border-t" style={{ borderColor: line(10) }}>
            <div className="px-4 py-4 text-sm md:px-6 md:text-[15px]">{r.feature}</div>
            <div className="flex h-full items-center justify-center px-3 py-4" style={{ background: wash(PRI, 6) }}>
              <Mark v={r.us} us t={t} />
            </div>
            <div className="flex items-center justify-center px-3 py-4">
              <Mark v={r.them} us={false} t={t} />
            </div>
          </div>
        ))}
      </div>
    </Shell>
  );
}

// =============================================================================
// Reviews wall

function LpReviews(p: Props) {
  const s = p.settings;
  const t = tokensOf(s);
  const reviews = blocksOf(p.blocks, 'lpReview');
  return (
    <Shell t={t} s={s} tone={s.tone || 'tint'}>
      <div className={`mb-12 flex flex-col gap-6 md:flex-row md:items-end md:justify-between ${t.center ? 'items-center text-center md:text-left' : ''}`}>
        <div className="max-w-2xl">
          <Eyebrow t={t} text={s.eyebrow} />
          {s.heading ? <Editable as="h2" value={s.heading} fieldKey="heading" onFieldChange={p.onFieldChange} className={`zs-font-heading ${H2[t.scale]}`} /> : null}
        </div>
        {s.rating ? (
          <div className="flex items-center gap-4">
            <span className={`${numeralClass(t)} text-5xl md:text-6xl`}>{s.rating}</span>
            <div>
              <Stars n={Number(s.rating) || 5} size={17} />
              <p className="mt-1 text-xs opacity-65">{s.summary}</p>
            </div>
          </div>
        ) : null}
      </div>
      <div className="gap-4 [column-fill:_balance] sm:columns-2 lg:columns-3">
        {reviews.map((r, i) => (
          <figure key={i} className="mb-4 break-inside-avoid p-6" style={{ ...cardStyle(t, i), ...(t.card === 'plain' || t.card === 'fill' ? { background: BG } : {}) }}>
            {r.imageUrl ? <Img src={r.imageUrl} t={{ ...t, media: Math.max(0, t.radius - 8) }} ratio={i % 2 ? 'aspect-square' : 'aspect-[4/3]'} className="mb-5" /> : null}
            <Stars n={Number(r.rating) || 5} size={14} />
            {r.title ? <p className="mt-3 font-semibold">{r.title}</p> : null}
            <blockquote className="mt-2 text-[15px] leading-relaxed opacity-85">“{r.quote}”</blockquote>
            <figcaption className="mt-5 flex items-center gap-2 text-sm">
              <span className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold" style={{ background: wash(ACC, 18), color: t.card === 'pastel' ? '#2A1A10' : FG }}>
                {(r.author || '?').slice(0, 1)}
              </span>
              <span className="font-semibold">{r.author}</span>
              <span className="flex items-center gap-1 text-xs opacity-60">
                <Check size={12} /> {r.meta || 'Verified buyer'}
              </span>
            </figcaption>
          </figure>
        ))}
      </div>
    </Shell>
  );
}

// =============================================================================
// Guarantee seal + trust row

function Seal({ t, days, label }: { t: T; days: string; label: string }) {
  const id = `zs-seal-${days}-${t.style}`;
  const ring = `${label} • ${label} • `.toUpperCase();
  return (
    <svg viewBox="0 0 200 200" className="h-44 w-44 shrink-0 md:h-52 md:w-52" aria-hidden="true">
      <defs>
        <path id={id} d="M100,100 m-78,0 a78,78 0 1,1 156,0 a78,78 0 1,1 -156,0" />
      </defs>
      <circle cx="100" cy="100" r="98" style={{ fill: t.ctaBg.startsWith('linear') ? PRI : t.ctaBg }} />
      <circle cx="100" cy="100" r="62" fill="none" stroke="currentColor" strokeOpacity=".35" style={{ color: t.ctaFg }} />
      <text style={{ fill: t.ctaFg, fontSize: 11.5, fontWeight: 700, letterSpacing: 2.4 }}>
        <textPath href={`#${id}`} textLength="480">
          {ring}
        </textPath>
      </text>
      <text x="100" y="104" textAnchor="middle" className="zs-font-heading" style={{ fill: t.ctaFg, fontSize: 52, fontWeight: 800 }}>
        {days}
      </text>
      <text x="100" y="128" textAnchor="middle" style={{ fill: t.ctaFg, fontSize: 12, fontWeight: 700, letterSpacing: 3 }}>
        DAYS
      </text>
    </svg>
  );
}

function LpGuarantee(p: Props) {
  const s = p.settings;
  const t = tokensOf(s);
  const trust = blocksOf(p.blocks, 'lpTrust');
  return (
    <Shell t={t} s={s} tone={s.tone || 'base'} width="max-w-5xl">
      <div className="flex flex-col items-center gap-10 p-8 text-center md:flex-row md:p-12 md:text-left" style={{ ...cardStyle({ ...t, card: t.card === 'plain' ? 'line' : t.card }), ...(t.card === 'pastel' ? { background: '#FFF0B8' } : {}) }}>
        <Seal t={t} days={String(s.days || '30')} label={s.sealLabel || 'Money-back guarantee'} />
        <div>
          <Editable as="h2" value={s.heading || ''} fieldKey="heading" onFieldChange={p.onFieldChange} className={`zs-font-heading ${t.scale === 'xl' ? 'text-3xl md:text-5xl' : 'text-3xl md:text-4xl'} leading-tight`} />
          <Editable as="p" value={s.text || ''} fieldKey="text" onFieldChange={p.onFieldChange} multiline className="mt-4 text-base leading-relaxed opacity-75" />
        </div>
      </div>
      {trust.length ? (
        <div className="mt-10 grid grid-cols-2 gap-6 md:grid-cols-4">
          {trust.map((x, i) => {
            const Icon = x.icon ? ICON_MAP[x.icon] : undefined;
            return (
              <div key={i} className="flex flex-col items-center gap-2 text-center text-sm">
                {Icon ? <Icon size={22} strokeWidth={1.7} style={{ color: ACC }} /> : null}
                <span className="font-medium opacity-85">{x.label}</span>
              </div>
            );
          })}
        </div>
      ) : null}
    </Shell>
  );
}

// =============================================================================
// FAQ

function LpFaq(p: Props) {
  const s = p.settings;
  const t = tokensOf(s);
  const qs = blocksOf(p.blocks, 'lpQuestion');
  const [open, setOpen] = useState(0);
  return (
    <Shell t={t} s={s} tone={s.tone || 'base'} width="max-w-6xl">
      <div className="grid gap-10 md:grid-cols-[0.9fr_1.4fr] md:gap-16">
        <div className="md:sticky md:top-24 md:self-start">
          <Eyebrow t={t} text={s.eyebrow} />
          <Editable as="h2" value={s.heading || ''} fieldKey="heading" onFieldChange={p.onFieldChange} className={`zs-font-heading ${H2[t.scale === 'xl' ? 'lg' : t.scale]}`} />
          {s.text ? <p className="mt-5 text-sm leading-relaxed opacity-70">{s.text}</p> : null}
        </div>
        <div className="border-t" style={{ borderColor: line(16) }}>
          {qs.map((q, i) => {
            const isOpen = open === i;
            return (
              <div key={i} className="border-b" style={{ borderColor: line(16) }}>
                <button type="button" onClick={() => setOpen(isOpen ? -1 : i)} aria-expanded={isOpen} className="flex w-full items-center justify-between gap-6 py-5 text-left text-base font-semibold md:text-lg">
                  {q.question}
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center transition-transform" style={{ transform: isOpen ? 'rotate(45deg)' : 'none', color: ACC }}>
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  </span>
                </button>
                {isOpen ? <p className="-mt-1 pb-6 pr-10 text-[15px] leading-relaxed opacity-75">{q.answer}</p> : null}
              </div>
            );
          })}
        </div>
      </div>
    </Shell>
  );
}

// =============================================================================
// Final CTA

function LpFinalCta(p: Props) {
  const s = p.settings;
  const t = tokensOf(s);
  return (
    <Shell t={t} s={s} tone={s.tone || 'band'}>
      <div className={`grid items-center gap-10 ${s.imageUrl ? 'md:grid-cols-2 md:gap-16' : 'mx-auto max-w-3xl text-center'}`}>
        <div className={s.imageUrl ? '' : 'flex flex-col items-center'}>
          <Eyebrow t={t} text={s.eyebrow} onDark={t.bandFg !== FG} />
          <Editable as="h2" value={s.heading || ''} fieldKey="heading" onFieldChange={p.onFieldChange} className={`zs-font-heading ${H2[t.scale]}`} />
          {s.text ? <Editable as="p" value={s.text} fieldKey="text" onFieldChange={p.onFieldChange} multiline className="mt-5 max-w-xl text-base leading-relaxed opacity-80 md:text-lg" /> : null}
          <div className="mt-8">
            <Cta t={t} label={s.ctaLabel} href={s.ctaUrl} invert={t.bandFg !== FG && t.bandBg !== FG} />
          </div>
          {s.note ? <p className="mt-4 text-xs opacity-65">{s.note}</p> : null}
        </div>
        {s.imageUrl ? <Img src={s.imageUrl} t={t} ratio="aspect-[5/4]" /> : null}
      </div>
    </Shell>
  );
}

// =============================================================================
// Order (checkout card bound to a product)

function DemoOrderCard({ s }: { s: S }) {
  const price = parseMoney(s.demoPrice);
  return (
    <div className="space-y-3">
      <div className="flex items-baseline gap-3">
        <span className="text-2xl font-bold">{price ? formatMoney(price) : '৳2,450'}</span>
      </div>
      {['Full name', 'Phone number', 'Delivery address'].map((f) => (
        <div key={f} className="rounded-md border border-neutral-300 px-3 py-2.5 text-sm text-neutral-400">
          {f}
        </div>
      ))}
      <div className="rounded-md bg-neutral-900 px-4 py-3 text-center text-sm font-semibold text-white">Place order — cash on delivery</div>
    </div>
  );
}

/** Product name, variant choice and the order form. The one way a landing page takes an order. */
export function ProductOrderCard({
  storeSlug,
  product,
  variantIndex,
  onVariant,
  button = 'bg-neutral-900 text-white hover:bg-neutral-800',
}: {
  storeSlug: string;
  product: StorefrontProduct;
  variantIndex: number;
  onVariant: (index: number) => void;
  button?: string;
}) {
  return (
    <>
      {product.variants.length > 1 ? (
        <div className="mt-5">
          <VariantPicker
            product={product}
            variantIndex={variantIndex}
            onSelect={onVariant}
            classes={{
              legend: 'mb-2 text-sm font-medium',
              legendValue: 'font-normal opacity-75',
              button: 'rounded-md border px-3 py-1.5 text-sm',
              selected: 'border-neutral-900 bg-neutral-900 text-white',
              idle: 'border-neutral-300 text-neutral-800 hover:border-neutral-900',
              soldOut: 'line-through opacity-50',
              missing: 'border-dashed opacity-50',
            }}
          />
        </div>
      ) : null}
      <div className="mt-5">
        <ProductOrderPanel
          storeSlug={storeSlug}
          product={product}
          variant={product.variants[variantIndex]}
          variantIndex={variantIndex}
          classNames={{ button: `w-full rounded-md px-5 py-3.5 text-sm font-semibold ${button}`, accentText: 'text-neutral-900', accentFocus: 'focus:border-neutral-900' }}
        />
      </div>
    </>
  );
}

function LpOrder(p: Props) {
  const s = p.settings;
  const t = tokensOf(s);
  const [product, setProduct] = useState<StorefrontProduct | null>(() => peekStorefrontProduct(p.storeSlug, s.productId) ?? null);
  const [variantIndex, setVariantIndex] = useState(0);

  useEffect(() => {
    let cancelled = false;
    if (!s.productId) {
      setProduct(null);
      return;
    }
    fetchStorefrontProduct(p.storeSlug, s.productId).then((x) => {
      if (!cancelled) setProduct(x);
    });
    return () => {
      cancelled = true;
    };
  }, [p.storeSlug, s.productId]);

  const image = product?.variants?.[variantIndex]?.image || product?.media?.find((m) => m.type === 'image')?.url || s.imageUrl;
  const perks = lines(s.perks);

  return (
    <Shell t={t} s={s} tone={s.tone || 'tint'} id="order" width="max-w-6xl">
      <Intro t={t} s={s} p={p} center />
      <div className="grid items-start gap-8 md:grid-cols-2 md:gap-12">
        <div>
          <Img src={image} t={t} ratio="aspect-square" />
          {perks.length ? (
            <ul className="mt-6 grid grid-cols-2 gap-3 text-sm">
              {perks.map((x) => (
                <li key={x} className="flex items-center gap-2">
                  <span style={{ color: ACC }}>
                    <Check size={16} />
                  </span>
                  <span className="opacity-85">{x}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <div className="bg-white p-6 text-neutral-900 shadow-[0_24px_60px_-30px_rgba(0,0,0,.35)] md:p-8" style={{ borderRadius: Math.min(t.radius, 20), border: '1px solid rgba(0,0,0,.08)' }}>
          <h3 className="zs-font-heading text-2xl leading-tight md:text-3xl">{product?.title || s.productTitle || 'Your product'}</h3>
          {product ? (
            <ProductOrderCard storeSlug={p.storeSlug} product={product} variantIndex={variantIndex} onVariant={setVariantIndex} />
          ) : (
            <div className="mt-5">
              <DemoOrderCard s={s} />
            </div>
          )}
        </div>
      </div>
    </Shell>
  );
}

// =============================================================================
// Footer

function LpFooter({ settings: s }: Props) {
  const t = tokensOf(s);
  const links = lines(s.links);
  return (
    <footer className="px-5 py-12 md:px-10" style={{ background: s.backgroundColor || (t.style === 'noir' || t.style === 'tech' || t.style === 'athletic' ? tint(4) : FG), color: s.textColor || (t.style === 'noir' || t.style === 'tech' || t.style === 'athletic' ? FG : BG) }}>
      <div className="mx-auto flex max-w-7xl flex-col gap-8 md:flex-row md:items-end md:justify-between">
        <div>
          <p className={`zs-font-heading ${t.scale === 'xl' ? 'text-3xl md:text-4xl' : 'text-2xl'}`}>{s.brand}</p>
          {s.tagline ? <p className="mt-2 max-w-sm text-sm opacity-65">{s.tagline}</p> : null}
        </div>
        <div className="flex flex-col gap-4 text-sm md:items-end">
          {links.length ? (
            <nav className="flex flex-wrap gap-x-6 gap-y-2 opacity-80">
              {links.map((l) => (
                <span key={l}>{l}</span>
              ))}
            </nav>
          ) : null}
          <p className="text-xs opacity-50">
            © {new Date().getFullYear()} {s.brand}. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}

// =============================================================================
// Schemas

const toneField = (def: string): SettingField => ({
  key: 'tone',
  type: 'select',
  label: 'Surface',
  default: def,
  tab: 'style',
  options: [
    { label: 'Page', value: 'base' },
    { label: 'Tinted', value: 'tint' },
    { label: 'Highlight band', value: 'band' },
    { label: 'Inverted', value: 'invert' },
  ],
});

const ctaFields = (label: string): SettingField[] => [
  { key: 'ctaLabel', type: 'text', label: 'Button text', default: label, tab: 'content' },
  { key: 'ctaUrl', type: 'url', label: 'Button link', default: '#order', tab: 'content' },
];

export const LANDING_SECTIONS: SectionDefinition[] = [
  { schema: schemaOf('lpHero', 'Landing hero', heroFields), Component: LpHero },
  {
    schema: schemaOf('lpTicker', 'Ticker strip', [
      { key: 'items', type: 'richtext', label: 'Items (one per line)', default: 'Free shipping\nEasy returns\n4.9★ rated', tab: 'content' },
      { key: 'speed', type: 'number', label: 'Loop duration', default: 40, min: 12, max: 120, unit: 's', tab: 'style' },
    ]),
    Component: LpTicker,
  },
  {
    schema: schemaOf(
      'lpLookGrid',
      'Look grid',
      [
        ...introFields('The edit', 'Styled six ways'),
        { key: 'layout', type: 'select', label: 'Layout', default: 'asymmetric', tab: 'style', display: 'buttons', options: [{ label: 'Asymmetric', value: 'asymmetric' }, { label: 'Scroll row', value: 'scroll' }] },
        toneField('base'),
        ...ctaFields(''),
      ],
      { allowed: ['lpLook'], defaults: [{ type: 'lpLook' }, { type: 'lpLook' }, { type: 'lpLook' }] },
    ),
    Component: LpLookGrid,
  },
  { schema: schemaOf('lpChapters', 'Story chapters', [...introFields('', ''), toneField('base')], { allowed: ['lpChapter'], defaults: [{ type: 'lpChapter' }, { type: 'lpChapter' }] }), Component: LpChapters },
  {
    schema: schemaOf('lpCallouts', 'Detail callouts', [...introFields('In the details', 'Every detail, considered'), { key: 'imageUrl', type: 'image', label: 'Centre image', tab: 'content' }, toneField('tint')], {
      allowed: ['lpCallout'],
      defaults: [{ type: 'lpCallout' }, { type: 'lpCallout' }, { type: 'lpCallout' }, { type: 'lpCallout' }],
    }),
    Component: LpCallouts,
  },
  {
    schema: schemaOf(
      'lpBenefits',
      'Benefit cards',
      [
        ...introFields('Why it works', 'Built to make life easier'),
        { key: 'columns', type: 'select', label: 'Columns', default: '3', tab: 'style', display: 'buttons', options: [{ label: '3', value: '3' }, { label: '4', value: '4' }] },
        toneField('base'),
      ],
      { allowed: ['lpBenefit'], defaults: [{ type: 'lpBenefit' }, { type: 'lpBenefit' }, { type: 'lpBenefit' }] },
    ),
    Component: LpBenefits,
  },
  {
    schema: schemaOf(
      'lpPainPoints',
      'Problem → solution',
      [
        ...introFields('Sound familiar?', 'You’ve tried everything. It still isn’t working.'),
        { key: 'solutionEyebrow', type: 'text', label: 'Solution eyebrow', default: 'The fix', tab: 'content' },
        { key: 'solutionHeading', type: 'text', label: 'Solution heading', default: 'Meet the simple fix', tab: 'content' },
        { key: 'solutionText', type: 'richtext', label: 'Solution text', default: 'Explain in one or two sentences how your product solves the problems above.', tab: 'content' },
        { key: 'solutionPoints', type: 'richtext', label: 'Solution points (one per line)', default: 'Works in minutes\nNo learning curve\nBacked by a guarantee', tab: 'content' },
        { key: 'imageUrl', type: 'image', label: 'Solution image', tab: 'content' },
        toneField('tint'),
      ],
      { allowed: ['lpPain'], defaults: [{ type: 'lpPain' }, { type: 'lpPain' }, { type: 'lpPain' }, { type: 'lpPain' }] },
    ),
    Component: LpPainPoints,
  },
  { schema: schemaOf('lpSteps', 'How it works', [...introFields('How it works', 'Three steps. That’s it.'), toneField('base')], { allowed: ['lpStep'], defaults: [{ type: 'lpStep' }, { type: 'lpStep' }, { type: 'lpStep' }] }), Component: LpSteps },
  {
    schema: schemaOf(
      'lpStats',
      'Results band',
      [
        { key: 'eyebrow', type: 'text', label: 'Eyebrow', default: 'The results', tab: 'content' },
        { key: 'heading', type: 'text', label: 'Heading', default: 'Numbers that speak for themselves', tab: 'content' },
        { key: 'note', type: 'text', label: 'Footnote', default: '', tab: 'content' },
        toneField('band'),
      ],
      { allowed: ['lpStat'], defaults: [{ type: 'lpStat' }, { type: 'lpStat' }, { type: 'lpStat' }] },
    ),
    Component: LpStats,
  },
  {
    schema: schemaOf(
      'lpCompare',
      'Us vs them',
      [
        ...introFields('The difference', 'Why switch?'),
        { key: 'usLabel', type: 'text', label: 'Our column', default: 'Ours', tab: 'content' },
        { key: 'themLabel', type: 'text', label: 'Their column', default: 'Others', tab: 'content' },
        toneField('base'),
      ],
      { allowed: ['lpCompareRow'], defaults: [{ type: 'lpCompareRow' }, { type: 'lpCompareRow' }, { type: 'lpCompareRow' }] },
    ),
    Component: LpCompare,
  },
  {
    schema: schemaOf(
      'lpReviews',
      'Review wall',
      [
        { key: 'eyebrow', type: 'text', label: 'Eyebrow', default: 'Reviews', tab: 'content' },
        { key: 'heading', type: 'text', label: 'Heading', default: 'Loved by thousands', tab: 'content' },
        { key: 'rating', type: 'text', label: 'Overall rating', default: '4.9', tab: 'content' },
        { key: 'summary', type: 'text', label: 'Rating caption', default: 'from 1,200+ verified reviews', tab: 'content' },
        toneField('tint'),
      ],
      { allowed: ['lpReview'], defaults: [{ type: 'lpReview' }, { type: 'lpReview' }, { type: 'lpReview' }] },
    ),
    Component: LpReviews,
  },
  {
    schema: schemaOf(
      'lpGuarantee',
      'Guarantee',
      [
        { key: 'days', type: 'text', label: 'Days', default: '30', tab: 'content' },
        { key: 'sealLabel', type: 'text', label: 'Seal text', default: 'Money-back guarantee', tab: 'content' },
        { key: 'heading', type: 'text', label: 'Heading', default: 'Try it risk-free', tab: 'content' },
        { key: 'text', type: 'richtext', label: 'Text', default: 'If it isn’t right for you, send it back within 30 days for a full refund. No forms, no fuss.', tab: 'content' },
        toneField('base'),
      ],
      { allowed: ['lpTrust'], defaults: [{ type: 'lpTrust' }, { type: 'lpTrust' }, { type: 'lpTrust' }, { type: 'lpTrust' }] },
    ),
    Component: LpGuarantee,
  },
  {
    schema: schemaOf('lpFaq', 'FAQ (landing)', [...introFields('FAQ', 'Questions, answered', 'Still unsure? Message us — we reply within a few hours.'), toneField('base')], {
      allowed: ['lpQuestion'],
      defaults: [{ type: 'lpQuestion' }, { type: 'lpQuestion' }, { type: 'lpQuestion' }],
    }),
    Component: LpFaq,
  },
  {
    schema: schemaOf('lpFinalCta', 'Closing CTA', [
      { key: 'eyebrow', type: 'text', label: 'Eyebrow', default: '', tab: 'content' },
      { key: 'heading', type: 'text', label: 'Heading', default: 'Ready when you are', tab: 'content' },
      { key: 'text', type: 'richtext', label: 'Text', default: '', tab: 'content' },
      ...ctaFields('Order now'),
      { key: 'note', type: 'text', label: 'Small print', default: 'Free delivery · Cash on delivery available', tab: 'content' },
      { key: 'imageUrl', type: 'image', label: 'Image', tab: 'content' },
      toneField('band'),
    ]),
    Component: LpFinalCta,
  },
  {
    schema: schemaOf('lpOrder', 'Order (checkout card)', [
      ...introFields('', 'Complete your order'),
      { key: 'productId', type: 'product', label: 'Product', default: '', tab: 'content' },
      { key: 'productTitle', type: 'text', label: 'Placeholder title', default: '', tab: 'advanced' },
      { key: 'demoPrice', type: 'text', label: 'Placeholder price', default: '', tab: 'advanced' },
      { key: 'imageUrl', type: 'image', label: 'Fallback image', tab: 'content' },
      { key: 'perks', type: 'richtext', label: 'Perks (one per line)', default: 'Cash on delivery\nFree delivery\n7-day returns\nSecure checkout', tab: 'content' },
      toneField('tint'),
    ]),
    Component: LpOrder,
  },
  {
    schema: schemaOf('lpFooter', 'Footer (landing)', [
      { key: 'brand', type: 'text', label: 'Brand name', default: 'Your brand', tab: 'content' },
      { key: 'tagline', type: 'text', label: 'Tagline', default: '', tab: 'content' },
      { key: 'links', type: 'richtext', label: 'Footer items (one per line)', default: 'Shipping\nReturns\nContact', tab: 'content' },
    ]),
    Component: LpFooter,
  },
];

export const LANDING_BLOCKS: SectionDefinition[] = [
  blockSchema('lpLook', 'Look', [
    { key: 'imageUrl', type: 'image', label: 'Image', tab: 'content' },
    { key: 'caption', type: 'text', label: 'Caption', default: 'Everyday look', tab: 'content' },
    { key: 'note', type: 'text', label: 'Note', default: '', tab: 'content' },
  ]),
  blockSchema('lpChapter', 'Chapter', [
    { key: 'imageUrl', type: 'image', label: 'Image', tab: 'content' },
    { key: 'eyebrow', type: 'text', label: 'Eyebrow', default: '', tab: 'content' },
    { key: 'heading', type: 'text', label: 'Heading', default: 'A chapter heading', tab: 'content' },
    { key: 'text', type: 'richtext', label: 'Text', default: 'Tell one part of the product’s story here.', tab: 'content' },
  ]),
  blockSchema('lpCallout', 'Callout', [
    { key: 'title', type: 'text', label: 'Title', default: 'Detail', tab: 'content' },
    { key: 'text', type: 'text', label: 'Text', default: 'What makes this detail special.', tab: 'content' },
  ]),
  blockSchema('lpBenefit', 'Benefit', [
    { key: 'icon', type: 'select', label: 'Icon', default: 'sparkles', tab: 'content', options: ICON_FIELD_OPTIONS },
    { key: 'title', type: 'text', label: 'Title', default: 'A clear benefit', tab: 'content' },
    { key: 'text', type: 'text', label: 'Text', default: 'One line on why it matters to the customer.', tab: 'content' },
  ]),
  blockSchema('lpPain', 'Pain point', [{ key: 'text', type: 'text', label: 'Text', default: 'A frustration your customer has today', tab: 'content' }]),
  blockSchema('lpStep', 'Step', [
    { key: 'imageUrl', type: 'image', label: 'Image', tab: 'content' },
    { key: 'title', type: 'text', label: 'Title', default: 'Step', tab: 'content' },
    { key: 'text', type: 'text', label: 'Text', default: 'What happens in this step.', tab: 'content' },
  ]),
  blockSchema('lpStat', 'Stat', [
    { key: 'value', type: 'text', label: 'Value', default: '97%', tab: 'content' },
    { key: 'label', type: 'text', label: 'Label', default: 'of customers saw a difference', tab: 'content' },
  ]),
  blockSchema('lpCompareRow', 'Comparison row', [
    { key: 'feature', type: 'text', label: 'Feature', default: 'Feature', tab: 'content' },
    { key: 'us', type: 'text', label: 'Ours (yes / no / text)', default: 'yes', tab: 'content' },
    { key: 'them', type: 'text', label: 'Theirs (yes / no / text)', default: 'no', tab: 'content' },
  ]),
  blockSchema('lpReview', 'Review', [
    { key: 'rating', type: 'number', label: 'Stars', default: 5, min: 1, max: 5, tab: 'content' },
    { key: 'title', type: 'text', label: 'Title', default: '', tab: 'content' },
    { key: 'quote', type: 'richtext', label: 'Review', default: 'Exactly what I needed. Would buy again.', tab: 'content' },
    { key: 'author', type: 'text', label: 'Name', default: 'Customer', tab: 'content' },
    { key: 'meta', type: 'text', label: 'Caption', default: 'Verified buyer', tab: 'content' },
    { key: 'imageUrl', type: 'image', label: 'Photo', tab: 'content' },
  ]),
  blockSchema('lpTrust', 'Trust item', [
    { key: 'icon', type: 'select', label: 'Icon', default: 'truck', tab: 'content', options: ICON_FIELD_OPTIONS },
    { key: 'label', type: 'text', label: 'Label', default: 'Free delivery', tab: 'content' },
  ]),
  blockSchema('lpQuestion', 'Question', [
    { key: 'question', type: 'text', label: 'Question', default: 'A common question?', tab: 'content' },
    { key: 'answer', type: 'richtext', label: 'Answer', default: 'A clear, short answer.', tab: 'content' },
  ]),
];

export const LANDING_SECTION_TYPES = LANDING_SECTIONS.map((d) => d.schema.type);
