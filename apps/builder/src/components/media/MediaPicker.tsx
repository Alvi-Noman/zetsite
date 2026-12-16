import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Modal from '@/components/Modal';
import { Button } from '@/components/ui';
import type { MediaItem } from '@/lib/media';
import MediaLibrary from './MediaLibrary';

/**
 * Choose from the store's files, or upload new ones on the spot. With
 * `multiple`, files are ticked and added together; otherwise the first click,
 * or a single upload, is the choice.
 */
export default function MediaPicker({
  imagesOnly,
  multiple = false,
  onChoose,
  onClose,
}: {
  imagesOnly?: boolean;
  multiple?: boolean;
  onChoose: (items: MediaItem[]) => void;
  onClose: () => void;
}) {
  const [chosen, setChosen] = useState<MediaItem[]>([]);
  // An upload still running when this closes goes to the library, not into the page.
  const isOpen = useRef(true);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  function finish(items: MediaItem[]) {
    onChoose(items);
    onClose();
  }

  function toggle(item: MediaItem) {
    if (!multiple) return finish([item]);
    setChosen((all) => (all.some((c) => c.id === item.id) ? all.filter((c) => c.id !== item.id) : [...all, item]));
  }

  function uploaded(item: MediaItem, batchSize: number) {
    if (!isOpen.current) return;
    if (multiple) setChosen((all) => [...all.filter((c) => c.id !== item.id), item]);
    else if (batchSize === 1) finish([item]);
  }

  // In the page's body, so it never sits inside a form or another modal's clicks.
  return createPortal(
    <Modal title={imagesOnly ? 'Choose a picture' : 'Choose files'} size="lg" onClose={onClose}>
      <MediaLibrary
        imagesOnly={imagesOnly}
        onPick={toggle}
        onUploaded={uploaded}
        selected={multiple ? chosen.map((c) => c.id) : undefined}
        footer={
          multiple ? (
            <div className="sticky bottom-0 mt-4 flex justify-end gap-2 border-t border-border bg-surface pt-4">
              <Button onClick={onClose}>Cancel</Button>
              <Button variant="primary" disabled={!chosen.length} onClick={() => finish(chosen)}>
                {chosen.length ? `Add ${chosen.length} ${chosen.length === 1 ? 'file' : 'files'}` : 'Add files'}
              </Button>
            </div>
          ) : null
        }
      />
    </Modal>,
    document.body,
  );
}
