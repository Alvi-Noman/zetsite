import { useDeferredValue, useRef, useState, type ReactNode } from 'react';
import { Search, Upload } from 'lucide-react';
import { Button, Input, PageLoading, Tabs } from '@/components/ui';
import { ACCEPT_ALL, ACCEPT_IMAGES, useMedia, usePasteUpload, useUploader, type MediaItem, type MediaType } from '@/lib/media';
import DropArea from './DropArea';
import MediaGrid from './MediaGrid';

/**
 * The store's files: search, filter, upload by button, drop or paste, and pick.
 * Used by the Files page and by MediaPicker.
 */
export default function MediaLibrary({
  imagesOnly = false,
  onPick,
  onUploaded,
  selected,
  footer,
}: {
  imagesOnly?: boolean;
  onPick: (item: MediaItem) => void;
  onUploaded?: (item: MediaItem, batchSize: number) => void;
  selected?: string[];
  footer?: ReactNode;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState('');
  const [type, setType] = useState<MediaType | 'all'>(imagesOnly ? 'image' : 'all');
  const term = useDeferredValue(search.trim());
  const { data, isError, hasNextPage, fetchNextPage, isFetchingNextPage } = useMedia(term, type);
  const { uploads, upload, dismiss } = useUploader();

  function addFiles(files: File[]) {
    void upload(files, (item) => onUploaded?.(item, files.length));
  }
  usePasteUpload(addFiles);

  const files = data?.pages.flatMap((p) => p.files) ?? [];
  const counts = data?.pages[0].counts;
  const empty = data && !files.length && !uploads.length;
  const what = imagesOnly ? 'pictures' : 'files';

  return (
    <DropArea onFiles={addFiles}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[180px] flex-1">
          <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-tertiary" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${what} by name`}
            aria-label={`Search ${what}`}
            className="min-h-[40px] pl-9"
          />
        </div>
        {imagesOnly ? null : (
          <Tabs
            label="Kind of file"
            value={type}
            onChange={setType}
            className="order-last sm:order-none"
            options={[
              { value: 'all', label: 'All', count: counts?.all },
              { value: 'image', label: 'Pictures', count: counts?.image },
              { value: 'video', label: 'Videos', count: counts?.video },
              { value: '3d', label: '3D', count: counts?.['3d'] },
            ]}
          />
        )}
        <Button variant="primary" onClick={() => inputRef.current?.click()}>
          <Upload size={15} aria-hidden />
          Upload
        </Button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={imagesOnly ? ACCEPT_IMAGES : ACCEPT_ALL}
          className="hidden"
          onChange={(e) => {
            addFiles(Array.from(e.target.files ?? []));
            // So the same file can be picked again after a failure.
            e.target.value = '';
          }}
        />
      </div>

      {!data && isError ? (
        <p className="py-10 text-center text-sm text-danger">Couldn’t get your files. Reload the page to try again.</p>
      ) : !data && !uploads.length ? (
        <PageLoading />
      ) : empty ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed border-border px-6 text-center">
          <p className="text-sm font-medium text-ink">{term ? `No ${what} called “${term}”` : `No ${what} yet`}</p>
          <p className="mt-1 max-w-sm text-sm text-ink-secondary">
            {term ? 'Try another word, or upload it.' : 'Drop them here, paste them, or press Upload. You can pick several at once.'}
          </p>
        </div>
      ) : (
        <MediaGrid files={files} uploads={uploads} onDismissUpload={dismiss} onPick={onPick} selected={selected} />
      )}

      {hasNextPage ? (
        <div className="pt-4 text-center">
          <Button onClick={() => void fetchNextPage()} disabled={isFetchingNextPage}>
            Show older
          </Button>
        </div>
      ) : null}
      {footer}
    </DropArea>
  );
}
