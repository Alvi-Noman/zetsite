/** Up to three capital letters from the store's name, e.g. "VIN" for Vintek. Empty if it has no Latin letters. */
export declare function storeSkuPrefix(storeName: string | null | undefined): string;
/** A new product SKU from its title. Random digits keep two products with similar titles apart. */
export declare function productSku(title: string, storeName?: string | null, random?: () => number): string;
/**
 * A short code for one option value: "Cherry Red" -> CHERED, "For iPhone 14 Pro" -> IP14P, "XL" -> XL.
 * A value without Latin letters or digits (in Bangla, say) gets its place in the option instead: 01, 02...
 */
export declare function valueSkuCode(value: string, place: number): string;
/**
 * A variant's SKU: the product's SKU and a code for each of its values. `taken` holds the SKUs
 * already in use on this product; the new one is added to it, with a number on the end if needed.
 */
export declare function variantSku(base: string, values: string[], options: {
    values: string[];
}[], taken: Set<string>): string;
