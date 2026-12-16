// What's in season, month by month, and how a day's harvest reaches the door.
import { useState } from 'react';
import type { SectionComponentProps, SectionDefinition, SettingField } from '@zetsite/theme-kit';
import { blockChange, dataBlock, defaultsOf, Editable, initialNow, ResponsiveImage, shopColorFields, ShopShell, ShopTitle, shopTitleFields } from '@zetsite/theme-kit';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthOptions = MONTHS.map((label, i) => ({ label, value: String(i + 1) }));

interface SeasonItem {
  name?: string;
  note?: string;
  imageUrl?: string;
  from?: string;
  to?: string;
  url?: string;
}

export const seasonItemBlock = dataBlock('seasonItem', 'Crop', [
  { key: 'name', type: 'text', label: 'Name', default: 'Himsagar mango', tab: 'content' },
  { key: 'note', type: 'text', label: 'Where it comes from', default: '', tab: 'content' },
  { key: 'imageUrl', type: 'image', label: 'Photo', default: '', tab: 'content' },
  { key: 'from', type: 'select', label: 'In season from', default: '5', tab: 'content', options: monthOptions },
  { key: 'to', type: 'select', label: 'Until', default: '8', tab: 'content', options: monthOptions, help: 'Can run past the new year, for example November to February.' },
  { key: 'url', type: 'url', label: 'Link', default: '/', tab: 'content' },
]);

/** This month in Bangladesh (0–11), the same on the server and in every browser. */
const bangladeshMonth = () => new Date(initialNow() + 6 * 3600 * 1000).getUTCMonth();

/** Months after `from` until `month`, going round the year. */
const monthsAfter = (from: number, month: number) => (month - from + 12) % 12;

function seasonOf(item: SeasonItem) {
  const from = (Number(item.from) || 1) - 1;
  const length = monthsAfter(from, (Number(item.to) || 12) - 1) + 1;
  return { from, length, covers: (month: number) => monthsAfter(from, month) < length };
}

function statusText(item: SeasonItem, month: number): string {
  const { from, length } = seasonOf(item);
  if (length === 12) return 'All year';
  const left = length - 1 - monthsAfter(from, month);
  if (left === 0) return 'Last month';
  if (left === length - 1) return 'Just in';
  return `Until ${MONTHS[(from + length - 1) % 12]}`;
}

const calendarFields: SettingField[] = [
  ...shopTitleFields('What’s in season', 'Pick a month to see what the fields are giving.'),
  ...shopColorFields('#EEF4E4'),
];

function SeasonCalendar({ settings, blocks, onFieldChange, onBlockFieldChange }: SectionComponentProps<Record<string, string>>) {
  const [thisMonth] = useState(bangladeshMonth);
  const [month, setMonth] = useState(thisMonth);
  const items = (blocks ?? []).filter((b) => b.type === 'seasonItem');
  const inSeason = items.filter((b) => seasonOf(b.settings as SeasonItem).covers(month));

  return (
    <ShopShell settings={settings}>
      <ShopTitle heading={settings.heading} text={settings.text} onFieldChange={onFieldChange} />
      <div role="tablist" aria-label="Month" className="-mx-4 flex gap-1.5 overflow-x-auto px-4 [scrollbar-width:none] md:mx-0 md:grid md:grid-cols-12 md:px-0">
        {MONTHS.map((name, i) => {
          const count = items.filter((b) => seasonOf(b.settings as SeasonItem).covers(i)).length;
          const selected = i === month;
          return (
            <button
              key={name}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-label={`${name}, ${count} in season`}
              onClick={() => setMonth(i)}
              // On phones the strip starts at this month.
              className={`flex h-[92px] w-[62px] shrink-0 flex-col justify-end rounded-2xl p-2.5 text-left max-md:order-[var(--order)] md:h-[112px] md:w-auto md:p-3`}
              style={{
                ['--order' as string]: monthsAfter(thisMonth, i),
                backgroundColor: selected ? 'var(--zs-color-primary)' : 'rgba(255,255,255,.75)',
                color: selected ? '#ffffff' : undefined,
              }}
            >
              <span className="mb-auto h-2 w-2 rounded-full" style={i === thisMonth ? { backgroundColor: 'var(--zs-color-accent)' } : undefined} />
              <span className="text-xl font-bold leading-none tabular-nums md:text-2xl">{count}</span>
              <span className="mt-1 text-[13px] font-medium">{name.slice(0, 3)}</span>
            </button>
          );
        })}
      </div>
      <p className="mb-4 mt-6 text-[15px] font-semibold">
        {MONTHS[month]}
        {month === thisMonth ? ', right now' : ''}
      </p>
      {inSeason.length ? (
        <div className="grid grid-cols-2 gap-2.5 md:grid-cols-3 md:gap-4 lg:grid-cols-4">
          {inSeason.map((b) => {
            const item = b.settings as SeasonItem;
            const season = seasonOf(item);
            const change = blockChange(b, onBlockFieldChange);
            return (
              <a key={b.id} href={item.url || '/'} className="flex flex-col gap-3 rounded-[20px] bg-white p-3 text-[color:var(--zs-color-text)] sm:flex-row sm:items-center">
                <span className="relative h-24 w-full shrink-0 overflow-hidden rounded-2xl bg-neutral-100 sm:h-[84px] sm:w-[84px]">
                  <ResponsiveImage src={item.imageUrl || undefined} alt="" sizes="(max-width: 639px) 45vw, 84px" className="absolute inset-0 h-full w-full object-cover" />
                </span>
                <span className="min-w-0 flex-1 pb-1 sm:pb-0 sm:pr-2">
                  <Editable as="span" fieldKey="name" value={item.name ?? ''} onFieldChange={change} className="block text-[15px] font-semibold leading-snug" />
                  {item.note ? <Editable as="span" fieldKey="note" value={item.note} onFieldChange={change} className="block text-[13px] opacity-60" /> : null}
                  <span className="mt-2 block text-[13px] font-semibold" style={{ color: 'var(--zs-color-primary)' }}>
                    {statusText(item, month)}
                  </span>
                  <span className="mt-1.5 grid grid-cols-12 gap-[2px]" aria-hidden>
                    {MONTHS.map((name, i) => (
                      <span key={name} className="h-1.5 rounded-full" style={{ backgroundColor: season.covers(i) ? 'var(--zs-color-primary)' : 'rgba(0,0,0,.1)' }} />
                    ))}
                  </span>
                </span>
              </a>
            );
          })}
        </div>
      ) : (
        <p className="rounded-[20px] bg-white/60 px-5 py-10 text-center text-sm">{items.length ? `Nothing listed for ${MONTHS[month]}.` : 'Add a crop to this section'}</p>
      )}
    </ShopShell>
  );
}

export const seasonCalendarSection: SectionDefinition = {
  schema: {
    type: 'seasonCalendar',
    label: 'Season calendar',
    allowedBlockTypes: ['seasonItem'],
    defaultBlocks: [
      { type: 'seasonItem' },
      { type: 'seasonItem', settings: { name: 'Tomato', from: '11', to: '3' } },
      { type: 'seasonItem', settings: { name: 'Banana', from: '1', to: '12' } },
    ],
    fields: calendarFields,
    defaultSettings: defaultsOf(calendarFields),
  },
  Component: SeasonCalendar,
};

// =============================================================================
// Field to door: the hours between picking and delivery

interface Step {
  time?: string;
  heading?: string;
  text?: string;
}

export const harvestStepBlock = dataBlock('harvestStep', 'Step', [
  { key: 'time', type: 'text', label: 'Time', default: '6:00 am', tab: 'content' },
  { key: 'heading', type: 'text', label: 'Heading', default: 'Picked', tab: 'content' },
  { key: 'text', type: 'text', label: 'Text', default: '', tab: 'content' },
]);

const timelineFields: SettingField[] = [
  ...shopTitleFields('From the field to your door', ''),
  { key: 'imageUrl', type: 'image', label: 'Photo', default: '', tab: 'content' },
  { key: 'caption', type: 'text', label: 'Photo caption', default: '', tab: 'content' },
  ...shopColorFields(),
];

function HarvestTimeline({ settings, blocks, onFieldChange, onBlockFieldChange }: SectionComponentProps<Record<string, string>>) {
  const steps = (blocks ?? []).filter((b) => b.type === 'harvestStep');
  return (
    <ShopShell settings={settings}>
      <div className="grid gap-8 md:grid-cols-2 md:items-stretch md:gap-16">
        <figure className="relative min-h-[300px] overflow-hidden rounded-[28px] bg-neutral-100 md:min-h-[560px]">
          <ResponsiveImage src={settings.imageUrl || undefined} alt="" sizes="(max-width: 767px) 130vw, 50vw" className="absolute inset-0 h-full w-full object-cover" />
          {settings.caption ? <figcaption className="absolute bottom-3 left-3 rounded-full bg-white px-3.5 py-1.5 text-[13px] font-medium text-neutral-900">{settings.caption}</figcaption> : null}
        </figure>
        <div className="flex flex-col justify-center">
          <ShopTitle heading={settings.heading} text={settings.text} onFieldChange={onFieldChange} />
          <ol>
            {steps.map((b, i) => {
              const step = b.settings as Step;
              const change = blockChange(b, onBlockFieldChange);
              return (
                <li key={b.id} className="relative grid grid-cols-[92px_1fr] gap-x-7 pb-7 last:pb-0 md:grid-cols-[110px_1fr]">
                  <Editable as="span" fieldKey="time" value={step.time ?? ''} onFieldChange={change} className="pt-px text-right text-[15px] font-bold tabular-nums" style={{ color: 'var(--zs-color-primary)' }} />
                  <span className="absolute left-[106px] top-[7px] h-3 w-3 -translate-x-1/2 rounded-full md:left-[124px]" style={{ backgroundColor: 'var(--zs-color-primary)' }} aria-hidden />
                  {i < steps.length - 1 ? <span className="absolute bottom-[-7px] left-[106px] top-[19px] w-0.5 -translate-x-1/2 md:left-[124px]" style={{ backgroundColor: 'color-mix(in srgb, var(--zs-color-primary) 25%, transparent)' }} aria-hidden /> : null}
                  <div>
                    <Editable as="h3" fieldKey="heading" value={step.heading ?? ''} onFieldChange={change} className="text-lg leading-snug" />
                    {step.text ? <Editable as="p" fieldKey="text" value={step.text} onFieldChange={change} className="mt-1 text-[15px] leading-relaxed opacity-70" /> : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    </ShopShell>
  );
}

export const harvestTimelineSection: SectionDefinition = {
  schema: {
    type: 'harvestTimeline',
    label: 'Field-to-door timeline',
    allowedBlockTypes: ['harvestStep'],
    defaultBlocks: [
      { type: 'harvestStep' },
      { type: 'harvestStep', settings: { time: '10:00 am', heading: 'Packed' } },
      { type: 'harvestStep', settings: { time: 'Next morning', heading: 'At your door' } },
    ],
    fields: timelineFields,
    defaultSettings: defaultsOf(timelineFields),
  },
  Component: HarvestTimeline,
};
