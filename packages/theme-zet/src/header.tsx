import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from 'react';
import { Menu as MenuIcon, Phone, Search, X } from 'lucide-react';
import {
  CartIconButton,
  defaultsOf,
  Editable,
  formatMoney,
  ResponsiveImage,
  searchStorefrontProducts,
  storeHref,
  toShopItem,
  type SectionComponentProps,
  type SectionDefinition,
  type SettingField,
  type ShopItem,
} from '@zetsite/theme-kit';
import type { ZetLook } from './looks.js';
import { isPreview, LINE, phoneDigits, useCategories, type ZetDemo } from './shared.js';

// =============================================================================
// Top bar: offers on the left, the shop's phone number on the right

interface TopBarSettings {
  phone: string;
  phoneLabel: string;
  intervalSeconds: number;
  backgroundColor: string;
  textColor: string;
}

function TopBar({ settings: s, blocks, onFieldChange, demo }: SectionComponentProps<TopBarSettings>) {
  const items = (blocks ?? []).filter((b) => b.type === 'announcement').map((b) => b.settings as { text?: string; url?: string });
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (items.length < 2) return;
    const timer = setInterval(() => setIndex((i) => i + 1), (Number(s.intervalSeconds) || 4) * 1000);
    return () => clearInterval(timer);
  }, [items.length, s.intervalSeconds]);

  const item = items.length ? items[index % items.length] : undefined;
  const digits = phoneDigits(s.phone);
  const showPhone = !!s.phone && (!!digits || isPreview({ onFieldChange, demo }));
  if (!item && !showPhone) return null;
  return (
    <div className="px-4 py-2 text-sm leading-snug md:px-6" style={{ backgroundColor: s.backgroundColor, color: s.textColor }}>
      <div className={`mx-auto flex max-w-[1280px] items-center gap-4 text-center ${showPhone ? 'justify-center md:justify-between' : 'justify-center'}`}>
        {item?.url ? <a href={item.url}>{item.text}</a> : <p>{item?.text}</p>}
        {showPhone ? (
          <a href={digits ? `tel:${digits}` : undefined} className="hidden shrink-0 items-center gap-1.5 font-semibold md:flex">
            <Phone size={14} aria-hidden /> {s.phoneLabel} {s.phone}
          </a>
        ) : null}
      </div>
    </div>
  );
}

const topBarFields: SettingField[] = [
  { key: 'phone', type: 'text', label: 'Phone number', default: '01XXXXXXXXX', tab: 'content', help: 'Stays hidden on your store until you enter a real number.' },
  { key: 'phoneLabel', type: 'text', label: 'Text before the number', default: 'হটলাইন:', tab: 'content' },
  { key: 'intervalSeconds', type: 'number', label: 'Change offer every', default: 4, min: 2, max: 12, unit: 's', tab: 'style' },
  { key: 'backgroundColor', type: 'color', label: 'Background', default: '#141414', tab: 'style' },
  { key: 'textColor', type: 'color', label: 'Text color', default: '#ffffff', tab: 'style' },
];

export const topBarSection: SectionDefinition = {
  schema: {
    type: 'announcementBar',
    label: 'Top bar',
    allowedBlockTypes: ['announcement'],
    defaultBlocks: [{ type: 'announcement', settings: { text: 'সারা দেশে ক্যাশ অন ডেলিভারি' } }],
    fields: topBarFields,
    defaultSettings: defaultsOf(topBarFields),
  },
  Component: TopBar,
};

// =============================================================================
// Search box with results as you type

const SUGGESTIONS = 6;
const MIN_LETTERS = 2;

function SearchBox({ storeSlug, placeholder, radius, disabled }: { storeSlug: string; placeholder: string; radius: number; disabled: boolean }) {
  const [query, setQuery] = useState('');
  const [found, setFound] = useState<{ query: string; items: ShopItem[] } | null>(null);
  const [open, setOpen] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const text = query.trim();

  useEffect(() => {
    if (disabled || text.length < MIN_LETTERS) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      searchStorefrontProducts(storeSlug, text, SUGGESTIONS).then((products) => !cancelled && setFound({ query: text, items: products.map(toShopItem) }));
    }, 200);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [storeSlug, text, disabled]);

  const resultsPath = `/search?q=${encodeURIComponent(text)}`;
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!disabled && text) window.location.href = storeHref(resultsPath);
  }

  return (
    <form
      ref={form}
      role="search"
      onSubmit={submit}
      onFocus={() => setOpen(true)}
      onBlur={(e) => !form.current?.contains(e.relatedTarget as Node) && setOpen(false)}
      onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}
      className="relative w-full text-neutral-900"
    >
      <div className="flex h-11 overflow-hidden border-2 bg-white" style={{ borderColor: 'var(--zs-color-primary)', borderRadius: radius }}>
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent px-3.5 text-base outline-none placeholder:text-neutral-500"
        />
        <button type="submit" aria-label="খুঁজুন" className="flex w-12 shrink-0 items-center justify-center text-white" style={{ backgroundColor: 'var(--zs-color-primary)' }}>
          <Search size={19} aria-hidden />
        </button>
      </div>
      {open && found && text.length >= MIN_LETTERS ? (
        <div className="absolute inset-x-0 top-full z-40 mt-1.5 overflow-hidden border border-neutral-200 bg-white shadow-xl" style={{ borderRadius: Math.min(radius, 12) }}>
          {found.items.map((item) => (
            <a key={item.key} href={item.href} className="flex items-center gap-3 px-3 py-2 hover:bg-neutral-100 focus:bg-neutral-100">
              <span className="h-12 w-12 shrink-0 overflow-hidden rounded bg-neutral-100">
                {item.image ? <ResponsiveImage src={item.image} alt="" sizes="48px" className="h-full w-full object-cover" /> : null}
              </span>
              <span className="min-w-0 flex-1 truncate text-[15px]">{item.title}</span>
              {item.price != null ? <span className="text-[15px] font-semibold tabular-nums">{formatMoney(item.price)}</span> : null}
            </a>
          ))}
          {found.items.length ? (
            <a href={storeHref(resultsPath)} className="block border-t border-neutral-200 px-3 py-2.5 text-center text-[15px] font-semibold" style={{ color: 'var(--zs-color-primary)' }}>
              সব ফলাফল দেখুন
            </a>
          ) : (
            <p className="px-3 py-4 text-[15px] text-neutral-600">“{found.query}” নামে কোনো পণ্য পাওয়া যায়নি</p>
          )}
        </div>
      ) : null}
    </form>
  );
}

// =============================================================================
// Header

interface HeaderSettings {
  logoUrl: string;
  logoWidth: number;
  logoWidthMobile: number;
  storeName: string;
  showStoreName: boolean;
  layout: string;
  showSearch: boolean;
  searchText: string;
  showCart: boolean;
  backgroundColor: string;
  textColor: string;
  navColor: string;
}

interface Link {
  label: string;
  href: string;
}

const MAX_LINKS = 9;
const SEARCH_TEXT = 'পণ্য খুঁজুন';

export function createHeader(look: ZetLook, examples: ZetDemo): SectionDefinition {
  const fields: SettingField[] = [
    { key: 'logoUrl', type: 'image', label: 'Logo', default: '', tab: 'content' },
    { key: 'logoWidth', type: 'number', label: 'Logo width on desktop', default: 150, min: 60, max: 320, unit: 'px', tab: 'content' },
    { key: 'logoWidthMobile', type: 'number', label: 'Logo width on phones', default: 110, min: 50, max: 200, unit: 'px', tab: 'content' },
    { key: 'storeName', type: 'text', label: 'Store name', default: 'My Store', tab: 'content' },
    { key: 'showStoreName', type: 'boolean', label: 'Show store name next to logo', default: false, tab: 'content', help: 'Without a logo the name always shows.' },
    { key: 'showSearch', type: 'boolean', label: 'Show search box', default: true, tab: 'content' },
    { key: 'searchText', type: 'text', label: 'Search box text', default: SEARCH_TEXT, tab: 'content' },
    { key: 'showCart', type: 'boolean', label: 'Show cart icon', default: true, tab: 'content' },
    {
      key: 'layout',
      type: 'select',
      label: 'Layout',
      default: look.header === 'center' ? 'logo-center' : 'logo-left',
      tab: 'style',
      display: 'buttons',
      options: [
        { label: 'Logo left', value: 'logo-left' },
        { label: 'Logo centred', value: 'logo-center' },
      ],
    },
    { key: 'backgroundColor', type: 'color', label: 'Background', default: '#ffffff', tab: 'style' },
    { key: 'textColor', type: 'color', label: 'Text color', default: '#141414', tab: 'style' },
    { key: 'navColor', type: 'color', label: 'Menu bar color', default: '', tab: 'style', help: 'Leave empty for the theme’s own.' },
  ];

  function Header({ settings: s, onFieldChange, demo, blocks, storeSlug }: SectionComponentProps<HeaderSettings>) {
    const [menuOpen, setMenuOpen] = useState(false);
    const own: Link[] = (blocks ?? [])
      .filter((b) => b.type === 'menu')
      .flatMap((b) => (b.settings.items as { label: string; url: string }[] | undefined) ?? [])
      .filter((i) => i?.label)
      .map((i) => ({ label: i.label, href: i.url || '/' }));
    // With no menu of its own the header lists the store's collections, so a new store's menu is right from the start.
    const categories = useCategories(storeSlug, examples, isPreview({ onFieldChange, demo }), !own.length);
    const links = own.length ? own : categories.items.map((c) => ({ label: c.name, href: c.href }));
    const center = s.layout === 'logo-center';
    const navStyle = s.navColor
      ? { backgroundColor: s.navColor, color: '#ffffff' }
      : look.nav === 'light'
        ? { borderTop: `1px solid ${LINE}`, borderBottom: `1px solid ${LINE}` }
        : { backgroundColor: look.nav === 'dark' ? '#141414' : 'var(--zs-color-primary)', color: '#ffffff' };
    const stay = onFieldChange ? { onClick: (e: MouseEvent) => e.preventDefault() } : {};
    const search = s.showSearch !== false;

    return (
      <header className="relative z-30" style={{ backgroundColor: s.backgroundColor, color: s.textColor }}>
        <div className="px-4 py-3 md:px-6 md:py-4">
          <div className={`mx-auto flex max-w-[1280px] flex-wrap items-center gap-3 md:grid md:gap-8 ${center ? 'md:grid-cols-[1fr_auto_1fr]' : 'md:grid-cols-[auto_minmax(0,640px)_1fr]'}`}>
            <button type="button" aria-label="মেনু খুলুন" aria-expanded={menuOpen} onClick={() => setMenuOpen(true)} className="-ml-2 p-2 md:hidden">
              <MenuIcon size={24} aria-hidden />
            </button>
            <div className={`min-w-0 max-md:flex-1 ${center ? 'md:order-2' : ''}`}>
              <a href={storeHref('/')} className="flex min-w-0 items-center gap-2.5" {...stay}>
                {s.logoUrl ? (
                  <>
                    <ResponsiveImage src={s.logoUrl} alt={s.storeName || 'Logo'} priority sizes="200px" className="h-auto object-contain md:hidden" style={{ width: Number(s.logoWidthMobile) || 110 }} />
                    <ResponsiveImage src={s.logoUrl} alt={s.storeName || 'Logo'} priority sizes="320px" className="hidden h-auto object-contain md:block" style={{ width: Number(s.logoWidth) || 150 }} />
                  </>
                ) : null}
                {!s.logoUrl || s.showStoreName ? (
                  <Editable as="span" fieldKey="storeName" value={s.storeName} onFieldChange={onFieldChange} className="zs-font-heading truncate text-[22px] font-bold leading-tight md:text-[28px]" style={{ color: 'var(--zs-color-primary)' }} />
                ) : null}
              </a>
            </div>
            <div className={`order-last w-full ${center ? 'md:order-1 md:max-w-[320px]' : 'md:order-none'} ${search ? '' : 'max-md:hidden'}`}>
              {search ? <SearchBox storeSlug={storeSlug} placeholder={s.searchText || SEARCH_TEXT} radius={Math.min(look.radius, 22)} disabled={!!onFieldChange} /> : null}
            </div>
            <div className={`flex justify-end ${center ? 'md:order-3' : ''}`}>{s.showCart !== false ? <CartIconButton storeSlug={storeSlug} /> : null}</div>
          </div>
        </div>
        {links.length ? (
          <nav data-zs-nav aria-label="ক্যাটাগরি" className="hidden px-6 md:block" style={navStyle}>
            <ul className="mx-auto flex max-w-[1280px] gap-7 overflow-x-auto [scrollbar-width:none]" style={center ? { justifyContent: 'safe center' } : undefined}>
              {links.slice(0, MAX_LINKS).map((l, i) => (
                <li key={i} className="shrink-0">
                  <a href={l.href} className="flex h-11 items-center text-[15px] font-medium underline-offset-4 hover:underline" {...stay}>
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        ) : null}
        {menuOpen ? (
          <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="মেনু" onKeyDown={(e) => e.key === 'Escape' && setMenuOpen(false)}>
            <button type="button" aria-label="মেনু বন্ধ করুন" tabIndex={-1} className="absolute inset-0 bg-black/45" onClick={() => setMenuOpen(false)} />
            <nav className="absolute inset-y-0 left-0 flex w-[82%] max-w-xs flex-col overflow-y-auto p-5" style={{ backgroundColor: s.backgroundColor, color: s.textColor }}>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-lg font-bold">মেনু</p>
                <button type="button" autoFocus aria-label="মেনু বন্ধ করুন" onClick={() => setMenuOpen(false)} className="-mr-2 p-2">
                  <X size={22} aria-hidden />
                </button>
              </div>
              {[{ label: 'হোম', href: storeHref('/') }, ...links].map((l, i) => (
                <a key={i} href={l.href} className="border-b py-3 text-[17px]" style={{ borderColor: LINE }} {...stay}>
                  {l.label}
                </a>
              ))}
            </nav>
          </div>
        ) : null}
      </header>
    );
  }

  return {
    schema: { type: 'header', label: 'Header', allowedBlockTypes: ['menu'], defaultBlocks: [], fields, defaultSettings: defaultsOf(fields) },
    Component: Header,
  };
}
