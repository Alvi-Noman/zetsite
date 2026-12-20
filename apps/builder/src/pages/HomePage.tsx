import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Package, Plus, ShoppingBag, Truck, PackagePlus, type LucideIcon } from 'lucide-react';
import clsx from 'clsx';
import Avatar from '@/components/Avatar';
import OrderStatusBadge from '@/components/OrderStatusBadge';
import { Button, Card, PageLoading } from '@/components/ui';
import { money, relativeTime } from '@/lib/format';
import { useCurrency, useDashboard, useOrderManager, useSetOrderStatus, type Dashboard, type OrderSummary } from '@/lib/queries';
import Change from './home/Change';
import SalesChart from './home/SalesChart';
import SpeedBand from './home/SpeedBand';

const SOURCE_COLORS = ['bg-chart-1', 'bg-chart-2', 'bg-chart-3', 'bg-chart-4'];

function greeting(): string {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
}

/** Thirty small bars, one per day, under a headline figure. */
function Ticks({ values, className }: { values: number[]; className: string }) {
  const max = Math.max(1, ...values);
  return (
    <div aria-hidden className="mt-2.5 flex h-[30px] items-end gap-0.5">
      {values.map((v, i) => (
        <i key={i} className={clsx('max-w-[4px] flex-1 rounded-[1px]', className)} style={{ height: `${Math.max(6, (v / max) * 100)}%` }} />
      ))}
    </div>
  );
}

function QuickAction({ to, icon: Icon, label, primary }: { to: string; icon: LucideIcon; label: string; primary?: boolean }) {
  return (
    <Link to={to} className="group grid w-[62px] justify-items-center gap-1.5 text-xs text-ink-secondary hover:text-ink">
      <span
        className={clsx(
          'grid h-[50px] w-[50px] place-items-center rounded-full',
          primary
            ? 'bg-accent text-accent-ink shadow-[0_0_28px_rgb(var(--accent-rgb)_/_0.3)] group-hover:bg-accent-hover'
            : 'border border-border-strong bg-surface-secondary text-ink group-hover:bg-surface-selected',
        )}
      >
        <Icon size={18} strokeWidth={1.9} />
      </span>
      {label}
    </Link>
  );
}

function PanelTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-3.5 flex min-h-[32px] items-center justify-between gap-3">
      <h3 className="text-sm font-semibold text-ink">{children}</h3>
      {typeof aside === 'string' ? <span className="text-xs text-ink-tertiary">{aside}</span> : aside}
    </div>
  );
}

function orderItemText(o: OrderSummary): string {
  return o.itemCount > 1 ? `${o.title} and ${o.itemCount - 1} more` : o.title;
}

function Today({ data, currency }: { data: Dashboard; currency: string }) {
  const { today, yesterday, daily } = data;
  const month = daily.slice(-30);
  const average = (t: { sales: number; orders: number }) => (t.orders ? t.sales / t.orders : 0);
  const figures = [
    { label: 'Orders', value: String(today.orders), now: today.orders, before: yesterday.orders, ticks: month.map((d) => d.orders), color: 'bg-chart-1' },
    { label: 'Items sold', value: String(today.items), now: today.items, before: yesterday.items, ticks: month.map((d) => d.items), color: 'bg-chart-2' },
    {
      label: 'Average order',
      value: money(Math.round(average(today)), currency),
      now: average(today),
      before: average(yesterday),
      ticks: month.map(average),
      color: 'bg-chart-4',
    },
  ];
  return (
    <Card className="overflow-hidden bg-[radial-gradient(90%_85%_at_8%_108%,rgb(var(--accent-rgb)_/_0.16),transparent_70%)]">
      <div className="flex flex-wrap items-center justify-between gap-5 px-5 pb-5 pt-5 sm:px-6">
        <div>
          <p className="text-sm text-ink-secondary">Sales today</p>
          <p className="text-[clamp(42px,5.2vw,60px)] font-semibold leading-[1.1] tracking-[-0.04em] text-ink">{money(today.sales, currency)}</p>
          <p className="mt-2 text-xs text-ink-secondary">
            {yesterday.sales ? (
              <>
                <Change now={today.sales} before={yesterday.sales} />
                <span className="ml-2">against yesterday by this time</span>
              </>
            ) : (
              'No sales by this time yesterday'
            )}
          </p>
        </div>
        <div className="flex w-full justify-between gap-3.5 sm:w-auto">
          <QuickAction primary to="/orders?status=new" icon={ShoppingBag} label="Confirm" />
          <QuickAction to="/orders?status=confirmed" icon={Truck} label="Ship" />
          <QuickAction to="/products?stock=low" icon={Package} label="Restock" />
          <QuickAction to="/products/new" icon={PackagePlus} label="Add" />
        </div>
      </div>
      <div className="grid grid-cols-3 divide-x divide-border border-t border-border">
        {figures.map((f) => (
          <div key={f.label} className="min-w-0 px-3 pb-4 pt-3.5 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-1.5 text-sm text-ink-secondary">
              {f.label}
              <Change now={f.now} before={f.before} />
            </div>
            <p className="mt-0.5 truncate text-xl font-semibold tracking-tight text-ink">{f.value}</p>
            <Ticks values={f.ticks} className={f.color} />
          </div>
        ))}
      </div>
    </Card>
  );
}

function ToConfirm({ data, currency }: { data: Dashboard; currency: string }) {
  const setStatus = useSetOrderStatus();
  const manager = useOrderManager();
  return (
    <Card className="p-5">
      <PanelTitle
        aside={
          data.newOrders ? (
            <Link to="/orders?status=new" className="text-sm font-medium text-link hover:text-link-hover">
              See all
            </Link>
          ) : undefined
        }
      >
        {data.newOrders ? `${data.newOrders} to confirm` : 'Nothing to confirm'}
      </PanelTitle>
      {data.waiting.length === 0 ? (
        <p className="text-sm text-ink-secondary">{data.newOrders ? 'Loading the next ones…' : 'New orders show up here as they come in.'}</p>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {data.waiting.map((o) => (
            <li key={o.id} className="flex items-center gap-3 py-2.5 last:pb-0">
              <Avatar name={o.customerName} />
              <Link to={`/orders?open=${o.id}`} className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink">{o.customerName}</p>
                <p className="truncate text-xs text-ink-secondary">
                  {money(o.total, currency)} · {relativeTime(o.createdAt)}
                </p>
              </Link>
              {manager ? null : (
                <Button variant="primary" size="sm" className="min-h-[38px]" onClick={() => setStatus([{ id: o.id, status: o.status, name: o.customerName }], 'confirmed')}>
                  Confirm
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function Sources({ sources }: { sources: Dashboard['sources'] }) {
  const total = sources.reduce((sum, s) => sum + s.orders, 0);
  return (
    <Card className="p-5">
      <PanelTitle aside="30 days">Where orders come from</PanelTitle>
      {total === 0 ? (
        <p className="text-sm text-ink-secondary">You’ll see which pages bring in orders once you have some.</p>
      ) : (
        <>
          <div aria-hidden className="mb-3.5 flex h-7 gap-0.5">
            {sources.map((s, i) => (
              <i key={s.label} className={clsx('rounded', SOURCE_COLORS[i])} style={{ flex: `${s.orders} 0 0` }} />
            ))}
          </div>
          <ul className="space-y-2.5">
            {sources.map((s, i) => (
              <li key={s.label} className="flex items-center gap-2.5 text-sm">
                <i aria-hidden className={clsx('h-2.5 w-2.5 shrink-0 rounded-[3px]', SOURCE_COLORS[i])} />
                <span className="min-w-0 flex-1 truncate text-ink">{s.label}</span>
                <b className="font-semibold text-ink">{Math.round((s.orders / total) * 100)}%</b>
                <span className="text-xs text-ink-secondary">{s.orders === 1 ? '1 order' : `${s.orders} orders`}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function BestSellers({ products, currency }: { products: Dashboard['bestSellers']; currency: string }) {
  return (
    <Card className="p-5">
      <PanelTitle aside="30 days">Best sellers</PanelTitle>
      {products.length === 0 ? (
        <p className="text-sm text-ink-secondary">Your top products will be listed here.</p>
      ) : (
        <ul className="divide-y divide-border border-t border-border">
          {products.map((p) => (
            <li key={p.id}>
              <Link to={`/products/${p.id}/edit`} className="flex items-center gap-3 py-2.5">
                <span className="grid h-[42px] w-[42px] shrink-0 place-items-center overflow-hidden rounded-md bg-surface-secondary text-ink-tertiary">
                  {p.image ? <img src={p.image} alt="" loading="lazy" className="h-full w-full bg-photo object-cover" /> : <Package size={18} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-ink">{p.title}</span>
                  <span className="text-xs text-ink-secondary">{p.sold} sold</span>
                </span>
                <span className="text-sm font-medium text-ink">{money(p.sales, currency)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function LatestOrders({ orders, currency }: { orders: OrderSummary[]; currency: string }) {
  const navigate = useNavigate();
  return (
    <Card className="overflow-hidden">
      <div className="flex min-h-[56px] items-center justify-between px-5">
        <h3 className="text-sm font-semibold text-ink">Latest orders</h3>
        {orders.length ? (
          <Link to="/orders" className="text-sm font-medium text-link hover:text-link-hover">
            See all
          </Link>
        ) : null}
      </div>
      {orders.length === 0 ? (
        <p className="border-t border-border px-5 py-8 text-center text-sm text-ink-secondary">No orders yet. Share your store link to get the first one.</p>
      ) : (
        <table className="w-full text-left text-sm">
          <thead className="sr-only">
            <tr>
              <th>Customer</th>
              <th>Item</th>
              <th>Status</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className="cursor-pointer border-t border-border hover:bg-surface-hover" onClick={() => navigate(`/orders?open=${o.id}`)}>
                <td className="py-2.5 pl-5 pr-3">
                  <div className="flex items-center gap-3">
                    <Avatar name={o.customerName} className="hidden sm:flex" />
                    <div className="min-w-0">
                      <Link to={`/orders?open=${o.id}`} onClick={(e) => e.stopPropagation()} className="block max-w-[120px] truncate font-medium text-ink sm:max-w-[180px]">
                        {o.customerName}
                      </Link>
                      <p className="text-xs text-ink-secondary">{relativeTime(o.createdAt)}</p>
                    </div>
                  </div>
                </td>
                <td className="hidden max-w-[220px] truncate px-3 py-2.5 text-ink-secondary md:table-cell">{orderItemText(o)}</td>
                <td className="px-3 py-2.5">
                  <OrderStatusBadge status={o.status} />
                </td>
                <td className="whitespace-nowrap py-2.5 pl-3 pr-5 text-right font-medium tabular-nums text-ink">{money(o.total, currency)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Card>
  );
}

export default function HomePage() {
  const navigate = useNavigate();
  const { data, isError, refetch } = useDashboard();
  const currency = useCurrency();

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">{greeting()}</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            {new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
          </p>
        </div>
        <Button variant="primary" onClick={() => navigate('/products/new')}>
          <Plus size={16} />
          Add product
        </Button>
      </div>

      {!data && isError ? (
        <Card className="p-8 text-center">
          <p className="text-sm font-medium text-ink">Your store’s figures didn’t load</p>
          <Button className="mt-4" onClick={() => refetch()}>
            Try again
          </Button>
        </Card>
      ) : !data ? (
        <PageLoading />
      ) : (
        <>
          <SpeedBand speed={data.speed} />
          <div className="grid items-start gap-3.5 xl:grid-cols-[minmax(0,1fr)_348px]">
            <div className="grid min-w-0 gap-3.5">
              <Today data={data} currency={currency} />
              <SalesChart daily={data.daily} currency={currency} />
              <LatestOrders orders={data.recent} currency={currency} />
            </div>
            <div className="grid min-w-0 items-start gap-3.5 md:grid-cols-2 xl:grid-cols-1">
              <ToConfirm data={data} currency={currency} />
              <Sources sources={data.sources} />
              <BestSellers products={data.bestSellers} currency={currency} />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
