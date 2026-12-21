import type { ZetThemeId } from '@zetsite/shared';
import { ZET_THEMES } from '@zetsite/shared/zetThemes';
import type { StarterTemplate, Theme } from '@zetsite/theme-kit';
import { demoOf, starterOf, type ZetContent } from './content/build.js';
import * as part1 from './content/part1.js';
import * as part2 from './content/part2.js';
import * as part3 from './content/part3.js';
import { ZET_LOOKS } from './looks.js';
import { createZetTheme } from './theme.js';

/**
 * What the admin loads: the same themes as ./index, with example products for
 * previews, and a starter homepage for each industry.
 */

const CONTENT: Record<string, ZetContent> = { ...part1, ...part2, ...part3 };
const contentOf = (id: ZetThemeId) => CONTENT[id.slice('zet-'.length)];

const perTheme = <T>(make: (id: ZetThemeId, name: string) => T) => Object.fromEntries(ZET_THEMES.map((t) => [t.id, make(t.id, t.name)])) as unknown as Record<ZetThemeId, T>;

export const zetThemes: Record<ZetThemeId, Theme> = perTheme((id, name) => createZetTheme(id, name, ZET_LOOKS[id], demoOf(contentOf(id))));

export const zetStarterTemplates: Record<ZetThemeId, StarterTemplate[]> = perTheme((id) => [starterOf(id, contentOf(id))]);

/** For the theme library: what each theme is for, and words to find it by. */
export const ZET_LIBRARY = ZET_THEMES.map((t) => ({ ...t, blurb: contentOf(t.id).blurb, keywords: contentOf(t.id).keywords }));
