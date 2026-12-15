import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, RefreshCw, ExternalLink, Copy, Check, ChevronDown, CircleCheck, Globe, MoreHorizontal } from 'lucide-react';
import { api } from '@/lib/api';
import { Button, Input, Card, Badge, IconButton, PageLoading } from '@/components/ui';
import Modal from '@/components/Modal';
import SubdomainField, { platformRootDomain, type SubdomainStatus } from '@/components/SubdomainField';
import { CertificateProgress, DnsProgress, type DnsSource } from '@/components/DnsProgress';
import { useAuth } from '@/context/AuthContext';

interface DnsRecordDiff {
  type: 'A' | 'CNAME';
  name: string;
  currentValue: string | null;
  targetValue: string;
  action: 'add' | 'update';
}

interface DomainRow {
  id: string;
  domain: string;
  status: 'pending' | 'verified';
  createdAt: string;
  verifiedAt: string | null;
  records: DnsRecordDiff[];
}

function CopyButton({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label="Copy"
      onClick={async () => {
        await navigator.clipboard.writeText(value);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="rounded p-1 text-ink-tertiary hover:bg-surface-hover hover:text-ink"
    >
      {copied ? <Check size={13} className="text-success" /> : <Copy size={13} />}
    </button>
  );
}

function RecordsTable({ title, rows }: { title: string; rows: DnsRecordDiff[] }) {
  if (rows.length === 0) return null;
  const showCurrent = title.startsWith('Update');
  return (
    <div className="mb-4">
      <p className="mb-1.5 text-xs font-semibold text-ink">{title}</p>
      <div className="overflow-hidden rounded-md border border-border">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-border bg-surface-secondary text-ink-tertiary">
              <th className="px-3 py-2 font-medium">Type</th>
              <th className="px-3 py-2 font-medium">Name</th>
              {showCurrent && <th className="px-3 py-2 font-medium">Current value</th>}
              <th className="px-3 py-2 font-medium">{showCurrent ? 'Update to' : 'Value'}</th>
              <th className="w-8 px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-b border-border last:border-0">
                <td className="px-3 py-2 font-mono text-ink">{r.type}</td>
                <td className="px-3 py-2 font-mono text-ink">{r.name}</td>
                {showCurrent && (
                  <td className="px-3 py-2 font-mono text-ink-tertiary">{r.currentValue ?? '(empty)'}</td>
                )}
                <td className="px-3 py-2 font-mono font-semibold text-ink">{r.targetValue}</td>
                <td className="px-2 py-2">
                  <CopyButton value={r.targetValue} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

interface DnsCheck {
  message: string;
  sources: DnsSource[];
  records: DnsRecordDiff[];
}

function DomainSetupPanel({
  domain,
  check,
  checking,
  nextCheckAt,
  onCheck,
}: {
  domain: DomainRow;
  check?: DnsCheck;
  checking: boolean;
  nextCheckAt: number | null;
  onCheck: () => void;
}) {
  const records = check?.records ?? domain.records;
  const addRows = records.filter((r) => r.action === 'add');
  const updateRows = records.filter((r) => r.action === 'update');

  return (
    <div className="mt-4 rounded-md border border-border bg-surface-secondary p-4">
      <p className="mb-3 text-sm font-medium text-ink">Configure DNS records at your registrar</p>
      <RecordsTable title="Add these new records" rows={addRows} />
      <RecordsTable title="Update these existing records" rows={updateRows} />

      {records.length === 0 ? (
        <p className="mb-3 text-sm text-ink-secondary">
          These records look correct. We’re confirming them now.
        </p>
      ) : (
        <p className="mb-3 text-xs text-ink-tertiary">
          Log in to wherever <span className="font-mono">{domain.domain}</span> is registered, open its DNS
          settings, and make the change above. It usually shows up within minutes, but can take a few hours. You can
          leave this page and come back; your setup is saved.
        </p>
      )}

      <DnsProgress sources={check?.sources} checking={checking} nextCheckAt={nextCheckAt} />

      <div className="mt-3 flex flex-wrap items-center gap-3 sm:flex-nowrap">
        <Button variant="primary" size="sm" onClick={onCheck} disabled={checking} className="shrink-0">
          <RefreshCw size={13} />
          Check now
        </Button>
        <p aria-live="polite" className="text-xs text-ink-secondary">
          {check?.message}
        </p>
      </div>
    </div>
  );
}

function ConnectedCelebration({ domain, onDone }: { domain: string; onDone: () => void }) {
  return (
    <div className="mt-4 flex flex-col items-center rounded-md border border-border bg-success-subtle px-6 py-8 text-center">
      <CircleCheck size={32} className="text-success" />
      <p className="mt-3 text-base font-semibold text-ink">Domain connected!</p>
      <p className="mt-1 text-sm text-ink-secondary">
        Your storefront is live at{' '}
        <a href={`https://${domain}`} target="_blank" rel="noreferrer" className="font-medium text-link hover:underline">
          {domain}
        </a>
      </p>
      <div className="mt-4 flex items-center gap-2">
        <Button variant="primary" size="sm" onClick={() => window.open(`https://${domain}`, '_blank')}>
          Visit site
        </Button>
        <Button variant="secondary" size="sm" onClick={onDone}>
          Done
        </Button>
      </div>
    </div>
  );
}

type SslStatus = 'active' | 'pending' | null;

interface DomainsResponse {
  defaultDomain: string;
  subdomain: string;
  rootDomain: string;
  primaryDomain: string | null;
  primaryHost: string;
  domains: (DomainRow & { primary: boolean; ssl: SslStatus })[];
}

function statusBadge(d: { status: DomainRow['status']; ssl: SslStatus }) {
  if (d.status === 'pending') return <Badge tone="warning">Needs setup</Badge>;
  if (d.ssl !== 'active') return <Badge tone="warning">SSL pending</Badge>;
  return <Badge tone="success">Connected</Badge>;
}

function ConnectModal({ onClose, onAdded }: { onClose: () => void; onAdded: (id: string) => void }) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!value.trim()) return;
    setAdding(true);
    setError('');
    try {
      const res = await api.post('/auth/domains', { domain: value.trim() });
      onAdded(res.data.domain.id);
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'Could not add domain');
      setAdding(false);
    }
  }

  return (
    <Modal title="Connect existing domain" description="Use a domain you already own from any registrar (GoDaddy, Namecheap, Cloudflare…)." onClose={onClose} size="md">
      <form onSubmit={submit}>
        <label htmlFor="connect-domain" className="mb-1 block text-sm font-medium text-ink-secondary">
          Domain
        </label>
        <Input id="connect-domain" autoFocus value={value} onChange={(e) => setValue(e.target.value)} placeholder="yourbrand.com or shop.yourbrand.com" />
        {error ? <p className="mt-1.5 text-xs font-medium text-danger">{error}</p> : null}
        <div className="mt-4 space-y-1.5 rounded-md bg-surface-secondary p-3 text-xs text-ink-secondary">
          <p>
            <span className="font-medium text-ink">Root domain</span> (yourbrand.com): you’ll add an <span className="font-mono">A</span> record and a{' '}
            <span className="font-mono">www</span> CNAME. Both addresses will work.
          </p>
          <p>
            <span className="font-medium text-ink">Subdomain</span> (shop.yourbrand.com): you’ll add one <span className="font-mono">CNAME</span> record.
          </p>
          <p>We show the exact records next, checked live against your current DNS.</p>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={adding || !value.trim()}>
            {adding ? 'Adding…' : 'Next'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function ChangeSubdomainModal({ current, onClose, onChanged }: { current: string; onClose: () => void; onChanged: () => void }) {
  const [value, setValue] = useState(current);
  const [status, setStatus] = useState<SubdomainStatus>('idle');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const next = value.replace(/-+$/, '');

  async function save() {
    setSaving(true);
    setError('');
    try {
      await api.put('/auth/store/subdomain', { subdomain: next });
      onChanged();
    } catch (err: any) {
      setError(err?.response?.data?.message ?? 'Could not change the address');
      setSaving(false);
    }
  }

  return (
    <Modal title="Change store address" description="Your free address on ZetSite. Customers can always reach your store here." onClose={onClose} size="md">
      <SubdomainField value={value} onChange={setValue} onStatus={setStatus} current={current} />
      <p className="mt-3 text-xs text-ink-tertiary">
        The old address <span className="font-mono">{current}.{platformRootDomain()}</span> keeps working and redirects to the new one.
      </p>
      {error ? <p className="mt-2 text-xs font-medium text-danger">{error}</p> : null}
      <div className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="primary" disabled={saving || next === current || status !== 'available'} onClick={save}>
          {saving ? 'Saving…' : 'Change address'}
        </Button>
      </div>
    </Modal>
  );
}

function RowMenu({ items }: { items: { label: string; onClick: () => void; danger?: boolean; href?: string }[] }) {
  const [open, setOpen] = useState(false);
  if (items.length === 0) return null;
  return (
    <div className="relative">
      <IconButton aria-label="Domain actions" onClick={() => setOpen((v) => !v)}>
        <MoreHorizontal size={16} />
      </IconButton>
      {open ? (
        <>
          <button type="button" aria-hidden tabIndex={-1} className="fixed inset-0 z-10 cursor-default" onClick={() => setOpen(false)} />
          <div className="absolute right-0 top-full z-20 mt-1 w-48 rounded-md border border-border bg-surface py-1 shadow-lg">
            {items.map((it) =>
              it.href ? (
                <a key={it.label} href={it.href} target="_blank" rel="noreferrer" onClick={() => setOpen(false)} className="flex items-center gap-2 px-3 py-1.5 text-sm text-ink-secondary hover:bg-surface-hover hover:text-ink">
                  {it.label}
                  <ExternalLink size={12} />
                </a>
              ) : (
                <button
                  key={it.label}
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    it.onClick();
                  }}
                  className={`block w-full px-3 py-1.5 text-left text-sm hover:bg-surface-hover ${it.danger ? 'text-danger' : 'text-ink-secondary hover:text-ink'}`}
                >
                  {it.label}
                </button>
              ),
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

const CHECK_EVERY_MS = 15000;

export default function DomainsPage() {
  const { refresh } = useAuth();
  const [data, setData] = useState<DomainsResponse | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [justConnected, setJustConnected] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [changingSubdomain, setChangingSubdomain] = useState(false);
  const [notice, setNotice] = useState('');
  const [checks, setChecks] = useState<Record<string, DnsCheck>>({});
  const [checking, setChecking] = useState(false);
  const [nextCheckAt, setNextCheckAt] = useState<number | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;
  const checkingRef = useRef(false);

  const load = useCallback(async () => {
    const res = await api.get('/auth/domains');
    setData(res.data);
    return res.data as DomainsResponse;
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // Ask again about every domain that isn't live yet: DNS for pending ones,
  // the certificate for verified ones (the list reports it).
  const recheck = useCallback(async () => {
    const before = dataRef.current;
    if (!before || checkingRef.current) return;
    checkingRef.current = true;
    setChecking(true);
    try {
      await Promise.all(
        before.domains
          .filter((d) => d.status === 'pending')
          .map(async (d) => {
            try {
              const res = await api.post(`/auth/domains/${d.id}/verify`);
              if (res.data.verified) setJustConnected(d.id);
              else setChecks((all) => ({ ...all, [d.id]: res.data }));
            } catch {
              // ignore: the next check retries
            }
          }),
      );
      const fresh = await load();
      if (fresh.primaryHost !== before.primaryHost) void refresh();
    } catch {
      // ignore: the next check retries
    } finally {
      checkingRef.current = false;
      setChecking(false);
      setNextCheckAt(Date.now() + CHECK_EVERY_MS);
    }
  }, [load, refresh]);

  // Check at once when a domain is added or moves on a step, then keep
  // checking for as long as the page is open.
  const waitingFor = (data?.domains ?? [])
    .filter((d) => d.status === 'pending' || d.ssl !== 'active')
    .map((d) => `${d.id}:${d.status}`)
    .join();
  useEffect(() => {
    if (!waitingFor) return;
    void recheck();
    const timer = window.setInterval(() => void recheck(), CHECK_EVERY_MS);
    return () => window.clearInterval(timer);
  }, [waitingFor, recheck]);

  async function makePrimary(id: string) {
    setNotice('');
    try {
      await api.put(`/auth/domains/${id}/primary`);
      await load();
      await refresh();
    } catch (err: any) {
      setNotice(err?.response?.data?.message ?? 'Could not change the primary domain');
    }
  }

  async function remove(d: { id: string; domain: string; primary: boolean }) {
    const warn = d.primary ? ' It is your primary domain — visitors will be sent to your default address instead.' : '';
    if (!window.confirm(`Remove ${d.domain}?${warn}`)) return;
    await api.delete(`/auth/domains/${d.id}`);
    await load();
    if (d.primary) await refresh();
  }

  if (!data) return <PageLoading />;

  const usingDefault = !data.primaryDomain;

  return (
    <div className="max-w-3xl">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4 sm:flex-nowrap">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Domains</h2>
          <p className="mt-1 text-sm text-ink-secondary">Your store’s web addresses. Every address works; visitors are redirected to your primary one.</p>
        </div>
        <Button variant="primary" onClick={() => setConnecting(true)} className="shrink-0 whitespace-nowrap">
          <Plus size={15} />
          Connect existing domain
        </Button>
      </div>

      <Card className="mb-6 p-5">
        <p className="text-xs font-medium uppercase tracking-wide text-ink-tertiary">Primary domain</p>
        <div className="mt-1.5 flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-2">
            <Globe size={16} className="shrink-0 text-ink-tertiary" />
            <a href={`https://${data.primaryHost}`} target="_blank" rel="noreferrer" className="truncate text-base font-semibold text-ink hover:text-link">
              {data.primaryHost}
            </a>
          </div>
          <Button variant="secondary" size="sm" onClick={() => window.open(`https://${data.primaryHost}`, '_blank')}>
            Visit
          </Button>
        </div>
        <p className="mt-2 text-xs text-ink-tertiary">
          {usingDefault ? 'Connect your own domain to use it as your primary address.' : 'Customers see this address. All your other addresses redirect here.'}
        </p>
      </Card>

      {notice ? <p className="mb-4 rounded-md bg-warning-subtle px-3 py-2 text-sm text-warning">{notice}</p> : null}

      <Card className="overflow-hidden p-0">
        <div className="grid grid-cols-[1fr_auto_auto] items-center gap-4 border-b border-border bg-surface-secondary px-5 py-2.5 text-xs font-medium text-ink-tertiary">
          <span>Domain</span>
          <span>Status</span>
          <span className="w-8" />
        </div>

        {/* Platform-provided default address — like <store>.myshopify.com, always on. */}
        <div className="grid grid-cols-[1fr_auto_auto] items-center gap-4 border-b border-border px-5 py-3.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="truncate text-sm font-medium text-ink">{data.defaultDomain}</span>
              {usingDefault ? <Badge tone="accent">Primary</Badge> : null}
            </div>
            <p className="mt-0.5 text-xs text-ink-tertiary">Default address · provided by ZetSite, free forever</p>
          </div>
          <Badge tone="success">Connected</Badge>
          <RowMenu
            items={[
              { label: 'Visit', href: `https://${data.defaultDomain}`, onClick: () => undefined },
              ...(!usingDefault ? [{ label: 'Set as primary', onClick: () => makePrimary('default') }] : []),
              { label: 'Change address', onClick: () => setChangingSubdomain(true) },
            ]}
          />
        </div>

        {data.domains.map((d) => {
          const isOpen = expanded === d.id || (d.status === 'pending' && expanded === null && data.domains.filter((x) => x.status === 'pending').length === 1);
          return (
            <div key={d.id} className="border-b border-border last:border-0">
              <div className="grid grid-cols-[1fr_auto_auto] items-center gap-4 px-5 py-3.5">
                <button type="button" onClick={() => setExpanded(isOpen ? '' : d.id)} className="flex min-w-0 items-center gap-2 text-left" disabled={d.status !== 'pending'}>
                  <span className="truncate text-sm font-medium text-ink">{d.domain}</span>
                  {d.primary ? <Badge tone="accent">Primary</Badge> : null}
                  {d.status === 'pending' ? <ChevronDown size={14} className={`text-ink-tertiary transition-transform duration-[120ms] ${isOpen ? 'rotate-180' : ''}`} /> : null}
                </button>
                {statusBadge(d)}
                <RowMenu
                  items={[
                    ...(d.status === 'verified' ? [{ label: 'Visit', href: `https://${d.domain}`, onClick: () => undefined }] : []),
                    ...(d.status === 'verified' && !d.primary && d.ssl === 'active' ? [{ label: 'Set as primary', onClick: () => makePrimary(d.id) }] : []),
                    ...(d.status === 'pending' ? [{ label: 'Show setup', onClick: () => setExpanded(d.id) }] : []),
                    { label: 'Remove domain', danger: true, onClick: () => remove(d) },
                  ]}
                />
              </div>
              {d.status === 'verified' && d.ssl !== 'active' ? (
                <div className="px-5 pb-5">
                  <CertificateProgress checking={checking} nextCheckAt={nextCheckAt} />
                  <p className="mt-2 text-xs text-ink-tertiary">We’re issuing a free SSL certificate. This usually takes a minute or two.</p>
                </div>
              ) : justConnected === d.id ? (
                <div className="px-5 pb-5">
                  <ConnectedCelebration domain={d.domain} onDone={() => setJustConnected(null)} />
                </div>
              ) : d.status === 'pending' && isOpen ? (
                <div className="px-5 pb-5">
                  <DomainSetupPanel
                    domain={d}
                    check={checks[d.id]}
                    checking={checking}
                    nextCheckAt={nextCheckAt}
                    onCheck={() => void recheck()}
                  />
                </div>
              ) : null}
            </div>
          );
        })}
      </Card>

      <p className="mt-4 text-xs text-ink-tertiary">
        Every connected domain gets a free SSL certificate automatically. The first domain you connect becomes your primary domain once its certificate is ready.
      </p>

      {connecting ? (
        <ConnectModal
          onClose={() => setConnecting(false)}
          onAdded={async (id) => {
            setConnecting(false);
            setExpanded(id);
            await load();
          }}
        />
      ) : null}
      {changingSubdomain ? (
        <ChangeSubdomainModal
          current={data.subdomain}
          onClose={() => setChangingSubdomain(false)}
          onChanged={async () => {
            setChangingSubdomain(false);
            await load();
            await refresh();
          }}
        />
      ) : null}
    </div>
  );
}
