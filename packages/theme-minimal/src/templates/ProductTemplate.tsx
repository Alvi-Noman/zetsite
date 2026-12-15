import { createStoreProductTemplate } from '@zetsite/theme-kit';

// The product page is implemented once in theme-kit (gallery + zoom, options,
// quantity, Add to cart / Buy it now, delivery info, related & recently
// viewed, sticky buy bar, SEO). This theme supplies its skin.
export const ProductTemplate = createStoreProductTemplate({
  primaryButton: 'h-11 rounded-md bg-neutral-900 px-8 text-sm font-medium text-white transition-colors hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40',
  secondaryButton: 'h-11 rounded-md border border-neutral-900 px-8 text-sm font-medium text-neutral-900 transition-colors hover:bg-neutral-900 hover:text-white',
  selectedOption: 'border-neutral-900 bg-neutral-900 text-white',
  accentText: 'text-neutral-900',
  titleClass: 'text-3xl font-semibold tracking-tight text-neutral-900',
  headingClass: 'text-xl font-semibold text-neutral-900',
  frameClass: 'rounded-md',
});
