// SKUs made for products and variants that don't have one, so every variant a
// store sells can be told apart in orders, stock counts and supplier sheets.
// The admin fills them in as variants appear; the server fills in any still
// empty when a product is saved. Neither ever changes a SKU that's already set.
//
//   product:  <store>-<words from the title>-<4 digits>   VIN-MAGALU-1768
//   variant:  <product SKU>-<one code per option value>   VIN-MAGALU-1768-CHERED-IP14P

const STOP = new Set([
  'a', 'an', 'and', 'the', 'of', 'for', 'with', 'to', 'in', 'on', 'by', 'new', 'premium', 'luxury', 'best', 'high', 'quality',
  'case', 'cover', 'phone', 'iphone', 'samsung', 'galaxy',
]);

/** Short forms for words that are common in option values. */
const SHORT: Record<string, string> = {
  for: '', galaxy: '', iphone: 'IP', samsung: 'S', pro: 'P', max: 'M', promax: 'PM', plus: 'PL', ultra: 'U', mini: 'MN',
  lite: 'L', small: 'S', medium: 'M', large: 'L', xlarge: 'XL', extra: 'X', pack: 'PK', piece: 'PC', pieces: 'PC', set: 'SET',
};

const words = (text: string) => text.toLowerCase().match(/[a-z]+|\d+/g) ?? [];

/** Up to three capital letters from the store's name, e.g. "VIN" for Vintek. Empty if it has no Latin letters. */
export function storeSkuPrefix(storeName: string | null | undefined): string {
  return (storeName ?? '').replace(/[^a-z]/gi, '').slice(0, 3).toUpperCase();
}

/** A new product SKU from its title. Random digits keep two products with similar titles apart. */
export function productSku(title: string, storeName?: string | null, random: () => number = Math.random): string {
  const kept = words(title).filter((w) => !/^\d+$/.test(w) && w.length > 2 && !STOP.has(w));
  const key = kept.slice(0, 2).map((w) => w.slice(0, 3).toUpperCase()).join('') || 'ITEM';
  const digits = String(1000 + Math.floor(random() * 9000));
  return [storeSkuPrefix(storeName), key, digits].filter(Boolean).join('-');
}

/**
 * A short code for one option value: "Cherry Red" -> CHERED, "For iPhone 14 Pro" -> IP14P, "XL" -> XL.
 * A value without Latin letters or digits (in Bangla, say) gets its place in the option instead: 01, 02...
 */
export function valueSkuCode(value: string, place: number): string {
  const parts = words(value);
  if (!parts.length) return String(place + 1).padStart(2, '0');
  const short = parts.length === 1 && parts[0].length <= 3;
  const code = short
    ? parts[0].toUpperCase()
    : parts.map((w) => (/^\d+$/.test(w) ? w : (SHORT[w] ?? w.slice(0, 3).toUpperCase()))).join('');
  return (code || parts.join('').slice(0, 3).toUpperCase()).slice(0, 10);
}

/**
 * A variant's SKU: the product's SKU and a code for each of its values. `taken` holds the SKUs
 * already in use on this product; the new one is added to it, with a number on the end if needed.
 */
export function variantSku(base: string, values: string[], options: { values: string[] }[], taken: Set<string>): string {
  const codes = values.map((value, i) => {
    const list = options[i]?.values ?? [];
    const place = list.findIndex((v) => v.trim().toLowerCase() === value.trim().toLowerCase());
    return valueSkuCode(value, place >= 0 ? place : i);
  });
  const sku = [base, ...codes].filter(Boolean).join('-');
  let candidate = sku;
  for (let n = 2; taken.has(candidate.toLowerCase()); n += 1) candidate = `${sku}-${n}`;
  taken.add(candidate.toLowerCase());
  return candidate;
}
