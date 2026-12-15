import type { SectionComponentProps, SectionSchema } from '@zetsite/theme-kit';
import { Editable } from '@zetsite/theme-kit';

export interface ButtonSettings {
  text: string;
  url: string;
}

export const buttonSchema: SectionSchema = {
  type: 'button',
  label: 'Button',
  fields: [
    { key: 'text', type: 'text', label: 'Button text', default: 'Shop now', tab: 'content' },
    { key: 'url', type: 'url', label: 'Link', default: '/', tab: 'content' },
  ],
  defaultSettings: { text: 'Shop now', url: '/' },
};

export function Button({ settings, onFieldChange }: SectionComponentProps<ButtonSettings>) {
  if (!settings.text) return null;
  return (
    <a
      href={settings.url || '/'}
      onClick={onFieldChange ? (e) => e.preventDefault() : undefined}
      className="inline-block rounded-full bg-[color:var(--zs-color-accent,#d97706)] px-8 py-3.5 text-sm font-bold text-white shadow-lg shadow-[color:color-mix(in_srgb,var(--zs-color-accent,#d97706)_25%,transparent)] transition-all hover:-translate-y-0.5 hover:bg-[color:color-mix(in_srgb,var(--zs-color-accent,#d97706)_82%,black)] hover:shadow-xl hover:shadow-[color:color-mix(in_srgb,var(--zs-color-accent,#d97706)_30%,transparent)]"
    >
      <Editable as="span" fieldKey="text" value={settings.text} onFieldChange={onFieldChange} />
    </a>
  );
}
