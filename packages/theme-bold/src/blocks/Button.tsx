import type { SectionComponentProps, SectionSchema } from '@zetsite/theme-kit';
import { Editable } from '@zetsite/theme-kit';

export interface ButtonSettings {
  text: string;
  url: string;
  variant?: 'dark' | 'light' | 'accent' | 'outline';
}

const VARIANT_CLASS: Record<NonNullable<ButtonSettings['variant']>, string> = {
  dark: 'bg-black text-white border-2 border-black',
  light: 'bg-white text-black border-2 border-white',
  accent: 'bg-[var(--zs-color-accent,#D4FF3F)] text-black border-2 border-black',
  outline: 'bg-transparent text-current border-2 border-current hover:bg-black hover:text-white',
};

export const buttonSchema: SectionSchema = {
  type: 'button',
  label: 'Button',
  fields: [
    { key: 'text', type: 'text', label: 'Button text', default: 'Shop now', tab: 'content' },
    { key: 'url', type: 'url', label: 'Link', default: '/', tab: 'content' },
    {
      key: 'variant',
      type: 'select',
      label: 'Style',
      default: 'dark',
      tab: 'content',
      display: 'buttons',
      options: [
        { label: 'Black', value: 'dark' },
        { label: 'White', value: 'light' },
        { label: 'Accent', value: 'accent' },
        { label: 'Outline', value: 'outline' },
      ],
    },
  ],
  defaultSettings: { text: 'Shop now', url: '/', variant: 'dark' },
};

export function Button({ settings, onFieldChange }: SectionComponentProps<ButtonSettings>) {
  if (!settings.text) return null;
  return (
    <a
      href={settings.url || '/'}
      onClick={onFieldChange ? (e) => e.preventDefault() : undefined}
      className={`inline-flex items-center gap-3 px-8 py-4 text-sm font-extrabold uppercase tracking-[0.12em] ${VARIANT_CLASS[settings.variant ?? 'dark'] ?? VARIANT_CLASS.dark}`}
      style={settings.variant === 'outline' ? { boxShadow: 'none' } : settings.variant === 'accent' ? { ['--zs-btn-shadow' as string]: '#000000' } : undefined}
    >
      <Editable as="span" fieldKey="text" value={settings.text} onFieldChange={onFieldChange} />
      <span aria-hidden>→</span>
    </a>
  );
}
