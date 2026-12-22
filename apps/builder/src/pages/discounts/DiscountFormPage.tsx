import { useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, Copy, Package, Search, Shuffle } from 'lucide-react';
import { Badge, Button, Card, Input, PageLoading, ResponsiveImage, Tabs } from '@/components/ui';
import CollectionsPicker from '@/components/CollectionsPicker';
import Modal from '@/components/Modal';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { useCurrency, useProducts } from '@/lib/queries';
import { showToast } from '@/lib/toast';
import { DISCOUNTS_KEY, useDiscounts } from './DiscountsPage';
import { describeDiscount, discountLink, randomCode, STATUS, type Discount } from './discountShared';

/** "2026-12-22T09:30" in the merchant's own time, for a datetime-local input. */
function localInput(date: Date): string {
  const shifted = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return shifted.toISOString().slice(0, 16);
}

/** A new form for each discount, so opening another one starts fresh. */
export default function DiscountFormRoute() {
  const { id } = useParams();
  const { data } = useDiscounts();
  if (id && !data) return <PageLoading />;
  const existing = id ? data?.find((d) => d.id === id) : undefined;
  if (id && !existing) {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm font-medium text-ink">This discount doesn’t exist any more</p>
        <Link to="/discounts" className="mt-4 inline-block text-sm text-link underline">
          Back to discounts
        </Link>
      </Card>
    );
  }
  return <DiscountForm key={id ?? 'new'} existing={existing} />;
}

function Field({ label, htmlFor, children, hint }: { label: string; htmlFor?: string; children: ReactNode; hint?: string }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-ink">
        {label}
      </label>
      {children}
      {hint ? <p className="mt-1.5 text-xs text-ink-tertiary">{hint}</p> : null}
    </div>
  );
}

function Choice({
  checked,
  onChange,
  label,
  type = 'radio',
  name,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
  type?: 'radio' | 'checkbox';
  name?: string;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 py-1 text-sm text-ink">
      <input type={type} name={name} checked={checked} onChange={onChange} className="h-4 w-4 accent-accent" />
      {label}
    </label>
  );
}

function DiscountForm({ existing }: { existing?: Discount }) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const currency = useCurrency();
  const host = useAuth().user?.store?.primaryHost;

  const [code, setCode] = useState(existing?.code ?? '');
  const [type, setType] = useState<Discount['type']>(existing?.type ?? 'percentage');
  const [value, setValue] = useState(existing && existing.type !== 'free_shipping' ? String(existing.value) : '');
  const [appliesTo, setAppliesTo] = useState<Discount['appliesTo']>(existing?.appliesTo ?? 'order');
  const [productIds, setProductIds] = useState<string[]>(existing?.productIds ?? []);
  const [collectionIds, setCollectionIds] = useState<string[]>(existing?.collectionIds ?? []);
  const [minType, setMinType] = useState<'none' | 'amount' | 'quantity'>(existing?.minimum.type ?? 'none');
  const [minValue, setMinValue] = useState(existing && existing.minimum.type !== 'none' ? String(existing.minimum.value) : '');
  const [limitOn, setLimitOn] = useState(existing ? existing.usageLimit !== null : false);
  const [limit, setLimit] = useState(existing?.usageLimit ? String(existing.usageLimit) : '');
  const [oncePerCustomer, setOncePerCustomer] = useState(existing?.oncePerCustomer ?? false);
  const [startsAt, setStartsAt] = useState(localInput(existing ? new Date(existing.startsAt) : new Date()));
  const [endOn, setEndOn] = useState(Boolean(existing?.endsAt));
  const [endsAt, setEndsAt] = useState(existing?.endsAt ? localInput(new Date(existing.endsAt)) : '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const draft = {
    code: code.trim(),
    type,
    value: type === 'free_shipping' ? 0 : Number(value),
    appliesTo: type === 'free_shipping' ? ('order' as const) : appliesTo,
    productIds,
    collectionIds,
    minimum: minType === 'none' ? { type: 'none' as const } : { type: minType, value: Number(minValue) },
    usageLimit: limitOn && limit ? Number(limit) : null,
    oncePerCustomer,
    startsAt: new Date(startsAt).toISOString(),
    endsAt: endOn && endsAt ? new Date(endsAt).toISOString() : null,
    disabled: existing?.disabled ?? false,
  };

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const res = existing ? await api.patch(`/discounts/${existing.id}`, draft) : await api.post('/discounts', draft);
      await client.invalidateQueries({ queryKey: DISCOUNTS_KEY });
      showToast({
        message: existing ? `${res.data.discount.code} saved` : `${res.data.discount.code} created`,
      });
      navigate('/discounts');
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'Couldn’t save the discount. Try again.');
      setSaving(false);
    }
  }

  async function remove() {
    if (!existing) return;
    try {
      await api.delete(`/discounts/${existing.id}`);
      await client.invalidateQueries({ queryKey: DISCOUNTS_KEY });
      showToast({ message: `${existing.code} deleted` });
      navigate('/discounts');
    } catch {
      showToast({
        message: 'Couldn’t delete the discount. Try again.',
        tone: 'danger',
      });
    }
  }

  async function copyLink() {
    if (!host || !draft.code) return;
    try {
      await navigator.clipboard.writeText(discountLink(host, draft.code));
      showToast({ message: 'Discount link copied' });
    } catch {
      showToast({ message: 'Couldn’t copy the link.', tone: 'danger' });
    }
  }

  return (
    <>
      <form onSubmit={save} className="mx-auto max-w-5xl">
        <div className="mb-6 flex flex-wrap items-center gap-3">
          <Link to="/discounts" aria-label="Back to discounts" className="rounded-md p-1.5 text-ink-secondary hover:bg-surface-hover hover:text-ink">
            <ChevronLeft size={18} />
          </Link>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">{existing ? existing.code : 'Create discount'}</h2>
          {existing ? (
            <Badge tone={STATUS[existing.status].tone} dot>
              {STATUS[existing.status].label}
            </Badge>
          ) : null}
        </div>

        {error && <div className="mb-4 rounded-md bg-danger-subtle px-3 py-2 text-sm text-danger">{error}</div>}

        <div className="grid gap-4 lg:grid-cols-[1fr_300px]">
          <div className="space-y-4">
            <Card className="space-y-4 p-5">
              <Field label="Discount code" htmlFor="d-code" hint="Shoppers enter this at checkout.">
                <div className="flex gap-2">
                  <Input
                    id="d-code"
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\s+/g, '').toUpperCase())}
                    placeholder="e.g. EID20"
                    className="font-mono"
                    autoFocus={!existing}
                  />
                  <Button type="button" onClick={() => setCode(randomCode())}>
                    <Shuffle size={15} aria-hidden />
                    Generate
                  </Button>
                </div>
              </Field>
            </Card>

            <Card className="space-y-4 p-5">
              <h3 className="text-sm font-semibold text-ink">What it takes off</h3>
              <Tabs
                label="Discount type"
                value={type}
                onChange={setType}
                options={[
                  { value: 'percentage', label: 'Percentage' },
                  { value: 'fixed', label: 'Fixed amount' },
                  { value: 'free_shipping', label: 'Free shipping' },
                ]}
              />
              {type !== 'free_shipping' ? (
                <>
                  <Field label={type === 'percentage' ? 'Percent off' : 'Amount off'} htmlFor="d-value">
                    <div className="relative max-w-[200px]">
                      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-ink-tertiary">
                        {type === 'percentage' ? '%' : currency}
                      </span>
                      <Input
                        id="d-value"
                        type="number"
                        min="0"
                        step="any"
                        max={type === 'percentage' ? 100 : undefined}
                        value={value}
                        onChange={(e) => setValue(e.target.value)}
                        className="pl-8"
                        required
                      />
                    </div>
                  </Field>
                  <div>
                    <p className="mb-1 text-sm font-medium text-ink">Applies to</p>
                    <Choice name="applies" checked={appliesTo === 'order'} onChange={() => setAppliesTo('order')} label="Entire order" />
                    <Choice name="applies" checked={appliesTo === 'collections'} onChange={() => setAppliesTo('collections')} label="Specific collections" />
                    <Choice name="applies" checked={appliesTo === 'products'} onChange={() => setAppliesTo('products')} label="Specific products" />
                    {appliesTo === 'collections' && (
                      <div className="mt-3">
                        <CollectionsPicker value={collectionIds} onChange={setCollectionIds} />
                      </div>
                    )}
                    {appliesTo === 'products' && (
                      <div className="mt-3">
                        <Button type="button" onClick={() => setPicking(true)}>
                          {productIds.length ? `${productIds.length} ${productIds.length === 1 ? 'product' : 'products'} picked. Change` : 'Pick products'}
                        </Button>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <p className="text-sm text-ink-secondary">Delivery becomes free for orders that use this code.</p>
              )}
            </Card>

            <Card className="space-y-2 p-5">
              <h3 className="mb-1 text-sm font-semibold text-ink">Minimum to use it</h3>
              <Choice name="min" checked={minType === 'none'} onChange={() => setMinType('none')} label="No minimum" />
              <Choice name="min" checked={minType === 'amount'} onChange={() => setMinType('amount')} label={`Minimum spend (${currency})`} />
              <Choice name="min" checked={minType === 'quantity'} onChange={() => setMinType('quantity')} label="Minimum number of items" />
              {minType !== 'none' && (
                <Input
                  type="number"
                  min="1"
                  step={minType === 'quantity' ? 1 : 'any'}
                  value={minValue}
                  onChange={(e) => setMinValue(e.target.value)}
                  className="mt-1 max-w-[200px]"
                  aria-label="Minimum"
                  required
                />
              )}
              {minType !== 'none' && appliesTo !== 'order' && type !== 'free_shipping' && (
                <p className="text-xs text-ink-tertiary">Counted on the items the discount applies to.</p>
              )}
            </Card>

            <Card className="space-y-2 p-5">
              <h3 className="mb-1 text-sm font-semibold text-ink">How many times</h3>
              <Choice type="checkbox" checked={limitOn} onChange={() => setLimitOn((v) => !v)} label="Limit how many times it can be used in total" />
              {limitOn && (
                <Input
                  type="number"
                  min="1"
                  step="1"
                  value={limit}
                  onChange={(e) => setLimit(e.target.value)}
                  className="max-w-[200px]"
                  aria-label="Total uses"
                  required
                />
              )}
              <Choice type="checkbox" checked={oncePerCustomer} onChange={() => setOncePerCustomer((v) => !v)} label="Once per customer (by phone number)" />
            </Card>

            <Card className="space-y-3 p-5">
              <h3 className="text-sm font-semibold text-ink">When</h3>
              <Field label="Starts" htmlFor="d-start">
                <Input id="d-start" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className="max-w-[260px]" required />
              </Field>
              <Choice type="checkbox" checked={endOn} onChange={() => setEndOn((v) => !v)} label="Set an end date" />
              {endOn && (
                <Input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className="max-w-[260px]" aria-label="Ends" required />
              )}
            </Card>
          </div>

          <div className="space-y-4">
            <Card className="sticky top-4 space-y-3 p-5">
              <h3 className="text-sm font-semibold text-ink">Summary</h3>
              <p className="font-mono text-base font-semibold text-ink">{draft.code || 'No code yet'}</p>
              <p className="text-sm text-ink-secondary">{describeDiscount({ ...draft, value: draft.value || 0 }, currency)}</p>
              {existing ? (
                <p className="text-sm text-ink-secondary">
                  Used {existing.usageCount.toLocaleString()} {existing.usageCount === 1 ? 'time' : 'times'}
                </p>
              ) : null}
              {host && draft.code ? (
                <>
                  <Button type="button" className="w-full" onClick={() => void copyLink()}>
                    <Copy size={15} aria-hidden />
                    Copy discount link
                  </Button>
                  <p className="text-xs text-ink-tertiary">The link opens your store with the code ready at checkout.</p>
                </>
              ) : null}
            </Card>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap justify-between gap-3">
          {existing ? (
            <Button type="button" variant="danger" onClick={() => setConfirmDelete(true)}>
              Delete discount
            </Button>
          ) : (
            <span />
          )}
          <div className="flex gap-3">
            <Button type="button" onClick={() => navigate('/discounts')}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving || !draft.code}>
              {saving ? 'Saving...' : existing ? 'Save' : 'Create discount'}
            </Button>
          </div>
        </div>
      </form>

      {picking && <ProductPicker value={productIds} onClose={() => setPicking(false)} onChange={setProductIds} />}
      {confirmDelete && existing && (
        <Modal
          title={`Delete ${existing.code}?`}
          description="Shoppers can’t use it any more. Orders that used it keep their discount."
          onClose={() => setConfirmDelete(false)}
        >
          <div className="flex justify-end gap-2">
            <Button type="button" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button type="button" variant="danger" onClick={() => void remove()}>
              Delete
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}

function ProductPicker({ value, onChange, onClose }: { value: string[]; onChange: (ids: string[]) => void; onClose: () => void }) {
  const { data: products } = useProducts();
  const [picked, setPicked] = useState(new Set(value));
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (products ?? []).filter((p) => !q || [p.title, p.sku].join(' ').toLowerCase().includes(q)).slice(0, 200);
  }, [products, query]);

  return (
    <Modal title="Pick products" description={`${picked.size} picked`} onClose={onClose} size="md">
      <div className="relative mb-3">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-tertiary" />
        <Input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search products" aria-label="Search products" className="pl-9" />
      </div>
      {!products ? (
        <PageLoading />
      ) : (
        <ul className="max-h-[50vh] divide-y divide-border overflow-y-auto rounded-md border border-border">
          {shown.map((p) => {
            const image = p.media.find((m) => m.type === 'image');
            return (
              <li key={p.id}>
                <label className="flex cursor-pointer items-center gap-3 px-3 py-2 hover:bg-surface-hover">
                  <input
                    type="checkbox"
                    checked={picked.has(p.id)}
                    onChange={() =>
                      setPicked((prev) => {
                        const next = new Set(prev);
                        if (next.has(p.id)) next.delete(p.id);
                        else next.add(p.id);
                        return next;
                      })
                    }
                    className="h-4 w-4 accent-accent"
                  />
                  <span className="h-9 w-9 shrink-0 overflow-hidden rounded-md border border-border bg-surface-secondary">
                    {image ? (
                      <ResponsiveImage variants={image.variants} fallbackSrc={image.url} alt="" sizes="36px" />
                    ) : (
                      <span className="grid h-full w-full place-items-center text-ink-tertiary">
                        <Package size={14} />
                      </span>
                    )}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-sm text-ink">{p.title}</span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      <div className="mt-4 flex justify-end gap-2">
        <Button type="button" onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="button"
          variant="primary"
          onClick={() => {
            onChange([...picked]);
            onClose();
          }}
        >
          Done
        </Button>
      </div>
    </Modal>
  );
}
