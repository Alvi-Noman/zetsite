// The browser half of checkout fraud protection (the server half is
// services/api-service/src/utils/fraud.ts). Every order form sends its order
// through submitStorefrontOrder, which adds what this collects:
//
// - deviceId: a random id kept in localStorage, so the server can count orders
//   per device and the merchant can block one.
// - formMs: how long since the shopper started on the form. Bots fill and
//   submit in well under a second; orders posted straight to the API have none.
// - turnstileToken: Cloudflare Turnstile's proof that this is a person. It runs
//   invisibly and only shows a checkbox to a visitor it finds suspicious.
//
// Nothing loads until a shopper first touches a form field, so browsing a store
// costs nothing extra.

const DEVICE_KEY = 'zs_did';
const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
/** How long a submit waits for a bot check still running. */
const TOKEN_WAIT_MS = 4000;

interface TurnstileApi {
  render(el: HTMLElement, options: Record<string, unknown>): string;
  reset(widgetId: string): void;
  remove(widgetId: string): void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

let installedFor: string | null = null;
let firstInputAt: number | null = null;
let warming: Promise<void> | null = null;
let widgetId: string | null = null;
let token: string | null = null;
let tokenWaiters: ((t: string | null) => void)[] = [];
/** Set when the check can't run here (no key, blocked script, domain not allowed). */
let unavailable = false;

function deviceId(): string | null {
  try {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id || !/^[A-Za-z0-9-]{8,64}$/.test(id)) {
      id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
  } catch {
    return null;
  }
}

function settle(value: string | null) {
  token = value;
  const waiters = tokenWaiters;
  tokenWaiters = [];
  waiters.forEach((w) => w(value));
}

function loadScript(): Promise<void> {
  if (window.turnstile) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('turnstile script failed'));
    document.head.appendChild(script);
  });
}

async function warm(storeSlug: string): Promise<void> {
  try {
    const res = await fetch(`/api/v1/storefront/${storeSlug}/checkout-protection`);
    const data = await res.json().catch(() => null);
    const siteKey: string | null = data?.turnstileSiteKey ?? null;
    if (!siteKey) {
      unavailable = true;
      settle(null);
      return;
    }
    await loadScript();
    if (!window.turnstile) throw new Error('turnstile missing');
    // Bottom centre, empty unless Turnstile needs the visitor to tick a box.
    const box = document.createElement('div');
    box.setAttribute('data-zs-turnstile', '');
    box.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:2147483647;';
    document.body.appendChild(box);
    widgetId = window.turnstile.render(box, {
      sitekey: siteKey,
      appearance: 'interaction-only',
      'refresh-expired': 'auto',
      callback: (t: string) => settle(t),
      'expired-callback': () => {
        token = null;
      },
      'error-callback': () => {
        unavailable = true;
        settle(null);
        return true;
      },
    });
  } catch {
    unavailable = true;
    settle(null);
  }
}

function startWarming(storeSlug: string) {
  if (!warming) warming = warm(storeSlug);
}

/**
 * Watches for the shopper's first touch of a form field on this store, to time
 * the form and start the bot check early. Safe to call more than once.
 */
export function startCheckoutProtection(storeSlug: string): void {
  if (typeof document === 'undefined' || !storeSlug || installedFor === storeSlug) return;
  installedFor = storeSlug;
  const onFocus = (e: Event) => {
    const el = e.target as HTMLElement | null;
    if (!el || !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
    if (firstInputAt === null) firstInputAt = Date.now();
    startWarming(storeSlug);
  };
  document.addEventListener('focusin', onFocus, true);
}

async function takeToken(storeSlug: string): Promise<string | null> {
  startWarming(storeSlug);
  if (!token && !unavailable) {
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, TOKEN_WAIT_MS);
      tokenWaiters.push(() => {
        clearTimeout(timer);
        resolve();
      });
    });
  }
  const used = token;
  // A token works once: start on a fresh one for any retry.
  if (used && widgetId && window.turnstile) {
    token = null;
    try {
      window.turnstile.reset(widgetId);
    } catch {
      /* the next submit just goes without */
    }
  }
  return used;
}

/** What an order request carries for the fraud checks. */
export async function checkoutProtectionFields(
  storeSlug: string,
): Promise<{ deviceId?: string; formMs?: number; turnstileToken?: string }> {
  if (typeof window === 'undefined') return {};
  startCheckoutProtection(storeSlug);
  const now = Date.now();
  // A shopper who typed before the page's script was ready has no first
  // touch recorded: time on the page is the closest honest figure.
  const formMs = firstInputAt !== null ? now - firstInputAt : Math.round(performance.now());
  const turnstileToken = await takeToken(storeSlug);
  const id = deviceId();
  return { ...(id ? { deviceId: id } : {}), formMs, ...(turnstileToken ? { turnstileToken } : {}) };
}
