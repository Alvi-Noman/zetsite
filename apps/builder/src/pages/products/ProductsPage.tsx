import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Download, LayoutGrid, List, Package, Plus, Search, Upload } from 'lucide-react';
import clsx from 'clsx';
import { Button, Card, IconButton, Input, PageLoading, ResponsiveImage, Tabs } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { showToast } from '@/lib/toast';
import { useCurrency, useProducts, type ProductRow } from '@/lib/queries';
import { isUncounted } from '@/lib/stock';

const LOW_STOCK = 10;
/** A full stock bar; beyond this, more stock doesn't need a longer bar. */
const FULL_BAR = 100;
const LAYOUT_KEY = 'zetsite.products.layout';

/** Units left across variants; null when stock isn't tracked: a variant without a count, or no options and no count. */
function stockOf(p: ProductRow): number | null {
  if (!p.variants?.length) return typeof p.available === 'number' ? p.available : null;
  return p.variants?.length && !p.variants.some((v) => isUncounted(v.available)) ? p.variants.reduce((sum, v) => sum + (v.available ?? 0), 0) : null;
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
  const { data: products, isError, refetch } = useProducts();
  const currency = useCurrency();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [layout, setLayout] = useState<'grid' | 'list'>(() => (localStorage.getItem(LAYOUT_KEY) === 'list' ? 'list' : 'grid'));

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

          {shown.length === 0 ? (
            <p className="px-5 py-14 text-center text-sm text-ink-secondary">No products match. Clear the search or pick another filter.</p>
          ) : layout === 'grid' ? (
            <div className="grid grid-cols-2 gap-2.5 p-3 sm:grid-cols-[repeat(auto-fill,minmax(210px,1fr))] sm:gap-3.5 sm:p-4">
              {shown.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => navigate(`/products/${p.id}/edit`)}
                  className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-surface-secondary text-left hover:border-border-strong"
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
              ))}
            </div>
          ) : (
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="text-xs text-ink-tertiary">
                  <th className="py-3 pl-5 pr-3 font-medium">Product</th>
                  <th className="hidden px-3 py-3 font-medium md:table-cell">Category</th>
                  <th className="px-3 py-3 font-medium">Stock</th>
                  <th className="py-3 pl-3 pr-5 text-right font-medium">Price</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id} onClick={() => navigate(`/products/${p.id}/edit`)} className="cursor-pointer border-t border-border hover:bg-surface-hover">
                    <td className="py-2.5 pl-5 pr-3">
                      <div className="flex items-center gap-3">
                        <div className="hidden h-[42px] w-[42px] shrink-0 overflow-hidden rounded-md bg-surface-secondary sm:block">
                          <Thumb product={p} sizes="42px" />
                        </div>
                        <button type="button" className="max-w-[130px] truncate text-left font-medium text-ink sm:max-w-[300px]">
                          {p.title}
                        </button>
                      </div>
                    </td>
                    <td className="hidden px-3 py-2.5 text-ink-secondary md:table-cell">{p.category || '—'}</td>
                    <td className="px-3 py-2.5">
                      <Stock product={p} bar="w-20" />
                    </td>
                    <td className="whitespace-nowrap py-2.5 pl-3 pr-5 text-right font-medium tabular-nums text-ink">{price(p)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}
    </div>
  );
}
