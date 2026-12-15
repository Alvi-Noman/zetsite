import { Fragment, type ReactNode } from 'react';
import { demoImage, DEMO_PHOTOS } from './defaultHomepage.js';
import { PRODUCT_CARD_SIZES, ResponsiveImage } from './ResponsiveImage.js';

/**
 * Example cards shown in place of an empty product/collection grid — but
 * ONLY inside the builder canvas (callers gate on `onFieldChange`, which is
 * present only there). Shoppers on the live storefront never see fake
 * products; merchants see what the section will look like once they add
 * their own catalog, instead of a bare "No products yet" line.
 */

const EXAMPLE_PRODUCTS = [
  { photo: DEMO_PHOTOS.knit, alt: DEMO_PHOTOS.rackNeutral, name: 'Knit top', price: '৳1,850', compareAt: '৳2,400' },
  { photo: DEMO_PHOTOS.tote, alt: DEMO_PHOTOS.shopperBags, name: 'Canvas tote', price: '৳950' },
  { photo: DEMO_PHOTOS.sneakerBlack, alt: DEMO_PHOTOS.sneakersColor, name: 'Phantom runner', price: '৳4,200' },
  { photo: DEMO_PHOTOS.headphonesYellow, alt: DEMO_PHOTOS.deskGadgets, name: 'Studio headphones', price: '৳3,500', compareAt: '৳4,100' },
  { photo: DEMO_PHOTOS.watchWhite, alt: DEMO_PHOTOS.smartwatch, name: 'Minimal watch', price: '৳2,900' },
  { photo: DEMO_PHOTOS.amberBottle, alt: DEMO_PHOTOS.serum, name: 'Face oil', price: '৳1,200' },
  { photo: DEMO_PHOTOS.stool, alt: DEMO_PHOTOS.sofaGrey, name: 'Oak stool', price: '৳6,500' },
  { photo: DEMO_PHOTOS.sneakersColor, alt: DEMO_PHOTOS.sneakerBlack, name: 'Court sneaker', price: '৳3,900', compareAt: '৳4,600' },
];

/** One example product, in the shape theme product cards render. */
export interface ExampleProduct {
  title: string;
  image: string;
  secondaryImage: string;
  price: string;
  compareAt?: string;
}

/**
 * Example products for empty grids. In the builder (`labelled`) titles say
 * "Example product — …" so merchants know to replace them; theme previews
 * get clean names.
 */
export function exampleProducts(count: number, labelled = true): ExampleProduct[] {
  return EXAMPLE_PRODUCTS.slice(0, Math.max(1, Math.min(count, EXAMPLE_PRODUCTS.length))).map((p) => ({
    title: labelled ? `Example product — ${p.name}` : p.name,
    image: demoImage(p.photo, 600, 750),
    secondaryImage: demoImage(p.alt, 600, 750),
    price: p.price,
    compareAt: p.compareAt,
  }));
}

const EXAMPLE_COLLECTIONS = [
  { photo: DEMO_PHOTOS.rackNeutral, name: 'New arrivals' },
  { photo: DEMO_PHOTOS.flatlay, name: 'Best sellers' },
  { photo: DEMO_PHOTOS.livingYellowChair, name: 'Home & living' },
  { photo: DEMO_PHOTOS.serum, name: 'Self-care' },
];

function ExampleNotice({ children }: { children: string }) {
  return (
    <p className="mb-4 text-center text-xs text-neutral-500">
      <span className="inline-block max-w-full rounded-lg bg-neutral-100 px-3 py-1 leading-snug">{children}</span>
    </p>
  );
}

export function ExampleProductGrid({
  count = 4,
  gridClassName,
  aspectClass,
  gap = 24,
  showNotice = true,
  renderCard,
}: {
  count?: number;
  gridClassName: string;
  aspectClass: string;
  gap?: number;
  /** The "add products to replace these" hint — for merchants in the builder, not theme previews. */
  showNotice?: boolean;
  /** Draw each example with the theme's own product card instead of the generic one. */
  renderCard?: (product: ExampleProduct, index: number) => ReactNode;
}) {
  const items = exampleProducts(count, showNotice);
  return (
    <div>
      {showNotice ? <ExampleNotice>Example products — add products to your store to replace these</ExampleNotice> : null}
      <div className={gridClassName} style={{ gap }}>
        {items.map((p, i) =>
          renderCard ? (
            <Fragment key={p.title}>{renderCard(p, i)}</Fragment>
          ) : (
            <div key={p.title} className="group block">
              <div className={`relative overflow-hidden rounded-md bg-neutral-100 ${aspectClass || 'aspect-square'}`}>
                <ResponsiveImage
                  sizes={PRODUCT_CARD_SIZES}
                  src={p.image}
                  alt=""
                  className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              </div>
              <p className="mt-3 text-sm font-medium text-neutral-900">{p.title}</p>
              <p className="text-sm text-neutral-500">
                {p.price}
                {p.compareAt ? <s className="ml-2 opacity-60">{p.compareAt}</s> : null}
              </p>
            </div>
          ),
        )}
      </div>
    </div>
  );
}

export function ExampleCollectionGrid({
  count = 3,
  gridClassName,
  aspectClass,
  gap = 24,
}: {
  count?: number;
  gridClassName: string;
  aspectClass: string;
  gap?: number;
}) {
  const items = EXAMPLE_COLLECTIONS.slice(0, Math.max(1, Math.min(count, EXAMPLE_COLLECTIONS.length)));
  return (
    <div>
      <ExampleNotice>Example collections — create collections to replace these</ExampleNotice>
      <div className={gridClassName} style={{ gap }}>
        {items.map((c) => (
          <div key={c.name} className={`group relative overflow-hidden rounded-md bg-neutral-100 ${aspectClass || 'aspect-[4/3]'}`}>
            <ResponsiveImage
              sizes={PRODUCT_CARD_SIZES}
              src={demoImage(c.photo, 800, 1000)}
              alt=""
              className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/0 to-black/0" />
            <span className="absolute bottom-4 left-4 text-lg font-semibold text-white">{c.name}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
