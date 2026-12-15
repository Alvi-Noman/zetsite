import { createStoreProductTemplate, type ProductTemplateProps } from '@zetsite/theme-kit';

// The product page is implemented once in theme-kit (gallery + zoom, options,
// quantity, Add to cart / Buy it now, delivery info, related & recently
// viewed, sticky buy bar, SEO). This theme supplies its skin.
const LightProductTemplate = createStoreProductTemplate({
  primaryButton: 'h-12 bg-[var(--zs-color-accent,#FF3D2E)] px-8 text-sm font-bold uppercase tracking-widest text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40',
  secondaryButton: 'h-12 border-2 border-black px-8 text-sm font-bold uppercase tracking-widest text-black transition-colors hover:bg-black hover:text-white',
  selectedOption: 'border-black bg-black text-white',
  accentText: 'text-[color:var(--zs-color-accent,#FF3D2E)]',
  titleClass: 'text-4xl font-black uppercase tracking-tight text-neutral-900',
  headingClass: 'text-2xl font-black uppercase tracking-tight text-neutral-900',
  frameClass: 'border border-black',
});

// The shared product page is designed for light pages; on this dark theme it
// sits on a light panel so its text stays readable.
export function ProductTemplate(props: ProductTemplateProps) {
  return (
    <div className="bg-white text-neutral-900">
      <LightProductTemplate {...props} />
    </div>
  );
}
