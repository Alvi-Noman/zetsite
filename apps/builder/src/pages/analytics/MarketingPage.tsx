import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, Copy, Megaphone, Percent, ShoppingCart, Target } from 'lucide-react';
import { Badge, Button, Card, Input, PageLoading, Select } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { money } from '@/lib/format';
import { useCurrency } from '@/lib/queries';
import { showToast } from '@/lib/toast';
import { Empty, MetricTile, Panel, RangeSelect, channelTypeLabel, comparedWith, percent, timeZone, useRange, type Range } from './shared';

interface Totals {
  sessions: number;
  orders: number;
  sales: number;
  conversionRate: number | null;
  allSessions: number;
  allSales: number;
}

interface Marketing {
  range: Range;
  current: Totals;
  previous: Totals;
  channels: {
    channel: string;
    type: string;
    sessions: number;
    orders: number;
    sales: number;
    conversionRate: number | null;
  }[];
  campaigns: {
    campaign: string;
    source: string | null;
    medium: string | null;
    sessions: number;
    orders: number;
    sales: number;
    conversionRate: number | null;
  }[];
  untracked: { orders: number; sales: number };
}

export default function MarketingPage() {
  const currency = useCurrency();
  const [range, setRange] = useRange();
  const { data, isError, refetch } = useQuery({
    queryKey: ['marketing', range],
    queryFn: (): Promise<Marketing> => api.get('/analytics/marketing', { params: { range, tz: timeZone() } }).then((r) => r.data.marketing),
    staleTime: 30_000,
    placeholderData: (prev) => prev,
  });
  const cur = data?.current;
  const prev = data?.previous;

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Marketing</h2>
          <p className="mt-1 text-sm text-ink-secondary">What your ads, posts and links brought in, compared with {comparedWith(range)}</p>
        </div>
        <RangeSelect value={range} onChange={setRange} />
      </div>

      {!data && !isError && <PageLoading />}
      {!data && isError && (
        <Card className="p-8 text-center">
          <p className="text-sm font-medium text-ink">Marketing didn’t load</p>
          <Button className="mt-4" onClick={() => refetch()}>
            Try again
          </Button>
        </Card>
      )}

      {data && cur && prev && (
        <>
          <div className="mb-3.5 grid grid-cols-2 gap-3.5 lg:grid-cols-4">
            <MetricTile
              label="Sessions from marketing"
              value={cur.sessions.toLocaleString()}
              now={cur.sessions}
              before={prev.sessions}
              note={cur.allSessions ? `${percent(cur.sessions / cur.allSessions, 0)} of all sessions` : undefined}
            />
            <MetricTile label="Sales from marketing" value={money(cur.sales, currency)} now={cur.sales} before={prev.sales} />
            <MetricTile label="Orders from marketing" value={cur.orders.toLocaleString()} now={cur.orders} before={prev.orders} />
            <MetricTile label="Conversion rate" value={percent(cur.conversionRate)} now={cur.conversionRate} before={prev.conversionRate} />
          </div>

          <Panel title="Channels" className="mb-3.5">
            {data.channels.length === 0 ? (
              <Empty>No visits in this period yet. Visits are counted from the day this page went live.</Empty>
            ) : (
              <div className="-mx-5 overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-sm">
                  <thead>
                    <tr className="text-xs text-ink-tertiary">
                      <th className="px-5 pb-2 font-medium">Channel</th>
                      <th className="px-3 pb-2 text-right font-medium">Sessions</th>
                      <th className="px-3 pb-2 text-right font-medium">Orders</th>
                      <th className="px-3 pb-2 text-right font-medium">Sales</th>
                      <th className="px-5 pb-2 text-right font-medium">Conversion rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.channels.map((c) => (
                      <tr key={`${c.channel}-${c.type}`} className="border-t border-border">
                        <td className="px-5 py-2.5">
                          <span className="font-medium text-ink">{c.channel}</span>
                          {c.type !== 'direct' && <Badge className="ml-2">{channelTypeLabel(c.type)}</Badge>}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-ink">{c.sessions.toLocaleString()}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-ink">{c.orders.toLocaleString()}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-ink">{money(c.sales, currency)}</td>
                        <td className="px-5 py-2.5 text-right tabular-nums text-ink-secondary">{percent(c.conversionRate)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {data.untracked.orders > 0 && (
              <p className="mt-4 text-xs text-ink-tertiary">
                {data.untracked.orders.toLocaleString()} {data.untracked.orders === 1 ? 'order' : 'orders'} ({money(data.untracked.sales, currency)}) in this
                period came before visits were counted, or from ZetSales, so they have no channel.
              </p>
            )}
          </Panel>

          <div className="mb-3.5 grid gap-3.5 xl:grid-cols-[3fr_2fr]">
            <Panel title="Campaigns">
              {data.campaigns.length === 0 ? (
                <Empty>No campaign visits yet. Make a campaign link (on the right) and use it in your ads and posts to see each campaign here.</Empty>
              ) : (
                <div className="-mx-5 overflow-x-auto">
                  <table className="w-full min-w-[520px] text-left text-sm">
                    <thead>
                      <tr className="text-xs text-ink-tertiary">
                        <th className="px-5 pb-2 font-medium">Campaign</th>
                        <th className="px-3 pb-2 text-right font-medium">Sessions</th>
                        <th className="px-3 pb-2 text-right font-medium">Orders</th>
                        <th className="px-3 pb-2 text-right font-medium">Sales</th>
                        <th className="px-5 pb-2 text-right font-medium">Conversion</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.campaigns.map((c) => (
                        <tr key={`${c.campaign}-${c.source}-${c.medium}`} className="border-t border-border">
                          <td className="max-w-[240px] px-5 py-2.5">
                            <span className="block truncate font-medium text-ink">{c.campaign}</span>
                            {(c.source || c.medium) && (
                              <span className="block truncate text-xs text-ink-tertiary">{[c.source, c.medium].filter(Boolean).join(' / ')}</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-ink">{c.sessions.toLocaleString()}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-ink">{c.orders.toLocaleString()}</td>
                          <td className="px-3 py-2.5 text-right tabular-nums text-ink">{money(c.sales, currency)}</td>
                          <td className="px-5 py-2.5 text-right tabular-nums text-ink-secondary">{percent(c.conversionRate)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Panel>
            <CampaignLinkBuilder />
          </div>

          <div className="grid gap-3.5 md:grid-cols-3">
            <Shortcut to="/discounts" icon={<Percent size={18} />} title="Discounts" text="Make codes for percent off, an amount off or free shipping." />
            <Shortcut
              to="/settings/facebook-pixel"
              icon={<Target size={18} />}
              title="Meta Pixel"
              text="Send visits and sales to Facebook and Instagram ads."
            />
            <Shortcut
              to="/orders/abandoned"
              icon={<ShoppingCart size={18} />}
              title="Abandoned checkouts"
              text="Call shoppers who started an order and didn’t finish."
            />
          </div>
        </>
      )}
    </div>
  );
}

function Shortcut({ to, icon, title, text }: { to: string; icon: ReactNode; title: string; text: string }) {
  return (
    <Link to={to} className="flex items-start gap-3 rounded-xl border border-border bg-surface p-4 hover:border-border-strong">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-surface-secondary text-ink-secondary">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-ink">{title}</span>
        <span className="block text-sm text-ink-secondary">{text}</span>
      </span>
      <ChevronRight size={16} className="mt-1 text-ink-tertiary" />
    </Link>
  );
}

const SOURCES = [
  { value: 'facebook', label: 'Facebook' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'google', label: 'Google' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'email', label: 'Email' },
  { value: 'sms', label: 'SMS' },
];
const MEDIUMS = [
  { value: 'paid', label: 'Paid ad' },
  { value: 'social', label: 'Post (not paid)' },
  { value: 'influencer', label: 'Influencer' },
  { value: 'email', label: 'Email' },
  { value: 'sms', label: 'SMS' },
];

const slugify = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Builds a link with utm tags, so visits and sales from an ad or post show up under its campaign. */
function CampaignLinkBuilder() {
  const host = useAuth().user?.store?.primaryHost;
  const [page, setPage] = useState('/');
  const [source, setSource] = useState('facebook');
  const [medium, setMedium] = useState('paid');
  const [campaign, setCampaign] = useState('');

  const link = useMemo(() => {
    if (!host || !campaign.trim()) return '';
    const path = page.trim().startsWith('/') ? page.trim() : `/${page.trim()}`;
    const url = new URL(`https://${host}${path}`);
    url.searchParams.set('utm_source', source);
    url.searchParams.set('utm_medium', medium);
    url.searchParams.set('utm_campaign', slugify(campaign));
    return url.toString();
  }, [host, page, source, medium, campaign]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      showToast({ message: 'Link copied' });
    } catch {
      showToast({
        message: 'Couldn’t copy. Select the link and copy it yourself.',
        tone: 'danger',
      });
    }
  }

  return (
    <Panel title="Make a campaign link" action={<Megaphone size={16} className="text-ink-tertiary" />}>
      <p className="mb-4 text-sm text-ink-secondary">Use this link in an ad or post. Its visits, orders and sales show up under the campaign name above.</p>
      <div className="space-y-3">
        <div>
          <label htmlFor="cl-campaign" className="mb-1.5 block text-sm font-medium text-ink">
            Campaign name
          </label>
          <Input id="cl-campaign" value={campaign} onChange={(e) => setCampaign(e.target.value)} placeholder="e.g. Eid sale" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="cl-source" className="mb-1.5 block text-sm font-medium text-ink">
              Where
            </label>
            <Select id="cl-source" value={source} onChange={(e) => setSource(e.target.value)} className="w-full">
              {SOURCES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label htmlFor="cl-medium" className="mb-1.5 block text-sm font-medium text-ink">
              Type
            </label>
            <Select id="cl-medium" value={medium} onChange={(e) => setMedium(e.target.value)} className="w-full">
              {MEDIUMS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </Select>
          </div>
        </div>
        <div>
          <label htmlFor="cl-page" className="mb-1.5 block text-sm font-medium text-ink">
            Page on your store
          </label>
          <Input id="cl-page" value={page} onChange={(e) => setPage(e.target.value)} placeholder="/ or /products/..." />
        </div>
        <div className="flex gap-2">
          <Input
            readOnly
            value={link}
            placeholder="Give the campaign a name to make its link"
            aria-label="Campaign link"
            className="font-mono text-xs"
            onFocus={(e) => e.target.select()}
          />
          <Button onClick={() => void copy()} disabled={!link} aria-label="Copy link">
            <Copy size={15} />
          </Button>
        </div>
      </div>
    </Panel>
  );
}
