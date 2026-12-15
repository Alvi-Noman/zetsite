import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight, Monitor, Smartphone, Tablet, X } from 'lucide-react';
import { renderSections, ThemeDesignStyles, ZS_PAGE_CONTAINER_STYLE, type LandingTemplate } from '@zetsite/theme-kit';
import { Badge, Button, IconButton, Select } from '@/components/ui';
import { landingTheme, templateDesign, templatePageSections, toLandingProduct, type BuilderProduct } from './landingTemplateData';

type Device = 'desktop' | 'tablet' | 'mobile';

const DEVICES: { id: Device; label: string; width: number | null; Icon: typeof Monitor }[] = [
  { id: 'desktop', label: 'Desktop', width: null, Icon: Monitor },
  { id: 'tablet', label: 'Tablet', width: 768, Icon: Tablet },
  { id: 'mobile', label: 'Mobile', width: 390, Icon: Smartphone },
];

const SAMPLE = '__sample__';

/**
 * Full-screen landing-template preview — the same chrome as the theme
 * preview: devices, previous/next template within the category, and a
 * primary "Use template". The page can be previewed with the sample product
 * or any of the store's own products.
 */
export default function LandingTemplatePreviewModal({
  templates,
  initialId,
  categoryName,
  products,
  storeSlug,
  storeName,
  onUse,
  onClose,
}: {
  templates: LandingTemplate[];
  initialId: string;
  categoryName: string;
  products: BuilderProduct[];
  storeSlug: string;
  storeName: string;
  onUse: (template: LandingTemplate, productId?: string) => void;
  onClose: () => void;
}) {
  const [id, setId] = useState(initialId);
  const [device, setDevice] = useState<Device>('desktop');
  const [productId, setProductId] = useState<string>(SAMPLE);
  const scrollRef = useRef<HTMLDivElement>(null);
  const index = Math.max(0, templates.findIndex((t) => t.id === id));
  const template = templates[index];

  function step(dir: -1 | 1) {
    const next = templates[(index + dir + templates.length) % templates.length];
    if (next) setId(next.id);
  }

  const product = products.find((p) => p.id === productId);
  const sections = useMemo(
    () => (template ? templatePageSections(template, product ? toLandingProduct(product) : null, `lpv-${template.id}-${productId}`, storeName) : []),
    [template, product, productId, storeName],
  );

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [id, productId]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowLeft' && !(e.target instanceof HTMLSelectElement)) step(-1);
      else if (e.key === 'ArrowRight' && !(e.target instanceof HTMLSelectElement)) step(1);
    }
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  });

  if (!template) return null;
  const width = DEVICES.find((d) => d.id === device)!.width;

  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col bg-canvas" role="dialog" aria-modal="true" aria-label={`${template.name} preview`}>
      <header className="flex h-14 shrink-0 items-center gap-4 border-b border-border bg-surface px-4">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <IconButton aria-label="Close preview" onClick={onClose}>
            <X size={16} />
          </IconButton>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-semibold text-ink">{template.name}</span>
              <Badge tone="neutral">{categoryName}</Badge>
              {template.matchesStore ? <Badge tone="success">Matches your store</Badge> : null}
            </div>
            <p className="truncate text-xs text-ink-tertiary">{template.blurb}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Select value={productId} onChange={(e) => setProductId(e.target.value)} aria-label="Preview with product" className="w-52">
            <option value={SAMPLE}>Sample product</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </Select>
          <div className="flex rounded-md border border-border bg-surface-secondary p-0.5">
            {DEVICES.map(({ id: d, label, Icon }) => (
              <button
                key={d}
                type="button"
                title={label}
                aria-label={label}
                aria-pressed={device === d}
                onClick={() => setDevice(d)}
                className={clsx('rounded px-2 py-1 transition-colors duration-[120ms]', device === d ? 'bg-surface-selected text-ink' : 'text-ink-tertiary hover:text-ink')}
              >
                <Icon size={15} />
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-1 items-center justify-end gap-2">
          <IconButton aria-label="Previous template" onClick={() => step(-1)}>
            <ChevronLeft size={16} />
          </IconButton>
          <span className="text-xs tabular-nums text-ink-tertiary">
            {index + 1} / {templates.length}
          </span>
          <IconButton aria-label="Next template" onClick={() => step(1)}>
            <ChevronRight size={16} />
          </IconButton>
          <Button variant="primary" onClick={() => onUse(template, product?.id)}>
            Use template
          </Button>
        </div>
      </header>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
        <div
          key={`${template.id}-${productId}`}
          className={clsx('zs-canvas zs-preview-modal mx-auto transition-[width] duration-200', width ? 'my-6 overflow-hidden rounded-xl border border-border shadow-sm' : '')}
          style={{ width: width ?? '100%', maxWidth: '100%', ...ZS_PAGE_CONTAINER_STYLE }}
          // A preview, not a live page: links and forms don't navigate.
          onClickCapture={(e) => {
            if ((e.target as Element).closest('a')) e.preventDefault();
          }}
          onSubmitCapture={(e) => e.preventDefault()}
        >
          <ThemeDesignStyles settings={templateDesign(template)} scope=".zs-preview-modal" />
          {renderSections(sections, landingTheme(template.category), storeSlug, { ignoreSchedule: true, showFallback: false, demo: true })}
        </div>
      </div>
    </div>,
    document.body,
  );
}
