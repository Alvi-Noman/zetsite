import { Fragment, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, GripVertical, Trash2, Plus, Image as ImageIcon } from 'lucide-react';
import clsx from 'clsx';
import { DndContext, PointerSensor, KeyboardSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Input, Button } from '@/components/ui';
import type { MediaFile } from '@/components/MediaDropzone';
import { isUncounted } from '@/lib/stock';

function thumbOf(m: MediaFile) {
  return m.variants?.thumbnail ?? m.url;
}

export interface VariantOption {
  name: string;
  values: string[];
}

export interface VariantRow {
  label: string;
  values: string[];
  price: string;
  sku: string;
  available: string;
  image: string | null;
}

interface OptionState extends VariantOption {
  id: string;
  /** One per value, so a value keeps its row while it's typed in or dragged. */
  valueIds: string[];
  editing: boolean;
  draft: string;
}

interface InitialVariant {
  label: string;
  values: string[];
  price?: number | null;
  sku?: string;
  available?: number;
  image?: string | null;
}

interface VariantsEditorProps {
  initialOptions: VariantOption[];
  initialVariants: InitialVariant[];
  media: MediaFile[];
  /** A SKU for a variant that has just appeared; `taken` holds the product's SKUs in lower case. */
  newSku: (values: string[], options: VariantOption[], taken: Set<string>) => string;
  onChange: (options: VariantOption[], variants: VariantRow[]) => void;
}

interface VariantData {
  price: string;
  sku: string;
  available: string;
  image: string | null;
}

type VariantDataMap = Record<string, VariantData>;

const EMPTY_VARIANT_DATA: VariantData = { price: '', sku: '', available: '0', image: null };

function cartesian(options: OptionState[]): string[][] {
  const withValues = options.filter((o) => o.name.trim() && o.values.length > 0);
  if (withValues.length === 0) return [];
  return withValues.reduce<string[][]>(
    (acc, option) => acc.flatMap((combo) => option.values.map((v) => [...combo, v])),
    [[]],
  );
}

function VariantImageCell({
  image,
  media,
  onSelect,
}: {
  image: string | null;
  media: MediaFile[];
  onSelect: (url: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const images = media.filter((m) => m.type === 'image');

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-md border border-border bg-surface-secondary hover:border-border-strong"
      >
        {image ? (
          <img src={image} alt="" className="h-full w-full bg-photo object-cover" />
        ) : (
          <ImageIcon size={14} className="text-ink-tertiary" />
        )}
      </button>

      {open && (
        <div className="absolute z-10 mt-1 w-56 rounded-md border border-border bg-surface p-2 shadow-md">
          {images.length === 0 ? (
            <p className="px-1 py-2 text-xs text-ink-tertiary">
              Upload media above to assign an image.
            </p>
          ) : (
            <div className="grid grid-cols-4 gap-1.5">
              {images.map((m) => {
                const thumb = thumbOf(m);
                return (
                  <button
                    key={m.url}
                    type="button"
                    onClick={() => {
                      onSelect(thumb);
                      setOpen(false);
                    }}
                    className={clsx(
                      'aspect-square overflow-hidden rounded border',
                      image === thumb ? 'border-link' : 'border-border hover:border-border-strong',
                    )}
                  >
                    <img src={thumb} alt="" className="h-full w-full bg-photo object-cover" />
                  </button>
                );
              })}
            </div>
          )}
          {image && (
            <button
              type="button"
              onClick={() => {
                onSelect(null);
                setOpen(false);
              }}
              className="mt-2 w-full rounded-md px-2 py-1 text-left text-xs text-danger hover:bg-danger-subtle"
            >
              Remove image
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function PriceInput({
  value,
  placeholder,
  label,
  onChange,
}: {
  value: string;
  placeholder: string;
  label: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="relative w-28">
      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-ink-tertiary">৳</span>
      <Input
        type="number"
        min="0"
        step="0.01"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={label}
        className="py-1.5 pl-5 text-sm"
      />
    </div>
  );
}

/** One option value in the editor, dragged by its handle to set the order the store shows. */
function ValueRow({
  id,
  value,
  onChange,
  onRemove,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useSortable({ id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform) }}
      className={clsx('flex items-center gap-2', isDragging && 'relative z-10 opacity-60')}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Drag ${value} to reorder`}
        className="shrink-0 cursor-grab touch-none text-ink-tertiary hover:text-ink"
      >
        <GripVertical size={14} />
      </button>
      <Input value={value} onChange={(e) => onChange(e.target.value)} />
      <button
        type="button"
        aria-label={`Remove ${value}`}
        onClick={onRemove}
        className="shrink-0 rounded p-1.5 text-ink-tertiary hover:text-danger"
      >
        <Trash2 size={14} />
      </button>
    </div>
  );
}

export default function VariantsEditor({
  initialOptions,
  initialVariants,
  media,
  newSku,
  onChange,
}: VariantsEditorProps) {
  const [options, setOptions] = useState<OptionState[]>(() =>
    initialOptions.map((o) => ({ ...o, id: crypto.randomUUID(), valueIds: o.values.map(() => crypto.randomUUID()), editing: false, draft: '' })),
  );
  // Carts and orders point at a variant by its place in the list, so the saved
  // variants keep their order; dragging values only changes the order shoppers see.
  const savedOrder = useRef(new Map(initialVariants.map((v, i) => [v.values.join('|'), i])));
  const [openGroups, setOpenGroups] = useState<Set<string>>(() => new Set());
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [variantData, setVariantData] = useState<VariantDataMap>(() => {
    const map: VariantDataMap = {};
    initialVariants.forEach((v) => {
      map[v.values.join('|')] = {
        price: v.price !== undefined && v.price !== null ? String(v.price) : '',
        sku: v.sku ?? '',
        available: isUncounted(v.available) ? '' : String(v.available ?? 0),
        image: v.image ?? null,
      };
    });
    return map;
  });

  const combos = cartesian(options);
  const cleanOptions = options
    .filter((o) => o.name.trim() && o.values.length > 0)
    .map((o) => ({ name: o.name.trim(), values: o.values }));

  useEffect(() => {
    // A variant that has just appeared gets a SKU straight away; the merchant can change it.
    const fresh = combos.filter((combo) => !(combo.join('|') in variantData));
    if (fresh.length) {
      const taken = new Set(
        combos.flatMap((combo) => {
          const sku = variantData[combo.join('|')]?.sku.trim().toLowerCase();
          return sku ? [sku] : [];
        }),
      );
      const added: VariantDataMap = {};
      for (const combo of fresh) added[combo.join('|')] = { ...EMPTY_VARIANT_DATA, sku: newSku(combo, cleanOptions, taken) };
      setVariantData((prev) => ({ ...added, ...prev }));
      return;
    }

    const place = (combo: string[]) => savedOrder.current.get(combo.join('|')) ?? Infinity;
    const variants: VariantRow[] = [...combos]
      .sort((a, b) => place(a) - place(b))
      .map((combo) => {
        const key = combo.join('|');
        const data = variantData[key] ?? EMPTY_VARIANT_DATA;
        return { label: combo.join(' / '), values: combo, ...data };
      });

    onChange(cleanOptions, variants);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options, variantData]);

  function addOption() {
    setOptions((prev) => [
      ...prev,
      { id: crypto.randomUUID(), name: '', values: [], valueIds: [], editing: true, draft: '' },
    ]);
  }

  function updateOption(id: string, patch: Partial<OptionState>) {
    setOptions((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  }

  function removeOption(id: string) {
    setOptions((prev) => prev.filter((o) => o.id !== id));
  }

  function addValue(id: string) {
    setOptions((prev) =>
      prev.map((o) => {
        if (o.id !== id) return o;
        const value = o.draft.trim();
        if (!value || o.values.includes(value)) return { ...o, draft: '' };
        return { ...o, values: [...o.values, value], valueIds: [...o.valueIds, crypto.randomUUID()], draft: '' };
      }),
    );
  }

  function moveValue(id: string, { active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    setOptions((prev) =>
      prev.map((o) => {
        if (o.id !== id) return o;
        const from = o.valueIds.indexOf(String(active.id));
        const to = o.valueIds.indexOf(String(over.id));
        if (from < 0 || to < 0) return o;
        return { ...o, values: arrayMove(o.values, from, to), valueIds: arrayMove(o.valueIds, from, to) };
      }),
    );
  }

  function updateValueAt(id: string, index: number, value: string) {
    // The variants with this value keep their price, stock, SKU, image and place in the saved list.
    const option = options.find((o) => o.id === id);
    const position = options.filter((o) => o.name.trim() && o.values.length > 0).findIndex((o) => o.id === id);
    const from = option?.values[index];
    if (option && position >= 0 && from !== undefined && from !== value && !option.values.includes(value)) {
      const rename = (key: string) => {
        const parts = key.split('|');
        if (parts[position] !== from) return key;
        parts[position] = value;
        return parts.join('|');
      };
      setVariantData((prev) => Object.fromEntries(Object.entries(prev).map(([key, data]) => [rename(key), data])));
      savedOrder.current = new Map([...savedOrder.current].map(([key, place]) => [rename(key), place]));
    }
    setOptions((prev) =>
      prev.map((o) =>
        o.id === id ? { ...o, values: o.values.map((v, i) => (i === index ? value : v)) } : o,
      ),
    );
  }

  function removeValueAt(id: string, index: number) {
    setOptions((prev) =>
      prev.map((o) =>
        o.id === id ? { ...o, values: o.values.filter((_, i) => i !== index), valueIds: o.valueIds.filter((_, i) => i !== index) } : o,
      ),
    );
  }

  function updateVariantField(key: string, field: 'price' | 'sku' | 'available', value: string) {
    setVariantData((prev) => {
      const current = prev[key] ?? EMPTY_VARIANT_DATA;
      return { ...prev, [key]: { ...current, [field]: value } };
    });
  }

  function updateVariantImage(key: string, url: string | null) {
    setVariantData((prev) => {
      const current = prev[key] ?? EMPTY_VARIANT_DATA;
      return { ...prev, [key]: { ...current, image: url } };
    });
  }

  /** Sets a field on every variant of a group, as Shopify's group rows do. */
  function updateGroup(members: string[][], patch: Partial<VariantData>) {
    setVariantData((prev) => {
      const next = { ...prev };
      for (const combo of members) {
        const key = combo.join('|');
        next[key] = { ...(prev[key] ?? EMPTY_VARIANT_DATA), ...patch };
      }
      return next;
    });
  }

  function toggleGroup(value: string) {
    setOpenGroups((prev) => {
      const next = new Set(prev);
      if (next.has(value)) next.delete(value);
      else next.add(value);
      return next;
    });
  }

  // With two or more options, variants are grouped by the first one's value (all the Cherry Red ones).
  const groups =
    cleanOptions.length >= 2
      ? cleanOptions[0].values.map((value) => [value, combos.filter((c) => c[0] === value)] as const).filter(([, members]) => members.length > 0)
      : null;

  function variantRow(combo: string[], label: string, nested: boolean) {
    const key = combo.join('|');
    const data = variantData[key] ?? EMPTY_VARIANT_DATA;
    return (
      <tr key={key} className="border-t border-border">
        <td className={clsx('py-2', nested ? 'pl-8 pr-3' : 'px-3')}>
          <VariantImageCell image={data.image} media={media} onSelect={(url) => updateVariantImage(key, url)} />
        </td>
        <td className={clsx('py-2 text-ink', nested ? 'pl-8 pr-3' : 'px-3')}>{label}</td>
        <td className="px-3 py-2">
          <Input
            value={data.sku}
            onChange={(e) => updateVariantField(key, 'sku', e.target.value)}
            placeholder="Made when you save"
            aria-label={`SKU for ${combo.join(' / ')}`}
            className="w-44 py-1.5 font-mono text-xs"
          />
        </td>
        <td className="px-3 py-2">
          <PriceInput
            value={data.price}
            placeholder="0.00"
            label={`Price for ${combo.join(' / ')}`}
            onChange={(v) => updateVariantField(key, 'price', v)}
          />
        </td>
        <td className="px-3 py-2">
          <Input
            type="number"
            min="0"
            value={data.available}
            onChange={(e) => updateVariantField(key, 'available', e.target.value)}
            placeholder="Not counted"
            aria-label={`Stock for ${combo.join(' / ')}`}
            className="w-24 py-1.5 text-sm"
          />
        </td>
      </tr>
    );
  }

  return (
    <div>
      <h3 className="mb-3 text-sm font-medium text-ink-secondary">Variants</h3>

      {options.length === 0 && (
        <button
          type="button"
          onClick={addOption}
          className="flex items-center gap-1.5 text-sm font-medium text-ink hover:text-link"
        >
          <Plus size={15} />
          Add options like size or color
        </button>
      )}

      {options.length > 0 && (
        <div className="flex flex-col gap-3">
          {options.map((option) => (
            <div key={option.id} className="rounded-md border border-border">
              {option.editing ? (
                <div className="p-3">
                  <div className="mb-3 flex items-start gap-2">
                    <GripVertical size={16} className="mt-2 shrink-0 text-ink-tertiary" />
                    <div className="flex-1">
                      <label className="mb-1 block text-xs font-medium text-ink-secondary">
                        Option name
                      </label>
                      <Input
                        value={option.name}
                        onChange={(e) => updateOption(option.id, { name: e.target.value })}
                        placeholder="Size, Color, Material..."
                      />
                    </div>
                  </div>

                  <div className="ml-6">
                    <label className="mb-1 block text-xs font-medium text-ink-secondary">
                      Option values
                    </label>
                    <p className="mb-2 text-xs text-ink-tertiary">
                      Drag to set the order your store shows them in.
                    </p>
                    <div className="flex flex-col gap-2">
                      <DndContext
                        sensors={sensors}
                        collisionDetection={closestCenter}
                        onDragEnd={(e) => moveValue(option.id, e)}
                      >
                        <SortableContext items={option.valueIds} strategy={verticalListSortingStrategy}>
                          {option.values.map((value, index) => (
                            <ValueRow
                              key={option.valueIds[index]}
                              id={option.valueIds[index]}
                              value={value}
                              onChange={(next) => updateValueAt(option.id, index, next)}
                              onRemove={() => removeValueAt(option.id, index)}
                            />
                          ))}
                        </SortableContext>
                      </DndContext>
                      <div className="flex items-center gap-2">
                        <GripVertical size={14} className="shrink-0 text-transparent" />
                        <Input
                          value={option.draft}
                          onChange={(e) => updateOption(option.id, { draft: e.target.value })}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ',') {
                              e.preventDefault();
                              addValue(option.id);
                            }
                          }}
                          onBlur={() => addValue(option.id)}
                          placeholder="Add a value"
                        />
                        <span className="w-[26px] shrink-0" />
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between">
                    <Button
                      type="button"
                      variant="danger"
                      size="sm"
                      onClick={() => removeOption(option.id)}
                    >
                      Delete
                    </Button>
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={!option.name.trim() || option.values.length === 0}
                      onClick={() => updateOption(option.id, { editing: false })}
                    >
                      Done
                    </Button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => updateOption(option.id, { editing: true })}
                  className="flex w-full items-center justify-between px-3 py-2.5 text-left hover:bg-surface-hover"
                >
                  <span className="text-sm font-medium text-ink">{option.name}</span>
                  <span className="text-sm text-ink-secondary">{option.values.join(', ')}</span>
                </button>
              )}
            </div>
          ))}

          <button
            type="button"
            onClick={addOption}
            className="flex items-center gap-1.5 self-start text-sm font-medium text-ink hover:text-link"
          >
            <Plus size={15} />
            Add another option
          </button>
        </div>
      )}

      {combos.length > 0 && (
        <div className="mt-4 overflow-visible rounded-md border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-secondary text-xs text-ink-tertiary">
              <tr>
                <th className="w-12 px-3 py-2 font-medium" />
                <th className="px-3 py-2 font-medium">Variant</th>
                <th className="px-3 py-2 font-medium">SKU</th>
                <th className="px-3 py-2 font-medium">Price</th>
                <th className="px-3 py-2 font-medium">Available</th>
              </tr>
            </thead>
            <tbody>
              {groups
                ? groups.map(([value, members]) => {
                    const open = openGroups.has(value);
                    const datas = members.map((c) => variantData[c.join('|')] ?? EMPTY_VARIANT_DATA);
                    const shared = (field: 'price' | 'available') => (datas.every((d) => d[field] === datas[0][field]) ? datas[0][field] : null);
                    const price = shared('price');
                    const available = shared('available');
                    const Chevron = open ? ChevronDown : ChevronRight;
                    return (
                      <Fragment key={value}>
                        <tr className="border-t border-border bg-surface-secondary">
                          <td className="px-3 py-2">
                            <VariantImageCell
                              image={datas[0].image}
                              media={media}
                              onSelect={(url) => updateGroup(members, { image: url })}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <button
                              type="button"
                              aria-expanded={open}
                              onClick={() => toggleGroup(value)}
                              className="flex items-center gap-1.5 text-left text-ink hover:text-link"
                            >
                              <Chevron size={14} className="shrink-0 text-ink-tertiary" />
                              <span className="font-medium">{value}</span>
                              <span className="text-xs text-ink-tertiary">
                                {members.length} {members.length === 1 ? 'variant' : 'variants'}
                              </span>
                            </button>
                          </td>
                          <td className="px-3 py-2" />
                          <td className="px-3 py-2">
                            <PriceInput
                              value={price ?? ''}
                              placeholder={price === null ? 'Mixed' : '0.00'}
                              label={`Price for every ${value} variant`}
                              onChange={(v) => updateGroup(members, { price: v })}
                            />
                          </td>
                          <td className="px-3 py-2">
                            <Input
                              type="number"
                              min="0"
                              value={available ?? ''}
                              onChange={(e) => updateGroup(members, { available: e.target.value })}
                              placeholder={available === null ? 'Mixed' : 'Not counted'}
                              aria-label={`Stock for every ${value} variant`}
                              className="w-24 py-1.5 text-sm"
                            />
                          </td>
                        </tr>
                        {open && members.map((combo) => variantRow(combo, combo.slice(1).join(' / '), true))}
                      </Fragment>
                    );
                  })
                : combos.map((combo) => variantRow(combo, combo.join(' / '), false))}
            </tbody>
          </table>
          <div className="border-t border-border bg-surface-secondary px-3 py-2 text-xs text-ink-secondary">
            {combos.length} {combos.length === 1 ? 'variant' : 'variants'} · Total inventory:{' '}
            {combos.reduce((sum, c) => sum + (Number(variantData[c.join('|')]?.available) || 0), 0)}{' '}
            available
            {groups ? ' · A price or stock typed on a group row goes to every variant in it.' : ''}
          </div>
        </div>
      )}
    </div>
  );
}
