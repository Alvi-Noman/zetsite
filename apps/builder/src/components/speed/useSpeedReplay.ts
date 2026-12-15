import { useEffect, useRef } from 'react';
import { createSpeedTrack, SPEED_LIMIT, trackScale } from '@zetsite/design-system/speed-track';

/**
 * The speed track as a hook. Plays when `open` is first known and on
 * `replay()`. `bandRef` goes on a positioned element that holds both the canvas
 * and the lane.
 */
export function useSpeedReplay(open: number | null) {
  const bandRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const laneRef = useRef<HTMLDivElement>(null);
  const numberRef = useRef<HTMLDivElement>(null);
  const digitsRef = useRef<HTMLSpanElement>(null);
  const replayRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!bandRef.current || !canvasRef.current || !laneRef.current) return;
    const track = createSpeedTrack({
      band: bandRef.current,
      canvas: canvasRef.current,
      lane: laneRef.current,
      open,
      digits: digitsRef.current,
      number: numberRef.current,
    });
    replayRef.current = track.replay;
    return track.destroy;
  }, [open]);

  return {
    bandRef,
    canvasRef,
    laneRef,
    numberRef,
    digitsRef,
    replay: () => replayRef.current(),
    slow: open !== null && open > SPEED_LIMIT,
    scale: trackScale(open),
  };
}
