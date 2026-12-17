import type { FormEvent, ReactNode, RefObject } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Loader2 } from 'lucide-react';
import Logo from '@/components/Logo';
import { useSpeedReplay } from '@/components/speed/useSpeedReplay';
import { Button } from '@/components/ui';
import { useOpenTime } from './useOpenTime';

/** Larger than the admin's dense fields; 16px or more also stops phones zooming in on focus. */
export const AUTH_FIELD = 'h-14 px-5 !text-[17px] [&:not(:focus)]:!border-border-strong';

/**
 * One open page: the form has the middle to itself, and the speed track runs
 * the full width underneath, replaying how fast the page just opened.
 */
export default function AuthLayout({ prompt, to, action, children }: { prompt: string; to: string; action: string; children: ReactNode }) {
  const open = useOpenTime();
  const { bandRef, canvasRef, laneRef, numberRef, digitsRef, replay } = useSpeedReplay(open);

  return (
    <div ref={bandRef as RefObject<HTMLDivElement>} className="relative flex min-h-dvh flex-col overflow-hidden bg-canvas">
      <canvas ref={canvasRef} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />

      <header className="relative flex items-center justify-between gap-4 px-5 py-5 sm:px-10 sm:py-7">
        <Logo />
        <p className="flex items-center gap-4 text-[15px] text-ink-secondary">
          <span className="hidden sm:inline">{prompt}</span>
          <Link to={to} className="rounded-md border border-border-strong px-4 py-2 font-medium text-ink hover:bg-surface-hover">
            {action}
          </Link>
        </p>
      </header>

      <main className="relative flex flex-1 flex-col items-center justify-center px-5 py-10 sm:px-10">{children}</main>

      <footer>
        <div className="relative flex min-h-[40px] items-end justify-between gap-4 px-5 text-sm text-ink-secondary sm:px-10">
          {open !== null ? (
            <>
              <p className="flex items-baseline gap-3">
                <span>Opened in</span>
                <span ref={numberRef} className="origin-bottom-left whitespace-nowrap font-speed text-[34px] font-extrabold italic leading-none tracking-[-0.04em] text-accent">
                  <span ref={digitsRef}>{open.toFixed(2)}</span>
                  <span className="ml-[0.1em] text-[0.5em]">s</span>
                </span>
              </p>
              <button type="button" onClick={replay} className="font-medium text-ink-secondary hover:text-ink">
                Replay
              </button>
            </>
          ) : null}
        </div>
        <div ref={laneRef} className="mx-5 mb-5 mt-4 h-10 sm:mx-10 sm:mb-8 sm:h-14" />
      </footer>
    </div>
  );
}

export function AuthTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-10 text-center">
      <h1 className="text-[clamp(36px,5vw,56px)] font-semibold leading-[1.06] tracking-[-0.045em] text-ink">{children}</h1>
      {sub ? <div className="mt-3 text-[17px] text-ink-secondary">{sub}</div> : null}
    </div>
  );
}

export function AuthError({ children }: { children: ReactNode }) {
  return children ? (
    <p role="alert" className="rounded-md bg-danger-subtle px-5 py-3.5 text-[15px] text-danger">
      {children}
    </p>
  ) : null;
}

export function AuthSubmit({ children, busy = false, disabled }: { children: ReactNode; busy?: boolean; disabled?: boolean }) {
  return (
    <Button type="submit" variant="primary" disabled={busy || disabled} className="h-14 w-full !text-[17px]">
      {children}
      {busy ? <Loader2 size={19} className="animate-spin" /> : <ArrowRight size={19} />}
    </Button>
  );
}

/** The email and password form both pages end with. */
export function AuthForm({ onSubmit, children }: { onSubmit: (e: FormEvent) => void; children: ReactNode }) {
  return (
    <form onSubmit={onSubmit} className="w-full max-w-[460px] space-y-6">
      {children}
    </form>
  );
}

export function Field({ id, label, hint, aside, children }: { id: string; label: string; hint?: ReactNode; aside?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <div className="mb-2.5 flex items-baseline justify-between gap-4 text-[15px]">
        <label htmlFor={id} className="font-medium text-ink">
          {label}
        </label>
        {aside}
      </div>
      {children}
      {hint ? <div className="mt-2.5 text-sm text-ink-tertiary">{hint}</div> : null}
    </div>
  );
}
