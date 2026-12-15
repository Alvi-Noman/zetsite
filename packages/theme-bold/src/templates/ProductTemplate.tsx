import { createStoreProductTemplate } from '@zetsite/theme-kit';

// The product page is implemented once in theme-kit (gallery + zoom, options,
// quantity, Add to cart / Buy it now, delivery info, related & recently
// viewed, sticky buy bar, SEO). This theme supplies its skin.
export const ProductTemplate = createStoreProductTemplate({
  primaryButton: 'h-12 bg-black px-8 text-sm font-bold uppercase tracking-widest text-white transition-colors hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-40',
  secondaryButton: 'h-12 border-2 border-black px-8 text-sm font-bold uppercase tracking-widest text-black transition-colors hover:bg-black hover:text-white',
  selectedOption: 'border-black bg-black text-white',
  accentText: 'text-red-600',
  titleClass: 'text-4xl font-black uppercase tracking-tight text-neutral-900',
  headingClass: 'text-2xl font-black uppercase tracking-tight text-neutral-900',
  frameClass: 'border border-black',
});
