import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Plug } from 'lucide-react';
import { api } from '@/lib/api';
import { Badge, Card } from '@/components/ui';

/** Installed and available sales channels / integrations. */
export default function AppsPage() {
  const [meta, setMeta] = useState<{ connected: boolean; catalog: boolean } | null>(null);

  useEffect(() => {
    api
      .get('/meta/status')
      .then((res) => setMeta({ connected: !!res.data.connection, catalog: !!res.data.connection?.catalogId }))
      .catch(() => setMeta({ connected: false, catalog: false }));
  }, []);

  const apps = [
    {
      to: '/apps/facebook-instagram',
      name: 'Facebook & Instagram',
      blurb: 'Product catalogue for Facebook and Instagram Shops and catalogue ads, synced automatically.',
      badge: meta?.catalog ? { tone: 'success' as const, text: 'Syncing' } : meta?.connected ? { tone: 'warning' as const, text: 'Setup incomplete' } : null,
    },
    {
      to: '/products/import',
      name: 'Product importer',
      blurb: 'Add products from Alibaba, a website link or a spreadsheet.',
      badge: null,
    },
    {
      to: '/settings/connected-apps',
      name: 'Connected apps',
      blurb: 'External tools with access to your store (for example ZetSales).',
      badge: null,
    },
  ];

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">Apps</h2>
        <p className="mt-1 text-sm text-ink-secondary">Sales channels and integrations for your store.</p>
      </div>
      <Card className="divide-y divide-border">
        {apps.map((a) => (
          <Link key={a.to} to={a.to} className="flex items-center gap-3 px-4 py-3.5 transition-colors duration-[120ms] hover:bg-surface-hover">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-surface text-ink-secondary">
              <Plug size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-ink">{a.name}</p>
              <p className="truncate text-sm text-ink-secondary">{a.blurb}</p>
            </div>
            {a.badge ? <Badge tone={a.badge.tone}>{a.badge.text}</Badge> : null}
            <ChevronRight size={16} className="text-ink-tertiary" />
          </Link>
        ))}
      </Card>
    </div>
  );
}
