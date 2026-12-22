import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import Modal from '@/components/Modal';
import { Button, Input } from '@/components/ui';
import { api } from '@/lib/api';
import { showToast } from '@/lib/toast';

interface Props {
  /** The products to copy. With one, the copy opens for editing once made. */
  products: { id: string; title: string }[];
  onClose: () => void;
  /** Called with the new products' ids once they're made. */
  onDone?: (ids: string[]) => void;
}

const CHOICES = [
  { key: 'media', label: 'Media', hint: 'Photos and videos' },
  { key: 'skus', label: 'SKUs', hint: 'Off: the copy gets new SKUs' },
  { key: 'stock', label: 'Inventory quantities', hint: 'Off: counted stock starts at 0' },
  { key: 'collections', label: 'Collections', hint: 'Put the copy in the same collections' },
] as const;

type Choice = (typeof CHOICES)[number]['key'];

/** Shopify-style Duplicate: pick a title and which details come along. */
export default function DuplicateProductDialog({ products, onClose, onDone }: Props) {
  const navigate = useNavigate();
  const client = useQueryClient();
  const single = products.length === 1 ? products[0] : null;
  const [title, setTitle] = useState(single ? `Copy of ${single.title}` : '');
  const [keep, setKeep] = useState<Record<Choice, boolean>>({ media: true, skus: false, stock: false, collections: true });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (single && !title.trim()) return;
    setBusy(true);
    setError(null);
    const made: string[] = [];
    let failed = 0;
    // One at a time, so a big selection doesn't flood the server.
    for (const p of products) {
      try {
        const res = await api.post(`/products/${p.id}/duplicate`, { ...keep, title: single ? title : `Copy of ${p.title}` });
        made.push(res.data.product.id);
      } catch {
        failed += 1;
      }
    }
    setBusy(false);
    void client.invalidateQueries({ queryKey: ['products'] });
    if (!made.length) {
      setError('Couldn’t duplicate. Try again.');
      return;
    }
    onDone?.(made);
    onClose();
    if (single) {
      navigate(`/products/${made[0]}/edit`);
      showToast({ message: 'Product duplicated' });
    } else {
      showToast({
        message: failed
          ? `Duplicated ${made.length} products. ${failed} couldn’t be copied.`
          : `Duplicated ${made.length} products`,
        tone: failed ? 'danger' : 'neutral',
      });
    }
  }

  return (
    <Modal title={single ? 'Duplicate product' : `Duplicate ${products.length} products`} onClose={onClose} size="md">
      <form onSubmit={submit}>
        {single ? (
          <>
            <label htmlFor="duplicate-title" className="mb-1.5 block text-sm font-medium text-ink">
              Title
            </label>
            <Input id="duplicate-title" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} className="mb-5" />
          </>
        ) : (
          <p className="mb-5 text-sm text-ink-secondary">Each copy is named “Copy of” the original.</p>
        )}

        <p className="mb-2 text-sm font-medium text-ink">Duplicate the selected product details</p>
        <div className="mb-2 space-y-1">
          {CHOICES.map((c) => (
            <label key={c.key} className="flex cursor-pointer items-start gap-2.5 rounded-md py-1.5">
              <input
                type="checkbox"
                checked={keep[c.key]}
                onChange={(e) => setKeep((k) => ({ ...k, [c.key]: e.target.checked }))}
                className="mt-0.5 h-4 w-4 accent-accent"
              />
              <span>
                <span className="block text-sm text-ink">{c.label}</span>
                <span className="block text-xs text-ink-tertiary">{c.hint}</span>
              </span>
            </label>
          ))}
        </div>
        <p className="text-xs text-ink-tertiary">Price, description, options and variants are always copied.</p>

        {error && <p className="mt-3 text-sm text-danger">{error}</p>}

        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={busy || (single !== null && !title.trim())}>
            {busy ? 'Duplicating' : single ? 'Duplicate product' : `Duplicate ${products.length}`}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
