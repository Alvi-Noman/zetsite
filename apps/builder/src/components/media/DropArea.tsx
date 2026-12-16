import { useRef, useState, type DragEvent, type ReactNode } from 'react';
import clsx from 'clsx';

/** Takes files dropped anywhere on its children, with a lime outline while they hover. The innermost area wins. */
export default function DropArea({ onFiles, children, className }: { onFiles: (files: File[]) => void; children: ReactNode; className?: string }) {
  // Counts enters and leaves, since moving over a child fires both.
  const depth = useRef(0);
  const [over, setOver] = useState(false);
  const hasFiles = (e: DragEvent) => e.dataTransfer.types.includes('Files');

  function move(e: DragEvent, by: number) {
    if (!hasFiles(e)) return;
    e.stopPropagation();
    depth.current = Math.max(0, depth.current + by);
    setOver(depth.current > 0);
  }

  return (
    <div
      onDragEnter={(e) => move(e, 1)}
      onDragLeave={(e) => move(e, -1)}
      onDragOver={(e) => {
        if (hasFiles(e)) e.preventDefault();
      }}
      onDrop={(e) => {
        if (!hasFiles(e)) return;
        e.preventDefault();
        e.stopPropagation();
        depth.current = 0;
        setOver(false);
        onFiles(Array.from(e.dataTransfer.files));
      }}
      className={clsx('rounded-lg', over && 'outline-dashed outline-2 outline-offset-4 outline-link', className)}
    >
      {children}
    </div>
  );
}
