import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Package, Radio } from 'lucide-react';
import { Button, Card, PageLoading, ResponsiveImage, Tabs } from '@/components/ui';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { useCurrency } from '@/lib/queries';
import {
  BarList,
  Empty,
  MetricTile,
  Panel,
  RangeSelect,
  TrendChart,
  channelTypeLabel,
  comparedWith,
  pageName,
  percent,
  timeZone,
  useRange,
  type Range,
} from './shared';

interface Summary {
  sales: number;
  orders: number;
  averageOrder: number;
  discounts: number;
  sessions: number;
  visitors: number;
  conversionRate: number | null;
  returningRate: number | null;
  bounceRate: number | null;
  pageviews: number;
}

export interface Analytics {
  range: Range;
  hourly: boolean;
  start: string;
  trackingSince: string | null;
  current: Summary;
  previous: Summary;
  series: {
    bucket: string;
    sales: number;
    orders: number;
    previousSales: number;
    sessions: number;
  }[];
  funnel: {
    sessions: number;
    cart: number;
    checkout: number;
    converted: number;
  };
  devices: { device: string; sessions: number; converted: number }[];
  channels: { channel: string; type: string; sessions: number }[];
  landingPages: { path: string; sessions: number; converted: number }[];
  referrers: { referrer: string; sessions: number }[];
  products: {
    id: string;
    title: string;
    image: string | null;
    sold: number;
    sales: number;
  }[];
  salesByChannel: { channel: string | null; sales: number; orders: number }[];
}

type Metric = 'sales' | 'orders' | 'sessions';

const DEVICE = {
  phone: 'Phone',
  tablet: 'Tablet',
  computer: 'Computer',
} as Record<string, string>;

export default function AnalyticsPage() {
  const currency = useCurrency();
  const [range, setRange] = useRange();
  const [metric, setMetric] = useState<Metric>('sales');
  const { data, isError, refetch } = useQuery({
    queryKey: ['analytics', range],
    queryFn: (): Promise<Analytics> => api.get('/analytics', { params: { range, tz: timeZone() } }).then((r) => r.data.analytics),
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  });

  const cur = data?.current;
  const prev = data?.previous;
  const noVisitsYet = data && !data.trackingSince;
  // Visits only started counting when tracking shipped: say so when the period reaches back further.
  const partial = data?.trackingSince && new Date(data.trackingSince) > new Date(data.start);

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Analytics</h2>
          <p className="mt-1 text-sm text-ink-secondary">Compared with {comparedWith(range)}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/analytics/live">
            <Button>
              <Radio size={15} aria-hidden />
              Live view
            </Button>
          </Link>
          <RangeSelect value={range} onChange={setRange} />
        </div>
      </div>

      {!data && !isError && <PageLoading />}
      {!data && isError && (
        <Card className="p-8 text-center">
          <p className="text-sm font-medium text-ink">Your analytics didn’t load</p>
          <Button className="mt-4" onClick={() => refetch()}>
            Try again
          </Button>
        </Card>
      )}

      {data && cur && prev && (
        <>
          {(noVisitsYet || partial) && (
            <p className="mb-3.5 rounded-lg border border-border bg-surface px-4 py-3 text-sm text-ink-secondary">
              {noVisitsYet
                ? 'Visits are counted from your store’s next visitor on. Sales and orders already include every order.'
                : `Visits are counted from ${new Date(data.trackingSince!).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}. Sales and orders include every order.`}
            </p>
          )}

          <div className="mb-3.5 grid grid-cols-2 gap-3.5 md:grid-cols-3 xl:grid-cols-6">
            <MetricTile
              label="Total sales"
              value={money(cur.sales, currency)}
              now={cur.sales}
              before={prev.sales}
              selected={metric === 'sales'}
              onSelect={() => setMetric('sales')}
            />
            <MetricTile
              label="Orders"
              value={cur.orders.toLocaleString()}
              now={cur.orders}
              before={prev.orders}
              selected={metric === 'orders'}
              onSelect={() => setMetric('orders')}
            />
            <MetricTile
              label="Sessions"
              value={cur.sessions.toLocaleString()}
              now={cur.sessions}
              before={prev.sessions}
              selected={metric === 'sessions'}
              onSelect={() => setMetric('sessions')}
            />
            <MetricTile label="Conversion rate" value={percent(cur.conversionRate)} now={cur.conversionRate} before={prev.conversionRate} />
            <MetricTile label="Average order value" value={money(Math.round(cur.averageOrder), currency)} now={cur.averageOrder} before={prev.averageOrder} />
            <MetricTile
              label="Returning customers"
              value={percent(cur.returningRate, 0)}
              now={cur.returningRate}
              before={prev.returningRate}
              note="Of customers who ordered"
            />
          </div>

          <Panel
            title={metric === 'sales' ? 'Total sales over time' : metric === 'orders' ? 'Orders over time' : 'Sessions over time'}
            action={
              <Tabs
                label="Chart"
                options={[
                  { value: 'sales', label: 'Sales' },
                  { value: 'orders', label: 'Orders' },
                  { value: 'sessions', label: 'Sessions' },
                ]}
                value={metric}
                onChange={setMetric}
              />
            }
            className="mb-3.5"
          >
            <TrendChart
              hourly={data.hourly}
              hasPrevious={metric === 'sales'}
              format={metric === 'sales' ? (n) => money(n, currency) : (n) => n.toLocaleString()}
              points={data.series.map((s) => ({
                bucket: s.bucket,
                value: s[metric],
                previous: s.previousSales,
                details:
                  metric === 'sales'
                    ? [['Orders', s.orders.toLocaleString()]]
                    : metric === 'sessions'
                      ? [['Orders', s.orders.toLocaleString()]]
                      : [['Sales', money(s.sales, currency)]],
              }))}
            />
          </Panel>

          <div className="mb-3.5 grid gap-3.5 lg:grid-cols-2">
            <Panel title="Conversion funnel">
              <Funnel funnel={data.funnel} />
            </Panel>
            <Panel title="Sales by traffic source">
              <BarList
                empty="No sales in this period."
                rows={data.salesByChannel.map((c) => ({
                  label: c.channel ?? 'Not tracked',
                  value: c.sales,
                  display: money(c.sales, currency),
                  note: `${c.orders} ${c.orders === 1 ? 'order' : 'orders'}`,
                }))}
              />
              {data.salesByChannel.some((c) => !c.channel) && (
                <p className="mt-4 text-xs text-ink-tertiary">“Not tracked” is orders placed before visits were counted, or added from ZetSales.</p>
              )}
            </Panel>
          </div>

          <div className="mb-3.5 grid gap-3.5 lg:grid-cols-3">
            <Panel title="Sessions by traffic source">
              <BarList
                empty="No visits in this period."
                rows={data.channels.map((c) => ({
                  label: (
                    <>
                      {c.channel}
                      {c.type !== 'direct' && <span className="ml-1.5 text-xs text-ink-tertiary">{channelTypeLabel(c.type)}</span>}
                    </>
                  ),
                  value: c.sessions,
                  display: c.sessions.toLocaleString(),
                }))}
              />
            </Panel>
            <Panel title="Sessions by device">
              <BarList
                empty="No visits in this period."
                rows={data.devices.map((d) => ({
                  label: DEVICE[d.device] ?? d.device,
                  value: d.sessions,
                  display: d.sessions.toLocaleString(),
                  note: d.sessions ? `${percent(d.converted / d.sessions)} converted` : undefined,
                }))}
              />
            </Panel>
            <Panel title="Top referrers">
              <BarList
                empty="No visits from other websites in this period."
                rows={data.referrers.map((r) => ({
                  label: r.referrer,
                  value: r.sessions,
                  display: r.sessions.toLocaleString(),
                }))}
              />
            </Panel>
          </div>

          <div className="grid gap-3.5 lg:grid-cols-2">
            <Panel title="Top products by sales">
              {data.products.length === 0 ? (
                <Empty>No sales in this period.</Empty>
              ) : (
                <ul className="divide-y divide-border">
                  {data.products.map((p) => (
                    <li key={p.id} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                      <div className="h-10 w-10 shrink-0 overflow-hidden rounded-md border border-border bg-surface-secondary">
                        {p.image ? (
                          <ResponsiveImage fallbackSrc={p.image} alt="" sizes="40px" />
                        ) : (
                          <span className="grid h-full w-full place-items-center text-ink-tertiary">
                            <Package size={16} />
                          </span>
                        )}
                      </div>
                      <Link to={`/products/${p.id}/edit`} className="min-w-0 flex-1 truncate text-sm font-medium text-ink hover:underline">
                        {p.title}
                      </Link>
                      <span className="shrink-0 text-right text-sm tabular-nums text-ink">
                        {money(p.sales, currency)}
                        <span className="block text-xs text-ink-tertiary">{p.sold.toLocaleString()} sold</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel title="Top landing pages">
              {data.landingPages.length === 0 ? (
                <Empty>No visits in this period.</Empty>
              ) : (
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="text-xs text-ink-tertiary">
                      <th className="pb-2 font-medium">Page visitors arrived on</th>
                      <th className="pb-2 text-right font-medium">Sessions</th>
                      <th className="pb-2 text-right font-medium">Converted</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.landingPages.map((l) => (
                      <tr key={l.path} className="border-t border-border">
                        <td className="max-w-[220px] truncate py-2 text-ink">{pageName(l.path)}</td>
                        <td className="py-2 text-right tabular-nums text-ink">{l.sessions.toLocaleString()}</td>
                        <td className="py-2 text-right tabular-nums text-ink-secondary">{percent(l.sessions ? l.converted / l.sessions : null)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}

/** How many visits got to each step, Shopify's "conversion rate breakdown". */
function Funnel({ funnel }: { funnel: Analytics['funnel'] }) {
  if (!funnel.sessions) return <Empty>No visits in this period.</Empty>;
  const steps = [
    { label: 'Sessions', value: funnel.sessions },
    { label: 'Added to cart', value: funnel.cart },
    { label: 'Reached checkout', value: funnel.checkout },
    { label: 'Ordered', value: funnel.converted },
  ];
  return (
    <ol className="space-y-3.5">
      {steps.map((s, i) => (
        <li key={s.label}>
          <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
            <span className="text-ink">{s.label}</span>
            <span className="tabular-nums text-ink">
              {s.value.toLocaleString()}
              {i > 0 && <span className="ml-1.5 text-xs text-ink-tertiary">{percent(s.value / funnel.sessions)}</span>}
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-selected">
            <div className="h-full rounded-full bg-chart-1" style={{ width: `${(s.value / funnel.sessions) * 100}%` }} />
          </div>
        </li>
      ))}
    </ol>
  );
}
