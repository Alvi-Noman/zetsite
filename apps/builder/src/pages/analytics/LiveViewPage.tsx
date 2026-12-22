import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronLeft } from 'lucide-react';
import { Button, Card, PageLoading } from '@/components/ui';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { useCurrency } from '@/lib/queries';
import { BarList, Panel, pageName, timeZone } from './shared';

interface Live {
  visitors: number;
  inCart: number;
  inCheckout: number;
  pages: { path: string; visitors: number }[];
  sessionsToday: number;
  salesToday: number;
  ordersToday: number;
}

/** Who is on the store right now, refreshed every 10 seconds. */
export default function LiveViewPage() {
  const currency = useCurrency();
  const { data, isError, refetch } = useQuery({
    queryKey: ['analytics-live'],
    queryFn: (): Promise<Live> => api.get('/analytics/live', { params: { tz: timeZone() } }).then((r) => r.data.live),
    refetchInterval: 10_000,
  });

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Link to="/analytics" aria-label="Back to analytics" className="rounded-md p-1.5 text-ink-secondary hover:bg-surface-hover hover:text-ink">
          <ChevronLeft size={18} />
        </Link>
        <h2 className="text-2xl font-semibold tracking-tight text-ink">Live view</h2>
        <span className="flex items-center gap-1.5 text-xs text-ink-secondary">
          <i aria-hidden className="h-2 w-2 rounded-full bg-accent" /> Updates every 10 seconds
        </span>
      </div>

      {!data && !isError && <PageLoading />}
      {!data && isError && (
        <Card className="p-8 text-center">
          <p className="text-sm font-medium text-ink">Live view didn’t load</p>
          <Button className="mt-4" onClick={() => refetch()}>
            Try again
          </Button>
        </Card>
      )}

      {data && (
        <>
          <div className="mb-3.5 grid gap-3.5 lg:grid-cols-[1.2fr_2fr]">
            <Card className="flex flex-col justify-center p-6">
              <p className="text-sm text-ink-secondary">Visitors right now</p>
              <p className="mt-1 text-6xl font-semibold tracking-tight text-ink tabular-nums">{data.visitors.toLocaleString()}</p>
              <p className="mt-2 text-xs text-ink-tertiary">Active in the last 5 minutes</p>
            </Card>
            <div className="grid grid-cols-2 gap-3.5 md:grid-cols-3">
              <Figure label="In cart" value={data.inCart.toLocaleString()} />
              <Figure label="In checkout" value={data.inCheckout.toLocaleString()} />
              <Figure label="Sessions today" value={data.sessionsToday.toLocaleString()} />
              <Figure label="Sales today" value={money(data.salesToday, currency)} />
              <Figure label="Orders today" value={data.ordersToday.toLocaleString()} />
            </div>
          </div>
          <Panel title="Pages they’re on">
            <BarList
              empty="Nobody is on your store right now."
              rows={data.pages.map((p) => ({
                label: pageName(p.path),
                value: p.visitors,
                display: p.visitors.toLocaleString(),
              }))}
            />
          </Panel>
        </>
      )}
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-xl border border-border bg-surface px-[18px] py-4">
      <p className="text-sm text-ink-secondary">{label}</p>
      <p className="mt-0.5 truncate text-2xl font-semibold tracking-tight text-ink tabular-nums">{value}</p>
    </div>
  );
}
