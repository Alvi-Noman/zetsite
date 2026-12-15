// Built on the shared section kit; this theme's look is the 'clinical' design style.
import { createKitFeaturedCollection, type KitProductsSettings } from '@zetsite/theme-kit';

const kit = createKitFeaturedCollection('clinical');

export type FeaturedCollectionSettings = KitProductsSettings;
export const featuredCollectionSchema = kit.schema;
export const FeaturedCollection = kit.Component;
