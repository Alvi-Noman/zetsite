import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MoreHorizontal, Sparkles } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { PageSection, ThemeGlobalSettings, ThemeId } from '@zetsite/shared';
import { mergeGlobalSettings } from '@zetsite/theme-kit';
import { api } from '@/lib/api';
import { buildStorefrontUrl } from '@/lib/storefrontLink';
import { useAuth } from '@/context/AuthContext';
import { Button, Card, Badge } from '@/components/ui';
import { STARTER_TEMPLATES, THEMES, templateSections } from '@/lib/themes';
import ThemePreview from './ThemePreview';
import ThemePreviewModal from './ThemePreviewModal';
import { codedThemeQuery } from './imported/codedTheme';

export interface ThemeLibraryEntry {
  id: ThemeId;
  name: string;
  blurb: string;
}

const THEME_LIBRARY: ThemeLibraryEntry[] = [
  { id: 'classic', name: 'Classic', blurb: 'General-purpose store: a familiar layout, solid square buttons, clean product grids and room for every kind of catalogue.' },
  { id: 'organic', name: 'Organic', blurb: 'Organic food and groceries: add to cart from the product grid, a month-by-month season calendar and a field-to-door timeline.' },
  { id: 'gadget', name: 'Gadget', blurb: 'Electronics store: a photo mosaic, white product panels with spec labels, numbered hotspots and a side-by-side spec comparison.' },
  { id: 'gym', name: 'Gym', blurb: 'Dark athletic club: class timetable, membership plans with a yearly switch, coach profiles, live stats and a BMI calculator.' },
  { id: 'minimal', name: 'Minimal', blurb: 'Clean Scandinavian look: a split-screen hero, airy product grids and quiet square buttons. Built for fashion and lifestyle brands.' },
  { id: 'bold', name: 'Bold', blurb: 'Streetwear poster style: huge condensed headlines, an electric-lime accent, scrolling tickers and offset-shadow buttons.' },
  {
    id: 'advertorial',
    name: 'Advertorial',
    blurb: 'News front page: a dated masthead, lead story with a top-stories rail, numbered editor’s picks and reader reviews, plus on-page checkout.',
  },
  {
    id: 'funnel',
    name: 'Funnel',
    blurb: 'Dark tech launch: glowing night bands, gradient headlines, glass product cards and an on-page cash-on-delivery order form.',
  },
  {
    id: 'editorial',
    name: 'Editorial',
    blurb: 'Luxury magazine: full-bleed imagery, large serif headlines, a centred logo, arch-shaped images and cream paper tones.',
  },
  {
    id: 'ad-funnel',
    name: 'Ad Funnel',
    blurb: 'Pastel and playful: blob-shaped images, spinning stickers, a scrolling ticker, tilted cards and offset-shadow buttons.',
  },
  {
    id: 'conversion-pro',
    name: 'Conversion Pro',
    blurb: 'Trust-first beauty: ratings and benefit checklists in the hero, review summaries with bars, verified reviews and a sticky buy bar.',
  },
];

/** A theme's recommended starter homepage as renderable sections. */
function defaultSections(themeId: ThemeId, storeName: string): PageSection[] {
  const template = STARTER_TEMPLATES[themeId]?.[0];
  return template ? templateSections(template, themeId, storeName) : [];
}

function formatSavedAt(iso: string | null): string {
  if (!iso) return 'Not saved yet';
  const date = new Date(iso);
  return `Last saved ${date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} at ${date.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`;
}

export default function ThemesPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const storeSlug = user?.store?.slug ?? '';

  const [activeThemeId, setActiveThemeId] = useState<ThemeId>('minimal');
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [switching, setSwitching] = useState<ThemeId | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [draftSections, setDraftSections] = useState<PageSection[]>([]);
  const [previewId, setPreviewId] = useState<ThemeId | null>(null);
  const [savedDesigns, setSavedDesigns] = useState<Partial<Record<ThemeId, ThemeGlobalSettings | null>>>({});
  const storeName = user?.store?.name?.trim() ?? '';
  const queryClient = useQueryClient();
  const { data: coded } = useQuery(codedThemeQuery);
  const codedActive = !!coded?.active;
  const [using, setUsing] = useState(false);

  useEffect(() => {
    Promise.all([api.get('/themes/active'), api.get('/pages/home/draft')]).then(([themeRes, pageRes]) => {
      setActiveThemeId(themeRes.data.activeThemeId);
      setSavedDesigns(themeRes.data.allGlobalSettings ?? {});
      setSavedAt(pageRes.data.updatedAt ?? null);
      setDraftSections(Array.isArray(pageRes.data.sections) ? pageRes.data.sections : []);
      setLoaded(true);
    });
  }, []);

  async function activateTheme(id: ThemeId) {
    if (id === activeThemeId && !codedActive) return;
    setSwitching(id);
    try {
      await api.put('/themes/active', { themeId: id });
      setActiveThemeId(id);
      queryClient.setQueryData(codedThemeQuery.queryKey, (old: typeof coded) => old && { ...old, active: false });
    } finally {
      setSwitching(null);
    }
  }

  async function useCodedTheme() {
    setUsing(true);
    try {
      await api.post('/themes/coded/activate');
      queryClient.setQueryData(codedThemeQuery.queryKey, (old: typeof coded) => old && { ...old, active: true });
    } finally {
      setUsing(false);
    }
  }

  const previewUrl = storeSlug ? buildStorefrontUrl(storeSlug) : '';
  const activeTheme = THEME_LIBRARY.find((t) => t.id === activeThemeId);
  const designFor = (id: ThemeId) => mergeGlobalSettings(THEMES[id].defaultGlobalSettings, savedDesigns[id]);
  // The merchant's own homepage (draft) — falls back to the theme's default when it's still empty.
  const activeSections = useMemo(
    () => (draftSections.length ? draftSections : defaultSections(activeThemeId, storeName)),
    [draftSections, activeThemeId, storeName],
  );
  const cardSections = useMemo(
    () => Object.fromEntries(THEME_LIBRARY.map((t) => [t.id, defaultSections(t.id, storeName).slice(0, 5)])) as Record<ThemeId, PageSection[]>,
    [storeName],
  );

  return (
    <div>
      <h2 className="mb-6 text-2xl font-semibold tracking-tight text-ink">Themes</h2>

      {codedActive ? (
        <Card className="overflow-hidden p-0">
          <div className="flex flex-col items-center justify-center gap-2 bg-surface-secondary px-6 py-12 text-center">
            <Sparkles size={22} className="text-link" aria-hidden />
            <p className="text-sm font-semibold text-ink">Your store uses the theme you made with AI</p>
            <p className="max-w-md text-xs text-ink-tertiary">Your products, prices, cart and checkout fill in by themselves. Change words and pictures in the editor, or bring new code from the AI.</p>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-ink">Your theme</span>
              <Badge tone="success">Active</Badge>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="secondary" onClick={() => window.open(previewUrl, '_blank')}>
                View store
              </Button>
              <Button variant="primary" onClick={() => navigate('/storefront/theme-code')}>
                Edit theme
              </Button>
            </div>
          </div>
        </Card>
      ) : (
      <Card className="overflow-hidden p-0">
        <div className="flex gap-0 overflow-hidden bg-surface-secondary p-6">
          <div className="mx-auto flex w-full max-w-2xl items-end justify-center gap-4">
            <div className="aspect-[16/10] w-full overflow-hidden rounded-md border border-border bg-white shadow-sm">
              {loaded ? <ThemePreview theme={THEMES[activeThemeId]} design={designFor(activeThemeId)} sections={activeSections.slice(0, 8)} storeSlug={storeSlug} /> : null}
            </div>
            <div className="aspect-[9/19] w-28 shrink-0 overflow-hidden rounded-xl border-4 border-border-strong bg-white shadow-sm">
              {loaded ? (
                <ThemePreview theme={THEMES[activeThemeId]} design={designFor(activeThemeId)} sections={activeSections.slice(0, 6)} storeSlug={storeSlug} pageWidth={390} />
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-5 py-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-ink">{activeTheme?.name ?? 'Theme'}</span>
              <Badge tone="success">Active</Badge>
            </div>
            <p className="mt-1 text-xs text-ink-tertiary">{loaded ? formatSavedAt(savedAt) : 'Loading…'}</p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <Button variant="secondary" size="sm" onClick={() => setMenuOpen((v) => !v)} aria-label="More theme actions">
                <MoreHorizontal size={16} />
              </Button>
              {menuOpen ? (
                <div className="absolute right-0 top-full z-10 mt-1 w-44 rounded-md border border-border bg-surface py-1 shadow-lg">
                  <a
                    href={previewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block px-3 py-1.5 text-sm text-ink-secondary hover:bg-surface-hover hover:text-ink"
                  >
                    View store
                  </a>
                </div>
              ) : null}
            </div>
            <Button variant="secondary" onClick={() => setPreviewId(activeThemeId)}>
              Preview
            </Button>
            <Button variant="primary" onClick={() => navigate('/storefront/editor')}>
              Edit theme
            </Button>
          </div>
        </div>
      </Card>
      )}

      <div className="mt-10 flex flex-wrap items-center justify-between gap-3">
        <h3 className="text-lg font-semibold text-ink">Discover themes</h3>
        <div className="flex items-center gap-2">
          <Button variant="secondary" size="sm" disabled>
            Visit Theme Store
          </Button>
          <Button variant="secondary" size="sm" disabled>
            Import
          </Button>
        </div>
      </div>

      <Card className="mt-4 flex flex-wrap items-center gap-4 p-5">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-link-subtle text-link">
          <Sparkles size={18} />
        </div>
        <div className="min-w-[200px] flex-1">
          <p className="text-sm font-semibold text-ink">{coded?.draft ? 'Your theme made with AI' : 'Create your own theme with AI'}</p>
          <p className="text-xs text-ink-tertiary">
            {coded?.draft
              ? codedActive
                ? 'In use now.'
                : coded.published
                  ? 'Published, not in use.'
                  : 'Not published yet.'
              : 'Claude or Gemini designs your whole store. Your products, cart and checkout fill in by themselves.'}
          </p>
        </div>
        {coded?.draft ? (
          <div className="flex items-center gap-2">
            {coded.published && !codedActive ? (
              <Button variant="primary" size="sm" disabled={using} onClick={() => void useCodedTheme()}>
                {using ? 'Switching…' : 'Use it'}
              </Button>
            ) : null}
            <Button variant="secondary" size="sm" onClick={() => navigate('/storefront/theme-code')}>
              Edit
            </Button>
            <Button variant="secondary" size="sm" onClick={() => navigate('/storefront/themes/create')}>
              Start over
            </Button>
          </div>
        ) : (
          <Button variant="primary" size="sm" onClick={() => navigate('/storefront/themes/create')}>
            Create with AI
          </Button>
        )}
      </Card>

      <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {THEME_LIBRARY.map((t) => (
          <Card key={t.id} className="overflow-hidden">
            {/* The live preview contains the theme's own buttons, so the click target is an overlay, not a wrapper. */}
            <div className="group relative aspect-[4/3] w-full border-b border-border">
              <ThemePreview theme={THEMES[t.id]} design={designFor(t.id)} sections={cardSections[t.id]} storeSlug={storeSlug} />
              <button
                type="button"
                onClick={() => setPreviewId(t.id)}
                aria-label={`Preview ${t.name}`}
                className="absolute inset-0 focus:outline-none"
              >
                <span className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-[120ms] group-hover:opacity-100 group-focus-within:opacity-100">
                  <span className="rounded-md bg-surface px-3 py-1.5 text-sm font-medium text-ink shadow-md">Preview</span>
                </span>
              </button>
            </div>
            <div className="flex items-start justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-ink">{t.name}</p>
                <p className="mt-0.5 line-clamp-2 text-xs text-ink-tertiary">{t.blurb}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => setPreviewId(t.id)}>
                Preview
              </Button>
              <Button
                variant={t.id === activeThemeId && !codedActive ? 'secondary' : 'primary'}
                size="sm"
                disabled={(t.id === activeThemeId && !codedActive) || switching === t.id}
                onClick={() => activateTheme(t.id)}
              >
                {t.id === activeThemeId && !codedActive ? 'Active' : switching === t.id ? 'Switching…' : 'Activate'}
              </Button>
              </div>
            </div>
          </Card>
        ))}
      </div>
      {previewId ? (
        <ThemePreviewModal
          themes={THEME_LIBRARY}
          initialThemeId={previewId}
          activeThemeId={activeThemeId}
          codedActive={codedActive}
          ownSections={draftSections}
          storeSlug={storeSlug}
          storeName={storeName}
          savedDesigns={savedDesigns}
          switching={switching !== null}
          onActivate={activateTheme}
          onCustomize={() => navigate('/storefront/editor')}
          onClose={() => setPreviewId(null)}
        />
      ) : null}
    </div>
  );
}
