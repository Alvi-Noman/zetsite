import { useState } from 'react';
import { Check, Copy, Trash2 } from 'lucide-react';
import Modal from '@/components/Modal';
import MediaLibrary from '@/components/media/MediaLibrary';
import { MediaThumb } from '@/components/media/MediaGrid';
import { Button, Input } from '@/components/ui';
import { relativeTime } from '@/lib/format';
import { fileSize, useMediaActions, type MediaItem } from '@/lib/media';

function FileDetails({ item, onClose }: { item: MediaItem; onClose: () => void }) {
  const { rename, remove } = useMediaActions();
  const [name, setName] = useState(item.name);
  const [copied, setCopied] = useState(false);

  function close() {
    const next = name.trim();
    if (next && next !== item.name) void rename(item, next);
    onClose();
  }

  const facts = [
    item.width && item.height ? `${item.width} × ${item.height}` : null,
    item.bytes ? fileSize(item.bytes) : null,
    `Added ${relativeTime(item.createdAt)}`,
  ].filter(Boolean);

  return (
    <Modal title="File details" size="md" onClose={close}>
      <div className="h-72 overflow-hidden rounded-md border border-border bg-surface-secondary [&_img]:object-contain">
        {item.type === 'video' ? <video src={item.url} controls className="h-full w-full" /> : <MediaThumb item={item} sizes="480px" />}
      </div>
      <p className="mt-2 text-xs text-ink-tertiary">{facts.join(' · ')}</p>
      <form
        className="mt-4"
        onSubmit={(e) => {
          e.preventDefault();
          close();
        }}
      >
        <label className="block">
          <span className="mb-1 block text-sm font-medium text-ink-secondary">Name</span>
          <Input value={name} maxLength={200} onChange={(e) => setName(e.target.value)} />
        </label>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button type="submit" variant="primary">
            Done
          </Button>
          <Button
            type="button"
            onClick={() =>
              void navigator.clipboard.writeText(new URL(item.variants?.large ?? item.url, window.location.origin).href).then(() => setCopied(true))
            }
          >
            {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
            {copied ? 'Link copied' : 'Copy link'}
          </Button>
          <Button
            type="button"
            variant="danger"
            className="ml-auto"
            onClick={() => {
              void remove(item);
              onClose();
            }}
          >
            <Trash2 size={15} aria-hidden />
            Delete
          </Button>
        </div>
        <p className="mt-3 text-xs text-ink-tertiary">Deleting takes it out of this list. Products and pages that already use it keep it.</p>
      </form>
    </Modal>
  );
}

export default function FilesPage() {
  const [open, setOpen] = useState<MediaItem | null>(null);
  return (
    <div>
      <div className="mb-6 max-w-2xl">
        <h2 className="text-2xl font-semibold tracking-tight text-ink">Files</h2>
        <p className="mt-1 text-sm text-ink-secondary">
          Every picture and video you upload is kept here, ready to use again in your products, store and landing pages.
        </p>
      </div>
      <MediaLibrary onPick={setOpen} />
      {open ? <FileDetails key={open.id} item={open} onClose={() => setOpen(null)} /> : null}
    </div>
  );
}
