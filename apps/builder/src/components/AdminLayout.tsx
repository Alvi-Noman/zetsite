import { Suspense, useCallback, useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { ExternalLink, LogOut, Search, Zap } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import PageErrorBoundary from '@/components/PageErrorBoundary';
import CommandPalette from '@/components/CommandPalette';
import Sidebar, { MobileNav } from '@/components/Sidebar';
import { Button, PageLoading } from '@/components/ui';
import { buildStorefrontUrl } from '@/lib/storefrontLink';
import { NAV_GROUPS } from '@/lib/nav';
import { dismissToast, useToast } from '@/lib/toast';
import { usePageTimer } from '@/lib/usePageTimer';

function ToastBar() {
  const toast = useToast();
  return (
    <div role="status" className="pointer-events-none fixed inset-x-4 bottom-20 z-[60] flex justify-center md:bottom-6">
      {toast ? (
        <div className="pointer-events-auto flex min-h-[48px] max-w-full items-center gap-3.5 rounded-lg border border-border-strong bg-surface-selected py-1.5 pl-4 pr-2 text-sm text-ink shadow-md">
          <span className={toast.tone === 'danger' ? 'min-w-0 pr-2 text-danger' : 'min-w-0 truncate'}>{toast.message}</span>
          {toast.onUndo ? (
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                dismissToast();
                toast.onUndo?.();
              }}
            >
              Undo
            </Button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

const HEADER_LINK =
  'flex min-h-[40px] items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-ink-secondary hover:bg-surface-hover hover:text-ink';

export default function AdminLayout() {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [searching, setSearching] = useState(false);
  const timer = usePageTimer(pathname);
  const closeSearch = useCallback(() => setSearching(false), []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === 'k') {
        e.preventDefault();
        setSearching(true);
        return;
      }
      const target = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
      if (document.querySelector('dialog[open], [role=dialog]')) return;
      if (key === '/') {
        e.preventDefault();
        setSearching(true);
      } else if (/^[1-4]$/.test(key)) {
        navigate(NAV_GROUPS[0].items[Number(key) - 1].to);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navigate]);

  return (
    <div className="flex h-dvh flex-col bg-canvas md:flex-row">
      <Sidebar storeName={user?.store?.name ?? 'ZetSite'} />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center gap-3 px-4 md:px-6">
          <button
            type="button"
            aria-label="Search or jump to a page"
            onClick={() => setSearching(true)}
            className="flex h-[42px] min-w-0 max-w-[400px] flex-1 items-center gap-2.5 rounded-md border border-border bg-surface pl-3.5 pr-2.5 text-left text-sm text-ink-secondary hover:border-border-strong"
          >
            <Search size={17} className="shrink-0" />
            <span className="flex-1 truncate">Search or jump to…</span>
            <kbd className="hidden rounded bg-surface-selected px-1.5 py-0.5 font-sans text-xs text-ink-secondary sm:block">Ctrl K</kbd>
          </button>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {timer ? (
              <p className="mr-2 flex items-center gap-1.5 text-xs text-ink-secondary" title="From your click until the page was on screen">
                <Zap size={14} className="text-link" />
                <span className="hidden lg:inline">{timer.label} opened in</span>
                <b className="font-semibold text-ink">{timer.ms < 1000 ? `${timer.ms} ms` : `${(timer.ms / 1000).toFixed(1)} s`}</b>
              </p>
            ) : null}
            {user?.store ? (
              <a href={buildStorefrontUrl(user.store.slug)} target="_blank" rel="noreferrer" title="View store" aria-label="View store" className={HEADER_LINK}>
                <ExternalLink size={16} />
                <span className="hidden xl:inline">View store</span>
              </a>
            ) : null}
            <button type="button" onClick={logout} title={`Log out ${user?.email ?? ''}`} aria-label="Log out" className={HEADER_LINK}>
              <LogOut size={16} />
              <span className="hidden xl:inline">Log out</span>
            </button>
          </div>
        </header>
        <main className="relative min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 pb-8 [scrollbar-gutter:stable] pt-2 md:px-6">
          <div className="mx-auto max-w-[1320px]">
            <PageErrorBoundary key={pathname}>
              <Suspense fallback={<PageLoading />}>
                <Outlet />
              </Suspense>
            </PageErrorBoundary>
          </div>
        </main>
      </div>
      <MobileNav onMore={() => setSearching(true)} />
      <ToastBar />
      {searching ? <CommandPalette onClose={closeSearch} /> : null}
    </div>
  );
}
