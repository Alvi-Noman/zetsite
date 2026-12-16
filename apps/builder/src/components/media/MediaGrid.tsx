import clsx from 'clsx';
import { Box, Check, FileVideo, X } from 'lucide-react';
import { IconButton, ResponsiveImage } from '@/components/ui';
import type { MediaItem, UploadInProgress } from '@/lib/media';

export function MediaThumb({ item, sizes = '200px' }: { item: MediaItem; sizes?: string }) {
  if (item.type === 'image') return <ResponsiveImage variants={item.variants} fallbackSrc={item.url} alt={item.name} sizes={sizes} />;
  return (
    <span className="flex h-full w-full items-center justify-center text-ink-tertiary">
      {item.type === 'video' ? <FileVideo size={28} aria-label="Video" /> : <Box size={28} aria-label="3D model" />}
    </span>
  );
}

function UploadTile({ upload, onDismiss }: { upload: UploadInProgress; onDismiss: () => void }) {
  return (
    <li className="min-w-0">
      <div
        className={clsx(
          'relative flex aspect-square flex-col justify-end overflow-hidden rounded-md border bg-surface-secondary p-2.5 text-xs',
          upload.error ? 'border-danger' : 'border-border',
        )}
      >
        {upload.error ? (
          <>
            <IconButton aria-label={`Dismiss ${upload.name}`} onClick={onDismiss} className="absolute right-1 top-1">
              <X size={14} />
            </IconButton>
            <p role="alert" className="line-clamp-5 text-danger">
              {upload.error}
            </p>
          </>
        ) : (
          <>
            <p className="mb-1.5 text-ink-secondary">{upload.percent < 100 ? `${upload.percent}%` : 'Making it fast'}</p>
            <div className="h-1 overflow-hidden rounded-full bg-surface-selected">
              <div className="h-full bg-accent" style={{ width: `${upload.percent}%` }} />
            </div>
          </>
        )}
      </div>
      <p className="mt-1.5 truncate text-xs text-ink-secondary">{upload.name}</p>
    </li>
  );
}

/** The library as square tiles, with uploads in progress first. */
export default function MediaGrid({
  files,
  uploads,
  onDismissUpload,
  onPick,
  selected,
}: {
  files: MediaItem[];
  uploads: UploadInProgress[];
  onDismissUpload: (key: string) => void;
  onPick: (item: MediaItem) => void;
  /** Ids of ticked files, when several can be chosen. */
  selected?: string[];
}) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-3 sm:grid-cols-[repeat(auto-fill,minmax(144px,1fr))]">
      {uploads.map((u) => (
        <UploadTile key={u.key} upload={u} onDismiss={() => onDismissUpload(u.key)} />
      ))}
      {files.map((item) => {
        const ticked = selected?.includes(item.id);
        return (
          <li key={item.id} className="min-w-0">
            <button
              type="button"
              onClick={() => onPick(item)}
              aria-pressed={selected ? ticked : undefined}
              title={item.name}
              className="group block w-full text-left focus:outline-none"
            >
              <span
                className={clsx(
                  'relative block aspect-square overflow-hidden rounded-md border bg-surface-secondary group-focus-visible:shadow-focus',
                  ticked ? 'border-link' : 'border-border group-hover:border-border-strong group-focus-visible:border-link',
                )}
              >
                <MediaThumb item={item} />
                {ticked ? (
                  <span className="absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-accent text-accent-ink">
                    <Check size={14} strokeWidth={3} aria-hidden />
                  </span>
                ) : null}
              </span>
              <span className="mt-1.5 block truncate text-xs text-ink-secondary group-hover:text-ink">{item.name}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
