// Visual language for the modern landing-page sections (lp*). One section
// component renders every template; a template's `style` picks the tokens
// below, and its design settings (colours, fonts, radius) do the rest via the
// --zs-* CSS variables. All colours are derived from those variables so a
// dark template and a light one share the same markup.
import type { CSSProperties } from 'react';
import type { SettingField } from '../types.js';

export type LandingStyle =
  | 'minimal'
  | 'editorial'
  | 'press'
  | 'tech'
  | 'playful'
  | 'clinical'
  | 'bold'
  | 'classic'
  | 'athletic'
  | 'noir';

export const LANDING_STYLE_OPTIONS: { label: string; value: LandingStyle }[] = [
  { label: 'Minimal', value: 'minimal' },
  { label: 'Editorial', value: 'editorial' },
  { label: 'Press', value: 'press' },
  { label: 'Tech', value: 'tech' },
  { label: 'Playful', value: 'playful' },
  { label: 'Clinical', value: 'clinical' },
  { label: 'Bold', value: 'bold' },
  { label: 'Classic', value: 'classic' },
  { label: 'Athletic', value: 'athletic' },
  { label: 'Noir', value: 'noir' },
];

export const BG = 'var(--zs-color-bg,#ffffff)';
export const FG = 'var(--zs-color-text,#111111)';
export const PRI = 'var(--zs-color-primary,#111111)';
export const ACC = 'var(--zs-color-accent,#111111)';
export const tint = (pct = 5) => `color-mix(in srgb, ${FG} ${pct}%, ${BG})`;
export const line = (pct = 14) => `color-mix(in srgb, ${FG} ${pct}%, transparent)`;
export const wash = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;

export interface LandingTokens {
  eyebrow: 'caps' | 'italic' | 'pill' | 'mono' | 'rule' | 'tag';
  card: 'line' | 'fill' | 'shadow' | 'hard' | 'plain' | 'pastel' | 'glass';
  /** Card corner radius, px. */
  radius: number;
  /** Image corner radius, px. */
  media: number;
  scale: 'md' | 'lg' | 'xl';
  /** Section intros centred (else left-aligned). */
  center: boolean;
  /** The highlight band (stats, final CTA, tags). */
  bandBg: string;
  bandFg: string;
  numerals: 'serif' | 'mono' | 'heavy';
  /** Primary CTA background / text. */
  ctaBg: string;
  ctaFg: string;
}

export const LANDING_TOKENS: Record<LandingStyle, LandingTokens> = {
  minimal: { eyebrow: 'caps', card: 'line', radius: 4, media: 4, scale: 'lg', center: false, bandBg: FG, bandFg: BG, numerals: 'heavy', ctaBg: PRI, ctaFg: '#ffffff' },
  editorial: { eyebrow: 'italic', card: 'plain', radius: 0, media: 0, scale: 'xl', center: true, bandBg: tint(6), bandFg: FG, numerals: 'serif', ctaBg: PRI, ctaFg: '#ffffff' },
  press: { eyebrow: 'tag', card: 'line', radius: 4, media: 4, scale: 'lg', center: true, bandBg: PRI, bandFg: '#ffffff', numerals: 'heavy', ctaBg: PRI, ctaFg: '#ffffff' },
  tech: { eyebrow: 'mono', card: 'glass', radius: 16, media: 16, scale: 'lg', center: true, bandBg: `linear-gradient(120deg, ${PRI}, ${ACC})`, bandFg: '#ffffff', numerals: 'mono', ctaBg: `linear-gradient(120deg, ${PRI}, ${ACC})`, ctaFg: '#ffffff' },
  playful: { eyebrow: 'pill', card: 'pastel', radius: 24, media: 24, scale: 'lg', center: true, bandBg: ACC, bandFg: PRI, numerals: 'heavy', ctaBg: PRI, ctaFg: '#ffffff' },
  clinical: { eyebrow: 'pill', card: 'shadow', radius: 16, media: 20, scale: 'lg', center: true, bandBg: PRI, bandFg: '#ffffff', numerals: 'heavy', ctaBg: PRI, ctaFg: '#ffffff' },
  bold: { eyebrow: 'tag', card: 'hard', radius: 0, media: 0, scale: 'xl', center: false, bandBg: ACC, bandFg: PRI, numerals: 'heavy', ctaBg: PRI, ctaFg: '#ffffff' },
  classic: { eyebrow: 'caps', card: 'fill', radius: 0, media: 0, scale: 'lg', center: true, bandBg: tint(5), bandFg: FG, numerals: 'heavy', ctaBg: PRI, ctaFg: '#ffffff' },
  athletic: { eyebrow: 'rule', card: 'line', radius: 0, media: 0, scale: 'xl', center: false, bandBg: ACC, bandFg: '#ffffff', numerals: 'heavy', ctaBg: ACC, ctaFg: '#ffffff' },
  noir: { eyebrow: 'caps', card: 'line', radius: 0, media: 0, scale: 'xl', center: true, bandBg: tint(7), bandFg: FG, numerals: 'serif', ctaBg: ACC, ctaFg: '#111111' },
};

export function landingStyleField(defaultStyle: LandingStyle = 'minimal'): SettingField {
  return { key: 'style', type: 'select', label: 'Design style', default: defaultStyle, tab: 'style', options: LANDING_STYLE_OPTIONS };
}

export function resolveLandingStyle(value: unknown): LandingStyle {
  return typeof value === 'string' && value in LANDING_TOKENS ? (value as LandingStyle) : 'minimal';
}

export function tokensOf(settings: { style?: unknown }): LandingTokens & { style: LandingStyle } {
  const style = resolveLandingStyle(settings.style);
  return { ...LANDING_TOKENS[style], style };
}

/** Section h2 size per scale. */
export const H2: Record<LandingTokens['scale'], string> = {
  md: 'text-3xl md:text-4xl leading-[1.1]',
  lg: 'text-3xl md:text-5xl leading-[1.05]',
  xl: 'text-4xl md:text-6xl leading-[0.98]',
};

/** Hero h1 size per scale. */
export const H1: Record<LandingTokens['scale'], string> = {
  md: 'text-4xl md:text-6xl leading-[1.05]',
  lg: 'text-5xl md:text-7xl leading-[1]',
  xl: 'text-[2.2rem] sm:text-5xl md:text-8xl leading-[0.92]',
};

const PASTEL = ['#FDE7C7', '#DDEFD3', '#F9D9E0', '#DCE7FA', '#F3E1FB', '#FFF0B8'];

/** Inline style for a card in the given style. `i` picks a pastel. */
export function cardStyle(t: LandingTokens, i = 0): CSSProperties {
  const r = { borderRadius: t.radius };
  switch (t.card) {
    case 'line':
      return { ...r, border: `1px solid ${line()}` };
    case 'fill':
      return { ...r, backgroundColor: tint(5) };
    case 'shadow':
      return { ...r, backgroundColor: BG, border: `1px solid ${line(8)}`, boxShadow: '0 1px 2px rgba(0,0,0,.04), 0 12px 32px -12px rgba(0,0,0,.12)' };
    case 'hard':
      return { ...r, border: `2px solid ${FG}`, boxShadow: `5px 5px 0 0 ${FG}`, backgroundColor: BG };
    case 'pastel':
      return { ...r, backgroundColor: PASTEL[i % PASTEL.length], color: '#2A1A10' };
    case 'glass':
      return { ...r, border: `1px solid ${line(12)}`, backgroundColor: wash(FG, 4), backdropFilter: 'blur(8px)' };
    default:
      return r;
  }
}

/** Numeral class/style for counters and step numbers. */
export function numeralClass(t: LandingTokens): string {
  if (t.numerals === 'serif') return 'zs-font-heading italic font-normal';
  if (t.numerals === 'mono') return 'font-mono font-semibold tracking-tight';
  return 'zs-font-heading font-black tracking-tight';
}

export function parseMoney(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v !== 'string') return null;
  const n = Number(v.replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function lines(v: unknown): string[] {
  return typeof v === 'string' ? v.split('\n').map((s) => s.trim()).filter(Boolean) : [];
}
