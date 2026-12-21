import { useState, type FormEvent } from 'react';
import { Check, MessageCircle, Phone } from 'lucide-react';
import {
  blockChange,
  createStoreFooter,
  dataBlock,
  defaultsOf,
  Editable,
  ICON_FIELD_OPTIONS,
  ICON_MAP,
  ResponsiveImage,
  settingLines,
  shopTitleFields,
  storeHref,
  type SectionComponentProps,
  type SectionDefinition,
  type SettingField,
  type StoreFooterSettings,
} from '@zetsite/theme-kit';
import { FILL, LINE, phoneDigits, Shell, shortcutHref, TINT, Title, useCollections } from './shared.js';

/**
 * The sections that make a homepage fit one trade: shortcuts (shop by age, by
 * room...), a model finder, tables (size charts, care guides), numbered steps
 * and a "why us" panel. Every theme has all of them; only the starter content
 * differs.
 */

const backgroundField = (value = ''): SettingField => ({ key: 'backgroundColor', type: 'color', label: 'Background', default: value, tab: 'style' });

interface HeadSettings {
  heading: string;
  text: string;
  backgroundColor: string;
}

// =============================================================================
// Shortcuts

interface ShortcutData {
  label?: string;
  text?: string;
  icon?: string;
  imageUrl?: string;
  url?: string;
}

export const shortcutBlock = dataBlock('shortcut', 'Shortcut', [
  { key: 'label', type: 'text', label: 'Name', default: 'নতুন পণ্য', tab: 'content' },
  { key: 'text', type: 'text', label: 'Small text', default: '', tab: 'content' },
  { key: 'url', type: 'url', label: 'Link', default: '', tab: 'content', help: 'Leave empty to open the collection with the same name.' },
  { key: 'imageUrl', type: 'image', label: 'Picture', default: '', tab: 'content' },
  { key: 'icon', type: 'select', label: 'Icon (when there’s no picture)', default: '', tab: 'content', options: ICON_FIELD_OPTIONS },
]);

const shortcutFields: SettingField[] = [...shopTitleFields('পছন্দমতো কিনুন'), { key: 'cornerRadius', type: 'number', label: 'Corner radius', default: 8, min: 0, max: 40, unit: 'px', tab: 'style' }, backgroundField()];

function Shortcuts({ settings: s, blocks, storeSlug, onFieldChange, onBlockFieldChange }: SectionComponentProps<HeadSettings & { cornerRadius: number }>) {
  const items = (blocks ?? []).filter((b) => b.type === 'shortcut');
  const collections = useCollections(storeSlug);
  if (!items.length) return null;
  const pictures = items.some((b) => (b.settings as ShortcutData).imageUrl);
  const columns = items.length % 3 === 0 && items.length !== 12 ? 'md:grid-cols-3' : items.length === 5 ? 'md:grid-cols-5' : 'md:grid-cols-4';
  return (
    <Shell background={s.backgroundColor}>
      <Title heading={s.heading} text={s.text} onFieldChange={onFieldChange} />
      <div className={`grid grid-cols-2 gap-2.5 md:gap-4 ${columns}`}>
        {items.map((b) => {
          const d = b.settings as ShortcutData;
          const change = blockChange(b, onBlockFieldChange);
          const Icon = d.icon ? ICON_MAP[d.icon] : undefined;
          return (
            <a
              key={b.id}
              href={shortcutHref(d.url, d.label ?? '', collections)}
              className={`flex min-w-0 overflow-hidden border bg-white ${pictures ? 'flex-col' : 'items-center gap-3 p-3.5 md:p-5'}`}
              style={{ borderColor: LINE, borderRadius: s.cornerRadius }}
            >
              {pictures ? (
                <span className="relative block w-full bg-neutral-100" style={{ aspectRatio: '4 / 3' }}>
                  {d.imageUrl ? <ResponsiveImage src={d.imageUrl} alt="" sizes="(max-width: 767px) 46vw, 320px" className="absolute inset-0 h-full w-full object-cover" /> : null}
                </span>
              ) : Icon ? (
                <Icon size={24} strokeWidth={1.8} className="shrink-0" style={{ color: 'var(--zs-color-primary)' }} aria-hidden />
              ) : null}
              <span className={`min-w-0 ${pictures ? 'p-3 md:p-4' : ''}`}>
                <Editable as="span" fieldKey="label" value={d.label ?? ''} onFieldChange={change} className="block text-base font-semibold leading-snug md:text-lg" />
                {d.text ? <Editable as="span" fieldKey="text" value={d.text} onFieldChange={change} className="mt-0.5 block text-[14px] leading-snug opacity-75" /> : null}
              </span>
            </a>
          );
        })}
      </div>
    </Shell>
  );
}

export const shortcutsSection: SectionDefinition = {
  schema: {
    type: 'shortcuts',
    label: 'Shop by…',
    allowedBlockTypes: ['shortcut'],
    defaultBlocks: [{ type: 'shortcut' }, { type: 'shortcut', settings: { label: 'অফার' } }, { type: 'shortcut', settings: { label: 'গিফট' } }, { type: 'shortcut', settings: { label: 'বেস্ট সেলার' } }],
    fields: shortcutFields,
    defaultSettings: defaultsOf(shortcutFields),
  },
  Component: Shortcuts,
};

// =============================================================================
// Finder: pick a brand, then a model, and see what fits

interface FinderGroup {
  name?: string;
  options?: string;
}

export const finderGroupBlock = dataBlock('finderGroup', 'Brand', [
  { key: 'name', type: 'text', label: 'Brand', default: 'Samsung', tab: 'content' },
  { key: 'options', type: 'richtext', label: 'Models, one per line', default: 'Galaxy A15\nGalaxy A25', tab: 'content', help: 'Choosing one searches your product names for it.' },
]);

interface FinderSettings extends HeadSettings {
  firstLabel: string;
  secondLabel: string;
  buttonText: string;
}

const finderFields: SettingField[] = [
  ...shopTitleFields('আপনার মডেল খুঁজুন', 'ব্র্যান্ড আর মডেল বেছে নিন, মানানসই পণ্য দেখুন'),
  { key: 'firstLabel', type: 'text', label: 'First list', default: 'ব্র্যান্ড', tab: 'content' },
  { key: 'secondLabel', type: 'text', label: 'Second list', default: 'মডেল', tab: 'content' },
  { key: 'buttonText', type: 'text', label: 'Button text', default: 'পণ্য দেখুন', tab: 'content' },
  backgroundField(),
];

function Finder({ settings: s, blocks, onFieldChange }: SectionComponentProps<FinderSettings>) {
  const groups = (blocks ?? [])
    .filter((b) => b.type === 'finderGroup')
    .map((b) => b.settings as FinderGroup)
    .filter((g) => g.name)
    .map((g) => ({ name: g.name!, options: settingLines(g.options) }));
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  if (!groups.length) return null;
  const options = groups.find((g) => g.name === brand)?.options ?? [];

  function submit(e: FormEvent) {
    e.preventDefault();
    if (onFieldChange || !model) return;
    window.location.href = storeHref(`/search?q=${encodeURIComponent(model)}`);
  }

  const select = 'h-12 w-full min-w-0 rounded-md border border-neutral-400 bg-white px-3 text-base text-neutral-900 disabled:bg-neutral-100 disabled:text-neutral-500';
  return (
    <Shell background={s.backgroundColor || TINT}>
      <div className="grid items-end gap-5 md:grid-cols-[1fr_1.7fr] md:gap-10">
        <div>
          <Editable as="h2" fieldKey="heading" value={s.heading} onFieldChange={onFieldChange} className="text-[21px] leading-[1.35] md:text-[28px]" />
          <Editable as="p" fieldKey="text" value={s.text} onFieldChange={onFieldChange} className="mt-1 text-[15px] leading-relaxed opacity-75" />
        </div>
        <form onSubmit={submit} className="grid grid-cols-2 gap-2.5 md:grid-cols-[1fr_1fr_auto]">
          <label className="min-w-0 text-[15px] font-medium">
            <span className="mb-1 block">{s.firstLabel}</span>
            <select
              className={select}
              value={brand}
              onChange={(e) => {
                setBrand(e.target.value);
                setModel('');
              }}
            >
              <option value="">বেছে নিন</option>
              {groups.map((g) => (
                <option key={g.name}>{g.name}</option>
              ))}
            </select>
          </label>
          <label className="min-w-0 text-[15px] font-medium">
            <span className="mb-1 block">{s.secondLabel}</span>
            <select className={select} value={model} disabled={!options.length} onChange={(e) => setModel(e.target.value)}>
              <option value="">বেছে নিন</option>
              {options.map((o) => (
                <option key={o}>{o}</option>
              ))}
            </select>
          </label>
          <button type="submit" disabled={!model} className="zs-btn col-span-2 h-12 self-end px-7 text-base font-semibold disabled:opacity-55 md:col-span-1" style={FILL}>
            {s.buttonText}
          </button>
        </form>
      </div>
    </Shell>
  );
}

export const finderSection: SectionDefinition = {
  schema: {
    type: 'finder',
    label: 'Find by model',
    allowedBlockTypes: ['finderGroup'],
    defaultBlocks: [{ type: 'finderGroup' }],
    fields: finderFields,
    defaultSettings: defaultsOf(finderFields),
  },
  Component: Finder,
};

// =============================================================================
// Table: size charts, specifications, care guides, bulk prices

interface TableSettings extends HeadSettings {
  columns: string;
  rows: { cells?: string }[];
  note: string;
}

const tableFields: SettingField[] = [
  ...shopTitleFields('সাইজ চার্ট'),
  { key: 'columns', type: 'text', label: 'Column titles', default: 'সাইজ | বুক | লম্বা', tab: 'content', help: 'Put | between columns.' },
  {
    key: 'rows',
    type: 'repeater',
    label: 'Rows',
    default: [{ cells: 'M | 40" | 28"' }, { cells: 'L | 42" | 29"' }],
    tab: 'content',
    itemFields: [{ key: 'cells', type: 'text', label: 'Row, with | between columns' }],
    itemDefault: { cells: 'XL | 44" | 30"' },
  },
  { key: 'note', type: 'text', label: 'Note under the table', default: '', tab: 'content' },
  backgroundField(),
];

const cellsOf = (line: string | undefined) => (line ?? '').split('|').map((c) => c.trim());

function InfoTable({ settings: s, onFieldChange }: SectionComponentProps<TableSettings>) {
  const columns = cellsOf(s.columns);
  const rows = (s.rows ?? []).map((r) => cellsOf(r.cells)).filter((r) => r.some(Boolean));
  if (!rows.length) return null;
  return (
    <Shell background={s.backgroundColor}>
      <Title heading={s.heading} text={s.text} onFieldChange={onFieldChange} />
      <div className="overflow-x-auto border" style={{ borderColor: LINE, borderRadius: 6 }}>
        <table className="w-full border-collapse bg-white text-left text-[15px]">
          <thead>
            <tr style={FILL}>
              {columns.map((c, i) => (
                <th key={i} scope="col" className="whitespace-nowrap px-3.5 py-2.5 font-semibold md:px-5">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className="border-t" style={{ borderColor: LINE }}>
                {columns.map((_, j) =>
                  j === 0 ? (
                    <th key={j} scope="row" className="px-3.5 py-2.5 font-semibold md:px-5">
                      {row[j]}
                    </th>
                  ) : (
                    <td key={j} className="min-w-[90px] px-3.5 py-2.5 tabular-nums md:px-5">
                      {row[j]}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {s.note ? <Editable as="p" fieldKey="note" value={s.note} onFieldChange={onFieldChange} className="mt-3 text-[15px] leading-relaxed opacity-75" /> : null}
    </Shell>
  );
}

export const infoTableSection: SectionDefinition = {
  schema: { type: 'infoTable', label: 'Table (sizes, details)', fields: tableFields, defaultSettings: defaultsOf(tableFields) },
  Component: InfoTable,
};

// =============================================================================
// Steps: how ordering works

interface StepData {
  heading?: string;
  text?: string;
}

export const stepBlock = dataBlock('step', 'Step', [
  { key: 'heading', type: 'text', label: 'Heading', default: 'অর্ডার করুন', tab: 'content' },
  { key: 'text', type: 'text', label: 'Text', default: '', tab: 'content' },
]);

const stepFields: SettingField[] = [...shopTitleFields('যেভাবে অর্ডার করবেন'), backgroundField()];

const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';

function Steps({ settings: s, blocks, onFieldChange, onBlockFieldChange }: SectionComponentProps<HeadSettings>) {
  const steps = (blocks ?? []).filter((b) => b.type === 'step');
  if (!steps.length) return null;
  return (
    <Shell background={s.backgroundColor || TINT}>
      <Title heading={s.heading} text={s.text} onFieldChange={onFieldChange} />
      <ol className={`grid gap-5 md:gap-8 ${steps.length === 3 ? 'md:grid-cols-3' : 'md:grid-cols-4'}`}>
        {steps.map((b, i) => {
          const d = b.settings as StepData;
          const change = blockChange(b, onBlockFieldChange);
          return (
            <li key={b.id} className="flex gap-3.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg font-bold leading-none" style={FILL}>
                {String(i + 1).replace(/\d/g, (n) => BANGLA_DIGITS[Number(n)])}
              </span>
              <div className="pt-1">
                <Editable as="h3" fieldKey="heading" value={d.heading ?? ''} onFieldChange={change} className="text-[17px] leading-snug" />
                {d.text ? <Editable as="p" fieldKey="text" value={d.text} onFieldChange={change} className="mt-1 text-[15px] leading-relaxed opacity-75" /> : null}
              </div>
            </li>
          );
        })}
      </ol>
    </Shell>
  );
}

export const stepsSection: SectionDefinition = {
  schema: {
    type: 'steps',
    label: 'Order steps',
    allowedBlockTypes: ['step'],
    defaultBlocks: [{ type: 'step', settings: { heading: 'পণ্য বেছে নিন' } }, { type: 'step' }, { type: 'step', settings: { heading: 'পণ্য বুঝে নিন' } }],
    fields: stepFields,
    defaultSettings: defaultsOf(stepFields),
  },
  Component: Steps,
};

// =============================================================================
// Why us: a photo beside a short list of reasons

interface PanelSettings extends HeadSettings {
  imageUrl: string;
  points: string;
  buttonText: string;
  buttonUrl: string;
  imageSide: 'left' | 'right';
  cornerRadius: number;
}

const panelFields: SettingField[] = [
  { key: 'imageUrl', type: 'image', label: 'Picture', default: '', tab: 'content' },
  ...shopTitleFields('কেন আমাদের থেকে কিনবেন'),
  { key: 'points', type: 'richtext', label: 'Reasons, one per line', default: 'পণ্য দেখে টাকা দিন\nসমস্যা হলে বদলে নিন', tab: 'content' },
  { key: 'buttonText', type: 'text', label: 'Button text', default: '', tab: 'content' },
  { key: 'buttonUrl', type: 'url', label: 'Button link', default: '/', tab: 'content' },
  {
    key: 'imageSide',
    type: 'select',
    label: 'Picture on the',
    default: 'left',
    tab: 'style',
    display: 'buttons',
    options: [
      { label: 'Left', value: 'left' },
      { label: 'Right', value: 'right' },
    ],
  },
  { key: 'cornerRadius', type: 'number', label: 'Corner radius', default: 8, min: 0, max: 40, unit: 'px', tab: 'style' },
  backgroundField(),
];

function WhyPanel({ settings: s, onFieldChange }: SectionComponentProps<PanelSettings>) {
  return (
    <Shell background={s.backgroundColor}>
      <div className="grid items-center gap-5 md:grid-cols-2 md:gap-12">
        <div className={`relative overflow-hidden bg-neutral-100 ${s.imageSide === 'right' ? 'md:order-2' : ''}`} style={{ aspectRatio: '4 / 3', borderRadius: s.cornerRadius }}>
          <ResponsiveImage src={s.imageUrl || undefined} alt="" sizes="(max-width: 767px) 100vw, 620px" className="absolute inset-0 h-full w-full object-cover" />
        </div>
        <div>
          <Editable as="h2" fieldKey="heading" value={s.heading} onFieldChange={onFieldChange} className="text-[23px] leading-[1.35] md:text-[32px]" />
          {s.text ? <Editable as="p" fieldKey="text" value={s.text} onFieldChange={onFieldChange} className="mt-2 max-w-[58ch] text-base leading-relaxed opacity-80" /> : null}
          <ul className="mt-4 space-y-2.5">
            {settingLines(s.points).map((line, i) => (
              <li key={i} className="flex gap-2.5 text-base leading-relaxed">
                <Check size={20} strokeWidth={2.4} className="mt-[3px] shrink-0" style={{ color: 'var(--zs-color-primary)' }} aria-hidden />
                {line}
              </li>
            ))}
          </ul>
          {s.buttonText ? (
            <a href={s.buttonUrl || '/'} className="zs-btn mt-6 inline-flex h-12 items-center px-7 text-base font-semibold" style={FILL}>
              {s.buttonText}
            </a>
          ) : null}
        </div>
      </div>
    </Shell>
  );
}

export const whyPanelSection: SectionDefinition = {
  schema: { type: 'whyPanel', label: 'Why buy from us', fields: panelFields, defaultSettings: defaultsOf(panelFields) },
  Component: WhyPanel,
};

// =============================================================================
// Footer, with the WhatsApp and call buttons that stay on screen

interface FooterSettings extends StoreFooterSettings {
  whatsappNumber: string;
  callNumber: string;
}

const baseFooter = createStoreFooter({ backgroundColor: '#141414', textColor: '#F2F2F0', showBorder: false });

const contactFields: SettingField[] = [
  { key: 'whatsappNumber', type: 'text', label: 'WhatsApp button', default: '', tab: 'content', help: 'Your WhatsApp number. Shoppers see a WhatsApp button on every page.' },
  { key: 'callNumber', type: 'text', label: 'Call button', default: '', tab: 'content', help: 'Your phone number. Shoppers see a call button on every page.' },
];

const footerDefaults = {
  aboutText: 'পণ্য বা অর্ডার নিয়ে প্রশ্ন থাকলে ফোন বা মেসেজ করুন, আমরা সাহায্য করব।',
  column1Title: 'ক্যাটাগরি',
  column2Title: 'সাহায্য',
  column3Title: 'আমাদের সম্পর্কে',
  links: [
    { label: 'সব পণ্য', url: '/', column: '1' },
    { label: 'নতুন পণ্য', url: '/', column: '1' },
    { label: 'ডেলিভারি তথ্য', url: '/', column: '2' },
    { label: 'ফেরত ও এক্সচেঞ্জ', url: '/', column: '2' },
    { label: 'আমাদের কথা', url: '/', column: '3' },
    { label: 'যোগাযোগ', url: '/', column: '3' },
  ],
  paymentMethods: 'ক্যাশ অন ডেলিভারি, bKash, Nagad, Rocket',
};

/** wa.me needs the country code; local numbers are written without it. */
const whatsappDigits = (digits: string) => (digits.startsWith('0') ? `88${digits}` : digits);

function Footer(props: SectionComponentProps<FooterSettings>) {
  const { settings: s, onFieldChange, demo } = props;
  const whatsapp = phoneDigits(s.whatsappNumber);
  const call = phoneDigits(s.callNumber);
  const round = 'flex h-[52px] w-[52px] items-center justify-center rounded-full text-white shadow-lg';
  return (
    <>
      <baseFooter.Component {...props} />
      {!onFieldChange && !demo && (whatsapp || call) ? (
        // High enough to clear the product page's order bar.
        <div className="fixed bottom-[84px] right-4 z-30 flex flex-col gap-2.5">
          {call ? (
            <a href={`tel:${call}`} aria-label="কল করুন" className={round} style={FILL}>
              <Phone size={23} aria-hidden />
            </a>
          ) : null}
          {whatsapp ? (
            <a href={`https://wa.me/${whatsappDigits(whatsapp)}`} target="_blank" rel="noreferrer" aria-label="WhatsApp-এ মেসেজ দিন" className={`${round} relative`} style={{ backgroundColor: '#1FA855' }}>
              <MessageCircle size={32} strokeWidth={1.9} className="-scale-x-100" aria-hidden />
              <Phone size={13} fill="currentColor" strokeWidth={1} className="absolute" aria-hidden />
            </a>
          ) : null}
        </div>
      ) : null}
    </>
  );
}

export const footerSection: SectionDefinition = {
  schema: {
    ...baseFooter.schema,
    fields: [...contactFields, ...baseFooter.schema.fields.filter((f) => f.key !== 'wordmark').map((f) => (f.key in footerDefaults ? { ...f, default: footerDefaults[f.key as keyof typeof footerDefaults] } : f))],
    defaultSettings: { ...baseFooter.schema.defaultSettings, ...footerDefaults, ...defaultsOf(contactFields) },
  },
  Component: Footer,
};

// =============================================================================
// Heading block, with room for Bangla

const HEADING_SIZE: Record<string, string> = { sm: 'text-lg md:text-xl', md: 'text-[21px] md:text-[28px]', lg: 'text-[26px] md:text-[38px]' };

export function ZetHeading({ settings, onFieldChange }: SectionComponentProps<{ text: string; size?: string }>) {
  return <Editable as="h2" fieldKey="text" value={settings.text ?? ''} onFieldChange={onFieldChange} className={`block leading-[1.35] text-current ${HEADING_SIZE[settings.size ?? 'md'] ?? HEADING_SIZE.md}`} />;
}
