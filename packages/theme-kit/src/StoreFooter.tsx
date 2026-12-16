import { useState, type ReactNode } from 'react';
import type { SectionComponentProps, SectionDefinition, SectionSchema } from './types.js';
import { Editable } from './Editable.js';
import { ResponsiveImage } from './ResponsiveImage.js';

/**
 * The store footer, implemented once for every theme (themes pass a skin).
 * Industry-standard structure: brand column (logo + about), up to three link
 * columns, a contact column, payment-method badges, and a bottom bar with the
 * copyright line plus the existing Copyright/Policy/Social blocks.
 */

export interface StoreFooterSkin {
  backgroundColor: string;
  textColor: string;
  showBorder: boolean;
  /** Extra classes on the footer root (e.g. uppercase tracking for Bold). */
  className?: string;
  /** Size of the giant wordmark; lower it for wide heading fonts so long names fit. */
  wordmarkScale?: number;
}

interface FooterLink {
  label: string;
  url: string;
  column: '1' | '2' | '3';
}

export interface StoreFooterSettings {
  mobileAccordion?: boolean;
  logoUrl: string;
  logoWidth: number;
  aboutText: string;
  column1Title: string;
  column2Title: string;
  column3Title: string;
  links: FooterLink[];
  contactAddress: string;
  contactPhone: string;
  contactEmail: string;
  paymentMethods: string;
  text: string;
  showYear: boolean;
  /** Oversized brand name across the bottom of the footer (streetwear look); empty = off. */
  wordmark?: string;
  backgroundColor: string;
  textColor: string;
  showBorder: boolean;
}

const DEFAULT_LINKS: FooterLink[] = [
  { label: 'All products', url: '/', column: '1' },
  { label: 'New arrivals', url: '/', column: '1' },
  { label: 'Best sellers', url: '/', column: '1' },
  { label: 'Shipping & delivery', url: '/', column: '2' },
  { label: 'Returns & exchanges', url: '/', column: '2' },
  { label: 'FAQ', url: '/', column: '2' },
  { label: 'Our story', url: '/', column: '3' },
  { label: 'Contact us', url: '/', column: '3' },
];

function footerSchema(skin: StoreFooterSkin): SectionSchema {
  return {
    type: 'footer',
    label: 'Footer',
    allowedBlockTypes: ['copyright', 'policyLinks', 'socialLinks'],
    defaultBlocks: [
      { type: 'policyLinks', settings: {} },
      { type: 'socialLinks', settings: {} },
    ],
    fields: [
      { key: 'logoUrl', type: 'image', label: 'Logo', default: '', tab: 'content' },
      { key: 'logoWidth', type: 'number', label: 'Logo width (px)', default: 120, tab: 'content' },
      { key: 'aboutText', type: 'richtext', label: 'About text', default: '', tab: 'content' },
      { key: 'column1Title', type: 'text', label: 'Link column 1 title', default: 'Shop', tab: 'content' },
      { key: 'column2Title', type: 'text', label: 'Link column 2 title', default: 'Help', tab: 'content' },
      { key: 'column3Title', type: 'text', label: 'Link column 3 title', default: 'Company', tab: 'content' },
      {
        key: 'links',
        type: 'repeater',
        label: 'Footer links',
        tab: 'content',
        itemDefault: { label: 'New link', url: '/', column: '1' },
        itemFields: [
          { key: 'label', type: 'text', label: 'Label' },
          { key: 'url', type: 'url', label: 'Link' },
          {
            key: 'column',
            type: 'select',
            label: 'Column',
            options: [
              { label: 'Column 1', value: '1' },
              { label: 'Column 2', value: '2' },
              { label: 'Column 3', value: '3' },
            ],
          },
        ],
      },
      { key: 'contactAddress', type: 'richtext', label: 'Address', default: '', tab: 'content' },
      { key: 'contactPhone', type: 'text', label: 'Phone', default: '', tab: 'content' },
      { key: 'contactEmail', type: 'text', label: 'Email', default: '', tab: 'content' },
      { key: 'paymentMethods', type: 'text', label: 'Payment methods (comma separated)', default: 'Cash on delivery, bKash, Nagad, Visa, Mastercard', tab: 'content' },
      { key: 'text', type: 'text', label: 'Copyright text', default: '', tab: 'content' },
      { key: 'showYear', type: 'boolean', label: 'Show current year', default: true, tab: 'content' },
      { key: 'wordmark', type: 'text', label: 'Giant wordmark', default: '', tab: 'content', help: 'Your brand name, set huge across the bottom. Leave empty to hide.' },
      { key: 'backgroundColor', type: 'color', label: 'Background color', default: skin.backgroundColor, tab: 'style' },
      { key: 'textColor', type: 'color', label: 'Text color', default: skin.textColor, tab: 'style' },
      { key: 'showBorder', type: 'boolean', label: 'Top border', default: skin.showBorder, tab: 'style' },
      {
        key: 'mobileAccordion',
        type: 'boolean',
        label: 'Collapsible link columns on mobile',
        default: true,
        tab: 'style',
        help: 'Shows each column title as a tap-to-open row on phones instead of one long list.',
      },
    ],
    defaultSettings: {
      logoUrl: '',
      logoWidth: 120,
      aboutText: '',
      column1Title: 'Shop',
      column2Title: 'Help',
      column3Title: 'Company',
      links: DEFAULT_LINKS,
      contactAddress: '',
      contactPhone: '',
      contactEmail: '',
      paymentMethods: 'Cash on delivery, bKash, Nagad, Visa, Mastercard',
      text: '',
      showYear: true,
      backgroundColor: skin.backgroundColor,
      textColor: skin.textColor,
      showBorder: skin.showBorder,
      mobileAccordion: true,
    },
  };
}

/**
 * Phones: link columns collapse into tap-to-open rows (only when the footer
 * has the `zsf-acc` class). Desktop/tablet always show every column open.
 */
const FOOTER_MOBILE_CSS = `
.zsf-toggle-icon{display:none}
@container zs-page (max-width:767px){
.zsf-acc .zsf-grid{gap:0}
.zsf-acc .zsf-brand{margin-bottom:24px}
.zsf-acc .zsf-col{border-bottom:1px solid color-mix(in srgb,currentColor 14%,transparent)}
.zsf-acc .zsf-col-title{margin:0;padding:16px 0;cursor:pointer}
.zsf-acc .zsf-toggle-icon{display:inline-block}
.zsf-acc .zsf-col:not([data-open]) .zsf-col-body{display:none}
.zsf-acc .zsf-col-body{padding-bottom:16px}
}`;

function FooterColumn({ as = 'div', title, label, children }: { as?: 'div' | 'nav'; title?: string; label: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const Tag = as;
  return (
    <Tag className="zsf-col" aria-label={as === 'nav' ? label : undefined} data-open={open ? '' : undefined}>
      {title ? (
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          className="zsf-col-title mb-4 flex w-full items-center justify-between text-left text-xs font-semibold uppercase tracking-wider"
        >
          {title}
          <span aria-hidden className={`zsf-toggle-icon text-base leading-none transition-transform ${open ? 'rotate-45' : ''}`}>
            +
          </span>
        </button>
      ) : null}
      <div className="zsf-col-body">{children}</div>
    </Tag>
  );
}

function createFooterComponent(skin: StoreFooterSkin) {
  return function Footer({ settings, onFieldChange, blocks, renderBlocks }: SectionComponentProps<StoreFooterSettings>) {
    const year = new Date().getFullYear();
    const links = Array.isArray(settings.links) ? settings.links : [];
    const columns = (['1', '2', '3'] as const)
      .map((c) => ({
        title: settings[`column${c}Title` as const],
        links: links.filter((l) => (l.column ?? '1') === c && l.label),
      }))
      .filter((c) => c.links.length > 0);
    const hasContact = settings.contactAddress || settings.contactPhone || settings.contactEmail;
    const payments = (settings.paymentMethods ?? '')
      .split(',')
      .map((p) => p.trim())
      .filter(Boolean);
    const hasBrand = settings.logoUrl || settings.aboutText || onFieldChange;
    const hasTop = hasBrand || columns.length > 0 || hasContact;
    const linkProps = onFieldChange ? { onClick: (e: React.MouseEvent) => e.preventDefault() } : {};

    return (
      <footer
        className={`px-6 pb-8 text-sm ${hasTop ? 'pt-14' : 'pt-8'} ${settings.showBorder ? 'border-t border-black/10' : ''} ${settings.mobileAccordion !== false ? 'zsf-acc' : ''} ${skin.className ?? ''}`}
        style={{ backgroundColor: settings.backgroundColor, color: settings.textColor }}
      >
        {hasTop ? (
          <div className="zsf-grid mx-auto grid max-w-6xl gap-10 sm:grid-cols-2 lg:grid-cols-[1.4fr_repeat(4,1fr)]">
            <style>{FOOTER_MOBILE_CSS}</style>
            {hasBrand ? (
              <div className="zsf-brand space-y-4 sm:col-span-2 lg:col-span-1">
                {settings.logoUrl ? (
                  <ResponsiveImage src={settings.logoUrl} alt="Logo" style={{ width: Number(settings.logoWidth) || 120 }} className="h-auto object-contain" />
                ) : null}
                {settings.aboutText || onFieldChange ? (
                  <Editable as="p" fieldKey="aboutText" value={settings.aboutText} onFieldChange={onFieldChange} className="max-w-xs leading-relaxed opacity-75" />
                ) : null}
              </div>
            ) : null}
            {columns.map((col, i) => (
              <FooterColumn key={i} as="nav" title={col.title} label={col.title || `Footer links ${i + 1}`}>
                <ul className="space-y-2.5">
                  {col.links.map((l, j) => (
                    <li key={j}>
                      <a href={l.url || '/'} className="opacity-75 transition-opacity hover:opacity-100" {...linkProps}>
                        {l.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </FooterColumn>
            ))}
            {hasContact ? (
              <FooterColumn title="Contact" label="Contact">
                <ul className="space-y-2.5 opacity-75">
                  {settings.contactAddress ? <li className="whitespace-pre-line">{settings.contactAddress}</li> : null}
                  {settings.contactPhone ? (
                    <li>
                      <a href={`tel:${settings.contactPhone.replace(/\s/g, '')}`} className="hover:opacity-100" {...linkProps}>
                        {settings.contactPhone}
                      </a>
                    </li>
                  ) : null}
                  {settings.contactEmail ? (
                    <li>
                      <a href={`mailto:${settings.contactEmail}`} className="hover:opacity-100" {...linkProps}>
                        {settings.contactEmail}
                      </a>
                    </li>
                  ) : null}
                </ul>
              </FooterColumn>
            ) : null}
          </div>
        ) : null}

        <div className={`mx-auto max-w-6xl ${hasTop ? 'mt-12 border-t border-current/10 pt-6' : ''}`} style={hasTop ? { borderColor: 'color-mix(in srgb, currentColor 15%, transparent)' } : undefined}>
          {payments.length ? (
            <div className="mb-5 flex flex-wrap justify-center gap-2" aria-label="Payment methods">
              {payments.map((p) => (
                <span key={p} className="rounded border px-2 py-1 text-[11px] font-medium opacity-80" style={{ borderColor: 'color-mix(in srgb, currentColor 25%, transparent)' }}>
                  {p}
                </span>
              ))}
            </div>
          ) : null}
          <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-between">
            {settings.text || settings.showYear ? (
              <p className="opacity-75">
                {settings.showYear ? `© ${year} ` : ''}
                <Editable as="span" fieldKey="text" value={settings.text} onFieldChange={onFieldChange} />
              </p>
            ) : null}
            {blocks?.length ? (
              <div className="flex flex-col items-center gap-3 sm:flex-row">
                <div className="flex items-center gap-3">{renderBlocks?.((b) => b.type !== 'socialLinks')}</div>
                {renderBlocks?.((b) => b.type === 'socialLinks')}
              </div>
            ) : null}
          </div>
        </div>
        {settings.wordmark?.trim() ? (
          <div aria-hidden className="zs-font-heading -mb-8 mt-10 select-none overflow-hidden whitespace-nowrap text-center uppercase" style={{ fontSize: `min(${Math.round((skin.wordmarkScale ?? 150) / Math.max(4, settings.wordmark.trim().length))}cqw, 360px)`, lineHeight: 0.8, letterSpacing: '-0.02em', fontWeight: 900 }}>
            {settings.wordmark.trim()}
          </div>
        ) : null}
      </footer>
    );
  };
}

/** Builds a theme's Footer section from its skin. */
export function createStoreFooter(skin: StoreFooterSkin): SectionDefinition & { schema: SectionSchema } {
  return { schema: footerSchema(skin), Component: createFooterComponent(skin) };
}
