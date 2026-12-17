import { useRef, useState } from 'react';
import { Copy, ImageOff, Images, Upload } from 'lucide-react';
import DropArea from '@/components/media/DropArea';
import MediaPicker from '@/components/media/MediaPicker';
import { Button, IconButton } from '@/components/ui';
import { ACCEPT_IMAGES } from '@/lib/media';
import { copyText } from './CodeInput';
import type { PagePicture } from './parse';

const fileName = (url: string) => decodeURIComponent(url.split(/[?#]/)[0].split('/').pop() ?? '') || 'Picture';

/**
 * Every picture on the imported page, so one can be changed without finding
 * it in the preview, and missing ones can be added together.
 */
export default function PicturesPanel({
  pictures,
  adding,
  onShow,
  onReplace,
  onAddMissing,
}: {
  pictures: PagePicture[];
  /** Upload progress while missing pictures are being added. */
  adding: { done: number; total: number } | null;
  onShow: (picture: PagePicture) => void;
  onReplace: (picture: PagePicture, url: string) => void;
  onAddMissing: (files: File[]) => void;
}) {
  const [picking, setPicking] = useState<PagePicture | null>(null);
  const input = useRef<HTMLInputElement>(null);
  if (!pictures.length) return null;
  const missing = pictures.filter((p) => p.missing).length;

  return (
    <section>
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
        <Images size={15} aria-hidden />
        Pictures
        <span className="font-normal text-ink-tertiary">{pictures.length}</span>
      </h3>

      {missing ? (
        <DropArea onFiles={(files) => !adding && onAddMissing(files)} className="mb-3 rounded-md border border-dashed border-border p-3">
          <p className="text-sm text-ink">
            {missing === 1 ? '1 picture is missing.' : `${missing} pictures are missing.`} Drop them here, or
          </p>
          {adding ? (
            <p role="status" className="mt-2 text-xs text-ink-secondary">
              Adding {adding.done + 1} of {adding.total}
            </p>
          ) : (
            <Button size="sm" className="mt-2" onClick={() => input.current?.click()}>
              <Upload size={14} aria-hidden />
              Choose files
            </Button>
          )}
          <p className="mt-2 text-xs text-ink-tertiary">A file named like a missing one (ai-1.jpg) goes in its place. The rest fill the empty ones from the top.</p>
          <input
            ref={input}
            type="file"
            accept={ACCEPT_IMAGES}
            multiple
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              e.target.value = '';
              if (files.length) onAddMissing(files);
            }}
          />
        </DropArea>
      ) : null}

      <ul className="space-y-1.5">
        {pictures.map((p) => (
          <li key={p.key} className="flex items-start gap-2.5 rounded-md border border-border p-2">
            <button
              type="button"
              onClick={() => onShow(p)}
              disabled={!p.id}
              title={p.id ? 'Show it on the page' : undefined}
              className="h-12 w-12 shrink-0 overflow-hidden rounded bg-surface-secondary disabled:cursor-default"
            >
              {p.missing ? (
                <span className="flex h-full w-full items-center justify-center text-warning">
                  <ImageOff size={18} aria-hidden />
                </span>
              ) : (
                <img src={p.url} alt="" loading="lazy" className="h-full w-full bg-photo object-cover" />
              )}
            </button>
            <div className="min-w-0 flex-1">
              <p className={p.missing ? 'truncate text-xs font-medium text-warning' : 'truncate text-xs font-medium text-ink'}>
                {p.missing ? `Missing: ${fileName(p.url)}` : p.alt || (p.where === 'img' ? 'Picture' : 'Background')}
              </p>
              {p.where !== 'img' && (p.missing || p.alt) ? <p className="text-xs text-ink-tertiary">Background</p> : null}
              {p.describe ? <p className="mt-0.5 line-clamp-3 text-xs text-ink-secondary">{p.describe}</p> : null}
            </div>
            <div className="flex shrink-0 items-center gap-1">
              {p.describe ? (
                <IconButton aria-label="Copy description" title="Copy the description, to make this picture with an image AI" onClick={() => void copyText(p.describe, 'Description copied')}>
                  <Copy size={15} />
                </IconButton>
              ) : null}
              <Button size="sm" onClick={() => setPicking(p)}>
                {p.missing ? 'Add' : 'Replace'}
              </Button>
            </div>
          </li>
        ))}
      </ul>

      {picking ? (
        <MediaPicker
          imagesOnly
          onChoose={(items) => items[0] && onReplace(picking, items[0].url)}
          onClose={() => setPicking(null)}
        />
      ) : null}
    </section>
  );
}
