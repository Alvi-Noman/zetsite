// Renders storefront pages to HTML. Built separately (`vite build --ssr`) and
// run by server/server.mjs; the browser side is in main.tsx.
import { createHash } from 'node:crypto';
import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import { StaticRouter } from 'react-router-dom/server';
import { withPageData, type PageDataState, type StorefrontProduct, type ThemeId } from '@zetsite/theme-kit';
import { LANDING_PAGE_THEME_RENDERERS } from '@zetsite/shared/landingThemes';
import App from './App';
import { ALL_THEME_IDS, preloadTheme } from './hooks/useThemeById';
import type { PublishedLandingPage, PublishedPage } from './lib/api';
import { isLocalHost } from './lib/primaryRedirect';
import { resolveStoreSlug } from './lib/resolveSlug';
import { criticalCss, loadStylesheet } from './lib/criticalCss';
import { attrsHtml, importedPageOf } from './lib/importedPage';
import { parseHTML } from 'linkedom';
import type { CodedPagePayload } from '@zetsite/shared';
import { setHtmlParser } from './lib/codedHtml';

// Coded themes are filled with the store's data here too (lib/codedHtml.ts).
setHtmlParser((html) => {
  const { document } = parseHTML('<!doctype html><html><body><div id="r"></div></body></html>');
  const root = document.getElementById('r') as unknown as Element;
  root.innerHTML = html;
  return { root, html: () => root.innerHTML };
});

export interface ApiResponse {
  status: number;
  body: any;
}

export interface PageRequest {
  hostname: string;
  /** host:port, for links back to this page. */
  host: string;
  protocol: string;
  path: string;
  search: string;
  /** Stable per-browser id that picks the side of a landing page A/B test. */
  visitorId: string;
  api: (path: string) => Promise<ApiResponse>;
}

/** `html: null` means "send the plain app shell": the browser renders the page itself, as it did before. */
export type PageResult = { html: string; status: number; privatePage: boolean } | { redirect: string } | { html: null; status: number; reason: string };

/** Can't (or shouldn't) be rendered here; fall back to the browser. */
class NotRenderable extends Error {
  constructor(
    message: string,
    readonly status = 200,
  ) {
    super(message);
  }
}

const API = '/api/v1/storefront/';
// Only these change what a page shows. Ad links carry unique ids (fbclid, ...)
// that would otherwise make every click a cache miss.
const RENDER_PARAMS = ['store', 'utm_source', 'buy', 'page'];
const MAX_PASSES = 6;

/** Loads everything that is shared between requests. `stylesheet` is the built app CSS. */
export async function warmUp(stylesheet: string): Promise<void> {
  loadStylesheet(stylesheet);
  await Promise.all(ALL_THEME_IDS.map(preloadTheme));
}

/** Small least-recently-used map. */
class Lru<V> extends Map<string, V> {
  constructor(private max: number) {
    super();
  }
  override get(key: string) {
    const value = super.get(key);
    if (value !== undefined) {
      this.delete(key);
      super.set(key, value);
    }
    return value;
  }
  override set(key: string, value: V) {
    super.delete(key);
    super.set(key, value);
    if (this.size > this.max) this.delete(this.keys().next().value!);
    return this;
  }
}

// Which API calls a page needed last time, so a repeat visit makes them all at once.
const knownPaths = new Lru<string[]>(5000);
// Finished pages keyed by everything that went into them, including the data:
// data is always fetched fresh, so a merchant's edit shows immediately.
const rendered = new Lru<{ html: string; at: number }>(300);
// Sections can be scheduled and countdowns tick, so don't reuse one for long.
const RENDERED_MS = 30_000;
const slugByHost = new Lru<{ slug: string | null; at: number }>(2000);
const SLUG_MS = 30_000;

async function slugFor(req: PageRequest): Promise<string | null> {
  const direct = resolveStoreSlug(req.hostname, req.search);
  if (direct) return direct;
  const cached = slugByHost.get(req.hostname);
  if (cached && Date.now() - cached.at < SLUG_MS) return cached.slug;
  const res = await req.api(`${API}resolve-domain?host=${encodeURIComponent(req.hostname)}`);
  if (res.status !== 200 && res.status !== 404) throw new NotRenderable(`resolve-domain answered ${res.status}`);
  const slug: string | null = res.body?.slug ?? null;
  slugByHost.set(req.hostname, { slug, at: Date.now() });
  return slug;
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const unescapeHtml = (s: string) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, '&');

/** Corrections React's HTML output needs for our themes. */
function fixMarkup(html: string): string {
  return html
    // React escapes text inside <style>, but browsers read it literally, so
    // url("...") and `a > b` would be broken CSS. `</` can't end the tag early.
    .replace(/(<style[^>]*>)([^<]*)(<\/style>)/g, (_m, open, css, close) => open + unescapeHtml(css).replace(/<\//g, '<\\/') + close)
    // A font stylesheet in the page blocks drawing until Google answers. Load
    // it on the side instead; text shows in the fallback font meanwhile.
    .replace(/<link rel="stylesheet" href="(https:\/\/fonts\.googleapis\.com\/[^"]+)"\/>/g, `<link rel="stylesheet" href="$1" media="print" onload="this.media='all'"/>`);
}

function plainText(html: string | undefined, max: number): string {
  const text = (html ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

interface HeadInfo {
  title: string;
  description?: string;
  image?: string;
  canonical?: string;
  noindex?: boolean;
  card?: string;
}

function headTags(info: HeadInfo, origin: string): string {
  const absolute = (url: string) => (url.startsWith('/') ? origin + url : url);
  // Same marker the landing page uses for its tags, so it updates these instead of adding more.
  const meta = (attr: string, key: string, value: string | undefined) =>
    value ? `<meta ${attr}="${key}" content="${escapeHtml(value)}" data-zetsite-lp="1"/>` : '';
  return [
    `<title>${escapeHtml(info.title)}</title>`,
    meta('name', 'description', info.description),
    meta('property', 'og:title', info.title),
    meta('property', 'og:description', info.description),
    meta('property', 'og:image', info.image && absolute(info.image)),
    meta('name', 'twitter:card', info.image ? 'summary_large_image' : 'summary'),
    info.noindex ? meta('name', 'robots', 'noindex, nofollow') : '',
    info.canonical ? `<link rel="canonical" href="${escapeHtml(info.canonical)}" data-zetsite-lp="1"/>` : '',
  ].join('');
}

/** The data that decides a route's title, share preview and 404 status. */
function describe(route: string[], slug: string, data: Record<string, any>): { head: HeadInfo; found: boolean } {
  const base = `${API}${slug}/`;
  const home = data[`${base}page/home`] as PublishedPage | null | undefined;
  const header = home?.sections.find((s) => s.type === 'header');
  const storeName = (header?.settings.storeName as string) || home?.store?.name || 'Store';
  const [kind, handle] = route;
  if (kind === 'pages') {
    const page = data[`${base}landing/${handle}`] as PublishedLandingPage | null | undefined;
    if (!page) return { head: { title: 'Page not available' }, found: false };
    return {
      head: {
        title: page.seo.metaTitle || page.title,
        description: page.seo.metaDescription,
        image: page.seo.ogImage,
        canonical: page.seo.canonicalUrl,
        noindex: page.seo.noindex,
      },
      found: true,
    };
  }
  if (kind === 'products') {
    const product = data[`${base}products/${handle}`]?.product as StorefrontProduct | undefined;
    if (!product) return { head: { title: 'Product not available' }, found: false };
    return { head: { title: product.title, description: plainText(product.description, 160), image: product.media[0]?.url }, found: true };
  }
  if (kind === 'collections') {
    // A coded theme asks for more of the collection's products (`?limit=`).
    const key = Object.keys(data).find((path) => path.split('?')[0] === `${base}collections/${handle}`);
    const collection = key ? data[key]?.collection : undefined;
    return { head: { title: collection ? `${collection.name} – ${storeName}` : 'Collection not found' }, found: !!collection };
  }
  const titles: Record<string, string> = { cart: 'Your cart', checkout: 'Checkout', 'order-confirmed': 'Your order' };
  return { head: { title: (kind && titles[kind]) || storeName, noindex: !!kind }, found: true };
}

function themesUsed(slug: string, data: Record<string, any>): ThemeId[] {
  const base = `${API}${slug}/`;
  const ids = new Set<ThemeId>();
  for (const [path, body] of Object.entries(data)) {
    if (path === `${base}page/home` || path === `${base}theme`) {
      if (!body?.coded) ids.add(body?.themeId ?? 'minimal');
    }
    else if (path.startsWith(`${base}landing/`) && body && !importedPageOf((body as PublishedLandingPage).sections)) ids.add(LANDING_PAGE_THEME_RENDERERS[(body as PublishedLandingPage).themeId]);
  }
  return [...ids];
}

/**
 * Runs in the browser (sent as text, hence plain JS). The page is readable
 * without JavaScript, so on a slow phone the main image gets the connection
 * to itself first. The app then starts when that image is in, after 1.2s, or
 * the moment the shopper touches anything, whichever comes first.
 */
const startApp = `function(files){
  var started,image=document.querySelector('#root img[fetchpriority=high]'),on=addEventListener;
  function go(){
    if(started)return;started=1;
    files.slice(1).forEach(function(f){var l=document.createElement('link');l.rel='modulepreload';l.crossOrigin='';l.href=f;document.head.appendChild(l)});
    var s=document.createElement('script');s.type='module';s.crossOrigin='';s.src=files[0];document.head.appendChild(s);
  }
  if(!image||image.complete)return go();
  image.addEventListener('load',go);image.addEventListener('error',go);setTimeout(go,1200);
  ['pointerdown','keydown','scroll'].forEach(function(e){on(e,go,{once:true,passive:true,capture:true})});
}`;

export async function renderPage(req: PageRequest, template: string, themeChunks: Record<string, string[]>): Promise<PageResult> {
  try {
    return await render(req, template, themeChunks);
  } catch (err) {
    if (err instanceof NotRenderable) return { html: null, status: err.status, reason: err.message };
    throw err;
  }
}

async function render(req: PageRequest, template: string, themeChunks: Record<string, string[]>): Promise<PageResult> {
  const incoming = new URLSearchParams(req.search);
  // Draft previews and password attempts are for one person; the browser handles them.
  if (incoming.has('preview') || incoming.has('pw')) throw new NotRenderable('preview');

  const params = new URLSearchParams();
  for (const key of RENDER_PARAMS) {
    const value = incoming.get(key);
    if (value !== null) params.set(key, value);
  }
  const search = params.size ? `?${params}` : '';
  const route = req.path.split('/').filter(Boolean).map(decodeURIComponent);

  const slug = await slugFor(req);
  if (!slug) throw new NotRenderable('no store for this address', 404);
  const base = `${API}${slug}/`;
  const landingPath = route[0] === 'pages' && route[1] ? `${base}landing/${route[1]}` : null;

  const data: Record<string, any> = {};
  async function load(paths: string[]) {
    await Promise.all(
      paths.map(async (path) => {
        const res = await req.api(path === landingPath ? `${path}?visitor=${encodeURIComponent(req.visitorId)}` : path);
        if (res.status === 404 && path === landingPath && res.body?.unavailableRedirect) unavailable = true;
        if (res.status === 200) data[path] = res.body;
        else if (res.status === 404) data[path] = null;
        else throw new NotRenderable(`${path} answered ${res.status}`);
      }),
    );
  }
  let unavailable = false;

  const routeKey = `${slug} ${req.path} ${params.get('page') ?? ''}`;
  const checkPrimary = !isLocalHost(req.hostname) && !incoming.has('store');
  const [storeRes] = await Promise.all([
    checkPrimary ? req.api(`${base}store`) : null,
    load(knownPaths.get(routeKey) ?? (landingPath ? [landingPath] : [`${base}page/home`])),
  ]);
  if (storeRes?.status === 404) throw new NotRenderable('unknown store', 404);
  // One address per store: old subdomains and secondary domains go to the primary one.
  const primary = storeRes?.status === 200 ? storeRes.body.store?.primaryHost?.toLowerCase() : null;
  if (primary && primary !== req.hostname.toLowerCase()) return { redirect: `https://${primary}${req.path}${req.search}` };
  if (unavailable) return { redirect: `/${search}` };

  const origin = `${req.protocol}://${req.host}`;
  const privatePage = route[0] === 'order-confirmed';
  const keyOf = () => createHash('sha1').update(JSON.stringify([origin, req.path, search, data])).digest('base64');
  const { head, found } = describe(route, slug, data);
  const hit = privatePage ? undefined : rendered.get(keyOf());
  if (hit && Date.now() - hit.at < RENDERED_MS) return { html: hit.html, status: found ? 200 : 404, privatePage };

  const state: PageDataState = { data, search, url: origin + req.path, now: Date.now() };
  let body = '';
  let used: string[] = [];
  for (let pass = 0; ; pass++) {
    ({ result: body, used } = withPageData(state, () =>
      renderToString(
        <StrictMode>
          <StaticRouter location={req.path + search}>
            <App initialSlug={slug} />
          </StaticRouter>
        </StrictMode>,
      ),
    ));
    const missing = used.filter((path) => !(path in data));
    if (!missing.length) break;
    if (pass >= MAX_PASSES) throw new NotRenderable('page data never settled');
    await load(missing);
  }
  if (unavailable) return { redirect: `/${search}` };
  knownPaths.set(routeKey, used);
  // Anything loaded only because an older version of the page used it.
  for (const path of Object.keys(data)) if (!used.includes(path)) delete data[path];

  const { head: finalHead, found: finalFound } = route.length ? describe(route, slug, data) : { head, found };
  const themes = themesUsed(slug, data);
  const fixed = fixMarkup(body);
  const scripts = [...new Set(themes.flatMap((id) => themeChunks[id] ?? []))];
  // `<` escaped so nothing in a store's content can close the script tag.
  const [entryTag, entrySrc] = template.match(/<script type="module" crossorigin src="([^"]+)"><\/script>/) ?? [];
  if (!entryTag || !entrySrc) throw new Error('No app script in index.html');
  const embedded = JSON.stringify({ ...state, slug, themes }).replace(/</g, '\\u003c');
  const landingPage = landingPath ? (data[landingPath] as PublishedLandingPage | null) : null;
  const codedKey = Object.keys(data).find((path) => path.startsWith(`${API}${slug}/coded/`) && data[path]?.page);
  const coded = codedKey ? (data[codedKey].page as CodedPagePayload) : null;
  const imported = (landingPage ? importedPageOf(landingPage.sections) : null) ?? coded;
  // An imported page brings its own styles. The store's stylesheet is only
  // downloaded, switched off, for the order form (see components/Isolated.tsx).
  const shell = imported
    ? template
        .replace(/<html[^>]*>/, () => `<html lang="en"${attrsHtml(imported.htmlAttrs)}>`.replace(/ lang="en"(?=.* lang=)/, ''))
        .replace(/<body[^>]*>/, () => `<body${attrsHtml(imported.bodyAttrs)}>`)
        .replace('<div id="root">', '<div id="root" style="display:contents">')
        .replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/, '<link rel="stylesheet" crossorigin href="$1" media="not all">')
    : template;
  const html = shell
    // Before the boot script, which checks it.
    .replace('<head>', () => '<head><script>window.__zsSsr=1</script>')
    .replace(
      '<title>Storefront</title>',
      () =>
        headTags(finalHead, origin) + (imported ? '' : `<style>${criticalCss(fixed)}</style>`),
    )
    .replace(entryTag, '')
    // The styles this page uses are inlined above; the full sheet (other
    // states, pop-ups, the cart) follows without holding up the first paint.
    .replace(/<link rel="stylesheet" crossorigin href="([^"]+)">/, (_m, href) => `<link rel="stylesheet" crossorigin href="${href}" media="print" onload="this.media='all'"><noscript><link rel="stylesheet" href="${href}"></noscript>`)
    .replace(/(<div id="root"[^>]*>)<\/div>/, (_m, open) => `${open}${fixed}</div><script>window.__ZS_PAGE__=${embedded};(${startApp})(${JSON.stringify([entrySrc, ...scripts])})</script>`);

  if (!privatePage) rendered.set(keyOf(), { html, at: Date.now() });
  return { html, status: finalFound ? 200 : 404, privatePage };
}
