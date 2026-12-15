import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Copy, Mail, MapPin, Phone } from 'lucide-react';
import { api } from '@/lib/api';
import Modal from '@/components/Modal';
import Avatar from '@/components/Avatar';
import OrderStatusBadge from '@/components/OrderStatusBadge';
import { Badge, Button, Card, IconButton, PageLoading, Textarea } from '@/components/ui';
import { money } from '@/lib/format';
import { useCurrency } from '@/lib/queries';
import CustomerFormModal from './CustomerFormModal';
import { apiError, shortDate, TagInput, type CustomerRow } from './customerShared';

interface CustomerOrder {
  id: string;
  createdAt: string;
  status: 'new' | 'confirmed' | 'shipped' | 'cancelled';
  total: number;
  shippingLabel: string;
  address: string;
  items: { title: string; quantity: number; variantLabel: string | null; image: string | null }[];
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

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="px-4 py-3">
      <p className="text-xs text-ink-tertiary">{label}</p>
      <p className="mt-0.5 text-lg font-semibold text-ink">{value}</p>
      {sub ? <p className="text-xs text-ink-tertiary">{sub}</p> : null}
    </div>
  );
}

function SectionTitle({ children, action }: { children: string; action?: ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between">
      <h3 className="text-sm font-semibold text-ink">{children}</h3>
      {action}
    </div>
  );
}

export default function CustomerDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const currency = useCurrency();
  const [customer, setCustomer] = useState<CustomerRow | null>(null);
  const [orders, setOrders] = useState<CustomerOrder[]>([]);
  const [missing, setMissing] = useState(false);
  const [tagSuggestions, setTagSuggestions] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [noteSaved, setNoteSaved] = useState(true);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get(`/customers/${id}`)
      .then((res) => {
        setCustomer(res.data.customer);
        setOrders(res.data.orders);
        setNote(res.data.customer.note);
      })
      .catch(() => setMissing(true));
    api.get('/customers?page=1').then((res) => setTagSuggestions(res.data.facets.tags)).catch(() => {});
  }, [id]);

  async function patch(body: Record<string, unknown>) {
    setError('');
    try {
      const res = await api.put(`/customers/${id}`, body);
      setCustomer(res.data.customer);
      return true;
    } catch (err) {
      setError(apiError(err, 'Could not save'));
      return false;
    }
  }

  async function remove() {
    try {
      await api.delete(`/customers/${id}`);
      navigate('/customers');
    } catch (err) {
      setError(apiError(err, 'Could not delete the customer'));
      setDeleting(false);
    }
  }

  if (missing) {
    return (
      <div className="py-16 text-center">
        <p className="text-sm font-medium text-ink">Customer not found</p>
        <Link to="/customers" className="mt-2 inline-block text-sm text-link hover:underline">
          Back to customers
        </Link>
      </div>
    );
  }
  if (!customer) return <PageLoading />;

  const paidOrders = customer.ordersCount - customer.cancelledCount;
  const avg = paidOrders > 0 ? customer.amountSpent / paidOrders : 0;

  return (
    <div className="mx-auto max-w-6xl">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <IconButton aria-label="Back to customers" onClick={() => navigate('/customers')}>
          <ArrowLeft size={16} />
        </IconButton>
        <Avatar name={customer.name} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-2xl font-semibold tracking-tight text-ink">{customer.name || 'No name'}</h2>
          <p className="text-sm text-ink-secondary">
            {customer.zone ? `${customer.zone} · ` : ''}Customer since {shortDate(customer.createdAt)}
            {customer.source === 'manual' ? ' · added by hand' : ''}
          </p>
        </div>
        {customer.ordersCount > 0 && customer.cancelledCount / customer.ordersCount >= 0.5 ? (
          <Badge tone="danger">High cancel rate</Badge>
        ) : customer.ordersCount >= 2 ? (
          <Badge tone="success">Returning customer</Badge>
        ) : null}
      </div>

      {error ? <p className="mb-4 rounded-md border border-border bg-danger-subtle px-3 py-2 text-sm text-danger">{error}</p> : null}

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <Card className="grid grid-cols-2 sm:grid-cols-4">
            <Stat label="Amount spent" value={money(customer.amountSpent, currency)} />
            <Stat label="Orders" value={String(customer.ordersCount)} sub={customer.cancelledCount ? `${customer.cancelledCount} cancelled` : undefined} />
            <Stat label="Average order" value={paidOrders ? money(Math.round(avg), currency) : '—'} />
            <Stat label="Last order" value={customer.lastOrderAt ? shortDate(customer.lastOrderAt) : '—'} />
          </Card>

          <Card>
            <div className="border-b border-border px-4 py-3">
              <h3 className="text-sm font-semibold text-ink">Orders</h3>
            </div>
            {orders.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-ink-secondary">This customer hasn’t placed an order yet.</p>
            ) : (
              <ul className="divide-y divide-border">
                {orders.map((o) => (
                  <li key={o.id} className="flex items-start gap-3 px-4 py-3">
                    {o.items[0]?.image ? <img src={o.items[0].image} alt="" className="h-10 w-10 shrink-0 rounded bg-photo object-cover" /> : <div className="h-10 w-10 shrink-0 rounded bg-surface-secondary" />}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs text-ink-tertiary">#{o.id.slice(-6).toUpperCase()}</span>
                        <OrderStatusBadge status={o.status} />
                        <span className="text-xs text-ink-tertiary">{new Date(o.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</span>
                      </div>
                      <p className="mt-1 truncate text-sm text-ink">
                        {o.items.map((i) => `${i.title}${i.variantLabel ? ` (${i.variantLabel})` : ''} ×${i.quantity}`).join(', ')}
                      </p>
                      {o.shippingLabel ? <p className="text-xs text-ink-tertiary">{o.shippingLabel}</p> : null}
                    </div>
                    <p className={`whitespace-nowrap text-sm font-medium ${o.status === 'cancelled' ? 'text-ink-tertiary line-through' : 'text-ink'}`}>{money(o.total, currency)}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-5">
          <Card className="p-4">
            <SectionTitle action={<Button size="sm" variant="ghost" onClick={() => setEditing(true)}>Edit</Button>}>Contact</SectionTitle>
            <div className="space-y-2 text-sm">
              {customer.phone ? (
                <div className="flex items-center gap-2">
                  <Phone size={14} className="shrink-0 text-ink-tertiary" />
                  <a href={`tel:${customer.phone}`} className="flex-1 text-link hover:underline">{customer.phone}</a>
                  <CopyButton value={customer.phone} />
                </div>
              ) : null}
              <div className="flex items-center gap-2">
                <Mail size={14} className="shrink-0 text-ink-tertiary" />
                {customer.email ? (
                  <>
                    <a href={`mailto:${customer.email}`} className="min-w-0 flex-1 truncate text-link hover:underline">{customer.email}</a>
                    <CopyButton value={customer.email} />
                  </>
                ) : (
                  <span className="text-ink-tertiary">No email</span>
                )}
              </div>
            </div>
          </Card>

          <Card className="p-4">
            <SectionTitle>Default address</SectionTitle>
            {customer.address ? (
              <div className="flex items-start gap-2 text-sm">
                <MapPin size={14} className="mt-0.5 shrink-0 text-ink-tertiary" />
                <p className="flex-1 whitespace-pre-line text-ink-secondary">{customer.address}</p>
                <CopyButton value={customer.address} />
              </div>
            ) : (
              <p className="text-sm text-ink-tertiary">No address</p>
            )}
          </Card>

          <Card className="p-4">
            <SectionTitle>Tags</SectionTitle>
            <TagInput value={customer.tags} onChange={(tags) => patch({ tags })} suggestions={tagSuggestions} placeholder="VIP, Wholesale, Fake order…" />
          </Card>

          <Card className="p-4">
            <SectionTitle
              action={
                !noteSaved ? (
                  <Button size="sm" variant="primary" onClick={async () => (await patch({ note })) && setNoteSaved(true)}>
                    Save
                  </Button>
                ) : undefined
              }
            >
              Notes
            </SectionTitle>
            <Textarea
              rows={3}
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setNoteSaved(e.target.value === customer.note);
              }}
              placeholder="Only you and your staff can see notes"
            />
          </Card>

          {customer.ordersCount === 0 ? (
            <Button variant="danger" className="w-full justify-center" onClick={() => setDeleting(true)}>
              Delete customer
            </Button>
          ) : null}
        </div>
      </div>

      {editing && (
        <CustomerFormModal
          customer={customer}
          onClose={() => setEditing(false)}
          onSaved={(c) => {
            setCustomer(c);
            setEditing(false);
          }}
        />
      )}
      {deleting && (
        <Modal title="Delete customer?" description={`${customer.name} will be removed. This can’t be undone.`} onClose={() => setDeleting(false)}>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setDeleting(false)}>Cancel</Button>
            <Button variant="danger" onClick={remove}>
              Delete
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
