import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui';

// The admin downloads every page soon after it opens, so a tab left open keeps
// running the version it started with, even after a new one is released
// (a merchant copied an old landing page prompt that way). This notices a new
// release and offers a reload; it never reloads by itself, since that could
// cut off a save in progress.

const SCRIPT = /\/assets\/index-[\w-]+\.js/;
const EVERY = 5 * 60 * 1000;

const running = () => document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/index-"]')?.getAttribute('src')?.match(SCRIPT)?.[0];

async function released(): Promise<string | undefined> {
  const res = await fetch('/', { cache: 'no-store', credentials: 'same-origin' });
  return res.ok ? (await res.text()).match(SCRIPT)?.[0] : undefined;
}

export default function UpdateNotice() {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const mine = running();
    // Development serves source files; there is nothing to compare.
    if (!mine) return;
    let last = Date.now();
    let stop = false;
    const check = async () => {
      if (stop || document.visibilityState !== 'visible') return;
      last = Date.now();
      const latest = await released().catch(() => undefined);
      if (!stop && latest && latest !== mine) {
        stop = true;
        setReady(true);
      }
    };
    const timer = setInterval(() => void check(), EVERY);
    // Coming back to the tab is when an old version is most likely.
    const back = () => Date.now() - last > 60_000 && void check();
    document.addEventListener('visibilitychange', back);
    window.addEventListener('focus', back);
    return () => {
      stop = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('focus', back);
    };
  }, []);

  if (!ready) return null;
  return (
    <div role="status" className="fixed bottom-4 left-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-lg border border-border bg-surface px-4 py-3 text-sm text-ink">
      <span>A new version of zetsite is ready.</span>
      <Button size="sm" onClick={() => window.location.reload()}>
        <RefreshCw size={14} aria-hidden />
        Reload
      </Button>
    </div>
  );
}
