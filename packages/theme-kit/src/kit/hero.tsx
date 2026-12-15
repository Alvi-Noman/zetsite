import { initialNow } from '../pageData.js';
import { createContext, useContext, useId, useState, type CSSProperties, type ReactNode } from 'react';
import type { SectionComponentProps, SectionSchema, SettingField } from '../types.js';
import { CoverImage, useSlidePhotos } from '../CoverImage.js';
import { MOBILE_IMAGE_FIELD } from '../layout.js';
import {
  ACCENT,
  ArrowIcon,
  CheckIcon,
  INK,
  PRIMARY,
  Stars,
  TECH_BG,
  kitStyleField,
  mix,
  pad2,
  pastel,
  resolveStyle,
  useRotator,
  type KitStyle,
} from './shared.js';

/**
 * Hero slideshow in six design languages:
 *  minimal   — split screen: photo beside a calm text panel
 *  editorial — full-bleed photo, centred serif headline, hairline CTA
 *  press     — news front page: lead story + "top stories" rail
 *  tech      — dark stage, glowing gradient, product in a glass frame
 *  playful   — pastel colour per slide, blob-masked photo, spinning sticker
 *  clinical  — soft tint, rating + benefit checklist, floating review card
 */

export interface KitSlideData {
  imageUrl?: string;
  mobileImageUrl?: string;
  eyebrow?: string;
  heading?: string;
  subheading?: string;
  buttonText?: string;
  buttonUrl?: string;
  secondaryButtonText?: string;
  secondaryButtonUrl?: string;
}

export const kitSlideSchema: SectionSchema = {
  type: 'slide',
  label: 'Slide',
  fields: [
    { key: 'imageUrl', type: 'image', label: 'Image', default: '', tab: 'content' },
    MOBILE_IMAGE_FIELD,
    { key: 'eyebrow', type: 'text', label: 'Label above heading', default: '', tab: 'content' },
    { key: 'heading', type: 'text', label: 'Heading', default: 'New arrivals', tab: 'content' },
    { key: 'subheading', type: 'text', label: 'Subheading', default: '', tab: 'content' },
    { key: 'buttonText', type: 'text', label: 'Button text', default: 'Shop now', tab: 'content' },
    { key: 'buttonUrl', type: 'url', label: 'Button link', default: '/', tab: 'content' },
    { key: 'secondaryButtonText', type: 'text', label: 'Second button text', default: '', tab: 'content' },
    { key: 'secondaryButtonUrl', type: 'url', label: 'Second button link', default: '/', tab: 'content' },
  ],
  defaultSettings: { imageUrl: '', mobileImageUrl: '', heading: 'New arrivals', subheading: '', buttonText: 'Shop now', buttonUrl: '/' },
};

/** Slides are drawn by the slideshow section, which owns the rotation. */
export function KitSlide(_props: SectionComponentProps) {
  return null;
}

export interface KitHeroSettings {
  style?: KitStyle;
  intervalSeconds?: number;
  autoplay?: boolean;
  pauseOnHover?: boolean;
  showArrows?: boolean;
  panelColor?: string;
  imageSide?: 'left' | 'right';
  dateline?: string;
  highlights?: string;
  stickerText?: string;
  ratingText?: string;
  benefits?: string;
  quote?: string;
  quoteAuthor?: string;
  offerBadge?: string;
}

const when = (...styles: KitStyle[]) => ({ key: 'style', in: styles });

function heroFields(defaultStyle: KitStyle): SettingField[] {
  return [
    kitStyleField(defaultStyle),
    { key: 'panelColor', type: 'color', label: 'Text panel colour', default: '#F3F1EC', tab: 'style', visibleWhen: when('minimal') },
    {
      key: 'imageSide',
      type: 'select',
      label: 'Photo side',
      default: 'left',
      tab: 'style',
      display: 'buttons',
      options: [
        { label: 'Left', value: 'left' },
        { label: 'Right', value: 'right' },
      ],
      visibleWhen: when('minimal', 'tech', 'playful', 'clinical'),
    },
    { key: 'dateline', type: 'text', label: 'Dateline', default: 'Wellness · Trending this week', tab: 'content', visibleWhen: when('press') },
    { key: 'highlights', type: 'text', label: 'Highlights (comma separated)', default: '4.9★ rating, 1-year warranty, Free delivery', tab: 'content', visibleWhen: when('tech') },
    { key: 'stickerText', type: 'text', label: 'Spinning sticker text', default: 'Fresh every week • Small batch •', tab: 'content', visibleWhen: when('playful') },
    { key: 'ratingText', type: 'text', label: 'Rating line', default: '4.9 from 12,400+ reviews', tab: 'content', visibleWhen: when('clinical') },
    { key: 'benefits', type: 'richtext', label: 'Benefits (one per line)', default: 'Visible results in 14 days\nDermatologist tested\n60-day money-back guarantee', tab: 'content', visibleWhen: when('clinical') },
    { key: 'quote', type: 'text', label: 'Floating review', default: 'My skin has honestly never looked better.', tab: 'content', visibleWhen: when('clinical') },
    { key: 'quoteAuthor', type: 'text', label: 'Review author', default: 'Rumana A. · Verified buyer', tab: 'content', visibleWhen: when('clinical') },
    { key: 'offerBadge', type: 'text', label: 'Offer badge', default: 'Save 25% today', tab: 'content', visibleWhen: when('clinical', 'tech') },
    { key: 'intervalSeconds', type: 'number', label: 'Slide interval', default: 6, min: 2, max: 15, unit: 's', tab: 'advanced' },
    { key: 'autoplay', type: 'boolean', label: 'Autoplay', default: true, tab: 'advanced' },
    { key: 'pauseOnHover', type: 'boolean', label: 'Pause on hover', default: true, tab: 'advanced' },
    { key: 'showArrows', type: 'boolean', label: 'Show arrows', default: true, tab: 'advanced' },
  ];
}

const FALLBACK: KitSlideData = { heading: 'New arrivals', subheading: 'Discover the latest pieces.', buttonText: 'Shop now', buttonUrl: '/' };

/** True while drawing the page's main photo (first slide of the first section). */
const MainPhoto = createContext(false);

const HALF_SIZES = '(max-width: 767px) 100vw, 50vw';

function Photo({ slide, className = '', style, sizes }: { slide: KitSlideData; className?: string; style?: CSSProperties; sizes?: string }) {
  const priority = useContext(MainPhoto);
  if (!slide.imageUrl) return <div className={`bg-neutral-200 ${className}`} style={style} />;
  return (
    <div className={`relative overflow-hidden ${className}`} style={style}>
      <CoverImage src={slide.imageUrl} mobileSrc={slide.mobileImageUrl} priority={priority} eager sizes={sizes} />
    </div>
  );
}

/** Stacks every slide's media and cross-fades to the active one. */
function Fader({ slides, index, render }: { slides: KitSlideData[]; index: number; render: (s: KitSlideData) => ReactNode }) {
  const priority = useContext(MainPhoto);
  const showPhoto = useSlidePhotos(index);
  return (
    <>
      {slides.map((s, i) => (
        <div key={i} className={`absolute inset-0 transition-opacity duration-700 ${i === index ? 'opacity-100' : 'pointer-events-none opacity-0'}`} aria-hidden={i !== index}>
          <MainPhoto.Provider value={priority && i === 0}>{showPhoto(i) ? render(s) : null}</MainPhoto.Provider>
        </div>
      ))}
    </>
  );
}

function Cta({ href, children, className, style }: { href?: string; children: ReactNode; className: string; style?: CSSProperties }) {
  return (
    <a href={href || '/'} className={className} style={style}>
      {children}
    </a>
  );
}

const fluid = (min: number, cqw: number, max: number) => `clamp(${min}px, ${cqw}cqw, ${max}px)`;

// --- minimal -----------------------------------------------------------------
function MinimalHero({ slides, index, go, s }: HeroViewProps) {
  const slide = slides[index];
  const right = s.imageSide === 'right';
  return (
    <section className="grid md:grid-cols-2" style={{ minHeight: 'min(88vh, 820px)' }}>
      <div className={`relative aspect-[4/5] md:aspect-auto ${right ? 'md:order-2' : ''}`}>
        <Fader slides={slides} index={index} render={(sl) => <Photo slide={sl} className="h-full w-full" sizes={HALF_SIZES} />} />
      </div>
      <div className="flex flex-col justify-between px-6 py-10 md:px-14 md:py-14" style={{ backgroundColor: s.panelColor || '#F3F1EC' }}>
        <span className="text-[11px] font-medium uppercase tracking-[0.25em] text-neutral-500">{slide.eyebrow || 'New season'}</span>
        <div key={index} className="my-10 max-w-md animate-[zs-rise_.7s_ease_both]">
          <h1 className="text-neutral-900" style={{ fontSize: fluid(34, 4.4, 64), lineHeight: 1.04, fontWeight: 500, letterSpacing: '-0.03em' }}>
            {slide.heading}
          </h1>
          {slide.subheading ? <p className="mt-5 text-base leading-relaxed text-neutral-600">{slide.subheading}</p> : null}
          <div className="mt-8 flex flex-wrap items-center gap-6">
            {slide.buttonText ? (
              <Cta href={slide.buttonUrl} className="inline-flex items-center bg-neutral-900 px-7 py-3.5 text-sm font-medium text-white transition-colors hover:bg-neutral-700">
                {slide.buttonText}
              </Cta>
            ) : null}
            {slide.secondaryButtonText ? (
              <a href={slide.secondaryButtonUrl || '/'} className="text-sm font-medium text-neutral-900 underline underline-offset-[6px]">
                {slide.secondaryButtonText}
              </a>
            ) : null}
          </div>
        </div>
        {slides.length > 1 ? (
          <div className="flex items-center gap-5 text-sm text-neutral-900">
            <span className="tabular-nums">
              {pad2(index + 1)} <span className="text-neutral-400">/ {pad2(slides.length)}</span>
            </span>
            <span className="relative h-px flex-1 bg-neutral-300">
              <span className="absolute inset-y-0 left-0 bg-neutral-900 transition-all duration-500" style={{ width: `${((index + 1) / slides.length) * 100}%` }} />
            </span>
            {s.showArrows !== false ? (
              <span className="flex gap-3">
                <button type="button" aria-label="Previous slide" onClick={() => go(index - 1)} className="p-1 hover:opacity-60">
                  <ArrowIcon dir="left" />
                </button>
                <button type="button" aria-label="Next slide" onClick={() => go(index + 1)} className="p-1 hover:opacity-60">
                  <ArrowIcon />
                </button>
              </span>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

// --- editorial ---------------------------------------------------------------
function EditorialHero({ slides, index, go, s }: HeroViewProps) {
  const slide = slides[index];
  return (
    <section className="relative overflow-hidden bg-neutral-900 text-white" style={{ minHeight: 'min(92vh, 900px)' }}>
      <Fader
        slides={slides}
        index={index}
        render={(sl) => (
          <>
            <Photo slide={sl} className="h-full w-full" />
            <div className="absolute inset-0" style={{ background: 'linear-gradient(to top, rgba(20,16,12,.72), rgba(20,16,12,.12) 55%, rgba(20,16,12,.2))' }} />
          </>
        )}
      />
      <div className="relative flex flex-col items-center justify-end px-6 pb-20 pt-40 text-center" style={{ minHeight: 'min(92vh, 900px)' }}>
        <div key={index} className="max-w-4xl animate-[zs-rise_.9s_ease_both]">
          <p className="mb-6 flex items-center justify-center gap-4 text-[11px] uppercase tracking-[0.35em] text-white/80">
            <span className="h-px w-10 bg-white/50" />
            {slide.eyebrow || 'The new collection'}
            <span className="h-px w-10 bg-white/50" />
          </p>
          <h1 style={{ fontSize: fluid(42, 6.6, 108), lineHeight: 0.98, fontWeight: 500, letterSpacing: '-0.01em' }}>{slide.heading}</h1>
          {slide.subheading ? <p className="zs-font-heading mx-auto mt-6 max-w-xl text-xl italic text-white/85 md:text-2xl">{slide.subheading}</p> : null}
          {slide.buttonText ? (
            <a
              href={slide.buttonUrl || '/'}
              className="mt-10 inline-block border-b border-white pb-2 text-xs font-medium uppercase tracking-[0.3em] text-white transition-opacity hover:opacity-70"
            >
              {slide.buttonText}
            </a>
          ) : null}
        </div>
        {slides.length > 1 ? (
          <div className="absolute bottom-8 left-1/2 flex -translate-x-1/2 gap-3 md:bottom-auto md:left-auto md:right-8 md:top-1/2 md:-translate-y-1/2 md:translate-x-0 md:flex-col">
            {slides.map((_, i) => (
              <button key={i} type="button" onClick={() => go(i)} aria-label={`Go to slide ${i + 1}`} className="zs-font-heading text-sm italic transition-opacity" style={{ opacity: i === index ? 1 : 0.45 }}>
                {pad2(i + 1)}
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </section>
  );
}

// --- press -------------------------------------------------------------------
function PressHero({ slides, index, go, s }: HeroViewProps) {
  const slide = slides[index];
  const today = new Date(initialNow()).toLocaleDateString('en-GB', { timeZone: 'Asia/Dhaka', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <section className="bg-white px-5 pb-14 pt-6 text-neutral-900 md:px-10">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-2 border-y-4 border-double border-neutral-900 py-2 text-[11px] font-semibold uppercase tracking-[0.18em]">
          <span>{today}</span>
          <span className="text-neutral-500">{s.dateline || 'Trending this week'}</span>
        </div>
        <div className="grid gap-10 md:grid-cols-12">
          <article key={index} className="animate-[zs-rise_.6s_ease_both] md:col-span-8">
            <figure>
              <Photo slide={slide} className="aspect-[16/10] w-full" />
              <figcaption className="mt-2 text-[11px] text-neutral-500">Photograph for illustration.</figcaption>
            </figure>
            <p className="mt-6 text-xs font-extrabold uppercase tracking-[0.2em]" style={{ color: PRIMARY }}>
              {slide.eyebrow || 'Editor’s pick'}
            </p>
            <h1 className="mt-3" style={{ fontSize: fluid(30, 3.8, 56), lineHeight: 1.06 }}>
              {slide.heading}
            </h1>
            {slide.subheading ? <p className="mt-4 max-w-2xl text-lg leading-relaxed text-neutral-600">{slide.subheading}</p> : null}
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4">
              <span className="flex items-center gap-2 text-sm text-neutral-500">
                <span className="flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold text-white" style={{ backgroundColor: PRIMARY }}>
                  E
                </span>
                By the editors · 4 min read
              </span>
              {slide.buttonText ? (
                <Cta href={slide.buttonUrl} className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white" style={{ backgroundColor: PRIMARY }}>
                  {slide.buttonText} <ArrowIcon size={14} />
                </Cta>
              ) : null}
            </div>
          </article>
          <aside className="md:col-span-4 md:border-l md:border-neutral-200 md:pl-8">
            <h2 className="mb-4 border-b-2 border-neutral-900 pb-2 text-xs font-extrabold uppercase tracking-[0.2em]">Top stories</h2>
            <ol className="divide-y divide-neutral-200">
              {slides.map((sl, i) => (
                <li key={i}>
                  <button type="button" onClick={() => go(i)} className="flex w-full gap-4 py-4 text-left" aria-current={i === index}>
                    <span className="zs-font-heading text-3xl leading-none" style={{ color: i === index ? PRIMARY : '#d4d4d4' }}>
                      {i + 1}
                    </span>
                    <span className="flex-1">
                      <span className={`zs-font-heading block text-lg leading-snug ${i === index ? 'text-neutral-900' : 'text-neutral-600'}`}>{sl.heading}</span>
                      {sl.eyebrow ? <span className="mt-1 block text-[11px] font-semibold uppercase tracking-wider text-neutral-400">{sl.eyebrow}</span> : null}
                    </span>
                    <MainPhoto.Provider value={false}>
                      <Photo slide={sl} className="h-16 w-16 shrink-0 rounded" sizes="120px" />
                    </MainPhoto.Provider>
                  </button>
                </li>
              ))}
            </ol>
          </aside>
        </div>
      </div>
    </section>
  );
}

// --- tech --------------------------------------------------------------------
function TechHero({ slides, index, go, s }: HeroViewProps) {
  const slide = slides[index];
  const right = s.imageSide !== 'left';
  const highlights = (s.highlights || '').split(',').map((h) => h.trim()).filter(Boolean);
  return (
    <section className="relative overflow-hidden px-5 py-16 text-white md:px-10 md:py-24" style={{ backgroundColor: TECH_BG }}>
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[640px] w-[900px] -translate-x-1/2 rounded-full opacity-60 blur-3xl" style={{ background: `radial-gradient(closest-side, ${PRIMARY}, transparent)` }} />
      <div className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: 'linear-gradient(#fff 1px, transparent 1px), linear-gradient(90deg, #fff 1px, transparent 1px)', backgroundSize: '48px 48px' }} />
      <div className="relative mx-auto grid max-w-7xl items-center gap-12 md:grid-cols-2">
        <div key={index} className={`animate-[zs-rise_.7s_ease_both] ${right ? '' : 'md:order-2'}`}>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-medium text-white/80 backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: ACCENT, boxShadow: `0 0 10px ${ACCENT}` }} />
            {slide.eyebrow || 'New release'}
          </span>
          <h1
            className="mt-6"
            style={{
              fontSize: fluid(38, 5.2, 78),
              lineHeight: 1.02,
              letterSpacing: '-0.04em',
              backgroundImage: `linear-gradient(180deg, #fff 30%, ${mix(PRIMARY, 55, 'white')})`,
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
            }}
          >
            {slide.heading}
          </h1>
          {slide.subheading ? <p className="mt-5 max-w-lg text-lg text-white/60">{slide.subheading}</p> : null}
          <div className="mt-8 flex flex-wrap gap-3">
            {slide.buttonText ? (
              <Cta href={slide.buttonUrl} className="inline-flex items-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold text-white" style={{ backgroundColor: PRIMARY, boxShadow: `0 10px 40px -8px ${PRIMARY}` }}>
                {slide.buttonText} <ArrowIcon size={14} />
              </Cta>
            ) : null}
            {slide.secondaryButtonText ? (
              <a href={slide.secondaryButtonUrl || '/'} className="inline-flex items-center rounded-xl border border-white/15 bg-white/5 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur hover:bg-white/10" style={{ boxShadow: 'none' }}>
                {slide.secondaryButtonText}
              </a>
            ) : null}
          </div>
          {highlights.length ? (
            <ul className="mt-10 flex flex-wrap gap-x-6 gap-y-2 text-sm text-white/55">
              {highlights.map((h) => (
                <li key={h} className="flex items-center gap-2">
                  <CheckIcon size={14} className="text-white/80" />
                  {h}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <div className="relative">
          <div className="relative aspect-[4/3] overflow-hidden rounded-[28px] border border-white/10 bg-white/5 p-2 shadow-[0_40px_120px_-30px_rgba(0,0,0,.8)]">
            <div className="relative h-full w-full overflow-hidden rounded-[22px]">
              <Fader slides={slides} index={index} render={(sl) => <Photo slide={sl} className="h-full w-full" sizes={HALF_SIZES} />} />
            </div>
          </div>
          {s.offerBadge ? (
            <span className="absolute -top-3 right-6 rounded-full px-3 py-1.5 text-xs font-bold text-black" style={{ backgroundColor: ACCENT }}>
              {s.offerBadge}
            </span>
          ) : null}
          {slides.length > 1 ? (
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {slides.map((sl, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => go(i)}
                  aria-label={`Go to slide ${i + 1}`}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${i === index ? 'border-white/40 bg-white/15 text-white' : 'border-white/10 text-white/50 hover:text-white'}`}
                >
                  {sl.eyebrow || `Slide ${i + 1}`}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}

// --- playful -----------------------------------------------------------------
const BLOB = '58% 42% 55% 45% / 47% 58% 42% 53%';

// Circle the sticker text runs along: radius 36 in a 100-unit viewBox.
const CIRCUMFERENCE = 2 * Math.PI * 36;

function SpinningSticker({ text }: { text: string }) {
  const id = `zs-sticker-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  // Repeat with a separator so the ring closes neatly, then shrink the type
  // until the whole label fits once around the circle.
  const label = `${text.trim().toUpperCase()} • `;
  const fontSize = Math.min(11, (CIRCUMFERENCE - 2) / (label.length * 0.72));
  return (
    <div className="absolute -left-4 -top-4 h-28 w-28 md:-left-8 md:-top-8 md:h-36 md:w-36">
      <div className="absolute inset-0 rounded-full border-2 shadow-[3px_3px_0_0_currentColor]" style={{ backgroundColor: ACCENT, borderColor: INK, color: INK }} />
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full animate-[zs-spin_14s_linear_infinite]" style={{ color: INK }} aria-hidden>
        <defs>
          <path id={id} d="M50,50 m-36,0 a36,36 0 1,1 72,0 a36,36 0 1,1 -72,0" />
        </defs>
        <text fontSize={fontSize} fontWeight="800" fill="currentColor">
          <textPath href={`#${id}`} textLength={CIRCUMFERENCE - 2} lengthAdjust="spacing">
            {label}
          </textPath>
        </text>
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-2xl md:text-3xl" aria-hidden>
        ✦
      </span>
    </div>
  );
}

function PlayfulHero({ slides, index, go, s }: HeroViewProps) {
  const slide = slides[index];
  const right = s.imageSide !== 'left';
  return (
    <section className="relative overflow-hidden px-5 pb-24 pt-12 transition-colors duration-700 md:px-10 md:pb-32 md:pt-16" style={{ backgroundColor: pastel(index), color: INK }}>
      <div className="mx-auto grid max-w-7xl items-center gap-12 md:grid-cols-2">
        <div key={index} className={`animate-[zs-rise_.6s_ease_both] ${right ? '' : 'md:order-2'}`}>
          <span className="inline-block -rotate-3 rounded-full border-2 bg-white px-4 py-1.5 text-sm font-bold shadow-[3px_3px_0_0_currentColor]" style={{ borderColor: INK }}>
            {slide.eyebrow || 'Fresh this week'}
          </span>
          <h1 className="mt-6" style={{ fontSize: fluid(40, 5.8, 92), lineHeight: 0.98, letterSpacing: '-0.03em' }}>
            {slide.heading}
          </h1>
          {slide.subheading ? <p className="mt-5 max-w-md text-lg font-medium opacity-80">{slide.subheading}</p> : null}
          <div className="mt-8 flex flex-wrap gap-4">
            {slide.buttonText ? (
              <Cta href={slide.buttonUrl} className="zs-btn inline-flex items-center gap-2 rounded-full border-2 px-7 py-3.5 text-base font-bold text-white" style={{ backgroundColor: INK, borderColor: INK, ['--zs-btn-shadow' as string]: ACCENT }}>
                {slide.buttonText} <ArrowIcon size={16} />
              </Cta>
            ) : null}
            {slide.secondaryButtonText ? (
              <a href={slide.secondaryButtonUrl || '/'} className="inline-flex items-center rounded-full border-2 bg-white px-7 py-3.5 text-base font-bold" style={{ borderColor: INK }}>
                {slide.secondaryButtonText}
              </a>
            ) : null}
          </div>
          {slides.length > 1 ? (
            <div className="mt-10 flex gap-2">
              {slides.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => go(i)}
                  aria-label={`Go to slide ${i + 1}`}
                  className="h-3.5 rounded-full border-2 transition-all"
                  style={{ borderColor: INK, width: i === index ? 36 : 14, backgroundColor: i === index ? INK : 'transparent' }}
                />
              ))}
            </div>
          ) : null}
        </div>
        <div className="relative mx-auto w-full max-w-[520px]">
          <div className="relative aspect-square border-[3px] shadow-[10px_10px_0_0_currentColor] transition-[border-radius] duration-700" style={{ borderRadius: BLOB, borderColor: INK, color: INK, overflow: 'hidden' }}>
            <Fader slides={slides} index={index} render={(sl) => <Photo slide={sl} className="h-full w-full" sizes={HALF_SIZES} />} />
          </div>
          {s.stickerText ? <SpinningSticker text={s.stickerText} /> : null}
        </div>
      </div>
      <svg className="absolute inset-x-0 bottom-0 h-10 w-full md:h-16" viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden>
        <path d="M0,40 C180,90 360,-10 540,40 C720,90 900,-10 1080,40 C1260,90 1350,20 1440,40 L1440,80 L0,80 Z" fill="#ffffff" />
      </svg>
    </section>
  );
}

// --- clinical ----------------------------------------------------------------
function ClinicalHero({ slides, index, go, s }: HeroViewProps) {
  const slide = slides[index];
  const right = s.imageSide !== 'left';
  const benefits = (s.benefits || '').split('\n').map((b) => b.replace(/<[^>]+>/g, '').trim()).filter(Boolean);
  return (
    <section className="px-5 py-12 md:px-10 md:py-20" style={{ background: `linear-gradient(135deg, ${mix(PRIMARY, 10)} 0%, #ffffff 70%)`, color: INK }}>
      <div className="mx-auto grid max-w-7xl items-center gap-12 md:grid-cols-2">
        <div key={index} className={`animate-[zs-rise_.6s_ease_both] ${right ? '' : 'md:order-2'}`}>
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Stars size={16} />
            <span>{s.ratingText || '4.9 from 12,400+ reviews'}</span>
          </div>
          {slide.eyebrow ? (
            <p className="mt-5 text-xs font-bold uppercase tracking-[0.18em]" style={{ color: PRIMARY }}>
              {slide.eyebrow}
            </p>
          ) : null}
          <h1 className="mt-3" style={{ fontSize: fluid(34, 4.6, 66), lineHeight: 1.04, letterSpacing: '-0.035em' }}>
            {slide.heading}
          </h1>
          {slide.subheading ? <p className="mt-4 max-w-lg text-lg text-neutral-600">{slide.subheading}</p> : null}
          {benefits.length ? (
            <ul className="mt-6 space-y-2.5">
              {benefits.map((b) => (
                <li key={b} className="flex items-center gap-3 text-[15px] font-medium">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-white" style={{ backgroundColor: PRIMARY }}>
                    <CheckIcon size={13} />
                  </span>
                  {b}
                </li>
              ))}
            </ul>
          ) : null}
          {slide.buttonText ? (
            <Cta href={slide.buttonUrl} className="mt-8 flex w-full items-center justify-center gap-2 rounded-xl px-8 py-4 text-base font-bold text-white sm:inline-flex sm:w-auto" style={{ backgroundColor: PRIMARY }}>
              {slide.buttonText} <ArrowIcon size={16} />
            </Cta>
          ) : null}
          <p className="mt-3 flex items-center gap-2 text-xs text-neutral-500">
            <svg width="14" height="14" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden>
              <rect x="4" y="9" width="12" height="8" rx="2" />
              <path d="M7 9V6a3 3 0 016 0v3" />
            </svg>
            Free delivery · Cash on delivery · Easy returns
          </p>
          {slides.length > 1 ? (
            <div className="mt-8 flex gap-1.5">
              {slides.map((_, i) => (
                <button key={i} type="button" onClick={() => go(i)} aria-label={`Go to slide ${i + 1}`} className="h-1.5 rounded-full transition-all" style={{ width: i === index ? 28 : 10, backgroundColor: i === index ? PRIMARY : mix(PRIMARY, 25) }} />
              ))}
            </div>
          ) : null}
        </div>
        <div className="relative mx-auto w-full max-w-[540px]">
          <div className="relative aspect-[4/5] overflow-hidden rounded-[32px] shadow-[0_30px_80px_-30px_rgba(15,60,55,.45)]">
            <Fader slides={slides} index={index} render={(sl) => <Photo slide={sl} className="h-full w-full" sizes={HALF_SIZES} />} />
          </div>
          {s.offerBadge ? (
            <span className="absolute right-5 top-5 rounded-full px-4 py-2 text-sm font-bold text-white shadow-lg" style={{ backgroundColor: ACCENT }}>
              {s.offerBadge}
            </span>
          ) : null}
          {s.quote ? (
            <figure className="absolute -bottom-6 left-4 right-4 rounded-2xl bg-white p-4 shadow-[0_20px_50px_-20px_rgba(0,0,0,.35)] sm:left-[-24px] sm:right-auto sm:max-w-[300px]">
              <Stars size={13} />
              <blockquote className="mt-2 text-sm font-semibold leading-snug">“{s.quote}”</blockquote>
              <figcaption className="mt-2 flex items-center gap-1.5 text-xs text-neutral-500">
                <span className="flex h-4 w-4 items-center justify-center rounded-full text-white" style={{ backgroundColor: PRIMARY }}>
                  <CheckIcon size={9} />
                </span>
                {s.quoteAuthor}
              </figcaption>
            </figure>
          ) : null}
        </div>
      </div>
    </section>
  );
}

interface HeroViewProps {
  slides: KitSlideData[];
  index: number;
  go: (i: number) => void;
  s: KitHeroSettings;
}

const VIEWS: Record<KitStyle, (p: HeroViewProps) => ReactNode> = {
  minimal: MinimalHero,
  editorial: EditorialHero,
  press: PressHero,
  tech: TechHero,
  playful: PlayfulHero,
  clinical: ClinicalHero,
};

export const KIT_RISE_KEYFRAMES = '@keyframes zs-rise{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}@keyframes zs-spin{to{transform:rotate(360deg)}}';

/** Builds a theme's Hero slideshow section with `defaultStyle` as its look. */
export function createKitHeroSlideshow(defaultStyle: KitStyle) {
  const fields = heroFields(defaultStyle);
  const schema: SectionSchema = {
    type: 'heroSlideshow',
    label: 'Hero slideshow',
    allowedBlockTypes: ['slide'],
    defaultBlocks: [{ type: 'slide', settings: {} }],
    fields,
    defaultSettings: Object.fromEntries(fields.filter((f) => f.default !== undefined).map((f) => [f.key, f.default])),
  };
  function HeroSlideshow({ settings, blocks, priority }: SectionComponentProps<KitHeroSettings>) {
    const slides = blocks?.length ? blocks.map((b) => b.settings as KitSlideData) : [FALLBACK];
    const [hovering, setHovering] = useState(false);
    const { index, setIndex } = useRotator(slides.length, (settings.intervalSeconds || 6) * 1000, settings.autoplay !== false, settings.pauseOnHover !== false && hovering);
    const View = VIEWS[resolveStyle(settings.style, defaultStyle)];
    return (
      <div onMouseEnter={() => setHovering(true)} onMouseLeave={() => setHovering(false)}>
        <style>{KIT_RISE_KEYFRAMES}</style>
        <MainPhoto.Provider value={Boolean(priority)}>
          <View slides={slides} index={index} go={setIndex} s={settings} />
        </MainPhoto.Provider>
      </div>
    );
  }
  return { schema, Component: HeroSlideshow };
}
