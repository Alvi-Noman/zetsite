import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Check, CheckCircle2, Copy, ExternalLink, RefreshCw } from 'lucide-react';
import { api } from '@/lib/api';
import Modal from '@/components/Modal';
import { Badge, Button, Card, IconButton, Input, Select, PageLoading } from '@/components/ui';

interface Status {
  appConfigured: boolean;
  feedUrl: string;
  feedReachable: boolean;
  catalogName: string;
  connection: {
    userName: string;
    businessId: string | null;
    businessName: string | null;
    catalogId: string | null;
    feedId: string | null;
    pixelLinked: boolean;
    connectedAt: string;
  } | null;
  feedLastFetchedAt: string | null;
  lastUploadAt: string | null;
  lastUploadError: string | null;
  products: { total: number; included: number; issues: { id: string; title: string; problems: string[] }[] };
  pixel: { enabled: boolean; pixelId: string; capi: boolean };
}

function errorMessage(err: unknown, fallback: string): string {
  return (err as { response?: { data?: { message?: string } } })?.response?.data?.message ?? fallback;
}

function when(iso: string | null): string {
  if (!iso) return 'Not yet';
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

/** Meta's own wordmark colour isn't a design token, so the mark stays neutral. */
function MetaMark() {
  return (
    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-border bg-surface">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="text-ink" aria-hidden="true">
        <path d="M3 15.5c0-4 2-8 4.6-8 3.6 0 5.8 9 8.8 9 1.8 0 2.6-1.6 2.6-3.6 0-3.4-1.9-5.4-3.7-5.4-2.4 0-4.6 4-5.8 6.2-1.3 2.4-2.6 4.3-4.4 4.3C3.8 18 3 17 3 15.5z" />
      </svg>
    </span>
  );
}

function CopyField({ value }: { value: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex items-center gap-1.5">
      <Input readOnly value={value} onFocus={(e) => e.currentTarget.select()} className="font-mono text-xs" />
      <IconButton
        aria-label="Copy"
        onClick={async () => {
          await navigator.clipboard.writeText(value);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? <Check size={14} className="text-success" /> : <Copy size={14} />}
      </IconButton>
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 py-2 text-sm">
      <span className="text-ink-secondary">{label}</span>
      <span className="text-right text-ink">{children}</span>
    </div>
  );
}

/** Pick a business, then create a catalogue or adopt an existing one. */
function CatalogSetup({ defaultName, onDone }: { defaultName: string; onDone: () => void }) {
  const [businesses, setBusinesses] = useState<{ id: string; name: string }[] | null>(null);
  const [businessId, setBusinessId] = useState('');
  const [mode, setMode] = useState<'create' | 'existing'>('create');
  const [name, setName] = useState(defaultName);
  const [catalogs, setCatalogs] = useState<{ id: string; name: string; product_count?: number }[] | null>(null);
  const [catalogId, setCatalogId] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .get('/meta/businesses')
      .then((res) => {
        setBusinesses(res.data.businesses);
        if (res.data.businesses.length === 1) setBusinessId(res.data.businesses[0].id);
      })
      .catch((err) => setError(errorMessage(err, 'Could not load your businesses')));
  }, []);

  useEffect(() => {
    setCatalogs(null);
    setCatalogId('');
    if (!businessId || mode !== 'existing') return;
    api
      .get(`/meta/catalogs?businessId=${businessId}`)
      .then((res) => setCatalogs(res.data.catalogs))
      .catch((err) => setError(errorMessage(err, 'Could not load catalogues')));
  }, [businessId, mode]);

  async function submit() {
    setSaving(true);
    setError('');
    try {
      await api.post('/meta/catalog', {
        businessId,
        businessName: businesses?.find((b) => b.id === businessId)?.name ?? '',
        mode,
        name,
        catalogId,
      });
      onDone();
    } catch (err) {
      setError(errorMessage(err, 'Could not set up the catalogue'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <label htmlFor="meta-business" className="mb-1.5 block text-sm font-medium text-ink">Business portfolio</label>
        {businesses === null && !error ? (
          <p className="text-sm text-ink-secondary">Loading your businesses…</p>
        ) : businesses && businesses.length === 0 ? (
          <p className="text-sm text-ink-secondary">
            This Facebook account has no business portfolio. Create one at{' '}
            <a href="https://business.facebook.com/overview" target="_blank" rel="noreferrer" className="text-link hover:underline">business.facebook.com</a>, then reload this page.
          </p>
        ) : (
          <Select id="meta-business" value={businessId} onChange={(e) => setBusinessId(e.target.value)} className="w-full">
            <option value="">Choose a business…</option>
            {businesses?.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </Select>
        )}
      </div>

      {businessId ? (
        <>
          <div className="grid gap-2 sm:grid-cols-2">
            {(['create', 'existing'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-md border p-3 text-left transition-colors duration-[120ms] ${mode === m ? 'border-link bg-link-subtle' : 'border-border hover:bg-surface-hover'}`}
              >
                <p className="text-sm font-medium text-ink">{m === 'create' ? 'Create a new catalogue' : 'Use an existing catalogue'}</p>
                <p className="mt-0.5 text-xs text-ink-secondary">{m === 'create' ? 'Recommended — ZetSite creates and manages it.' : 'Add ZetSite’s auto-sync to a catalogue you already have.'}</p>
              </button>
            ))}
          </div>
          {mode === 'create' ? (
            <div>
              <label htmlFor="meta-new-name" className="mb-1.5 block text-sm font-medium text-ink">Catalogue name</label>
              <Input id="meta-new-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
            </div>
          ) : (
            <div>
              <label htmlFor="meta-existing" className="mb-1.5 block text-sm font-medium text-ink">Catalogue</label>
              {catalogs === null ? (
                <p className="text-sm text-ink-secondary">Loading catalogues…</p>
              ) : catalogs.length === 0 ? (
                <p className="text-sm text-ink-secondary">This business has no catalogues yet — create a new one instead.</p>
              ) : (
                <Select id="meta-existing" value={catalogId} onChange={(e) => setCatalogId(e.target.value)} className="w-full">
                  <option value="">Choose a catalogue…</option>
                  {catalogs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {typeof c.product_count === 'number' ? ` (${c.product_count} items)` : ''}
                    </option>
                  ))}
                </Select>
              )}
            </div>
          )}
        </>
      ) : null}

      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <Button variant="primary" disabled={saving || !businessId || (mode === 'create' ? !name.trim() : !catalogId)} onClick={submit}>
        {saving ? 'Setting up…' : mode === 'create' ? 'Create catalogue' : 'Use this catalogue'}
      </Button>
    </div>
  );
}

export default function FacebookInstagramPage() {
  const [params, setParams] = useSearchParams();
  const [status, setStatus] = useState<Status | null>(null);
  const [name, setName] = useState('');
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const load = useCallback(() => {
    api.get('/meta/status').then((res) => {
      setStatus(res.data);
      setName(res.data.catalogName);
    });
  }, []);
  useEffect(load, [load]);

  // Result of the Facebook redirect.
  useEffect(() => {
    if (params.get('connected')) setNotice({ tone: 'success', text: 'Facebook account connected. Now choose where your catalogue lives.' });
    else if (params.get('error')) setNotice({ tone: 'danger', text: `Facebook connection didn’t complete (${params.get('error')}). Please try again.` });
    if (params.get('connected') || params.get('error')) setParams({}, { replace: true });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function run(key: string, action: () => Promise<unknown>, success?: string) {
    setBusy(key);
    setNotice(null);
    try {
      await action();
      if (success) setNotice({ tone: 'success', text: success });
      load();
    } catch (err) {
      setNotice({ tone: 'danger', text: errorMessage(err, 'Something went wrong') });
    } finally {
      setBusy(null);
    }
  }

  async function connect() {
    setBusy('connect');
    try {
      const res = await api.get('/meta/connect');
      window.location.href = res.data.url;
    } catch (err) {
      setNotice({ tone: 'danger', text: errorMessage(err, 'Could not start the Facebook connection') });
      setBusy(null);
    }
  }

  if (!status) return <PageLoading />;
  const c = status.connection;
  const catalogReady = !!c?.catalogId;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6 flex items-start gap-3">
        <MetaMark />
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Facebook &amp; Instagram</h2>
          <p className="mt-1 text-sm text-ink-secondary">Sync your products to a Meta catalogue for Facebook and Instagram Shops, catalogue ads and Advantage+ — kept up to date automatically.</p>
        </div>
      </div>

      {notice ? (
        <p className={`mb-4 rounded-md border border-border px-3 py-2 text-sm ${notice.tone === 'success' ? 'bg-success-subtle text-success' : 'bg-danger-subtle text-danger'}`}>{notice.text}</p>
      ) : null}

      <div className="space-y-5">
        {/* Account */}
        <Card className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-ink">Meta account</h3>
              {c ? (
                <p className="mt-1 text-sm text-ink-secondary">
                  Connected as <span className="font-medium text-ink">{c.userName}</span>
                  {c.businessName ? ` · ${c.businessName}` : ''}
                </p>
              ) : status.appConfigured ? (
                <p className="mt-1 text-sm text-ink-secondary">Connect the Facebook account that manages your business, so ZetSite can create and sync your catalogue.</p>
              ) : (
                <p className="mt-1 text-sm text-ink-secondary">One-click connect isn’t enabled on this server yet. You can still sync automatically with the product feed below.</p>
              )}
            </div>
            {c ? (
              <Button variant="danger" size="sm" onClick={() => setConfirmDisconnect(true)}>
                Disconnect
              </Button>
            ) : status.appConfigured ? (
              <Button variant="primary" onClick={connect} disabled={busy === 'connect'}>
                {busy === 'connect' ? 'Opening Facebook…' : 'Connect with Facebook'}
              </Button>
            ) : null}
          </div>
        </Card>

        {/* Catalogue */}
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-ink">Catalogue</h3>
            {catalogReady ? <Badge tone="success">Auto-sync on</Badge> : null}
          </div>

          <form
            className="mb-4"
            onSubmit={(e) => {
              e.preventDefault();
              run('rename', () => api.put('/meta/catalog-name', { name }), catalogReady ? 'Catalogue renamed in Meta.' : 'Catalogue name saved.');
            }}
          >
            <label htmlFor="meta-name" className="mb-1.5 block text-sm font-medium text-ink">Catalogue name</label>
            <div className="flex gap-2">
              <Input id="meta-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
              <Button type="submit" disabled={busy === 'rename' || !name.trim() || name.trim() === status.catalogName}>
                {catalogReady ? 'Rename' : 'Save'}
              </Button>
            </div>
            <p className="mt-1 text-xs text-ink-tertiary">{catalogReady ? 'Renames it in Meta Commerce Manager too.' : 'Used when ZetSite creates your catalogue.'}</p>
          </form>

          {c && !catalogReady ? (
            <div className="border-t border-border pt-4">
              <CatalogSetup defaultName={status.catalogName} onDone={() => { setNotice({ tone: 'success', text: 'Catalogue ready. Meta is importing your products now — it can take a few minutes.' }); load(); }} />
            </div>
          ) : null}

          {catalogReady ? (
            <div className="border-t border-border pt-2">
              <Row label="Products in catalogue">
                {status.products.included} of {status.products.total}
              </Row>
              <Row label="Auto-sync">Every hour, and within 2 minutes of any product change</Row>
              <Row label="Last sync requested">{when(status.lastUploadAt)}</Row>
              <Row label="Last fetched by Meta">{when(status.feedLastFetchedAt)}</Row>
              {status.lastUploadError ? (
                <p className="mt-2 flex items-start gap-2 rounded-md bg-danger-subtle px-3 py-2 text-sm text-danger">
                  <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                  {status.lastUploadError}
                </p>
              ) : null}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button onClick={() => run('sync', () => api.post('/meta/sync'), 'Sync started. Meta updates the catalogue within a few minutes.')} disabled={busy === 'sync'}>
                  <RefreshCw size={14} className={`mr-1.5 inline ${busy === 'sync' ? 'animate-spin' : ''}`} />
                  Sync now
                </Button>
                <Button onClick={() => window.open(`https://business.facebook.com/commerce/catalogs/${c!.catalogId}/products`, '_blank', 'noopener')}>
                  Open in Commerce Manager
                  <ExternalLink size={13} className="ml-1.5 inline" />
                </Button>
              </div>
            </div>
          ) : null}
        </Card>

        {/* Pixel */}
        <Card className="p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-ink">Pixel</h3>
              {status.pixel.enabled ? (
                <p className="mt-1 text-sm text-ink-secondary">
                  Pixel <span className="font-mono text-ink">{status.pixel.pixelId}</span> · Conversions API {status.pixel.capi ? 'on' : 'off'}
                </p>
              ) : (
                <p className="mt-1 text-sm text-ink-secondary">
                  No pixel yet. Catalogue ads need one —{' '}
                  <Link to="/settings/facebook-pixel" className="text-link hover:underline">add your pixel</Link>.
                </p>
              )}
              {status.pixel.enabled && !status.pixel.capi ? (
                <p className="mt-1 text-xs text-ink-tertiary">
                  Add a Conversions API token in <Link to="/settings/facebook-pixel" className="text-link hover:underline">Settings › Facebook Pixel</Link> so sales are still counted when ad blockers hide the browser pixel.
                </p>
              ) : null}
            </div>
            {catalogReady && status.pixel.enabled ? (
              c!.pixelLinked ? (
                <Badge tone="success">
                  <CheckCircle2 size={12} className="mr-1 inline" />
                  Linked to catalogue
                </Badge>
              ) : (
                <Button size="sm" onClick={() => run('pixel', () => api.post('/meta/link-pixel'), 'Pixel linked to your catalogue.')} disabled={busy === 'pixel'}>
                  Link to catalogue
                </Button>
              )
            ) : null}
          </div>
        </Card>

        {/* Feed */}
        <Card className="p-5">
          <h3 className="text-sm font-semibold text-ink">Product feed</h3>
          <p className="mt-1 text-sm text-ink-secondary">
            {catalogReady ? 'This is what keeps your catalogue in sync. You can also use it for other channels that read Meta’s feed format.' : 'Prefer to set it up yourself? Add this feed to any catalogue and Meta keeps it in sync on its own.'}
          </p>
          <div className="mt-3">
            <CopyField value={status.feedUrl} />
          </div>
          {!status.feedReachable ? (
            <p className="mt-2 text-xs text-warning">This address is local, so Meta can’t reach it. It works once your store is deployed.</p>
          ) : null}
          {!catalogReady ? (
            <ol className="mt-4 list-decimal space-y-1 pl-5 text-sm text-ink-secondary">
              <li>
                Open{' '}
                <a href="https://business.facebook.com/commerce/" target="_blank" rel="noreferrer" className="text-link hover:underline">Commerce Manager</a>{' '}
                and create a catalogue (type: E-commerce) with the name you want.
              </li>
              <li>Go to Catalogue › Data sources, add products, then choose “Data File” and click Next.</li>
              <li>Keep “Use a URL or Google Sheets” selected, paste the URL above, and set it to update Hourly.</li>
              <li>Set currency to BDT, then connect your pixel under Catalogue › Events.</li>
            </ol>
          ) : null}
        </Card>

        {/* Issues */}
        {status.products.issues.length > 0 ? (
          <Card className="p-5">
            <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
              <AlertTriangle size={14} className="text-warning" />
              {status.products.issues.length} product{status.products.issues.length === 1 ? '' : 's'} can’t be synced
            </h3>
            <p className="mt-1 text-sm text-ink-secondary">Meta needs a price and at least one image for every item.</p>
            <ul className="mt-3 divide-y divide-border rounded-md border border-border">
              {status.products.issues.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span className="truncate text-ink">{i.title}</span>
                  <span className="flex shrink-0 items-center gap-2">
                    {i.problems.map((p) => (
                      <Badge key={p} tone="warning">{p}</Badge>
                    ))}
                    <Link to={`/products/${i.id}/edit`} className="text-xs text-link hover:underline">Fix</Link>
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
      </div>

      {confirmDisconnect && (
        <Modal title="Disconnect Facebook?" description="Your catalogue stays in Meta (and any ads using it keep running), but it stops syncing with ZetSite." onClose={() => setConfirmDisconnect(false)}>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setConfirmDisconnect(false)}>Cancel</Button>
            <Button
              variant="danger"
              onClick={() => {
                setConfirmDisconnect(false);
                run('disconnect', () => api.delete('/meta/connection'), 'Facebook disconnected.');
              }}
            >
              Disconnect
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
