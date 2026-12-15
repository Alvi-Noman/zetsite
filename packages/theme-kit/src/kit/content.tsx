import { useState, type CSSProperties, type ReactNode } from 'react';
import type { SectionComponentProps, SectionSchema, SettingField } from '../types.js';
import { ALIGN_FIELD, WIDTH_FIELD, gapField, widthClass, successMessageField, type ContentAlign, type ContentWidth } from '../layout.js';
import { ICON_MAP } from '../icons.js';
import { ResponsiveImage } from '../ResponsiveImage.js';
import { submitStorefrontForm } from '../api.js';
import { ACCENT, ArrowIcon, CheckIcon, INK, PRIMARY, Stars, TECH_BG, kitStyleField, mix, pad2, pastel, resolveStyle, useRotator, type KitStyle } from './shared.js';

const defaultsOf = (fields: SettingField[]) => Object.fromEntries(fields.filter((f) => f.default !== undefined).map((f) => [f.key, f.default]));

/** Surface (background + text) each style puts its "band" sections on. */
const SURFACE: Record<KitStyle, { bg: string; fg: string }> = {
  minimal: { bg: '#ffffff', fg: '#111111' },
  editorial: { bg: '#F7F3EC', fg: '#1C1917' },
  press: { bg: '#ffffff', fg: '#111111' },
  tech: { bg: TECH_BG, fg: '#ffffff' },
  playful: { bg: '#ffffff', fg: 'var(--zs-color-text,#2A1A10)' },
  clinical: { bg: '#ffffff', fg: 'var(--zs-color-text,#0B1F1D)' },
};

function surfaceStyle(style: KitStyle, bg?: string, fg?: string): CSSProperties {
  return { backgroundColor: bg || SURFACE[style].bg, color: fg || SURFACE[style].fg };
}

// =============================================================================
// Multi-column (features / trust row)

interface ColumnData {
  mediaType?: 'image' | 'icon';
  imageUrl?: string;
  iconName?: string;
  heading?: string;
  text?: string;
  linkUrl?: string;
}

export interface KitColumnsSettings {
  style?: KitStyle;
  columns?: number;
  align?: ContentAlign;
  width?: ContentWidth;
  gap?: number;
  imageShape?: 'circle' | 'square';
  buttonText?: string;
  buttonUrl?: string;
  backgroundColor?: string;
  textColor?: string;
}

function ColumnMedia({ col, style, i, shape }: { col: ColumnData; style: KitStyle; i: number; shape?: string }) {
  if (col.mediaType === 'image' && col.imageUrl) {
    return <ResponsiveImage src={col.imageUrl} alt="" className={`h-16 w-16 object-cover ${shape === 'circle' || style === 'playful' ? 'rounded-full' : 'rounded-xl'}`} />;
  }
  const Icon = col.iconName ? ICON_MAP[col.iconName] : undefined;
  if (style === 'editorial') return <span className="zs-font-heading text-4xl italic leading-none opacity-60">{pad2(i + 1)}</span>;
  if (!Icon) return null;
  const box: Record<KitStyle, { className: string; style?: CSSProperties; size: number; stroke: number }> = {
    minimal: { className: '', size: 22, stroke: 1.5 },
    editorial: { className: '', size: 22, stroke: 1.5 },
    press: { className: 'h-11 w-11 rounded-full text-white', style: { backgroundColor: PRIMARY }, size: 20, stroke: 2 },
    tech: { className: 'h-11 w-11 rounded-xl text-white', style: { background: `linear-gradient(135deg, ${PRIMARY}, ${mix(PRIMARY, 50, ACCENT)})`, boxShadow: `0 8px 24px -6px ${PRIMARY}` }, size: 20, stroke: 2 },
    playful: { className: 'h-14 w-14 rounded-full border-2 bg-white', style: { borderColor: INK }, size: 24, stroke: 2.2 },
    clinical: { className: 'h-12 w-12 rounded-full', style: { backgroundColor: mix(PRIMARY, 12), color: PRIMARY }, size: 22, stroke: 2 },
  };
  const b = box[style];
  return (
    <span className={`flex shrink-0 items-center justify-center ${b.className}`} style={b.style}>
      <Icon size={b.size} strokeWidth={b.stroke} />
    </span>
  );
}

function ColumnCard({ col, style, i, shape }: { col: ColumnData; style: KitStyle; i: number; shape?: string }) {
  const title = <h3 className={style === 'editorial' ? 'zs-font-heading text-2xl leading-tight' : style === 'press' ? 'zs-font-heading text-xl leading-snug' : style === 'minimal' ? 'text-[15px] font-medium' : 'text-lg font-bold leading-snug'}>{col.heading}</h3>;
  const text = col.text ? <p className={`text-sm leading-relaxed ${style === 'tech' ? 'text-white/60' : 'opacity-70'}`}>{col.text}</p> : null;
  const media = <ColumnMedia col={col} style={style} i={i} shape={shape} />;
  const wrap: Record<KitStyle, { className: string; style?: CSSProperties }> = {
    minimal: { className: 'flex h-full items-start gap-4 border-t border-black/10 pt-6' },
    editorial: { className: 'flex h-full flex-col gap-4 border-t border-current/20 pt-6', style: { borderColor: 'color-mix(in srgb, currentColor 20%, transparent)' } },
    press: { className: 'flex h-full flex-col gap-3 md:border-l md:border-neutral-200 md:pl-6' },
    tech: { className: 'flex h-full flex-col gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-6 backdrop-blur transition-colors hover:border-white/25' },
    playful: { className: 'flex h-full flex-col items-center gap-4 rounded-[28px] border-2 p-7 text-center', style: { backgroundColor: pastel(i), borderColor: INK, transform: `rotate(${i % 2 ? 1 : -1}deg)` } },
    clinical: { className: 'flex h-full flex-col items-center gap-3 rounded-2xl bg-white p-7 text-center shadow-[0_10px_30px_-18px_rgba(10,40,40,.35)] ring-1 ring-black/[0.04]' },
  };
  const w = wrap[style];
  return (
    <div className={w.className} style={w.style}>
      {media}
      <div className="space-y-2">
        {title}
        {text}
      </div>
    </div>
  );
}

export function createKitMultiColumn(defaultStyle: KitStyle) {
  const fields: SettingField[] = [
    kitStyleField(defaultStyle),
    { key: 'buttonText', type: 'text', label: 'Button text (optional)', default: '', tab: 'content' },
    { key: 'buttonUrl', type: 'url', label: 'Button link', default: '', tab: 'content' },
    { key: 'columns', type: 'number', label: 'Columns', default: 3, min: 1, max: 6, tab: 'style' },
    {
      key: 'imageShape',
      type: 'select',
      label: 'Image shape',
      default: 'circle',
      tab: 'style',
      display: 'buttons',
      options: [
        { label: 'Circle', value: 'circle' },
        { label: 'Rounded', value: 'square' },
      ],
    },
    { key: 'backgroundColor', type: 'color', label: 'Background', tab: 'style' },
    { key: 'textColor', type: 'color', label: 'Text color', tab: 'style' },
    ALIGN_FIELD,
    WIDTH_FIELD,
    gapField(24),
  ];
  const schema: SectionSchema = {
    type: 'multiColumn',
    label: 'Multi-column',
    allowedBlockTypes: ['heading', 'column'],
    defaultBlocks: [
      { type: 'heading', settings: { text: 'Why choose us', size: 'md' } },
      { type: 'column', settings: {} },
      { type: 'column', settings: {} },
      { type: 'column', settings: {} },
    ],
    fields,
    defaultSettings: defaultsOf(fields),
  };
  function MultiColumn({ settings, blocks, renderBlocks }: SectionComponentProps<KitColumnsSettings>) {
    const style = resolveStyle(settings.style, defaultStyle);
    const columns = (blocks ?? []).filter((b) => b.type === 'column').map((b) => b.settings as ColumnData);
    const hasHeading = (blocks ?? []).some((b) => b.type === 'heading');
    const centred = (settings.align ?? 'center') === 'center' || style === 'playful' || style === 'clinical';
    return (
      <section className="px-5 py-14 md:px-10 md:py-20" style={surfaceStyle(style, settings.backgroundColor, settings.textColor)}>
        <div className={`mx-auto ${widthClass(settings.width, 'max-w-7xl')}`}>
          {hasHeading ? <div className={`mb-10 flex flex-col ${centred ? 'items-center text-center' : 'items-start'}`}>{renderBlocks?.((b) => b.type === 'heading')}</div> : null}
          <div className="grid" style={{ gridTemplateColumns: `repeat(${Math.max(1, settings.columns || 3)}, minmax(0, 1fr))`, gap: settings.gap ?? 24 }}>
            {columns.map((col, i) =>
              col.linkUrl ? (
                <a key={i} href={col.linkUrl} className="block">
                  <ColumnCard col={col} style={style} i={i} shape={settings.imageShape} />
                </a>
              ) : (
                <div key={i}>
                  <ColumnCard col={col} style={style} i={i} shape={settings.imageShape} />
                </div>
              ),
            )}
          </div>
          {settings.buttonText ? (
            <div className={`mt-10 flex ${centred ? 'justify-center' : ''}`}>
              <a href={settings.buttonUrl || '/'} className="inline-flex items-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white" style={{ backgroundColor: PRIMARY }}>
                {settings.buttonText} <ArrowIcon size={14} />
              </a>
            </div>
          ) : null}
        </div>
      </section>
    );
  }
  return { schema, Component: MultiColumn };
}

// =============================================================================
// Testimonials

interface Review {
  quote?: string;
  author?: string;
  rating?: number;
  avatarUrl?: string;
}

export interface KitTestimonialsSettings {
  style?: KitStyle;
  width?: ContentWidth;
  autoplay?: boolean;
  autoplaySeconds?: number;
  backgroundColor?: string;
  textColor?: string;
  summaryRating?: string;
  summaryCount?: string;
}

function Avatar({ r, className = 'h-10 w-10', style }: { r: Review; className?: string; style?: CSSProperties }) {
  return r.avatarUrl ? (
    <ResponsiveImage src={r.avatarUrl} alt="" className={`${className} rounded-full object-cover`} />
  ) : (
    <span className={`${className} flex items-center justify-center rounded-full text-sm font-bold text-white`} style={{ backgroundColor: PRIMARY, ...style }}>
      {(r.author || '?').charAt(0)}
    </span>
  );
}

function Verified({ dark }: { dark?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1 text-[11px] font-semibold ${dark ? 'text-white/50' : 'text-neutral-500'}`}>
      <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full text-white" style={{ backgroundColor: dark ? ACCENT : PRIMARY }}>
        <CheckIcon size={8} />
      </span>
      Verified buyer
    </span>
  );
}

function Rotating({ items, s, render }: { items: Review[]; s: KitTestimonialsSettings; render: (r: Review, index: number, go: (i: number) => void) => ReactNode }) {
  const { index, setIndex } = useRotator(items.length, (s.autoplaySeconds || 6) * 1000, s.autoplay !== false, false);
  return <>{render(items[index], index, setIndex)}</>;
}

function TestimonialsView({ style, items, s }: { style: KitStyle; items: Review[]; s: KitTestimonialsSettings }) {
  if (style === 'minimal' || style === 'editorial') {
    return (
      <Rotating
        items={items}
        s={s}
        render={(r, index, go) => (
          <figure key={index} className="mx-auto max-w-3xl animate-[zs-rise_.6s_ease_both] text-center">
            {style === 'minimal' ? <span className="block text-6xl leading-none opacity-20">“</span> : <Stars rating={r.rating} size={14} color="currentColor" />}
            <blockquote className={style === 'editorial' ? 'zs-font-heading mt-6 italic' : 'mt-2 font-medium tracking-tight'} style={{ fontSize: style === 'editorial' ? 'clamp(24px, 3cqw, 40px)' : 'clamp(20px, 2.2cqw, 30px)', lineHeight: 1.3 }}>
              {style === 'editorial' ? `“${r.quote}”` : r.quote}
            </blockquote>
            <figcaption className={`mt-8 flex items-center justify-center gap-3 ${style === 'editorial' ? 'text-xs uppercase tracking-[0.3em]' : 'text-sm'}`}>
              {style === 'minimal' ? <Avatar r={r} className="h-9 w-9" /> : null}
              {r.author}
            </figcaption>
            {items.length > 1 ? (
              <div className="mt-8 flex items-center justify-center gap-6 text-sm">
                <button type="button" onClick={() => go(index - 1)} aria-label="Previous review" className="opacity-60 hover:opacity-100">
                  <ArrowIcon dir="left" />
                </button>
                <span className="tabular-nums opacity-60">
                  {pad2(index + 1)} / {pad2(items.length)}
                </span>
                <button type="button" onClick={() => go(index + 1)} aria-label="Next review" className="opacity-60 hover:opacity-100">
                  <ArrowIcon />
                </button>
              </div>
            ) : null}
          </figure>
        )}
      />
    );
  }

  const summary = (
    <div className={style === 'clinical' ? 'rounded-3xl p-7' : ''} style={style === 'clinical' ? { backgroundColor: mix(PRIMARY, 8) } : undefined}>
      <div className="flex items-end gap-3">
        <span className="font-extrabold leading-none" style={{ fontSize: 'clamp(48px, 5cqw, 72px)', letterSpacing: '-0.04em' }}>
          {s.summaryRating || '4.9'}
        </span>
        <span className="pb-2">
          <Stars size={18} color={style === 'press' ? PRIMARY : undefined} />
          <span className="mt-1 block text-xs opacity-60">{s.summaryCount || 'Based on 12,400+ reviews'}</span>
        </span>
      </div>
      {style === 'clinical' ? (
        <ul className="mt-6 space-y-2 text-xs">
          {[
            [5, 92],
            [4, 6],
            [3, 1],
            [2, 1],
          ].map(([star, pct]) => (
            <li key={star} className="flex items-center gap-3">
              <span className="w-6 font-semibold">{star}★</span>
              <span className="relative h-2 flex-1 overflow-hidden rounded-full bg-white">
                <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${pct}%`, backgroundColor: PRIMARY }} />
              </span>
              <span className="w-8 text-right opacity-60">{pct}%</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );

  const card = (r: Review, i: number): ReactNode => {
    switch (style) {
      case 'press':
        return (
          <figure key={i} className="flex h-full flex-col border-t-2 border-neutral-900 pt-5">
            <Stars rating={r.rating} size={13} color={PRIMARY} />
            <blockquote className="zs-font-heading mt-3 text-xl leading-snug">“{r.quote}”</blockquote>
            <figcaption className="mt-auto flex items-center gap-3 pt-5 text-sm font-semibold">
              <Avatar r={r} className="h-8 w-8" />
              <span>
                {r.author}
                <span className="block text-[11px] font-medium text-neutral-500">Verified reader</span>
              </span>
            </figcaption>
          </figure>
        );
      case 'tech':
        return (
          <figure key={i} className="flex h-full flex-col gap-5 rounded-2xl border border-white/10 bg-white/[0.04] p-6">
            <Stars rating={r.rating} size={14} color={ACCENT} />
            <blockquote className="text-[15px] leading-relaxed text-white/85">“{r.quote}”</blockquote>
            <figcaption className="mt-auto flex items-center gap-3 text-sm font-semibold text-white">
              <Avatar r={r} className="h-9 w-9" />
              <span>
                {r.author}
                <span className="block">
                  <Verified dark />
                </span>
              </span>
            </figcaption>
          </figure>
        );
      case 'playful':
        return (
          <figure key={i} className="flex h-full flex-col">
            <div className="relative flex-1 rounded-[28px] border-2 p-6" style={{ backgroundColor: pastel(i + 2), borderColor: INK, transform: `rotate(${i % 2 ? 1.2 : -1.2}deg)` }}>
              <Stars rating={r.rating} size={15} color="currentColor" />
              <blockquote className="mt-3 text-lg font-semibold leading-snug">“{r.quote}”</blockquote>
              <span className="absolute -bottom-3 left-10 h-6 w-6 rotate-45 border-b-2 border-r-2" style={{ backgroundColor: pastel(i + 2), borderColor: INK }} />
            </div>
            <figcaption className="mt-6 flex items-center gap-3 pl-6 font-bold">
              <Avatar r={r} className="h-11 w-11 border-2" style={{ borderColor: INK }} />
              {r.author}
            </figcaption>
          </figure>
        );
      default:
        return (
          <figure key={i} className="flex h-full flex-col gap-4 rounded-2xl bg-white p-6 shadow-[0_10px_30px_-18px_rgba(10,40,40,.35)] ring-1 ring-black/[0.04]">
            <div className="flex items-center justify-between">
              <Stars rating={r.rating} size={14} />
              <Verified />
            </div>
            <blockquote className="text-[15px] font-medium leading-relaxed">“{r.quote}”</blockquote>
            <figcaption className="mt-auto flex items-center gap-3 text-sm font-bold">
              <Avatar r={r} className="h-9 w-9" />
              {r.author}
            </figcaption>
          </figure>
        );
    }
  };

  if (style === 'clinical' || style === 'press') {
    return (
      <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,2.4fr)] md:items-start">
        {summary}
        <div className="-mx-5 flex snap-x gap-5 overflow-x-auto px-5 pb-2 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0">
          {items.map((r, i) => (
            <div key={i} className="w-[82%] shrink-0 snap-start md:w-auto">
              {card(r, i)}
            </div>
          ))}
        </div>
      </div>
    );
  }
  return (
    <div className="-mx-5 flex snap-x gap-6 overflow-x-auto px-5 pb-4 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0">
      {items.map((r, i) => (
        <div key={i} className="w-[82%] shrink-0 snap-start md:w-auto">
          {card(r, i)}
        </div>
      ))}
    </div>
  );
}

export function createKitTestimonials(defaultStyle: KitStyle) {
  const fields: SettingField[] = [
    kitStyleField(defaultStyle),
    { key: 'summaryRating', type: 'text', label: 'Overall rating', default: '4.9', tab: 'content', visibleWhen: { key: 'style', in: ['press', 'clinical'] } },
    { key: 'summaryCount', type: 'text', label: 'Rating caption', default: 'Based on 12,400+ reviews', tab: 'content', visibleWhen: { key: 'style', in: ['press', 'clinical'] } },
    { key: 'backgroundColor', type: 'color', label: 'Background', tab: 'style' },
    { key: 'textColor', type: 'color', label: 'Text color', tab: 'style' },
    WIDTH_FIELD,
    { key: 'autoplay', type: 'boolean', label: 'Autoplay (single-quote styles)', default: true, tab: 'advanced' },
    { key: 'autoplaySeconds', type: 'number', label: 'Autoplay interval', default: 6, min: 2, max: 20, unit: 's', tab: 'advanced' },
  ];
  const schema: SectionSchema = {
    type: 'testimonials',
    label: 'Testimonials',
    allowedBlockTypes: ['heading', 'testimonial'],
    defaultBlocks: [
      { type: 'heading', settings: { text: 'What our customers say', size: 'md' } },
      { type: 'testimonial', settings: {} },
    ],
    fields,
    defaultSettings: defaultsOf(fields),
  };
  function Testimonials({ settings, blocks, renderBlocks }: SectionComponentProps<KitTestimonialsSettings>) {
    const style = resolveStyle(settings.style, defaultStyle);
    const items = (blocks ?? []).filter((b) => b.type === 'testimonial').map((b) => b.settings as Review);
    const centred = style !== 'press' && style !== 'clinical';
    const bg = settings.backgroundColor || (style === 'minimal' ? '#F3F1EC' : style === 'playful' ? '#FFF8EC' : SURFACE[style].bg);
    return (
      <section className="px-5 py-16 md:px-10 md:py-24" style={surfaceStyle(style, bg, settings.textColor)}>
        <div className={`mx-auto ${widthClass(settings.width, 'max-w-7xl')}`}>
          <div className={`mb-10 flex flex-col ${centred ? 'items-center text-center' : 'items-start'}`}>{renderBlocks?.((b) => b.type === 'heading')}</div>
          {items.length ? <TestimonialsView style={style} items={items} s={settings} /> : <p className="text-sm opacity-50">Add a testimonial block</p>}
        </div>
      </section>
    );
  }
  return { schema, Component: Testimonials };
}

// =============================================================================
// Newsletter

export interface KitNewsletterSettings {
  style?: KitStyle;
  buttonText?: string;
  backgroundColor?: string;
  textColor?: string;
  align?: ContentAlign;
  successMessage?: string;
  perks?: string;
  socialProof?: string;
}

export function createKitNewsletter(defaultStyle: KitStyle) {
  const fields: SettingField[] = [
    kitStyleField(defaultStyle),
    { key: 'buttonText', type: 'text', label: 'Button text', default: 'Subscribe', tab: 'content' },
    { key: 'socialProof', type: 'text', label: 'Small print', default: 'Join 48,000+ subscribers. Unsubscribe anytime.', tab: 'content' },
    { key: 'perks', type: 'richtext', label: 'Perks (one per line)', default: 'Early access to new launches\nMembers-only offers\nTips & guides', tab: 'content', visibleWhen: { key: 'style', in: ['clinical', 'tech'] } },
    successMessageField('Thanks for subscribing!'),
    { key: 'backgroundColor', type: 'color', label: 'Background', tab: 'style' },
    { key: 'textColor', type: 'color', label: 'Text color', tab: 'style' },
    ALIGN_FIELD,
  ];
  const schema: SectionSchema = {
    type: 'newsletter',
    label: 'Email signup',
    allowedBlockTypes: ['heading', 'text'],
    defaultBlocks: [
      { type: 'heading', settings: { text: 'Join our newsletter', size: 'md' } },
      { type: 'text', settings: { content: 'Get updates on new products and sales' } },
    ],
    fields,
    defaultSettings: defaultsOf(fields),
  };

  function Newsletter({ settings, storeSlug, onFieldChange, renderBlocks }: SectionComponentProps<KitNewsletterSettings>) {
    const style = resolveStyle(settings.style, defaultStyle);
    const [email, setEmail] = useState('');
    const [sent, setSent] = useState(false);
    async function submit(e: React.FormEvent) {
      e.preventDefault();
      if (onFieldChange) return;
      if (await submitStorefrontForm(storeSlug, 'newsletter', { email })) {
        setSent(true);
        setEmail('');
      }
    }
    const perks = (settings.perks || '').split(/\n|<br\s*\/?>|<\/p>|<\/li>/i).map((p) => p.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim()).filter(Boolean);
    const done = <p className="text-sm font-semibold">{settings.successMessage || 'Thanks for subscribing!'}</p>;
    const small = settings.socialProof ? <p className="mt-3 text-xs opacity-60">{settings.socialProof}</p> : null;
    const button = settings.buttonText || 'Subscribe';

    const forms: Record<KitStyle, ReactNode> = {
      minimal: (
        <form onSubmit={submit} className="mx-auto mt-8 flex max-w-md items-center border-b border-current">
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" aria-label="Email address" className="min-w-0 flex-1 bg-transparent py-3 text-sm outline-none placeholder:opacity-50" />
          <button type="submit" className="flex items-center gap-2 py-3 text-sm font-medium" style={{ boxShadow: 'none' }}>
            {button} <ArrowIcon size={14} />
          </button>
        </form>
      ),
      editorial: (
        <form onSubmit={submit} className="mx-auto mt-10 flex max-w-lg flex-col gap-4 sm:flex-row sm:items-end">
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Your email address" aria-label="Email address" className="zs-font-heading min-w-0 flex-1 border-b border-current bg-transparent py-3 text-lg italic outline-none placeholder:opacity-50" />
          <button type="submit" className="border border-current px-8 py-3.5 text-xs uppercase tracking-[0.25em] transition-colors hover:bg-black hover:text-white">
            {button}
          </button>
        </form>
      ),
      press: (
        <form onSubmit={submit} className="mt-6 flex flex-col gap-3 sm:flex-row">
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" aria-label="Email address" className="min-w-0 flex-1 rounded-md border border-neutral-300 px-4 py-3.5 text-sm outline-none focus:border-neutral-900" />
          <button type="submit" className="rounded-md px-7 py-3.5 text-sm font-bold text-white" style={{ backgroundColor: PRIMARY }}>
            {button}
          </button>
        </form>
      ),
      tech: (
        <form onSubmit={submit} className="mt-8 flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/5 p-2 sm:flex-row">
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter your email" aria-label="Email address" className="min-w-0 flex-1 bg-transparent px-4 py-3 text-sm text-white outline-none placeholder:text-white/40" />
          <button type="submit" className="rounded-xl px-6 py-3 text-sm font-semibold text-white" style={{ backgroundColor: PRIMARY, boxShadow: `0 8px 30px -8px ${PRIMARY}` }}>
            {button}
          </button>
        </form>
      ),
      playful: (
        <form onSubmit={submit} className="mx-auto mt-8 flex max-w-lg flex-col gap-3 sm:flex-row">
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="your@email.com" aria-label="Email address" className="min-w-0 flex-1 rounded-full border-2 bg-white px-5 py-3.5 text-base font-semibold outline-none" style={{ borderColor: INK }} />
          <button type="submit" className="zs-btn rounded-full border-2 px-7 py-3.5 text-base font-bold text-white" style={{ backgroundColor: INK, borderColor: INK, ['--zs-btn-shadow' as string]: ACCENT }}>
            {button}
          </button>
        </form>
      ),
      clinical: (
        <form onSubmit={submit} className="flex flex-col gap-3">
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" aria-label="Email address" className="w-full rounded-xl border border-neutral-200 bg-white px-4 py-3.5 text-sm outline-none focus:border-neutral-400" />
          <button type="submit" className="w-full rounded-xl py-3.5 text-sm font-bold text-white" style={{ backgroundColor: PRIMARY }}>
            {button}
          </button>
        </form>
      ),
    };
    const form = sent ? done : forms[style];
    const copy = <div className="space-y-3">{renderBlocks?.()}</div>;

    if (style === 'press') {
      return (
        <section className="px-5 py-16 md:px-10 md:py-20" style={{ backgroundColor: settings.backgroundColor || '#F5F5F4', color: settings.textColor || '#111111' }}>
          <div className="mx-auto max-w-3xl border-t-4 bg-white p-8 shadow-sm md:p-12" style={{ borderColor: PRIMARY }}>
            <p className="mb-3 text-xs font-extrabold uppercase tracking-[0.2em]" style={{ color: PRIMARY }}>
              The newsletter
            </p>
            {copy}
            {form}
            {small}
          </div>
        </section>
      );
    }
    if (style === 'tech') {
      return (
        <section className="px-5 py-16 md:px-10 md:py-24" style={{ backgroundColor: settings.backgroundColor || TECH_BG, color: settings.textColor || '#fff' }}>
          <div className="relative mx-auto max-w-5xl overflow-hidden rounded-[32px] border border-white/10 p-8 md:p-14" style={{ background: `radial-gradient(120% 140% at 0% 0%, ${mix(PRIMARY, 45, TECH_BG)}, ${TECH_BG} 60%)` }}>
            <div className="grid gap-8 md:grid-cols-2 md:items-center">
              <div>
                {copy}
                {perks.length ? (
                  <ul className="mt-5 space-y-2 text-sm text-white/70">
                    {perks.map((p) => (
                      <li key={p} className="flex items-center gap-2">
                        <CheckIcon size={14} /> {p}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
              <div>
                {form}
                {small}
              </div>
            </div>
          </div>
        </section>
      );
    }
    if (style === 'playful') {
      return (
        <section className="px-5 py-16 md:px-10 md:py-24" style={{ backgroundColor: settings.backgroundColor || '#ffffff', color: settings.textColor || INK }}>
          <div className="relative mx-auto max-w-4xl rounded-[40px] border-2 px-6 py-12 text-center shadow-[10px_10px_0_0_currentColor] md:px-14" style={{ backgroundColor: pastel(2), borderColor: INK }}>
            <span className="absolute -top-5 left-1/2 -translate-x-1/2 -rotate-3 rounded-full border-2 bg-white px-4 py-1.5 text-sm font-extrabold" style={{ borderColor: INK }}>
              Psst — free stuff inside
            </span>
            {copy}
            {form}
            {small}
          </div>
        </section>
      );
    }
    if (style === 'clinical') {
      return (
        <section className="px-5 py-16 md:px-10 md:py-20" style={{ backgroundColor: settings.backgroundColor || mix(PRIMARY, 8), color: settings.textColor || INK }}>
          <div className="mx-auto grid max-w-6xl gap-10 md:grid-cols-2 md:items-center">
            <div>
              {copy}
              {perks.length ? (
                <ul className="mt-6 space-y-3">
                  {perks.map((p) => (
                    <li key={p} className="flex items-center gap-3 text-sm font-semibold">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full text-white" style={{ backgroundColor: PRIMARY }}>
                        <CheckIcon size={12} />
                      </span>
                      {p}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
            <div className="rounded-3xl bg-white p-7 shadow-[0_20px_60px_-25px_rgba(10,40,40,.35)] md:p-9">
              <p className="mb-4 inline-block rounded-full px-3 py-1 text-xs font-bold text-white" style={{ backgroundColor: ACCENT }}>
                10% off your first order
              </p>
              {form}
              {small}
            </div>
          </div>
        </section>
      );
    }
    // minimal + editorial: centred, quiet
    return (
      <section className="px-5 py-20 text-center md:px-10 md:py-28" style={{ backgroundColor: settings.backgroundColor || (style === 'editorial' ? '#EDE6DA' : '#ffffff'), color: settings.textColor || SURFACE[style].fg }}>
        <div className="mx-auto max-w-2xl">
          {copy}
          {form}
          {small}
        </div>
      </section>
    );
  }
  return { schema, Component: Newsletter };
}
