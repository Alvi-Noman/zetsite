import { useCallback, useRef, useState } from 'react';
import { Images, Upload, X } from 'lucide-react';
import DropArea from '@/components/media/DropArea';
import MediaPicker from '@/components/media/MediaPicker';
import { Button } from '@/components/ui';
import { ACCEPT_IMAGES, useUploader } from '@/lib/media';

/**
 * One picture: upload it, drop it on, or choose it from the store's files.
 * An upload can finish after other settings have changed, so `onChange` must
 * change only this setting and not write back a copy of the others.
 */
export default function ImageField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [picking, setPicking] = useState(false);
  const { uploads, upload, uploading } = useUploader();
  const closePicker = useCallback(() => setPicking(false), []);
  const current = uploads[uploads.length - 1];

  function uploadOne(files: File[]) {
    if (files[0] && !uploading) void upload([files[0]], (item) => onChange(item.url));
  }

  return (
    <DropArea onFiles={uploadOne}>
      <span className="mb-1 block text-xs font-medium text-ink-secondary">{label}</span>
      {value ? (
        <div className="relative mb-2 aspect-video w-full overflow-hidden rounded-md border border-border bg-surface-secondary">
          <img src={value} alt="" className="h-full w-full bg-photo object-cover" />
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label="Remove image"
            className="absolute right-1 top-1 rounded-full bg-black/60 p-1.5 text-white hover:bg-black/80"
          >
            <X size={14} />
          </button>
        </div>
      ) : null}
      {uploading && current ? (
        <div role="status" className="rounded-md border border-border px-3 py-2">
          <p className="mb-1.5 text-xs text-ink-secondary">{current.percent < 100 ? `Uploading ${current.percent}%` : 'Making it fast'}</p>
          <div className="h-1 overflow-hidden rounded-full bg-surface-selected">
            <div className="h-full bg-accent" style={{ width: `${current.percent}%` }} />
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <Button size="sm" type="button" onClick={() => inputRef.current?.click()}>
            <Upload size={14} aria-hidden />
            Upload
          </Button>
          <Button size="sm" type="button" onClick={() => setPicking(true)}>
            <Images size={14} aria-hidden />
            Your files
          </Button>
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPT_IMAGES}
        className="hidden"
        onChange={(e) => {
          uploadOne(Array.from(e.target.files ?? []));
          e.target.value = '';
        }}
      />
      {current?.error ? (
        <p role="alert" className="mt-1 text-xs text-danger">
          {current.error}
        </p>
      ) : null}
      {picking ? <MediaPicker imagesOnly onChoose={([item]) => onChange(item.url)} onClose={closePicker} /> : null}
    </DropArea>
  );
}
