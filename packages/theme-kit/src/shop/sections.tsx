import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import { submitStorefrontForm } from '../api.js';
import { Editable } from '../Editable.js';
import { ICON_FIELD_OPTIONS, ICON_MAP } from '../icons.js';
import { successMessageField } from '../layout.js';
import { initialNow } from '../pageData.js';
import { ResponsiveImage } from '../ResponsiveImage.js';
import { faqJsonLd } from '../seo.js';
import type { SectionComponentProps, SectionDefinition, SettingField } from '../types.js';
import { blockChange, DataBlock, defaultsOf, shopColorFields, shopTitleFields, ShopShell, ShopTitle } from './shared.js';

/** Text that sits on the accent colour or a white button. */
const DARK = '#141414';
/** Hairline that works on light and dark sections. */
const RULE = 'color-mix(in srgb, currentColor 16%, transparent)';

export const dataBlock = (type: string, label: string, fields: SettingField[]): SectionDefinition => ({
  schema: { type, label, fields, defaultSettings: defaultsOf(fields) },
  Component: DataBlock,
});

const radiusField = (value = 24): SettingField => ({ key: 'cornerRadius', type: 'number', label: 'Corner radius', default: value, min: 0, max: 48, unit: 'px', tab: 'style' });

// =============================================================================
// Photo tiles: a hero or offer grid made of photo cards

interface TileData {
  size?: 'large' | 'wide' | 'tall' | 'small';
  imageUrl?: string;
  imageStyle?: 'cover' | 'cutout';
  badge?: string;
  heading?: string;
  text?: string;
  buttonText?: string;
  url?: string;
  backgroundColor?: string;
  textColor?: string;
}

export const tileBlock = dataBlock('tile', 'Tile', [
  { key: 'heading', type: 'text', label: 'Heading', default: 'New arrivals', tab: 'content' },
  { key: 'text', type: 'text', label: 'Text', default: '', tab: 'content' },
  { key: 'badge', type: 'text', label: 'Badge', default: '', tab: 'content' },
  { key: 'buttonText', type: 'text', label: 'Button text', default: '', tab: 'content' },
  { key: 'url', type: 'url', label: 'Link', default: '/', tab: 'content' },
  { key: 'imageUrl', type: 'image', label: 'Photo', default: '', tab: 'content' },
  {
    key: 'imageStyle',
    type: 'select',
    label: 'Photo fit',
    default: 'cover',
    tab: 'style',
    display: 'buttons',
    options: [
      { label: 'Fill tile', value: 'cover' },
      { label: 'Cut-out', value: 'cutout' },
    ],
    help: 'Cut-out suits a product on a white background.',
  },
  {
    key: 'size',
    type: 'select',
    label: 'Size (mosaic layout)',
    default: 'small',
    tab: 'style',
    options: [
      { label: 'Large', value: 'large' },
      { label: 'Wide', value: 'wide' },
      { label: 'Tall', value: 'tall' },
      { label: 'Small', value: 'small' },
    ],
  },
  { key: 'backgroundColor', type: 'color', label: 'Background', default: '#F1F2F4', tab: 'style' },
  { key: 'textColor', type: 'color', label: 'Text color', default: '', tab: 'style' },
]);

interface TileGridSettings {
  heading: string;
  text: string;
  layout: 'mosaic' | 'lead' | 'even';
  cornerRadius: number;
  backgroundColor: string;
  textColor: string;
}

const tileGridFields: SettingField[] = [
  ...shopTitleFields(''),
  {
    key: 'layout',
    type: 'select',
    label: 'Layout',
    default: 'even',
    tab: 'style',
    options: [
      { label: 'Equal tiles', value: 'even' },
      { label: 'First tile large, rest beside it', value: 'lead' },
      { label: 'Mosaic (each tile picks its size)', value: 'mosaic' },
    ],
  },
  radiusField(),
  ...shopColorFields(),
];

const MOSAIC_SIZE: Record<string, string> = {
  large: 'col-span-2 row-span-2',
  wide: 'col-span-2',
  tall: 'row-span-2',
  small: '',
};

/** In the "lead" layout the first tile is as tall as everything stacked beside it. */
const LEAD_ROWS = ['', 'md:row-span-1', 'md:row-span-2', 'md:row-span-3'];

const PHOTO_SHADE = 'linear-gradient(to top, rgba(0,0,0,.74), rgba(0,0,0,.3) 45%, rgba(0,0,0,0) 78%)';

function Tile({
  tile,
  big,
  main,
  className,
  radius,
  priority,
  onChange,
}: {
  tile: TileData;
  big: boolean;
  /** The page's main heading. */
  main: boolean;
  className: string;
  radius: number;
  priority: boolean;
  onChange?: (key: string, value: string) => void;
}) {
  const cover = tile.imageStyle !== 'cutout' && !!tile.imageUrl;
  const style: CSSProperties = {
    backgroundColor: tile.backgroundColor || '#F1F2F4',
    color: tile.textColor || (cover ? '#ffffff' : 'var(--zs-color-text)'),
    borderRadius: radius,
  };
  const sizes = big ? '(max-width: 767px) 120vw, 66vw' : '(max-width: 767px) 60vw, 33vw';
  return (
    <a href={tile.url || '/'} className={`relative isolate flex min-w-0 flex-col overflow-hidden ${cover ? 'justify-end' : 'justify-start'} ${big ? 'p-5 md:p-9' : 'p-4 md:p-6'} ${className}`} style={style}>
      {tile.imageUrl && cover ? (
        <>
          <ResponsiveImage src={tile.imageUrl} alt="" priority={priority} sizes={sizes} className="absolute inset-0 -z-10 h-full w-full object-cover" />
          <div className="absolute inset-0 -z-10" style={{ backgroundImage: PHOTO_SHADE }} />
        </>
      ) : null}
      {tile.imageUrl && !cover ? (
        <ResponsiveImage src={tile.imageUrl} alt="" priority={priority} sizes={sizes} className="absolute bottom-0 right-0 -z-10 h-[42%] w-[82%] lg:h-[60%] object-contain object-right-bottom mix-blend-multiply" />
      ) : null}
      {tile.badge ? (
        <Editable as="span" fieldKey="badge" value={tile.badge} onFieldChange={onChange} className="mb-3 self-start rounded-full px-3 py-1 text-[13px] font-bold" style={{ backgroundColor: 'var(--zs-color-accent)', color: DARK }} />
      ) : null}
      <Editable
        as={main ? 'h1' : 'h3'}
        fieldKey="heading"
        value={tile.heading ?? ''}
        onFieldChange={onChange}
        className="leading-[1.04]"
        style={{ fontSize: big ? 'clamp(34px, 5.2cqw, 68px)' : 'clamp(19px, 2cqw, 27px)', textWrap: 'balance', maxWidth: big ? '12em' : undefined }}
      />
      {tile.text ? (
        <Editable as="p" fieldKey="text" value={tile.text} onFieldChange={onChange} className={`mt-2 leading-snug opacity-85 ${big ? 'max-w-xl text-[15px] md:text-lg' : 'text-[13px] md:text-sm'} ${cover ? '' : 'max-w-[26ch]'}`} />
      ) : null}
      {tile.buttonText ? (
        <Editable
          as="span"
          fieldKey="buttonText"
          value={tile.buttonText}
          onFieldChange={onChange}
          className={`zs-btn mt-4 inline-flex items-center self-start font-semibold ${big ? 'h-12 px-7 text-[15px]' : 'h-10 px-4 text-sm md:px-5'}`}
          style={cover ? { backgroundColor: '#ffffff', color: DARK } : { backgroundColor: 'var(--zs-color-primary)', color: '#ffffff' }}
        />
      ) : null}
    </a>
  );
}

function TileGrid({ settings, blocks, onFieldChange, onBlockFieldChange, priority }: SectionComponentProps<TileGridSettings>) {
  const tiles = (blocks ?? []).filter((b) => b.type === 'tile');
  const count = tiles.length;
  const layout = settings.layout ?? 'even';
  const grid = {
    mosaic: 'grid-flow-dense auto-rows-[190px] grid-cols-2 md:auto-rows-[264px] md:grid-cols-4',
    lead: 'grid-cols-2 md:grid-cols-[2.1fr_1fr]',
    even: `grid-cols-2 ${count === 3 ? 'md:grid-cols-3' : count >= 4 ? 'md:grid-cols-4' : ''}`,
  }[layout];

  function tileClass(i: number, size: string) {
    if (layout === 'mosaic') return MOSAIC_SIZE[size] ?? '';
    if (layout === 'even') return `min-h-[230px] md:min-h-[340px] ${count === 3 && i === 2 ? 'max-md:col-span-2' : ''}`;
    if (i === 0) return `col-span-2 min-h-[440px] md:col-span-1 md:min-h-[600px] ${LEAD_ROWS[Math.min(count - 1, 3)] ?? ''}`;
    return `min-h-[230px] ${count === 2 ? 'max-md:col-span-2' : ''}`;
  }

  return (
    <ShopShell settings={settings}>
      {settings.heading || settings.text ? <ShopTitle heading={settings.heading} text={settings.text} onFieldChange={onFieldChange} /> : null}
      {count ? (
        <div className={`grid gap-2.5 md:gap-4 ${grid}`}>
          {tiles.map((b, i) => {
            const tile = b.settings as TileData;
            const first = !!priority && i === 0;
            return (
              <Tile
                key={b.id}
                tile={tile}
                big={layout === 'mosaic' ? tile.size === 'large' : layout === 'lead' && i === 0}
                main={first}
                priority={first}
                className={tileClass(i, tile.size ?? 'small')}
                radius={settings.cornerRadius ?? 24}
                onChange={blockChange(b, onBlockFieldChange)}
              />
            );
          })}
        </div>
      ) : (
        <p className="py-10 text-center text-sm opacity-60">Add a tile to this section</p>
      )}
    </ShopShell>
  );
}

export const tileGridSection: SectionDefinition = {
  schema: {
    type: 'tileGrid',
    label: 'Photo tiles',
    allowedBlockTypes: ['tile'],
    defaultBlocks: [{ type: 'tile' }, { type: 'tile', settings: { heading: 'Best sellers' } }, { type: 'tile', settings: { heading: 'Offers' } }],
    fields: tileGridFields,
    defaultSettings: defaultsOf(tileGridFields),
  },
  Component: TileGrid,
};

// =============================================================================
// Promises: delivery, returns, payment… in one quiet row

interface PromiseData {
  icon?: string;
  heading?: string;
  text?: string;
}

export const promiseBlock = dataBlock('promise', 'Promise', [
  { key: 'icon', type: 'select', label: 'Icon', default: 'truck', tab: 'content', options: ICON_FIELD_OPTIONS },
  { key: 'heading', type: 'text', label: 'Heading', default: 'Fast delivery', tab: 'content' },
  { key: 'text', type: 'text', label: 'Text', default: '', tab: 'content' },
]);

const promiseFields: SettingField[] = shopColorFields();

function Promises({ settings, blocks, onBlockFieldChange }: SectionComponentProps<{ backgroundColor: string; textColor: string }>) {
  const items = (blocks ?? []).filter((b) => b.type === 'promise');
  if (!items.length) return null;
  return (
    <section className="px-4 py-6 md:px-8 md:py-8" style={{ backgroundColor: settings.backgroundColor || undefined, color: settings.textColor || 'var(--zs-color-text)' }}>
      <div className="mx-auto grid max-w-[1320px] grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-4 md:gap-x-8">
        {items.map((b) => {
          const p = b.settings as PromiseData;
          const Icon = p.icon ? ICON_MAP[p.icon] : undefined;
          const change = blockChange(b, onBlockFieldChange);
          return (
            <div key={b.id} className="flex flex-col gap-2.5 md:flex-row md:gap-3.5">
              {Icon ? <Icon size={24} strokeWidth={1.8} className="shrink-0" style={{ color: 'var(--zs-color-primary)' }} /> : null}
              <div>
                <Editable as="p" fieldKey="heading" value={p.heading ?? ''} onFieldChange={change} className="text-[15px] font-semibold leading-snug" />
                {p.text ? <Editable as="p" fieldKey="text" value={p.text} onFieldChange={change} className="mt-0.5 text-[13px] leading-snug opacity-70" /> : null}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export const promisesSection: SectionDefinition = {
  schema: {
    type: 'promises',
    label: 'Delivery & service promises',
    allowedBlockTypes: ['promise'],
    defaultBlocks: [{ type: 'promise' }, { type: 'promise', settings: { icon: 'refresh', heading: 'Easy returns' } }, { type: 'promise', settings: { icon: 'lock', heading: 'Cash on delivery' } }],
    fields: promiseFields,
    defaultSettings: defaultsOf(promiseFields),
  },
  Component: Promises,
};

// =============================================================================
// Deal: one offer with a running clock

interface DealSettings {
  heading: string;
  text: string;
  price: string;
  wasPrice: string;
  endsAt: string;
  endedText: string;
  buttonText: string;
  buttonUrl: string;
  imageUrl: string;
  panelColor: string;
  backgroundColor: string;
  textColor: string;
  cornerRadius: number;
}

const dealFields: SettingField[] = [
  ...shopTitleFields('Deal of the week', 'One product, one price, until the clock runs out.'),
  { key: 'price', type: 'text', label: 'Offer price', default: '৳1,990', tab: 'content' },
  { key: 'wasPrice', type: 'text', label: 'Usual price', default: '', tab: 'content' },
  { key: 'endsAt', type: 'text', label: 'Ends at', default: '', tab: 'content', help: 'For example 2027-01-31 23:59, Bangladesh time. Leave empty to hide the clock.' },
  { key: 'endedText', type: 'text', label: 'Text after it ends', default: 'This offer has ended', tab: 'content' },
  { key: 'buttonText', type: 'text', label: 'Button text', default: 'Get the deal', tab: 'content' },
  { key: 'buttonUrl', type: 'url', label: 'Button link', default: '/', tab: 'content' },
  { key: 'imageUrl', type: 'image', label: 'Photo', default: '', tab: 'content' },
  { key: 'panelColor', type: 'color', label: 'Panel color', default: '#141414', tab: 'style' },
  { key: 'textColor', type: 'color', label: 'Text color', default: '#ffffff', tab: 'style' },
  { key: 'backgroundColor', type: 'color', label: 'Background', default: '', tab: 'style' },
  radiusField(),
];

/** Reads "2027-01-31 23:59" as Bangladesh time, so server and browser agree wherever they run. */
export function dealEnd(value: string | undefined): number | null {
  const raw = (value ?? '').trim().replace(' ', 'T');
  if (!raw) return null;
  const zoned = /(Z|[+-]\d\d:?\d\d)$/.test(raw) && raw.includes('T');
  const time = Date.parse(zoned ? raw : raw.includes('T') ? `${raw}+06:00` : `${raw}T23:59+06:00`);
  return Number.isFinite(time) ? time : null;
}

function Clock({ left }: { left: number }) {
  const seconds = Math.max(0, Math.floor(left / 1000));
  const parts = [
    ['days', Math.floor(seconds / 86400)],
    ['hours', Math.floor(seconds / 3600) % 24],
    ['min', Math.floor(seconds / 60) % 60],
    ['sec', seconds % 60],
  ] as const;
  return (
    <div className="mt-7 flex gap-2" role="timer">
      {parts.map(([label, value]) => (
        <div key={label} className="w-[68px] rounded-xl py-2.5 text-center md:w-[78px]" style={{ backgroundColor: 'color-mix(in srgb, currentColor 13%, transparent)' }}>
          <p className="text-2xl font-bold leading-none tabular-nums md:text-3xl">{String(value).padStart(2, '0')}</p>
          <p className="mt-1.5 text-xs opacity-75">{label}</p>
        </div>
      ))}
    </div>
  );
}

function Deal({ settings: s, onFieldChange }: SectionComponentProps<DealSettings>) {
  const end = dealEnd(s.endsAt);
  const [now, setNow] = useState(initialNow);
  useEffect(() => {
    if (end == null) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [end]);
  const ended = end != null && end <= now;
  return (
    <section className="px-4 py-5 md:px-8 md:py-8" style={{ backgroundColor: s.backgroundColor || undefined }}>
      <div className="mx-auto grid max-w-[1320px] overflow-hidden md:grid-cols-2" style={{ color: s.textColor, borderRadius: s.cornerRadius ?? 24 }}>
        <div className="flex flex-col items-start justify-center p-6 md:p-14" style={{ backgroundColor: s.panelColor }}>
          <Editable as="h2" fieldKey="heading" value={s.heading ?? ''} onFieldChange={onFieldChange} className="leading-[1.04]" style={{ fontSize: 'clamp(30px, 4.2cqw, 56px)', textWrap: 'balance' }} />
          <Editable as="p" fieldKey="text" value={s.text ?? ''} onFieldChange={onFieldChange} className="mt-3 max-w-md text-[15px] leading-relaxed opacity-85 md:text-base" />
          {s.price ? (
            <p className="mt-5 text-3xl font-bold tabular-nums md:text-4xl">
              {s.price}
              {s.wasPrice ? <s className="ml-3 text-lg font-normal opacity-65">{s.wasPrice}</s> : null}
            </p>
          ) : null}
          {ended ? <p className="mt-6 text-sm font-medium opacity-85">{s.endedText}</p> : end != null ? <Clock left={end - now} /> : null}
          {s.buttonText && !ended ? (
            <a href={s.buttonUrl || '/'} className="zs-btn mt-7 inline-flex h-12 items-center px-8 text-[15px] font-semibold" style={{ backgroundColor: 'var(--zs-color-accent)', color: DARK }}>
              {s.buttonText}
            </a>
          ) : null}
        </div>
        <div className="relative min-h-[260px] max-md:order-first md:min-h-[480px]">
          <ResponsiveImage src={s.imageUrl || undefined} alt="" sizes="(max-width: 767px) 120vw, 50vw" className="absolute inset-0 h-full w-full object-cover" />
        </div>
      </div>
    </section>
  );
}

export const dealSection: SectionDefinition = {
  schema: { type: 'deal', label: 'Deal with a timer', fields: dealFields, defaultSettings: defaultsOf(dealFields) },
  Component: Deal,
};

// =============================================================================
// Reviews in a grid. Same type and blocks as the one-at-a-time slider it
// replaces, so switching theme keeps a store's reviews.

interface ReviewData {
  quote?: string;
  author?: string;
  rating?: number;
  avatarUrl?: string;
}

const reviewFields: SettingField[] = [{ key: 'cardColor', type: 'color', label: 'Card color', default: '#ffffff', tab: 'style' }, radiusField(), ...shopColorFields()];

function ReviewGrid({ settings, blocks, renderBlocks, onBlockFieldChange }: SectionComponentProps<{ cardColor: string; cornerRadius: number; backgroundColor: string; textColor: string }>) {
  const reviews = (blocks ?? []).filter((b) => b.type === 'testimonial');
  return (
    <ShopShell settings={settings}>
      <div className="mb-6 md:mb-9">{renderBlocks?.((b) => b.type === 'heading')}</div>
      <div className="grid gap-2.5 md:grid-cols-3 md:gap-4">
        {reviews.map((b) => {
          const r = b.settings as ReviewData;
          const rating = Math.max(0, Math.min(5, Math.round(r.rating ?? 5)));
          const change = blockChange(b, onBlockFieldChange);
          return (
            <figure key={b.id} className="flex flex-col p-6 md:p-8" style={{ backgroundColor: settings.cardColor || '#ffffff', borderRadius: settings.cornerRadius ?? 24 }}>
              <p className="text-lg leading-none tracking-[.12em]" style={{ color: 'var(--zs-color-primary)' }} role="img" aria-label={`${rating} out of 5 stars`}>
                {'★'.repeat(rating)}
                <span className="opacity-25">{'★'.repeat(5 - rating)}</span>
              </p>
              <Editable as="blockquote" fieldKey="quote" value={r.quote ?? ''} onFieldChange={change} html multiline className="mb-7 mt-4 text-[17px] leading-relaxed" />
              <figcaption className="mt-auto flex items-center gap-3 text-sm font-semibold">
                {r.avatarUrl ? <ResponsiveImage sizes="40px" src={r.avatarUrl} alt="" className="h-10 w-10 rounded-full object-cover" /> : null}
                <Editable as="span" fieldKey="author" value={r.author ?? ''} onFieldChange={change} />
              </figcaption>
            </figure>
          );
        })}
      </div>
    </ShopShell>
  );
}

export const reviewGridSection: SectionDefinition = {
  schema: {
    type: 'testimonials',
    label: 'Customer reviews',
    allowedBlockTypes: ['heading', 'testimonial'],
    defaultBlocks: [{ type: 'heading', settings: { text: 'What our customers say', size: 'md' } }, { type: 'testimonial' }, { type: 'testimonial' }, { type: 'testimonial' }],
    fields: reviewFields,
    defaultSettings: defaultsOf(reviewFields),
  },
  Component: ReviewGrid,
};

// =============================================================================
// Questions: heading on one side, answers that open without any script on the other

interface QuestionData {
  question?: string;
  answer?: string;
}

const faqFields: SettingField[] = [{ key: 'enableSchema', type: 'boolean', label: 'Show questions in Google results', default: true, tab: 'advanced' }, ...shopColorFields()];

function Questions({ settings, blocks, renderBlocks, onBlockFieldChange }: SectionComponentProps<{ enableSchema: boolean; backgroundColor: string; textColor: string }>) {
  const items = (blocks ?? []).filter((b) => b.type === 'faqItem');
  const schema = settings.enableSchema === false ? null : faqJsonLd(items.map((b) => b.settings as { question: string; answer: string }));
  return (
    <ShopShell settings={settings}>
      {schema ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: schema }} /> : null}
      <div className="grid gap-6 md:grid-cols-[1fr_1.6fr] md:gap-16">
        <div>{renderBlocks?.((b) => b.type === 'heading')}</div>
        <div className="border-t" style={{ borderColor: RULE }}>
          {items.map((b, i) => {
            const q = b.settings as QuestionData;
            const change = blockChange(b, onBlockFieldChange);
            return (
              <details key={b.id} open={i === 0} className="group border-b" style={{ borderColor: RULE }}>
                <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-[17px] font-semibold leading-snug [&::-webkit-details-marker]:hidden">
                  {q.question}
                  <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="shrink-0 group-open:rotate-45" aria-hidden>
                    <path d="M10 4v12M4 10h12" />
                  </svg>
                </summary>
                <Editable as="div" fieldKey="answer" value={q.answer ?? ''} onFieldChange={change} html multiline className="max-w-[62ch] pb-6 text-[15px] leading-relaxed opacity-75" />
              </details>
            );
          })}
        </div>
      </div>
    </ShopShell>
  );
}

export const questionsSection: SectionDefinition = {
  schema: {
    type: 'faq',
    label: 'Questions & answers',
    allowedBlockTypes: ['heading', 'faqItem'],
    defaultBlocks: [{ type: 'heading', settings: { text: 'Questions we get', size: 'md' } }, { type: 'faqItem' }],
    fields: faqFields,
    defaultSettings: defaultsOf(faqFields),
  },
  Component: Questions,
};

// =============================================================================
// Email sign-up in a rounded panel

interface SignupSettings {
  buttonText: string;
  successMessage: string;
  panelColor: string;
  cornerRadius: number;
  backgroundColor: string;
  textColor: string;
}

const signupFields: SettingField[] = [
  { key: 'buttonText', type: 'text', label: 'Button text', default: 'Subscribe', tab: 'content' },
  successMessageField('Thanks, you’re on the list.'),
  { key: 'panelColor', type: 'color', label: 'Panel color', default: '#F1F2F4', tab: 'style' },
  radiusField(),
  ...shopColorFields(),
];

function Signup({ settings: s, storeSlug, onFieldChange, renderBlocks }: SectionComponentProps<SignupSettings>) {
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'idle' | 'sent' | 'failed'>('idle');

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (onFieldChange) return;
    setState((await submitStorefrontForm(storeSlug, 'newsletter', { email })) ? 'sent' : 'failed');
  }

  return (
    <section className="px-4 py-5 md:px-8 md:pb-16 md:pt-8" style={{ backgroundColor: s.backgroundColor || undefined, color: s.textColor || 'var(--zs-color-text)' }}>
      <div className="mx-auto grid max-w-[1320px] gap-6 p-6 md:grid-cols-2 md:items-center md:gap-16 md:p-14" style={{ backgroundColor: s.panelColor, borderRadius: s.cornerRadius ?? 24 }}>
        <div className="space-y-2">{renderBlocks?.()}</div>
        {state === 'sent' ? (
          <p className="text-lg font-semibold">{s.successMessage}</p>
        ) : (
          <form onSubmit={submit}>
            <div className="flex flex-col gap-2 sm:flex-row md:flex-col lg:flex-row">
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-label="Email address"
                placeholder="you@example.com"
                className="zs-btn h-12 w-full min-w-0 shrink-0 border sm:w-auto sm:flex-1 sm:shrink md:w-full md:flex-none lg:w-auto lg:flex-1 border-black/15 bg-white px-5 text-base font-normal text-neutral-900"
                style={{ fontWeight: 400 }}
              />
              <button type="submit" className="zs-btn h-12 shrink-0 px-7 text-[15px] font-semibold" style={{ backgroundColor: 'var(--zs-color-primary)', color: '#ffffff' }}>
                {s.buttonText}
              </button>
            </div>
            {state === 'failed' ? <p className="mt-2 text-sm">That didn’t go through. Please try again.</p> : null}
          </form>
        )}
      </div>
    </section>
  );
}

export const signupSection: SectionDefinition = {
  schema: {
    type: 'newsletter',
    label: 'Email signup',
    allowedBlockTypes: ['heading', 'text'],
    defaultBlocks: [
      { type: 'heading', settings: { text: 'Hear from us first', size: 'md' } },
      { type: 'text', settings: { content: 'New arrivals and offers, now and then.' } },
    ],
    fields: signupFields,
    defaultSettings: defaultsOf(signupFields),
  },
  Component: Signup,
};

// =============================================================================
// Heading block at shop scale. Themes keep their heading block's own settings.

const HEADING_SIZE: Record<string, string> = { sm: 'clamp(19px, 2cqw, 24px)', md: 'clamp(28px, 3.4cqw, 44px)', lg: 'clamp(34px, 5cqw, 64px)' };

export function ShopHeading({ settings, onFieldChange }: SectionComponentProps<{ text: string; size?: string }>) {
  return (
    <Editable
      as="h2"
      fieldKey="text"
      value={settings.text ?? ''}
      onFieldChange={onFieldChange}
      className="block leading-[1.05] text-current"
      style={{ fontSize: HEADING_SIZE[settings.size ?? 'md'] ?? HEADING_SIZE.md, textWrap: 'balance' }}
    />
  );
}

/** Everything above, ready to spread into a theme's registries. */
export const SHOP_SECTIONS = [tileGridSection, promisesSection, dealSection, reviewGridSection, questionsSection, signupSection];
export const SHOP_BLOCKS = [tileBlock, promiseBlock];
