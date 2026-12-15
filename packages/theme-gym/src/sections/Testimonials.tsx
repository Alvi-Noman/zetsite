import { useEffect, useState } from 'react';
import type { SectionComponentProps, SectionSchema } from '@zetsite/theme-kit';
import { WIDTH_FIELD, widthClass, ResponsiveImage, type ContentWidth } from '@zetsite/theme-kit';

export interface TestimonialsSettings {
  width: ContentWidth;
  autoplay: boolean;
  autoplaySeconds: number;
  layout: 'grid' | 'spotlight';
  backgroundColor: string;
  textColor: string;
}

export const testimonialsSchema: SectionSchema = {
  type: 'testimonials',
  label: 'Testimonials',
  allowedBlockTypes: ['heading', 'testimonial'],
  defaultBlocks: [
    { type: 'heading', settings: { text: 'What our customers say', size: 'md' } },
    { type: 'testimonial', settings: {} },
  ],
  fields: [
    {
      key: 'layout',
      type: 'select',
      label: 'Layout',
      default: 'grid',
      tab: 'style',
      display: 'buttons',
      options: [
        { label: 'Card wall', value: 'grid' },
        { label: 'One big quote', value: 'spotlight' },
      ],
    },
    { key: 'backgroundColor', type: 'color', label: 'Background', default: '#0B0B0C', tab: 'style' },
    { key: 'textColor', type: 'color', label: 'Text color', default: '#ffffff', tab: 'style' },
    WIDTH_FIELD,
    { key: 'autoplay', type: 'boolean', label: 'Autoplay (big quote layout)', default: false, tab: 'advanced' },
    { key: 'autoplaySeconds', type: 'number', label: 'Autoplay interval (seconds)', default: 5, tab: 'advanced' },
  ],
  defaultSettings: { width: 'page', autoplay: false, autoplaySeconds: 5, layout: 'grid', backgroundColor: '#0B0B0C', textColor: '#ffffff' },
};

interface TestimonialData {
  quote?: string;
  author?: string;
  rating?: number;
  avatarUrl?: string;
}

function Stars({ rating }: { rating: number }) {
  const n = Math.max(0, Math.min(5, Math.round(rating)));
  return (
    <div className="flex gap-0.5" aria-label={`${n} out of 5 stars`}>
      {Array.from({ length: 5 }, (_, i) => (
        <span key={i} className={`flex h-5 w-5 items-center justify-center text-[11px] ${i < n ? 'bg-[var(--zs-color-accent,#FF3D2E)] text-white' : 'border border-current opacity-30'}`}>
          ★
        </span>
      ))}
    </div>
  );
}

function Author({ item }: { item: TestimonialData }) {
  return (
    <div className="flex items-center gap-3">
      {item.avatarUrl ? <ResponsiveImage sizes="48px" src={item.avatarUrl} alt="" className="h-10 w-10 border-2 border-current object-cover" /> : null}
      <div>
        <p className="text-xs font-extrabold uppercase tracking-widest">{item.author}</p>
        <p className="text-[11px] font-semibold uppercase tracking-widest opacity-50">Verified buyer</p>
      </div>
    </div>
  );
}

export function Testimonials({ settings, blocks, renderBlocks }: SectionComponentProps<TestimonialsSettings>) {
  const items = (blocks ?? []).filter((b) => b.type === 'testimonial').map((b) => b.settings as TestimonialData);
  const [index, setIndex] = useState(0);
  const item = items[Math.min(index, items.length - 1)];
  const spotlight = settings.layout === 'spotlight';

  useEffect(() => {
    if (!spotlight || !settings.autoplay || items.length < 2) return;
    const timer = setInterval(() => setIndex((i) => (i + 1) % items.length), (settings.autoplaySeconds || 5) * 1000);
    return () => clearInterval(timer);
  }, [spotlight, settings.autoplay, settings.autoplaySeconds, items.length]);

  return (
    <section className="px-5 py-16 md:px-10 md:py-24" style={{ backgroundColor: settings.backgroundColor || '#0B0B0C', color: settings.textColor || '#ffffff' }}>
      <div className={`mx-auto ${widthClass(settings.width, 'max-w-7xl')}`}>
        <div className={`mb-10 ${spotlight ? 'text-center' : ''}`}>{renderBlocks?.((b) => b.type === 'heading')}</div>
        {!item ? (
          <p className="text-sm opacity-50">Add a testimonial block</p>
        ) : spotlight ? (
          <div className="mx-auto flex max-w-4xl flex-col items-center gap-8 text-center">
            <Stars rating={item.rating ?? 5} />
            <p className="zs-font-heading uppercase" style={{ fontSize: 'clamp(26px, 3.8cqw, 52px)', lineHeight: 1 }}>
              “{item.quote}”
            </p>
            <Author item={item} />
            {items.length > 1 ? (
              <div className="flex gap-2">
                {items.map((_, i) => (
                  <button key={i} type="button" onClick={() => setIndex(i)} className="py-2" aria-label={`Show testimonial ${i + 1}`}>
                    <span className={`block h-[3px] w-10 ${i === index ? 'bg-current' : 'bg-current opacity-25'}`} />
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : (
          <div className="-mx-5 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-2 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0">
            {items.map((t, i) => (
              <figure key={i} className="flex w-[82%] shrink-0 snap-start flex-col justify-between gap-8 border border-white/15 bg-white/[0.03] p-6 md:w-auto">
                <div className="space-y-5">
                  <Stars rating={t.rating ?? 5} />
                  <blockquote className="text-lg font-bold leading-snug">“{t.quote}”</blockquote>
                </div>
                <Author item={t} />
              </figure>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
