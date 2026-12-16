import { useCallback, useRef, useState, type DragEvent } from 'react';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { SortableContext, rectSortingStrategy, useSortable, arrayMove } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Images, UploadCloud, X, FileVideo, Box, GripVertical } from 'lucide-react';
import MediaPicker from '@/components/media/MediaPicker';
import { Button } from '@/components/ui';
import { ACCEPT_ALL, useUploader, type MediaItem } from '@/lib/media';
import ResponsiveImage, { type ImageVariants } from '@/components/ui/ResponsiveImage';

export interface MediaFile {
  url: string;
  type: string;
  name: string;
  variants?: ImageVariants;
}

interface MediaDropzoneProps {
  value: MediaFile[];
  onChange: (files: MediaFile[]) => void;
  /** Lets the form hold its Save button until every file is in. */
  onUploadingChange?: (uploading: boolean) => void;
}

export default function MediaDropzone({ value, onChange, onUploadingChange }: MediaDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [picking, setPicking] = useState(false);
  const closePicker = useCallback(() => setPicking(false), []);
  const { uploads, upload } = useUploader();
  const running = uploads.filter((u) => !u.error);
  // The latest list, including photos removed or reordered during an upload.
  const valueRef = useRef(value);
  valueRef.current = value;
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));

  // Adds to the latest list, so one file never replaces another. The same
  // photo twice gets the same address, so only one is kept.
  function add(items: MediaItem[]) {
    const fresh = items.filter((item) => !valueRef.current.some((f) => f.url === item.url));
    if (!fresh.length) return;
    valueRef.current = [...valueRef.current, ...fresh.map(({ url, type, name, variants }) => ({ url, type, name, variants }))];
    onChange(valueRef.current);
  }

  const batches = useRef(0);
  async function uploadFiles(files: File[]) {
    if (!files.length) return;
    batches.current += 1;
    onUploadingChange?.(true);
    await upload(files, (item) => add([item]));
    batches.current -= 1;
    if (!batches.current) onUploadingChange?.(false);
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files?.length) {
      void uploadFiles(Array.from(e.dataTransfer.files));
    }
  }

  function removeAt(index: number) {
    onChange(value.filter((_, i) => i !== index));
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = value.findIndex((f) => f.url === active.id);
    const newIndex = value.findIndex((f) => f.url === over.id);
    if (oldIndex === -1 || newIndex === -1) return;
    onChange(arrayMove(value, oldIndex, newIndex));
  }

  return (
    <div>
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={`flex cursor-pointer flex-col items-center justify-center rounded-md border-2 border-dashed px-6 py-8 text-center transition-colors ${
          dragging ? 'border-link bg-link-subtle' : 'border-border hover:bg-surface-hover'
        }`}
      >
        <UploadCloud size={22} className="mb-2 text-ink-tertiary" />
        <p className="text-sm font-medium text-ink">
          {running.length ? `Uploading ${running.length} ${running.length === 1 ? 'file' : 'files'}, ${Math.round(running.reduce((sum, u) => sum + u.percent, 0) / running.length)}%` : 'Drop files here, or click to upload'}
        </p>
        <p className="mt-1 text-xs text-ink-tertiary">Images, videos or 3D models, up to 50 MB each</p>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT_ALL}
          className="hidden"
          onChange={(e) => {
            void uploadFiles(Array.from(e.target.files ?? []));
            // So the same file can be picked again after a failure.
            e.target.value = '';
          }}
        />
      </div>

      <Button type="button" size="sm" className="mt-2" onClick={() => setPicking(true)}>
        <Images size={14} aria-hidden />
        Choose from your files
      </Button>
      {picking ? <MediaPicker multiple onChoose={add} onClose={closePicker} /> : null}

      {uploads
        .filter((u) => u.error)
        .map((u) => (
          <p key={u.key} role="alert" className="mt-2 text-sm text-danger">
            {u.name}: {u.error}
          </p>
        ))}

      {value.length > 0 && (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
          <SortableContext items={value.map((f) => f.url)} strategy={rectSortingStrategy}>
            <div className="mt-3 grid grid-cols-4 gap-3">
              {value.map((file, index) => (
                <MediaTile key={file.url} file={file} onRemove={() => removeAt(index)} />
              ))}
            </div>
          </SortableContext>
        </DndContext>
      )}
    </div>
  );
}

function MediaTile({ file, onRemove }: { file: MediaFile; onRemove: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: file.url,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`group relative aspect-square overflow-hidden rounded-md border border-border bg-surface-secondary ${
        isDragging ? 'opacity-50' : ''
      }`}
    >
      {file.type === 'image' ? (
        <ResponsiveImage variants={file.variants} fallbackSrc={file.url} alt={file.name} sizes="120px" />
      ) : (
        <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-ink-tertiary">
          {file.type === 'video' ? <FileVideo size={20} /> : <Box size={20} />}
          <span className="px-1 text-center text-[10px] leading-tight">{file.name}</span>
        </div>
      )}
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label="Drag to reorder"
        className="absolute left-1 top-1 cursor-grab touch-none rounded-full bg-black/60 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100"
      >
        <GripVertical size={12} />
      </button>
      <button
        type="button"
        onClick={onRemove}
        aria-label="Remove file"
        className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100"
      >
        <X size={12} />
      </button>
    </div>
  );
}
