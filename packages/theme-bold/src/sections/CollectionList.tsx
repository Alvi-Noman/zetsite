import { createCollectionList } from '@zetsite/theme-kit';

export type { CollectionListSettings } from '@zetsite/theme-kit';

// Shared implementation (theme-kit/CollectionList.tsx); this theme only sets
// its spacing, label typography and starting values.
const { schema, CollectionList } = createCollectionList({
  sectionClass: 'px-5 md:px-10 py-16 md:py-24 bg-white',
  headingClass: 'mb-10',
  labelClass: 'zs-font-heading uppercase tracking-wide',
  placeholderClass: 'bg-neutral-100',
  defaults: { cornerRadius: 0, gapDesktop: 4, gapMobile: 4, labelPosition: 'overlay-bottom', overlayOpacity: 40 },
});

export const collectionListSchema = schema;
export { CollectionList };
