import { useEffect, useState } from 'react';

export type DnsState = 'here' | 'elsewhere' | 'proxied' | 'missing' | 'unreachable';

export interface DnsSource {
  id: string;
  name: string;
  state: DnsState;
}

const STATE_LABEL: Record<DnsState, string> = {
  here: 'Points here',
  elsewhere: 'Old address',
  proxied: 'Behind proxy',
  missing: 'Not yet',
  unreachable: 'No answer',
};

interface Lane {
  id: string;
  name: string;
  label: string;
  done: boolean;
}

function Countdown({ nextCheckAt, checking }: { nextCheckAt: number | null; checking: boolean }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const left = nextCheckAt ? Math.ceil((nextCheckAt - Math.max(now, Date.now())) / 1000) : 0;
  return <span className="tabular-nums">{checking || left <= 0 ? 'Checking now' : `Next check in ${left} s`}</span>;
}

/**
 * Live progress of a domain being connected. Each lane is a real DNS server we
 * ask on every check: it sweeps while we wait, and fills once that server
 * sends visitors here.
 */
function Lanes({ title, lanes, checking, nextCheckAt }: { title: string; lanes: Lane[]; checking: boolean; nextCheckAt: number | null }) {
  return (
    <div className="rounded-md border border-border bg-canvas p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <p className="text-sm font-medium text-ink">{title}</p>
        <p className="text-xs text-ink-tertiary">
          <Countdown nextCheckAt={nextCheckAt} checking={checking} />
        </p>
      </div>
      <ul className="space-y-2.5">
        {lanes.map((lane, i) => (
          <li key={lane.id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 text-xs sm:grid-cols-[7.5rem_1fr_5.5rem]">
            <span className="truncate text-ink-secondary">{lane.name}</span>
            <span aria-hidden className={`dns-lane order-last col-span-2 sm:order-none sm:col-span-1 ${lane.done ? 'dns-lane-done' : ''}`}>
              {lane.done ? null : <span className="dns-sweep" style={{ animationDelay: `${i * -0.45}s` }} />}
            </span>
            <span className={`text-right font-medium ${lane.done ? 'text-link' : 'text-ink-tertiary'}`}>{lane.label}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const WAITING: Pick<DnsSource, 'id' | 'name'>[] = [
  { id: 'own', name: 'Your DNS provider' },
  { id: 'google', name: 'Google' },
  { id: 'cloudflare', name: 'Cloudflare' },
  { id: 'quad9', name: 'Quad9' },
  { id: 'opendns', name: 'OpenDNS' },
];

export function DnsProgress({ sources, ...rest }: { sources?: DnsSource[]; checking: boolean; nextCheckAt: number | null }) {
  const lanes: Lane[] = sources
    ? sources.map((s) => ({ id: s.id, name: s.name, label: STATE_LABEL[s.state], done: s.state === 'here' }))
    : WAITING.map((s) => ({ ...s, label: 'Asking', done: false }));
  return <Lanes title="Watching for your DNS change" lanes={lanes} {...rest} />;
}

export function CertificateProgress(props: { checking: boolean; nextCheckAt: number | null }) {
  return (
    <Lanes
      title="DNS is done. Securing your domain"
      lanes={[
        { id: 'dns', name: 'DNS', label: 'Points here', done: true },
        { id: 'ssl', name: 'SSL certificate', label: 'Issuing', done: false },
      ]}
      {...props}
    />
  );
}
