import { type ReactNode } from 'react';
import clsx from 'clsx';
import { X } from 'lucide-react';
import { IconButton } from '@/components/ui';

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Optional subtitle under the title. */
  description?: string;
  /** Default `sm` (confirm dialogs, short forms); `lg` for galleries. */
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-4xl' } as const;

export default function Modal({ title, onClose, children, description, size = 'sm' }: ModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 px-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={clsx('flex max-h-[90vh] w-full flex-col rounded-lg border border-border bg-surface p-5 shadow-lg', SIZE_CLASSES[size])}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-ink">{title}</h3>
            {description ? <p className="mt-1 text-sm text-ink-secondary">{description}</p> : null}
          </div>
          <IconButton aria-label="Close" onClick={onClose}>
            <X size={16} />
          </IconButton>
        </div>
        <div className="min-h-0 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
