// Gym-specific sections: class timetable, membership plans, coaches, stats
// band and a BMI calculator. Dark by default, with the theme accent.
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import type { SectionComponentProps, SectionSchema, SettingField } from '@zetsite/theme-kit';
import { ResponsiveImage, ICON_MAP, ICON_FIELD_OPTIONS } from '@zetsite/theme-kit';

const BG = '#0B0B0C';
const SURF = '#151517';
const ACCENT = 'var(--zs-color-accent,#FF3D2E)';

const defaultsOf = (fields: SettingField[]) => Object.fromEntries(fields.filter((f) => f.default !== undefined).map((f) => [f.key, f.default]));

/** Data-only blocks: the owning section lays them out. */
function DataBlock(_props: SectionComponentProps) {
  return null;
}

const colorFields = (bg: string): SettingField[] => [
  { key: 'backgroundColor', type: 'color', label: 'Background', default: bg, tab: 'style' },
  { key: 'textColor', type: 'color', label: 'Text color', default: '#ffffff', tab: 'style' },
];

function Shell({ settings, children, className = '' }: { settings: Record<string, unknown>; children: ReactNode; className?: string }) {
  return (
    <section className={`px-5 py-16 md:px-10 md:py-24 ${className}`} style={{ backgroundColor: (settings.backgroundColor as string) || BG, color: (settings.textColor as string) || '#ffffff' }}>
      <div className="mx-auto max-w-7xl">{children}</div>
    </section>
  );
}

function Title({ eyebrow, heading, text, center }: { eyebrow?: string; heading?: string; text?: string; center?: boolean }) {
  return (
    <div className={`mb-10 md:mb-14 ${center ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl'}`}>
      {eyebrow ? (
        <p className={`mb-4 flex items-center gap-3 text-xs font-extrabold uppercase tracking-[0.3em] ${center ? 'justify-center' : ''}`} style={{ color: ACCENT }}>
          <span className="h-0.5 w-8" style={{ backgroundColor: ACCENT }} />
          {eyebrow}
        </p>
      ) : null}
      {heading ? (
        <h2 className="uppercase leading-[0.9]" style={{ fontSize: 'clamp(36px, 5.5cqw, 76px)' }}>
          {heading}
        </h2>
      ) : null}
      {text ? <p className="mt-4 text-sm leading-relaxed opacity-60 md:text-base">{text}</p> : null}
    </div>
  );
}

const titleFields = (eyebrow: string, heading: string, text: string): SettingField[] => [
  { key: 'eyebrow', type: 'text', label: 'Label above heading', default: eyebrow, tab: 'content' },
  { key: 'heading', type: 'text', label: 'Heading', default: heading, tab: 'content' },
  { key: 'text', type: 'text', label: 'Intro text', default: text, tab: 'content' },
];

// =============================================================================
// Class schedule

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

interface ClassSlot {
  day?: string;
  time?: string;
  name?: string;
  coach?: string;
  duration?: string;
  intensity?: 'low' | 'medium' | 'high';
}

export const classSlotSchema: SectionSchema = {
  type: 'classSlot',
  label: 'Class',
  fields: [
    { key: 'day', type: 'select', label: 'Day', default: 'Mon', tab: 'content', options: DAYS.map((d) => ({ label: d, value: d })) },
    { key: 'time', type: 'text', label: 'Start time', default: '07:00', tab: 'content' },
    { key: 'name', type: 'text', label: 'Class name', default: 'HIIT Burn', tab: 'content' },
    { key: 'coach', type: 'text', label: 'Coach', default: 'Coach Rafi', tab: 'content' },
    { key: 'duration', type: 'text', label: 'Duration', default: '45 min', tab: 'content' },
    {
      key: 'intensity',
      type: 'select',
      label: 'Intensity',
      default: 'high',
      tab: 'content',
      display: 'buttons',
      options: [
        { label: 'Low', value: 'low' },
        { label: 'Medium', value: 'medium' },
        { label: 'High', value: 'high' },
      ],
    },
  ],
  defaultSettings: { day: 'Mon', time: '07:00', name: 'HIIT Burn', coach: 'Coach Rafi', duration: '45 min', intensity: 'high' },
};
export const ClassSlot = DataBlock;

const classScheduleFields: SettingField[] = [
  ...titleFields('Timetable', 'Class schedule', 'Over 60 coached classes a week. Book your spot in the app or at the front desk.'),
  { key: 'buttonText', type: 'text', label: 'Button text', default: 'Book a class', tab: 'content' },
  { key: 'buttonUrl', type: 'url', label: 'Button link', default: '/', tab: 'content' },
  ...colorFields(BG),
];

export const classScheduleSchema: SectionSchema = {
  type: 'classSchedule',
  label: 'Class schedule',
  allowedBlockTypes: ['classSlot'],
  defaultBlocks: [
    { type: 'classSlot', settings: { day: 'Mon', time: '06:30', name: 'Strength Foundations', coach: 'Coach Rafi', duration: '60 min', intensity: 'medium' } },
    { type: 'classSlot', settings: { day: 'Mon', time: '18:00', name: 'HIIT Burn', coach: 'Coach Nusrat', duration: '45 min', intensity: 'high' } },
    { type: 'classSlot', settings: { day: 'Tue', time: '07:00', name: 'Mobility Flow', coach: 'Coach Tania', duration: '45 min', intensity: 'low' } },
  ],
  fields: classScheduleFields,
  defaultSettings: defaultsOf(classScheduleFields),
};

const INTENSITY: Record<string, { label: string; bars: number }> = {
  low: { label: 'Low', bars: 1 },
  medium: { label: 'Medium', bars: 2 },
  high: { label: 'High', bars: 3 },
};

function Intensity({ level }: { level?: string }) {
  const n = INTENSITY[level ?? 'medium']?.bars ?? 2;
  return (
    <span className="inline-flex items-end gap-0.5" title={`${INTENSITY[level ?? 'medium']?.label ?? ''} intensity`}>
      {[1, 2, 3].map((i) => (
        <span key={i} className="w-1.5" style={{ height: 6 + i * 4, backgroundColor: i <= n ? ACCENT : 'rgba(255,255,255,.18)' }} />
      ))}
    </span>
  );
}

export function ClassSchedule({ settings, blocks }: SectionComponentProps<Record<string, string>>) {
  const slots = (blocks ?? []).filter((b) => b.type === 'classSlot').map((b) => b.settings as ClassSlot);
  const days = DAYS.filter((d) => slots.some((s) => s.day === d));
  const [day, setDay] = useState(days[0] ?? 'Mon');
  const active = days.includes(day) ? day : days[0];
  const list = slots.filter((s) => s.day === active).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? ''));
  return (
    <Shell settings={settings}>
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
        <Title eyebrow={settings.eyebrow} heading={settings.heading} text={settings.text} />
        {settings.buttonText ? (
          <a href={settings.buttonUrl || '/'} className="mb-10 inline-flex self-start px-7 py-4 text-sm font-extrabold uppercase tracking-[0.12em] text-white md:mb-14 md:self-auto" style={{ backgroundColor: ACCENT }}>
            {settings.buttonText}
          </a>
        ) : null}
      </div>
      <div className="-mx-5 mb-6 flex gap-2 overflow-x-auto px-5 md:mx-0 md:px-0" role="tablist">
        {days.map((d) => (
          <button
            key={d}
            type="button"
            role="tab"
            aria-selected={d === active}
            onClick={() => setDay(d)}
            className="min-w-[64px] shrink-0 border px-4 py-3 text-sm font-extrabold uppercase tracking-widest transition-colors"
            style={d === active ? { backgroundColor: ACCENT, borderColor: 'transparent', color: '#fff' } : { borderColor: 'rgba(255,255,255,.15)' }}
          >
            {d}
          </button>
        ))}
      </div>
      <div className="divide-y divide-white/10 border-y border-white/10">
        {list.length === 0 ? <p className="py-10 text-center text-sm opacity-50">Add classes in the section settings</p> : null}
        {list.map((s, i) => (
          <div key={i} className="grid grid-cols-[72px_1fr_auto] items-center gap-4 py-5 md:grid-cols-[120px_1.4fr_1fr_120px_100px] md:gap-6">
            <span className="text-2xl font-extrabold tabular-nums md:text-3xl" style={{ fontFamily: 'var(--zs-font-heading)' }}>
              {s.time}
            </span>
            <div>
              <p className="text-lg font-extrabold uppercase tracking-wide md:text-xl">{s.name}</p>
              <p className="mt-0.5 text-xs uppercase tracking-widest opacity-50 md:hidden">
                {s.coach} · {s.duration}
              </p>
            </div>
            <span className="hidden text-sm uppercase tracking-widest opacity-60 md:block">{s.coach}</span>
            <span className="hidden text-sm uppercase tracking-widest opacity-60 md:block">{s.duration}</span>
            <span className="justify-self-end">
              <Intensity level={s.intensity} />
            </span>
          </div>
        ))}
      </div>
    </Shell>
  );
}

// =============================================================================
// Membership plans

interface Plan {
  name?: string;
  price?: string;
  period?: string;
  description?: string;
  features?: string;
  highlighted?: boolean;
  badge?: string;
  buttonText?: string;
  buttonUrl?: string;
}

export const membershipPlanSchema: SectionSchema = {
  type: 'membershipPlan',
  label: 'Plan',
  fields: [
    { key: 'name', type: 'text', label: 'Plan name', default: 'Standard', tab: 'content' },
    { key: 'price', type: 'text', label: 'Monthly price', default: '৳3,500', tab: 'content' },
    { key: 'period', type: 'text', label: 'Period label', default: '/month', tab: 'content' },
    { key: 'description', type: 'text', label: 'Short description', default: 'Everything you need to train consistently.', tab: 'content' },
    { key: 'features', type: 'richtext', label: 'Features (one per line)', default: 'Unlimited gym access\nAll group classes\nLocker & towel service', tab: 'content' },
    { key: 'badge', type: 'text', label: 'Badge', default: '', tab: 'content' },
    { key: 'highlighted', type: 'boolean', label: 'Highlight this plan', default: false, tab: 'content' },
    { key: 'buttonText', type: 'text', label: 'Button text', default: 'Join now', tab: 'content' },
    { key: 'buttonUrl', type: 'url', label: 'Button link', default: '/', tab: 'content' },
  ],
  defaultSettings: { name: 'Standard', price: '৳3,500', period: '/month', features: 'Unlimited gym access\nAll group classes', buttonText: 'Join now', buttonUrl: '/' },
};
export const MembershipPlan = DataBlock;

const plansFields: SettingField[] = [
  ...titleFields('Memberships', 'Pick your plan', 'No joining fee this month. Freeze or cancel any time with 30 days’ notice.'),
  { key: 'yearlyDiscount', type: 'number', label: 'Yearly discount (%)', default: 20, min: 0, max: 60, unit: '%', tab: 'content', help: 'Set to 0 to hide the monthly / yearly switch.' },
  { key: 'footnote', type: 'text', label: 'Small print', default: 'All plans include a free body-composition scan and coached onboarding.', tab: 'content' },
  ...colorFields(SURF),
];

export const membershipPlansSchema: SectionSchema = {
  type: 'membershipPlans',
  label: 'Membership plans',
  allowedBlockTypes: ['membershipPlan'],
  defaultBlocks: [
    { type: 'membershipPlan', settings: { name: 'Basic', price: '৳2,500', period: '/month', description: 'Gym floor access, your schedule.', features: 'Gym floor access\nOpen 5am – 11pm\nFree fitness assessment', buttonText: 'Choose Basic' } },
    { type: 'membershipPlan', settings: { name: 'Pro', price: '৳4,000', period: '/month', description: 'Our most popular all-access plan.', features: 'Everything in Basic\nUnlimited group classes\nRecovery zone & sauna\n1 PT session per month', highlighted: true, badge: 'Most popular', buttonText: 'Choose Pro' } },
    { type: 'membershipPlan', settings: { name: 'Elite', price: '৳7,500', period: '/month', description: 'Coached, programmed, accountable.', features: 'Everything in Pro\n8 PT sessions per month\nCustom nutrition plan\nGuest passes', buttonText: 'Choose Elite' } },
  ],
  fields: plansFields,
  defaultSettings: defaultsOf(plansFields),
};

function splitLines(v?: string): string[] {
  return (v ?? '')
    .split(/\n|<br\s*\/?>|<\/p>|<\/li>/i)
    .map((x) => x.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim())
    .filter(Boolean);
}

/** Applies a percentage discount to a price string like "৳3,500", keeping its currency and formatting. */
function discounted(price: string, pct: number): string {
  const match = price.match(/[\d,.]+/);
  if (!match) return price;
  const n = Number(match[0].replace(/,/g, ''));
  if (!Number.isFinite(n)) return price;
  const v = Math.round(n * (1 - pct / 100));
  return price.replace(match[0], v.toLocaleString('en-US'));
}

export function MembershipPlans({ settings, blocks }: SectionComponentProps<Record<string, string | number>>) {
  const plans = (blocks ?? []).filter((b) => b.type === 'membershipPlan').map((b) => b.settings as Plan);
  const pct = Number(settings.yearlyDiscount) || 0;
  const [yearly, setYearly] = useState(false);
  return (
    <Shell settings={settings as Record<string, unknown>}>
      <Title eyebrow={settings.eyebrow as string} heading={settings.heading as string} text={settings.text as string} center />
      {pct > 0 ? (
        <div className="mb-10 flex justify-center">
          <div className="inline-flex border border-white/15 p-1" role="group" aria-label="Billing period">
            {[false, true].map((y) => (
              <button
                key={String(y)}
                type="button"
                aria-pressed={yearly === y}
                onClick={() => setYearly(y)}
                className="px-5 py-2.5 text-xs font-extrabold uppercase tracking-widest transition-colors"
                style={yearly === y ? { backgroundColor: '#fff', color: BG } : undefined}
              >
                {y ? `Yearly · save ${pct}%` : 'Monthly'}
              </button>
            ))}
          </div>
        </div>
      ) : null}
      <div className="grid gap-5 md:grid-cols-3 md:items-stretch">
        {plans.map((p, i) => (
          <div
            key={i}
            className={`relative flex flex-col border p-7 md:p-9 ${p.highlighted ? 'md:-my-4' : ''}`}
            style={p.highlighted ? { backgroundColor: ACCENT, borderColor: 'transparent', color: '#fff' } : { borderColor: 'rgba(255,255,255,.12)', backgroundColor: 'rgba(255,255,255,.02)' }}
          >
            {p.badge ? <span className="absolute -top-3 left-7 bg-white px-3 py-1 text-[11px] font-extrabold uppercase tracking-widest" style={{ color: BG }}>{p.badge}</span> : null}
            <p className="text-sm font-extrabold uppercase tracking-[0.25em]">{p.name}</p>
            <p className="mt-6 flex items-end gap-1">
              <span className="leading-none" style={{ fontFamily: 'var(--zs-font-heading)', fontSize: 'clamp(44px, 4.6cqw, 64px)', fontWeight: 800 }}>
                {yearly && p.price ? discounted(p.price, pct) : p.price}
              </span>
              <span className="pb-1.5 text-sm opacity-70">{p.period}</span>
            </p>
            {p.description ? <p className="mt-3 text-sm opacity-75">{p.description}</p> : null}
            <ul className="mt-7 flex-1 space-y-3 border-t pt-7 text-sm" style={{ borderColor: p.highlighted ? 'rgba(255,255,255,.3)' : 'rgba(255,255,255,.1)' }}>
              {splitLines(p.features).map((f) => (
                <li key={f} className="flex items-start gap-3">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" className="mt-0.5 shrink-0" style={p.highlighted ? undefined : { color: ACCENT }} aria-hidden>
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                  {f}
                </li>
              ))}
            </ul>
            <a
              href={p.buttonUrl || '/'}
              className="mt-8 block px-6 py-4 text-center text-sm font-extrabold uppercase tracking-[0.12em]"
              style={p.highlighted ? { backgroundColor: '#fff', color: BG } : { backgroundColor: 'transparent', border: '2px solid rgba(255,255,255,.85)' }}
            >
              {p.buttonText || 'Join now'}
            </a>
          </div>
        ))}
      </div>
      {settings.footnote ? <p className="mt-10 text-center text-xs uppercase tracking-widest opacity-50">{settings.footnote}</p> : null}
    </Shell>
  );
}

// =============================================================================
// Trainers

interface TrainerData {
  imageUrl?: string;
  name?: string;
  role?: string;
  specialties?: string;
  instagramUrl?: string;
}

export const trainerSchema: SectionSchema = {
  type: 'trainer',
  label: 'Coach',
  fields: [
    { key: 'imageUrl', type: 'image', label: 'Photo', default: '', tab: 'content' },
    { key: 'name', type: 'text', label: 'Name', default: 'Coach name', tab: 'content' },
    { key: 'role', type: 'text', label: 'Role', default: 'Head coach', tab: 'content' },
    { key: 'specialties', type: 'text', label: 'Specialties (comma separated)', default: 'Strength, Powerlifting', tab: 'content' },
    { key: 'instagramUrl', type: 'url', label: 'Instagram link', default: '', tab: 'content' },
  ],
  defaultSettings: { imageUrl: '', name: 'Coach name', role: 'Head coach', specialties: 'Strength, Powerlifting', instagramUrl: '' },
};
export const Trainer = DataBlock;

const trainersFields: SettingField[] = [...titleFields('The team', 'Meet your coaches', 'Certified, experienced and obsessed with your progress.'), ...colorFields(BG)];

export const trainersSchema: SectionSchema = {
  type: 'trainers',
  label: 'Coaches',
  allowedBlockTypes: ['trainer'],
  defaultBlocks: [
    { type: 'trainer', settings: { name: 'Rafi Ahmed', role: 'Head coach', specialties: 'Strength, Powerlifting' } },
    { type: 'trainer', settings: { name: 'Nusrat Jahan', role: 'HIIT coach', specialties: 'Conditioning, Fat loss' } },
  ],
  fields: trainersFields,
  defaultSettings: defaultsOf(trainersFields),
};

export function Trainers({ settings, blocks }: SectionComponentProps<Record<string, string>>) {
  const coaches = (blocks ?? []).filter((b) => b.type === 'trainer').map((b) => b.settings as TrainerData);
  return (
    <Shell settings={settings}>
      <Title eyebrow={settings.eyebrow} heading={settings.heading} text={settings.text} />
      <div className="-mx-5 flex snap-x gap-4 overflow-x-auto px-5 pb-2 md:mx-0 md:grid md:grid-cols-4 md:gap-5 md:overflow-visible md:px-0">
        {coaches.map((c, i) => (
          <article key={i} className="group w-[72%] shrink-0 snap-start md:w-auto">
            <div className="relative aspect-[3/4] overflow-hidden" style={{ backgroundColor: SURF }}>
              {c.imageUrl ? (
                <ResponsiveImage src={c.imageUrl} alt={c.name ?? ''} className="h-full w-full object-cover grayscale transition-[filter,transform] duration-500 group-hover:scale-105 group-hover:grayscale-0" />
              ) : null}
              <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/80 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 flex flex-wrap gap-1.5 p-4">
                {(c.specialties ?? '')
                  .split(',')
                  .map((x) => x.trim())
                  .filter(Boolean)
                  .map((tag) => (
                    <span key={tag} className="bg-white/10 px-2 py-1 text-[10px] font-bold uppercase tracking-widest text-white backdrop-blur">
                      {tag}
                    </span>
                  ))}
              </div>
              <span className="absolute left-0 top-0 h-1 w-0 transition-all duration-500 group-hover:w-full" style={{ backgroundColor: ACCENT }} />
            </div>
            <div className="mt-4 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-xl font-extrabold uppercase tracking-wide">{c.name}</h3>
                <p className="mt-1 text-xs font-bold uppercase tracking-[0.2em]" style={{ color: ACCENT }}>
                  {c.role}
                </p>
              </div>
              {c.instagramUrl ? (
                <a href={c.instagramUrl} aria-label={`${c.name} on Instagram`} className="flex h-9 w-9 shrink-0 items-center justify-center border border-white/20 transition-colors hover:border-white">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
                    <rect x="3" y="3" width="18" height="18" rx="5" />
                    <circle cx="12" cy="12" r="4" />
                    <circle cx="17.5" cy="6.5" r="1" fill="currentColor" />
                  </svg>
                </a>
              ) : null}
            </div>
          </article>
        ))}
      </div>
    </Shell>
  );
}

// =============================================================================
// Stats band

interface StatData {
  value?: string;
  label?: string;
  iconName?: string;
}

export const statSchema: SectionSchema = {
  type: 'stat',
  label: 'Stat',
  fields: [
    { key: 'value', type: 'text', label: 'Number', default: '1,200+', tab: 'content', help: 'Digits animate up when the section scrolls into view.' },
    { key: 'label', type: 'text', label: 'Label', default: 'Active members', tab: 'content' },
    { key: 'iconName', type: 'select', label: 'Icon', default: '', tab: 'content', options: ICON_FIELD_OPTIONS },
  ],
  defaultSettings: { value: '1,200+', label: 'Active members', iconName: '' },
};
export const Stat = DataBlock;

const statsFields: SettingField[] = [
  {
    key: 'variant',
    type: 'select',
    label: 'Look',
    default: 'accent',
    tab: 'style',
    display: 'buttons',
    options: [
      { label: 'Accent band', value: 'accent' },
      { label: 'Dark', value: 'dark' },
    ],
  },
  ...colorFields(BG),
];

export const statsBandSchema: SectionSchema = {
  type: 'statsBand',
  label: 'Stats band',
  allowedBlockTypes: ['stat'],
  defaultBlocks: [
    { type: 'stat', settings: { value: '1,200+', label: 'Active members' } },
    { type: 'stat', settings: { value: '60+', label: 'Classes a week' } },
    { type: 'stat', settings: { value: '15', label: 'Certified coaches' } },
    { type: 'stat', settings: { value: '98%', label: 'Would recommend' } },
  ],
  fields: statsFields,
  defaultSettings: defaultsOf(statsFields),
};

/** Counts the numeric part of `value` up from zero the first time it scrolls into view. */
function CountUp({ value }: { value: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const match = value.match(/[\d,.]+/);
  const target = match ? Number(match[0].replace(/,/g, '')) : NaN;
  const [shown, setShown] = useState(value);
  useEffect(() => {
    const el = ref.current;
    if (!el || !match || !Number.isFinite(target) || typeof IntersectionObserver === 'undefined') return;
    let raf = 0;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (t: number) => {
        const p = Math.min(1, (t - start) / 1400);
        const eased = 1 - Math.pow(1 - p, 3);
        const n = Math.round(target * eased);
        setShown(value.replace(match[0], n.toLocaleString('en-US')));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);
  return <span ref={ref}>{shown}</span>;
}

export function StatsBand({ settings, blocks }: SectionComponentProps<Record<string, string>>) {
  const stats = (blocks ?? []).filter((b) => b.type === 'stat').map((b) => b.settings as StatData);
  const accent = settings.variant !== 'dark';
  const style: CSSProperties = accent ? { backgroundColor: ACCENT, color: '#fff' } : { backgroundColor: settings.backgroundColor || BG, color: settings.textColor || '#fff' };
  return (
    <section className="px-5 py-12 md:px-10 md:py-16" style={style}>
      <div className="mx-auto grid max-w-7xl grid-cols-2 gap-y-10 md:grid-cols-4">
        {stats.map((s, i) => {
          const Icon = s.iconName ? ICON_MAP[s.iconName] : undefined;
          return (
            <div key={i} className={`px-4 text-center ${i % 4 !== 0 ? 'md:border-l' : ''} ${i % 2 === 1 ? 'border-l md:border-l' : ''}`} style={{ borderColor: 'rgba(255,255,255,.25)' }}>
              {Icon ? <Icon className="mx-auto mb-3 opacity-80" size={26} /> : null}
              <p className="leading-none" style={{ fontFamily: 'var(--zs-font-heading)', fontSize: 'clamp(44px, 6cqw, 88px)', fontWeight: 800 }}>
                <CountUp value={s.value ?? ''} />
              </p>
              <p className="mt-3 text-xs font-extrabold uppercase tracking-[0.25em] opacity-80">{s.label}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// =============================================================================
// BMI calculator

const bmiFields: SettingField[] = [
  ...titleFields('Know your numbers', 'BMI calculator', 'A quick starting point. Your coach will do a full body-composition scan on day one.'),
  { key: 'imageUrl', type: 'image', label: 'Side image', default: '', tab: 'content' },
  { key: 'buttonText', type: 'text', label: 'Result button text', default: 'Get a free plan', tab: 'content' },
  { key: 'buttonUrl', type: 'url', label: 'Result button link', default: '/', tab: 'content' },
  ...colorFields(SURF),
];

export const bmiCalculatorSchema: SectionSchema = {
  type: 'bmiCalculator',
  label: 'BMI calculator',
  fields: bmiFields,
  defaultSettings: defaultsOf(bmiFields),
};

const BMI_BANDS = [
  { max: 18.5, label: 'Underweight', color: '#60A5FA' },
  { max: 25, label: 'Healthy', color: '#34D399' },
  { max: 30, label: 'Overweight', color: '#FBBF24' },
  { max: Infinity, label: 'Obese', color: '#F87171' },
];

export function BmiCalculator({ settings }: SectionComponentProps<Record<string, string>>) {
  const [height, setHeight] = useState('175');
  const [weight, setWeight] = useState('75');
  const bmi = useMemo(() => {
    const h = Number(height) / 100;
    const w = Number(weight);
    return h > 0.5 && w > 10 ? w / (h * h) : null;
  }, [height, weight]);
  const band = bmi ? BMI_BANDS.find((b) => bmi < b.max) : null;
  // Position on a 15–40 scale for the marker.
  const pos = bmi ? Math.min(100, Math.max(0, ((bmi - 15) / 25) * 100)) : 0;
  const input = 'w-full border border-white/15 bg-transparent px-4 py-4 text-2xl font-extrabold tabular-nums outline-none focus:border-white/60';
  return (
    <Shell settings={settings}>
      <div className={`grid gap-10 ${settings.imageUrl ? 'md:grid-cols-2' : ''} md:items-center`}>
        {settings.imageUrl ? (
          <div className="relative aspect-[4/5] overflow-hidden md:order-2">
            <ResponsiveImage src={settings.imageUrl} alt="" className="h-full w-full object-cover" />
          </div>
        ) : null}
        <div>
          <Title eyebrow={settings.eyebrow} heading={settings.heading} text={settings.text} />
          <form className="grid grid-cols-2 gap-4" onSubmit={(e) => e.preventDefault()}>
            <label className="block">
              <span className="mb-2 block text-xs font-extrabold uppercase tracking-[0.2em] opacity-60">Height (cm)</span>
              <input type="number" inputMode="decimal" min={100} max={250} value={height} onChange={(e) => setHeight(e.target.value)} className={input} />
            </label>
            <label className="block">
              <span className="mb-2 block text-xs font-extrabold uppercase tracking-[0.2em] opacity-60">Weight (kg)</span>
              <input type="number" inputMode="decimal" min={30} max={300} value={weight} onChange={(e) => setWeight(e.target.value)} className={input} />
            </label>
          </form>
          <div className="mt-8 border border-white/10 p-6" aria-live="polite">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-extrabold uppercase tracking-[0.2em] opacity-60">Your BMI</p>
                <p className="mt-1 leading-none" style={{ fontFamily: 'var(--zs-font-heading)', fontSize: 56, fontWeight: 800 }}>
                  {bmi ? bmi.toFixed(1) : '—'}
                </p>
              </div>
              {band ? (
                <span className="px-3 py-1.5 text-xs font-extrabold uppercase tracking-widest" style={{ backgroundColor: band.color, color: BG }}>
                  {band.label}
                </span>
              ) : null}
            </div>
            <div className="relative mt-6">
              <div className="flex h-2 overflow-hidden">
                {BMI_BANDS.map((b, i) => (
                  <span key={b.label} style={{ backgroundColor: b.color, flex: [3.5, 6.5, 5, 10][i] }} />
                ))}
              </div>
              {bmi ? <span className="absolute -top-1.5 h-5 w-1 -translate-x-1/2 bg-white transition-[left] duration-300" style={{ left: `${pos}%` }} /> : null}
              <div className="mt-2 flex justify-between text-[10px] uppercase tracking-widest opacity-50">
                <span>15</span>
                <span>18.5</span>
                <span>25</span>
                <span>30</span>
                <span>40</span>
              </div>
            </div>
            {settings.buttonText ? (
              <a href={settings.buttonUrl || '/'} className="mt-6 inline-flex px-6 py-3.5 text-sm font-extrabold uppercase tracking-[0.12em] text-white" style={{ backgroundColor: ACCENT }}>
                {settings.buttonText}
              </a>
            ) : null}
          </div>
        </div>
      </div>
    </Shell>
  );
}
