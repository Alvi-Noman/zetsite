import clsx from 'clsx';
import type { BlockStyle, DeviceValues, PageBlock } from '@zetsite/shared';
import { Select } from '@/components/ui';
import ColorField from './fields/ColorField';
import FontPicker from './fields/FontPicker';
import { DEVICES, Group, SliderField, inherited } from './SectionStylePanel';
import type { DeviceKind } from './Canvas';

/** Block types that are boxes/buttons, so background, border and padding controls make sense. */
const BOX_BLOCKS = /button|badge|announcement|plan|card|trust|step|swatch/i;

/**
 * Elementor-style "Style" controls for a single block, shared by every theme.
 * Writes `block.style` (rendered by theme-kit's blockStyleCss()).
 */
export default function BlockStylePanel({
  block,
  device,
  onDeviceChange,
  onStyleChange,
}: {
  block: PageBlock;
  device: DeviceKind;
  onDeviceChange: (device: DeviceKind) => void;
  onStyleChange: (style: BlockStyle | undefined) => void;
}) {
  const style = block.style ?? {};
  const isBox = BOX_BLOCKS.test(block.type);

  function patch(next: Partial<BlockStyle>) {
    const merged: BlockStyle = { ...style, ...next };
    for (const k of Object.keys(merged) as (keyof BlockStyle)[]) {
      if (merged[k] === undefined || merged[k] === '' || merged[k] === false) delete merged[k];
    }
    onStyleChange(Object.keys(merged).length ? merged : undefined);
  }

  function reset(keys: (keyof BlockStyle)[]) {
    patch(Object.fromEntries(keys.map((k) => [k, undefined])) as Partial<BlockStyle>);
  }

  function responsive(key: 'fontSize' | 'marginTop' | 'marginBottom', label: string, min: number, max: number) {
    const values = style[key] as DeviceValues<number> | undefined;
    const Icon = DEVICES.find((d) => d.id === device)!.Icon;
    return (
      <SliderField
        label={label}
        value={values?.[device]}
        placeholder={inherited(values, device)}
        min={min}
        max={max}
        responsiveIcon={<Icon size={11} className="inline align-[-1px] text-ink-tertiary" />}
        onChange={(v) => {
          const current = { ...(values ?? {}) };
          if (v === undefined) delete current[device];
          else current[device] = v;
          patch({ [key]: Object.keys(current).length ? current : undefined });
        }}
      />
    );
  }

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

      <Group title="Typography" onReset={() => reset(['align', 'textColor', 'fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing', 'textTransform'])}>
        <div>
          <span className="mb-1 block text-xs font-medium text-ink-secondary">Alignment</span>
          <div className="grid grid-cols-4 gap-1 rounded-md bg-surface-secondary p-1">
            {(['inherit', 'left', 'center', 'right'] as const).map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => patch({ align: a === 'inherit' ? undefined : a })}
                className={clsx(
                  'rounded px-2 py-1 text-xs capitalize transition-colors duration-[120ms]',
                  (style.align ?? 'inherit') === a ? 'bg-surface-selected text-ink' : 'text-ink-tertiary hover:text-ink',
                )}
              >
                {a === 'inherit' ? 'Auto' : a}
              </button>
            ))}
          </div>
        </div>
        <ColorField label="Text color" value={style.textColor ?? ''} onChange={(v) => patch({ textColor: v || undefined })} />
        <FontPicker label="Font" value={style.fontFamily} placeholder="Theme default" onChange={(v) => patch({ fontFamily: v })} />
        {responsive('fontSize', 'Font size', 10, 120)}
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-secondary">Font weight</span>
          <Select value={style.fontWeight ?? ''} onChange={(e) => patch({ fontWeight: e.target.value ? Number(e.target.value) : undefined })}>
            <option value="">Theme default</option>
            <option value="300">Light</option>
            <option value="400">Regular</option>
            <option value="500">Medium</option>
            <option value="600">Semibold</option>
            <option value="700">Bold</option>
            <option value="900">Black</option>
          </Select>
        </label>
        <SliderField label="Line height" value={style.lineHeight} min={0.8} max={2.4} step={0.05} unit="×" onChange={(v) => patch({ lineHeight: v })} />
        <SliderField label="Letter spacing" value={style.letterSpacing} min={-0.1} max={0.4} step={0.01} unit="em" onChange={(v) => patch({ letterSpacing: v })} />
        <label className="block">
          <span className="mb-1 block text-xs font-medium text-ink-secondary">Letter case</span>
          <Select
            value={style.textTransform ?? ''}
            onChange={(e) => patch({ textTransform: (e.target.value || undefined) as BlockStyle['textTransform'] })}
          >
            <option value="">Theme default</option>
            <option value="none">As typed</option>
            <option value="uppercase">UPPERCASE</option>
            <option value="capitalize">Capitalize Each Word</option>
            <option value="lowercase">lowercase</option>
          </Select>
        </label>
      </Group>

      <Group title="Spacing & size" onReset={() => reset(['marginTop', 'marginBottom', 'maxWidth'])}>
        {responsive('marginTop', 'Space above', -80, 200)}
        {responsive('marginBottom', 'Space below', -80, 200)}
        <SliderField label="Max width" value={style.maxWidth} min={80} max={1600} step={10} onChange={(v) => patch({ maxWidth: v })} />
      </Group>

      <Group
        title={isBox ? 'Button & box' : 'Box'}
        defaultOpen={isBox}
        onReset={() => reset(['backgroundColor', 'borderColor', 'borderWidth', 'borderRadius', 'paddingX', 'paddingY', 'fullWidth'])}
      >
        <ColorField label="Background" value={style.backgroundColor ?? ''} onChange={(v) => patch({ backgroundColor: v || undefined })} />
        <ColorField label="Border color" value={style.borderColor ?? ''} onChange={(v) => patch({ borderColor: v || undefined })} />
        <SliderField label="Border width" value={style.borderWidth} min={0} max={8} onChange={(v) => patch({ borderWidth: v })} />
        <SliderField label="Corner radius" value={style.borderRadius} min={0} max={64} onChange={(v) => patch({ borderRadius: v })} />
        <SliderField label="Padding sides" value={style.paddingX} min={0} max={80} onChange={(v) => patch({ paddingX: v })} />
        <SliderField label="Padding top & bottom" value={style.paddingY} min={0} max={60} onChange={(v) => patch({ paddingY: v })} />
        <label className="flex items-center gap-2 text-sm text-ink">
          <input type="checkbox" checked={!!style.fullWidth} onChange={(e) => patch({ fullWidth: e.target.checked })} />
          Full width
        </label>
      </Group>
    </div>
  );
}
