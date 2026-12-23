import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { showToast } from '@/lib/toast';
import type { ImageVariants } from '@/components/ui';

// Lists are cached between pages: coming back shows them at once while a fresh
// copy loads behind. AuthContext clears the cache when the account changes.

export type OrderStatus = 'new' | 'confirmed' | 'shipped' | 'cancelled';

export interface OrderItem {
  productId: string | null;
  title: string;
  image: string | null;
  variantLabel: string | null;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface OrderRow {
  id: string;
  landingPageId: string | null;
  productId: string | null;
  productTitle: string | null;
  productImage: string | null;
  variantLabel: string | null;
  quantity: number;
  /** All lines of a cart order; null on legacy single-product orders. */
  items: OrderItem[] | null;
  itemCount: number;
  note: string | null;
  customer: { name: string; phone: string; address: string };
  shippingLabel: string;
  shippingCost: number;
  subtotal: number;
  /** Taken off by a discount code. */
  discount?: { code: string; amount: number } | null;
  total: number;
  status: OrderStatus;
  /** Where the order stands in ZetSales, when it's managed there. */
  fulfillment: { stage: string; courier: string | null; trackingId: string | null } | null;
  /** Fraud analysis; null on orders placed before it existed. */
  risk: OrderRisk | null;
  /** The buyer's IP address, when it was recorded. */
  ip: string | null;
  /** The buyer's phone is on the store's blocklist. */
  blocked: boolean;
  createdAt: string;
}

export type RiskLevel = 'low' | 'medium' | 'high';

export interface OrderRisk {
  score: number;
  level: RiskLevel;
  reasons: { code: string; label: string; points: number }[];
  botCheck: 'passed' | 'missing' | 'expired' | 'failed' | 'unavailable' | 'off';
}

export interface ProductRow {
  id: string;
  /** Its address in the store: /products/<handle>. */
  handle: string;
  title: string;
  price?: number | null;
  category: string;
  media: { url: string; type: string; variants?: ImageVariants }[];
  sku?: string;
  variants: { available?: number; sku?: string }[];
  /** Stock of a product without options; null when it isn't counted. */
  available?: number | null;
}

export interface OrderSummary {
  id: string;
  customerName: string;
  title: string;
  itemCount: number;
  total: number;
  status: OrderStatus;
  createdAt: string;
}

interface Totals {
  sales: number;
  orders: number;
  items: number;
}

export interface Dashboard {
  today: Totals;
  /** Up to the same time of day as now. */
  yesterday: Totals;
  /** 60 days, oldest first, ending today. */
  daily: (Totals & { date: string })[];
  newOrders: number;
  readyToShip: number;
  waiting: OrderSummary[];
  recent: OrderSummary[];
  bestSellers: { id: string; title: string; image: string | null; sold: number; sales: number }[];
  sources: { label: string; orders: number }[];
  /** 75th percentile homepage load over 28 days; null until someone visits. */
  speed: { ms: number; visits: number } | null;
}

const DASHBOARD = {
  queryKey: ['dashboard'],
  queryFn: (): Promise<Dashboard> =>
    api
      .get('/dashboard/summary', { params: { tz: Intl.DateTimeFormat().resolvedOptions().timeZone } })
      .then((res) => res.data.summary),
  staleTime: 30_000,
};
const ORDERS = {
  queryKey: ['orders'],
  queryFn: (): Promise<OrderRow[]> => api.get('/orders').then((res) => res.data.orders),
  staleTime: 5_000,
};
const PRODUCTS = {
  queryKey: ['products'],
  queryFn: (): Promise<ProductRow[]> => api.get('/products').then((res) => res.data.products),
  staleTime: 5_000,
};
const CURRENCY = {
  queryKey: ['currency'],
  queryFn: (): Promise<string> => api.get('/checkout-settings').then((res) => res.data?.settings?.currency || '৳'),
  staleTime: 60_000,
};

const ORDER_MANAGER = {
  queryKey: ['order-manager'],
  queryFn: (): Promise<{ ordersUrl: string } | null> =>
    api.get('/auth/integrations/connections').then((res) => {
      const connection = res.data.connections.find(
        (c: { appId: string; status: string; webhookUrl: string | null }) => c.appId === 'zetsales' && c.status === 'connected' && c.webhookUrl,
      );
      return connection ? { ordersUrl: new URL('/orders', connection.webhookUrl).toString() } : null;
    }),
  staleTime: 60_000,
};

/** Set while ZetSales is connected: orders are confirmed and shipped there, and only shown here. */
export const useOrderManager = () => useQuery(ORDER_MANAGER).data ?? null;
export const useDashboard = () => useQuery({ ...DASHBOARD, refetchInterval: 60_000 });
export const useOrders = () => useQuery(ORDERS);
export const useProducts = () => useQuery(PRODUCTS);

/** The store's currency symbol from Settings > Checkout (defaults to ৳). */
export const useCurrency = (): string => useQuery(CURRENCY).data ?? '৳';

/** Starts loading a page's data when the pointer reaches its link. */
export function prefetchPage(client: QueryClient, to: string) {
  if (to === '/home') void client.prefetchQuery(DASHBOARD);
  if (to === '/orders') void client.prefetchQuery(ORDERS);
  if (to === '/products') void client.prefetchQuery(PRODUCTS);
}

const DONE: Record<OrderStatus, string> = {
  new: 'moved back to new',
  confirmed: 'confirmed',
  shipped: 'marked shipped',
  cancelled: 'cancelled',
};

function applyStatus(client: QueryClient, changes: Map<string, OrderStatus>) {
  client.setQueryData<OrderRow[]>(ORDERS.queryKey, (prev) =>
    prev?.map((o) => (changes.has(o.id) ? { ...o, status: changes.get(o.id)! } : o)),
  );
  client.setQueryData<Dashboard>(DASHBOARD.queryKey, (prev) => {
    if (!prev) return prev;
    const known = new Map([...prev.recent, ...prev.waiting].map((o) => [o.id, o.status]));
    let newOrders = prev.newOrders;
    for (const [id, status] of changes) {
      if (known.get(id) === 'new' && status !== 'new') newOrders -= 1;
      if (known.has(id) && known.get(id) !== 'new' && status === 'new') newOrders += 1;
    }
    return {
      ...prev,
      newOrders: Math.max(0, newOrders),
      waiting: prev.waiting.filter((o) => (changes.get(o.id) ?? 'new') === 'new'),
      recent: prev.recent.map((o) => (changes.has(o.id) ? { ...o, status: changes.get(o.id)! } : o)),
    };
  });
}

/**
 * Changes order statuses on screen first and saves behind. Anything the server
 * refuses goes back to how it was, with a message.
 */
export function useSetOrderStatus() {
  const client = useQueryClient();

  async function save(changes: Map<string, OrderStatus>, before: Map<string, OrderStatus>) {
    // A refresh already on its way would bring the old status back.
    await Promise.all([
      client.cancelQueries({ queryKey: ORDERS.queryKey }),
      client.cancelQueries({ queryKey: DASHBOARD.queryKey }),
    ]);
    applyStatus(client, changes);
    const entries = [...changes];
    const results = await Promise.allSettled(entries.map(([id, status]) => api.put(`/orders/${id}/status`, { status })));
    const failed = entries.filter((_, i) => results[i].status === 'rejected').map(([id]) => id);
    if (failed.length) {
      applyStatus(client, new Map(failed.map((id) => [id, before.get(id)!])));
      showToast({ message: `Couldn’t update ${failed.length === 1 ? 'the order' : `${failed.length} orders`}. Try again.`, tone: 'danger' });
    }
    void client.invalidateQueries({ queryKey: DASHBOARD.queryKey });
    void client.invalidateQueries({ queryKey: ORDERS.queryKey });
  }

  return (orders: { id: string; status: OrderStatus; name?: string }[], status: OrderStatus) => {
    const changing = orders.filter((o) => o.status !== status);
    if (!changing.length) return;
    const before = new Map(changing.map((o) => [o.id, o.status]));
    const after = new Map(changing.map((o) => [o.id, status]));
    const who = changing.length > 1 ? `${changing.length} orders` : changing[0].name ? `${changing[0].name}’s order` : 'Order';
    // Undo waits for the first save, so the two can't reach the server out of order.
    const saved = save(after, before);
    showToast({ message: `${who} ${DONE[status]}`, onUndo: () => void saved.then(() => save(before, after)) });
  };
}

/** The same phone however it was typed: its last 10 digits (as the server keys it). */
const phoneKey = (phone: string) => phone.replace(/\D/g, '').slice(-10);

function applyBlocked(client: QueryClient, phone: string, blocked: boolean) {
  const key = phoneKey(phone);
  client.setQueryData<OrderRow[]>(ORDERS.queryKey, (prev) => prev?.map((o) => (phoneKey(o.customer.phone) === key ? { ...o, blocked } : o)));
}

/**
 * Blocks an order's buyer (phone, email and device) from ordering again, or
 * lifts it: on screen first, saved behind, with Undo.
 */
export function useBlockBuyer() {
  const client = useQueryClient();

  async function save(order: OrderRow, blocked: boolean) {
    await client.cancelQueries({ queryKey: ORDERS.queryKey });
    applyBlocked(client, order.customer.phone, blocked);
    try {
      if (blocked) await api.post(`/fraud/orders/${order.id}/block`);
      else await api.delete(`/fraud/orders/${order.id}/block`);
    } catch {
      applyBlocked(client, order.customer.phone, !blocked);
      showToast({ message: `Couldn’t ${blocked ? 'block' : 'unblock'} ${order.customer.name}. Try again.`, tone: 'danger' });
    }
    void client.invalidateQueries({ queryKey: ['fraud-blocklist'] });
  }

  return (order: OrderRow, blocked: boolean) => {
    const saved = save(order, blocked);
    showToast({
      message: blocked ? `${order.customer.name} can’t order again` : `${order.customer.name} can order again`,
      onUndo: () => void saved.then(() => save(order, !blocked)),
    });
  };
}
