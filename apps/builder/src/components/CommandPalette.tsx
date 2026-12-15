import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { api } from '@/lib/api';
import { NAV_GROUPS } from '@/lib/nav';
import { useOrders, useProducts } from '@/lib/queries';

interface Command {
  key: string;
  label: string;
  kind: string;
  to: string;
}

const PAGES: Command[] = [
  ...NAV_GROUPS.flatMap((g) => g.items).flatMap((item) => [
    { key: item.to, label: item.label, kind: 'Page', to: item.to },
    ...(item.children ?? [])
      .filter((c) => c.to !== item.to)
      .map((c) => ({ key: c.to, label: c.label, kind: item.label, to: c.to })),
  ]),
  { key: 'add-product', label: 'Add product', kind: 'Action', to: '/products/new' },
  { key: 'edit-theme', label: 'Edit theme', kind: 'Action', to: '/storefront/editor' },
];

const MAX_HITS = 20;

/** Ctrl K: jumps to any page, order, product or customer. */
export default function CommandPalette({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState(0);
  const [customers, setCustomers] = useState<Command[]>([]);
  const orders = useOrders().data;
  const products = useProducts().data;

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    inputRef.current?.focus();
    return () => dialog?.close();
  }, []);

  // Customers can run to thousands, so the server searches those.
  const q = query.trim();
  useEffect(() => {
    if (q.length < 2) {
      setCustomers([]);
      return;
    }
    let cancelled = false;
    const t = setTimeout(() => {
      api
        .get('/customers', { params: { q } })
        .then((res) => {
          if (cancelled) return;
          setCustomers(
            res.data.customers.slice(0, 6).map((c: { id: string; name: string; phone: string }) => ({
              key: `c-${c.id}`,
              label: c.name || c.phone,
              kind: 'Customer',
              to: `/customers/${c.id}`,
            })),
          );
        })
        .catch(() => {});
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q]);

  const hits = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const match = (text: string) => words.every((w) => text.toLowerCase().includes(w));
    const pages = PAGES.filter((p) => match(p.label));
    if (!words.length) return pages;
    const productHits = (products ?? [])
      .filter((p) => match(p.title))
      .map((p) => ({ key: `p-${p.id}`, label: p.title, kind: 'Product', to: `/products/${p.id}/edit` }));
    const orderHits = (orders ?? [])
      .map((o) => ({ o, number: `#${o.id.slice(-6).toUpperCase()}` }))
      .filter(({ o, number }) => match(`${number} ${o.customer?.name ?? ''} ${o.customer?.phone ?? ''}`))
      .map(({ o, number }) => ({ key: `o-${o.id}`, label: `${number} ${o.customer?.name ?? ''}`, kind: 'Order', to: `/orders?open=${o.id}` }));
    return [...pages, ...productHits.slice(0, 8), ...customers, ...orderHits].slice(0, MAX_HITS);
  }, [q, products, orders, customers]);

  const selected = Math.min(index, Math.max(0, hits.length - 1));
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' });
  }, [selected, hits]);

  function go(command: Command | undefined) {
    if (!command) return;
    onClose();
    navigate(command.to);
  }

  function onKeyDown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (hits.length) setIndex((selected + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(hits[selected]);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      aria-label="Search"
      onCancel={onClose}
      onClick={(e) => e.target === dialogRef.current && onClose()}
      className="mx-auto mt-[12vh] w-[min(580px,calc(100vw-32px))] rounded-xl border border-border-strong bg-surface p-0 text-ink shadow-lg backdrop:bg-black/60"
    >
      <input
        ref={inputRef}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setIndex(0);
        }}
        onKeyDown={onKeyDown}
        placeholder="Type a page, order, product or customer"
        aria-label="Search"
        autoComplete="off"
        className="h-14 w-full border-b border-border bg-transparent px-5 text-[16px] text-ink placeholder:text-ink-tertiary focus:outline-none focus-visible:outline-none"
      />
      <div ref={listRef} role="listbox" aria-label="Results" className="max-h-[360px] overflow-y-auto p-1.5">
        {hits.map((hit, i) => (
          <button
            key={hit.key}
            type="button"
            role="option"
            tabIndex={-1}
            aria-selected={i === selected}
            onClick={() => go(hit)}
            className={clsx(
              'flex min-h-[44px] w-full items-center justify-between gap-3 rounded-md px-3 text-left text-sm',
              i === selected ? 'bg-accent font-medium text-accent-ink' : 'text-ink hover:bg-surface-hover',
            )}
          >
            <span className="truncate">{hit.label}</span>
            <span className={clsx('shrink-0 text-xs', i === selected ? 'text-accent-ink' : 'text-ink-tertiary')}>{hit.kind}</span>
          </button>
        ))}
        {hits.length === 0 ? <p className="px-3 py-4 text-sm text-ink-secondary">Nothing found. Try a customer name or an order number.</p> : null}
      </div>
    </dialog>
  );
}
