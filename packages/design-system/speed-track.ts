// The speed track: a page load replayed in real time on a canvas. One second on
// the track is one second on the clock. Shared by the admin and zetsite.com.

/** Google's "good" limit for Largest Contentful Paint. */
export const SPEED_LIMIT = 2.5;
const TAIL = 0.9;

interface Painter {
  canvas: HTMLCanvasElement;
  band: HTMLElement;
  lane: HTMLElement;
  /** Seconds the page takes to open, or null when not known yet. */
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
  const marker = at(Math.min(s, SPEED_LIMIT));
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
  if (open === null || !running || s >= SPEED_LIMIT) slant(Math.min(open === null ? at(SPEED_LIMIT) : marker, x0 + w - 2), 2.5, h, ink);
}

/** Seconds the whole track covers. */
export const trackScale = (open: number | null) => Math.max(SPEED_LIMIT, (open ?? 0) * 1.12);

export interface SpeedTrackOptions {
  /** Positioned element holding both the canvas and the lane. */
  band: HTMLElement;
  canvas: HTMLCanvasElement;
  /** Empty box where the ticks are drawn. */
  lane: HTMLElement;
  /** Seconds the page takes to open, or null to draw an idle track. */
  open: number | null;
  /** Shows the running seconds. */
  digits?: HTMLElement | null;
  /** Given a small jolt when the page is open. */
  number?: HTMLElement | null;
}

/** Plays at once; stays still for people who prefer reduced motion. */
export function createSpeedTrack({ band, canvas, lane, open, digits, number }: SpeedTrackOptions) {
  const slow = open !== null && open > SPEED_LIMIT;
  const painter: Painter = {
    canvas,
    band,
    lane,
    open,
    scale: trackScale(open),
    rgb: getComputedStyle(band).getPropertyValue(slow ? '--warning-rgb' : '--accent-rgb').trim(),
  };
  let frame = 0;
  const rest = () => {
    frame = 0;
    if (digits && open !== null) digits.textContent = open.toFixed(2);
    paint(painter, 99);
  };

  const replay = () => {
    cancelAnimationFrame(frame);
    if (open === null || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return rest();
    const end = Math.max(open, SPEED_LIMIT) + TAIL;
    let start = 0;
    let landed = false;
    const run = (now: number) => {
      start ||= now;
      const s = (now - start) / 1000;
      if (s >= end) return rest();
      if (digits) digits.textContent = Math.min(s, open).toFixed(2);
      if (s >= open && !landed) {
        landed = true;
        number?.animate([{ transform: 'skewX(-9deg) scale(1.07)' }, { transform: 'skewX(3deg) scale(0.99)', offset: 0.45 }, { transform: 'none' }], {
          duration: 340,
          easing: 'ease-out',
        });
      }
      paint(painter, s);
      frame = requestAnimationFrame(run);
    };
    frame = requestAnimationFrame(run);
  };

  replay();
  const observer = new ResizeObserver(() => {
    if (!frame) paint(painter, 99);
  });
  observer.observe(band);
  return {
    replay,
    destroy() {
      cancelAnimationFrame(frame);
      observer.disconnect();
    },
  };
}

/** A first visit from far away can take longer; only a fast opening is worth showing off. */
const SHOW_UNDER = 1;

/**
 * Calls back with the seconds until this visit's first page showed its content,
 * measured by the browser. Never calls if that took a second or more, or can't
 * be known. Returns a function that stops waiting.
 */
export function watchOpenTime(onOpen: (seconds: number) => void): () => void {
  if (!('PerformanceObserver' in window) || !PerformanceObserver.supportedEntryTypes?.includes('paint')) return () => {};
  const observer = new PerformanceObserver((list) => {
    const first = list.getEntriesByName('first-contentful-paint')[0];
    if (!first) return;
    const nav = performance.getEntriesByType('navigation')[0] as (PerformanceNavigationTiming & { activationStart?: number }) | undefined;
    const open = (first.startTime - (nav?.activationStart ?? 0)) / 1000;
    if (open > 0 && open < SHOW_UNDER) onOpen(open);
    observer.disconnect();
  });
  observer.observe({ type: 'paint', buffered: true });
  return () => observer.disconnect();
}
