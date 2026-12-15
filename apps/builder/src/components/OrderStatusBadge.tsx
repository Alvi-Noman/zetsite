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

export default function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return (
    <Badge dot tone={TONE[status]}>
      {ORDER_STATUS_LABEL[status]}
    </Badge>
  );
}
