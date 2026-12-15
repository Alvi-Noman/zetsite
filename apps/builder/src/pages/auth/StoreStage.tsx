import { Lock, Menu, Search, ShoppingBag } from 'lucide-react';
import clsx from 'clsx';
import Logo from '@/components/Logo';

/** A product tile drawn in shades of the store's own text colour. */
function Tile({ shape }: { shape: string }) {
  return (
    <div>
      <div className="relative aspect-[4/5] overflow-hidden rounded-md">
        <span className="absolute inset-0 bg-current opacity-[0.07]" />
        <span className={clsx('absolute bg-current opacity-[0.16]', shape)} />
      </div>
      <span className="mt-2.5 block h-2 w-3/4 rounded-full bg-current opacity-20" />
      <span className="mt-1.5 block h-2 w-2/5 rounded-full bg-current opacity-40" />
    </div>
  );
}

/** The signup page's stage: the store they're naming, updating on every key press. */
export default function StoreStage({ name, host, ready }: { name: string; host: string; ready: boolean }) {
  const title = name.trim() || 'Your store';
  return (
    <section className="relative flex flex-1 flex-col overflow-hidden bg-[radial-gradient(70%_55%_at_60%_105%,rgb(var(--accent-rgb)_/_0.2),transparent_75%)] px-5 pt-12 sm:px-12 lg:sticky lg:top-0 lg:h-dvh lg:px-14 lg:pt-8">
      <div className="hidden lg:block">
        <Logo />
      </div>
      <p className="max-w-xl text-[clamp(32px,4.6vw,68px)] font-semibold leading-[1.03] tracking-[-0.045em] text-ink lg:mt-[7vh]">
        Type a name. Watch your store appear.
      </p>
      <p className="mt-4 text-sm text-ink-secondary">An example layout. You choose the theme and products next.</p>

      <div aria-hidden className="mt-10 flex min-h-[340px] flex-1 flex-col overflow-hidden rounded-t-xl border border-b-0 border-border-strong bg-surface-secondary shadow-lg lg:-mr-28 lg:mt-12">
        <div className="flex h-12 shrink-0 items-center gap-3 px-4">
          <span className="flex gap-1.5">
            {[0, 1, 2].map((i) => (
              <i key={i} className="h-2.5 w-2.5 rounded-full bg-surface-selected" />
            ))}
          </span>
          <span className="flex h-8 min-w-0 max-w-md flex-1 items-center gap-2 rounded-md bg-canvas px-3 text-sm">
            <Lock size={12} className={ready ? 'shrink-0 text-link' : 'shrink-0 text-ink-tertiary'} />
            <span className={clsx('truncate', ready ? 'text-ink' : 'text-ink-secondary')}>{host}</span>
          </span>
        </div>
        <div className="store-surface flex-1 overflow-hidden">
          <div className="flex h-14 items-center justify-between gap-4 px-6">
            <Menu size={18} className="shrink-0 sm:hidden" />
            <span className="truncate text-lg font-semibold tracking-tight">{title}</span>
            <span className="hidden gap-5 text-sm opacity-60 sm:flex">
              <span>New in</span>
              <span>Shop all</span>
              <span>Our story</span>
            </span>
            <span className="flex shrink-0 gap-4">
              <Search size={17} />
              <ShoppingBag size={17} />
            </span>
          </div>
          <div className="relative overflow-hidden px-6 py-10 sm:py-14">
            <span className="absolute inset-0 bg-current opacity-[0.05]" />
            <p className="relative line-clamp-2 break-words pb-1 text-[clamp(30px,4.4vw,60px)] font-semibold leading-[1.08] tracking-[-0.04em]">{title}</p>
            <span className="relative mt-5 inline-block rounded-full bg-canvas px-5 py-2.5 text-sm font-medium text-ink">Shop now</span>
          </div>
          <div className="grid grid-cols-3 gap-4 p-6 sm:grid-cols-4">
            <Tile shape="inset-x-[22%] bottom-0 top-[24%] rounded-t-[40%]" />
            <Tile shape="inset-[26%] rounded-full" />
            <Tile shape="inset-x-[30%] bottom-[14%] top-[18%] rounded-md" />
            <div className="hidden sm:block">
              <Tile shape="inset-x-[16%] bottom-[14%] top-[48%] rounded-t-full" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
