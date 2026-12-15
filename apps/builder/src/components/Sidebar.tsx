import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronDown, Menu } from 'lucide-react';
import clsx from 'clsx';
import Logo from '@/components/Logo';
import { NAV_GROUPS, activeChild, isInSection, type NavItem } from '@/lib/nav';
import { prefetchPage, useDashboard } from '@/lib/queries';

function NewOrders({ className }: { className?: string }) {
  const count = useDashboard().data?.newOrders ?? 0;
  if (!count) return null;
  return (
    <span
      className={clsx('rounded-full bg-accent px-1.5 text-center text-xs font-semibold text-accent-ink', className)}
      aria-label={`${count} new orders`}
    >
      {count > 99 ? '99+' : count}
    </span>
  );
}

function SidebarSection({ item }: { item: NavItem }) {
  const { pathname } = useLocation();
  const client = useQueryClient();
  const [expanded, setExpanded] = useState<boolean | null>(null);
  const active = isInSection(pathname, item);
  const open = !!item.children && (expanded ?? active);
  const child = activeChild(pathname, item);
  const Icon = item.icon;

  return (
    <div>
      <div
        className={clsx(
          'relative flex min-h-[40px] items-center rounded-md text-sm font-medium',
          active ? 'bg-surface-secondary text-ink' : 'text-ink-secondary hover:bg-surface hover:text-ink',
        )}
      >
        <Link
          to={item.to}
          title={item.label}
          aria-label={item.label}
          aria-current={active ? 'page' : undefined}
          onPointerEnter={() => prefetchPage(client, item.to)}
          className="flex min-h-[40px] flex-1 items-center justify-center gap-3 rounded-md px-2.5 lg:justify-start"
        >
          <Icon size={18} strokeWidth={1.9} className={clsx('shrink-0', active && 'text-link')} />
          <span className="hidden flex-1 lg:block">{item.label}</span>
          {item.to === '/orders' ? <NewOrders className="absolute -right-0.5 -top-0.5 lg:static" /> : null}
        </Link>
        {item.children ? (
          <button
            type="button"
            aria-expanded={open}
            aria-label={open ? `Collapse ${item.label}` : `Expand ${item.label}`}
            onClick={() => setExpanded(!open)}
            className="mr-1.5 hidden rounded p-1 text-ink-tertiary hover:bg-surface-selected hover:text-ink lg:block"
          >
            <ChevronDown size={15} className={clsx(open && 'rotate-180')} />
          </button>
        ) : null}
      </div>
      {open ? (
        <div className="my-0.5 ml-[19px] hidden flex-col gap-0.5 border-l border-border pl-3 lg:flex">
          {item.children!.map((c) => (
            <Link
              key={c.to}
              to={c.to}
              aria-current={child === c.to ? 'page' : undefined}
              className={clsx(
                'rounded-md px-2.5 py-1.5 text-sm',
                child === c.to ? 'font-medium text-link' : 'text-ink-secondary hover:bg-surface hover:text-ink',
              )}
            >
              {c.label}
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Full width on desktop, icons only on tablets, replaced by MobileNav on phones. */
export default function Sidebar({ storeName }: { storeName: string }) {
  return (
    <aside className="hidden h-full w-[68px] shrink-0 flex-col overflow-y-auto border-r border-border px-2.5 pb-3 md:flex lg:w-[232px] lg:px-3">
      <Link to="/home" aria-label="zetsite home" className="flex h-16 shrink-0 items-center justify-center lg:justify-start lg:px-2">
        <Logo wordClassName="hidden lg:block" />
      </Link>
      <nav aria-label="Main" className="flex flex-1 flex-col gap-0.5">
        {NAV_GROUPS.map((group, i) => (
          <div key={group.label} className={clsx('flex flex-col gap-0.5', i > 0 && 'mt-2 lg:mt-0')}>
            <p className={clsx('hidden px-2.5 pb-1 text-xs text-ink-tertiary lg:block', i > 0 ? 'pt-4' : 'pt-1')}>{group.label}</p>
            {group.items.map((item) => (
              <SidebarSection key={item.to} item={item} />
            ))}
          </div>
        ))}
      </nav>
      <div className="mt-3 hidden border-t border-border px-2 pt-3 lg:block">
        <p className="truncate text-sm font-medium text-ink">{storeName}</p>
      </div>
    </aside>
  );
}

export function MobileNav({ onMore }: { onMore: () => void }) {
  const { pathname } = useLocation();
  const tab = 'relative flex min-h-[46px] flex-1 items-center justify-center rounded-md';
  return (
    <nav aria-label="Main" className="flex shrink-0 gap-1 border-t border-border bg-canvas p-2 md:hidden">
      {NAV_GROUPS[0].items.map((item) => {
        const active = isInSection(pathname, item);
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-label={item.label}
            aria-current={active ? 'page' : undefined}
            className={clsx(tab, active ? 'bg-surface-secondary text-link' : 'text-ink-secondary')}
          >
            <item.icon size={20} strokeWidth={1.9} />
            {item.to === '/orders' ? <NewOrders className="absolute right-2 top-0.5" /> : null}
          </Link>
        );
      })}
      <button type="button" aria-label="All pages and search" onClick={onMore} className={clsx(tab, 'text-ink-secondary')}>
        <Menu size={20} strokeWidth={1.9} />
      </button>
    </nav>
  );
}
