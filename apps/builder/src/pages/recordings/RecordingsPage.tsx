import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Play, Trash2 } from 'lucide-react';
import { Badge, Button, Card, IconButton, PageLoading, Select, StatTiles, Tabs } from '@/components/ui';
import { relativeTime } from '@/lib/format';
import {
  clock,
  DEVICE,
  RESULT,
  sourceName,
  useDeleteRecording,
  useRecordings,
  useSetRecordingOn,
  visitedPages,
  type Device,
  type Recording,
  type RecordingResult,
} from './recordingData';

const MAX_STEPS = 4;

function Journey({ recording }: { recording: Recording }) {
  const pages = visitedPages(recording).map((p) => p.label);
  const shown = pages.length > MAX_STEPS ? [pages[0], '…', ...pages.slice(-(MAX_STEPS - 2))] : pages;
  return (
    <p className="line-clamp-2 max-w-[420px] text-ink-secondary" title={pages.join(' → ')}>
      {shown.join(' → ') || '—'}
    </p>
  );
}

export default function RecordingsPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const result = (params.get('result') as RecordingResult) || 'all';
  const device = (params.get('device') as Device) || '';
  const { data, hasNextPage, fetchNextPage, isFetchingNextPage, isError } = useRecordings(result, device);
  const remove = useDeleteRecording();
  const setOn = useSetRecordingOn();
  // Keeps the last figures on screen while another filter's list arrives.
  const [lastSeen, setLastSeen] = useState(data?.pages[0]);
  if (data && data.pages[0] !== lastSeen) setLastSeen(data.pages[0]);
  const info = data?.pages[0] ?? lastSeen;
  const rows = data?.pages.flatMap((p) => p.recordings);

  function filter(key: string, value: string) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true },
    );
  }

  const percent = (n: number) => (info?.counts.all ? `${Math.round((n / info.counts.all) * 100)}% of visits` : undefined);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-2xl">
          <h2 className="text-2xl font-semibold tracking-tight text-ink">Recordings</h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Watch how shoppers use your store and see where they give up. Anything they type is hidden, and each recording deletes itself
            after {info?.keepDays ?? 7} days.
          </p>
        </div>
        {info ? <Button onClick={() => void setOn(!info.enabled)}>{info.enabled ? 'Turn off recording' : 'Turn on recording'}</Button> : null}
      </div>

      {info && !info.enabled ? (
        <Card className="mb-3.5 px-[18px] py-3.5 text-sm text-ink">Recording is off. New visits are not being recorded.</Card>
      ) : info?.full ? (
        <Card className="mb-3.5 px-[18px] py-3.5 text-sm text-ink">
          Your recordings are full. New visits will be recorded again as older recordings are deleted.
        </Card>
      ) : null}

      {!info ? (
        isError ? (
          <p className="text-sm text-danger">Couldn’t get your recordings. Reload the page to try again.</p>
        ) : (
          <PageLoading />
        )
      ) : info.counts.all === 0 ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface px-6 text-center">
          <p className="text-sm font-medium text-ink">No recordings yet</p>
          <p className="mt-1 max-w-sm text-sm text-ink-secondary">
            {info.enabled
              ? 'The next time someone visits your store, their visit shows up here within seconds.'
              : 'Turn on recording to see how shoppers use your store.'}
          </p>
        </div>
      ) : (
        <>
          <StatTiles
            tiles={[
              { label: 'Visits recorded', value: info.counts.all.toLocaleString(), note: `Last ${info.keepDays} days` },
              { label: 'Ordered', value: info.counts.ordered.toLocaleString(), note: percent(info.counts.ordered) },
              { label: 'Left at checkout', value: info.counts.checkout.toLocaleString(), note: percent(info.counts.checkout) },
              { label: 'Average visit', value: clock(info.averageSeconds), note: 'Minutes and seconds' },
            ]}
          />
          <Card>
            <div className="flex flex-wrap items-center gap-2 border-b border-border px-3.5 py-3.5">
              <Tabs
                label="How the visit ended"
                value={result}
                onChange={(v) => filter('result', v === 'all' ? '' : v)}
                options={[
                  { value: 'all', label: 'All', count: info.counts.all },
                  { value: 'ordered', label: 'Ordered', count: info.counts.ordered },
                  { value: 'checkout', label: 'Left at checkout', count: info.counts.checkout, title: 'Opened checkout but didn’t order' },
                  { value: 'left', label: 'Left', count: info.counts.left, title: 'Never opened checkout' },
                ]}
              />
              <Select aria-label="Device" value={device} onChange={(e) => filter('device', e.target.value)} className="sm:ml-auto">
                <option value="">All devices</option>
                <option value="phone">Phones</option>
                <option value="tablet">Tablets</option>
                <option value="computer">Computers</option>
              </Select>
            </div>
            {!rows ? (
              <div className="p-4">
                <PageLoading />
              </div>
            ) : rows.length === 0 ? (
              <p className="px-4 py-12 text-center text-sm text-ink-secondary">No recordings match this filter.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm lg:min-w-[760px]">
                  <thead className="hidden md:table-header-group">
                    <tr className="border-b border-border text-xs font-medium text-ink-tertiary">
                      <th className="px-3 py-3 lg:px-4">Visit</th>
                      <th className="px-3 py-3 lg:px-4">Pages seen</th>
                      <th className="px-3 py-3 lg:px-4">Length</th>
                      <th className="px-3 py-3 lg:px-4">Clicks</th>
                      <th className="px-3 py-3 lg:px-4">Result</th>
                      <th className="px-3 py-3 lg:px-4" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr
                        key={r.id}
                        onClick={() => navigate(`/recordings/${r.id}`)}
                        className="flex cursor-pointer flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-border px-4 py-3.5 last:border-0 hover:bg-surface-hover md:table-row md:px-0 md:py-0"
                      >
                        <td className="min-w-0 grow md:px-3 md:py-3 lg:px-4">
                          <Link to={`/recordings/${r.id}`} onClick={(e) => e.stopPropagation()} className="flex items-center gap-3">
                            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-selected text-ink">
                              <Play size={14} fill="currentColor" aria-hidden />
                            </span>
                            <span className="min-w-0">
                              <span className="block font-medium text-ink">{relativeTime(r.startedAt)}</span>
                              <span className="block truncate text-xs text-ink-tertiary">
                                {DEVICE[r.device]} · {sourceName(r.source)}
                              </span>
                            </span>
                          </Link>
                        </td>
                        <td className="order-last w-full md:order-none md:w-auto md:px-3 md:py-3 lg:px-4">
                          <Journey recording={r} />
                        </td>
                        <td className="text-ink md:px-3 md:py-3 lg:px-4">{clock(r.seconds)}</td>
                        <td className="hidden text-ink-secondary md:table-cell md:px-3 md:py-3 lg:px-4">{r.clicks}</td>
                        <td className="md:px-3 md:py-3 lg:px-4">
                          <Badge dot tone={RESULT[r.result].tone}>
                            {RESULT[r.result].label}
                          </Badge>
                        </td>
                        <td className="hidden text-right md:table-cell md:px-3 md:py-3 lg:px-4">
                          <IconButton
                            aria-label="Delete recording"
                            onClick={(e) => {
                              e.stopPropagation();
                              void remove(r);
                            }}
                          >
                            <Trash2 size={14} />
                          </IconButton>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {hasNextPage ? (
              <div className="border-t border-border p-3 text-center">
                <Button onClick={() => void fetchNextPage()} disabled={isFetchingNextPage}>
                  Show older
                </Button>
              </div>
            ) : null}
          </Card>
        </>
      )}
    </div>
  );
}
