import { useEffect, useState } from 'react';
import Logo from '@/components/Logo';
import { useSpeedReplay } from '@/components/speed/useSpeedReplay';

/**
 * Seconds until this visit's first page showed its content, measured by the
 * browser. Null if it can't be known, such as a tab opened in the background.
 */
function useOpenTime(): number | null {
  const [seconds, setSeconds] = useState<number | null>(null);
  useEffect(() => {
    if (!('PerformanceObserver' in window) || !PerformanceObserver.supportedEntryTypes?.includes('paint')) return;
    const observer = new PerformanceObserver((list) => {
      const paint = list.getEntriesByName('first-contentful-paint')[0];
      if (!paint) return;
      const nav = performance.getEntriesByType('navigation')[0] as (PerformanceNavigationTiming & { activationStart?: number }) | undefined;
      const open = (paint.startTime - (nav?.activationStart ?? 0)) / 1000;
      // Beyond this the tab was waiting in the background, not loading.
      if (open > 0 && open < 10) setSeconds(open);
      observer.disconnect();
    });
    observer.observe({ type: 'paint', buffered: true });
    return () => observer.disconnect();
  }, []);
  return seconds;
}

/** The login page's stage: how fast zetsite just opened for this person. */
export default function SpeedStage() {
  const open = useOpenTime();
  const { bandRef, canvasRef, laneRef, numberRef, digitsRef, replay, slow } = useSpeedReplay(open);

  return (
    <section ref={bandRef} aria-label="zetsite speed" className="relative flex flex-1 flex-col overflow-hidden px-5 pb-8 pt-10 sm:px-12 lg:sticky lg:top-0 lg:h-dvh lg:px-14 lg:pb-12 lg:pt-8">
      <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />
      <div className="relative hidden lg:block">
        <Logo />
      </div>
      <div className="relative mt-auto">
        {open !== null ? (
          <>
            <p className="mb-4 text-[15px] font-medium text-ink">zetsite just opened in</p>
            <div
              ref={numberRef}
              className={`origin-bottom-left whitespace-nowrap font-speed text-[clamp(88px,15vw,236px)] font-extrabold italic leading-[0.84] tracking-[-0.05em] ${slow ? 'text-warning' : 'text-accent'}`}
            >
              <span ref={digitsRef}>{open.toFixed(2)}</span>
              <span className="ml-[0.1em] text-[0.36em]">s</span>
            </div>
          </>
        ) : (
          <p className="max-w-md text-[clamp(36px,5vw,64px)] font-semibold leading-[1.05] tracking-[-0.04em] text-ink">Your store, without the wait.</p>
        )}
      </div>
      <div ref={laneRef} className="mt-8 h-14 shrink-0 lg:mt-10 lg:h-24" />
      <div className="relative mt-4 flex min-h-[20px] flex-wrap items-baseline justify-between gap-x-6 gap-y-1 text-sm text-ink-secondary">
        {open !== null ? (
          <>
            <span>
              Measured just now, on your device.
              {slow ? null : <span className="hidden sm:inline"> The whole track is 2.5 seconds.</span>}
            </span>
            <button type="button" onClick={replay} className="font-medium text-ink underline decoration-border-strong underline-offset-4 hover:decoration-accent">
              Replay
            </button>
          </>
        ) : null}
      </div>
    </section>
  );
}
