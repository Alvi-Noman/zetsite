import { useEffect, useState, type CSSProperties } from 'react';
import { ResponsiveImage } from './ResponsiveImage.js';

interface CoverImageProps {
  src: string | undefined;
  /** Shown instead of `src` on phones. */
  mobileSrc?: string;
  /** CSS gradient laid over the photo. */
  overlay?: string;
  /** The page's main photo: fetched first, at high priority. */
  priority?: boolean;
  /** Fetch now, quietly, even when out of view (slides waiting their turn). */
  eager?: boolean;
  sizes?: string;
  style?: CSSProperties;
}

/**
 * `sizes` for a photo that covers a box. A landscape photo covering a tall
 * phone-sized box is scaled up well past the screen's width, so it needs more
 * pixels than the width suggests; a photo already cut to portrait doesn't.
 */
function coverSizes(src: string): string {
  const w = Number(src.match(/[?&]w=(\d+)/)?.[1]);
  const h = Number(src.match(/[?&]h=(\d+)/)?.[1]);
  return w && h >= w ? '100vw' : '(max-width: 640px) 160vw, 100vw';
}

/**
 * A photo filling its (positioned) parent, for use behind text. A real <img>
 * rather than a CSS background, so phones get a phone-sized file and the
 * browser can find and prioritise it before any styles or scripts run.
 */
export function CoverImage({ src, mobileSrc, overlay, priority = false, eager = false, sizes, style }: CoverImageProps) {
  const layer = (url: string, visibility: string) => (
    <div className={`absolute inset-0 ${visibility}`} style={style}>
      <ResponsiveImage
        src={url}
        alt=""
        draggable={false}
        sizes={sizes ?? coverSizes(url)}
        priority={priority}
        className="absolute inset-0 h-full w-full object-cover"
        // With a phone-only photo one of the two is hidden: lazy images that
        // aren't displayed are never downloaded.
        {...(mobileSrc && src ? { loading: 'lazy' as const } : eager && !priority ? { loading: 'eager' as const, fetchPriority: 'low' as const } : {})}
      />
      {overlay ? <div className="absolute inset-0" style={{ backgroundImage: overlay }} /> : null}
    </div>
  );
  return (
    <>
      {src ? layer(src, mobileSrc ? 'hidden md:block' : '') : null}
      {mobileSrc ? layer(mobileSrc, 'md:hidden') : null}
    </>
  );
}

const OTHER_SLIDES_AFTER_MS = 2000;

/**
 * Which slides of a slideshow should have their photo in the page. Only the
 * visible one at first, so hidden slides don't compete with it for a phone's
 * connection; the rest follow shortly after, before the first rotation.
 */
export function useSlidePhotos(index: number): (slide: number) => boolean {
  const [all, setAll] = useState(false);
  useEffect(() => {
    if (all) return;
    if (index !== 0) return setAll(true);
    const timer = setTimeout(() => setAll(true), OTHER_SLIDES_AFTER_MS);
    return () => clearTimeout(timer);
  }, [index, all]);
  return (slide) => all || slide === 0 || slide === index;
}
