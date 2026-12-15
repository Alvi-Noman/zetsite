import type { HTMLAttributes } from 'react';
import clsx from 'clsx';

type Tone = 'neutral' | 'accent' | 'info' | 'success' | 'warning' | 'danger';

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: Tone;
  /** A quiet chip with a coloured dot, for statuses repeated down a table. */
  dot?: boolean;
}

const TONE_CLASSES: Record<Tone, string> = {
  neutral: 'bg-surface-selected text-ink-secondary',
  accent: 'bg-link-subtle text-link',
  info: 'bg-info-subtle text-info',
  success: 'bg-success-subtle text-success',
  warning: 'bg-warning-subtle text-warning',
  danger: 'bg-danger-subtle text-danger',
};

const DOT_CLASSES: Record<Tone, string> = {
  neutral: 'bg-ink-tertiary',
  accent: 'bg-accent',
  info: 'bg-info',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
};

export default function Badge({ tone = 'neutral', dot = false, className, children, ...props }: BadgeProps) {
  return (
    <span
      className={clsx(
        'inline-flex items-center whitespace-nowrap rounded-sm text-xs font-medium',
        dot ? 'gap-1.5 bg-surface-secondary px-2.5 py-1 text-ink' : ['px-2 py-0.5', TONE_CLASSES[tone]],
        className,
      )}
      {...props}
    >
      {dot ? <span aria-hidden className={clsx('h-[7px] w-[7px] rounded-full', DOT_CLASSES[tone])} /> : null}
      {children}
    </span>
  );
}
