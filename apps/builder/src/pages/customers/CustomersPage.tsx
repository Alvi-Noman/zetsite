import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronDown, ChevronLeft, ChevronRight, Download, ListFilter, Plus, Search, X } from 'lucide-react';
import { api } from '@/lib/api';
import Modal from '@/components/Modal';
import Avatar from '@/components/Avatar';
import { Badge, Button, Card, IconButton, Input, PageLoading, Select, StatTiles, Tabs } from '@/components/ui';
import { money } from '@/lib/format';
import { useCurrency } from '@/lib/queries';
import CustomerFormModal from './CustomerFormModal';
import { apiError, Popover, shortDate, TagInput, type CustomerRow } from './customerShared';

type View = 'all' | 'new' | 'returning' | 'inactive' | 'cancelled';

const VIEWS: { id: View; label: string; hint: string }[] = [
  { id: 'all', label: 'All customers', hint: '' },
  { id: 'new', label: 'New', hint: 'First order in the last 30 days' },
  { id: 'returning', label: 'Returning', hint: '2 or more orders' },
  { id: 'inactive', label: 'Inactive', hint: 'No order in 90 days' },
  { id: 'cancelled', label: 'Cancelled before', hint: 'At least one cancelled order' },
];

const SORTS = [
  { value: 'last_order_desc', label: 'Last order (newest)' },
  { value: 'last_order_asc', label: 'Last order (oldest)' },
  { value: 'spent_desc', label: 'Amount spent (high to low)' },
  { value: 'spent_asc', label: 'Amount spent (low to high)' },
  { value: 'orders_desc', label: 'Orders (most)' },
  { value: 'orders_asc', label: 'Orders (fewest)' },
  { value: 'name_asc', label: 'Name (A–Z)' },
  { value: 'name_desc', label: 'Name (Z–A)' },
  { value: 'created_desc', label: 'Customer since (newest)' },
  { value: 'created_asc', label: 'Customer since (oldest)' },
];

type FilterId = 'spent' | 'orders' | 'lastOrder' | 'since' | 'zone' | 'tags' | 'email';

const FILTERS: { id: FilterId; label: string; params: string[] }[] = [
  { id: 'spent', label: 'Amount spent', params: ['minSpent', 'maxSpent'] },
  { id: 'orders', label: 'Number of orders', params: ['minOrders', 'maxOrders'] },
  { id: 'lastOrder', label: 'Last order', params: ['lastOrder'] },
  { id: 'since', label: 'Customer since', params: ['since'] },
  { id: 'zone', label: 'Delivery zone', params: ['zone'] },
  { id: 'tags', label: 'Tags', params: ['tags'] },
  { id: 'email', label: 'Email', params: ['hasEmail'] },
];

const LAST_ORDER_OPTIONS = [
  { value: '7', label: 'In the last 7 days' },
  { value: '30', label: 'In the last 30 days' },
  { value: '90', label: 'In the last 90 days' },
  { value: 'over90', label: 'More than 90 days ago' },
  { value: 'none', label: 'Never ordered' },
];
const SINCE_OPTIONS = [
  { value: '7', label: 'Last 7 days' },
  { value: '30', label: 'Last 30 days' },
  { value: '90', label: 'Last 90 days' },
  { value: '365', label: 'Last 12 months' },
];
const EMAIL_OPTIONS = [
  { value: 'yes', label: 'Has an email' },
  { value: 'no', label: 'No email' },
];

interface ListResponse {
  customers: CustomerRow[];
  total: number;
  page: number;
  pageSize: number;
  storeTotal: number;
  viewCounts: Record<View, number>;
  facets: { zones: string[]; tags: string[] };
}

function rangeLabel(min: string | null, max: string | null, fmt: (v: string) => string): string {
  if (min && max) return `${fmt(min)} – ${fmt(max)}`;
  if (min) return `${fmt(min)} or more`;
  if (max) return `up to ${fmt(max)}`;
  return '';
}

function RadioList({ options, value, onPick }: { options: { value: string; label: string }[]; value: string | null; onPick: (v: string) => void }) {
  return (
    <div className="space-y-0.5">
      {options.map((o) => (
        <label key={o.value} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1.5 text-sm text-ink hover:bg-surface-hover">
          <input type="radio" checked={value === o.value} onChange={() => onPick(o.value)} />
          {o.label}
        </label>
      ))}
    </div>
  );
}

function CheckList({ options, value, onChange, empty }: { options: string[]; value: string[]; onChange: (v: string[]) => void; empty: string }) {
  if (!options.length) return <p className="px-1.5 py-1 text-sm text-ink-tertiary">{empty}</p>;
  return (
    <div className="max-h-60 space-y-0.5 overflow-y-auto">
      {options.map((o) => (
        <label key={o} className="flex cursor-pointer items-center gap-2 rounded px-1.5 py-1.5 text-sm text-ink hover:bg-surface-hover">
          <input type="checkbox" checked={value.includes(o)} onChange={(e) => onChange(e.target.checked ? [...value, o] : value.filter((x) => x !== o))} />
          {o}
        </label>
      ))}
    </div>
  );
}

function RangeEditor({ min, max, onApply, prefix }: { min: string | null; max: string | null; onApply: (min: string, max: string) => void; prefix?: string }) {
  const [lo, setLo] = useState(min ?? '');
  const [hi, setHi] = useState(max ?? '');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onApply(lo, hi);
      }}
      className="space-y-3"
    >
      <div className="grid grid-cols-2 gap-2">
        <div>
          <p className="mb-1 text-xs text-ink-tertiary">Minimum {prefix ? `(${prefix})` : ''}</p>
          <Input type="number" min={0} value={lo} onChange={(e) => setLo(e.target.value)} autoFocus />
        </div>
        <div>
          <p className="mb-1 text-xs text-ink-tertiary">Maximum {prefix ? `(${prefix})` : ''}</p>
          <Input type="number" min={0} value={hi} onChange={(e) => setHi(e.target.value)} />
        </div>
      </div>
      <Button type="submit" variant="primary" size="sm" className="w-full justify-center">
        Apply
      </Button>
    </form>
  );
}

function BulkTagModal({ mode, ids, suggestions, onClose, onDone }: { mode: 'add' | 'remove'; ids: string[]; suggestions: string[]; onClose: () => void; onDone: () => void }) {
  const [tags, setTags] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  async function save() {
    setSaving(true);
    try {
      await api.post('/customers/bulk-tags', { ids, [mode]: tags });
      onDone();
    } catch (err) {
      setError(apiError(err, 'Could not update tags'));
      setSaving(false);
    }
  }
  return (
    <Modal title={mode === 'add' ? 'Add tags' : 'Remove tags'} description={`${ids.length} customer${ids.length === 1 ? '' : 's'} selected`} onClose={onClose} size="md">
      <TagInput value={tags} onChange={setTags} suggestions={suggestions} placeholder={mode === 'add' ? 'Type a tag and press Enter' : 'Tags to remove'} />
      {error ? <p className="mt-2 text-sm text-danger">{error}</p> : null}
      <div className="mt-5 flex justify-end gap-2">
        <Button onClick={onClose}>Cancel</Button>
        <Button variant={mode === 'add' ? 'primary' : 'danger'} disabled={!tags.length || saving} onClick={save}>
          {mode === 'add' ? 'Add tags' : 'Remove tags'}
        </Button>
      </div>
    </Modal>
  );
}

export default function CustomersPage() {
  const navigate = useNavigate();
  const currency = useCurrency();
  const [params, setParams] = useSearchParams();
  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState(params.get('q') ?? '');
  const [openFilter, setOpenFilter] = useState<FilterId | 'add' | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [bulk, setBulk] = useState<'add' | 'remove' | null>(null);
  const [adding, setAdding] = useState(false);
  const [exporting, setExporting] = useState(false);

  const view = (params.get('view') as View) || 'all';
  const sort = params.get('sort') || 'last_order_desc';
  const page = Number(params.get('page') || 1);
  const query = params.toString();

  const update = useCallback(
    (changes: Record<string, string | null>, keepPage = false) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(changes)) {
            if (v === null || v === '') next.delete(k);
            else next.set(k, v);
          }
          if (!keepPage) next.delete('page');
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  const load = useCallback(() => {
    setLoading(true);
    api
      .get(`/customers?${query}`)
      .then((res) => setData(res.data))
      .finally(() => setLoading(false));
  }, [query]);

  useEffect(load, [load]);
  useEffect(() => setSelected([]), [query]);

  // Debounced search into the URL.
  useEffect(() => {
    const t = setTimeout(() => {
      if ((params.get('q') ?? '') !== search.trim()) update({ q: search.trim() || null });
    }, 300);
    return () => clearTimeout(t);
  }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  const active = useMemo(() => FILTERS.filter((f) => f.params.some((p) => params.get(p))), [params]);

  function chipLabel(id: FilterId): string {
    const g = (k: string) => params.get(k);
    switch (id) {
      case 'spent':
        return `Amount spent: ${rangeLabel(g('minSpent'), g('maxSpent'), (v) => money(Number(v), currency))}`;
      case 'orders':
        return `Orders: ${rangeLabel(g('minOrders'), g('maxOrders'), (v) => v)}`;
      case 'lastOrder':
        return `Last order: ${LAST_ORDER_OPTIONS.find((o) => o.value === g('lastOrder'))?.label.toLowerCase() ?? ''}`;
      case 'since':
        return `Customer since: ${SINCE_OPTIONS.find((o) => o.value === g('since'))?.label.toLowerCase() ?? ''}`;
      case 'zone':
        return `Delivery zone: ${(g('zone') ?? '').split('|').join(', ')}`;
      case 'tags':
        return `Tagged: ${(g('tags') ?? '').split(',').join(', ')}`;
      case 'email':
        return EMAIL_OPTIONS.find((o) => o.value === g('hasEmail'))?.label ?? 'Email';
    }
  }

  function clearFilter(id: FilterId) {
    const f = FILTERS.find((x) => x.id === id)!;
    update(Object.fromEntries(f.params.map((p) => [p, null])));
  }

  function editor(id: FilterId): ReactNode {
    const close = () => setOpenFilter(null);
    switch (id) {
      case 'spent':
        return <RangeEditor prefix={currency} min={params.get('minSpent')} max={params.get('maxSpent')} onApply={(lo, hi) => { update({ minSpent: lo || null, maxSpent: hi || null }); close(); }} />;
      case 'orders':
        return <RangeEditor min={params.get('minOrders')} max={params.get('maxOrders')} onApply={(lo, hi) => { update({ minOrders: lo || null, maxOrders: hi || null }); close(); }} />;
      case 'lastOrder':
        return <RadioList options={LAST_ORDER_OPTIONS} value={params.get('lastOrder')} onPick={(v) => { update({ lastOrder: v }); close(); }} />;
      case 'since':
        return <RadioList options={SINCE_OPTIONS} value={params.get('since')} onPick={(v) => { update({ since: v }); close(); }} />;
      case 'email':
        return <RadioList options={EMAIL_OPTIONS} value={params.get('hasEmail')} onPick={(v) => { update({ hasEmail: v }); close(); }} />;
      case 'zone':
        return <CheckList options={data?.facets.zones ?? []} empty="No delivery zones yet" value={(params.get('zone') ?? '').split('|').filter(Boolean)} onChange={(v) => update({ zone: v.join('|') || null })} />;
      case 'tags':
        return <CheckList options={data?.facets.tags ?? []} empty="No tags yet — add tags to customers first" value={(params.get('tags') ?? '').split(',').filter(Boolean)} onChange={(v) => update({ tags: v.join(',') || null })} />;
    }
  }

  async function exportCsv() {
    setExporting(true);
    try {
      const res = await api.get(`/customers/export?${query}`, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `customers-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExporting(false);
    }
  }

  const rows = data?.customers ?? [];
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  const allSelected = rows.length > 0 && rows.every((r) => selected.includes(r.id));
  const storeEmpty = data?.storeTotal === 0;
  const filtered = !!params.get('q') || active.length > 0 || view !== 'all';

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Customers</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            {data ? `${data.storeTotal.toLocaleString()} customer${data.storeTotal === 1 ? '' : 's'}` : 'Everyone who has ordered from your store.'}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button onClick={exportCsv} disabled={exporting || storeEmpty}>
            <Download size={14} className="mr-1.5 inline" />
            {exporting ? 'Exporting…' : 'Export'}
          </Button>
          <Button variant="primary" onClick={() => setAdding(true)}>
            <Plus size={14} className="mr-1.5 inline" />
            Add customer
          </Button>
        </div>
      </div>

      {storeEmpty ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface px-6 text-center">
          <p className="text-sm font-medium text-ink">No customers yet</p>
          <p className="mt-1 max-w-sm text-sm text-ink-secondary">Everyone who places an order shows up here automatically, grouped by phone number. You can also add customers by hand.</p>
          <Button variant="primary" className="mt-4" onClick={() => setAdding(true)}>
            Add customer
          </Button>
        </div>
      ) : data === null ? (
        <PageLoading />
      ) : (
        <>
        <StatTiles
          tiles={[
            { label: 'Customers', value: data.viewCounts.all.toLocaleString(), note: 'All time' },
            { label: 'New', value: data.viewCounts.new.toLocaleString(), note: 'First order in the last 30 days' },
            { label: 'Came back', value: data.viewCounts.all ? `${Math.round((data.viewCounts.returning / data.viewCounts.all) * 100)}%` : '—', note: 'Ordered at least twice' },
            { label: 'Inactive', value: data.viewCounts.inactive.toLocaleString(), note: 'No order in 90 days' },
          ]}
        />
        <Card>
          {/* Saved views */}
          <div className="border-b border-border px-3.5 py-3.5">
            <Tabs
              label="Customer views"
              value={view}
              onChange={(v) => update({ view: v === 'all' ? null : v })}
              options={VIEWS.map((v) => ({ value: v.id, label: v.label, title: v.hint, count: data?.viewCounts[v.id] }))}
            />
          </div>

          {/* Search, filters, sort */}
          <div className="space-y-2 border-b border-border p-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1">
                <Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-ink-tertiary" />
                <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, phone, email, address or tag" className="pl-8" />
              </div>
              <Popover
                open={openFilter === 'add'}
                onClose={() => setOpenFilter(null)}
                trigger={
                  <Button onClick={() => setOpenFilter(openFilter === 'add' ? null : 'add')}>
                    <ListFilter size={14} className="mr-1.5 inline" />
                    Add filter
                  </Button>
                }
              >
                <div className="-m-1.5 space-y-0.5">
                  {FILTERS.map((f) => (
                    <button key={f.id} type="button" onClick={() => setOpenFilter(f.id)} className="block w-full rounded px-2 py-1.5 text-left text-sm text-ink hover:bg-surface-hover">
                      {f.label}
                    </button>
                  ))}
                </div>
              </Popover>
              <Select value={sort} onChange={(e) => update({ sort: e.target.value === 'last_order_desc' ? null : e.target.value })} aria-label="Sort customers" className="w-auto">
                {SORTS.map((s) => (
                  <option key={s.value} value={s.value}>
                    Sort: {s.label}
                  </option>
                ))}
              </Select>
            </div>

            {/* A filter picked from "Add filter" opens here until it has a value. */}
            {(active.length > 0 || (openFilter && openFilter !== 'add')) && (
              <div className="flex flex-wrap items-center gap-1.5">
                {[...active.map((f) => f.id), ...(openFilter && openFilter !== 'add' && !active.some((f) => f.id === openFilter) ? [openFilter] : [])].map((id) => {
                  const isActive = active.some((f) => f.id === id);
                  return (
                    <Popover
                      key={id}
                      open={openFilter === id}
                      onClose={() => setOpenFilter(null)}
                      trigger={
                        <span className={`inline-flex items-center rounded-md border text-xs ${isActive ? 'border-border bg-surface-secondary text-ink' : 'border-dashed border-border text-ink-secondary'}`}>
                          <button type="button" onClick={() => setOpenFilter(openFilter === id ? null : id)} className="flex items-center gap-1 py-1 pl-2 pr-1.5">
                            {isActive ? chipLabel(id) : FILTERS.find((f) => f.id === id)!.label}
                            <ChevronDown size={12} className="text-ink-tertiary" />
                          </button>
                          {isActive ? (
                            <button type="button" aria-label="Remove filter" onClick={() => clearFilter(id)} className="border-l border-border px-1.5 py-1 text-ink-tertiary hover:text-ink">
                              <X size={12} />
                            </button>
                          ) : null}
                        </span>
                      }
                    >
                      {editor(id)}
                    </Popover>
                  );
                })}
                {active.length > 0 && (
                  <button type="button" onClick={() => update(Object.fromEntries(FILTERS.flatMap((f) => f.params).map((p) => [p, null])))} className="px-1.5 text-xs text-link hover:underline">
                    Clear all
                  </button>
                )}
              </div>
            )}
          </div>

          {selected.length > 0 && (
            <div className="flex items-center gap-2 border-b border-border bg-surface-secondary px-4 py-2 text-sm">
              <span className="font-medium text-ink">{selected.length} selected</span>
              <Button size="sm" onClick={() => setBulk('add')}>Add tags</Button>
              <Button size="sm" onClick={() => setBulk('remove')}>Remove tags</Button>
              <button type="button" onClick={() => setSelected([])} className="ml-auto text-xs text-ink-secondary hover:text-ink">
                Clear selection
              </button>
            </div>
          )}

          <div className={`overflow-x-auto transition-opacity duration-[120ms] ${loading && data ? 'opacity-60' : ''}`}>
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs font-medium text-ink-tertiary">
                  <th className="w-10 py-2.5 pl-4">
                    <input type="checkbox" aria-label="Select all on this page" checked={allSelected} onChange={(e) => setSelected(e.target.checked ? rows.map((r) => r.id) : [])} />
                  </th>
                  <th className="px-3 py-2.5">Customer</th>
                  <th className="px-3 py-2.5">Phone</th>
                  <th className="px-3 py-2.5">Location</th>
                  <th className="px-3 py-2.5 text-right">Orders</th>
                  <th className="px-3 py-2.5 text-right">Amount spent</th>
                  <th className="px-3 py-2.5">Last order</th>
                  <th className="px-3 py-2.5 pr-4">Tags</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center">
                      <p className="text-sm font-medium text-ink">No customers match</p>
                      <p className="mt-1 text-sm text-ink-secondary">{filtered ? 'Try changing the search or removing a filter.' : ''}</p>
                    </td>
                  </tr>
                ) : (
                  rows.map((c) => (
                    <tr key={c.id} className="cursor-pointer border-b border-border last:border-0 hover:bg-surface-hover" onClick={() => navigate(`/customers/${c.id}`)}>
                      <td className="py-2.5 pl-4" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label={`Select ${c.name}`}
                          checked={selected.includes(c.id)}
                          onChange={(e) => setSelected((s) => (e.target.checked ? [...s, c.id] : s.filter((x) => x !== c.id)))}
                        />
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-2.5">
                          <Avatar name={c.name} />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-ink">{c.name || 'No name'}</p>
                            {c.email ? <p className="truncate text-xs text-ink-tertiary">{c.email}</p> : null}
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-ink-secondary">{c.phone || '—'}</td>
                      <td className="max-w-[220px] px-3 py-2.5">
                        <p className="truncate text-ink-secondary">{c.address || '—'}</p>
                        {c.zone ? <p className="text-xs text-ink-tertiary">{c.zone}</p> : null}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right">
                        <span className="text-ink">{c.ordersCount}</span>
                        {c.cancelledCount > 0 ? (
                          <Badge tone="danger" className="ml-1.5">
                            {c.cancelledCount} cancelled
                          </Badge>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-right font-medium text-ink">{money(c.amountSpent, currency)}</td>
                      <td className="whitespace-nowrap px-3 py-2.5 text-ink-secondary">{c.lastOrderAt ? shortDate(c.lastOrderAt) : <span className="text-ink-tertiary">No orders</span>}</td>
                      <td className="px-3 py-2.5 pr-4">
                        <div className="flex max-w-[200px] flex-wrap gap-1">
                          {c.tags.slice(0, 3).map((t) => (
                            <Badge key={t}>{t}</Badge>
                          ))}
                          {c.tags.length > 3 ? <span className="text-xs text-ink-tertiary">+{c.tags.length - 3}</span> : null}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {data && data.total > 0 && (
            <div className="flex items-center justify-between border-t border-border px-4 py-2.5 text-sm text-ink-secondary">
              <span>
                {(page - 1) * data.pageSize + 1}–{Math.min(page * data.pageSize, data.total)} of {data.total.toLocaleString()}
              </span>
              <div className="flex gap-1">
                <IconButton aria-label="Previous page" disabled={page <= 1} onClick={() => update({ page: String(page - 1) }, true)}>
                  <ChevronLeft size={16} />
                </IconButton>
                <IconButton aria-label="Next page" disabled={page >= pages} onClick={() => update({ page: String(page + 1) }, true)}>
                  <ChevronRight size={16} />
                </IconButton>
              </div>
            </div>
          )}
        </Card>
        </>
      )}

      {adding && (
        <CustomerFormModal
          tagSuggestions={data?.facets.tags}
          onClose={() => setAdding(false)}
          onSaved={(c) => {
            setAdding(false);
            navigate(`/customers/${c.id}`);
          }}
        />
      )}
      {bulk && (
        <BulkTagModal
          mode={bulk}
          ids={selected}
          suggestions={data?.facets.tags ?? []}
          onClose={() => setBulk(null)}
          onDone={() => {
            setBulk(null);
            setSelected([]);
            load();
          }}
        />
      )}
    </div>
  );
}
