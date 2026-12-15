import clsx from 'clsx';

interface TabsProps<T extends string> {
  options: { value: T; label: string; count?: number; title?: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  className?: string;
}

/** A segmented row of filters or views. Scrolls sideways when it runs out of room. */
export default function Tabs<T extends string>({ options, value, onChange, label, className }: TabsProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={clsx('flex max-w-full overflow-x-auto rounded-md border border-border bg-canvas p-[3px] [scrollbar-width:none]', className)}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.title || undefined}
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={clsx(
            'min-h-[34px] shrink-0 whitespace-nowrap rounded-[7px] px-3 text-sm font-medium',
            o.value === value ? 'bg-surface-selected text-ink' : 'text-ink-secondary hover:text-ink',
          )}
        >
          {o.label}
          {o.count !== undefined ? <span className="ml-1.5 text-ink-tertiary">{o.count.toLocaleString()}</span> : null}
        </button>
      ))}
    </div>
  );
}
