import { useEffect, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Trash2 } from 'lucide-react';
import { api } from '@/lib/api';
import { showToast } from '@/lib/toast';
import { money, relativeTime } from '@/lib/format';
import { useCurrency } from '@/lib/queries';
import { Badge, Button, Card, IconButton, Input, PageLoading, Select } from '@/components/ui';

interface FraudSettings {
  botCheck: boolean;
  highRiskAction: 'flag' | 'block';
  maxOrdersPerPhonePerDay: number;
  maxOrdersPerDevicePerHour: number;
}

type BlockType = 'phone' | 'email' | 'device' | 'ip';

interface BlockEntry {
  id: string;
  type: BlockType;
  value: string;
  label: string;
  orderId: string | null;
  createdAt: string;
}

interface BlockedAttempt {
  id: string;
  name: string;
  phone: string;
  total: number;
  reason: string;
  score: number | null;
  ip: string | null;
  createdAt: string;
}

const TYPE_LABEL: Record<BlockType, string> = { phone: 'Phone', email: 'Email', device: 'Device', ip: 'IP address' };
const PLACEHOLDER: Record<Exclude<BlockType, 'device'>, string> = {
  phone: '01712345678',
  email: 'name@example.com',
  ip: '203.0.113.7',
};

const SETTINGS = {
  queryKey: ['fraud-settings'],
  queryFn: (): Promise<{ settings: FraudSettings; botCheckAvailable: boolean }> => api.get('/fraud/settings').then((r) => r.data),
  staleTime: 30_000,
};
const BLOCKLIST = {
  queryKey: ['fraud-blocklist'],
  queryFn: (): Promise<BlockEntry[]> => api.get('/fraud/blocklist').then((r) => r.data.entries),
  staleTime: 10_000,
};
const EVENTS = {
  queryKey: ['fraud-events'],
  queryFn: (): Promise<BlockedAttempt[]> => api.get('/fraud/events').then((r) => r.data.events),
  staleTime: 10_000,
};

function Toggle({ checked, onChange, label, note }: { checked: boolean; onChange: (v: boolean) => void; label: string; note: string }) {
  return (
    <label className="flex items-start gap-3">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-[18px] w-[18px] shrink-0" />
      <span>
        <span className="block text-sm font-medium text-ink">{label}</span>
        <span className="mt-0.5 block text-sm text-ink-secondary">{note}</span>
      </span>
    </label>
  );
}

function SettingsCard() {
  const client = useQueryClient();
  const { data } = useQuery(SETTINGS);
  const [draft, setDraft] = useState<FraudSettings | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (data && !draft) setDraft(data.settings);
  }, [data, draft]);

  if (!data || !draft) return <PageLoading />;
  const dirty = JSON.stringify(draft) !== JSON.stringify(data.settings);
  const set = (patch: Partial<FraudSettings>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  async function save() {
    if (!draft) return;
    setSaving(true);
    try {
      const res = await api.put('/fraud/settings', draft);
      client.setQueryData(SETTINGS.queryKey, res.data);
      setDraft(res.data.settings);
      showToast({ message: 'Fraud protection saved' });
    } catch {
      showToast({ message: 'Couldn’t save. Try again.', tone: 'danger' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="p-5">
      <h3 className="text-sm font-semibold text-ink">Protection</h3>
      <p className="mt-1 text-sm text-ink-secondary">
        Every order is checked before it’s accepted and gets a risk level on the Orders page, with the reasons.
      </p>

      <div className="mt-5 space-y-5">
        <div>
          <Toggle
            checked={draft.botCheck}
            onChange={(botCheck) => set({ botCheck })}
            label="Bot check at checkout"
            note="An invisible check by Cloudflare Turnstile. Real shoppers don’t see it; a suspicious visitor is asked to tick a box."
          />
          {!data.botCheckAvailable ? (
            <p className="ml-[30px] mt-2 text-xs text-warning">Not running yet: this server has no Turnstile keys. The other checks still run.</p>
          ) : null}
        </div>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-ink">High-risk orders</span>
          <Select
            value={draft.highRiskAction}
            onChange={(e) => set({ highRiskAction: e.target.value as FraudSettings['highRiskAction'] })}
            className="w-full sm:w-80"
          >
            <option value="flag">Accept them and mark them for review</option>
            <option value="block">Don’t accept them</option>
          </Select>
          <span className="mt-1.5 block text-xs text-ink-tertiary">
            Blocking can turn away a real shopper now and then. Marking lets you decide on each one.
          </span>
        </label>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-ink">Orders per phone, per day</span>
            <Input
              type="number"
              min={0}
              max={100}
              value={draft.maxOrdersPerPhonePerDay}
              onChange={(e) => set({ maxOrdersPerPhonePerDay: Number(e.target.value) || 0 })}
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-ink">Orders per device, per hour</span>
            <Input
              type="number"
              min={0}
              max={100}
              value={draft.maxOrdersPerDevicePerHour}
              onChange={(e) => set({ maxOrdersPerDevicePerHour: Number(e.target.value) || 0 })}
            />
          </label>
        </div>
        <p className="-mt-2 text-xs text-ink-tertiary">Past the limit, the shopper is asked to wait or contact you. 0 turns a limit off.</p>
      </div>

      <div className="mt-5 flex items-center gap-3">
        <Button variant="primary" onClick={save} disabled={saving || !dirty}>
          {saving ? 'Saving…' : 'Save'}
        </Button>
        {dirty ? (
          <Button variant="ghost" onClick={() => setDraft(data.settings)}>
            Discard
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

function BlocklistCard() {
  const client = useQueryClient();
  const { data: entries } = useQuery(BLOCKLIST);
  const [type, setType] = useState<Exclude<BlockType, 'device'>>('phone');
  const [value, setValue] = useState('');
  const [adding, setAdding] = useState(false);

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!value.trim()) return;
    setAdding(true);
    try {
      const res = await api.post('/fraud/blocklist', { type, value });
      client.setQueryData<BlockEntry[]>(BLOCKLIST.queryKey, (prev) => [res.data.entry, ...(prev ?? []).filter((x) => x.id !== res.data.entry.id)]);
      setValue('');
    } catch (err: any) {
      showToast({ message: err?.response?.data?.message ?? 'Couldn’t add it. Try again.', tone: 'danger' });
    } finally {
      setAdding(false);
    }
  }

  function remove(entry: BlockEntry) {
    client.setQueryData<BlockEntry[]>(BLOCKLIST.queryKey, (prev) => prev?.filter((x) => x.id !== entry.id));
    const saved = api.delete(`/fraud/blocklist/${entry.id}`).catch(() => {
      client.setQueryData<BlockEntry[]>(BLOCKLIST.queryKey, (prev) => [entry, ...(prev ?? [])]);
      showToast({ message: 'Couldn’t remove it. Try again.', tone: 'danger' });
      throw new Error('failed');
    });
    void client.invalidateQueries({ queryKey: ['orders'] });
    showToast({
      message: `${entry.label} removed from the blocklist`,
      onUndo: () =>
        void saved
          .then(() => api.post('/fraud/blocklist', { type: entry.type, value: entry.value, label: entry.label }))
          .then(() => client.invalidateQueries({ queryKey: BLOCKLIST.queryKey }))
          .catch(() => undefined),
    });
  }

  return (
    <Card className="mt-4 overflow-hidden">
      <div className="p-5">
        <h3 className="text-sm font-semibold text-ink">Blocklist</h3>
        <p className="mt-1 text-sm text-ink-secondary">
          These can’t place orders. They’re told to contact you, never why. To block a buyer with their device too, open their order and choose Block this buyer.
        </p>
        <form onSubmit={add} className="mt-4 flex flex-wrap gap-2">
          <Select value={type} onChange={(e) => setType(e.target.value as typeof type)} aria-label="What to block" className="w-36">
            <option value="phone">Phone</option>
            <option value="email">Email</option>
            <option value="ip">IP address</option>
          </Select>
          <Input value={value} onChange={(e) => setValue(e.target.value)} placeholder={PLACEHOLDER[type]} aria-label="Value to block" className="min-w-[180px] flex-1" />
          <Button type="submit" disabled={adding || !value.trim()}>
            Block
          </Button>
        </form>
        {type === 'ip' ? <p className="mt-2 text-xs text-ink-tertiary">Many shoppers on one mobile network can share an IP address. Block one only when it’s clearly a single attacker.</p> : null}
      </div>
      {!entries ? null : entries.length === 0 ? (
        <p className="border-t border-border px-5 py-6 text-center text-sm text-ink-secondary">No one is blocked.</p>
      ) : (
        <ul className="border-t border-border">
          {entries.map((entry) => (
            <li key={entry.id} className="flex items-center gap-3 border-b border-border px-5 py-2.5 last:border-b-0">
              <Badge>{TYPE_LABEL[entry.type]}</Badge>
              <span className="min-w-0 flex-1 truncate text-sm text-ink">{entry.label}</span>
              <span className="hidden text-xs text-ink-tertiary sm:inline">{relativeTime(entry.createdAt)}</span>
              {entry.orderId ? (
                <a href={`/orders?open=${entry.orderId}`} className="hidden text-xs text-link hover:text-link-hover sm:inline">
                  Order
                </a>
              ) : null}
              <IconButton aria-label={`Unblock ${entry.label}`} onClick={() => remove(entry)}>
                <Trash2 size={15} />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function AttemptsCard() {
  const currency = useCurrency();
  const { data: events } = useQuery(EVENTS);
  return (
    <Card className="mt-4 overflow-hidden">
      <div className="p-5">
        <h3 className="text-sm font-semibold text-ink">Stopped orders</h3>
        <p className="mt-1 text-sm text-ink-secondary">Orders that weren’t accepted in the last 30 days, and why.</p>
      </div>
      {!events ? null : events.length === 0 ? (
        <p className="border-t border-border px-5 py-6 text-center text-sm text-ink-secondary">Nothing stopped yet.</p>
      ) : (
        <ul className="border-t border-border">
          {events.map((e) => (
            <li key={e.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 border-b border-border px-5 py-2.5 text-sm last:border-b-0">
              <span className="min-w-0 flex-1 truncate">
                <span className="text-ink">{e.name || 'No name'}</span>
                <span className="text-ink-secondary"> · {e.phone}</span>
              </span>
              <span className="text-ink-secondary">{e.reason}</span>
              {e.total ? <span className="tabular-nums text-ink-secondary">{money(e.total, currency)}</span> : null}
              <span className="text-xs text-ink-tertiary">{relativeTime(e.createdAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export default function FraudSettingsPage() {
  return (
    <div className="max-w-3xl">
      <h2 className="mb-1 text-2xl font-semibold tracking-tight text-ink">Fraud protection</h2>
      <p className="mb-6 text-sm text-ink-secondary">Keeps spam, bots and fake orders out of your checkout.</p>
      <SettingsCard />
      <BlocklistCard />
      <AttemptsCard />
    </div>
  );
}
