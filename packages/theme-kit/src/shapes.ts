import type { CSSProperties } from 'react';

/**
 * Mask shapes for collection/category tiles. Radius-based shapes honour the
 * merchant's corner radius; polygon shapes are clip-paths (fixed geometry).
 */
export type CardShape =
  | 'rectangle'
  | 'circle'
  | 'pill'
  | 'arch'
  | 'leaf'
  | 'blob'
  | 'hexagon'
  | 'octagon'
  | 'diamond';

export const CARD_SHAPE_OPTIONS: { label: string; value: CardShape }[] = [
  { label: 'Rectangle', value: 'rectangle' },
  { label: 'Circle', value: 'circle' },
  { label: 'Pill', value: 'pill' },
  { label: 'Arch', value: 'arch' },
  { label: 'Leaf', value: 'leaf' },
  { label: 'Blob', value: 'blob' },
  { label: 'Hexagon', value: 'hexagon' },
  { label: 'Octagon', value: 'octagon' },
  { label: 'Diamond', value: 'diamond' },
];

const CLIP_PATHS: Partial<Record<CardShape, string>> = {
  hexagon: 'polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)',
  octagon: 'polygon(29% 0, 71% 0, 100% 29%, 100% 71%, 71% 100%, 29% 100%, 0 71%, 0 29%)',
  diamond: 'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)',
};

/** Shapes whose corner radius setting has an effect. */
export function shapeUsesRadius(shape: CardShape): boolean {
  return shape === 'rectangle' || shape === 'arch' || shape === 'leaf';
}

/** Geometric shapes that are always drawn 1:1 (a circle is never an oval). */
export const SQUARE_ONLY_SHAPES: CardShape[] = ['circle', 'hexagon', 'octagon', 'diamond'];

/** Aspect ratio used when the merchant leaves it on "Auto". */
export function shapeDefaultAspect(shape: CardShape): string {
  if (SQUARE_ONLY_SHAPES.includes(shape) || shape === 'blob') return '1 / 1';
  if (shape === 'arch' || shape === 'pill') return '3 / 4';
  return '4 / 5';
}

/**
 * Inline style that masks an element into `shape`. `aspect` is the box's
 * width ÷ height — the arch needs it to keep a true semicircle on top while
 * still honouring the bottom corner radius.
 */
export function cardShapeStyle(shape: CardShape, radius = 12, aspect = 1): CSSProperties {
  const r = Math.max(0, radius);
  switch (shape) {
    case 'circle':
      return { borderRadius: '50%' };
    case 'pill':
      return { borderRadius: '9999px' };
    case 'arch':
      // A huge px radius would make CSS scale every corner down (zeroing the
      // bottom ones), so give the top an exact half-width ellipse instead.
      return { borderRadius: `50% 50% ${r}px ${r}px / ${(50 * aspect).toFixed(2)}% ${(50 * aspect).toFixed(2)}% ${r}px ${r}px` };
    case 'leaf':
      return { borderRadius: `${Math.max(r * 4, 32)}px 0` };
    case 'blob':
      return { borderRadius: '62% 38% 46% 54% / 58% 44% 56% 42%' };
    case 'hexagon':
    case 'octagon':
    case 'diamond':
      return { clipPath: CLIP_PATHS[shape] };
    default:
      return { borderRadius: `${r}px` };
  }
}
