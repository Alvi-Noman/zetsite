import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import clsx from 'clsx';
import { Card, Tabs } from '@/components/ui';
import { money } from '@/lib/format';
import type { Dashboard } from '@/lib/queries';
import Change from './Change';

const RANGES = [
  { value: '7', label: '7 days' },
  { value: '30', label: '30 days' },
] as const;

const TIP_WIDTH = 200;

function day(date: string, options: Intl.DateTimeFormatOptions): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', options);
}

/** A round number at or above the tallest bar, and the step between gridlines. */
function axis(max: number): { top: number; step: number } {
  if (max <= 0) return { top: 1000, step: 250 };
  const rough = max / 4;
  const unit = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * unit).find((s) => s >= rough)!;
  return { top: Math.ceil(max / step) * step, step };
}

function compact(n: number): string {
  return n >= 1000 ? `${Number((n / 1000).toFixed(1))}K` : String(Number(n.toFixed(1)));
}

/** Daily sales beside the same day of the period before. */
export default function SalesChart({ daily, currency }: { daily: Dashboard['daily']; currency: string }) {
  const [range, setRange] = useState<'7' | '30'>('7');
  const [hover, setHover] = useState(-1);
  const plotRef = useRef<HTMLDivElement>(null);
  const n = Number(range);

  const { days, total, before, top, step } = useMemo(() => {
    const current = daily.slice(-n);
    const previous = daily.slice(-2 * n, -n);
    const pairs = current.map((d, i) => ({ ...d, prev: previous[i] }));
    return {
      days: pairs,
      total: current.reduce((sum, d) => sum + d.sales, 0),
      before: previous.reduce((sum, d) => sum + d.sales, 0),
      ...axis(Math.max(...pairs.map((d) => Math.max(d.sales, d.prev?.sales ?? 0)))),
    };
  }, [daily, n]);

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

  const hovered = days[hover];
  const width = plotRef.current?.clientWidth ?? 0;
  const centre = ((hover + 0.5) / n) * width;

  return (
    <Card className="p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
        <div>
          <h3 className="text-sm font-semibold text-ink">Sales, last {n} days</h3>
          <div className="mt-1 flex items-center gap-2.5">
            <span className="text-2xl font-semibold tracking-tight text-ink">{money(total, currency)}</span>
            <Change now={total} before={before} />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
          <div className="flex gap-4 text-xs text-ink-secondary">
            <span className="flex items-center gap-1.5">
              <i aria-hidden className="h-2.5 w-2.5 rounded-[3px] bg-chart-1" /> This period
            </span>
            <span className="flex items-center gap-1.5">
              <i aria-hidden className="h-2.5 w-2.5 rounded-[3px] bg-chart-muted" /> Before
            </span>
          </div>
          <Tabs
            label="Period"
            options={[...RANGES]}
            value={range}
            onChange={(v) => {
              setRange(v);
              setHover(-1);
            }}
          />
        </div>
      </div>

      <div
        ref={plotRef}
        tabIndex={0}
        role="group"
        aria-label="Daily sales chart. Use the left and right arrow keys to read each day."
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
          {days.map((d, i) => {
            const isToday = i === n - 1;
            const lit = isToday || i === hover;
            return (
              <div key={d.date} className="relative flex min-w-0 flex-1 items-end justify-center gap-[2px] px-[min(6px,14%)]">
                <i
                  className={clsx('min-w-0 max-w-[18px] flex-1 rounded-t', lit ? 'bg-accent shadow-[0_0_22px_rgb(var(--accent-rgb)_/_0.35)]' : 'bg-chart-1')}
                  style={{ height: `${(d.sales / top) * 100}%` }}
                />
                <i
                  className={clsx('min-w-0 max-w-[18px] flex-1 rounded-t', i === hover ? 'bg-ink-tertiary' : 'bg-chart-muted')}
                  style={{ height: `${((d.prev?.sales ?? 0) / top) * 100}%` }}
                />
                {n === 7 || isToday || (i % 7 === 1 && i < 27) ? (
                  <span className={clsx('absolute top-full mt-1.5 whitespace-nowrap text-xs', lit ? 'text-ink' : 'text-ink-tertiary')}>
                    {isToday ? 'Today' : day(d.date, n === 7 ? { weekday: 'short' } : { day: 'numeric', month: 'short' })}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
        {hovered ? (
          <div
            role="status"
            className="pointer-events-none absolute top-0 z-10 space-y-1 rounded-md border border-border-strong bg-surface-secondary px-3 py-2.5 text-xs text-ink-secondary shadow-md"
            style={{ width: TIP_WIDTH, left: centre + TIP_WIDTH + 20 < width ? centre + 20 : Math.max(0, centre - TIP_WIDTH - 20) }}
          >
            <p className="font-medium text-ink">
              {hover === n - 1 ? 'Today so far' : day(hovered.date, { weekday: 'short', day: 'numeric', month: 'short' })}
            </p>
            <p className="flex justify-between">
              Sales <b className="font-semibold text-ink">{money(hovered.sales, currency)}</b>
            </p>
            {hovered.prev ? (
              <p className="flex justify-between">
                {day(hovered.prev.date, { day: 'numeric', month: 'short' })}
                <b className="font-semibold text-ink">{money(hovered.prev.sales, currency)}</b>
              </p>
            ) : null}
            <p className="flex justify-between">
              Orders <b className="font-semibold text-ink">{hovered.orders}</b>
            </p>
          </div>
        ) : null}
      </div>
    </Card>
  );
}
