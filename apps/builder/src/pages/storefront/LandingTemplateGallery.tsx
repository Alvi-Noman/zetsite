import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import { Loader2, Search, X } from 'lucide-react';
import type { PageSection, ThemeGlobalSettings, ThemeId } from '@zetsite/shared';
import { LANDING_CATEGORIES, mergeGlobalSettings, type LandingCategory, type LandingTemplate } from '@zetsite/theme-kit';
import { api } from '@/lib/api';
import { THEMES } from '@/lib/themes';
import { Badge, Button, Card, IconButton, Input, ResponsiveImage } from '@/components/ui';
import ThemePreview from './ThemePreview';
import LandingTemplatePreviewModal from './LandingTemplatePreviewModal';
import { landingTheme, templateDesign, templatePageSections, templatesFor, toLandingProduct, type BuilderProduct, type StoreStyle } from './landingTemplateData';

/**
 * Landing-page template library, laid out like the Themes page: a heading
 * per category (Lookbook, Problem Solver), live-rendered template cards, a
 * full-screen preview, and "Use template" -> pick a product -> editor. The
 * first card in each category re-uses the store's own theme design.
 */
export default function LandingTemplateGallery({ storeSlug, storeName }: { storeSlug: string; storeName: string }) {
  const navigate = useNavigate();
  const [store, setStore] = useState<StoreStyle | null>(null);
  const [products, setProducts] = useState<BuilderProduct[]>([]);
  const [preview, setPreview] = useState<{ category: LandingCategory; id: string } | null>(null);
  const [picking, setPicking] = useState<LandingTemplate | null>(null);
  const [creating, setCreating] = useState<string | null>(null);

  useEffect(() => {
    api.get('/themes/active').then((res) => {
      const themeId = res.data.activeThemeId as ThemeId;
      const theme = THEMES[themeId];
      if (!theme) return;
      setStore({ themeId, themeName: theme.name, design: mergeGlobalSettings(theme.defaultGlobalSettings, res.data.globalSettings as ThemeGlobalSettings | null) });
    });
    api.get('/products').then((res) => setProducts(res.data.products ?? []));
  }, []);

  const byCategory = useMemo(
    () => Object.fromEntries(LANDING_CATEGORIES.map((c) => [c.id, templatesFor(c.id, store)])) as Record<LandingCategory, LandingTemplate[]>,
    [store],
  );
  const cardSections = useMemo(() => {
    const out: Record<string, PageSection[]> = {};
    for (const list of Object.values(byCategory)) for (const t of list) out[t.id] = templatePageSections(t, null, `card-${t.id}`, storeName).slice(0, 4);
    return out;
  }, [byCategory, storeName]);

  async function create(template: LandingTemplate, product?: BuilderProduct) {
    setCreating(template.id);
    try {
      const key = Math.random().toString(36).slice(2, 8);
      const sections = templatePageSections(template, product ? toLandingProduct(product) : null, key, storeName);
      const title = product ? `${product.title} — ${template.name}` : `${template.name} landing page`;
      const res = await api.post('/landing-pages', {
        title,
        themeId: template.category,
        sections,
        design: templateDesign(template),
        productId: product?.id,
        templateId: template.id,
      });
      navigate(`/storefront/editor?type=landing&id=${res.data.id}`);
    } catch {
      setCreating(null);
    }
  }

  function use(template: LandingTemplate, productId?: string) {
    const product = products.find((p) => p.id === productId);
    if (product) void create(template, product);
    else setPicking(template);
  }

  return (
    <div className="space-y-10">
      {LANDING_CATEGORIES.map((category) => (
        <section key={category.id}>
          <div className="mb-4">
            <h3 className="text-lg font-semibold text-ink">{category.name}</h3>
            <p className="mt-0.5 text-sm text-ink-secondary">{category.blurb}</p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {byCategory[category.id].map((t) => (
              <Card key={t.id} className="overflow-hidden">
                {/* The live preview contains the template's own buttons, so the click target is an overlay, not a wrapper. */}
                <div className="group relative aspect-[4/3] w-full border-b border-border">
                  <ThemePreview theme={landingTheme(t.category)} design={templateDesign(t)} sections={cardSections[t.id] ?? []} storeSlug={storeSlug} />
                  <button type="button" onClick={() => setPreview({ category: category.id, id: t.id })} aria-label={`Preview ${t.name}`} className="absolute inset-0 focus:outline-none">
                    <span className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-[120ms] group-hover:opacity-100 group-focus-within:opacity-100">
                      <span className="rounded-md bg-surface px-3 py-1.5 text-sm font-medium text-ink shadow-md">Preview</span>
                    </span>
                  </button>
                </div>
                <div className="flex items-start justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p className="text-sm font-medium text-ink">{t.name}</p>
                      {t.matchesStore ? <Badge tone="success">Your store</Badge> : null}
                    </div>
                    <p className="mt-0.5 line-clamp-2 text-xs text-ink-tertiary">{t.blurb}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button variant="secondary" size="sm" onClick={() => setPreview({ category: category.id, id: t.id })}>
                      Preview
                    </Button>
                    <Button variant="primary" size="sm" disabled={creating !== null} onClick={() => use(t)}>
                      {creating === t.id ? 'Creating…' : 'Use'}
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        </section>
      ))}

      {preview ? (
        <LandingTemplatePreviewModal
          templates={byCategory[preview.category]}
          initialId={preview.id}
          categoryName={LANDING_CATEGORIES.find((c) => c.id === preview.category)?.name ?? ''}
          products={products}
          storeSlug={storeSlug}
          storeName={storeName}
          onUse={(t, productId) => {
            setPreview(null);
            use(t, productId);
          }}
          onClose={() => setPreview(null)}
        />
      ) : null}

      {picking ? (
        <ProductPickModal
          template={picking}
          products={products}
          creating={creating !== null}
          onPick={(p) => create(picking, p)}
          onClose={() => setPicking(null)}
        />
      ) : null}
    </div>
  );
}

function ProductPickModal({
  template,
  products,
  creating,
  onPick,
  onClose,
}: {
  template: LandingTemplate;
  products: BuilderProduct[];
  creating: boolean;
  onPick: (product?: BuilderProduct) => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const filtered = products.filter((p) => p.title.toLowerCase().includes(query.toLowerCase()));
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4" role="dialog" aria-modal="true" aria-label="Choose a product">
      <div className="flex max-h-[80vh] w-full max-w-lg flex-col rounded-lg border border-border bg-surface shadow-lg">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <div>
            <p className="text-sm font-semibold text-ink">Choose a product</p>
            <p className="text-xs text-ink-tertiary">The {template.name} page will be built around it — images, price and checkout.</p>
          </div>
          <IconButton aria-label="Close" onClick={onClose}>
            <X size={16} />
          </IconButton>
        </div>
        {creating ? (
          <div className="flex flex-col items-center justify-center gap-3 p-10 text-sm text-ink-secondary">
            <Loader2 size={20} className="animate-spin text-ink-tertiary" />
            Building your page…
          </div>
        ) : (
          <>
            <div className="border-b border-border p-4">
              <div className="relative">
                <Search size={15} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-tertiary" />
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search products…" className="pl-8" />
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {products.length === 0 ? <p className="p-4 text-sm text-ink-secondary">No products yet — you can still start with sample content and pick a product later.</p> : null}
              {filtered.map((p) => {
                const image = p.media.find((m) => m.type === 'image');
                return (
                  <button key={p.id} type="button" onClick={() => onPick(p)} className="flex w-full items-center gap-3 rounded-md p-2 text-left transition-colors duration-[120ms] hover:bg-surface-hover">
                    <div className="h-10 w-10 shrink-0 overflow-hidden rounded-md bg-surface-secondary">
                      {image ? <ResponsiveImage variants={image.variants} fallbackSrc={image.url} alt={p.title} sizes="40px" /> : null}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ink">{p.title}</p>
                      <p className="text-xs text-ink-tertiary">{p.category || 'Uncategorized'}</p>
                    </div>
                  </button>
                );
              })}
            </div>
            <div className="flex justify-end border-t border-border px-4 py-3">
              <Button variant="ghost" size="sm" onClick={() => onPick(undefined)}>
                Start with sample content
              </Button>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
