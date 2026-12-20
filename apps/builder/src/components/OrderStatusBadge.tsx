import { Badge } from '@/components/ui';
import type { OrderStatus } from '@/lib/queries';

export const ORDER_STATUSES: OrderStatus[] = ['new', 'confirmed', 'shipped', 'cancelled'];

export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  new: 'New',
  confirmed: 'Confirmed',
  shipped: 'Shipped',
  cancelled: 'Cancelled',
};

const TONE = { new: 'accent', confirmed: 'info', shipped: 'success', cancelled: 'danger' } as const;

/** `stage` is ZetSales' more exact word for the same status, like "Out for Delivery". */
export default function OrderStatusBadge({ status, stage }: { status: OrderStatus; stage?: string | null }) {
  return (
    <Badge dot tone={TONE[status]}>
      {stage || ORDER_STATUS_LABEL[status]}
    </Badge>
  );
}
