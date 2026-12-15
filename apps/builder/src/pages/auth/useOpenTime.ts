import { useEffect, useState } from 'react';
import { watchOpenTime } from '@zetsite/design-system/speed-track';

/** Seconds this visit's first page took to show, or null if it wasn't fast or can't be known. */
export function useOpenTime(): number | null {
  const [seconds, setSeconds] = useState<number | null>(null);
  useEffect(() => watchOpenTime(setSeconds), []);
  return seconds;
}
