import { useState } from 'react';
import type { PageBlock } from '@zetsite/shared';
import type { SectionComponentProps, SectionDefinition, SectionSchema } from './types.js';
import { Editable } from './Editable.js';
import { ResponsiveImage } from './ResponsiveImage.js';
import { CartIconButton } from './cart.js';

/**
 * The store header, implemented once for every theme. Themes pass a "skin"
 * (their typography/colour classes) so each keeps its own look, while every
 * theme gets the same industry-standard controls: an uploaded logo with
 * separate desktop/mobile sizes, three layouts, a mobile menu drawer, a cart
 * icon and border/spacing options. Legacy Logo/Menu blocks keep working.
 */

export interface StoreHeaderSkin {
  backgroundColor: string;
  textColor: string;
  showBorder: boolean;
  /** Classes for the bottom border when shown (default: a hairline). */
  borderClass?: string;
  /** Store-name text classes. */
  storeNameClass: string;
  taglineClass: string;
  /** Mobile drawer link classes. */
  drawerLinkClass?: string;
}

export interface StoreHeaderSettings {
  logoUrl: string;
  logoWidth: number;
  logoWidthMobile: number;
  showStoreName: boolean;
  storeName: string;
  tagline: string;
  layout: 'logo-left' | 'logo-center' | 'menu-center';
  showCart: boolean;
  backgroundColor: string;
  textColor: string;
  showBorder: boolean;
  paddingY: number;
}

interface MenuItem {
  label: string;
  url: string;
}

function menuItems(blocks: PageBlock[] | undefined): MenuItem[] {
  return (blocks ?? [])
    .filter((b) => b.type === 'menu')
    .flatMap((b) => ((b.settings.items as MenuItem[] | undefined) ?? []))
    .filter((i) => i && i.label);
}

function headerSchema(skin: StoreHeaderSkin): SectionSchema {
  return {
    type: 'header',
    label: 'Header',
    allowedBlockTypes: ['logo', 'menu'],
    defaultBlocks: [
      {
        type: 'menu',
        settings: { items: [{ label: 'Shop', url: '/' }, { label: 'About', url: '/' }] },
      },
    ],
    fields: [
      { key: 'logoUrl', type: 'image', label: 'Logo', default: '', tab: 'content' },
      { key: 'logoWidth', type: 'number', label: 'Logo width — desktop (px)', default: 140, tab: 'content' },
      { key: 'logoWidthMobile', type: 'number', label: 'Logo width — mobile (px)', default: 110, tab: 'content' },
      { key: 'showStoreName', type: 'boolean', label: 'Show store name next to logo', default: true, tab: 'content' },
      { key: 'storeName', type: 'text', label: 'Store name', default: 'My Store', tab: 'content' },
      { key: 'tagline', type: 'text', label: 'Tagline', default: '', tab: 'content' },
      { key: 'showCart', type: 'boolean', label: 'Show cart icon', default: true, tab: 'content' },
      {
        key: 'layout',
        type: 'select',
        label: 'Layout',
        default: 'logo-left',
        tab: 'style',
        options: [
          { label: 'Logo left, menu right', value: 'logo-left' },
          { label: 'Logo left, menu centred', value: 'menu-center' },
          { label: 'Logo centred, menu left', value: 'logo-center' },
        ],
      },
      { key: 'backgroundColor', type: 'color', label: 'Background color', default: skin.backgroundColor, tab: 'style' },
      { key: 'textColor', type: 'color', label: 'Text color', default: skin.textColor, tab: 'style' },
      { key: 'showBorder', type: 'boolean', label: 'Bottom border', default: skin.showBorder, tab: 'style' },
      { key: 'paddingY', type: 'number', label: 'Header height padding (px)', default: 16, tab: 'style' },
    ],
    defaultSettings: {
      logoUrl: '',
      logoWidth: 140,
      logoWidthMobile: 110,
      showStoreName: true,
      storeName: 'My Store',
      tagline: '',
      layout: 'logo-left',
      showCart: true,
      backgroundColor: skin.backgroundColor,
      textColor: skin.textColor,
      showBorder: skin.showBorder,
      paddingY: 16,
    },
  };
}

function HamburgerIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

function createHeaderComponent(skin: StoreHeaderSkin) {
  return function Header({ settings, onFieldChange, renderBlocks, blocks, storeSlug }: SectionComponentProps<StoreHeaderSettings>) {
    const [drawerOpen, setDrawerOpen] = useState(false);
    const items = menuItems(blocks);
    const hasLegacyLogoBlock = (blocks ?? []).some((b) => b.type === 'logo' && b.settings.imageUrl);
    const layout = settings.layout ?? 'logo-left';
    const logoW = Number(settings.logoWidth) || 140;
    const logoWm = Number(settings.logoWidthMobile) || Math.min(logoW, 110);
    const padY = Number.isFinite(Number(settings.paddingY)) ? Number(settings.paddingY) : 16;

    const brand = (
      <a href="/" className="flex min-w-0 items-center gap-3" onClick={onFieldChange ? (e) => e.preventDefault() : undefined}>
        {settings.logoUrl ? (
          <ResponsiveImage src={settings.logoUrl} alt={settings.storeName || 'Logo'} className="zs-hdr-logo h-auto object-contain" priority />
        ) : hasLegacyLogoBlock ? (
          renderBlocks?.((b) => b.type === 'logo')
        ) : null}
        {settings.showStoreName !== false || (!settings.logoUrl && !hasLegacyLogoBlock) ? (
          <span className="min-w-0">
            <Editable as="span" fieldKey="storeName" value={settings.storeName} onFieldChange={onFieldChange} className={`${skin.storeNameClass} block truncate`} />
            {settings.tagline || onFieldChange ? (
              <Editable as="span" fieldKey="tagline" value={settings.tagline} onFieldChange={onFieldChange} className={`${skin.taglineClass} zs-hdr-tagline block truncate`} />
            ) : null}
          </span>
        ) : null}
      </a>
    );

    const nav = <div className="zs-hdr-nav">{renderBlocks?.((b) => b.type === 'menu')}</div>;
    const icons = (
      <div className="flex items-center justify-end gap-1">
        {settings.showCart !== false ? <CartIconButton storeSlug={storeSlug} /> : null}
      </div>
    );
    const burger = (
      <button
        type="button"
        aria-label="Open menu"
        aria-expanded={drawerOpen}
        onClick={() => setDrawerOpen(true)}
        className="zs-hdr-burger -ml-2 rounded p-2 opacity-90 hover:opacity-100"
      >
        <HamburgerIcon />
      </button>
    );

    // Container queries (not viewport media queries) so the builder's mobile preview matches the live site.
    const css = `
      .zs-hdr .zs-hdr-logo{width:${logoW}px}
      .zs-hdr .zs-hdr-burger{display:none}
      @container zs-page (max-width: 767px){
        .zs-hdr .zs-hdr-logo{width:${logoWm}px}
        .zs-hdr .zs-hdr-nav{display:none}
        .zs-hdr .zs-hdr-burger{display:inline-flex}
        .zs-hdr .zs-hdr-tagline{display:none}
        .zs-hdr .zs-hdr-grid{grid-template-columns:auto 1fr auto!important}
        .zs-hdr .zs-hdr-brand{justify-self:center}
        /* With the menu hidden the cart would land in the middle column. */
        .zs-hdr .zs-hdr-grid>:last-child{grid-column:-2/-1}
      }`;

    let row;
    if (layout === 'logo-center') {
      row = (
        <div className="zs-hdr-grid grid grid-cols-3 items-center gap-4">
          <div className="flex items-center">
            {burger}
            {nav}
          </div>
          <div className="zs-hdr-brand justify-self-center text-center">{brand}</div>
          {icons}
        </div>
      );
    } else if (layout === 'menu-center') {
      row = (
        <div className="zs-hdr-grid grid grid-cols-[1fr_auto_1fr] items-center gap-6">
          <div className="flex items-center">
            {burger}
            <div className="zs-hdr-brand">{brand}</div>
          </div>
          {nav}
          {icons}
        </div>
      );
    } else {
      row = (
        <div className="zs-hdr-grid grid grid-cols-[auto_1fr_auto] items-center gap-6">
          <div className="flex items-center">
            {burger}
            <div className="zs-hdr-brand">{brand}</div>
          </div>
          <div className="flex justify-end">{nav}</div>
          {icons}
        </div>
      );
    }

    return (
      <header
        className={`zs-hdr relative px-6 ${settings.showBorder ? (skin.borderClass ?? 'border-b border-black/10') : ''}`}
        style={{ backgroundColor: settings.backgroundColor, color: settings.textColor, paddingTop: padY, paddingBottom: padY }}
      >
        <style>{css}</style>
        {row}
        {drawerOpen ? (
          <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label="Menu">
            <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/40" onClick={() => setDrawerOpen(false)} />
            <nav
              className="absolute inset-y-0 left-0 flex w-[85%] max-w-xs flex-col gap-1 p-6 shadow-xl"
              style={{ backgroundColor: settings.backgroundColor, color: settings.textColor }}
            >
              <button type="button" aria-label="Close menu" onClick={() => setDrawerOpen(false)} className="mb-4 -ml-2 self-start rounded p-2">
                <CloseIcon />
              </button>
              {(items.length ? items : [{ label: 'Home', url: '/' }]).map((item, i) => (
                <a
                  key={i}
                  href={item.url || '/'}
                  className={skin.drawerLinkClass ?? 'border-b border-black/10 py-3 text-base font-medium'}
                  onClick={onFieldChange ? (e) => e.preventDefault() : () => setDrawerOpen(false)}
                >
                  {item.label}
                </a>
              ))}
            </nav>
          </div>
        ) : null}
      </header>
    );
  };
}

/** Builds a theme's Header section from its skin. */
export function createStoreHeader(skin: StoreHeaderSkin): SectionDefinition & { schema: SectionSchema } {
  return { schema: headerSchema(skin), Component: createHeaderComponent(skin) };
}
