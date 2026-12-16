import { whenActivated } from '@zetsite/theme-kit';

/** This tab's recording, or 'off' when the visit isn't recorded. */
export const SESSION_KEY = 'zs.recording';

export interface Session {
  id: string;
  since: number;
}

const BOT = /bot|crawl|spider|slurp|lighthouse|pagespeed|headless|facebookexternalhit|preview/i;

/** Shoppers who asked not to be tracked or to save data, robots, and the merchant's own previews. */
function shouldSkip(): boolean {
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean; connection?: { saveData?: boolean; effectiveType?: string } };
  return (
    nav.doNotTrack === '1' ||
    nav.globalPrivacyControl === true ||
    nav.connection?.saveData === true ||
    /2g/.test(nav.connection?.effectiveType ?? '') ||
    nav.webdriver ||
    BOT.test(nav.userAgent) ||
    window.top !== window ||
    new URLSearchParams(window.location.search).has('preview')
  );
}

/** One recording covers the whole visit: the same id is used on every page of this tab. */
async function openSession(url: string): Promise<Session | null> {
  const saved = sessionStorage.getItem(SESSION_KEY);
  if (saved === 'off') return null;
  if (saved) return JSON.parse(saved);
  const res = await fetch(url);
  const on = res.ok && (await res.json()).on === true;
  if (!on) {
    if (res.ok) sessionStorage.setItem(SESSION_KEY, 'off');
    return null;
  }
  const id = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const session = { id, since: Date.now() };
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
  return session;
}

const idle = (run: () => void) => ('requestIdleCallback' in window ? window.requestIdleCallback(run, { timeout: 4000 }) : setTimeout(run, 500));

/**
 * Records this visit for the merchant's Recordings page. The recorder is its
 * own download, fetched only once the page has finished loading and the
 * browser has nothing to do, so it never competes with showing the store.
 */
export function recordVisit(storeSlug: string): () => void {
  let cancelled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const begin = () => {
    timer = setTimeout(() => {
      idle(() => {
        if (cancelled) return;
        const base = `/api/v1/storefront/${storeSlug}/recordings`;
        openSession(base)
          .then(async (session) => {
            if (!session || cancelled) return;
            const { startRecorder } = await import('./recorder');
            if (!cancelled) startRecorder(`${base}/${session.id}`, session);
          })
          .catch(() => {});
      });
    }, 800);
  };
  const cancel = whenActivated(() => {
    if (shouldSkip()) return;
    if (document.readyState === 'complete') begin();
    else window.addEventListener('load', begin, { once: true });
  });
  return () => {
    cancelled = true;
    cancel();
    clearTimeout(timer);
    window.removeEventListener('load', begin);
  };
}
