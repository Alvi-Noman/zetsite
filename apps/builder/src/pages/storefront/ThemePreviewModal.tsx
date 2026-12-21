import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight, Monitor, Smartphone, Tablet, X } from 'lucide-react';
import type { PageSection, ThemeGlobalSettings, ThemeId } from '@zetsite/shared';
import { mergeGlobalSettings, renderSections, ThemeDesignStyles, ZS_PAGE_CONTAINER_STYLE } from '@zetsite/theme-kit';
import { Badge, Button, IconButton, Select } from '@/components/ui';
import { STARTER_TEMPLATES, THEMES, templateSections } from '@/lib/themes';
import type { ThemeLibraryEntry } from './ThemesPage';

type Device = 'desktop' | 'tablet' | 'mobile';

const DEVICES: { id: Device; label: string; width: number | null; Icon: typeof Monitor }[] = [
  { id: 'desktop', label: 'Desktop', width: null, Icon: Monitor },
  { id: 'tablet', label: 'Tablet', width: 768, Icon: Tablet },
  { id: 'mobile', label: 'Mobile', width: 390, Icon: Smartphone },
];

const OWN_HOMEPAGE = '__own__';

/**
 * Full-screen theme preview (Shopify-style "Preview"): the theme's complete
 * homepage rendered live, scrollable, at desktop/tablet/phone width, with
 * its homepage styles, previous/next theme and Activate.
 */
export default function ThemePreviewModal({
  themes,
  initialThemeId,
  activeThemeId,
  codedActive = false,
  ownSections,
  storeSlug,
  storeName,
  savedDesigns,
  switching,
  onActivate,
  onCustomize,
  onClose,
}: {
  themes: ThemeLibraryEntry[];
  initialThemeId: ThemeId;
  activeThemeId: ThemeId;
  /** The store shows its AI-made theme, so no theme here is in use. */
  codedActive?: boolean;
  /** The merchant's own homepage, offered as a style when previewing the active theme. */
  ownSections: PageSection[];
  storeSlug: string;
  storeName: string;
  /** The merchant's saved design settings per theme (null = theme defaults). */
  savedDesigns: Partial<Record<ThemeId, ThemeGlobalSettings | null>>;
  switching: boolean;
  onActivate: (id: ThemeId) => void;
  onCustomize: () => void;
  onClose: () => void;
}) {
  const [themeId, setThemeId] = useState<ThemeId>(initialThemeId);
  const [device, setDevice] = useState<Device>('desktop');
  const isActive = themeId === activeThemeId && !codedActive;
  const templates = STARTER_TEMPLATES[themeId] ?? [];
  const [style, setStyle] = useState<string>(() => (isActive && ownSections.length ? OWN_HOMEPAGE : templates[0]?.id ?? ''));
  const scrollRef = useRef<HTMLDivElement>(null);
  const index = themes.findIndex((t) => t.id === themeId);
  const entry = themes[index];

  // Switching theme resets the style to that theme's default (or the merchant's own page for the active theme).
  function goTo(id: ThemeId) {
    setThemeId(id);
    const own = id === activeThemeId && !codedActive && ownSections.length > 0;
    setStyle(own ? OWN_HOMEPAGE : STARTER_TEMPLATES[id]?.[0]?.id ?? '');
  }
  function step(dir: -1 | 1) {
    const next = themes[(index + dir + themes.length) % themes.length];
    if (next) goTo(next.id);
  }

  const sections = useMemo(() => {
    if (style === OWN_HOMEPAGE) return ownSections;
    const template = templates.find((t) => t.id === style) ?? templates[0];
    return template ? templateSections(template, `pv-${themeId}-${template.id}`, storeName) : [];
  }, [style, ownSections, templates, themeId, storeName]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [themeId, style]);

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

  const width = DEVICES.find((d) => d.id === device)!.width;

  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col bg-canvas" role="dialog" aria-modal="true" aria-label={`${entry?.name ?? 'Theme'} preview`}>
      <header className="flex h-14 shrink-0 items-center gap-4 border-b border-border bg-surface px-4">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <IconButton aria-label="Close preview" onClick={onClose}>
            <X size={16} />
          </IconButton>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-semibold text-ink">{entry?.name}</span>
              {isActive ? <Badge tone="success">Current theme</Badge> : null}
            </div>
            <p className="truncate text-xs text-ink-tertiary">{entry?.blurb}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Select value={style} onChange={(e) => setStyle(e.target.value)} aria-label="Homepage style" className="w-52">
            {isActive && ownSections.length ? <option value={OWN_HOMEPAGE}>Your homepage</option> : null}
            {templates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </Select>
          <div className="flex rounded-md border border-border bg-surface-secondary p-0.5">
            {DEVICES.map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                title={label}
                aria-label={label}
                aria-pressed={device === id}
                onClick={() => setDevice(id)}
                className={clsx(
                  'rounded px-2 py-1 transition-colors duration-[120ms]',
                  device === id ? 'bg-surface-selected text-ink' : 'text-ink-tertiary hover:text-ink',
                )}
              >
                <Icon size={15} />
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-1 items-center justify-end gap-2">
          <IconButton aria-label="Previous theme" onClick={() => step(-1)}>
            <ChevronLeft size={16} />
          </IconButton>
          <span className="text-xs tabular-nums text-ink-tertiary">
            {index + 1} / {themes.length}
          </span>
          <IconButton aria-label="Next theme" onClick={() => step(1)}>
            <ChevronRight size={16} />
          </IconButton>
          {isActive ? (
            <Button variant="primary" onClick={onCustomize}>
              Customize
            </Button>
          ) : (
            <Button variant="primary" disabled={switching} onClick={() => onActivate(themeId)}>
              {switching ? 'Activating…' : 'Activate theme'}
            </Button>
          )}
        </div>
      </header>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
        <div
          key={`${themeId}-${style}`}
          className={clsx('zs-canvas zs-preview-modal mx-auto bg-white transition-[width] duration-200', width ? 'my-6 overflow-hidden rounded-xl border border-border shadow-sm' : '')}
          style={{ width: width ?? '100%', maxWidth: '100%', ...ZS_PAGE_CONTAINER_STYLE }}
          // A preview, not a live store: links and forms don't navigate.
          onClickCapture={(e) => {
            if ((e.target as Element).closest('a')) e.preventDefault();
          }}
          onSubmitCapture={(e) => e.preventDefault()}
        >
          <ThemeDesignStyles settings={mergeGlobalSettings(THEMES[themeId].defaultGlobalSettings, savedDesigns[themeId])} scope=".zs-preview-modal" />
          {renderSections(sections, THEMES[themeId], storeSlug, { ignoreSchedule: true, showFallback: false, demo: true })}
        </div>
      </div>
    </div>,
    document.body,
  );
}
