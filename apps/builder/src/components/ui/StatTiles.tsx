interface StatTilesProps {
  tiles: { label: string; value: string; note?: string }[];
}

/** The row of headline figures above a list page. */
export default function StatTiles({ tiles }: StatTilesProps) {
  return (
    <div className="mb-3.5 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
      {tiles.map((t) => (
        <div key={t.label} className="min-w-0 rounded-xl border border-border bg-surface px-[18px] py-4">
          <p className="text-sm text-ink-secondary">{t.label}</p>
          <p className="mt-0.5 truncate text-2xl font-semibold tracking-tight text-ink">{t.value}</p>
          {t.note ? <p className="text-xs text-ink-tertiary">{t.note}</p> : null}
        </div>
      ))}
    </div>
  );
}
