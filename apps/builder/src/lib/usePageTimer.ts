import { useEffect, useLayoutEffect, useState } from 'react';
import { pageLabel } from '@/lib/nav';

const GIVE_UP_MS = 15_000;
let lastInput = 0;

/**
 * Times each page from the click (or key press) that asked for it until its
 * content is painted, network included: it waits while anything marked
 * `data-loading` is on screen. Returns null until the first page change.
 */
export function usePageTimer(path: string): { label: string; ms: number } | null {
  const [result, setResult] = useState<{ label: string; ms: number } | null>(null);

  useEffect(() => {
    const note = (e: Event) => {
      lastInput = e.timeStamp;
    };
    window.addEventListener('click', note, true);
    window.addEventListener('keydown', note, true);
    return () => {
      window.removeEventListener('click', note, true);
      window.removeEventListener('keydown', note, true);
    };
  }, []);

  useLayoutEffect(() => {
    // No recent input means a reload or redirect, which has no click to time from.
    const start = lastInput;
    if (!start || performance.now() - start > 1000) return;
    let frame = 0;
    const check = () => {
      const elapsed = performance.now() - start;
      if (elapsed > GIVE_UP_MS) return;
      if (document.querySelector('main [data-loading]')) frame = requestAnimationFrame(check);
      else setResult({ label: pageLabel(path), ms: Math.max(1, Math.round(elapsed)) });
    };
    // The second frame starts once the first has been painted.
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(check);
    });
    return () => cancelAnimationFrame(frame);
  }, [path]);

  return result;
}
