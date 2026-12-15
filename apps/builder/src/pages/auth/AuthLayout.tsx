import type { FormEvent, ReactNode } from 'react';
import { ArrowRight, Loader2 } from 'lucide-react';
import Logo from '@/components/Logo';
import { Button } from '@/components/ui';

/** Larger than the admin's dense fields; 16px also stops phones zooming in on focus. */
export const AUTH_FIELD = 'h-12 px-4 !text-[16px]';

/**
 * Form on one side, a live stage on the other. On phones the form comes first
 * and the stage follows it.
 */
export default function AuthLayout({
  title,
  subtitle,
  error,
  submitLabel,
  submitting,
  disabled,
  onSubmit,
  footer,
  stage,
  children,
}: {
  title: string;
  subtitle: string;
  error: string | null;
  submitLabel: string;
  submitting: boolean;
  disabled?: boolean;
  onSubmit: (e: FormEvent) => void;
  footer: ReactNode;
  stage: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-canvas lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(440px,520px)]">
      <main className="flex flex-col border-border bg-surface px-5 pb-10 pt-6 sm:px-12 lg:order-2 lg:min-h-dvh lg:border-l lg:pt-8">
        <div className="lg:hidden">
          <Logo />
        </div>
        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center pt-10 lg:pt-0">
          <h1 className="text-[32px] font-semibold leading-[1.15] tracking-[-0.035em] text-ink">{title}</h1>
          <p className="mb-8 mt-2 text-[15px] text-ink-secondary">{subtitle}</p>
          <form onSubmit={onSubmit} className="space-y-5">
            {children}
            {error ? (
              <p role="alert" className="rounded-md bg-danger-subtle px-4 py-3 text-sm text-danger">
                {error}
              </p>
            ) : null}
            <Button type="submit" variant="primary" disabled={submitting || disabled} className="h-12 w-full !text-[15px]">
              {submitLabel}
              {submitting ? <Loader2 size={17} className="animate-spin" /> : <ArrowRight size={17} />}
            </Button>
          </form>
          <p className="mt-6 text-sm text-ink-secondary">{footer}</p>
        </div>
      </main>
      {stage}
    </div>
  );
}

export function Field({ id, label, hint, children }: { id: string; label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {hint ? <div className="mt-2 text-xs text-ink-tertiary">{hint}</div> : null}
    </div>
  );
}
