import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Copy, Download, LayoutGrid, Link2, List, Package, Plus, Search, Upload } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import { Button, Card, IconButton, Input, PageLoading, ResponsiveImage, Select, Tabs } from '@/components/ui';
import Modal from '@/components/Modal';
import DuplicateProductDialog from '@/components/DuplicateProductDialog';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { copyStoreLink } from '@/lib/copyStoreLink';
import { money } from '@/lib/format';
import { showToast } from '@/lib/toast';
import { useCurrency, useProducts, type ProductRow } from '@/lib/queries';
import { isUncounted } from '@/lib/stock';

const LOW_STOCK = 10;
/** A full stock bar; beyond this, more stock doesn't need a longer bar. */
const FULL_BAR = 100;
const LAYOUT_KEY = 'zetsite.products.layout';
const PAGE_SIZE = 50;
/** The most the server takes in one bulk request. */
const BULK_CHUNK = 500;
/** How long Undo is offered before a delete is sent; matches the toast. */
const UNDO_MS = 8000;

/**
 * Products deleted but still inside their Undo window. Kept outside the page
 * so they stay hidden if the merchant opens another page and comes back.
 */
const pendingDelete = new Set<string>();

function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** Units left across variants; null when stock isn't tracked: a variant without a count, or no options and no count. */
function stockOf(p: ProductRow): number | null {
  if (!p.variants?.length) return typeof p.available === 'number' ? p.available : null;
  return p.variants?.length && !p.variants.some((v) => isUncounted(v.available)) ? p.variants.reduce((sum, v) => sum + (v.available ?? 0), 0) : null;
}

function inventoryNote(p: ProductRow): string | null {
  const n = p.variants?.length ?? 0;
  return n > 1 ? `${n.toLocaleString()} variants` : null;
}

function Thumb({ product, sizes }: { product: ProductRow; sizes: string }) {
  const image = product.media.find((m) => m.type === 'image');
  return image ? (
    <ResponsiveImage variants={image.variants} fallbackSrc={image.url} alt="" sizes={sizes} />
  ) : (
    <span className="grid h-full w-full place-items-center text-ink-tertiary">
      <Package size={20} />
    </span>
  );
}

function Stock({ product, bar }: { product: ProductRow; bar: string }) {
  const left = stockOf(product);
  if (left === null) return <span className="text-xs text-ink-tertiary">Stock not tracked</span>;
  return (
    <div>
      <div className={clsx('mb-1.5 h-1.5 overflow-hidden rounded-full bg-surface-selected', bar)}>
        <div
          className={clsx('h-full rounded-full', left < LOW_STOCK ? 'bg-chart-3' : 'bg-chart-1')}
          style={{ width: `${Math.min(100, (left / FULL_BAR) * 100)}%` }}
        />
      </div>
      <span className={clsx('text-xs', left <= 0 ? 'text-danger' : left < LOW_STOCK ? 'text-warning' : 'text-ink-secondary')}>
        {left <= 0 ? 'Sold out' : left < LOW_STOCK ? `Only ${left} left` : `${left.toLocaleString()} in stock`}
      </span>
    </div>
  );
}

export default function ProductsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [exporting, setExporting] = useState(false);
  const client = useQueryClient();
  const { data: allProducts, isError, refetch } = useProducts();
  // Bumped when a delete starts or is undone, so the hidden list is read again.
  const [deletes, setDeletes] = useState(0);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `deletes` says pendingDelete changed
  const products = useMemo(() => allProducts?.filter((p) => !pendingDelete.has(p.id)), [allProducts, deletes]);
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [duplicateFor, setDuplicateFor] = useState<ProductRow[] | null>(null);
  const [collectionOpen, setCollectionOpen] = useState(false);
  const currency = useCurrency();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [layout, setLayout] = useState<'grid' | 'list'>(() => (localStorage.getItem(LAYOUT_KEY) === 'grid' ? 'grid' : 'list'));

  const low = params.get('stock') === 'low';
  const category = params.get('category') ?? '';
  const filter = low ? 'low' : category ? `c:${category}` : 'all';

  const isLow = (p: ProductRow) => {
    const left = stockOf(p);
    return left !== null && left < LOW_STOCK;
  };

  const tabs = useMemo(() => {
    const byCategory = new Map<string, number>();
    products?.forEach((p) => p.category && byCategory.set(p.category, (byCategory.get(p.category) ?? 0) + 1));
    return [
      { value: 'all', label: 'All', count: products?.length ?? 0 },
      { value: 'low', label: 'Low stock', count: products?.filter(isLow).length ?? 0 },
      ...[...byCategory].sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ value: `c:${name}`, label: name, count })),
    ];
  }, [products]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (products ?? []).filter(
      (p) =>
        (!low || isLow(p)) &&
        (!category || p.category === category) &&
        (!q || [p.title, p.category, p.sku, ...p.variants.map((v) => v.sku)].join(' ').toLowerCase().includes(q)),
    );
  }, [products, query, low, category]);

  useEffect(() => setPage(0), [query, low, category]);
  // Products that left the list (deleted, filtered out elsewhere) can't stay selected.
  useEffect(() => {
    if (!products) return;
    const ids = new Set(products.map((p) => p.id));
    setSelected((prev) => ([...prev].every((id) => ids.has(id)) ? prev : new Set([...prev].filter((id) => ids.has(id)))));
  }, [products]);

  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const pageItems = shown.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
  const allOnPage = pageItems.length > 0 && pageItems.every((p) => selected.has(p.id));
  const someOnPage = pageItems.some((p) => selected.has(p.id));
  const picked = (products ?? []).filter((p) => selected.has(p.id));

  function togglePage() {
    setSelected((prev) => {
      const next = new Set(prev);
      pageItems.forEach((p) => (allOnPage ? next.delete(p.id) : next.add(p.id)));
      return next;
    });
  }

  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  /** Hides them at once and sends the delete when the Undo window closes. */
  function deletePicked() {
    const ids = picked.map((p) => p.id);
    if (!ids.length) return;
    ids.forEach((id) => pendingDelete.add(id));
    setDeletes((n) => n + 1);
    setSelected(new Set());
    const restore = () => {
      ids.forEach((id) => pendingDelete.delete(id));
      setDeletes((n) => n + 1);
    };
    const timer = setTimeout(async () => {
      try {
        for (const part of chunks(ids, BULK_CHUNK)) await api.post('/products/bulk', { action: 'delete', ids: part });
      } catch {
        showToast({ message: 'Couldn’t delete some products. Try again.', tone: 'danger' });
      } finally {
        ids.forEach((id) => pendingDelete.delete(id));
        await client.invalidateQueries({ queryKey: ['products'] });
        setDeletes((n) => n + 1);
      }
    }, UNDO_MS);
    showToast({
      message: ids.length === 1 ? 'Product deleted' : `${ids.length.toLocaleString()} products deleted`,
      onUndo: () => {
        clearTimeout(timer);
        restore();
      },
    });
  }

  async function exportAll() {
    setExporting(true);
    try {
      const [{ exportProducts }, fresh, collections] = await Promise.all([
        import('./sheet'),
        api.get('/products').then((r) => r.data.products),
        api.get('/collections').then((r) => r.data.collections),
      ]);
      const { tooLong } = await exportProducts(fresh, collections, user?.store?.name ?? '');
      if (tooLong) showToast({ message: `Some long descriptions don’t fit in Excel, so ${tooLong} ${tooLong === 1 ? 'was' : 'were'} left empty.` });
    } catch {
      showToast({ message: 'Couldn’t export your products. Try again.', tone: 'danger' });
    } finally {
      setExporting(false);
    }
  }

  function chooseLayout(next: 'grid' | 'list') {
    setLayout(next);
    localStorage.setItem(LAYOUT_KEY, next);
  }

  const price = (p: ProductRow) => (p.price !== undefined && p.price !== null ? money(p.price, currency) : '—');

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Products</h2>
          {products?.length ? (
            <p className="mt-1 text-sm text-ink-secondary">
              {products.length === 1 ? '1 product' : `${products.length.toLocaleString()} products`}
              {tabs[1].count ? `, ${tabs[1].count} running low or sold out` : ''}
            </p>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-2">
          {products?.length ? (
            <Button onClick={() => void exportAll()} disabled={exporting}>
              <Download size={15} aria-hidden />
              Export
            </Button>
          ) : null}
          <Button onClick={() => navigate('/products/import')}>
            <Upload size={15} aria-hidden />
            Import
          </Button>
          <Button variant="primary" onClick={() => navigate('/products/new')}>
            <Plus size={16} />
            Add product
          </Button>
        </div>
      </div>

      {!products && !isError && <PageLoading />}
      {!products && isError && (
        <Card className="p-8 text-center">
          <p className="text-sm font-medium text-ink">Your products didn’t load</p>
          <Button className="mt-4" onClick={() => refetch()}>
            Try again
          </Button>
        </Card>
      )}

      {products?.length === 0 && (
        <div className="flex min-h-[300px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface px-4 text-center">
          <Package size={28} className="mb-3 text-ink-tertiary" />
          <p className="text-sm font-medium text-ink">No products yet</p>
          <p className="mb-4 text-sm text-ink-secondary">Add your first product to get started.</p>
          <Button variant="primary" onClick={() => navigate('/products/new')}>
            Add product
          </Button>
        </div>
      )}

      {products && products.length > 0 && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-2.5 border-b border-border p-3.5">
            <Tabs
              label="Filter products"
              options={tabs}
              value={filter}
              onChange={(v) => setParams(v === 'low' ? { stock: 'low' } : v.startsWith('c:') ? { category: v.slice(2) } : {}, { replace: true })}
            />
            <div className="relative min-w-[180px] flex-1">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-tertiary" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or SKU" aria-label="Search products by name or SKU" className="h-[42px] pl-9" />
            </div>
            <div className="flex gap-1">
              <IconButton aria-label="Grid view" aria-pressed={layout === 'grid'} onClick={() => chooseLayout('grid')} className={clsx('h-10 w-10', layout === 'grid' && 'bg-surface-selected text-ink')}>
                <LayoutGrid size={17} />
              </IconButton>
              <IconButton aria-label="List view" aria-pressed={layout === 'list'} onClick={() => chooseLayout('list')} className={clsx('h-10 w-10', layout === 'list' && 'bg-surface-selected text-ink')}>
                <List size={17} />
              </IconButton>
            </div>
          </div>

          {selected.size > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-b border-border bg-surface-secondary px-4 py-2.5">
              <span className="mr-1 text-sm font-medium text-ink">{selected.size.toLocaleString()} selected</span>
              {selected.size < shown.length && (
                <button type="button" onClick={() => setSelected(new Set(shown.map((p) => p.id)))} className="mr-2 text-sm text-ink-secondary underline underline-offset-2 hover:text-ink">
                  Select all {shown.length.toLocaleString()}
                </button>
              )}
              <div className="ml-auto flex flex-wrap gap-2">
                <Button size="sm" onClick={() => setDuplicateFor(picked)}>
                  <Copy size={14} aria-hidden />
                  Duplicate
                </Button>
                <Button size="sm" onClick={() => setCollectionOpen(true)}>
                  Collections
                </Button>
                <Button size="sm" variant="danger" onClick={deletePicked}>
                  Delete
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
                  Clear
                </Button>
              </div>
            </div>
          )}

          {shown.length === 0 ? (
            <p className="px-5 py-14 text-center text-sm text-ink-secondary">No products match. Clear the search or pick another filter.</p>
          ) : layout === 'grid' ? (
            <div className="grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-[repeat(auto-fill,minmax(210px,1fr))] sm:gap-3.5 sm:p-4">
              {pageItems.map((p) => (
                <div key={p.id} className="relative flex min-w-0">
                  <button
                    type="button"
                    onClick={() => navigate(`/products/${p.id}/edit`)}
                    className="flex w-full min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-surface-secondary text-left hover:border-border-strong"
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-surface-selected">
                      <Thumb product={p} sizes="(max-width: 640px) 50vw, 260px" />
                    </div>
                    <div className="w-full px-3.5 pb-3.5 pt-3">
                      <p className="truncate text-sm font-medium text-ink">{p.title}</p>
                      <p className="mb-2.5 text-sm font-semibold text-ink">{price(p)}</p>
                      <Stock product={p} bar="w-full" />
                    </div>
                  </button>
                  <IconButton
                    aria-label={`Copy link to ${p.title}`}
                    title="Copy link"
                    onClick={() => void copyStoreLink(user?.store?.slug, 'products', p.handle)}
                    className="absolute right-2 top-2 border border-border bg-surface"
                  >
                    <Link2 size={15} />
                  </IconButton>
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="bg-surface-secondary text-xs text-ink-tertiary">
                    <th className="w-10 py-3 pl-4 pr-1">
                      <input
                        type="checkbox"
                        aria-label="Select all products on this page"
                        checked={allOnPage}
                        ref={(el) => {
                          if (el) el.indeterminate = someOnPage && !allOnPage;
                        }}
                        onChange={togglePage}
                        className="h-4 w-4 accent-accent"
                      />
                    </th>
                    <th className="px-3 py-3 font-medium">Product</th>
                    <th className="px-3 py-3 font-medium">Inventory</th>
                    <th className="hidden px-3 py-3 font-medium lg:table-cell">SKU</th>
                    <th className="hidden px-3 py-3 font-medium md:table-cell">Category</th>
                    <th className="px-3 py-3 text-right font-medium">Price</th>
                    <th className="w-20 py-3 pl-1 pr-4" />
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((p) => (
                    <tr
                      key={p.id}
                      onClick={() => navigate(`/products/${p.id}/edit`)}
                      className={clsx('cursor-pointer border-t border-border hover:bg-surface-hover', selected.has(p.id) && 'bg-surface-selected')}
                    >
                      <td className="py-2.5 pl-4 pr-1" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label={`Select ${p.title}`}
                          checked={selected.has(p.id)}
                          onChange={() => toggleOne(p.id)}
                          className="h-4 w-4 accent-accent"
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-3">
                          <div className="h-[42px] w-[42px] shrink-0 overflow-hidden rounded-md border border-border bg-surface-secondary">
                            <Thumb product={p} sizes="42px" />
                          </div>
                          <span className="line-clamp-2 max-w-[180px] font-medium text-ink sm:max-w-[340px]">{p.title}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <Stock product={p} bar="w-20" />
                        {inventoryNote(p) && <span className="block text-xs text-ink-tertiary">{inventoryNote(p)}</span>}
                      </td>
                      <td className="hidden max-w-[160px] truncate px-3 py-2.5 font-mono text-xs text-ink-secondary lg:table-cell">{p.sku || '—'}</td>
                      <td className="hidden px-3 py-2.5 text-ink-secondary md:table-cell">{p.category || '—'}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium tabular-nums text-ink">{price(p)}</td>
                      <td className="whitespace-nowrap py-2.5 pl-1 pr-4 text-right" onClick={(e) => e.stopPropagation()}>
                        <IconButton aria-label={`Copy link to ${p.title}`} title="Copy link" onClick={() => void copyStoreLink(user?.store?.slug, 'products', p.handle)}>
                          <Link2 size={15} />
                        </IconButton>
                        <IconButton aria-label={`Duplicate ${p.title}`} title="Duplicate" onClick={() => setDuplicateFor([p])}>
                          <Copy size={15} />
                        </IconButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {shown.length > PAGE_SIZE && (
            <div className="flex items-center gap-3 border-t border-border px-4 py-2.5">
              <IconButton aria-label="Previous page" disabled={page === 0} onClick={() => setPage((n) => Math.max(0, n - 1))} className="border border-border">
                <ChevronLeft size={15} />
              </IconButton>
              <IconButton aria-label="Next page" disabled={page >= pages - 1} onClick={() => setPage((n) => Math.min(pages - 1, n + 1))} className="border border-border">
                <ChevronRight size={15} />
              </IconButton>
              <span className="text-sm text-ink-secondary">
                {(page * PAGE_SIZE + 1).toLocaleString()}–{Math.min(shown.length, (page + 1) * PAGE_SIZE).toLocaleString()} of {shown.length.toLocaleString()}
              </span>
            </div>
          )}
        </Card>
      )}

      {duplicateFor && (
        <DuplicateProductDialog products={duplicateFor} onClose={() => setDuplicateFor(null)} onDone={() => setSelected(new Set())} />
      )}
      {collectionOpen && (
        <CollectionDialog
          ids={picked.map((p) => p.id)}
          onClose={() => setCollectionOpen(false)}
          onDone={() => {
            setSelected(new Set());
            void client.invalidateQueries({ queryKey: ['products'] });
          }}
        />
      )}
    </div>
  );
}

/** Adds the selected products to a collection, or takes them out of one. */
function CollectionDialog({ ids, onClose, onDone }: { ids: string[]; onClose: () => void; onDone: () => void }) {
  const { data: collections } = useQuery({
    queryKey: ['collections'],
    queryFn: (): Promise<{ id: string; name: string }[]> => api.get('/collections').then((r) => r.data.collections),
  });
  const [collectionId, setCollectionId] = useState('');
  const [busy, setBusy] = useState(false);
  const chosen = collectionId || collections?.[0]?.id || '';
  const name = collections?.find((c) => c.id === chosen)?.name ?? '';

  async function run(action: 'addToCollection' | 'removeFromCollection') {
    setBusy(true);
    try {
      for (const part of chunks(ids, BULK_CHUNK)) await api.post('/products/bulk', { action, ids: part, collectionId: chosen });
      const count = ids.length === 1 ? '1 product' : `${ids.length.toLocaleString()} products`;
      showToast({ message: action === 'addToCollection' ? `Added ${count} to ${name}` : `Took ${count} out of ${name}` });
      onDone();
      onClose();
    } catch {
      showToast({ message: 'Couldn’t change the collection. Try again.', tone: 'danger' });
      setBusy(false);
    }
  }

  return (
    <Modal title="Collections" description={`${ids.length.toLocaleString()} selected`} onClose={onClose}>
      {collections && collections.length === 0 ? (
        <p className="text-sm text-ink-secondary">You have no collections yet. Make one under Products &gt; Collections.</p>
      ) : (
        <>
          <label htmlFor="bulk-collection" className="mb-1.5 block text-sm font-medium text-ink">
            Collection
          </label>
          <Select id="bulk-collection" value={chosen} onChange={(e) => setCollectionId(e.target.value)} disabled={!collections} className="w-full">
            {collections?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <div className="mt-5 flex justify-end gap-2">
            <Button onClick={() => void run('removeFromCollection')} disabled={busy || !chosen}>
              Take out
            </Button>
            <Button variant="primary" onClick={() => void run('addToCollection')} disabled={busy || !chosen}>
              Add
            </Button>
          </div>
        </>
      )}
    </Modal>
  );
}
