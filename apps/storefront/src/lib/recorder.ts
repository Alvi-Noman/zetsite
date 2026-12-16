import { record } from '@rrweb/record';
import { SESSION_KEY, type Session } from './recordVisit';

// Records what a shopper sees and does as changes to the page (not video), so
// merchants can find out why visitors leave without ordering.
//
// Nothing personal may leave the browser: everything typed into any field is
// replaced by dots here, before it is sent, and so is text inside
// `data-private` elements. Put `data-private` on anything new that shows a
// shopper's name, phone, address or note back to them.

const SEND_EVERY_MS = 8_000;
/** Nobody touching the page for this long: pause until they're back. */
const IDLE_MS = 60_000;
const MAX_VISIT_MS = 30 * 60_000;
// Browsers refuse larger requests from a page that is closing.
const MAX_CLOSING_BYTES = 60_000;

interface ReplayEvent {
  type: number;
  data: unknown;
  timestamp: number;
}

const dots = (text: string) => text.replace(/\S/g, '•');

/** The page's address without order numbers, search text or ad tracking codes. */
function currentPath(): string {
  const { pathname } = window.location;
  return pathname.startsWith('/order-confirmed') ? '/order-confirmed' : pathname;
}

function cameFrom(): string | undefined {
  if (new URLSearchParams(window.location.search).has('fbclid')) return 'facebook.com';
  try {
    const { hostname } = new URL(document.referrer);
    return hostname && hostname !== window.location.hostname ? hostname.replace(/^(www|m|l|lm)\./, '') : undefined;
  } catch {
    return undefined;
  }
}

let running = false;

export function startRecorder(url: string, session: Session) {
  if (running) return;
  running = true;

  let events: ReplayEvent[] = [];
  let stop: (() => void) | undefined;
  let path = '';
  let from = cameFrom();
  let touchedAt = Date.now();

  function begin() {
    if (stop) return;
    path = '';
    touchedAt = Date.now();
    stop = record({
      emit(event) {
        const e = event as ReplayEvent;
        if (e.type === 4) (e.data as { href: string }).href = window.location.origin + currentPath();
        // Moving between pages inside the store doesn't reload, so note it here.
        if (path !== currentPath()) {
          path = currentPath();
          events.push({ type: 5, data: { tag: 'page', payload: { path, from } }, timestamp: e.timestamp });
          from = undefined;
        }
        events.push(e);
      },
      maskAllInputs: true,
      maskInputFn: dots,
      maskTextSelector: '[data-private], [data-private] *',
      maskTextFn: dots,
      slimDOMOptions: 'all',
      sampling: { scroll: 150, media: 800, input: 'last' },
      recordCanvas: false,
      collectFonts: false,
      inlineImages: false,
    });
    // The first picture of the page is the piece a replay can't do without.
    void send();
  }

  function pause() {
    stop?.();
    stop = undefined;
  }

  function finish() {
    pause();
    events = [];
    clearInterval(timer);
    sessionStorage.setItem(SESSION_KEY, 'off');
  }

  function take(): string | null {
    if (!events.length) return null;
    const text = JSON.stringify(events);
    events = [];
    return text;
  }

  async function send() {
    const text = take();
    if (!text) return;
    let body: Blob = new Blob([text]);
    if ('CompressionStream' in window) {
      body = await new Response(body.stream().pipeThrough(new CompressionStream('gzip'))).blob();
    }
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body,
      keepalive: body.size < MAX_CLOSING_BYTES,
    }).catch(() => null);
    // 410: switched off by the merchant, or this recording is long enough.
    if (res?.status === 410) finish();
  }

  function sendClosing() {
    if (document.visibilityState !== 'hidden') return;
    const text = take();
    if (text) navigator.sendBeacon(url, new Blob([text], { type: 'application/octet-stream' }));
  }

  const timer = setInterval(() => {
    if (Date.now() - session.since > MAX_VISIT_MS) {
      void send().finally(finish);
      return;
    }
    if (Date.now() - touchedAt > IDLE_MS) pause();
    void send();
  }, SEND_EVERY_MS);

  const touched = () => {
    touchedAt = Date.now();
    if (!stop && sessionStorage.getItem(SESSION_KEY) !== 'off') setTimeout(begin, 0);
  };
  for (const name of ['pointerdown', 'pointermove', 'touchmove', 'wheel', 'keydown', 'scroll']) {
    window.addEventListener(name, touched, { passive: true });
  }
  document.addEventListener('visibilitychange', sendClosing);
  // Back button: the page returns as it was left, after other pages were recorded.
  window.addEventListener('pageshow', (e) => {
    if (!e.persisted || sessionStorage.getItem(SESSION_KEY) === 'off') return;
    pause();
    begin();
  });

  begin();
}
