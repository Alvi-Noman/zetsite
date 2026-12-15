// Built on the shared section kit; this theme's look is the 'tech' design style.
import { createKitFeaturedCollection, type KitProductsSettings } from '@zetsite/theme-kit';

const kit = createKitFeaturedCollection('tech');

export type FeaturedCollectionSettings = KitProductsSettings;
export const featuredCollectionSchema = kit.schema;
export const FeaturedCollection = kit.Component;
