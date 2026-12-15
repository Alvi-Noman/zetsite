import type { SectionComponentProps, SectionSchema } from '@zetsite/theme-kit';
import { Editable } from '@zetsite/theme-kit';

export interface HeadingSettings {
  text: string;
  size: 'sm' | 'md' | 'lg';
}

export const headingSchema: SectionSchema = {
  type: 'heading',
  label: 'Heading',
  fields: [
    { key: 'text', type: 'text', label: 'Text', default: 'Heading', tab: 'content' },
    {
      key: 'size',
      type: 'select',
      label: 'Size',
      default: 'md',
      tab: 'style',
      options: [
        { label: 'Small', value: 'sm' },
        { label: 'Medium', value: 'md' },
        { label: 'Large', value: 'lg' },
      ],
    },
  ],
  defaultSettings: { text: 'Heading', size: 'md' },
};

const SIZE_CLASS: Record<HeadingSettings['size'], string> = {
  sm: 'font-black uppercase tracking-wide',
  md: 'font-black uppercase',
  lg: 'font-black uppercase',
};

// Fluid display sizes: Bold headlines scale with the page, poster-style.
const SIZE_STYLE: Record<HeadingSettings['size'], { fontSize: string; lineHeight: number }> = {
  sm: { fontSize: 'clamp(20px, 2.2cqw, 28px)', lineHeight: 1 },
  md: { fontSize: 'clamp(34px, 5cqw, 68px)', lineHeight: 0.92 },
  lg: { fontSize: 'clamp(42px, 7.5cqw, 112px)', lineHeight: 0.88 },
};

export function Heading({ settings, onFieldChange }: SectionComponentProps<HeadingSettings>) {
  return (
    <Editable
      as="h2"
      fieldKey="text"
      value={settings.text}
      onFieldChange={onFieldChange}
      className={`${SIZE_CLASS[settings.size] ?? SIZE_CLASS.md} text-current block`}
      style={SIZE_STYLE[settings.size] ?? SIZE_STYLE.md}
    />
  );
}
