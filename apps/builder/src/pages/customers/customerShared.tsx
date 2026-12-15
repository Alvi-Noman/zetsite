import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';

export interface CustomerRow {
  id: string;
  name: string;
  phone: string;
  email: string;
  address: string;
  zone: string;
  tags: string[];
  note: string;
  source: 'order' | 'manual';
  ordersCount: number;
  cancelledCount: number;
  amountSpent: number;
  firstOrderAt: string | null;
  lastOrderAt: string | null;
  createdAt: string;
}

export function shortDate(iso: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function apiError(err: unknown, fallback: string): string {
  const e = err as { response?: { data?: { message?: string } } };
  return e?.response?.data?.message ?? fallback;
}

/** Closes when clicking anywhere outside the wrapper. */
export function Popover({ open, onClose, trigger, children, align = 'left' }: { open: boolean; onClose: () => void; trigger: ReactNode; children: ReactNode; align?: 'left' | 'right' }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);
  return (
    <div ref={ref} className="relative">
      {trigger}
      {open ? (
        <div className={`absolute top-full z-30 mt-1 min-w-[240px] rounded-md border border-border bg-surface p-3 shadow-lg ${align === 'right' ? 'right-0' : 'left-0'}`}>{children}</div>
      ) : null}
    </div>
  );
}

/** Chips + free-typed input; Enter or comma adds a tag. */
export function TagInput({ value, onChange, suggestions = [], placeholder = 'Add a tag' }: { value: string[]; onChange: (tags: string[]) => void; suggestions?: string[]; placeholder?: string }) {
  const [draft, setDraft] = useState('');
  const add = (raw: string) => {
    const tag = raw.trim().slice(0, 40);
    if (tag && !value.some((t) => t.toLowerCase() === tag.toLowerCase())) onChange([...value, tag]);
    setDraft('');
  };
  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      add(draft);
    } else if (e.key === 'Backspace' && !draft && value.length) {
      onChange(value.slice(0, -1));
    }
  };
  const open = suggestions.filter((s) => !value.includes(s) && s.toLowerCase().includes(draft.trim().toLowerCase())).slice(0, 8);
  return (
    <div>
      <div className="flex min-h-[38px] flex-wrap items-center gap-1.5 rounded-md border border-border bg-surface px-2 py-1.5 focus-within:border-link focus-within:shadow-focus">
        {value.map((t) => (
          <span key={t} className="inline-flex items-center gap-1 rounded bg-surface-secondary px-1.5 py-0.5 text-xs text-ink">
            {t}
            <button type="button" aria-label={`Remove ${t}`} onClick={() => onChange(value.filter((x) => x !== t))} className="text-ink-tertiary hover:text-ink">
              <X size={11} />
            </button>
          </span>
        ))}
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => draft.trim() && add(draft)}
          placeholder={value.length ? '' : placeholder}
          className="min-w-[80px] flex-1 bg-transparent px-1 text-sm text-ink placeholder:text-ink-tertiary focus:outline-none"
        />
      </div>
      {open.length ? (
        <div className="mt-1.5 flex flex-wrap gap-1">
          {open.map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="rounded border border-border px-1.5 py-0.5 text-xs text-ink-secondary transition-colors duration-[120ms] hover:bg-surface-hover hover:text-ink">
              + {s}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
