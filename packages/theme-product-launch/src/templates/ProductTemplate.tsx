import { createStoreProductTemplate } from '@zetsite/theme-kit';

// The product page is implemented once in theme-kit (gallery + zoom, options,
// quantity, Add to cart / Buy it now, delivery info, related & recently
// viewed, sticky buy bar, SEO). This theme supplies its skin.
export const ProductTemplate = createStoreProductTemplate({
  primaryButton: 'h-11 rounded-full bg-yellow-700 px-8 text-sm font-bold text-white transition-colors hover:bg-yellow-800 disabled:cursor-not-allowed disabled:opacity-40',
  secondaryButton: 'h-11 rounded-full border-2 border-yellow-700 px-8 text-sm font-bold text-yellow-700 transition-colors hover:bg-yellow-700 hover:text-white',
  selectedOption: 'border-yellow-700 bg-yellow-700 text-white',
  accentText: 'text-yellow-700',
  titleClass: 'text-3xl font-bold tracking-tight text-neutral-900',
  headingClass: 'text-xl font-bold text-neutral-900',
  frameClass: 'rounded-lg',
});
