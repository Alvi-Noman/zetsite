import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { CartDrawer, mergeGlobalSettings, renderSections, ThemeDesignStyles, THEME_SCOPE_CLASS, type Theme, type ThemeId } from '@zetsite/theme-kit';
import type { PageSection, ThemeGlobalSettings } from '@zetsite/shared';
import { fetchPublishedPage, peekLandingPage, peekPublishedPage } from '../lib/api';
import { importedPageOf } from '../lib/importedPage';
import { Isolated } from './Isolated';
import { useThemeById } from '../hooks/useThemeById';
import { CodedStorePage } from './CodedStorePage';

/**
 * Store-wide "chrome" for every non-home page (product, collection, cart):
 * the merchant's real announcement bar + header above and footer below,
 * taken from the published homepage so navigation is identical everywhere.
 * Previously these pages rendered with no header/footer at all — a dead end
 * with no way to navigate or reach the cart.
 */

const TOP_TYPES = new Set(['announcementBar', 'header']);
const BOTTOM_TYPES = new Set(['footer']);

interface StoreShell {
  theme: Theme | undefined;
  top: PageSection[];
  bottom: PageSection[];
  accentColor: string;
  storeName: string;
  logoUrl: string;
  /** The store uses a coded theme, which draws its own header and footer. */
  coded: boolean;
}

const ShellContext = createContext<StoreShell | null>(null);

export function useStoreShell(): StoreShell | null {
  return useContext(ShellContext);
}

/** Loads the published homepage once and exposes its chrome; also mounts the cart drawer. */
export function StoreShellProvider({ storeSlug, children }: { storeSlug: string; children: ReactNode }) {
  // Landing pages don't show any of this, so the server isn't asked for it there.
  const { pathname } = useLocation();
  const isLandingPage = pathname.startsWith('/pages/');
  // An imported page orders straight from its form and has no cart.
  // Worked out once per address: the server's data is gone after the first render.
  const imported = useMemo(
    () => isLandingPage && !!importedPageOf(peekLandingPage(storeSlug, decodeURIComponent(pathname.slice(7).split('/')[0]))?.sections ?? []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [storeSlug, pathname],
  );
  const [embedded] = useState(() => (isLandingPage ? undefined : peekPublishedPage(storeSlug, 'home')));
  const [themeId, setThemeId] = useState<ThemeId | undefined>(embedded === undefined ? undefined : (embedded?.themeId ?? 'minimal'));
  const [sections, setSections] = useState<PageSection[]>(embedded?.sections ?? []);
  const [accentColor, setAccentColor] = useState(embedded?.globalSettings?.colors?.primary ?? '#111111');
  const [storeName, setStoreName] = useState(embedded?.store?.name ?? '');
  const [coded, setCoded] = useState(!!embedded?.coded);
  const [savedDesign, setSavedDesign] = useState<ThemeGlobalSettings | null>(embedded?.globalSettings ?? null);
  // Landing pages (/pages/*) carry their own theme + design settings, so the
  // store theme isn't downloaded there at all.
  const theme = useThemeById(isLandingPage || coded ? undefined : themeId);

  useEffect(() => {
    let cancelled = false;
    fetchPublishedPage(storeSlug, 'home').then((page) => {
      if (cancelled) return;
      setThemeId((page?.themeId as ThemeId) ?? 'minimal');
      setSections(page?.sections ?? []);
      if (page?.globalSettings?.colors?.primary) setAccentColor(page.globalSettings.colors.primary);
      setSavedDesign(page?.globalSettings ?? null);
      setStoreName(page?.store?.name ?? '');
      setCoded(!!page?.coded);
    });
    return () => {
      cancelled = true;
    };
  }, [storeSlug]);

  const header = sections.find((s) => s.type === 'header');
  const value: StoreShell = {
    theme,
    top: sections.filter((s) => TOP_TYPES.has(s.type)),
    bottom: sections.filter((s) => BOTTOM_TYPES.has(s.type)),
    accentColor,
    storeName: (header?.settings.storeName as string) || storeName,
    logoUrl: (header?.settings.logoUrl as string) || '',
    coded,
  };

  return (
    <ShellContext.Provider value={value}>
      {theme && !isLandingPage ? <ThemeDesignStyles settings={mergeGlobalSettings(theme.defaultGlobalSettings, savedDesign)} paintPage /> : null}
      {/* display:contents — a pure scope for the theme's fonts/buttons, no layout box. */}
      <div className={isLandingPage ? undefined : THEME_SCOPE_CLASS} style={{ display: 'contents' }}>
        {children}
        {imported ? null : (
          <Isolated>
            <CartDrawer storeSlug={storeSlug} accentColor={accentColor} />
          </Isolated>
        )}
      </div>
    </ShellContext.Provider>
  );
}

/** Wraps a page in the store's header/footer. `codedPage` is set for pages a coded theme frames but the store draws (the cart). */
export function StoreLayout({ storeSlug, codedPage, children }: { storeSlug: string; codedPage?: 'cart'; children: ReactNode }) {
  const shell = useStoreShell();
  if (shell?.coded) {
    // Product and collection pages draw the coded theme themselves.
    return codedPage ? <CodedStorePage storeSlug={storeSlug} page={codedPage}>{children}</CodedStorePage> : <>{children}</>;
  }
  const theme = shell?.theme;
  return (
    <div className="flex min-h-screen flex-col">
      {theme && shell?.top.length ? renderSections(shell.top, theme, storeSlug, { showFallback: false }) : null}
      <main className="flex-1">{children}</main>
      {theme && shell?.bottom.length ? renderSections(shell.bottom, theme, storeSlug, { showFallback: false }) : null}
    </div>
  );
}
