// Server rendering support for the storefront.
//
// apps/storefront renders every page to HTML on the server so shoppers see
// the real page before any JavaScript has loaded. The browser then attaches
// React to that HTML ("hydration"), which only works if the first browser
// render produces exactly what the server did. So both sides must start from
// the same data: the server fetches it, renders with it, and embeds it in
// the page; the browser's first render reads the embedded copy.
//
// Components opt in by using a peek* helper (see api.ts) as their initial
// state and keeping their normal fetch-in-effect. Everywhere else (the
// builder, a page the server didn't render) peek* returns undefined and
// nothing changes.

export interface PageDataState {
  /** API path -> response body; null means the API answered 404. */
  data: Record<string, unknown>;
  /** Query string of the request, reduced to the parameters that affect rendering. */
  search: string;
  /** Full page address without the query string. */
  url: string;
  /** When the server rendered, so clocks and countdowns agree on both sides. */
  now: number;
}

interface ServerRender extends PageDataState {
  /** Every API path a component asked for, whether or not `data` had it. */
  used: Set<string>;
}

declare global {
  interface Window {
    __ZS_PAGE__?: PageDataState & { slug: string; themes: string[] };
  }
}

let server: ServerRender | null = null;

const isServer = typeof window === 'undefined';

/**
 * Runs a synchronous render with `state` as its page data and returns every
 * API path it asked for, so the caller can load the missing ones and retry. Must stay synchronous: the state is module-global,
 * so an await inside would let two requests see each other's store.
 */
export function withPageData<T>(state: PageDataState, render: () => T): { result: T; used: string[] } {
  const current: ServerRender = { ...state, used: new Set() };
  server = current;
  try {
    return { result: render(), used: [...current.used] };
  } finally {
    server = null;
  }
}

function active(): PageDataState | undefined {
  return server ?? (isServer ? undefined : window.__ZS_PAGE__);
}

/** True on the server, and in the browser until the server's HTML has been taken over. */
export function isServerRendered(): boolean {
  return !!active();
}

/** Called once the browser has taken over: from here on data is fetched normally. */
export function releasePageData(): void {
  if (!isServer) delete window.__ZS_PAGE__;
}

/** Embedded response for an API path: the body, null for "not found", undefined if unknown. */
export function peekPageData<T>(path: string): T | null | undefined {
  const state = active();
  if (!state) return undefined;
  server?.used.add(path);
  return Object.prototype.hasOwnProperty.call(state.data, path) ? (state.data[path] as T | null) : undefined;
}

/** `location.search`, also usable during a server render. */
export function currentSearch(): string {
  if (server) return server.search;
  return isServer ? '' : window.location.search;
}

/** The page address without its query string, also usable during a server render. */
export function currentPageUrl(): string {
  const state = active();
  if (state) return state.url;
  return isServer ? '' : window.location.href.split('?')[0];
}

/** Use instead of Date.now() for anything rendered on the first pass. */
export function initialNow(): number {
  return active()?.now ?? Date.now();
}
