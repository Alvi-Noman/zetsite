// Explaining a product (hotspots on its photo) and choosing between models (spec sheet).
import { useState } from 'react';
import type { SectionComponentProps, SectionDefinition, SettingField } from '@zetsite/theme-kit';
import { blockChange, dataBlock, defaultsOf, Editable, ResponsiveImage, settingLines, shopColorFields, ShopShell, ShopTitle, shopTitleFields } from '@zetsite/theme-kit';

interface Hotspot {
  x?: number;
  y?: number;
  heading?: string;
  text?: string;
}

export const hotspotBlock = dataBlock('hotspot', 'Point', [
  { key: 'heading', type: 'text', label: 'Heading', default: '40 mm drivers', tab: 'content' },
  { key: 'text', type: 'text', label: 'Text', default: '', tab: 'content' },
  { key: 'x', type: 'number', label: 'Position from left', default: 50, min: 4, max: 96, unit: '%', tab: 'content' },
  { key: 'y', type: 'number', label: 'Position from top', default: 50, min: 4, max: 96, unit: '%', tab: 'content' },
]);

const hotspotFields: SettingField[] = [
  ...shopTitleFields('Look closer', 'Tap a number to see what it does.'),
  { key: 'imageUrl', type: 'image', label: 'Photo', default: '', tab: 'content' },
  { key: 'buttonText', type: 'text', label: 'Button text', default: '', tab: 'content' },
  { key: 'buttonUrl', type: 'url', label: 'Button link', default: '/', tab: 'content' },
  ...shopColorFields(),
];

function Hotspots({ settings, blocks, onFieldChange, onBlockFieldChange }: SectionComponentProps<Record<string, string>>) {
  const points = (blocks ?? []).filter((b) => b.type === 'hotspot');
  const [open, setOpen] = useState(0);
  return (
    <ShopShell settings={settings}>
      <div className="grid overflow-hidden rounded-[24px] bg-white text-[color:var(--zs-color-text)] md:grid-cols-[1.35fr_1fr]">
        <div className="relative min-h-[340px] bg-neutral-200 md:min-h-[600px]">
          <ResponsiveImage src={settings.imageUrl || undefined} alt="" sizes="(max-width: 767px) 120vw, 58vw" className="absolute inset-0 h-full w-full object-cover" />
          {points.map((b, i) => {
            const p = b.settings as Hotspot;
            const selected = i === open;
            return (
              <button
                key={b.id}
                type="button"
                aria-label={p.heading}
                aria-pressed={selected}
                onClick={() => setOpen(i)}
                className="absolute flex h-10 w-10 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-sm font-bold tabular-nums"
                style={{ left: `${p.x ?? 50}%`, top: `${p.y ?? 50}%`, backgroundColor: selected ? 'var(--zs-color-accent)' : '#ffffff', color: '#141414' }}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
        <div className="flex flex-col justify-center p-5 md:p-12">
          <ShopTitle heading={settings.heading} text={settings.text} onFieldChange={onFieldChange} />
          <ul>
            {points.map((b, i) => {
              const p = b.settings as Hotspot;
              const selected = i === open;
              const change = blockChange(b, onBlockFieldChange);
              return (
                <li key={b.id} className="border-t border-black/10 last:border-b">
                  <button type="button" aria-expanded={selected} onClick={() => setOpen(i)} className="flex w-full gap-4 py-4 text-left">
                    <span className="w-4 shrink-0 text-[15px] font-bold tabular-nums leading-6 opacity-50">{i + 1}</span>
                    <span>
                      <Editable as="span" fieldKey="heading" value={p.heading ?? ''} onFieldChange={change} className="block text-[17px] font-semibold leading-6" />
                      {selected && p.text ? <Editable as="span" fieldKey="text" value={p.text} onFieldChange={change} className="mt-1 block text-[15px] leading-relaxed opacity-70" /> : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {settings.buttonText ? (
            <a href={settings.buttonUrl || '/'} className="zs-btn mt-7 inline-flex h-12 items-center self-start px-7 text-[15px] font-semibold" style={{ backgroundColor: 'var(--zs-color-primary)', color: '#ffffff' }}>
              {settings.buttonText}
            </a>
          ) : null}
        </div>
      </div>
    </ShopShell>
  );
}

export const hotspotsSection: SectionDefinition = {
  schema: {
    type: 'hotspots',
    label: 'Product hotspots',
    allowedBlockTypes: ['hotspot'],
    defaultBlocks: [{ type: 'hotspot', settings: { x: 35, y: 40 } }, { type: 'hotspot', settings: { x: 62, y: 60, heading: 'All-day battery' } }],
    fields: hotspotFields,
    defaultSettings: defaultsOf(hotspotFields),
  },
  Component: Hotspots,
};

// =============================================================================
// Spec sheet: models side by side, one row per spec

interface Model {
  name?: string;
  imageUrl?: string;
  price?: string;
  badge?: string;
  specs?: string;
  buttonText?: string;
  url?: string;
}

export const specModelBlock = dataBlock('specModel', 'Model', [
  { key: 'name', type: 'text', label: 'Name', default: 'Standard', tab: 'content' },
  { key: 'price', type: 'text', label: 'Price', default: '৳2,990', tab: 'content' },
  { key: 'badge', type: 'text', label: 'Badge', default: '', tab: 'content' },
  { key: 'imageUrl', type: 'image', label: 'Photo', default: '', tab: 'content' },
  { key: 'specs', type: 'richtext', label: 'Specs, one per line', default: 'Battery: 30 hours\nWeight: 220 g', tab: 'content', help: 'Write “Battery: 30 hours”. Use the same names on every model so the rows line up.' },
  { key: 'buttonText', type: 'text', label: 'Button text', default: 'View', tab: 'content' },
  { key: 'url', type: 'url', label: 'Link', default: '/', tab: 'content' },
]);

const specFields: SettingField[] = [
  ...shopTitleFields('Which one is for you?'),
  { key: 'highlightDifferences', type: 'boolean', label: 'Show “only differences” switch', default: true, tab: 'content' },
  ...shopColorFields(),
];

/** "Battery: 30 hours" lines as label → value. */
function specsOf(model: Model): Map<string, string> {
  return new Map(
    settingLines(model.specs).map((line) => {
      const colon = line.indexOf(':');
      return colon < 0 ? [line, 'Yes'] : [line.slice(0, colon).trim(), line.slice(colon + 1).trim()];
    }),
  );
}

// Phones put each spec's name above its values, so three models still fit.
const ROW = 'grid grid-cols-[repeat(var(--models),minmax(0,1fr))] gap-x-3 md:grid-cols-[170px_repeat(var(--models),minmax(0,1fr))] md:gap-x-6';

function SpecSheet({ settings, blocks, onFieldChange, onBlockFieldChange }: SectionComponentProps<{ heading: string; text: string; highlightDifferences: boolean; backgroundColor: string; textColor: string }>) {
  const models = (blocks ?? []).filter((b) => b.type === 'specModel').slice(0, 4);
  const [onlyDifferent, setOnlyDifferent] = useState(false);
  const specs = models.map((b) => specsOf(b.settings as Model));
  const labels = [...new Set(specs.flatMap((s) => [...s.keys()]))];
  const differs = (label: string) => new Set(specs.map((s) => s.get(label) ?? '')).size > 1;
  const rows = onlyDifferent ? labels.filter(differs) : labels;
  const canFilter = settings.highlightDifferences !== false && models.length > 1 && labels.some((l) => !differs(l));

  return (
    <ShopShell settings={settings}>
      <ShopTitle heading={settings.heading} text={settings.text} onFieldChange={onFieldChange}>
        {canFilter ? (
          <label className="flex h-11 shrink-0 cursor-pointer items-center gap-2.5 self-start rounded-xl bg-white px-4 text-sm font-semibold md:self-auto">
            <input type="checkbox" checked={onlyDifferent} onChange={(e) => setOnlyDifferent(e.target.checked)} style={{ accentColor: 'var(--zs-color-primary)' }} />
            Only show differences
          </label>
        ) : null}
      </ShopTitle>
      {models.length ? (
        <div className="rounded-[24px] bg-white p-4 text-[color:var(--zs-color-text)] md:p-10" style={{ ['--models' as string]: models.length }}>
          <div className={`${ROW} pb-6`}>
            <span className="hidden md:block" />
            {models.map((b) => {
              const m = b.settings as Model;
              const change = blockChange(b, onBlockFieldChange);
              return (
                <div key={b.id} className="flex min-w-0 flex-col">
                  <div className="relative mb-4 aspect-square overflow-hidden bg-neutral-100 md:aspect-[4/3]" style={{ borderRadius: 16 }}>
                    <ResponsiveImage src={m.imageUrl || undefined} alt="" sizes="(max-width: 767px) 33vw, 340px" className="absolute inset-0 h-full w-full object-cover" />
                    {m.badge ? (
                      <span className="absolute left-1.5 top-1.5 rounded-lg px-2 py-1 text-[11px] font-bold leading-none md:left-3 md:top-3 md:text-xs" style={{ backgroundColor: 'var(--zs-color-accent)', color: '#141414' }}>
                        {m.badge}
                      </span>
                    ) : null}
                  </div>
                  <Editable as="h3" fieldKey="name" value={m.name ?? ''} onFieldChange={change} className="text-base leading-tight md:text-xl" />
                  <Editable as="p" fieldKey="price" value={m.price ?? ''} onFieldChange={change} className="mb-3 mt-1 text-sm font-medium tabular-nums opacity-70 md:text-base" />
                  {m.buttonText ? (
                    <a href={m.url || '/'} className="zs-btn mt-auto flex h-10 items-center justify-center text-sm font-semibold md:self-start md:px-6" style={{ backgroundColor: 'var(--zs-color-primary)', color: '#ffffff' }} aria-label={`${m.buttonText} ${m.name ?? ''}`}>
                      {m.buttonText}
                    </a>
                  ) : null}
                </div>
              );
            })}
          </div>
          <dl>
            {rows.map((label) => (
              <div key={label} className={`${ROW} gap-y-1 border-t border-black/10 py-3.5 md:py-4`}>
                <dt className="col-span-full text-[13px] opacity-60 md:col-span-1 md:text-[15px]">{label}</dt>
                {specs.map((s, i) => (
                  <dd key={i} className="min-w-0 break-words text-sm font-semibold md:text-[15px]">
                    {s.get(label) ?? <span className="font-normal opacity-40">Not available</span>}
                  </dd>
                ))}
              </div>
            ))}
          </dl>
        </div>
      ) : (
        <p className="rounded-[24px] bg-white py-10 text-center text-sm opacity-60">Add a model to this section</p>
      )}
    </ShopShell>
  );
}

export const specSheetSection: SectionDefinition = {
  schema: {
    type: 'specSheet',
    label: 'Spec comparison',
    allowedBlockTypes: ['specModel'],
    defaultBlocks: [{ type: 'specModel' }, { type: 'specModel', settings: { name: 'Pro', price: '৳4,990', specs: 'Battery: 50 hours\nWeight: 250 g\nWireless charging' } }],
    fields: specFields,
    defaultSettings: defaultsOf(specFields),
  },
  Component: SpecSheet,
};
