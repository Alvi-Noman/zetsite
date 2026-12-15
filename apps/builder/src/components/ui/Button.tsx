import { forwardRef, type ButtonHTMLAttributes } from 'react';
import clsx from 'clsx';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

const VARIANT_CLASSES: Record<Variant, string> = {
  primary: 'bg-accent font-semibold text-accent-ink hover:bg-accent-hover',
  secondary: 'border border-border bg-surface-secondary font-medium text-ink hover:bg-surface-selected',
  ghost: 'font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink',
  danger: 'border border-border bg-surface-secondary font-medium text-danger hover:border-danger hover:bg-danger-subtle',
};

const SIZE_CLASSES: Record<Size, string> = {
  sm: 'min-h-[32px] px-2.5 py-1 text-sm',
  md: 'min-h-[40px] px-4 py-2 text-sm',
};

const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'secondary', size = 'md', className, ...props }, ref) => (
    <button
      ref={ref}
      className={clsx(
        'inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-md transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        className,
      )}
      {...props}
    />
  ),
);
Button.displayName = 'Button';

export default Button;
