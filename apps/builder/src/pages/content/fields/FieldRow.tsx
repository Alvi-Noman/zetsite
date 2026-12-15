import clsx from 'clsx';
import { cardShapeStyle, shapeDefaultAspect, type CardShape, type SettingField } from '@zetsite/theme-kit';
import { SliderField } from '../SectionStylePanel';
import { Input, Textarea, Select } from '@/components/ui';
import ColorField from './ColorField';
import ImageField from './ImageField';
import PickerField from './PickerField';
import RepeaterField from './RepeaterField';

function Counter({ text }: { text: string }) {
  const plain = text.replace(/<[^>]+>/g, ' ').trim();
  const words = plain ? plain.split(/\s+/).length : 0;
  return (
    <p className="mt-1 text-right text-[11px] text-ink-tertiary">
      {words} word{words === 1 ? '' : 's'} · {plain.length} chars
    </p>
  );
}

function FieldControl({
  field,
  value,
  onChange,
}: {
  field: SettingField;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  if (field.type === 'number' && field.min !== undefined && field.max !== undefined) {
    const n = value === '' || value === undefined || value === null ? undefined : Number(value);
    return (
      <SliderField
        label={field.label}
        value={n}
        placeholder={typeof field.default === 'number' ? field.default : undefined}
        min={field.min}
        max={field.max}
        step={field.step ?? 1}
        unit={field.unit ?? 'px'}
        onChange={(v) => onChange(v ?? field.default ?? field.min)}
      />
    );
  }
  if (field.type === 'select' && field.display === 'buttons') {
    return (
      <div>
        <span className="mb-1 block text-xs font-medium text-ink-secondary">{field.label}</span>
        <div className="flex rounded-md border border-border bg-surface-secondary p-0.5">
          {field.options?.map((opt) => (
            <button
              key={opt.value}
              type="button"
              onClick={() => onChange(opt.value)}
              className={clsx(
                'flex-1 rounded px-2 py-1 text-xs font-medium transition-colors duration-[120ms]',
                String(value) === opt.value ? 'bg-surface-selected text-ink' : 'text-ink-tertiary hover:text-ink',
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    );
  }
  if (field.type === 'select' && field.display === 'shapes') {
    return (
      <div>
        <span className="mb-1 block text-xs font-medium text-ink-secondary">{field.label}</span>
        <div className="grid grid-cols-3 gap-1.5">
          {field.options?.map((opt) => {
            const [w, h] = shapeDefaultAspect(opt.value as CardShape).split('/').map((n) => Number(n.trim()));
            const tall = h > w;
            return (
            <button
              key={opt.value}
              type="button"
              title={opt.label}
              aria-label={opt.label}
              onClick={() => onChange(opt.value)}
              className={clsx(
                'flex flex-col items-center justify-center gap-1.5 rounded-md border py-2 transition-colors duration-[120ms]',
                String(value) === opt.value ? 'border-link bg-link-subtle' : 'border-border hover:border-border-strong',
              )}
            >
              <span
                className={clsx('block', tall ? 'h-7 w-5' : 'h-6 w-6', String(value) === opt.value ? 'bg-link' : 'bg-ink-tertiary')}
                style={cardShapeStyle(opt.value as CardShape, 4, w / h)}
              />
              <span className={clsx('text-[10px]', String(value) === opt.value ? 'text-link' : 'text-ink-tertiary')}>{opt.label}</span>
            </button>
            );
          })}
        </div>
      </div>
    );
  }
  if (field.type === 'repeater') {
    return (
      <RepeaterField
        label={field.label}
        itemFields={field.itemFields ?? []}
        itemDefault={field.itemDefault}
        value={Array.isArray(value) ? (value as Record<string, unknown>[]) : []}
        onChange={onChange}
      />
    );
  }
  if (field.type === 'color') {
    return <ColorField label={field.label} value={String(value)} onChange={onChange} />;
  }
  if (field.type === 'image') {
    return <ImageField label={field.label} value={String(value)} onChange={onChange} />;
  }
  if (field.type === 'product' || field.type === 'collection') {
    return (
      <PickerField
        label={field.label}
        resource={field.type === 'product' ? 'products' : 'collections'}
        value={String(value)}
        onChange={onChange}
      />
    );
  }
  if (field.type === 'select') {
    return (
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-ink-secondary">{field.label}</span>
        <Select value={String(value)} onChange={(e) => onChange(e.target.value)} className="w-full">
          {field.options?.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </Select>
      </label>
    );
  }
  if (field.type === 'boolean') {
    return (
      <label className="flex items-center gap-2 text-sm text-ink">
        <input
          type="checkbox"
          checked={Boolean(value)}
          onChange={(e) => onChange(e.target.checked)}
          className="rounded border-border"
        />
        {field.label}
      </label>
    );
  }
  if (field.type === 'richtext') {
    return (
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-ink-secondary">{field.label}</span>
        <Textarea rows={5} value={String(value)} onChange={(e) => onChange(e.target.value)} />
        <Counter text={String(value)} />
      </label>
    );
  }
  if (field.type === 'number') {
    return (
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-ink-secondary">{field.label}</span>
        <Input type="number" value={String(value)} onChange={(e) => onChange(Number(e.target.value))} />
      </label>
    );
  }
  if (field.type === 'text') {
    return (
      <label className="block">
        <span className="mb-1 block text-xs font-medium text-ink-secondary">{field.label}</span>
        <Input value={String(value)} onChange={(e) => onChange(e.target.value)} />
        <Counter text={String(value)} />
      </label>
    );
  }
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-ink-secondary">{field.label}</span>
      <Input value={String(value)} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export default function FieldRow({
  field,
  value,
  onChange,
}: {
  field: SettingField;
  value: unknown;
  onChange: (v: unknown) => void;
}) {
  if (!field.help) return <FieldControl field={field} value={value} onChange={onChange} />;
  return (
    <div>
      <FieldControl field={field} value={value} onChange={onChange} />
      <p className="mt-1 text-[11px] leading-snug text-ink-tertiary">{field.help}</p>
    </div>
  );
}
