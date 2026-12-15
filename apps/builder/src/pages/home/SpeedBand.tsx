import { SPEED_LIMIT } from '@zetsite/design-system/speed-track';
import { useSpeedReplay } from '@/components/speed/useSpeedReplay';
import type { Dashboard } from '@/lib/queries';

/**
 * How fast the live homepage opens for shoppers, replayed in real time: one
 * second on the track is one second on the clock. Plays once per visit to the
 * home page and on Replay; still for people who prefer reduced motion.
 */
export default function SpeedBand({ speed }: { speed: Dashboard['speed'] }) {
  const open = speed ? speed.ms / 1000 : null;
  const { bandRef, canvasRef, laneRef, numberRef, digitsRef, replay, slow, scale } = useSpeedReplay(open);

  const gap = open === null ? 0 : Math.abs(SPEED_LIMIT - open);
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
              onClick={replay}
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
