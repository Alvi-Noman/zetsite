import type { StorefrontProduct, StorefrontVariant } from './api.js';

// The option buttons of every buy box: one row per option (Color, then Phone
// model), not one button per combination. The choice is still a variant index,
// because carts and checkout keep that; this works out which variant a click means.

/** A variant's value for each option, in the product's option order. */
export function variantValues(v: StorefrontVariant): string[] {
  return v.values?.length ? v.values : v.label.split(' / ');
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

export interface OptionRow {
  name: string;
  values: string[];
}

/**
 * The rows to show, with values in the order the merchant set in the admin.
 * Null when the variants don't line up with the options (old or odd data): show them one by one then.
 */
export function optionRows(product: StorefrontProduct): OptionRow[] | null {
  const options = product.options ?? [];
  const variants = product.variants;
  if (!options.length || !variants.length) return null;
  if (!variants.every((v) => variantValues(v).length === options.length)) return null;
  return options.map((o, i) => {
    const values = [...o.values];
    for (const v of variants) {
      const value = variantValues(v)[i];
      if (value && !values.some((x) => same(x, value))) values.push(value);
    }
    // A value no variant has can't be bought; leave it out.
    return { name: o.name, values: values.filter((x) => variants.some((v) => same(variantValues(v)[i], x))) };
  });
}

/**
 * The variant to switch to when a shopper picks `value` for option `row`: the one
 * that keeps most of their other choices, in stock if there is one.
 */
export function pickVariant(product: StorefrontProduct, current: number, row: number, value: string): number {
  const chosen = product.variants[current] ? variantValues(product.variants[current]) : [];
  let best = -1;
  let bestScore = -1;
  product.variants.forEach((v, i) => {
    const values = variantValues(v);
    if (!same(values[row] ?? '', value)) return;
    // Earlier options matter more: keep the Color before the model.
    let score = v.available > 0 ? 1000 : 0;
    values.forEach((x, k) => {
      if (k !== row && chosen[k] !== undefined && same(x, chosen[k])) score += 2 ** (values.length - k);
    });
    if (score > bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return best >= 0 ? best : current;
}

type ValueState = 'available' | 'soldOut' | 'missing';

/** How `value` would do with the shopper's other choices kept. */
function stateOf(product: StorefrontProduct, current: number, row: number, value: string): ValueState {
  const chosen = product.variants[current] ? variantValues(product.variants[current]) : [];
  const match = product.variants.find((v) => variantValues(v).every((x, k) => same(x, k === row ? value : (chosen[k] ?? ''))));
  if (!match) return 'missing';
  return match.available > 0 ? 'available' : 'soldOut';
}

export interface VariantPickerClasses {
  /** Each option's heading, e.g. "Color: Cherry Red". */
  legend: string;
  /** The chosen value in the heading. */
  legendValue: string;
  /** Every option button. */
  button: string;
  selected: string;
  idle: string;
  /** Sold out with the other choices. */
  soldOut: string;
  /** No such combination: picking it changes the other choices. */
  missing: string;
}

export function VariantPicker({
  product,
  variantIndex,
  onSelect,
  classes,
  optionWord = 'Option',
}: {
  product: StorefrontProduct;
  variantIndex: number;
  onSelect: (index: number) => void;
  classes: VariantPickerClasses;
  /** Heading when a product's variants have no option names. */
  optionWord?: string;
}) {
  const variants = product.variants;
  if (variants.length < 2) return null;
  const rows = optionRows(product);
  const variant = variants[variantIndex];

  if (!rows) {
    return (
      <fieldset>
        <legend className={classes.legend}>
          {product.options?.length ? product.options.map((o) => o.name).join(' / ') : optionWord}: <span className={classes.legendValue}>{variant?.label}</span>
        </legend>
        <div className="flex flex-wrap gap-2">
          {variants.map((v, i) => (
            <button
              key={`${v.label}-${i}`}
              type="button"
              aria-pressed={i === variantIndex}
              onClick={() => onSelect(i)}
              className={`${classes.button} ${i === variantIndex ? classes.selected : classes.idle} ${v.available > 0 ? '' : classes.soldOut}`}
            >
              {v.label}
            </button>
          ))}
        </div>
      </fieldset>
    );
  }

  const chosen = variant ? variantValues(variant) : [];
  return (
    <div className="space-y-4">
      {rows.map((row, r) => (
        <fieldset key={row.name + r}>
          <legend className={classes.legend}>
            {row.name}: <span className={classes.legendValue}>{chosen[r]}</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {row.values.map((value) => {
              const selected = same(chosen[r] ?? '', value);
              const state = selected ? (variant && variant.available > 0 ? 'available' : 'soldOut') : stateOf(product, variantIndex, r, value);
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onSelect(pickVariant(product, variantIndex, r, value))}
                  className={`${classes.button} ${selected ? classes.selected : classes.idle} ${state === 'soldOut' ? classes.soldOut : state === 'missing' ? classes.missing : ''}`}
                >
                  {value}
                </button>
              );
            })}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
