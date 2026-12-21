import type { ZetThemeId } from '@zetsite/shared';
import { ZET_THEMES } from '@zetsite/shared/zetThemes';
import type { Theme } from '@zetsite/theme-kit';
import { ZET_LOOKS } from './looks.js';
import { createZetTheme } from './theme.js';

/**
 * What a live store loads: no example products or photos. The admin uses
 * ./builder instead, which adds them and the starter homepages.
 */
const NO_EXAMPLES = { categories: [], samples: [] };

export const zetThemes = Object.fromEntries(ZET_THEMES.map((t) => [t.id, createZetTheme(t.id, t.name, ZET_LOOKS[t.id], NO_EXAMPLES)])) as unknown as Record<ZetThemeId, Theme>;
