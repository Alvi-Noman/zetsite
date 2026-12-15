import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { SectionComponentProps, SectionSchema } from '@zetsite/theme-kit';
import {
  WIDTH_FIELD,
  HEIGHT_FIELD,
  HEIGHT_CLASS,
  widthClass,
  IMAGE_BEHAVIOR_FIELD,
  AMBIENT_ZOOM_KEYFRAMES,
  ambientZoomStyle,
  CoverImage,
  useSlidePhotos,
  type ContentAlign,
  type ContentWidth,
  type SectionHeight,
} from '@zetsite/theme-kit';

export interface HeroSlideshowSettings {
  intervalSeconds: number;
  align: ContentAlign;
  width: ContentWidth;
  height: SectionHeight;
  transition: 'slide' | 'fade';
  showArrows: boolean;
  pauseOnHover: boolean;
  autoplay: boolean;
  indicatorStyle: 'dots' | 'counter' | 'numbers';
  imageBehavior: 'none' | 'ambient';
  contentPosition: 'bottom-left' | 'center-left' | 'center' | 'bottom-center';
  headingSize: 'lg' | 'xl' | 'xxl';
  overlay: number;
  overlayStyle: 'gradient' | 'flat';
}

export const heroSlideshowSchema: SectionSchema = {
  type: 'heroSlideshow',
  label: 'Hero slideshow',
  allowedBlockTypes: ['slide'],
  defaultBlocks: [{ type: 'slide', settings: {} }],
  fields: [
    {
      key: 'contentPosition',
      type: 'select',
      label: 'Text position',
      default: 'bottom-left',
      tab: 'style',
      options: [
        { label: 'Bottom left', value: 'bottom-left' },
        { label: 'Middle left', value: 'center-left' },
        { label: 'Centre', value: 'center' },
        { label: 'Bottom centre', value: 'bottom-center' },
      ],
    },
    {
      key: 'headingSize',
      type: 'select',
      label: 'Headline size',
      default: 'xxl',
      tab: 'style',
      display: 'buttons',
      options: [
        { label: 'Large', value: 'lg' },
        { label: 'Huge', value: 'xl' },
        { label: 'Massive', value: 'xxl' },
      ],
    },
    { key: 'overlay', type: 'number', label: 'Image darkening', default: 45, min: 0, max: 90, step: 5, unit: '%', tab: 'style' },
    {
      key: 'overlayStyle',
      type: 'select',
      label: 'Darkening style',
      default: 'gradient',
      tab: 'style',
      display: 'buttons',
      options: [
        { label: 'Gradient', value: 'gradient' },
        { label: 'Flat', value: 'flat' },
      ],
    },
    { key: 'intervalSeconds', type: 'number', label: 'Slide interval (seconds)', default: 5, min: 2, max: 15, unit: 's', tab: 'style' },
    {
      key: 'transition',
      type: 'select',
      label: 'Transition style',
      default: 'fade',
      tab: 'style',
      options: [
        { label: 'Slide', value: 'slide' },
        { label: 'Fade', value: 'fade' },
      ],
    },
    {
      key: 'indicatorStyle',
      type: 'select',
      label: 'Slide indicator style',
      default: 'dots',
      tab: 'style',
      options: [
        { label: 'Progress bars', value: 'dots' },
        { label: 'Counter (01 / 05)', value: 'counter' },
        { label: 'Numbers', value: 'numbers' },
      ],
    },
    IMAGE_BEHAVIOR_FIELD,
    WIDTH_FIELD,
    HEIGHT_FIELD,
    { key: 'showArrows', type: 'boolean', label: 'Show navigation arrows', default: true, tab: 'advanced' },
    { key: 'pauseOnHover', type: 'boolean', label: 'Pause autoplay on hover', default: true, tab: 'advanced' },
    { key: 'autoplay', type: 'boolean', label: 'Autoplay', default: true, tab: 'advanced' },
  ],
  defaultSettings: {
    intervalSeconds: 5,
    align: 'left',
    width: 'full',
    height: 'full',
    transition: 'fade',
    showArrows: true,
    pauseOnHover: true,
    autoplay: true,
    indicatorStyle: 'dots',
    imageBehavior: 'none',
    contentPosition: 'bottom-left',
    headingSize: 'xxl',
    overlay: 45,
    overlayStyle: 'gradient',
  },
};

interface SlideData {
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

const FALLBACK: SlideData = { heading: 'New arrivals', buttonText: 'Shop now', buttonUrl: '/' };

const HEADING_SIZE: Record<HeroSlideshowSettings['headingSize'], string> = {
  lg: 'clamp(40px, 6.5cqw, 88px)',
  xl: 'clamp(48px, 8.5cqw, 128px)',
  xxl: 'clamp(56px, 11cqw, 184px)',
};

const POSITION: Record<HeroSlideshowSettings['contentPosition'], { box: string; text: string }> = {
  'bottom-left': { box: 'justify-end items-start', text: 'text-left' },
  'center-left': { box: 'justify-center items-start', text: 'text-left' },
  center: { box: 'justify-center items-center', text: 'text-center' },
  'bottom-center': { box: 'justify-end items-center', text: 'text-center' },
};

const PROGRESS_CSS = `@keyframes zs-bold-progress{from{transform:scaleX(0)}to{transform:scaleX(1)}}`;

function SlideMedia({ slide, settings, priority }: { slide: SlideData; priority?: boolean; settings: HeroSlideshowSettings }) {
  if (!slide.imageUrl) return null;
  const a = Math.max(0, Math.min(90, settings.overlay ?? 45)) / 100;
  const overlay =
    settings.overlayStyle === 'flat'
      ? `linear-gradient(rgba(0,0,0,${a}), rgba(0,0,0,${a}))`
      : `linear-gradient(to top, rgba(0,0,0,${Math.min(0.95, a + 0.35)}) 0%, rgba(0,0,0,${a * 0.6}) 45%, rgba(0,0,0,${a * 0.25}) 100%)`;
  const zoomStyle = ambientZoomStyle(settings.imageBehavior);
  return <CoverImage src={slide.imageUrl} mobileSrc={slide.mobileImageUrl} overlay={overlay} priority={priority} eager style={zoomStyle} />;
}

function SlideContent({ slide, settings, active }: { slide: SlideData; settings: HeroSlideshowSettings; active: boolean }) {
  const pos = POSITION[settings.contentPosition] ?? POSITION['bottom-left'];
  const centred = pos.text === 'text-center';
  return (
    <div className={`relative flex h-full flex-col px-5 pb-20 pt-28 md:px-10 md:pb-24 ${pos.box}`}>
      <div
        className={`w-full ${widthClass(settings.width, 'max-w-7xl mx-auto')} ${pos.text} transition-all duration-700 ${active ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'}`}
      >
        {slide.eyebrow ? (
          <p className={`mb-5 inline-block bg-[var(--zs-color-accent,#FF3D2E)] px-3 py-1.5 text-xs font-extrabold uppercase tracking-[0.2em] text-white`}>
            {slide.eyebrow}
          </p>
        ) : null}
        <h1 className={`uppercase text-white ${centred ? 'mx-auto' : ''}`} style={{ fontSize: HEADING_SIZE[settings.headingSize] ?? HEADING_SIZE.xxl, lineHeight: 0.86, letterSpacing: '-0.01em', maxWidth: '14ch' }}>
          {slide.heading}
        </h1>
        {slide.subheading ? (
          <p className={`mt-6 max-w-md text-base font-medium text-white/80 md:text-lg ${centred ? 'mx-auto' : ''}`}>{slide.subheading}</p>
        ) : null}
        {slide.buttonText || slide.secondaryButtonText ? (
          <div className={`mt-9 flex flex-wrap gap-4 ${centred ? 'justify-center' : ''}`}>
            {slide.buttonText ? (
              <a
                href={slide.buttonUrl || '/'}
                className="zs-btn inline-flex items-center gap-3 bg-[var(--zs-color-accent,#FF3D2E)] px-8 py-4 text-sm font-extrabold uppercase tracking-[0.12em] text-white"
                style={{ ['--zs-btn-shadow' as string]: '#ffffff' }}
              >
                {slide.buttonText}
                <span aria-hidden>→</span>
              </a>
            ) : null}
            {slide.secondaryButtonText ? (
              <a
                href={slide.secondaryButtonUrl || '/'}
                className="inline-flex items-center border-2 border-white px-8 py-4 text-sm font-extrabold uppercase tracking-[0.12em] text-white transition-colors hover:bg-white hover:text-[#0B0B0C]"
                style={{ boxShadow: 'none' }}
              >
                {slide.secondaryButtonText}
              </a>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function HeroSlideshow({ settings, blocks, priority }: SectionComponentProps<HeroSlideshowSettings>) {
  const slides = blocks?.length ? blocks.map((b) => b.settings as SlideData) : [FALLBACK];
  const [index, setIndex] = useState(0);
  const showPhoto = useSlidePhotos(index);
  const [hovering, setHovering] = useState(false);
  const heightCls = HEIGHT_CLASS[settings.height ?? 'full'];
  const autoplay = settings.autoplay ?? true;
  const pauseOnHover = settings.pauseOnHover ?? true;
  const showArrows = (settings.showArrows ?? true) && slides.length > 1;
  const interval = (settings.intervalSeconds || 5) * 1000;
  const running = autoplay && slides.length > 1 && !(pauseOnHover && hovering);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % slides.length), interval);
    return () => clearInterval(timer);
  }, [running, slides.length, interval, index]);

  function goTo(i: number) {
    setIndex((i + slides.length) % slides.length);
  }
  const pad = (n: number) => String(n).padStart(2, '0');

  return (
    <section
      className={`relative overflow-hidden bg-[#1C1C1F] text-white ${heightCls}`}
      style={settings.height === 'full' ? { minHeight: 'min(100vh, 920px)' } : undefined}
      onMouseEnter={() => setHovering(true)}
      onMouseLeave={() => setHovering(false)}
    >
      <style>{AMBIENT_ZOOM_KEYFRAMES + PROGRESS_CSS}</style>
      {settings.transition === 'slide' ? (
        <div className="absolute inset-0 flex transition-transform duration-700 ease-out" style={{ transform: `translateX(-${index * 100}%)` }}>
          {slides.map((slide, i) => (
            <div key={i} className="relative h-full w-full shrink-0 overflow-hidden">
              {showPhoto(i) ? <SlideMedia slide={slide} settings={settings} priority={priority && i === 0} /> : null}
              <SlideContent slide={slide} settings={settings} active={i === index} />
            </div>
          ))}
        </div>
      ) : (
        slides.map((slide, i) => (
          <div key={i} className={`absolute inset-0 transition-opacity duration-700 ${i === index ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
            {showPhoto(i) ? <SlideMedia slide={slide} settings={settings} priority={priority && i === 0} /> : null}
            <SlideContent slide={slide} settings={settings} active={i === index} />
          </div>
        ))
      )}

      {slides.length > 1 ? (
        <div className="absolute bottom-6 right-5 z-10 flex items-center gap-4 md:bottom-8 md:right-10">
          {settings.indicatorStyle === 'counter' ? (
            <span className="text-sm font-extrabold tracking-[0.2em]">
              {pad(index + 1)} <span className="opacity-50">/ {pad(slides.length)}</span>
            </span>
          ) : settings.indicatorStyle === 'numbers' ? (
            <div className="flex gap-1.5">
              {slides.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => goTo(i)}
                  className={`flex h-8 w-8 items-center justify-center text-xs font-extrabold transition-colors ${i === index ? 'bg-white text-[#0B0B0C]' : 'border border-white/40 text-white hover:border-white'}`}
                  aria-label={`Go to slide ${i + 1}`}
                >
                  {pad(i + 1)}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              {slides.map((_, i) => (
                <button key={i} type="button" onClick={() => goTo(i)} className="py-3" aria-label={`Go to slide ${i + 1}`}>
                  <span className="relative block h-[3px] w-10 overflow-hidden bg-white/30 md:w-14">
                    {i === index ? (
                      <span
                        key={`${index}-${running}`}
                        className="absolute inset-0 origin-left bg-[#0B0B0C]"
                        style={running ? { animation: `zs-bold-progress ${interval}ms linear forwards` } : undefined}
                      />
                    ) : null}
                  </span>
                </button>
              ))}
            </div>
          )}
          {showArrows ? (
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => goTo(index - 1)}
                aria-label="Previous slide"
                className="flex h-10 w-10 items-center justify-center border border-white/40 text-white transition-colors hover:bg-white hover:text-[#0B0B0C]"
              >
                <ChevronLeft size={18} />
              </button>
              <button
                type="button"
                onClick={() => goTo(index + 1)}
                aria-label="Next slide"
                className="flex h-10 w-10 items-center justify-center border border-white/40 text-white transition-colors hover:bg-white hover:text-[#0B0B0C]"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
