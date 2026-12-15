import clsx from 'clsx';

const TONES = ['bg-link-subtle text-link', 'bg-info-subtle text-info', 'bg-success-subtle text-success', 'bg-warning-subtle text-warning'];

/** First letter of each of the first and last words — whole graphemes, so a Bangla letter keeps its vowel sign. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  const first = (word: string) => {
    const seg = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
    return seg ? (seg.segment(word)[Symbol.iterator]().next().value?.segment ?? '') : Array.from(word)[0];
  };
  // Latin initials read as two letters; a Bangla name shows just its first letter.
  if (!/^[\x00-\x7F]/.test(parts[0])) return first(parts[0]);
  return (first(parts[0]) + (parts.length > 1 ? first(parts[parts.length - 1]) : '')).toUpperCase();
}

/** Initials in a circle; the same name always gets the same colour. */
export default function Avatar({ name, className }: { name: string; className?: string }) {
  const tone = TONES[Array.from(name).reduce((sum, ch) => sum + (ch.codePointAt(0) ?? 0), 0) % TONES.length];
  return (
    <span aria-hidden className={clsx('flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold', tone, className)}>
      {initials(name)}
    </span>
  );
}
