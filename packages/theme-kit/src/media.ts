export interface ImageVariants {
  thumbnail?: string;
  medium?: string;
  large?: string;
  avif?: {
    thumbnail?: string;
    medium?: string;
    large?: string;
  };
}

const MD_WEBP = /-md\.webp$/;

// Upload URLs are content-hashed and follow a fixed naming convention
// (uploadRoutes.ts's processImage: {hash}-thumb/md/lg.webp + {hash}-thumb/md/lg.avif).
// Only the flat medium WebP URL is ever persisted into section/block settings,
// so the sibling variant URLs are derived here rather than stored — no
// backend or schema change needed. Legacy/external URLs that don't match the
// convention fall back to undefined so callers can render a plain <img>.
export function deriveImageVariants(url: string | undefined): ImageVariants | undefined {
  if (!url || !MD_WEBP.test(url)) return undefined;
  const base = url.replace(MD_WEBP, '');
  return {
    thumbnail: `${base}-thumb.webp`,
    medium: url,
    large: `${base}-lg.webp`,
    avif: {
      thumbnail: `${base}-thumb.avif`,
      medium: `${base}-md.avif`,
      large: `${base}-lg.avif`,
    },
  };
}

/** Widths offered for resizable external images (phone 1x/2x, tablet, desktop). */
export const EXTERNAL_IMAGE_WIDTHS = [480, 828, 1200, 1600];

/**
 * srcset for external images hosted on a CDN that resizes on the fly
 * (Unsplash/imgix-style `w=` + `auto=format`), so a phone gets an ~828px
 * AVIF/WebP instead of the 1200px+ original. Undefined for any other host.
 * apps/storefront/index.html's boot script mirrors this exactly to preload
 * the hero image; keep the two in step.
 */
export function externalImageSrcSet(url: string | undefined): string | undefined {
  if (!url || !/^https:\/\/images\.unsplash\.com\//.test(url)) return undefined;
  try {
    const original = new URL(url).searchParams;
    const ratio = Number(original.get('h')) / Number(original.get('w'));
    return EXTERNAL_IMAGE_WIDTHS.map((w) => {
      const u = new URL(url);
      // Keep a cropped photo's shape at every width.
      if (ratio) u.searchParams.set('h', String(Math.round(w * ratio)));
      u.searchParams.set('w', String(w));
      u.searchParams.set('q', '75');
      u.searchParams.set('auto', 'format');
      if (!ratio) u.searchParams.set('fit', 'max');
      return `${u.toString()} ${w}w`;
    }).join(', ');
  } catch {
    return undefined;
  }
}
