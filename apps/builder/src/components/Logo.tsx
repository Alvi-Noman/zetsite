import clsx from 'clsx';

/** The slanted Z with the wordmark beside it. */
export default function Logo({ wordClassName }: { wordClassName?: string }) {
  return (
    <span className="inline-flex items-center gap-2.5" role="img" aria-label="zetsite">
      <svg viewBox="0 0 30 30" className="h-[30px] w-[30px] shrink-0" aria-hidden>
        <rect width="30" height="30" rx="9" fill="var(--accent)" />
        <path d="M10.5 7.5H23l-1.2 4-8.2 6.7h6.7L19 22.5H6.5l1.2-4 8.2-6.7H9.3z" fill="var(--accent-ink)" />
      </svg>
      <span aria-hidden className={clsx('font-speed text-xl font-extrabold italic leading-none tracking-[-0.035em] text-ink', wordClassName)}>
        zetsite
      </span>
    </span>
  );
}
