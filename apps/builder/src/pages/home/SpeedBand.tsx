import { useEffect, useRef } from 'react';
import type { Dashboard } from '@/lib/queries';

/** Google's "good" limit for Largest Contentful Paint. */
const LIMIT = 2.5;
const TAIL = 0.9;

interface Painter {
  canvas: HTMLCanvasElement;
  band: HTMLElement;
  lane: HTMLElement;
  /** Seconds the homepage takes, or null before the first visit. */
  open: number | null;
  scale: number;
  rgb: string;
}

/** Draws the track as it looks `s` seconds into the replay. */
function paint({ canvas, band, lane, open, scale, rgb }: Painter, s: number) {
  const g = canvas.getContext('2d');
  if (!g) return;
  const W = band.clientWidth;
  const H = band.clientHeight;
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(W * dpr) || canvas.height !== Math.round(H * dpr)) {
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);

  const lime = (a: number) => `rgb(${rgb} / ${a})`;
  const css = getComputedStyle(band);
  const idle = css.getPropertyValue('--surface-selected').trim();
  const passed = css.getPropertyValue('--chart-muted').trim();
  const ink = css.getPropertyValue('--ink').trim();
  const spark = css.getPropertyValue('--spark-rgb').trim();

  const x0 = lane.offsetLeft;
  const w = lane.clientWidth;
  const h = lane.clientHeight;
  const base = lane.offsetTop + h;
  const at = (v: number) => x0 + (Math.min(v, scale) / scale) * w;
  const head = open === null ? x0 - 1 : at(Math.min(s, open));
  const marker = at(Math.min(s, LIMIT));
  const after = open === null ? 99 : s - open;
  const running = after < 0;

  if (open !== null) {
    // Glow under the finish point.
    const strength = running ? 0.1 + (0.16 * s) / open : 0.14 + 0.4 * Math.exp(-after * 4);
    const glow = g.createRadialGradient(head, base - h / 2, 0, head, base - h / 2, Math.max(220, w * 0.3));
    glow.addColorStop(0, lime(strength));
    glow.addColorStop(1, lime(0));
    g.fillStyle = glow;
    g.fillRect(0, 0, W, H);

    // Wind lines while the page is opening.
    const wind = running ? Math.min(1, s * 9) : Math.max(0, 1 - after * 3.2);
    for (let i = 0; wind > 0 && i < 22; i++) {
      const speed = 1.5 + ((i * 37) % 11) / 6;
      const len = 70 + ((i * 53) % 9) * 26;
      const x = ((i * 0.137 + s * speed) % 1.25) * (W + len) - len;
      const y = 8 + (((i * 61) % 97) / 97) * (base - h - 14);
      const line = g.createLinearGradient(x, 0, x + len, 0);
      line.addColorStop(0, lime(0));
      line.addColorStop(1, lime(0.34 * wind));
      g.fillStyle = line;
      g.fillRect(x, y, len, i % 4 ? 1 : 2);
    }
  }

  // Slanted ticks. When the page is open, a wave runs on down the track.
  const count = Math.max(44, Math.round(w / 11));
  const step = w / count;
  const tick = Math.max(2.5, step * 0.42);
  const wave = head + Math.max(0, after) * w * 1.15;
  const waveSize = running ? 0 : Math.exp(-after * 1.9);
  const slant = (x: number, width: number, height: number, fill: string) => {
    const lean = (0.2 * height) / 2;
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(x - width / 2 - lean, base);
    g.lineTo(x + width / 2 - lean, base);
    g.lineTo(x + width / 2 + lean, base - height);
    g.lineTo(x - width / 2 + lean, base - height);
    g.fill();
  };
  for (let i = 0; i < count; i++) {
    const x = x0 + (i + 0.5) * step;
    const on = x <= head;
    const near = open === null ? 0 : Math.exp(-(((x - head) / (w * 0.035)) ** 2));
    const lift = on ? 0 : waveSize * Math.exp(-(((x - wave) / (w * 0.05)) ** 2));
    const along = on ? (x - x0) / Math.max(1, head - x0) : 0;
    const height = h * Math.min(1, (on ? 0.46 + 0.3 * along : 0.4) + near * (running ? 0.5 : 0.24) + lift * 0.55);
    const fill = on ? lime(0.3 + 0.7 * along ** 1.5) : lift > 0.03 ? lime(Math.min(1, 0.16 + lift)) : open !== null && x <= marker ? passed : idle;
    slant(x, tick, height, fill);
  }

  if (open !== null) {
    // The streak, then sparks thrown forward as it stops.
    const tail = running ? 1 : Math.max(0, 1 - after * 4);
    if (tail > 0) {
      const y = base - h * 0.5;
      const len = Math.min(head + x0, w * 0.26);
      const streak = g.createLinearGradient(head - len, 0, head, 0);
      streak.addColorStop(0, lime(0));
      streak.addColorStop(1, `rgb(${spark} / ${tail})`);
      g.fillStyle = streak;
      g.beginPath();
      g.moveTo(head - len, y);
      g.lineTo(head, y - 5);
      g.lineTo(head + 15, y);
      g.lineTo(head, y + 5);
      g.fill();
    }
    for (let i = 0; !running && after < 0.8 && i < 34; i++) {
      const angle = -0.95 + (((i * 29) % 34) / 34) * 1.5;
      const reach = (150 + ((i * 47) % 31) * 13) * (1 - Math.exp(-after * 3.4));
      const x = head + Math.cos(angle) * reach;
      const y = base - h * 0.5 + Math.sin(angle) * reach * 0.6 + after * after * 90;
      const len = 13 * (1 - after / 0.8);
      g.strokeStyle = lime((1 - after / 0.8) ** 1.4);
      g.lineWidth = i % 3 ? 1.5 : 2.5;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x - Math.cos(angle) * len, y - Math.sin(angle) * len * 0.6);
      g.stroke();
    }
  }
  // Google's limit: still on its way long after a fast store is open.
  if (open === null || !running || s >= LIMIT) slant(Math.min(open === null ? at(LIMIT) : marker, x0 + w - 2), 2.5, h, ink);
}

/**
 * How fast the live homepage opens for shoppers, replayed in real time: one
 * second on the track is one second on the clock. Plays once per visit to the
 * home page and on Replay; still for people who prefer reduced motion.
 */
export default function SpeedBand({ speed }: { speed: Dashboard['speed'] }) {
  const bandRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const laneRef = useRef<HTMLDivElement>(null);
  const numberRef = useRef<HTMLDivElement>(null);
  const digitsRef = useRef<HTMLSpanElement>(null);
  const replayRef = useRef<() => void>(() => {});

  const open = speed ? speed.ms / 1000 : null;
  const slow = open !== null && open > LIMIT;
  const scale = Math.max(LIMIT, (open ?? 0) * 1.12);

  useEffect(() => {
    const band = bandRef.current;
    const canvas = canvasRef.current;
    const lane = laneRef.current;
    if (!band || !canvas || !lane) return;
    const painter: Painter = { canvas, band, lane, open, scale, rgb: getComputedStyle(band).getPropertyValue(slow ? '--warning-rgb' : '--accent-rgb').trim() };
    let frame = 0;
    const rest = () => {
      frame = 0;
      if (digitsRef.current && open !== null) digitsRef.current.textContent = open.toFixed(2);
      paint(painter, 99);
    };

    replayRef.current = () => {
      cancelAnimationFrame(frame);
      if (open === null || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return rest();
      const end = Math.max(open, LIMIT) + TAIL;
      let start = 0;
      let landed = false;
      const run = (now: number) => {
        start ||= now;
        const s = (now - start) / 1000;
        if (s >= end) return rest();
        if (digitsRef.current) digitsRef.current.textContent = Math.min(s, open).toFixed(2);
        if (s >= open && !landed) {
          landed = true;
          numberRef.current?.animate(
            [{ transform: 'skewX(-9deg) scale(1.07)' }, { transform: 'skewX(3deg) scale(0.99)', offset: 0.45 }, { transform: 'none' }],
            { duration: 340, easing: 'ease-out' },
          );
        }
        paint(painter, s);
        frame = requestAnimationFrame(run);
      };
      frame = requestAnimationFrame(run);
    };

    replayRef.current();
    const observer = new ResizeObserver(() => {
      if (!frame) paint(painter, 99);
    });
    observer.observe(band);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [open, scale, slow]);

  const gap = open === null ? 0 : Math.abs(LIMIT - open);
  const openAt = open === null ? 0 : (open / scale) * 100;

  return (
    <section
      ref={bandRef}
      aria-label={open === null ? 'Storefront speed' : `Your homepage opens in ${open.toFixed(2)} seconds. Google’s limit is 2.5 seconds.`}
      className="relative -mx-4 mb-5 px-4 pt-1 md:-mx-6 md:px-6"
    >
      <canvas
        ref={canvasRef}
        aria-hidden
        className="pointer-events-none absolute inset-0 h-full w-full [mask-image:linear-gradient(transparent,#000_35%,#000_calc(100%-24px),transparent)]"
      />
      <div className="relative sm:flex sm:items-end sm:justify-between sm:gap-6">
        <div>
          <p className="mb-3.5 flex items-center gap-2 text-sm font-medium text-ink">
            <span aria-hidden className={`h-2 w-2 rounded-full ring-4 ${open === null ? 'bg-ink-tertiary ring-surface-selected' : slow ? 'bg-warning ring-warning-subtle' : 'bg-accent ring-link-subtle'}`} />
            {open === null ? 'Storefront speed' : 'Your homepage opens in'}
          </p>
          {open === null ? (
            <div className="max-w-xl pb-1">
              <p className="text-2xl font-semibold tracking-tight text-ink">Waiting for your first visits</p>
              <p className="mt-1 text-sm text-ink-secondary">
                Once shoppers open your homepage, you’ll see here how fast it loads for them.
              </p>
            </div>
          ) : (
            <div
              ref={numberRef}
              className={`origin-bottom-left whitespace-nowrap font-speed text-[clamp(84px,12vw,160px)] font-extrabold italic leading-[0.86] tracking-[-0.05em] ${slow ? 'text-warning' : 'text-accent'}`}
            >
              <span ref={digitsRef}>{open.toFixed(2)}</span>
              <span className="ml-[0.1em] text-[0.36em]">s</span>
            </div>
          )}
        </div>
        {open !== null && speed ? (
          <div className="flex flex-wrap items-baseline gap-x-2 pt-3 text-sm text-ink-secondary sm:block sm:pb-1 sm:pt-0 sm:text-right">
            <p className="font-semibold tracking-tight text-ink sm:text-2xl">{slow ? `${gap.toFixed(2)} s too slow` : `${gap.toFixed(2)} s to spare`}</p>
            <p>{slow ? 'past Google’s limit' : 'before Google’s limit'}</p>
            <p className="w-full text-xs text-ink-tertiary sm:mt-1" title="Three in four visits are this fast or faster">
              From {speed.visits.toLocaleString()} {speed.visits === 1 ? 'visit' : 'visits'} in the last 28 days
            </p>
            <button
              type="button"
              onClick={() => replayRef.current()}
              className="min-h-[40px] font-medium text-ink underline decoration-border-strong underline-offset-4 hover:decoration-accent"
            >
              Replay
            </button>
          </div>
        ) : null}
      </div>
      <div ref={laneRef} className="relative mt-3 h-14 sm:mt-4 sm:h-[76px]" />
      <div className="relative h-7 pt-1.5 text-xs">
        {open !== null ? (
          <span
            className="absolute text-ink"
            // Past the middle the label sits to the left of its mark, clear of the edge.
            style={openAt > 50 ? { right: `${100 - openAt}%` } : { left: `${openAt}%` }}
          >
            Your homepage
          </span>
        ) : null}
        <span className="absolute text-ink-tertiary" style={slow ? { left: 0 } : { right: 0 }}>
          {slow ? 'White mark: Google’s limit, 2.5 s' : 'Google’s limit 2.5 s'}
        </span>
      </div>
    </section>
  );
}
