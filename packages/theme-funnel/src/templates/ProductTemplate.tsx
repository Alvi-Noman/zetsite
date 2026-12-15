import { createStoreProductTemplate } from '@zetsite/theme-kit';

// The product page is implemented once in theme-kit (gallery + zoom, options,
// quantity, Add to cart / Buy it now, delivery info, related & recently
// viewed, sticky buy bar, SEO). This theme supplies its skin.
export const ProductTemplate = createStoreProductTemplate({
  primaryButton: 'h-11 rounded-full bg-[color:var(--zs-color-primary,#7c3aed)] px-8 text-sm font-bold text-white transition-colors hover:bg-[color:color-mix(in_srgb,var(--zs-color-primary,#7c3aed)_82%,black)] disabled:cursor-not-allowed disabled:opacity-40',
  secondaryButton: 'h-11 rounded-full border-2 border-[color:var(--zs-color-primary,#7c3aed)] px-8 text-sm font-bold text-[color:var(--zs-color-primary,#7c3aed)] transition-colors hover:bg-[color:var(--zs-color-primary,#7c3aed)] hover:text-white',
  selectedOption: 'border-[color:var(--zs-color-primary,#7c3aed)] bg-[color:var(--zs-color-primary,#7c3aed)] text-white',
  accentText: 'text-[color:var(--zs-color-primary,#7c3aed)]',
  titleClass: 'text-3xl font-bold tracking-tight text-neutral-900',
  headingClass: 'text-xl font-bold text-neutral-900',
  frameClass: 'rounded-lg',
});
