import { useEffect, useId, useRef, useState } from 'react';
import type { PageSection, ThemeGlobalSettings } from '@zetsite/shared';
import { renderSections, ThemeDesignStyles, ZS_PAGE_CONTAINER_STYLE, type Theme } from '@zetsite/theme-kit';

/**
 * A live, scaled-down render of real theme sections — used for theme cards
 * and the active-theme preview instead of screenshots or an iframe (which
 * needs the storefront server running and the page published).
 *
 * The page is laid out at `pageWidth` (1280 = desktop, 390 = phone) and
 * scaled to fit the box. `zs-canvas` makes Tailwind breakpoints follow that
 * page width rather than the browser window (see postcss-canvas-breakpoints).
 */
export default function ThemePreview({
  theme,
  sections,
  storeSlug,
  pageWidth = 1280,
  design,
}: {
  theme: Theme;
  /** Design settings (fonts, buttons…); defaults to the theme's own. */
  design?: ThemeGlobalSettings;
  sections: PageSection[];
  storeSlug: string;
  pageWidth?: number;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  // Several previews share a page, so each scopes its theme's fonts/colors to itself.
  const scopeClass = `zs-tp-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const [scale, setScale] = useState(0);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const ro = new ResizeObserver(([entry]) => setScale(entry.contentRect.width / pageWidth));
    ro.observe(box);
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '200px' },
    );
    io.observe(box);
    return () => {
      ro.disconnect();
      io.disconnect();
    };
  }, [pageWidth]);

  return (
    <div ref={boxRef} className="relative h-full w-full overflow-hidden bg-white" aria-hidden>
      {visible && scale > 0 ? (
        <div
          // inert: previews are pictures, not something to click or tab into.
          // (Set via ref: this React version doesn't know the attribute.)
          ref={(el) => el?.setAttribute('inert', '')}
          className={`zs-canvas ${scopeClass} pointer-events-none absolute left-0 top-0 select-none`}
          style={{ width: pageWidth, transform: `scale(${scale})`, transformOrigin: 'top left', ...ZS_PAGE_CONTAINER_STYLE }}
        >
          <ThemeDesignStyles settings={design ?? theme.defaultGlobalSettings} scope={`.${scopeClass}`} />
          {renderSections(sections, theme, storeSlug, { ignoreSchedule: true, showFallback: false })}
        </div>
      ) : (
        <div className="h-full w-full animate-pulse bg-surface-secondary" />
      )}
    </div>
  );
}
