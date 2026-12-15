import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { googleFontsHrefs, type ThemeGlobalSettings, type ThemeId } from '@zetsite/theme-kit';
// Self-hosted, same-origin fonts instead of a fonts.googleapis.com request —
// one variable-font file covers every Inter weight the themes use.
import '@fontsource-variable/inter';
import '@fontsource/noto-sans-bengali/400.css';
import '@fontsource/noto-sans-bengali/500.css';
import '@fontsource/noto-sans-bengali/600.css';
import '@fontsource/noto-sans-bengali/700.css';
import '@fontsource/noto-sans-bengali/800.css';
import '@fontsource/noto-sans-bengali/900.css';
// After the faces above on purpose: a ~750-byte face for just the ৳ sign.
import './fonts/taka.css';
import './index.css';
import App from './App';
import { preloadTheme } from './hooks/useThemeById';

// The boot script in index.html has usually fetched this page's data by now.
// Start its Google Fonts stylesheet before React and the theme code even run;
// ThemeDesignStyles renders the same URL later, which the browser reuses.
declare global {
  interface Window {
    __zsBoot?: { ready?: Promise<void>; page?: { globalSettings?: ThemeGlobalSettings | null } };
    __zsEarly?: { last: { button?: HTMLElement; form?: HTMLFormElement } | null; onEvent: (e: Event) => void };
  }
}
function startPageFonts() {
  const fonts = window.__zsBoot?.page?.globalSettings?.fonts;
  if (!fonts) return;
  for (const href of googleFontsHrefs([fonts.heading, fonts.body, fonts.button, fonts.nav])) {
    if (document.querySelector(`link[rel="stylesheet"][href="${CSS.escape(href)}"]`)) continue;
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = href;
    document.head.appendChild(link);
  }
}
startPageFonts();
window.__zsBoot?.ready?.then(startPageFonts);

const root = document.getElementById('root')!;
const page = window.__ZS_PAGE__;

function tree(initialSlug?: string, onLive?: () => void) {
  return (
    <StrictMode>
      <BrowserRouter>
        <App initialSlug={initialSlug} onLive={onLive} />
      </BrowserRouter>
    </StrictMode>
  );
}

/**
 * Text typed, and buttons pressed, after the server's HTML appeared but
 * before React was attached: hand them to React so nothing a fast shopper
 * did is lost.
 */
function replayEarlyInput(typed: [HTMLInputElement | HTMLTextAreaElement, string][]) {
  for (const [field, value] of typed) {
    if (!field.isConnected) continue;
    // React remembers the last value it saw and ignores "changes" to the same
    // one, so reset what it remembers before announcing the typed text.
    field.value = value;
    (field as { _valueTracker?: { setValue(v: string): void } })._valueTracker?.setValue('');
    field.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const early = window.__zsEarly;
  if (!early) return;
  document.removeEventListener('submit', early.onEvent, true);
  document.removeEventListener('click', early.onEvent, true);
  delete window.__zsEarly;
  const { button, form } = early.last ?? {};
  // After the state updates from the typed text have been applied.
  setTimeout(() => {
    if (button?.isConnected) button.click();
    else if (form?.isConnected) form.requestSubmit();
  }, 0);
}

if (page) {
  // Server-rendered: the page is already on screen, React only attaches to
  // it. The theme code must be here first or the first render wouldn't match.
  Promise.all(page.themes.map((id) => preloadTheme(id as ThemeId)))
    .catch(() => undefined)
    .then(() => {
      const typed = [...root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>('input, textarea')]
        .filter((f) => f.type !== 'checkbox' && f.type !== 'radio' && f.value !== f.defaultValue)
        .map((f): [HTMLInputElement | HTMLTextAreaElement, string] => [f, f.value]);
      hydrateRoot(root, tree(page.slug, () => setTimeout(() => replayEarlyInput(typed), 0)), {
        onRecoverableError: (error) => console.warn('[storefront] server and browser rendered differently:', error),
      });
    });
} else {
  createRoot(root).render(tree());
}
