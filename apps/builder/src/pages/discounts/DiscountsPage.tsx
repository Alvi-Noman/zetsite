import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link2, Percent, Plus, Search } from 'lucide-react';
import { Badge, Button, Card, IconButton, Input, PageLoading, Tabs } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { useCurrency } from '@/lib/queries';
import { showToast } from '@/lib/toast';
import { describeDiscount, discountLink, STATUS, type Discount } from './discountShared';

export const DISCOUNTS_KEY = ['discounts'];

export function useDiscounts() {
  return useQuery({
    queryKey: DISCOUNTS_KEY,
    queryFn: (): Promise<Discount[]> => api.get('/discounts').then((r) => r.data.discounts),
    staleTime: 10_000,
  });
}

type Filter = 'all' | 'active' | 'scheduled' | 'ended';

export default function DiscountsPage() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const currency = useCurrency();
  const host = useAuth().user?.store?.primaryHost;
  const { data, isError, refetch } = useDiscounts();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data ?? []).filter(
      (d) =>
        (filter === 'all' ||
          (filter === 'active' && d.status === 'active') ||
          (filter === 'scheduled' && d.status === 'scheduled') ||
          (filter === 'ended' && ['expired', 'used_up', 'disabled'].includes(d.status))) &&
        (!q || d.code.toLowerCase().includes(q)),
    );
  }, [data, filter, query]);

  /** Turns a code on or off at once; undone if the save fails. */
  async function setDisabled(d: Discount, disabled: boolean) {
    const before = client.getQueryData<Discount[]>(DISCOUNTS_KEY);
    client.setQueryData<Discount[]>(DISCOUNTS_KEY, (list) =>
      list?.map((x) => (x.id === d.id ? { ...x, disabled, status: disabled ? 'disabled' : 'active' } : x)),
    );
    try {
      await api.patch(`/discounts/${d.id}`, { disabled });
      showToast({
        message: disabled ? `${d.code} turned off` : `${d.code} turned on`,
        onUndo: () => void setDisabled(d, !disabled),
      });
    } catch {
      client.setQueryData(DISCOUNTS_KEY, before);
      showToast({
        message: 'Couldn’t change the discount. Try again.',
        tone: 'danger',
      });
    }
    void client.invalidateQueries({ queryKey: DISCOUNTS_KEY });
  }

  async function copyLink(d: Discount) {
    if (!host) return;
    try {
      await navigator.clipboard.writeText(discountLink(host, d.code));
      showToast({
        message: 'Discount link copied. Anyone who opens it gets the code at checkout.',
      });
    } catch {
      showToast({ message: 'Couldn’t copy the link.', tone: 'danger' });
    }
  }

  const counts = {
    active: data?.filter((d) => d.status === 'active').length ?? 0,
    scheduled: data?.filter((d) => d.status === 'scheduled').length ?? 0,
    ended: data?.filter((d) => ['expired', 'used_up', 'disabled'].includes(d.status)).length ?? 0,
  };

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Discounts</h2>
          <p className="mt-1 text-sm text-ink-secondary">Codes shoppers enter at checkout, or get from a discount link.</p>
        </div>
        <Button variant="primary" onClick={() => navigate('/discounts/new')}>
          <Plus size={16} />
          Create discount
        </Button>
      </div>

      {!data && !isError && <PageLoading />}
      {!data && isError && (
        <Card className="p-8 text-center">
          <p className="text-sm font-medium text-ink">Your discounts didn’t load</p>
          <Button className="mt-4" onClick={() => refetch()}>
            Try again
          </Button>
        </Card>
      )}

      {data?.length === 0 && (
        <div className="flex min-h-[300px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface px-4 text-center">
          <Percent size={28} className="mb-3 text-ink-tertiary" />
          <p className="text-sm font-medium text-ink">No discounts yet</p>
          <p className="mb-4 max-w-sm text-sm text-ink-secondary">
            Make a code for a percentage or an amount off, or free shipping. Share it in ads and posts.
          </p>
          <Button variant="primary" onClick={() => navigate('/discounts/new')}>
            Create discount
          </Button>
        </div>
      )}

      {data && data.length > 0 && (
        <Card className="overflow-hidden">
          <div className="flex flex-wrap items-center gap-2.5 border-b border-border p-3.5">
            <Tabs
              label="Filter discounts"
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: 'All', count: data.length },
                { value: 'active', label: 'Active', count: counts.active },
                {
                  value: 'scheduled',
                  label: 'Scheduled',
                  count: counts.scheduled,
                },
                { value: 'ended', label: 'Ended', count: counts.ended },
              ]}
            />
            <div className="relative min-w-[180px] flex-1">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-tertiary" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search codes" aria-label="Search codes" className="h-[42px] pl-9" />
            </div>
          </div>
          {shown.length === 0 ? (
            <p className="px-5 py-14 text-center text-sm text-ink-secondary">No discounts match.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead>
                  <tr className="bg-surface-secondary text-xs text-ink-tertiary">
                    <th className="py-3 pl-5 pr-3 font-medium">Code</th>
                    <th className="px-3 py-3 font-medium">Status</th>
                    <th className="px-3 py-3 text-right font-medium">Used</th>
                    <th className="px-3 py-3 text-right font-medium">Sales</th>
                    <th className="py-3 pl-3 pr-5 text-right font-medium">
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((d) => (
                    <tr key={d.id} onClick={() => navigate(`/discounts/${d.id}`)} className="cursor-pointer border-t border-border hover:bg-surface-hover">
                      <td className="py-3 pl-5 pr-3">
                        <span className="block font-mono font-semibold text-ink">{d.code}</span>
                        <span className="block text-xs text-ink-secondary">{describeDiscount(d, currency)}</span>
                      </td>
                      <td className="px-3 py-3">
                        <Badge tone={STATUS[d.status].tone} dot>
                          {STATUS[d.status].label}
                        </Badge>
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-ink">
                        {d.usageCount.toLocaleString()}
                        {d.usageLimit !== null ? <span className="text-ink-tertiary"> / {d.usageLimit.toLocaleString()}</span> : null}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums text-ink">
                        {money(d.sales, currency)}
                        {d.discounted ? <span className="block text-xs text-ink-tertiary">{money(d.discounted, currency)} off</span> : null}
                      </td>
                      <td className="py-3 pl-3 pr-5 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-1">
                          <IconButton aria-label={`Copy discount link for ${d.code}`} title="Copy discount link" onClick={() => void copyLink(d)}>
                            <Link2 size={15} />
                          </IconButton>
                          <Button size="sm" variant="ghost" onClick={() => void setDisabled(d, !d.disabled)}>
                            {d.disabled ? 'Turn on' : 'Turn off'}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}
