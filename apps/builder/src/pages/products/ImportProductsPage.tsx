import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import DropArea from '@/components/media/DropArea';
import { Badge, Button, Card, StatTiles, Tabs } from '@/components/ui';
import { api } from '@/lib/api';
import ImportSources from './ImportSources';
import { downloadExample, planImport, readFile, SheetError, type Plan, type PlannedProduct } from './sheet';

const PER_REQUEST = 25;
/** Downloading pictures is the slow part, so requests with many stay small. */
const PICTURES_PER_REQUEST = 8;
const SHOWN = 100;

type Filter = 'all' | 'new' | 'update' | 'problem';

interface Outcome {
  added: number;
  updated: number;
  failed: { title: string; rows: number[]; message: string }[];
  warnings: { title: string; message: string }[];
  /** Products not reached, and why it stopped. */
  stopped: { left: number; reason: string } | null;
}

const KIND: Record<PlannedProduct['kind'], { label: string; tone: 'success' | 'info' | 'neutral' | 'danger' }> = {
  new: { label: 'New', tone: 'success' },
  update: { label: 'Update', tone: 'info' },
  same: { label: 'No change', tone: 'neutral' },
  problem: { label: 'Problem', tone: 'danger' },
};

const countOf = (n: number) => `${n.toLocaleString()} ${n === 1 ? 'product' : 'products'}`;

function rowsLabel(rows: number[]): string {
  const first = rows[0];
  const last = rows[rows.length - 1];
  if (rows.length === 1) return `Row ${first}`;
  if (last - first === rows.length - 1) return `Rows ${first}–${last}`;
  return `Rows ${rows.slice(0, 4).join(', ')}${rows.length > 4 ? '…' : ''}`;
}

function inBatches(items: PlannedProduct[]): PlannedProduct[][] {
  const all: PlannedProduct[][] = [];
  let batch: PlannedProduct[] = [];
  let pictures = 0;
  for (const item of items) {
    if (batch.length && (batch.length === PER_REQUEST || pictures + item.pictures > PICTURES_PER_REQUEST)) {
      all.push(batch);
      batch = [];
      pictures = 0;
    }
    batch.push(item);
    pictures += item.pictures;
  }
  if (batch.length) all.push(batch);
  return all;
}

function List({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card className="mt-3.5 overflow-hidden">
      <h3 className="border-b border-border px-4 py-3 text-sm font-medium text-ink">{title}</h3>
      <ul className="max-h-[420px] divide-y divide-border overflow-y-auto text-sm">{children}</ul>
    </Card>
  );
}

function Finished({ outcome, onAgain }: { outcome: Outcome; onAgain: () => void }) {
  const { added, updated, failed, warnings, stopped } = outcome;
  return (
    <div>
      <Card className="p-6">
        <p className="text-lg font-semibold text-ink">
          {stopped ? 'The import stopped before the end' : added + updated ? 'Import finished' : 'Nothing was imported'}
        </p>
        <p className="mt-1 max-w-2xl text-sm text-ink-secondary">
          {countOf(added)} added, {updated.toLocaleString()} updated{failed.length ? `, ${failed.length.toLocaleString()} not saved` : ''}.
          {stopped
            ? ` ${stopped.reason} There ${stopped.left === 1 ? 'is' : 'are'} ${countOf(stopped.left)} left. Import the same file again to finish: what’s already saved isn’t added twice.`
            : ''}
        </p>
        <div className="mt-5 flex flex-wrap gap-2">
          <Link to="/products" className="inline-flex min-h-[40px] items-center rounded-md bg-accent px-4 py-2 text-sm font-semibold text-accent-ink hover:bg-accent-hover">
            See your products
          </Link>
          <Button onClick={onAgain}>Import another file</Button>
        </div>
      </Card>
      {failed.length ? (
        <List title="Not saved">
          {failed.map((f, i) => (
            <li key={i} className="px-4 py-3">
              <p className="font-medium text-ink">
                {f.title} <span className="font-normal text-ink-tertiary">{rowsLabel(f.rows)}</span>
              </p>
              <p className="text-danger">{f.message}</p>
            </li>
          ))}
        </List>
      ) : null}
      {warnings.length ? (
        <List title="Saved, but check these">
          {warnings.map((w, i) => (
            <li key={i} className="px-4 py-3">
              <p className="font-medium text-ink">{w.title}</p>
              <p className="break-all text-ink-secondary">{w.message}</p>
            </li>
          ))}
        </List>
      ) : null}
    </div>
  );
}

export default function ImportProductsPage() {
  const client = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [reading, setReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const running = progress !== null;
  useEffect(() => {
    if (!running) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [running]);

  function reset() {
    setPlan(null);
    setOutcome(null);
    setError(null);
    setFilter('all');
  }

  async function open(file: File | undefined) {
    if (!file || reading || running) return;
    reset();
    setReading(true);
    try {
      // The store as it is now, not a cached copy, to compare the sheet with.
      const [data, products, collections] = await Promise.all([
        readFile(file),
        api.get('/products').then((r) => r.data.products),
        api.get('/collections').then((r) => r.data.collections),
      ]);
      const next = planImport(data, products, collections, window.location.origin);
      setPlan(next);
      if (next.products.some((p) => p.kind === 'problem')) setFilter('problem');
    } catch (err) {
      if (!(err instanceof SheetError)) console.error(err);
      setError(err instanceof SheetError ? err.message : 'We couldn’t read your store’s products to compare with. Check your connection and try again.');
    } finally {
      setReading(false);
    }
  }

  async function run(items: PlannedProduct[]) {
    const result: Outcome = { added: 0, updated: 0, failed: [], warnings: [], stopped: null };
    let done = 0;
    setProgress({ done, total: items.length });
    for (const batch of inBatches(items)) {
      try {
        const res = await api.post('/products/import', { products: batch.map((p) => p.payload) });
        (res.data.results as { ok: boolean; created?: boolean; message?: string; warnings?: string[] }[]).forEach((r, i) => {
          const { title, rows } = batch[i];
          if (!r.ok) result.failed.push({ title, rows, message: r.message ?? 'Something went wrong' });
          else if (r.created) result.added += 1;
          else result.updated += 1;
          r.warnings?.forEach((message) => result.warnings.push({ title, message }));
        });
      } catch (err: any) {
        const status = err?.response?.status;
        if (!status || status === 429 || status === 401) {
          result.stopped = { left: items.length - done, reason: err?.response?.data?.message ?? 'The connection was lost.' };
          break;
        }
        const message = err.response.data?.message ?? 'The server couldn’t save this one. Import it again.';
        batch.forEach(({ title, rows }) => result.failed.push({ title, rows, message }));
      }
      done += batch.length;
      setProgress({ done, total: items.length });
    }
    setProgress(null);
    setPlan(null);
    setOutcome(result);
    for (const key of ['products', 'media', 'dashboard']) void client.invalidateQueries({ queryKey: [key] });
  }

  const counts = { all: 0, new: 0, update: 0, same: 0, problem: 0 };
  plan?.products.forEach((p) => {
    counts.all += 1;
    counts[p.kind] += 1;
  });
  const ready = plan?.products.filter((p) => p.kind === 'new' || p.kind === 'update') ?? [];
  const shown = plan?.products.filter((p) => filter === 'all' || p.kind === filter) ?? [];

  return (
    <div>
      <div className="mb-6 max-w-2xl">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">Import products</h2>
        <p className="mt-1 text-sm text-ink-secondary">Bring in one product from a link or Alibaba, or many at once from a spreadsheet. You check everything before it’s saved.</p>
      </div>

      {outcome ? (
        <Finished outcome={outcome} onAgain={reset} />
      ) : progress ? (
        <Card className="p-6">
          <p className="text-lg font-semibold text-ink">
            Importing {progress.done.toLocaleString()} of {progress.total.toLocaleString()}
          </p>
          <p className="mt-1 text-sm text-ink-secondary">Keep this page open. Products with pictures take longer.</p>
          <div
            role="progressbar"
            aria-label="Products imported"
            aria-valuenow={progress.done}
            aria-valuemax={progress.total}
            className="mt-5 h-1.5 overflow-hidden rounded-full bg-surface-selected"
          >
            <div className="h-full bg-accent" style={{ width: `${Math.max(2, (progress.done / progress.total) * 100)}%` }} />
          </div>
        </Card>
      ) : plan ? (
        <>
          <StatTiles
            tiles={[
              { label: 'New', value: counts.new.toLocaleString(), note: 'Will be added' },
              { label: 'To update', value: counts.update.toLocaleString(), note: 'Already in your store' },
              { label: 'No change', value: counts.same.toLocaleString(), note: 'Same as your store' },
              { label: 'Problems', value: counts.problem.toLocaleString(), note: counts.problem ? 'Will be skipped' : 'None found' },
            ]}
          />
          {plan.notes.map((note) => (
            <p key={note} className="mb-3.5 text-sm text-ink-secondary">
              {note}
            </p>
          ))}
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-2.5 border-b border-border p-3.5">
              <Tabs
                label="Show"
                value={filter}
                onChange={setFilter}
                options={[
                  { value: 'all', label: 'All', count: counts.all },
                  { value: 'new', label: 'New', count: counts.new },
                  { value: 'update', label: 'To update', count: counts.update },
                  { value: 'problem', label: 'Problems', count: counts.problem },
                ]}
              />
              <div className="flex flex-wrap gap-2 sm:ml-auto">
                <Button onClick={reset}>Choose another file</Button>
                <Button variant="primary" disabled={!ready.length} onClick={() => void run(ready)}>
                  {ready.length ? `Import ${countOf(ready.length)}` : 'Nothing to import'}
                </Button>
              </div>
            </div>
            {shown.length ? (
              <ul className="divide-y divide-border text-sm">
                {shown.slice(0, SHOWN).map((p) => (
                  <li key={p.rows[0]} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-baseline sm:gap-4">
                    <span className="sm:w-[110px] sm:shrink-0">
                      <Badge dot tone={KIND[p.kind].tone}>
                        {KIND[p.kind].label}
                      </Badge>
                    </span>
                    <span className="min-w-0 sm:flex-1">
                      <span className="break-words font-medium text-ink">{p.title || 'No title'}</span> <span className="text-ink-tertiary">{rowsLabel(p.rows)}</span>
                    </span>
                    <span className={p.problem ? 'min-w-0 text-danger sm:flex-[1.5]' : 'min-w-0 text-ink-secondary sm:flex-[1.5]'}>
                      {p.problem ?? p.changes.join(', ')}
                    </span>
                  </li>
                ))}
                {shown.length > SHOWN ? <li className="px-4 py-3 text-ink-tertiary">And {(shown.length - SHOWN).toLocaleString()} more</li> : null}
              </ul>
            ) : (
              <p className="px-4 py-12 text-center text-sm text-ink-secondary">Nothing here.</p>
            )}
          </Card>
        </>
      ) : (
        <>
          <ImportSources />
          <DropArea onFiles={([file]) => void open(file)}>
            <div className="flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-border-strong bg-surface px-6 py-10 text-center">
              <FileSpreadsheet size={28} className="mb-3 text-ink-tertiary" aria-hidden />
              <p className="text-sm font-medium text-ink">{reading ? 'Reading your file' : 'Drop your spreadsheet here'}</p>
              <p className="mt-1 text-sm text-ink-secondary">Excel (.xlsx) or CSV. Shopify’s product export works too.</p>
              <div className="mt-5 flex flex-wrap justify-center gap-2">
                <Button variant="primary" disabled={reading} onClick={() => inputRef.current?.click()}>
                  <Upload size={15} aria-hidden />
                  Choose file
                </Button>
                <Button onClick={() => void downloadExample()}>
                  <Download size={15} aria-hidden />
                  Download example
                </Button>
              </div>
              <input
                ref={inputRef}
                type="file"
                accept=".xlsx,.csv,.tsv,.txt"
                className="hidden"
                onChange={(e) => {
                  void open(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </div>
          </DropArea>
          {error ? (
            <p role="alert" className="mt-3.5 rounded-md bg-danger-subtle px-4 py-3 text-sm text-danger">
              {error}
            </p>
          ) : null}
          <div className="mt-6 max-w-2xl text-sm text-ink-secondary">
            <p className="font-medium text-ink">To change products you already have</p>
            <ol className="mt-2 list-decimal space-y-1 pl-5">
              <li>
                Press Export on the{' '}
                <Link to="/products" className="font-medium text-link hover:text-link-hover">
                  Products
                </Link>{' '}
                page and open the file.
              </li>
              <li>Change prices, stock or anything else, and save it.</li>
              <li>Drop it here. Only what you changed is saved, and nothing is ever deleted.</li>
            </ol>
          </div>
        </>
      )}
    </div>
  );
}
