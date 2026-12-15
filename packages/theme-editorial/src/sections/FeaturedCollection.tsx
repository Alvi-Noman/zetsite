// Built on the shared section kit; this theme's look is the 'editorial' design style.
import { createKitFeaturedCollection, type KitProductsSettings } from '@zetsite/theme-kit';

const kit = createKitFeaturedCollection('editorial');

export type FeaturedCollectionSettings = KitProductsSettings;
export const featuredCollectionSchema = kit.schema;
export const FeaturedCollection = kit.Component;
