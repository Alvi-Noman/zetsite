import { useEffect, useMemo, useRef, useState } from 'react';
import clsx from 'clsx';
import { Check, ChevronDown, Search } from 'lucide-react';
import { FONT_CATEGORY_LABEL, FONT_LIBRARY, findFont, type FontCategory } from '@zetsite/theme-kit';
import { Button, Input } from '@/components/ui';

const PREVIEW_LINK_ID = 'zs-font-library-preview';
const SAFE_FONT = /^[A-Za-z0-9 ]{1,48}$/;
const CATEGORY_ORDER: FontCategory[] = ['sans', 'display', 'serif', 'mono', 'script'];

/** Loads every library font (regular weight only) once, so the list can show each in its own face. */
function useFontLibraryPreview(enabled: boolean) {
  useEffect(() => {
    if (!enabled || document.getElementById(PREVIEW_LINK_ID)) return;
    const link = document.createElement('link');
    link.id = PREVIEW_LINK_ID;
    link.rel = 'stylesheet';
    link.href = `https://fonts.googleapis.com/css2?${FONT_LIBRARY.map((f) => `family=${f.name.replace(/ /g, '+')}`).join('&')}&display=swap`;
    document.head.appendChild(link);
  }, [enabled]);
}

/**
 * Font dropdown: searchable, grouped by category, each option drawn in its
 * own typeface, plus any other Google Fonts family by name.
 */
export default function FontPicker({
  label,
  value,
  placeholder,
  onChange,
}: {
  label: string;
  /** Selected font; undefined = inherit (shows `placeholder`). */
  value: string | undefined;
  /** What an unset value falls back to, e.g. "Same as body". */
  placeholder?: string;
  onChange: (value: string | undefined) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [custom, setCustom] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  useFontLibraryPreview(true);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CATEGORY_ORDER.map((category) => ({
      category,
      fonts: FONT_LIBRARY.filter((f) => f.category === category && (!q || f.name.toLowerCase().includes(q))),
    })).filter((g) => g.fonts.length);
  }, [query]);

  function pick(name: string | undefined) {
    onChange(name);
    setOpen(false);
    setQuery('');
  }

  const customValid = SAFE_FONT.test(custom.trim());
  const isCustom = !!value && !findFont(value);

  return (
    <div ref={rootRef} className="relative">
      <span className="mb-1 block text-xs font-medium text-ink-secondary">{label}</span>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 rounded-md border border-border bg-surface px-2.5 py-1.5 text-left text-sm text-ink transition-colors duration-[120ms] hover:border-border-strong focus:border-link focus:shadow-focus focus:outline-none"
      >
        <span className={clsx('truncate text-[15px]', !value && 'text-ink-tertiary')} style={value ? { fontFamily: `"${value}"` } : undefined}>
          {value ?? placeholder ?? 'Choose a font'}
          {isCustom ? <span className="ml-1 font-sans text-[11px] text-ink-tertiary">(custom)</span> : null}
        </span>
        <ChevronDown size={14} className="shrink-0 text-ink-tertiary" />
      </button>

      {open ? (
        <div className="absolute left-0 right-0 z-30 mt-1 overflow-hidden rounded-lg border border-border bg-surface shadow-lg">
          <div className="border-b border-border p-2">
            <div className="relative">
              <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-tertiary" />
              <Input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search fonts" className="w-full pl-7" />
            </div>
          </div>
          <div className="max-h-72 overflow-y-auto py-1" role="listbox">
            {placeholder ? (
              <button
                type="button"
                onClick={() => pick(undefined)}
                className="flex w-full items-center justify-between px-3 py-1.5 text-left text-xs text-ink-secondary hover:bg-surface-secondary"
              >
                {placeholder}
                {!value ? <Check size={13} className="text-link" /> : null}
              </button>
            ) : null}
            {groups.map((g) => (
              <div key={g.category}>
                <div className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-wider text-ink-tertiary">
                  {FONT_CATEGORY_LABEL[g.category]}
                </div>
                {g.fonts.map((f) => (
                  <button
                    key={f.name}
                    type="button"
                    role="option"
                    aria-selected={value === f.name}
                    onClick={() => pick(f.name)}
                    className={clsx(
                      'flex w-full items-center justify-between px-3 py-1.5 text-left hover:bg-surface-secondary',
                      value === f.name && 'bg-link-subtle',
                    )}
                  >
                    <span className="truncate text-[16px] text-ink" style={{ fontFamily: `"${f.name}", sans-serif` }}>
                      {f.name}
                    </span>
                    {value === f.name ? <Check size={13} className="shrink-0 text-link" /> : null}
                  </button>
                ))}
              </div>
            ))}
            {!groups.length ? <p className="px-3 py-3 text-xs text-ink-tertiary">No fonts match “{query}”.</p> : null}
          </div>
          <div className="border-t border-border p-2">
            <span className="mb-1 block text-[11px] text-ink-tertiary">Any other Google Font, by exact name</span>
            <div className="flex gap-1.5">
              <Input value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="e.g. Rethink Sans" className="min-w-0 flex-1" />
              <Button size="sm" variant="secondary" disabled={!customValid} onClick={() => pick(custom.trim())}>
                Use
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
