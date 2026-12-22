import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Download, Pause, Play, RotateCcw, Trash2 } from 'lucide-react';
import type { Replayer } from '@rrweb/replay';
import '@rrweb/replay/dist/style.css';
import { api } from '@/lib/api';
import { Badge, Button, Card, IconButton, PageLoading, Tabs } from '@/components/ui';
import { clock, DEVICE, RESULT, sourceName, useDeleteRecording, useRecording, visitedPages, type Recording } from './recordingData';
import { askToFilm, canSaveVideo, fitReplay, VideoFilming, type RecordedEvent } from './videoExport';

type Speed = '1' | '2' | '4' | '8';
type PlayerState = 'opening' | 'ready' | 'empty' | 'failed';

/** Plays one recording into the returned `stage` element. */
function usePlayer(id: string) {
  const stage = useRef<HTMLDivElement>(null);
  const player = useRef<Replayer | null>(null);
  const events = useRef<RecordedEvent[]>([]);
  const [state, setState] = useState<PlayerState>('opening');
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const [time, setTime] = useState(0);
  const [total, setTotal] = useState(0);
  const [startedAt, setStartedAt] = useState(0);
  const [speed, setSpeed] = useState<Speed>('1');
  const [skipPauses, setSkipPauses] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let observer: ResizeObserver | undefined;
    setState('opening');
    Promise.all([import('@rrweb/replay'), api.get(`/recordings/${id}/events`)])
      .then(([{ Replayer }, { data }]) => {
        const root = stage.current;
        if (cancelled || !root) return;
        // Type 2 is a full picture of a page; without one there's nothing to show.
        if (data.length < 2 || !data.some((e: { type: number }) => e.type === 2)) return setState('empty');
        events.current = data;
        const replay = new Replayer(data, { root, skipInactive: true, mouseTail: false, showWarning: false });
        player.current = replay;

        // The shopper's screen, shrunk to fit.
        const fit = fitReplay(replay, root);
        observer = new ResizeObserver(fit);
        observer.observe(root);
        replay.on('finish', () => {
          setPlaying(false);
          setEnded(true);
        });

        const meta = replay.getMetaData();
        setTotal(meta.totalTime);
        setStartedAt(meta.startTime);
        setState('ready');
        replay.play();
        setPlaying(true);
      })
      .catch(() => !cancelled && setState('failed'));
    return () => {
      cancelled = true;
      observer?.disconnect();
      player.current?.destroy();
      player.current = null;
    };
  }, [id]);

  useEffect(() => {
    if (!playing) return;
    const tick = setInterval(() => setTime(player.current?.getCurrentTime() ?? 0), 100);
    return () => clearInterval(tick);
  }, [playing]);

  useEffect(() => player.current?.setConfig({ speed: Number(speed), skipInactive: skipPauses }), [speed, skipPauses, state]);

  function seek(ms: number, play = playing) {
    const to = Math.min(Math.max(0, ms), total);
    setTime(to);
    setEnded(false);
    if (play) player.current?.play(to);
    else player.current?.pause(to);
    setPlaying(play);
  }
  function toggle() {
    if (ended) seek(0, true);
    else seek(player.current?.getCurrentTime() ?? 0, !playing);
  }

  return { stage, events, state, playing, ended, time: ended ? total : Math.min(Math.max(0, time), total), total, startedAt, speed, setSpeed, skipPauses, setSkipPauses, seek, toggle };
}

function Details({ recording }: { recording: Recording }) {
  const days = Math.max(1, Math.ceil((new Date(recording.expiresAt).getTime() - Date.now()) / 86_400_000));
  const rows = [
    ['Came from', sourceName(recording.source)],
    ['Device', DEVICE[recording.device]],
    ['Clicks', recording.clicks.toLocaleString()],
    ['Deletes itself', days === 1 ? 'Within a day' : `In ${days} days`],
  ];
  return (
    <dl className="space-y-2.5 px-[18px] py-4 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4">
          <dt className="text-ink-secondary">{label}</dt>
          <dd className="min-w-0 truncate text-right text-ink">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function RecordingPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { data: recording, isError } = useRecording(id);
  const remove = useDeleteRecording();
  const p = usePlayer(id);
  const toggle = useRef(p.toggle);
  toggle.current = p.toggle;
  const ready = p.state === 'ready';
  const [filming, setFilming] = useState<MediaStream | null>(null);

  async function saveVideo() {
    // Asked first, while the click still counts as the merchant's.
    const stream = await askToFilm();
    if (!stream) return;
    if (p.playing) p.toggle();
    setFilming(stream);
  }

  useEffect(() => {
    if (!ready) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== ' ' || (e.target as HTMLElement).closest('button, a, input, select, textarea')) return;
      e.preventDefault();
      toggle.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ready]);

  if (isError && !recording) {
    return (
      <div className="flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface px-6 text-center">
        <p className="text-sm font-medium text-ink">This recording is gone</p>
        <p className="mt-1 text-sm text-ink-secondary">Recordings delete themselves after 7 days.</p>
        <Link to="/recordings" className="mt-4 text-sm text-link hover:underline">
          Back to recordings
        </Link>
      </div>
    );
  }
  if (!recording) return <PageLoading />;

  const pages = visitedPages(recording).map((page) => ({ ...page, at: page.at - p.startedAt }));
  const current = pages.reduce((found, page, i) => (page.at <= p.time + 50 ? i : found), 0);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-2">
        <Link to="/recordings" aria-label="Back to recordings" className="rounded-md p-1.5 text-ink-secondary hover:bg-surface-hover hover:text-ink">
          <ArrowLeft size={18} />
        </Link>
        <h2 className="text-xl font-semibold tracking-tight text-ink">
          {new Date(recording.startedAt).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true })}
        </h2>
        <Badge dot tone={RESULT[recording.result].tone}>
          {RESULT[recording.result].label}
        </Badge>
        {canSaveVideo() ? (
          <Button size="sm" className="ml-auto" disabled={!ready || !!filming} onClick={() => void saveVideo()} title="Save this recording as a video file">
            <Download size={14} />
            Download video
          </Button>
        ) : null}
        <Button
          variant="danger"
          size="sm"
          className={canSaveVideo() ? '' : 'ml-auto'}
          onClick={() => {
            void remove(recording);
            navigate('/recordings');
          }}
        >
          <Trash2 size={14} />
          Delete
        </Button>
      </div>

      <div className="grid gap-3.5 lg:grid-cols-[minmax(0,1fr)_290px]">
        <Card className="overflow-hidden">
          {/* The shopper's own view of the store; it can be watched but not clicked. */}
          <div className="p-3.5">
            <div ref={p.stage} className="relative h-[46dvh] min-h-[300px] md:h-[64dvh] overflow-hidden [&_.replayer-wrapper]:overflow-hidden [&_.replayer-wrapper]:bg-photo [&_iframe]:border-0">
              {ready ? null : (
                <div className="absolute inset-0 flex items-center justify-center text-sm text-ink-secondary">
                  {p.state === 'empty'
                    ? 'This shopper left before their screen could be recorded.'
                    : p.state === 'failed'
                      ? 'Couldn’t open this recording. Reload the page to try again.'
                      : null}
                </div>
              )}
            </div>
          </div>
          <div className="border-t border-border px-3.5 py-3">
            <input
              type="range"
              aria-label="Position in the recording"
              aria-valuetext={`${clock(p.time / 1000)} of ${clock(p.total / 1000)}`}
              min={0}
              max={Math.max(1, p.total)}
              step={100}
              value={p.time}
              disabled={!ready}
              onChange={(e) => p.seek(Number(e.target.value))}
              className="block h-6 w-full cursor-pointer accent-accent"
            />
            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2.5">
              <div className="flex items-center gap-3">
                <IconButton aria-label={p.ended ? 'Play again' : p.playing ? 'Pause' : 'Play'} disabled={!ready} onClick={p.toggle} className="h-10 w-10 bg-surface-selected text-ink">
                  {p.ended ? <RotateCcw size={17} /> : p.playing ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
                </IconButton>
                <span className="text-sm tabular-nums text-ink">
                  {clock(p.time / 1000)} <span className="text-ink-tertiary">/ {clock((ready ? p.total : recording.seconds * 1000) / 1000)}</span>
                </span>
              </div>
              <Tabs
                label="Speed"
                value={p.speed}
                onChange={p.setSpeed}
                className="sm:ml-auto"
                options={[
                  { value: '1', label: '1×' },
                  { value: '2', label: '2×' },
                  { value: '4', label: '4×' },
                  { value: '8', label: '8×' },
                ]}
              />
              <label className="flex min-h-[34px] cursor-pointer items-center gap-2 text-sm text-ink">
                <input type="checkbox" checked={p.skipPauses} onChange={(e) => p.setSkipPauses(e.target.checked)} className="accent-accent" />
                Skip pauses
              </label>
            </div>
          </div>
        </Card>

        <div className="space-y-3.5">
          <Card>
            <Details recording={recording} />
          </Card>
          <Card>
            <h3 className="px-[18px] pt-4 text-sm font-semibold text-ink">Pages seen</h3>
            <ol className="max-h-[42dvh] overflow-y-auto p-2">
              {pages.map((page, i) => (
                <li key={i}>
                  <button
                    type="button"
                    disabled={!ready}
                    aria-current={ready && i === current ? 'step' : undefined}
                    onClick={() => p.seek(page.at, true)}
                    className={`flex min-h-[38px] w-full items-center gap-3 rounded-md px-2.5 text-left text-sm hover:bg-surface-hover ${ready && i === current ? 'bg-surface-selected text-ink' : 'text-ink-secondary'}`}
                  >
                    <span className="min-w-0 flex-1 truncate">{page.label}</span>
                    {ready ? <span className="text-xs tabular-nums text-ink-tertiary">{clock(page.at / 1000)}</span> : null}
                  </button>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>
      {filming ? (
        <VideoFilming
          events={p.events.current}
          stream={filming}
          speed={Number(p.speed)}
          skipPauses={p.skipPauses}
          name={`recording-${new Date(recording.startedAt).toISOString().slice(0, 16).replace(/[T:]/g, '-')}`}
          onDone={() => setFilming(null)}
        />
      ) : null}
    </div>
  );
}
