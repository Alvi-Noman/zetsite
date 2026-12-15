// Built on the shared section kit; this theme's look is the 'press' design style.
import { createKitMultiColumn, type KitColumnsSettings } from '@zetsite/theme-kit';

const kit = createKitMultiColumn('press');

export type MultiColumnSettings = KitColumnsSettings;
export const multiColumnSchema = kit.schema;
export const MultiColumn = kit.Component;
