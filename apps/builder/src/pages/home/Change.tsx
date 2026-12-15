import clsx from 'clsx';

/** Percentage change as a chip. Nothing to compare with shows nothing. */
export default function Change({ now, before }: { now: number; before: number }) {
  if (!before) return null;
  const percent = Math.round((now / before - 1) * 100);
  return (
    <span
      className={clsx(
        'inline-block rounded-sm px-2 py-0.5 text-xs font-semibold',
        percent < 0 ? 'bg-danger-subtle text-danger' : 'bg-link-subtle text-link',
      )}
    >
      {percent < 0 ? '↓' : '↑'} {Math.abs(percent)}%
    </span>
  );
}
