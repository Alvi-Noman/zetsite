import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Ban, Check, ChevronLeft, ChevronRight, Copy, ExternalLink, Package, Search, ShieldAlert, X } from 'lucide-react';
import OrderStatusBadge, { ORDER_STATUSES, ORDER_STATUS_LABEL } from '@/components/OrderStatusBadge';
import RiskBadge from '@/components/RiskBadge';
import { Badge, Button, Card, IconButton, Input, PageLoading, Select, StatTiles, Tabs } from '@/components/ui';
import { money, orderNumber, relativeTime } from '@/lib/format';
import { useBlockBuyer, useCurrency, useDashboard, useOrderManager, useOrders, useSetOrderStatus, type OrderItem, type OrderRow, type OrderStatus } from '@/lib/queries';

const PAGE_SIZE = 25;
/** The server sends at most this many, newest first. */
const SERVER_LIMIT = 200;

/** Normalises legacy single-product orders into the same line-item shape as cart orders. */
function orderItems(order: OrderRow): OrderItem[] {
  if (order.items?.length) return order.items;
  return [
    {
      productId: order.productId,
      title: order.productTitle ?? 'Item',
      image: order.productImage,
      variantLabel: order.variantLabel,
      quantity: order.quantity,
      unitPrice: order.quantity ? order.subtotal / order.quantity : order.subtotal,
      lineTotal: order.subtotal,
    },
  ];
}

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <IconButton
      aria-label="Copy"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
    >
      {copied ? <Check size={13} className="text-success" /> : <Copy size={13} />}
    </IconButton>
  );
}

const BOT_CHECK_LABEL: Record<NonNullable<OrderRow['risk']>['botCheck'], string> = {
  passed: 'Passed',
  missing: 'Did not run',
  expired: 'Expired',
  failed: 'Failed',
  unavailable: 'Could not run',
  off: 'Off',
};

/** Shopify-style fraud analysis: the level, why, and blocking the buyer. */
function FraudAnalysis({ order, onBlock }: { order: OrderRow; onBlock: (blocked: boolean) => void }) {
  const risk = order.risk;
  return (
    <section className="border-t border-border pt-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h4 className="text-sm font-semibold text-ink">Fraud analysis</h4>
        {risk ? <RiskBadge level={risk.level} /> : null}
      </div>
      {!risk ? (
        <p className="text-sm text-ink-secondary">This order was placed before fraud analysis was added.</p>
      ) : (
        <>
          <p className="text-xs text-ink-tertiary">Risk score {risk.score} of 100</p>
          {risk.reasons.length ? (
            <ul className="mt-2 space-y-1.5 text-sm">
              {risk.reasons.map((r) => (
                <li key={r.code} className="flex items-start justify-between gap-3">
                  <span className="text-ink-secondary">{r.label}</span>
                  <span className="shrink-0 tabular-nums text-ink-tertiary">+{r.points}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-ink-secondary">Nothing unusual about this order.</p>
          )}
          <dl className="mt-3 space-y-1 text-xs">
            <div className="flex justify-between gap-4">
              <dt className="text-ink-tertiary">Bot check</dt>
              <dd className="text-ink-secondary">{BOT_CHECK_LABEL[risk.botCheck]}</dd>
            </div>
            {order.ip ? (
              <div className="flex justify-between gap-4">
                <dt className="text-ink-tertiary">IP address</dt>
                <dd className="tabular-nums text-ink-secondary">{order.ip}</dd>
              </div>
            ) : null}
          </dl>
        </>
      )}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {order.blocked ? (
          <>
            <Badge tone="danger">Blocked</Badge>
            <Button size="sm" variant="ghost" onClick={() => onBlock(false)}>
              Unblock buyer
            </Button>
          </>
        ) : (
          <Button size="sm" variant="danger" onClick={() => onBlock(true)}>
            <Ban size={14} /> Block this buyer
          </Button>
        )}
      </div>
      {!order.blocked ? (
        <p className="mt-1.5 text-xs text-ink-tertiary">Stops their phone, email and device from placing more orders. This order stays as it is.</p>
      ) : null}
    </section>
  );
}

function OrderDetail({
  order,
  currency,
  managed,
  onClose,
  onStatusChange,
  onBlock,
}: {
  order: OrderRow;
  currency: string;
  managed: boolean;
  onClose: () => void;
  onStatusChange: (status: OrderStatus) => void;
  onBlock: (blocked: boolean) => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Order ${orderNumber(order.id)}`}
        className="flex h-full w-full max-w-md flex-col overflow-y-auto border-l border-border bg-surface shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h3 className="text-lg font-semibold text-ink">{orderNumber(order.id)}</h3>
            <p className="text-xs text-ink-tertiary">
              {new Date(order.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
            </p>
          </div>
          <IconButton aria-label="Close" onClick={onClose} autoFocus className="h-10 w-10 bg-surface-secondary">
            <X size={16} />
          </IconButton>
        </div>

        <div className="flex-1 space-y-5 px-5 py-5">
          {managed ? (
            <dl className="space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-ink-secondary">Status in ZetSales</dt>
                <dd>
                  <OrderStatusBadge status={order.status} stage={order.fulfillment?.stage} />
                </dd>
              </div>
              {order.fulfillment?.courier ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-secondary">Courier</dt>
                  <dd className="text-ink">{order.fulfillment.courier}</dd>
                </div>
              ) : null}
              {order.fulfillment?.trackingId ? (
                <div className="flex items-center justify-between gap-4">
                  <dt className="text-ink-secondary">Tracking number</dt>
                  <dd className="flex items-center gap-1 text-ink">
                    {order.fulfillment.trackingId}
                    <CopyButton value={order.fulfillment.trackingId} />
                  </dd>
                </div>
              ) : null}
            </dl>
          ) : (
            <label className="block">
              <span className="mb-1.5 block text-sm text-ink-secondary">Status</span>
              <Select value={order.status} onChange={(e) => onStatusChange(e.target.value as OrderStatus)} className="w-full">
                {ORDER_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {ORDER_STATUS_LABEL[s]}
                  </option>
                ))}
              </Select>
            </label>
          )}

          {order.risk && order.risk.level !== 'low' ? (
            <p className="flex items-start gap-2 rounded-md bg-warning-subtle p-3 text-sm text-ink">
              <ShieldAlert size={16} className="mt-0.5 shrink-0 text-warning" />
              Check this order before you send it. The reasons are under Fraud analysis.
            </p>
          ) : null}

          <section className="border-t border-border pt-4">
            <h4 className="mb-2 text-sm font-semibold text-ink">Items</h4>
            <div className="space-y-3">
              {orderItems(order).map((item, i) => (
                <div key={i} className="flex items-center gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-md bg-surface-secondary text-ink-tertiary">
                    {item.image ? <img src={item.image} alt="" className="h-full w-full bg-photo object-cover" /> : <Package size={18} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">{item.title}</p>
                    <p className="text-xs text-ink-secondary">
                      {item.quantity} × {money(item.unitPrice, currency)}
                      {item.variantLabel ? ` · ${item.variantLabel}` : ''}
                    </p>
                  </div>
                  <p className="text-sm font-medium text-ink">{money(item.lineTotal, currency)}</p>
                </div>
              ))}
            </div>
            {order.note ? (
              <p className="mt-3 rounded-md bg-surface-secondary p-3 text-sm text-ink-secondary">
                <span className="font-medium text-ink">Customer note: </span>
                {order.note}
              </p>
            ) : null}
          </section>

          <section className="border-t border-border pt-4">
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-ink-secondary">Subtotal</dt>
                <dd className="text-ink">{money(order.subtotal, currency)}</dd>
              </div>
              {order.discount ? (
                <div className="flex justify-between gap-4">
                  <dt className="text-ink-secondary">Discount, {order.discount.code}</dt>
                  <dd className="text-ink">−{money(order.discount.amount, currency)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between gap-4">
                <dt className="text-ink-secondary">Shipping{order.shippingLabel ? `, ${order.shippingLabel}` : ''}</dt>
                <dd className="text-ink">{money(order.shippingCost, currency)}</dd>
              </div>
              <div className="flex justify-between font-semibold text-ink">
                <dt>Collect on delivery</dt>
                <dd>{money(order.total, currency)}</dd>
              </div>
            </dl>
          </section>

          <section className="border-t border-border pt-4 text-sm">
            <h4 className="mb-2 font-semibold text-ink">Deliver to</h4>
            <p className="font-medium text-ink">{order.customer.name}</p>
            <div className="mt-1 flex items-center justify-between gap-2">
              <a href={`tel:${order.customer.phone}`} className="text-link hover:text-link-hover">
                {order.customer.phone}
              </a>
              <CopyButton value={order.customer.phone} />
            </div>
            <div className="flex items-start justify-between gap-2">
              <p className="whitespace-pre-line text-ink-secondary">{order.customer.address}</p>
              <CopyButton value={order.customer.address} />
            </div>
          </section>

          <FraudAnalysis order={order} onBlock={onBlock} />
        </div>
      </div>
    </div>
  );
}

const NEXT_STEP: Partial<Record<OrderStatus, { status: OrderStatus; label: string }>> = {
  new: { status: 'confirmed', label: 'Confirm' },
  confirmed: { status: 'shipped', label: 'Ship' },
};

export default function OrdersPage() {
  const { data: orders, isError, refetch } = useOrders();
  const dashboard = useDashboard().data;
  const currency = useCurrency();
  const setStatus = useSetOrderStatus();
  const manager = useOrderManager();
  const blockBuyer = useBlockBuyer();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const statusParam = params.get('status') as OrderStatus | null;
  const statusFilter = statusParam && ORDER_STATUSES.includes(statusParam) ? statusParam : 'all';
  const riskyOnly = params.get('risk') === '1';
  const riskyCount = useMemo(() => (orders ?? []).filter((o) => o.risk && o.risk.level !== 'low').length, [orders]);
  const openOrder = orders?.find((o) => o.id === params.get('open'));

  function setParam(key: string, value: string | null) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  }

  // Ticked rows you can no longer see shouldn't be changed by a bulk action.
  useEffect(() => {
    setPage(0);
    setSelected(new Set());
  }, [statusFilter, query, riskyOnly]);

  const counts = useMemo(() => {
    const c: Record<OrderStatus | 'all', number> = { all: orders?.length ?? 0, new: 0, confirmed: 0, shipped: 0, cancelled: 0 };
    orders?.forEach((o) => {
      c[o.status] += 1;
    });
    return c;
  }, [orders]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (orders ?? []).filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (riskyOnly && !(o.risk && o.risk.level !== 'low')) return false;
      if (!q) return true;
      return (
        o.customer.name.toLowerCase().includes(q) ||
        o.customer.phone.toLowerCase().includes(q) ||
        orderNumber(o.id).toLowerCase().includes(q) ||
        orderItems(o).some((i) => i.title.toLowerCase().includes(q))
      );
    });
  }, [orders, query, statusFilter, riskyOnly]);

  const lastPage = Math.max(0, Math.ceil(filtered.length / PAGE_SIZE) - 1);
  const current = Math.min(page, lastPage);
  const rows = filtered.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);
  const chosen = (orders ?? []).filter((o) => selected.has(o.id));
  const allOnPage = rows.length > 0 && rows.every((o) => selected.has(o.id));

  function change(list: OrderRow[], status: OrderStatus) {
    setStatus(
      list.map((o) => ({ id: o.id, status: o.status, name: o.customer.name })),
      status,
    );
    setSelected(new Set());
  }

  function toggle(ids: string[], on: boolean) {
    setSelected((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
      return next;
    });
  }

  const month = dashboard?.daily.slice(-30);
  const monthSales = month?.reduce((sum, d) => sum + d.sales, 0) ?? 0;
  const monthOrders = month?.reduce((sum, d) => sum + d.orders, 0) ?? 0;

  return (
    <div>
      <div className="mb-5">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">Orders</h2>
        <p className="mt-1 text-sm text-ink-secondary">All orders are cash on delivery.</p>
      </div>

      {manager && (
        <Card className="mb-5 flex flex-wrap items-center justify-between gap-3 p-4">
          <div>
            <p className="text-sm font-medium text-ink">Your orders are managed in ZetSales</p>
            <p className="mt-0.5 text-sm text-ink-secondary">New orders go there on their own. Confirm and ship them there, and the status updates here.</p>
          </div>
          <a href={manager.ordersUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-sm font-medium text-link hover:text-link-hover">
            Open ZetSales <ExternalLink size={14} />
          </a>
        </Card>
      )}

      {!orders && !isError && <PageLoading />}
      {!orders && isError && (
        <Card className="p-8 text-center">
          <p className="text-sm font-medium text-ink">Your orders didn’t load</p>
          <Button className="mt-4" onClick={() => refetch()}>
            Try again
          </Button>
        </Card>
      )}

      {orders?.length === 0 && (
        <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface px-4 text-center">
          <p className="text-sm font-medium text-ink">No orders yet</p>
          <p className="mt-1 max-w-sm text-sm text-ink-secondary">Orders from your store and landing pages will show up here.</p>
        </div>
      )}

      {orders && orders.length > 0 && (
        <>
          {month ? (
            <StatTiles
              tiles={[
                { label: 'Sales', value: money(monthSales, currency), note: 'Last 30 days' },
                { label: 'Orders', value: monthOrders.toLocaleString(), note: 'Last 30 days' },
                { label: 'Average order', value: monthOrders ? money(Math.round(monthSales / monthOrders), currency) : '—', note: 'Last 30 days' },
                { label: 'Ready to ship', value: String(dashboard?.readyToShip ?? 0), note: 'Confirmed, not shipped' },
              ]}
            />
          ) : null}
          <Card className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-2.5 border-b border-border p-3.5">
              <Tabs
                label="Order status"
                value={statusFilter}
                onChange={(s) => setParam('status', s === 'all' ? null : s)}
                options={[
                  { value: 'all' as const, label: 'All', count: counts.all },
                  ...ORDER_STATUSES.map((s) => ({ value: s, label: ORDER_STATUS_LABEL[s], count: counts[s] })),
                ]}
              />
              <div className="relative min-w-[200px] flex-1">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-tertiary" />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search name, phone, order or item"
                  aria-label="Search orders"
                  className="h-[42px] pl-9"
                />
              </div>
              {riskyCount > 0 || riskyOnly ? (
                <Button
                  variant={riskyOnly ? 'primary' : 'secondary'}
                  aria-pressed={riskyOnly}
                  onClick={() => setParam('risk', riskyOnly ? null : '1')}
                  className="h-[42px]"
                >
                  <ShieldAlert size={15} /> Risky ({riskyCount})
                </Button>
              ) : null}
            </div>

            {!manager && chosen.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 border-b border-border bg-link-subtle px-5 py-2.5 text-sm">
                <span className="font-medium text-ink">{chosen.length} selected</span>
                <span className="mr-1 text-ink-secondary">{money(chosen.reduce((sum, o) => sum + o.total, 0), currency)}</span>
                <Button size="sm" variant="primary" disabled={!chosen.some((o) => o.status === 'new')} onClick={() => change(chosen.filter((o) => o.status === 'new'), 'confirmed')}>
                  Confirm
                </Button>
                <Button size="sm" disabled={!chosen.some((o) => o.status === 'confirmed')} onClick={() => change(chosen.filter((o) => o.status === 'confirmed'), 'shipped')}>
                  Mark shipped
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>
                  Clear
                </Button>
              </div>
            )}

            {rows.length === 0 ? (
              <p className="px-5 py-14 text-center text-sm text-ink-secondary">No orders match. Clear the search or pick another status.</p>
            ) : (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="text-xs font-medium text-ink-tertiary">
                    {manager ? null : (
                      <th className="w-10 py-3 pl-4 sm:pl-5">
                        <input
                          type="checkbox"
                          aria-label="Select all on this page"
                          checked={allOnPage}
                          onChange={(e) => toggle(rows.map((o) => o.id), e.target.checked)}
                          className="block h-[18px] w-[18px]"
                        />
                      </th>
                    )}
                    <th className={`py-3 font-medium ${manager ? 'pl-4 pr-2 sm:pl-5 sm:pr-3' : 'px-2 sm:px-3'}`}>Customer</th>
                    <th className="hidden px-3 py-3 font-medium lg:table-cell">Order</th>
                    <th className="hidden px-3 py-3 font-medium md:table-cell">Items</th>
                    <th className="px-2 py-3 font-medium sm:px-3">Status</th>
                    <th className="px-2 py-3 text-right font-medium sm:px-3">Total</th>
                    <th className="hidden py-3 pl-3 pr-5 sm:table-cell">
                      <span className="sr-only">Next step</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((order) => {
                    const items = orderItems(order);
                    const next = manager ? undefined : NEXT_STEP[order.status];
                    return (
                      <tr
                        key={order.id}
                        className={`cursor-pointer border-t border-border hover:bg-surface-hover ${selected.has(order.id) ? 'bg-link-subtle' : ''}`}
                        onClick={() => setParam('open', order.id)}
                      >
                        {manager ? null : (
                          <td className="py-2.5 pl-4 sm:pl-5" onClick={(e) => e.stopPropagation()}>
                            <input
                              type="checkbox"
                              aria-label={`Select order from ${order.customer.name}`}
                              checked={selected.has(order.id)}
                              onChange={(e) => toggle([order.id], e.target.checked)}
                              className="block h-[18px] w-[18px]"
                            />
                          </td>
                        )}
                        <td className={`py-2.5 ${manager ? 'pl-4 pr-2 sm:pl-5 sm:pr-3' : 'px-2 sm:px-3'}`}>
                          <button type="button" className="block max-w-[104px] truncate text-left font-medium text-ink sm:max-w-[170px]">
                            {order.customer.name}
                          </button>
                          <p className="text-xs text-ink-secondary">{relativeTime(order.createdAt)}</p>
                        </td>
                        <td className="hidden px-3 py-2.5 tabular-nums text-ink-secondary lg:table-cell">{orderNumber(order.id)}</td>
                        <td className="hidden max-w-[240px] truncate px-3 py-2.5 text-ink-secondary md:table-cell">
                          {items[0].title}
                          {items[0].variantLabel ? ` · ${items[0].variantLabel}` : ''}
                          {items[0].quantity > 1 ? ` × ${items[0].quantity}` : ''}
                          {items.length > 1 ? ` + ${items.length - 1} more` : ''}
                        </td>
                        <td className="px-2 py-2.5 sm:px-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <OrderStatusBadge status={order.status} stage={manager ? order.fulfillment?.stage : null} />
                            {order.blocked ? (
                              <Badge tone="danger">Blocked</Badge>
                            ) : order.risk && order.risk.level !== 'low' ? (
                              <RiskBadge level={order.risk.level} />
                            ) : null}
                          </div>
                        </td>
                        <td className="whitespace-nowrap py-2.5 pl-2 pr-4 text-right font-medium tabular-nums text-ink sm:px-3">{money(order.total, currency)}</td>
                        <td className="hidden py-2.5 pl-3 pr-5 text-right sm:table-cell" onClick={(e) => e.stopPropagation()}>
                          {next ? (
                            <Button size="sm" className="min-h-[36px]" variant={order.status === 'new' ? 'primary' : 'secondary'} onClick={() => change([order], next.status)}>
                              {next.label}
                            </Button>
                          ) : null}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}

            <div className="flex items-center justify-between border-t border-border px-5 py-3 text-xs text-ink-secondary">
              <span>
                {filtered.length ? `${current * PAGE_SIZE + 1}–${Math.min(filtered.length, (current + 1) * PAGE_SIZE)} of ${filtered.length}` : '0 orders'}
                {orders.length >= SERVER_LIMIT ? ` (latest ${SERVER_LIMIT})` : ''}
              </span>
              <div className="flex gap-1">
                <IconButton aria-label="Previous page" disabled={current === 0} onClick={() => setPage(current - 1)}>
                  <ChevronLeft size={18} />
                </IconButton>
                <IconButton aria-label="Next page" disabled={current >= lastPage} onClick={() => setPage(current + 1)}>
                  <ChevronRight size={18} />
                </IconButton>
              </div>
            </div>
          </Card>
        </>
      )}

      {openOrder && (
        <OrderDetail
          order={openOrder}
          currency={currency}
          managed={Boolean(manager)}
          onClose={() => setParam('open', null)}
          onStatusChange={(status) => change([openOrder], status)}
          onBlock={(blocked) => blockBuyer(openOrder, blocked)}
        />
      )}
    </div>
  );
}
