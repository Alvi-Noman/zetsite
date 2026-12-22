import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import clsx from 'clsx';
import { Card, Select } from '@/components/ui';
import Change from '@/pages/home/Change';

export const RANGES = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7d', label: 'Last 7 days' },
  { value: '30d', label: 'Last 30 days' },
  { value: '90d', label: 'Last 90 days' },
  { value: '365d', label: 'Last 365 days' },
] as const;
export type Range = (typeof RANGES)[number]['value'];

const RANGE_KEY = 'zetsite.analytics.range';

/** The period picked on Analytics and Marketing, remembered between visits. */
export function useRange(): [Range, (r: Range) => void] {
  const [range, setRange] = useState<Range>(() => {
    const saved = localStorage.getItem(RANGE_KEY);
    return RANGES.some((r) => r.value === saved) ? (saved as Range) : '30d';
  });
  return [
    range,
    (next) => {
      setRange(next);
      localStorage.setItem(RANGE_KEY, next);
    },
  ];
}

export const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** What the figures are compared with, in words. */
export function comparedWith(range: Range): string {
  return range === 'today'
    ? 'yesterday at this time'
    : range === 'yesterday'
      ? 'the day before'
      : `the ${RANGES.find((r) => r.value === range)!
          .label.toLowerCase()
          .replace('last ', '')} before`;
}

export function RangeSelect({ value, onChange }: { value: Range; onChange: (r: Range) => void }) {
  return (
    <Select aria-label="Period" value={value} onChange={(e) => onChange(e.target.value as Range)} className="w-auto">
      {RANGES.map((r) => (
        <option key={r.value} value={r.value}>
          {r.label}
        </option>
      ))}
    </Select>
  );
}

export function percent(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined) return '—';
  return `${(value * 100).toFixed(value > 0 && value < 0.1 ? Math.max(digits, 1) : digits).replace(/\.0+$/, '')}%`;
}

export function compact(n: number): string {
  if (n >= 1_000_000) return `${Number((n / 1_000_000).toFixed(1))}M`;
  return n >= 1000 ? `${Number((n / 1000).toFixed(1))}K` : String(Number(n.toFixed(1)));
}

/** A headline figure with its change since the period before. Pressing it picks what the chart shows. */
export function MetricTile({
  label,
  value,
  now,
  before,
  selected,
  onSelect,
  note,
}: {
  label: string;
  value: string;
  now: number | null;
  before: number | null;
  selected?: boolean;
  onSelect?: () => void;
  note?: string;
}) {
  const body = (
    <>
      <p className="text-sm text-ink-secondary">{label}</p>
      <div className="mt-0.5 flex flex-wrap items-center gap-2">
        <span className="truncate text-2xl font-semibold tracking-tight text-ink">{value}</span>
        {now !== null && before !== null ? <Change now={now} before={before} /> : null}
      </div>
      {note ? <p className="mt-0.5 text-xs text-ink-tertiary">{note}</p> : null}
    </>
  );
  const box = clsx('min-w-0 rounded-xl border bg-surface px-[18px] py-4 text-left', selected ? 'border-accent' : 'border-border');
  return onSelect ? (
    <button type="button" aria-pressed={selected} onClick={onSelect} className={clsx(box, 'hover:border-border-strong', selected && 'hover:border-accent')}>
      {body}
    </button>
  ) : (
    <div className={box}>{body}</div>
  );
}

/** A card with a title, for one breakdown. */
export function Panel({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <Card className={clsx('p-5', className)}>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-ink">{title}</h3>
        {action}
      </div>
      {children}
    </Card>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-6 text-center text-sm text-ink-tertiary">{children}</p>;
}

/** One measure across a few named things: a label, a bar, the figure. */
export function BarList({
  rows,
  empty = 'Nothing yet for this period.',
}: {
  rows: { label: ReactNode; value: number; display: string; note?: string }[];
  empty?: string;
}) {
  const max = Math.max(0, ...rows.map((r) => r.value));
  if (!rows.length || max === 0) return <Empty>{empty}</Empty>;
  return (
    <ul className="space-y-3">
      {rows.map((r, i) => (
        <li key={i}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-ink">{r.label}</span>
            <span className="shrink-0 tabular-nums text-ink">
              {r.display}
              {r.note ? <span className="ml-1.5 text-xs text-ink-tertiary">{r.note}</span> : null}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-selected">
            <div className="h-full rounded-full bg-chart-1" style={{ width: `${(r.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** A round number at or above the tallest bar, and the step between gridlines. */
function axis(max: number): { top: number; step: number } {
  if (max <= 0) return { top: 4, step: 1 };
  const rough = max / 4;
  const unit = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * unit).find((s) => s >= rough)!;
  return { top: Math.ceil(max / step) * step, step };
}

function bucketLabel(bucket: string, hourly: boolean, options: Intl.DateTimeFormatOptions): string {
  if (hourly) return `${Number(bucket) % 12 || 12}${Number(bucket) < 12 ? 'am' : 'pm'}`;
  return new Date(`${bucket}T12:00:00`).toLocaleDateString('en-GB', options);
}

export interface TrendPoint {
  bucket: string;
  value: number;
  previous?: number;
  /** Extra lines for the tooltip. */
  details?: [string, string][];
}

/** The chosen measure over the period, bar by bar, beside the period before when given. */
export function TrendChart({
  points,
  hourly,
  format,
  hasPrevious,
}: {
  points: TrendPoint[];
  hourly: boolean;
  format: (n: number) => string;
  hasPrevious: boolean;
}) {
  const [hover, setHover] = useState(-1);
  const plotRef = useRef<HTMLDivElement>(null);
  const n = points.length;
  const { top, step } = useMemo(() => axis(Math.max(...points.map((p) => Math.max(p.value, hasPrevious ? (p.previous ?? 0) : 0)))), [points, hasPrevious]);
  // Long periods get thin bars and fewer labels.
  const labelEvery = n <= 14 ? 1 : n <= 31 ? 7 : n <= 90 ? 14 : 60;

  function onPointer(e: PointerEvent<HTMLDivElement>) {
    const box = e.currentTarget.getBoundingClientRect();
    setHover(Math.max(0, Math.min(n - 1, Math.floor(((e.clientX - box.left) / box.width) * n))));
  }
  function onKeyDown(e: KeyboardEvent) {
    const move = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!move) return;
    e.preventDefault();
    setHover((h) => (h < 0 ? n - 1 : Math.max(0, Math.min(n - 1, h + move))));
  }

  const hovered = points[hover];
  const width = plotRef.current?.clientWidth ?? 0;
  const centre = ((hover + 0.5) / n) * width;
  const TIP = 210;

  return (
    <div>
      {hasPrevious ? (
        <div className="mb-3 flex gap-4 text-xs text-ink-secondary">
          <span className="flex items-center gap-1.5">
            <i aria-hidden className="h-2.5 w-2.5 rounded-[3px] bg-chart-1" /> This period
          </span>
          <span className="flex items-center gap-1.5">
            <i aria-hidden className="h-2.5 w-2.5 rounded-[3px] bg-chart-muted" /> Period before
          </span>
        </div>
      ) : null}
      <div
        ref={plotRef}
        tabIndex={0}
        role="group"
        aria-label="Chart. Use the left and right arrow keys to read each bar."
        onPointerMove={onPointer}
        onPointerDown={onPointer}
        onPointerLeave={() => setHover(-1)}
        onBlur={() => setHover(-1)}
        onKeyDown={onKeyDown}
        className="relative mb-7 ml-11 h-[236px] rounded-sm"
      >
        {Array.from({ length: Math.round(top / step) + 1 }, (_, i) => (
          <div key={i} className="absolute inset-x-0 border-t border-surface-hover" style={{ bottom: `${((i * step) / top) * 100}%` }}>
            <span className="absolute right-full top-0 mr-2.5 -translate-y-1/2 text-xs tabular-nums text-ink-tertiary">{compact(i * step)}</span>
          </div>
        ))}
        <div className="absolute inset-0 flex">
          {points.map((p, i) => (
            <div
              key={p.bucket}
              className={clsx('relative flex min-w-0 flex-1 items-end justify-center', n > 60 ? 'gap-0 px-0' : 'gap-[2px] px-[min(6px,14%)]')}
            >
              <i
                className={clsx('min-w-0 max-w-[18px] flex-1 rounded-t', i === hover ? 'bg-accent' : 'bg-chart-1')}
                style={{ height: `${(p.value / top) * 100}%` }}
              />
              {hasPrevious && n <= 60 ? (
                <i
                  className={clsx('min-w-0 max-w-[18px] flex-1 rounded-t', i === hover ? 'bg-ink-tertiary' : 'bg-chart-muted')}
                  style={{ height: `${((p.previous ?? 0) / top) * 100}%` }}
                />
              ) : null}
              {(hourly ? i % 3 === 0 : i % labelEvery === 0) ? (
                <span className={clsx('absolute top-full mt-1.5 whitespace-nowrap text-xs', i === hover ? 'text-ink' : 'text-ink-tertiary')}>
                  {bucketLabel(p.bucket, hourly, n <= 7 ? { weekday: 'short' } : { day: 'numeric', month: 'short' })}
                </span>
              ) : null}
            </div>
          ))}
        </div>
        {hovered ? (
          <div
            role="status"
            className="pointer-events-none absolute top-0 z-10 space-y-1 rounded-md border border-border-strong bg-surface-secondary px-3 py-2.5 text-xs text-ink-secondary shadow-md"
            style={{
              width: TIP,
              left: centre + TIP + 20 < width ? centre + 20 : Math.max(0, centre - TIP - 20),
            }}
          >
            <p className="font-medium text-ink">
              {bucketLabel(hovered.bucket, hourly, {
                weekday: 'short',
                day: 'numeric',
                month: 'short',
              })}
            </p>
            <p className="flex justify-between">
              This period <b className="font-semibold text-ink">{format(hovered.value)}</b>
            </p>
            {hasPrevious ? (
              <p className="flex justify-between">
                Period before <b className="font-semibold text-ink">{format(hovered.previous ?? 0)}</b>
              </p>
            ) : null}
            {hovered.details?.map(([k, v]) => (
              <p key={k} className="flex justify-between">
                {k} <b className="font-semibold text-ink">{v}</b>
              </p>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

const TYPE_LABEL: Record<string, string> = {
  paid: 'Paid',
  social: 'Social',
  search: 'Search',
  email: 'Email',
  referral: 'Referral',
  direct: 'Direct',
};
export const channelTypeLabel = (type?: string | null) => (type ? (TYPE_LABEL[type] ?? type) : '');

/** A page path in words: "/" is the home page. */
export function pageName(path: string): string {
  if (path === '/') return 'Home page';
  if (path === '/cart') return 'Cart';
  if (path === '/checkout') return 'Checkout';
  if (path === '/order-confirmed') return 'Order confirmed';
  return path;
}
