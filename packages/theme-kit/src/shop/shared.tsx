import type { ReactNode } from 'react';
import { Editable } from '../Editable.js';
import type { PageBlock, SectionComponentProps, SectionDefinition, SettingField } from '../types.js';

/** Helpers shared by the shop sections (product tabs, photo tiles, deal timer…). */

export const defaultsOf = (fields: SettingField[]): Record<string, unknown> =>
  Object.fromEntries(fields.filter((f) => f.default !== undefined).map((f) => [f.key, f.default]));

/** Data-only blocks: the owning section lays them out. */
export function DataBlock(_props: SectionComponentProps) {
  return null;
}

export const shopTitleFields = (heading: string, text = ''): SettingField[] => [
  { key: 'heading', type: 'text', label: 'Heading', default: heading, tab: 'content' },
  { key: 'text', type: 'text', label: 'Intro text', default: text, tab: 'content' },
];

export const shopColorFields = (background = '', color = ''): SettingField[] => [
  { key: 'backgroundColor', type: 'color', label: 'Background', default: background, tab: 'style' },
  { key: 'textColor', type: 'color', label: 'Text color', default: color, tab: 'style' },
];

/** A shared section inside a theme's own frame, such as the shop's page width. */
export function framed(def: SectionDefinition, className: string): SectionDefinition {
  return {
    schema: def.schema,
    Component: (props) => (
      <div className={className} style={{ color: 'var(--zs-color-text)' }}>
        <def.Component {...props} />
      </div>
    ),
  };
}

type FieldChange = ((key: string, value: string) => void) | undefined;

/** Section frame: side padding, page width and the section's own colours. */
export function ShopShell({ settings, children }: { settings: { backgroundColor?: string; textColor?: string }; children: ReactNode }) {
  return (
    <section
      className="px-4 py-10 md:px-8 md:py-16"
      style={{ backgroundColor: settings.backgroundColor || undefined, color: settings.textColor || 'var(--zs-color-text,#111111)' }}
    >
      <div className="mx-auto max-w-[1320px]">{children}</div>
    </section>
  );
}

/** Heading on the left, anything (tabs, a link) on the right. */
export function ShopTitle({ heading, text, onFieldChange, children }: { heading?: string; text?: string; onFieldChange?: FieldChange; children?: ReactNode }) {
  if (!heading && !text && !children && !onFieldChange) return null;
  return (
    <div className="mb-6 flex flex-col gap-4 md:mb-9 md:flex-row md:items-end md:justify-between md:gap-10">
      <div className="max-w-2xl">
        {heading || onFieldChange ? (
          <Editable as="h2" fieldKey="heading" value={heading ?? ''} onFieldChange={onFieldChange} className="leading-[1.05]" style={{ fontSize: 'clamp(28px, 3.4cqw, 44px)', textWrap: 'balance' }} />
        ) : null}
        {text || onFieldChange ? <Editable as="p" fieldKey="text" value={text ?? ''} onFieldChange={onFieldChange} className="mt-2.5 text-[15px] leading-relaxed opacity-70" /> : null}
      </div>
      {children}
    </div>
  );
}

/** A block's change handler in the builder, undefined on the live store. */
export function blockChange(block: PageBlock, onBlockFieldChange: SectionComponentProps['onBlockFieldChange']): FieldChange {
  return onBlockFieldChange ? (key, value) => onBlockFieldChange(block.id, key, value) : undefined;
}

/** Splits a multi-line setting (plain or rich text) into clean lines. */
export function settingLines(value?: string): string[] {
  return (value ?? '')
    .split(/\n|<br\s*\/?>|<\/p>|<\/li>/i)
    .map((line) => line.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim())
    .filter(Boolean);
}
