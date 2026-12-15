import { createStoreProductTemplate } from '@zetsite/theme-kit';

// The product page is implemented once in theme-kit (gallery + zoom, options,
// quantity, Add to cart / Buy it now, delivery info, related & recently
// viewed, sticky buy bar, SEO). This theme supplies its skin.
export const ProductTemplate = createStoreProductTemplate({
  primaryButton: 'h-11 rounded-full bg-[color:color-mix(in_srgb,var(--zs-color-accent,#065f46)_82%,black)] px-8 text-sm font-bold text-white transition-colors hover:bg-[color:color-mix(in_srgb,var(--zs-color-accent,#065f46)_70%,black)] disabled:cursor-not-allowed disabled:opacity-40',
  secondaryButton: 'h-11 rounded-full border-2 border-[color:color-mix(in_srgb,var(--zs-color-accent,#065f46)_82%,black)] px-8 text-sm font-bold text-[color:color-mix(in_srgb,var(--zs-color-accent,#065f46)_82%,black)] transition-colors hover:bg-[color:color-mix(in_srgb,var(--zs-color-accent,#065f46)_82%,black)] hover:text-white',
  selectedOption: 'border-[color:color-mix(in_srgb,var(--zs-color-accent,#065f46)_82%,black)] bg-[color:color-mix(in_srgb,var(--zs-color-accent,#065f46)_82%,black)] text-white',
  accentText: 'text-[color:color-mix(in_srgb,var(--zs-color-accent,#065f46)_82%,black)]',
  titleClass: 'font-serif text-4xl font-normal tracking-tight text-neutral-900',
  headingClass: 'font-serif text-2xl font-normal text-neutral-900',
  frameClass: 'rounded-lg',
});
