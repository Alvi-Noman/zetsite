import { peekPageData } from '@zetsite/theme-kit';
import type { AudienceVariant, LandingPagePixels, LandingPageSeo, LandingPageThemeId, PageMeta, PageSection, ThemeGlobalSettings, ThemeId } from '@zetsite/shared';

export interface PublishedPage {
  page: string;
  sections: PageSection[];
  meta?: PageMeta | null;
  publishedAt: string | null;
  themeId: ThemeId;
  globalSettings: ThemeGlobalSettings | null;
  store: { id: string; name: string; slug: string };
}

const pagePath = (storeSlug: string, page: string) => `/api/v1/storefront/${storeSlug}/page/${page}`;

export function peekPublishedPage(storeSlug: string, page: string): PublishedPage | null | undefined {
  return peekPageData<PublishedPage>(pagePath(storeSlug, page));
}

export async function fetchPublishedPage(storeSlug: string, page: string): Promise<PublishedPage | null> {
  const embedded = peekPublishedPage(storeSlug, page);
  if (embedded !== undefined) return embedded;
  try {
    const res = await fetch(pagePath(storeSlug, page));
    if (!res.ok) return null;
    const data = await res.json();
    return data.success ? (data as PublishedPage) : null;
  } catch {
    return null;
  }
}

export async function fetchPreviewPage(storeSlug: string, page: string, token: string): Promise<PublishedPage | null> {
  try {
    const res = await fetch(`/api/v1/storefront/${storeSlug}/preview/${page}?token=${encodeURIComponent(token)}`);
    if (!res.ok) return null;
    const data = await res.json();
    return data.success ? (data as PublishedPage) : null;
  } catch {
    return null;
  }
}

export interface PublishedLandingPage {
  id: string;
  slug: string;
  title: string;
  sections: PageSection[];
  publishedAt: string | null;
  themeId: LandingPageThemeId;
  globalSettings: ThemeGlobalSettings | null;
  seo: LandingPageSeo;
  pixels: LandingPagePixels;
  headCode: string;
  audienceVariants: AudienceVariant[];
  returningVisitorHeading: string;
  store: { id: string; name: string; slug: string };
}

export type LandingPageFetchResult =
  | { kind: 'ok'; page: PublishedLandingPage }
  | { kind: 'password-required' }
  | { kind: 'not-found'; unavailableRedirect: boolean };

/** Keeps a visitor on the same A/B version. The server's cookie wins, so both sides pick the same one. */
function readVisitorId(): string {
  try {
    const key = 'zetsite_visitor_id';
    const cookie = document.cookie.match(/(?:^|; )zetsite_visitor_id=([\w-]+)/)?.[1];
    let id = cookie ?? localStorage.getItem(key);
    if (!id) id = crypto.randomUUID();
    localStorage.setItem(key, id);
    return id;
  } catch {
    return '';
  }
}

/** The landing page the server rendered, if it did. Password-protected and preview pages never are. */
export function peekLandingPage(storeSlug: string, handle: string | undefined): PublishedLandingPage | null | undefined {
  if (!handle) return null;
  return peekPageData<PublishedLandingPage>(`/api/v1/storefront/${storeSlug}/landing/${handle}`);
}

export async function fetchLandingPage(storeSlug: string, handle: string, password?: string): Promise<LandingPageFetchResult> {
  try {
    const params = new URLSearchParams({ visitor: readVisitorId() });
    if (password) params.set('pw', password);
    const res = await fetch(`/api/v1/storefront/${storeSlug}/landing/${handle}?${params.toString()}`);
    const data = await res.json();
    if (res.ok && data.success) return { kind: 'ok', page: data as PublishedLandingPage };
    if (res.status === 401 && data.passwordRequired) return { kind: 'password-required' };
    return { kind: 'not-found', unavailableRedirect: !!data.unavailableRedirect };
  } catch {
    return { kind: 'not-found', unavailableRedirect: false };
  }
}

export async function fetchLandingPagePreview(storeSlug: string, handle: string, token: string): Promise<PublishedLandingPage | null> {
  try {
    const res = await fetch(`/api/v1/storefront/${storeSlug}/landing-preview/${handle}?token=${encodeURIComponent(token)}`);
    if (!res.ok) return null;
    const data = await res.json();
    return data.success ? (data as PublishedLandingPage) : null;
  } catch {
    return null;
  }
}

export function trackLandingPageEvent(storeSlug: string, landingPageId: string, type: 'view' | 'conversion') {
  const utmSource = new URLSearchParams(window.location.search).get('utm_source') ?? undefined;
  fetch(`/api/v1/storefront/${storeSlug}/landing/${landingPageId}/track`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, utmSource }),
    keepalive: true,
  }).catch(() => {});
}
