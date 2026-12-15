import type { SectionComponentProps, SectionSchema } from '@zetsite/theme-kit';
import { ALIGN_FIELD, WIDTH_FIELD, gapField, ALIGN_CLASS, widthClass, ICON_MAP, ResponsiveImage, type ContentAlign, type ContentWidth } from '@zetsite/theme-kit';

export interface MultiColumnSettings {
  columns: number;
  align: ContentAlign;
  width: ContentWidth;
  gap: number;
  imageShape: 'circle' | 'square';
  buttonText: string;
  buttonUrl: string;
  variant: 'boxes' | 'strip';
  backgroundColor: string;
  textColor: string;
}

export const multiColumnSchema: SectionSchema = {
  type: 'multiColumn',
  label: 'Multi-column',
  allowedBlockTypes: ['heading', 'column'],
  defaultBlocks: [
    { type: 'heading', settings: { text: 'Why choose us', size: 'md' } },
    { type: 'column', settings: {} },
    { type: 'column', settings: {} },
    { type: 'column', settings: {} },
  ],
  fields: [
    { key: 'buttonText', type: 'text', label: 'Button text (optional)', default: '', tab: 'content' },
    { key: 'buttonUrl', type: 'url', label: 'Button link', default: '', tab: 'content' },
    { key: 'columns', type: 'number', label: 'Columns', default: 3, tab: 'style' },
    {
      key: 'imageShape',
      type: 'select',
      label: 'Image shape',
      default: 'square',
      tab: 'style',
      options: [
        { label: 'Circle', value: 'circle' },
        { label: 'Square', value: 'square' },
      ],
    },
    {
      key: 'variant',
      type: 'select',
      label: 'Card style',
      default: 'boxes',
      tab: 'style',
      display: 'buttons',
      options: [
        { label: 'Framed boxes', value: 'boxes' },
        { label: 'Divided strip', value: 'strip' },
      ],
    },
    { key: 'backgroundColor', type: 'color', label: 'Background', default: '#0B0B0C', tab: 'style' },
    { key: 'textColor', type: 'color', label: 'Text color', default: '#ffffff', tab: 'style' },
    ALIGN_FIELD,
    WIDTH_FIELD,
    gapField(16),
  ],
  defaultSettings: {
    columns: 3,
    align: 'left',
    width: 'page',
    gap: 16,
    imageShape: 'square',
    buttonText: '',
    buttonUrl: '',
    variant: 'boxes',
    backgroundColor: '#0B0B0C',
    textColor: '#ffffff',
  },
};

interface ColumnData {
  mediaType?: 'image' | 'icon';
  imageUrl?: string;
  iconName?: string;
  heading?: string;
  text?: string;
  linkUrl?: string;
}

export function MultiColumn({ settings, blocks, renderBlocks }: SectionComponentProps<MultiColumnSettings>) {
  const columns = (blocks ?? []).filter((b) => b.type === 'column').map((b) => b.settings as ColumnData);
  const alignKey = settings.align ?? 'left';
  const align = ALIGN_CLASS[alignKey] ?? ALIGN_CLASS.left;
  const strip = settings.variant === 'strip';
  const count = Math.max(1, settings.columns || 3);
  const centred = alignKey === 'center';

  return (
    <section className="px-5 py-14 md:px-10 md:py-20" style={{ backgroundColor: settings.backgroundColor || '#0B0B0C', color: settings.textColor || '#ffffff' }}>
      <div className={`mx-auto ${widthClass(settings.width, 'max-w-7xl')}`}>
        {(blocks ?? []).some((b) => b.type === 'heading') ? <div className={`mb-10 flex flex-col ${align}`}>{renderBlocks?.((b) => b.type === 'heading')}</div> : null}
        <div
          className="grid"
          // Strip: each cell's 1px outline overlaps its neighbour's into a 2px rule at
          // any column count, and still frames each cell when phones add a gap.
          style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))`, gap: strip ? 0 : settings.gap ?? 16, ...(strip ? { margin: 1 } : {}) }}
        >
          {columns.map((col, i) => {
            const Icon = col.iconName ? ICON_MAP[col.iconName] : undefined;
            const content = (
              <div
                className={`group flex h-full flex-col gap-3 transition-colors duration-150 ${align} ${
                  strip ? 'px-5 py-6' : 'border border-white/15 bg-white/[0.03] p-6 transition-colors hover:border-transparent hover:bg-[var(--zs-color-accent,#FF3D2E)] hover:text-white'
                }`}
                style={strip ? { outline: '1px solid currentColor' } : undefined}
              >
                {col.mediaType === 'image' && col.imageUrl ? (
                  <ResponsiveImage src={col.imageUrl} alt="" className={`h-16 w-16 object-cover ${settings.imageShape === 'circle' ? 'rounded-full' : ''} ${centred ? 'mx-auto' : ''}`} />
                ) : col.mediaType !== 'image' && Icon ? (
                  <div className={`flex h-11 w-11 items-center justify-center bg-[var(--zs-color-accent,#FF3D2E)] text-white ${centred ? 'mx-auto' : ''}`}>
                    <Icon size={20} strokeWidth={2.25} />
                  </div>
                ) : null}
                <h3 className="text-lg font-extrabold uppercase leading-tight tracking-wide md:text-xl">{col.heading}</h3>
                {col.text ? <p className="text-sm leading-relaxed opacity-70">{col.text}</p> : null}
              </div>
            );
            return col.linkUrl ? (
              <a key={i} href={col.linkUrl}>
                {content}
              </a>
            ) : (
              <div key={i}>{content}</div>
            );
          })}
        </div>
        {settings.buttonText ? (
          <div className={`mt-10 flex ${alignKey === 'right' ? 'justify-end' : centred ? 'justify-center' : 'justify-start'}`}>
            <a href={settings.buttonUrl || '/'} className="inline-block bg-[var(--zs-color-accent,#FF3D2E)] px-7 py-4 text-sm font-extrabold uppercase tracking-widest text-white">
              {settings.buttonText}
            </a>
          </div>
        ) : null}
      </div>
    </section>
  );
}
