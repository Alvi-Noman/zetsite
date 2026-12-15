import type { SectionComponentProps, SectionSchema } from './types.js';

/**
 * Scrolling ticker band ("marquee") — the running text strip used by
 * streetwear and drop-culture stores between sections. Shared by every theme.
 */

export interface MarqueeSettings {
  items: { text: string }[];
  separator: 'star' | 'dot' | 'slash' | 'asterisk' | 'none';
  speed: number;
  direction: 'left' | 'right';
  size: 'sm' | 'md' | 'lg' | 'xl';
  font: 'heading' | 'body';
  uppercase: boolean;
  backgroundColor: string;
  textColor: string;
  tilt: number;
  borders: boolean;
  pauseOnHover: boolean;
}

const SEPARATORS: Record<MarqueeSettings['separator'], string> = {
  star: '✦',
  dot: '•',
  slash: '/',
  asterisk: '✱',
  none: '',
};

const SIZE: Record<MarqueeSettings['size'], { font: string; pad: string; gap: string }> = {
  sm: { font: 'clamp(12px, 1.1vw, 14px)', pad: '10px', gap: '20px' },
  md: { font: 'clamp(16px, 1.8vw, 22px)', pad: '14px', gap: '28px' },
  lg: { font: 'clamp(26px, 3.4vw, 44px)', pad: '18px', gap: '36px' },
  xl: { font: 'clamp(40px, 6vw, 88px)', pad: '20px', gap: '48px' },
};

export const marqueeSchema: SectionSchema = {
  type: 'marquee',
  label: 'Scrolling text',
  fields: [
    {
      key: 'items',
      type: 'repeater',
      label: 'Messages',
      tab: 'content',
      itemFields: [{ key: 'text', type: 'text', label: 'Text' }],
      itemDefault: { text: 'New message' },
    },
    {
      key: 'separator',
      type: 'select',
      label: 'Separator',
      tab: 'content',
      display: 'buttons',
      options: [
        { label: '✦', value: 'star' },
        { label: '•', value: 'dot' },
        { label: '/', value: 'slash' },
        { label: '✱', value: 'asterisk' },
        { label: 'None', value: 'none' },
      ],
    },
    {
      key: 'size',
      type: 'select',
      label: 'Text size',
      tab: 'style',
      display: 'buttons',
      options: [
        { label: 'S', value: 'sm' },
        { label: 'M', value: 'md' },
        { label: 'L', value: 'lg' },
        { label: 'XL', value: 'xl' },
      ],
    },
    {
      key: 'font',
      type: 'select',
      label: 'Font',
      tab: 'style',
      display: 'buttons',
      options: [
        { label: 'Heading font', value: 'heading' },
        { label: 'Body font', value: 'body' },
      ],
    },
    { key: 'uppercase', type: 'boolean', label: 'Uppercase', tab: 'style' },
    { key: 'backgroundColor', type: 'color', label: 'Background', tab: 'style' },
    { key: 'textColor', type: 'color', label: 'Text color', tab: 'style' },
    { key: 'borders', type: 'boolean', label: 'Top & bottom border', tab: 'style' },
    { key: 'tilt', type: 'number', label: 'Tilt', min: -4, max: 4, step: 0.5, unit: '°', tab: 'style', help: 'Angle the band for a sticker-tape look.' },
    { key: 'speed', type: 'number', label: 'Loop duration', min: 8, max: 90, step: 1, unit: 's', tab: 'advanced', help: 'Lower is faster.' },
    {
      key: 'direction',
      type: 'select',
      label: 'Direction',
      tab: 'advanced',
      display: 'buttons',
      options: [
        { label: '← Left', value: 'left' },
        { label: 'Right →', value: 'right' },
      ],
    },
    { key: 'pauseOnHover', type: 'boolean', label: 'Pause on hover', tab: 'advanced' },
  ],
  defaultSettings: {
    items: [{ text: 'Free delivery over ৳3,000' }, { text: 'New drop every Friday' }, { text: 'Cash on delivery' }],
    separator: 'star',
    speed: 30,
    direction: 'left',
    size: 'lg',
    font: 'heading',
    uppercase: true,
    backgroundColor: '#111111',
    textColor: '#ffffff',
    tilt: 0,
    borders: false,
    pauseOnHover: true,
  },
};

const MARQUEE_CSS = `
@keyframes zs-marquee{from{transform:translate3d(0,0,0)}to{transform:translate3d(-50%,0,0)}}
.zs-marquee-track{display:flex;width:max-content;animation:zs-marquee var(--zs-mq-speed,30s) linear infinite;will-change:transform}
.zs-marquee[data-dir="right"] .zs-marquee-track{animation-direction:reverse}
.zs-marquee[data-pause="true"]:hover .zs-marquee-track{animation-play-state:paused}
@media (prefers-reduced-motion: reduce){.zs-marquee-track{animation:none}}
`;

export function Marquee({ settings }: SectionComponentProps<MarqueeSettings>) {
  const texts = (Array.isArray(settings.items) ? settings.items : []).map((i) => i?.text?.trim()).filter((t): t is string => !!t);
  const list = texts.length ? texts : ['Add your message'];
  // Each half of the track must be wider than the screen, so short lists repeat.
  const repeat = Math.max(1, Math.ceil(10 / list.length));
  const run = Array.from({ length: repeat }, () => list).flat();
  const size = SIZE[settings.size] ?? SIZE.lg;
  const sep = SEPARATORS[settings.separator] ?? '';
  const tilt = Math.max(-4, Math.min(4, Number(settings.tilt) || 0));
  const speed = Math.max(8, Math.min(90, Number(settings.speed) || 30));

  const half = (key: string) => (
    <div key={key} className="flex shrink-0 items-center" aria-hidden={key === 'b' ? true : undefined} style={{ gap: size.gap, paddingRight: size.gap }}>
      {run.map((t, i) => (
        <span key={i} className="flex shrink-0 items-center whitespace-nowrap" style={{ gap: size.gap }}>
          <span>{t}</span>
          {sep ? <span aria-hidden style={{ opacity: 0.85, fontSize: '0.7em' }}>{sep}</span> : null}
        </span>
      ))}
    </div>
  );

  return (
    <section className="overflow-hidden" style={tilt ? { paddingBlock: `${Math.abs(tilt) * 10}px` } : undefined}>
      <style>{MARQUEE_CSS}</style>
      <div
        className="zs-marquee overflow-hidden"
        data-dir={settings.direction === 'right' ? 'right' : 'left'}
        data-pause={settings.pauseOnHover ? 'true' : 'false'}
        style={{
          backgroundColor: settings.backgroundColor || '#111111',
          color: settings.textColor || '#ffffff',
          borderBlock: settings.borders ? '2px solid currentColor' : undefined,
          transform: tilt ? `rotate(${tilt}deg) scale(1.06)` : undefined,
          ['--zs-mq-speed' as string]: `${speed}s`,
        }}
      >
        <div
          className="zs-marquee-track"
          style={{
            paddingBlock: size.pad,
            fontSize: size.font,
            lineHeight: 1,
            fontFamily: settings.font === 'body' ? 'var(--zs-font-body, inherit)' : 'var(--zs-font-heading, inherit)',
            fontWeight: settings.font === 'body' ? 600 : 700,
            textTransform: settings.uppercase ? 'uppercase' : undefined,
            letterSpacing: settings.uppercase ? '0.02em' : undefined,
          }}
        >
          {half('a')}
          {half('b')}
        </div>
      </div>
    </section>
  );
}
