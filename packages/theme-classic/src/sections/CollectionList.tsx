import { createCollectionList } from '@zetsite/theme-kit';

export type { CollectionListSettings } from '@zetsite/theme-kit';

// Shared implementation (theme-kit/CollectionList.tsx); this theme only sets
// its spacing, label typography and starting values.
const { schema, CollectionList } = createCollectionList({
  sectionClass: 'px-6 py-16',
  headingClass: 'mb-10',
  labelClass: 'font-medium',
  placeholderClass: 'bg-neutral-100',
  defaults: { cornerRadius: 8 },
});

export const collectionListSchema = schema;
export { CollectionList };
