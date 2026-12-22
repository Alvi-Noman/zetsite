import { useEffect, useRef, useState } from 'react';
import type { Replayer } from '@rrweb/replay';
import { Button } from '@/components/ui';
import { showToast } from '@/lib/toast';
import { clock } from './recordingData';

// A recording is the store's page events, not a video. To save one as a
// video, the replay is played once full-window while the browser films this
// tab (screen capture, cropped to the replay where the browser can), and the
// film is saved as a file. Nothing goes to the server.

/** Not in TypeScript's DOM types yet (Chrome and Edge). */
declare global {
  interface Window {
    CropTarget?: { fromElement(el: Element): Promise<unknown> };
  }
}

/** One recorded page event, as the player takes them. */
export type RecordedEvent = ConstructorParameters<typeof Replayer>[0][number];

export const canSaveVideo = () => typeof MediaRecorder !== 'undefined' && !!navigator.mediaDevices?.getDisplayMedia;

/** Asks to film this tab. Must run straight from a click. Resolves to null when the merchant says no. */
export async function askToFilm(): Promise<MediaStream | null> {
  try {
    return await navigator.mediaDevices.getDisplayMedia({
      video: { frameRate: 30 },
      audio: false,
      // Chrome and Edge: offer this tab first, and don't let the merchant switch away mid-film.
      preferCurrentTab: true,
      selfBrowserSurface: 'include',
      surfaceSwitching: 'exclude',
    } as DisplayMediaStreamOptions);
  } catch {
    return null;
  }
}

/** Shrinks the shopper's screen to fit `root`, centred. Returns a function that refits. */
export function fitReplay(replay: Replayer, root: HTMLElement) {
  let screen = { width: 0, height: 0 };
  const fit = () => {
    if (!screen.width || !screen.height) return;
    const scale = Math.min(root.clientWidth / screen.width, root.clientHeight / screen.height, 1);
    const { style } = replay.wrapper;
    style.position = 'absolute';
    style.left = '50%';
    style.top = '50%';
    style.width = `${screen.width}px`;
    style.height = `${screen.height}px`;
    style.transform = `translate(-50%, -50%) scale(${scale})`;
  };
  replay.on('resize', (size) => {
    screen = size as typeof screen;
    fit();
  });
  return fit;
}

const FORMATS = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${name}.${blob.type.startsWith('video/mp4') ? 'mp4' : 'webm'}`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * Plays the recording once over the whole window while `stream` films it.
 * Calls `onDone` when the file is saved or the filming stops.
 */
export function VideoFilming({
  events,
  stream,
  speed,
  skipPauses,
  name,
  onDone,
}: {
  events: RecordedEvent[];
  stream: MediaStream;
  speed: number;
  skipPauses: boolean;
  name: string;
  onDone: () => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState({ time: 0, total: 0 });
  const stopRef = useRef<(keep: boolean) => void>(() => {});
  const done = useRef(onDone);
  done.current = onDone;

  useEffect(() => {
    const root = stage.current;
    if (!root) return;
    let cancelled = false;
    let recorder: MediaRecorder | null = null;
    let replay: Replayer | null = null;
    let tick: ReturnType<typeof setInterval> | undefined;
    const chunks: Blob[] = [];
    let keep = false;

    const finish = (save_: boolean) => {
      if (cancelled) return;
      cancelled = true;
      keep = save_;
      clearInterval(tick);
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      else {
        stream.getTracks().forEach((t) => t.stop());
        done.current();
      }
    };
    stopRef.current = finish;
    const [track] = stream.getVideoTracks();
    // The merchant pressed the browser's own "Stop sharing".
    track?.addEventListener('ended', () => finish(true));

    void (async () => {
      const { Replayer: Player } = await import('@rrweb/replay');
      if (cancelled) return;
      replay = new Player(events, { root, skipInactive: skipPauses, speed, mouseTail: false, showWarning: false });
      const fit = fitReplay(replay, root);
      const observer = new ResizeObserver(fit);
      observer.observe(root);
      replay.pause(0);
      const total = replay.getMetaData().totalTime;
      setProgress({ time: 0, total });

      // Only the replay in the film, where the browser can crop to it.
      if (window.CropTarget && track && 'cropTo' in track) {
        try {
          const target = await window.CropTarget.fromElement(root);
          await (track as MediaStreamTrack & { cropTo(t: unknown): Promise<void> }).cropTo(target);
        } catch {
          // The whole tab, then; the replay fills it.
        }
      }
      if (cancelled) return;
      const mimeType = FORMATS.find((f) => MediaRecorder.isTypeSupported(f)) ?? '';
      recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 5_000_000 });
      recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
      recorder.onstop = () => {
        observer.disconnect();
        stream.getTracks().forEach((t) => t.stop());
        if (keep && chunks.length) {
          save(new Blob(chunks, { type: recorder?.mimeType || 'video/webm' }), name);
          showToast({ message: 'Video saved to your downloads.' });
        }
        done.current();
      };
      recorder.start(1000);
      // A moment on the first frame, so the video doesn't start mid-click.
      await new Promise((r) => setTimeout(r, 600));
      if (cancelled) return;
      replay.on('finish', () => setTimeout(() => finish(true), 800));
      replay.play(0);
      tick = setInterval(() => setProgress({ time: replay?.getCurrentTime() ?? 0, total }), 250);
    })().catch(() => {
      showToast({ message: 'Couldn’t make the video. Try again in Chrome or Edge.', tone: 'danger' });
      finish(false);
    });

    return () => {
      if (!cancelled) finish(false);
      replay?.destroy();
    };
    // Starts once; the settings are fixed for this film.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-canvas">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-surface px-4 py-2.5">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-danger" aria-hidden />
        <span className="text-sm font-medium text-ink">Making the video</span>
        <span className="text-sm tabular-nums text-ink-secondary">
          {clock(progress.time / 1000)} / {clock(progress.total / 1000)}
        </span>
        <span className="text-xs text-ink-tertiary">Keep this tab open until it’s done.</span>
        <div className="ml-auto flex gap-2">
          <Button size="sm" onClick={() => stopRef.current(false)}>
            Cancel
          </Button>
          <Button size="sm" variant="primary" onClick={() => stopRef.current(true)}>
            Stop and save
          </Button>
        </div>
      </div>
      <div ref={stage} className="relative min-h-0 flex-1 overflow-hidden bg-photo [&_.replayer-wrapper]:overflow-hidden [&_iframe]:border-0" />
    </div>
  );
}
