import { useState, type ReactNode } from 'react';
import clsx from 'clsx';
import { ChevronDown, Monitor, RotateCcw, Smartphone, Tablet } from 'lucide-react';
import type { DeviceValues, PageSection, SectionStyle } from '@zetsite/shared';
import { autoMobileLayout, sectionSupportsGrid } from '@zetsite/theme-kit';
import { Input, Select } from '@/components/ui';
import ColorField from './fields/ColorField';
import ImageField from './fields/ImageField';
import type { DeviceKind } from './Canvas';

/**
 * Elementor-style Style panel shared by every section of every theme.
 * Writes to `section.style` (see theme-kit sectionStyle.ts for how it
 * renders). Responsive controls edit the value for the device currently
 * previewed on the canvas — switching device here switches the canvas too,
 * so what you edit is always what you see.
 */

type DeviceKey = keyof SectionStyle & ('paddingTop' | 'paddingBottom' | 'paddingX' | 'marginTop' | 'marginBottom' | 'minHeight' | 'columns' | 'cardGap');

export const DEVICES: { id: DeviceKind; label: string; Icon: typeof Monitor }[] = [
  { id: 'desktop', label: 'Desktop', Icon: Monitor },
  { id: 'tablet', label: 'Tablet', Icon: Tablet },
  { id: 'mobile', label: 'Mobile', Icon: Smartphone },
];

/** The value a device inherits when it has none of its own (mobile ← tablet ← desktop). */
export function inherited(values: DeviceValues<number> | undefined, device: DeviceKind): number | undefined {
  if (!values) return undefined;
  if (device === 'desktop') return undefined;
  if (device === 'tablet') return values.desktop;
  return values.tablet ?? values.desktop;
}

export function Group({ title, children, defaultOpen = true, onReset }: { title: string; children: ReactNode; defaultOpen?: boolean; onReset?: () => void }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-t border-border pt-3">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-ink-tertiary transition-colors duration-[120ms] hover:text-ink"
        >
          <ChevronDown size={14} className={clsx('transition-transform duration-[120ms]', !open && '-rotate-90')} />
          {title}
        </button>
        {onReset ? (
          <button
            type="button"
            title={`Reset ${title.toLowerCase()}`}
            onClick={onReset}
            className="rounded p-1 text-ink-tertiary transition-colors duration-[120ms] hover:bg-surface-secondary hover:text-ink"
          >
            <RotateCcw size={12} />
          </button>
        ) : null}
      </div>
      {open ? <div className="mt-3 space-y-3">{children}</div> : null}
    </div>
  );
}

/** Slider + number input. Empty means "not set" (theme default / inherited). */
export function SliderField({
  label,
  value,
  placeholder,
  min,
  max,
  step = 1,
  unit = 'px',
  responsiveIcon,
  onChange,
}: {
  label: string;
  value: number | undefined;
  placeholder?: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  responsiveIcon?: ReactNode;
  onChange: (value: number | undefined) => void;
}) {
  const shown = value ?? placeholder;
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="flex items-center gap-1 text-xs font-medium text-ink-secondary">
          {label}
          {responsiveIcon}
        </span>
        {value !== undefined ? (
          <button type="button" onClick={() => onChange(undefined)} className="text-[11px] text-ink-tertiary hover:text-ink">
            Clear
          </button>
        ) : null}
      </div>
      <div className="flex items-center gap-2">
        <input
          type="range"
          min={min}
          max={max}
          step={step}
          value={shown ?? min}
          onChange={(e) => onChange(Number(e.target.value))}
          className={clsx('h-1 flex-1 cursor-pointer accent-accent', value === undefined && 'opacity-50')}
        />
        <div className="relative w-20 shrink-0">
          <Input
            type="number"
            value={value ?? ''}
            placeholder={placeholder !== undefined ? String(placeholder) : 'Auto'}
            onChange={(e) => onChange(e.target.value === '' ? undefined : Number(e.target.value))}
            className="pr-7"
          />
          <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[11px] text-ink-tertiary">{unit}</span>
        </div>
      </div>
    </div>
  );
}

/** Changes to a section, or a function that works them out from the section as it is now. */
export type SectionPatch = Partial<PageSection> | ((current: PageSection) => Partial<PageSection>);

export default function SectionStylePanel({
  section,
  device,
  onDeviceChange,
  onSectionChange,
}: {
  section: PageSection;
  device: DeviceKind;
  onDeviceChange: (device: DeviceKind) => void;
  onSectionChange: (patch: SectionPatch) => void;
}) {
  const style = section.style ?? {};
  const DeviceIcon = DEVICES.find((d) => d.id === device)!.Icon;
  const responsiveIcon = <DeviceIcon size={11} className="inline align-[-1px] text-ink-tertiary" aria-label={`${device} value`} />;

  // From the section as it is then, not as drawn: an upload can land later.
  function patch(next: Partial<SectionStyle>) {
    onSectionChange((current) => {
      const merged: SectionStyle = { ...current.style, ...next };
      for (const k of Object.keys(merged) as (keyof SectionStyle)[]) {
        if (merged[k] === undefined || merged[k] === '') delete merged[k];
      }
      return { style: Object.keys(merged).length ? merged : undefined };
    });
  }

  function setDevice(key: DeviceKey, value: number | undefined) {
    const current = { ...(style[key] ?? {}) } as DeviceValues<number>;
    if (value === undefined) delete current[device];
    else current[device] = value;
    patch({ [key]: Object.keys(current).length ? current : undefined });
  }

  function reset(keys: (keyof SectionStyle)[]) {
    patch(Object.fromEntries(keys.map((k) => [k, undefined])) as Partial<SectionStyle>);
  }

  function responsiveSlider(key: DeviceKey, label: string, min: number, max: number, unit = 'px', step = 1) {
    const values = style[key] as DeviceValues<number> | undefined;
    return (
      <SliderField
        label={label}
        value={values?.[device]}
        placeholder={inherited(values, device)}
        min={min}
        max={max}
        step={step}
        unit={unit}
        responsiveIcon={responsiveIcon}
        onChange={(v) => setDevice(key, v)}
      />
    );
  }

  const showGrid = sectionSupportsGrid(section.type);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between rounded-md bg-surface-secondary p-1">
        <span className="px-2 text-xs text-ink-secondary">Editing for</span>
        <div className="flex gap-0.5">
          {DEVICES.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              title={label}
              aria-pressed={device === id}
              onClick={() => onDeviceChange(id)}
              className={clsx(
                'rounded px-2 py-1 transition-colors duration-[120ms]',
                device === id ? 'bg-surface-selected text-ink' : 'text-ink-tertiary hover:text-ink',
              )}
            >
              <Icon size={14} />
            </button>
          ))}
        </div>
      </div>
      <p className="text-[11px] leading-snug text-ink-tertiary">
        Values marked {responsiveIcon} apply to the selected device; tablet inherits desktop and mobile inherits tablet.
      </p>

      <Group title="Layout" onReset={() => reset(['layout', 'contentWidth', 'customWidth', 'minHeight'])}>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-secondary">Section</span>
          <Select value={style.layout ?? 'full-bleed'} onChange={(e) => patch({ layout: e.target.value === 'full-bleed' ? undefined : 'boxed' })}>
            <option value="full-bleed">Full width (edge to edge)</option>
            <option value="boxed">Boxed (fixed width)</option>
          </Select>
        </label>
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-secondary">Content width</span>
          <Select
            value={style.contentWidth ?? 'default'}
            onChange={(e) => patch({ contentWidth: e.target.value === 'default' ? undefined : (e.target.value as SectionStyle['contentWidth']) })}
          >
            <option value="default">Theme default</option>
            <option value="narrow">Narrow · 720px</option>
            <option value="page">Page · 1200px</option>
            <option value="wide">Wide · 1440px</option>
            <option value="full">Full width</option>
            <option value="custom">Custom…</option>
          </Select>
        </label>
        {style.contentWidth === 'custom' ? (
          <SliderField label="Custom width" value={style.customWidth} min={320} max={1920} step={10} onChange={(v) => patch({ customWidth: v })} />
        ) : null}
        {responsiveSlider('minHeight', 'Minimum height', 0, 1000)}
      </Group>

      <Group title="Spacing" onReset={() => reset(['paddingTop', 'paddingBottom', 'paddingX', 'marginTop', 'marginBottom'])}>
        {responsiveSlider('paddingTop', 'Padding top', 0, 240)}
        {responsiveSlider('paddingBottom', 'Padding bottom', 0, 240)}
        {responsiveSlider('paddingX', 'Padding sides', 0, 160)}
        {responsiveSlider('marginTop', 'Margin top', -120, 240)}
        {responsiveSlider('marginBottom', 'Margin bottom', -120, 240)}
      </Group>

      <Group title="Mobile" onReset={() => reset(['mobileLayout', 'mobileCardsVisible', 'mobileTextAlign', 'mobileReverse'])}>
        {device !== 'mobile' ? (
          <button
            type="button"
            onClick={() => onDeviceChange('mobile')}
            className="w-full rounded-md border border-dashed border-border px-3 py-2 text-left text-xs text-ink-secondary transition-colors duration-[120ms] hover:border-border-strong hover:text-ink"
          >
            Preview on a phone while you edit these →
          </button>
        ) : null}
        {showGrid && section.type !== 'collectionList' ? (
          <>
            <Segmented
              label="Cards on phones"
              value={style.mobileLayout ?? 'auto'}
              options={[
                { value: 'auto', label: 'Auto' },
                { value: 'stack', label: 'Stack' },
                { value: 'grid', label: 'Grid' },
                { value: 'carousel', label: 'Swipe' },
              ]}
              onChange={(v) => patch({ mobileLayout: v === 'auto' ? undefined : (v as SectionStyle['mobileLayout']) })}
            />
            <p className="-mt-1 text-[11px] leading-snug text-ink-tertiary">{mobileLayoutHint(section, style.mobileLayout)}</p>
            {style.mobileLayout === 'grid' ? (
              <SliderField
                label="Cards per row"
                value={style.columns?.mobile}
                placeholder={2}
                min={1}
                max={4}
                unit="col"
                onChange={(v) => {
                  const columns = { ...(style.columns ?? {}) };
                  if (v === undefined) delete columns.mobile;
                  else columns.mobile = v;
                  patch({ columns: Object.keys(columns).length ? columns : undefined });
                }}
              />
            ) : null}
            {style.mobileLayout === 'carousel' ? (
              <SliderField
                label="Cards on screen"
                value={style.mobileCardsVisible}
                placeholder={1.25}
                min={1}
                max={4}
                step={0.05}
                unit=""
                onChange={(v) => patch({ mobileCardsVisible: v })}
              />
            ) : null}
            <SliderField
              label="Gap between cards"
              value={style.cardGap?.mobile}
              placeholder={16}
              min={0}
              max={48}
              onChange={(v) => {
                const cardGap = { ...(style.cardGap ?? {}) };
                if (v === undefined) delete cardGap.mobile;
                else cardGap.mobile = v;
                patch({ cardGap: Object.keys(cardGap).length ? cardGap : undefined });
              }}
            />
          </>
        ) : null}
        <Segmented
          label="Text alignment"
          value={style.mobileTextAlign ?? 'default'}
          options={[
            { value: 'default', label: 'Theme' },
            { value: 'left', label: 'Left' },
            { value: 'center', label: 'Center' },
            { value: 'right', label: 'Right' },
          ]}
          onChange={(v) => patch({ mobileTextAlign: v === 'default' ? undefined : (v as SectionStyle['mobileTextAlign']) })}
        />
        <label className="flex items-start gap-2 text-sm text-ink">
          <input type="checkbox" checked={Boolean(style.mobileReverse)} onChange={(e) => patch({ mobileReverse: e.target.checked || undefined })} className="mt-0.5 rounded border-border" />
          <span>
            Reverse stacking order
            <span className="block text-[11px] text-ink-tertiary">E.g. show the text above the image on phones.</span>
          </span>
        </label>
        <p className="text-[11px] leading-snug text-ink-tertiary">To hide this section on phones, use Advanced › Visibility.</p>
      </Group>

      {showGrid ? (
        <Group title="Cards & grid" onReset={() => reset(['columns', 'cardGap', 'cardMaxWidth', 'cardRadius'])}>
          {responsiveSlider('columns', 'Columns', 1, 8, 'col')}
          {responsiveSlider('cardGap', 'Gap between cards', 0, 120)}
          <SliderField label="Card max width" value={style.cardMaxWidth} min={120} max={800} step={10} onChange={(v) => patch({ cardMaxWidth: v })} />
          <SliderField label="Card corner radius" value={style.cardRadius} min={0} max={48} onChange={(v) => patch({ cardRadius: v })} />
        </Group>
      ) : null}

      <Group title="Background" defaultOpen={false} onReset={() => reset(['backgroundColor', 'backgroundImage', 'backgroundOverlay', 'textColor'])}>
        <ColorField label="Background color" value={style.backgroundColor ?? ''} onChange={(v) => patch({ backgroundColor: v || undefined })} />
        <ImageField key={section.id} label="Background image" value={style.backgroundImage ?? ''} onChange={(v) => patch({ backgroundImage: v || undefined })} />
        {style.backgroundImage ? (
          <SliderField
            label="Image overlay"
            value={style.backgroundOverlay !== undefined ? Math.round(style.backgroundOverlay * 100) : undefined}
            min={0}
            max={90}
            unit="%"
            onChange={(v) => patch({ backgroundOverlay: v === undefined ? undefined : v / 100 })}
          />
        ) : null}
        <ColorField label="Text color" value={style.textColor ?? ''} onChange={(v) => patch({ textColor: v || undefined })} />
      </Group>

      <Group title="Border & shadow" defaultOpen={false} onReset={() => reset(['borderRadius', 'shadow'])}>
        <SliderField label="Corner radius" value={style.borderRadius} min={0} max={64} onChange={(v) => patch({ borderRadius: v })} />
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-secondary">Shadow</span>
          <Select value={style.shadow ?? 'none'} onChange={(e) => patch({ shadow: e.target.value === 'none' ? undefined : (e.target.value as SectionStyle['shadow']) })}>
            <option value="none">None</option>
            <option value="sm">Subtle</option>
            <option value="md">Medium</option>
            <option value="lg">Large</option>
          </Select>
        </label>
      </Group>
    </div>
  );
}

function mobileLayoutHint(section: PageSection, chosen: SectionStyle['mobileLayout']): string {
  if (chosen === 'stack') return 'One card per row.';
  if (chosen === 'grid') return 'A grid with the number of cards per row you choose.';
  if (chosen === 'carousel') return 'One swipeable row; a partly visible card hints there is more.';
  const auto = autoMobileLayout(section);
  if (!auto) return "Auto keeps this section's own phone layout.";
  return auto.layout === 'carousel' ? 'Auto: a swipeable row of cards.' : auto.layout === 'grid' ? 'Auto: two cards per row.' : 'Auto: one card per row.';
}

export function Segmented({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <span className="mb-1 block text-xs font-medium text-ink-secondary">{label}</span>
      <div className="flex rounded-md border border-border bg-surface-secondary p-0.5">
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            onClick={() => onChange(o.value)}
            className={clsx(
              'flex-1 rounded px-2 py-1 text-xs font-medium transition-colors duration-[120ms]',
              value === o.value ? 'bg-surface-selected text-ink' : 'text-ink-tertiary hover:text-ink',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
