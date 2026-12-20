/** ZetSales sends a huge number for a variant nobody gave a quantity. It means "not counted", so it's never shown. */
export const isUncounted = (available: number | null | undefined): boolean => (available ?? 0) >= 900_000;
