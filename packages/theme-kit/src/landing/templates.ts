// Landing-page template catalogue: two categories (Lookbook, Problem Solver),
// each with a "your store style" entry derived from the active storefront
// theme plus off-brand templates. A template is a style (visual tokens), a
// design (colours/fonts) and a recipe (which sections, in which order).
// `buildLandingSections` turns a template + product into page sections; the
// builder uses it both for live previews (with a demo product) and to create
// the real page.
import type { ZetThemeId } from '@zetsite/shared';
import { ZET_THEME_IDS } from '@zetsite/shared/zetThemes';
import type { ThemeGlobalSettings, ThemeId } from '../types.js';
import { DEMO_PHOTOS, demoImage, type StarterTemplateSection } from '../defaultHomepage.js';
import type { LandingStyle } from './styles.js';

export type LandingCategory = 'lookbook' | 'product-launch';
export type LandingRecipe = 'campaign' | 'editorial' | 'drop' | 'pas' | 'clinical' | 'story' | 'direct' | 'offer' | 'proof';

export interface LandingTemplate {
  id: string;
  category: LandingCategory;
  name: string;
  blurb: string;
  style: LandingStyle;
  recipe: LandingRecipe;
  design: ThemeGlobalSettings;
  /** Hero layout override (else the recipe's default). */
  hero?: 'split' | 'fullbleed' | 'editorial' | 'centered';
  /** Set on the entry generated from the store's own theme. */
  matchesStore?: boolean;
}

export interface LandingProductInput {
  title: string;
  /** Storefront handle, bound to the order section. */
  handle?: string;
  description?: string;
  images: string[];
  price?: number;
  compareAtPrice?: number;
}

export const LANDING_CATEGORIES: { id: LandingCategory; name: string; blurb: string }[] = [
  { id: 'product-launch', name: 'Problem Solver', blurb: 'Conversion pages for products that fix something — pain points, proof, comparison and a guarantee.' },
  { id: 'lookbook', name: 'Lookbook', blurb: 'Lifestyle-led pages that sell the look and the feeling — big imagery, editorial pacing, story first.' },
];

/** Which landing style best matches each storefront theme. */
export const STORE_THEME_LANDING_STYLE: Record<ThemeId, LandingStyle> = {
  minimal: 'minimal',
  editorial: 'editorial',
  advertorial: 'press',
  funnel: 'tech',
  'ad-funnel': 'playful',
  'conversion-pro': 'clinical',
  bold: 'bold',
  classic: 'classic',
  gym: 'athletic',
  organic: 'playful',
  gadget: 'minimal',
  lookbook: 'editorial',
  'product-launch': 'clinical',
  ...(Object.fromEntries(ZET_THEME_IDS.map((id) => [id, 'classic'])) as Record<ZetThemeId, LandingStyle>),
};

// -----------------------------------------------------------------------------
// Designs

const d = (
  colors: ThemeGlobalSettings['colors'],
  fonts: ThemeGlobalSettings['fonts'],
  typography: ThemeGlobalSettings['typography'],
  buttons: ThemeGlobalSettings['buttons'],
  media: number,
): ThemeGlobalSettings => ({ colors, fonts, typography, buttons, media: { radius: media } });

export const LANDING_TEMPLATES: LandingTemplate[] = [
  // ---- Lookbook
  {
    id: 'lb-atelier',
    category: 'lookbook',
    name: 'Atelier',
    blurb: 'Cream paper, a fine serif and slow editorial pacing — a fashion-magazine feature for one product.',
    style: 'editorial',
    recipe: 'editorial',
    design: d(
      { primary: '#1C1917', background: '#FBF8F3', text: '#1C1917', accent: '#8A6A3B' },
      { heading: 'Cormorant Garamond', body: 'Jost', button: 'Jost', nav: 'Jost' },
      { headingWeight: 500, headingTracking: -0.01 },
      { radius: 0, case: 'uppercase', weight: 500, tracking: 0.16, shadow: 'none' },
      0,
    ),
  },
  {
    id: 'lb-campaign',
    category: 'lookbook',
    name: 'Campaign',
    blurb: 'Full-bleed campaign hero, tight black-and-white type and an asymmetric look grid.',
    style: 'minimal',
    recipe: 'campaign',
    design: d(
      { primary: '#0A0A0A', background: '#ffffff', text: '#0A0A0A', accent: '#0A0A0A' },
      { heading: 'Inter', body: 'Inter' },
      { headingWeight: 600, headingTracking: -0.04 },
      { radius: 0, case: 'none', weight: 600, shadow: 'none' },
      0,
    ),
  },
  {
    id: 'lb-riviera',
    hero: 'centered',
    category: 'lookbook',
    name: 'Riviera',
    blurb: 'Sun-washed sand tones, a soft serif and terracotta accents for resort and summer edits.',
    style: 'classic',
    recipe: 'campaign',
    design: d(
      { primary: '#2B2620', background: '#F4EFE6', text: '#2B2620', accent: '#C2603A' },
      { heading: 'Instrument Serif', body: 'Outfit' },
      { headingWeight: 400, headingTracking: -0.01 },
      { radius: 999, case: 'none', weight: 600, shadow: 'none' },
      0,
    ),
  },
  {
    id: 'lb-noir',
    category: 'lookbook',
    name: 'Noir',
    blurb: 'Near-black canvas, Bodoni headlines and champagne details — luxury after dark.',
    style: 'noir',
    recipe: 'editorial',
    design: d(
      { primary: '#F2EDE4', background: '#0E0D0C', text: '#F2EDE4', accent: '#C9A96E' },
      { heading: 'Bodoni Moda', body: 'Jost', button: 'Jost', nav: 'Jost' },
      { headingWeight: 400, headingTracking: -0.01 },
      { radius: 0, case: 'uppercase', weight: 500, tracking: 0.18, shadow: 'none' },
      0,
    ),
  },
  {
    id: 'lb-street',
    category: 'lookbook',
    name: 'Street Drop',
    blurb: 'Limited-drop energy: heavy Syne caps, electric lime tags and hard-edged cards.',
    style: 'bold',
    recipe: 'drop',
    design: d(
      { primary: '#0A0A0A', background: '#ffffff', text: '#0A0A0A', accent: '#D4FF3F' },
      { heading: 'Syne', body: 'Outfit' },
      { headingWeight: 800, headingCase: 'uppercase', headingTracking: -0.02 },
      { radius: 0, case: 'uppercase', weight: 700, tracking: 0.1, shadow: 'hard' },
      0,
    ),
  },
  {
    id: 'lb-softform',
    hero: 'centered',
    category: 'lookbook',
    name: 'Soft Form',
    blurb: 'Rounded, pastel and friendly — made for kidswear, homeware and feel-good basics.',
    style: 'playful',
    recipe: 'drop',
    design: d(
      { primary: '#2A1A10', background: '#FFFBF5', text: '#2A1A10', accent: '#FFB4A2' },
      { heading: 'Fraunces', body: 'Figtree' },
      { headingWeight: 700, headingTracking: -0.02 },
      { radius: 999, case: 'none', weight: 700, shadow: 'none' },
      24,
    ),
  },
  // ---- Problem Solver
  {
    id: 'ps-clinic',
    category: 'product-launch',
    name: 'Clinic',
    blurb: 'Clean clinical look: results stats, a step-by-step routine, comparison and a guarantee seal.',
    style: 'clinical',
    recipe: 'clinical',
    design: d(
      { primary: '#0F766E', background: '#ffffff', text: '#0B1F1D', accent: '#D97706' },
      { heading: 'Manrope', body: 'Manrope' },
      { headingWeight: 800, headingTracking: -0.03 },
      { radius: 10, case: 'none', weight: 700, shadow: 'soft' },
      20,
    ),
  },
  {
    id: 'ps-fixkit',
    hero: 'fullbleed',
    category: 'product-launch',
    name: 'Fix Kit',
    blurb: 'Dark, techy and gradient-lit — for gadgets and tools that fix an everyday annoyance.',
    style: 'tech',
    recipe: 'pas',
    design: d(
      { primary: '#7C3AED', background: '#0A0A12', text: '#F5F5FA', accent: '#22D3EE' },
      { heading: 'Space Grotesk', body: 'Inter' },
      { headingWeight: 700, headingTracking: -0.03 },
      { radius: 12, case: 'none', weight: 600, shadow: 'none' },
      16,
    ),
  },
  {
    id: 'ps-realstory',
    category: 'product-launch',
    name: 'Real Story',
    blurb: 'Advertorial-style: reads like an article, builds the problem, then lets customers close the sale.',
    style: 'press',
    recipe: 'story',
    design: d(
      { primary: '#BE123C', background: '#ffffff', text: '#111111', accent: '#F43F5E' },
      { heading: 'DM Serif Display', body: 'DM Sans' },
      { headingWeight: 400, headingTracking: -0.01 },
      { radius: 4, case: 'none', weight: 700, shadow: 'none' },
      4,
    ),
  },
  {
    id: 'ps-punchy',
    category: 'product-launch',
    name: 'Punchy',
    blurb: 'Loud condensed caps, hot-orange bands and hard shadows — impossible to scroll past.',
    style: 'bold',
    recipe: 'pas',
    design: d(
      { primary: '#0A0A0A', background: '#ffffff', text: '#0A0A0A', accent: '#FF5C00' },
      { heading: 'Anton', body: 'Archivo', button: 'Archivo', nav: 'Archivo' },
      { headingCase: 'uppercase' },
      { radius: 0, case: 'uppercase', weight: 800, tracking: 0.12, shadow: 'hard' },
      0,
    ),
  },
  {
    id: 'ps-sunny',
    hero: 'centered',
    category: 'product-launch',
    name: 'Sunny',
    blurb: 'Warm, rounded and pastel — friendly problem-solving for wellness, kitchen and family products.',
    style: 'playful',
    recipe: 'pas',
    design: d(
      { primary: '#3B2416', background: '#FFFBF5', text: '#2A1A10', accent: '#F59E0B' },
      { heading: 'Fraunces', body: 'Figtree' },
      { headingWeight: 700, headingTracking: -0.02, headingCase: 'none' },
      { radius: 999, case: 'none', weight: 700, shadow: 'hard' },
      24,
    ),
  },
  {
    id: 'ps-performance',
    hero: 'split',
    category: 'product-launch',
    name: 'Performance',
    blurb: 'Athletic and dark with red accents — for supplements, fitness gear and recovery tools.',
    style: 'athletic',
    recipe: 'clinical',
    design: d(
      { primary: '#FF3D2E', background: '#0B0B0C', text: '#F4F4F5', accent: '#FF3D2E' },
      { heading: 'Big Shoulders Display', body: 'Barlow', button: 'Barlow', nav: 'Barlow' },
      { headingWeight: 900, headingCase: 'uppercase', headingTracking: 0.01 },
      { radius: 0, case: 'uppercase', weight: 800, tracking: 0.12, shadow: 'none' },
      0,
    ),
  },
  // ---- Problem Solver: standard layouts (not tied to any store theme)
  {
    id: 'ps-classic-cod',
    hero: 'centered',
    category: 'product-launch',
    name: 'Classic COD',
    blurb: 'The standard cash-on-delivery page: short, clear, order form right after the hero.',
    style: 'minimal',
    recipe: 'direct',
    design: d(
      { primary: '#15803D', background: '#ffffff', text: '#111827', accent: '#DC2626' },
      { heading: 'Poppins', body: 'Poppins' },
      { headingWeight: 700, headingTracking: -0.02 },
      { radius: 8, case: 'none', weight: 600, shadow: 'soft' },
      12,
    ),
  },
  {
    id: 'ps-clean',
    hero: 'split',
    category: 'product-launch',
    name: 'Clean Standard',
    blurb: 'Neutral navy and white that suits almost any product — problem, solution, proof, order.',
    style: 'minimal',
    recipe: 'pas',
    design: d(
      { primary: '#1E3A8A', background: '#ffffff', text: '#0F172A', accent: '#2563EB' },
      { heading: 'Plus Jakarta Sans', body: 'Inter' },
      { headingWeight: 800, headingTracking: -0.03 },
      { radius: 10, case: 'none', weight: 700, shadow: 'none' },
      14,
    ),
  },
  {
    id: 'ps-flash-sale',
    hero: 'split',
    category: 'product-launch',
    name: 'Flash Sale',
    blurb: 'Red-and-yellow offer page: discount up front, price comparison, then the order form.',
    style: 'bold',
    recipe: 'offer',
    design: d(
      { primary: '#DC2626', background: '#ffffff', text: '#111111', accent: '#FACC15' },
      { heading: 'Archivo Black', body: 'Archivo', button: 'Archivo', nav: 'Archivo' },
      { headingCase: 'uppercase', headingTracking: -0.01 },
      { radius: 6, case: 'uppercase', weight: 800, tracking: 0.06, shadow: 'hard' },
      6,
    ),
  },
  {
    id: 'ps-gadget-deal',
    hero: 'split',
    category: 'product-launch',
    name: 'Gadget Deal',
    blurb: 'Bright, crisp and orange-accented — for gadgets, tools and accessories sold on a deal.',
    style: 'tech',
    recipe: 'offer',
    design: d(
      { primary: '#111827', background: '#F9FAFB', text: '#111827', accent: '#F97316' },
      { heading: 'Sora', body: 'Inter' },
      { headingWeight: 700, headingTracking: -0.03 },
      { radius: 12, case: 'none', weight: 600, shadow: 'soft' },
      14,
    ),
  },
  {
    id: 'ps-herbal',
    category: 'product-launch',
    name: 'Herbal',
    blurb: 'Earthy greens and serif headings for natural, herbal and organic products — reviews lead.',
    style: 'classic',
    recipe: 'proof',
    hero: 'split',
    design: d(
      { primary: '#3F6212', background: '#FBFAF5', text: '#1C1917', accent: '#CA8A04' },
      { heading: 'Lora', body: 'Karla' },
      { headingWeight: 700, headingTracking: -0.01 },
      { radius: 8, case: 'none', weight: 700, shadow: 'none' },
      10,
    ),
  },
  {
    id: 'ps-trust-care',
    category: 'product-launch',
    name: 'Trust Care',
    blurb: 'Calm blue and green for health and personal-care products — proof first, then the fix.',
    style: 'clinical',
    recipe: 'proof',
    hero: 'centered',
    design: d(
      { primary: '#1D4ED8', background: '#ffffff', text: '#0F172A', accent: '#10B981' },
      { heading: 'Lexend', body: 'Inter' },
      { headingWeight: 600, headingTracking: -0.02 },
      { radius: 12, case: 'none', weight: 600, shadow: 'soft' },
      16,
    ),
  },
  {
    id: 'ps-glow',
    hero: 'centered',
    category: 'product-launch',
    name: 'Glow',
    blurb: 'Soft rose and elegant serif for beauty and skincare — problem, routine, results.',
    style: 'editorial',
    recipe: 'pas',
    design: d(
      { primary: '#9D174D', background: '#FFF7F9', text: '#2B0F1A', accent: '#EC4899' },
      { heading: 'Playfair Display', body: 'DM Sans' },
      { headingWeight: 600, headingTracking: -0.02 },
      { radius: 999, case: 'none', weight: 600, shadow: 'none' },
      18,
    ),
  },
  {
    id: 'ps-home-helper',
    hero: 'split',
    category: 'product-launch',
    name: 'Home Helper',
    blurb: 'Fresh teal and friendly type for kitchen, cleaning and home products — straight to the order.',
    style: 'classic',
    recipe: 'direct',
    design: d(
      { primary: '#0E7490', background: '#F8FAFC', text: '#0F172A', accent: '#F59E0B' },
      { heading: 'Rubik', body: 'Rubik' },
      { headingWeight: 700, headingTracking: -0.02 },
      { radius: 10, case: 'none', weight: 600, shadow: 'soft' },
      12,
    ),
  },
];

/** The "your store style" entry: the store's own design with matching tokens. */
export function storeStyleTemplate(category: LandingCategory, themeId: ThemeId, themeName: string, design: ThemeGlobalSettings): LandingTemplate {
  const style = STORE_THEME_LANDING_STYLE[themeId] ?? 'minimal';
  const lookbook = category === 'lookbook';
  return {
    id: `store-${category}`,
    category,
    name: `${themeName} style`,
    blurb: `Matches your storefront’s ${themeName} theme — same colours and fonts, with landing-page sections.`,
    style,
    recipe: lookbook ? (style === 'editorial' || style === 'noir' ? 'editorial' : style === 'bold' || style === 'playful' ? 'drop' : 'campaign') : style === 'press' ? 'story' : style === 'clinical' || style === 'athletic' ? 'clinical' : 'pas',
    design,
    hero: style === 'minimal' ? 'split' : style === 'classic' ? 'centered' : undefined,
    matchesStore: true,
  };
}

// -----------------------------------------------------------------------------
// Demo products for previews

const img = (k: keyof typeof DEMO_PHOTOS, w = 1400, h?: number) => demoImage(DEMO_PHOTOS[k], w, h);

export const LANDING_DEMO_PRODUCTS: Record<LandingCategory, LandingProductInput> = {
  lookbook: {
    title: 'The Linen Overshirt',
    description: 'Washed European linen, cut loose and easy for long, warm days.',
    images: [img('knit', 1400, 1750), img('rackNeutral'), img('dressBeach', 1200, 1500), img('flatlay'), img('yellowSet', 1200, 1500), img('teesGreen'), img('shopperBags'), img('storeInterior')],
    price: 3450,
    compareAtPrice: 4200,
  },
  'product-launch': {
    title: 'Restore Night Serum',
    description: 'A lightweight overnight serum that calms redness and repairs your skin barrier while you sleep.',
    images: [img('serum', 1400, 1750), img('amberBottle', 1200, 1200), img('yogaSunset', 1200), img('latte', 1000), img('deskGadgets', 1000)],
    price: 1890,
    compareAtPrice: 2600,
  },
};

const FALLBACK_IMAGES: Record<LandingCategory, string[]> = {
  lookbook: LANDING_DEMO_PRODUCTS.lookbook.images,
  'product-launch': LANDING_DEMO_PRODUCTS['product-launch'].images,
};

// -----------------------------------------------------------------------------
// Recipes

function firstSentence(text: string | undefined, max = 150): string {
  const plain = (text ?? '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!plain) return '';
  const m = plain.match(/^(.+?[.!?])(\s|$)/);
  const s = m ? m[1] : plain;
  return s.length > max ? `${s.slice(0, max - 1).trim()}…` : s;
}

const sec = (type: string, settings: Record<string, unknown>, blocks?: { type: string; settings: Record<string, unknown> }[]): StarterTemplateSection => ({ type, settings, ...(blocks ? { blocks } : {}) });
const blk = (type: string, settings: Record<string, unknown>) => ({ type, settings });

/**
 * Builds a complete landing page for `product` from `template`. Pure — runs
 * in the builder for previews and for creation. Images come from the product
 * first, then category demo photography so no slot is ever empty.
 */
export function buildLandingSections(template: LandingTemplate, product: LandingProductInput, brand = 'Your brand'): StarterTemplateSection[] {
  const style = template.style;
  const pool = [...product.images.filter(Boolean), ...FALLBACK_IMAGES[template.category]];
  const pic = (i: number) => pool[i % pool.length];
  const P = product.title;
  const blurb = firstSentence(product.description) || (template.category === 'lookbook' ? 'Designed for everyday wear, made to last for years.' : 'The simple, proven fix for a problem you deal with every day.');
  const price = product.price ? String(product.price) : '';
  const compareAt = product.compareAtPrice && product.price && product.compareAtPrice > product.price ? String(product.compareAtPrice) : '';
  const base = { style };

  const order = sec('lpOrder', {
    ...base,
    eyebrow: template.category === 'lookbook' ? 'Shop the look' : 'Limited stock',
    heading: template.category === 'lookbook' ? `Make ${P} yours` : `Get ${P} today`,
    text: '',
    productId: product.handle ?? '',
    productTitle: P,
    demoPrice: price,
    imageUrl: pic(0),
    perks: 'Cash on delivery\nFree delivery over ৳2,000\n7-day easy returns\nSecure checkout',
  });
  const footer = sec('lpFooter', { ...base, brand, tagline: template.category === 'lookbook' ? 'Considered pieces for everyday life.' : 'Simple products that solve real problems.', links: 'Shipping\nReturns\nContact\nPrivacy' });
  const reviews = (heading: string, quotes: [string, string, string][]) =>
    sec(
      'lpReviews',
      { ...base, eyebrow: 'Reviews', heading, rating: '4.9', summary: 'from 2,300+ verified reviews' },
      quotes.map(([title, quote, author], i) => blk('lpReview', { rating: 5, title, quote, author, meta: 'Verified buyer', imageUrl: i === 1 || i === 4 ? pic(i + 2) : '' })),
    );

  // ---- Lookbook recipes
  if (template.category === 'lookbook') {
    const looks = sec(
      'lpLookGrid',
      { ...base, eyebrow: 'The lookbook', heading: `${P}, six ways`, text: 'Dressed up, dressed down, and everything in between.', layout: template.recipe === 'editorial' ? 'scroll' : 'asymmetric', tone: 'base', ctaLabel: 'Shop the look', ctaUrl: '#order' },
      ['Weekend in the city', 'Morning coffee', 'Golden hour', 'Layered for evening', 'Off-duty', 'Travel day'].map((caption, i) => blk('lpLook', { imageUrl: pic(i + 1), caption, note: i % 2 ? '' : 'Sizes XS–XL' })),
    );
    const chapters = sec(
      'lpChapters',
      { ...base, eyebrow: 'The story', heading: 'Made slowly, worn endlessly', text: '', tone: 'base' },
      [
        blk('lpChapter', { imageUrl: pic(2), eyebrow: 'Material', heading: 'Chosen by hand', text: `Every ${P} starts with materials we’d wear ourselves — soft from day one and better with every wash.` }),
        blk('lpChapter', { imageUrl: pic(3), eyebrow: 'Fit', heading: 'Cut to move with you', text: 'A relaxed shape that works tucked, untucked or layered — designed around real bodies, not mannequins.' }),
        blk('lpChapter', { imageUrl: pic(4), eyebrow: 'Made to last', heading: 'Built for years, not seasons', text: 'Reinforced seams and colours that hold, so it stays in rotation long after trends move on.' }),
      ],
    );
    const callouts = sec(
      'lpCallouts',
      { ...base, eyebrow: 'In the details', heading: 'Look closer', text: '', imageUrl: pic(0), tone: 'tint' },
      [
        ['Breathable weave', 'Keeps you cool from morning to night.'],
        ['Tonal buttons', 'Small details that feel considered.'],
        ['Relaxed shoulder', 'Drapes naturally, never boxy.'],
        ['Garment washed', 'Soft from the very first wear.'],
      ].map(([title, text]) => blk('lpCallout', { title, text })),
    );
    const lookReviews = reviews('Worn and loved', [
      ['My new favourite', 'The fabric is incredible and it only gets softer. I’ve worn it three times this week.', 'Nadia R.'],
      ['Fits perfectly', 'True to size and the colour is even nicer in person.', 'Tanvir A.'],
      ['Quality you can feel', 'You can tell it’s made well — the stitching and weight are spot on.', 'Sara K.'],
      ['Already ordered another', 'Bought one, came back for a second colour two days later.', 'Imran H.'],
      ['Compliments everywhere', 'Every time I wear it someone asks where it’s from.', 'Mehjabin S.'],
      ['Worth every taka', 'Better than pieces I’ve paid double for.', 'Rafi C.'],
    ]);
    const faq = sec('lpFaq', { ...base, eyebrow: 'FAQ', heading: 'Good to know', text: 'Can’t find your answer? Message us any time.' }, [
      blk('lpQuestion', { question: 'How does the sizing run?', answer: 'True to size with a relaxed fit. Size down for a closer fit.' }),
      blk('lpQuestion', { question: 'How long does delivery take?', answer: 'Inside Dhaka 1–2 days, outside Dhaka 3–5 days.' }),
      blk('lpQuestion', { question: 'Can I return or exchange?', answer: 'Yes — within 7 days, unworn with tags attached.' }),
      blk('lpQuestion', { question: 'How should I care for it?', answer: 'Cold machine wash, line dry. It softens with every wash.' }),
    ]);
    const ticker = sec('lpTicker', { ...base, items: 'Free delivery over ৳2,000\nCash on delivery\n7-day returns\nNew season now in', speed: 45 });
    const closing = sec('lpFinalCta', { ...base, eyebrow: 'Limited run', heading: 'Your new everyday favourite', text: 'Made in small batches — once this run is gone, it’s gone.', ctaLabel: 'Shop now', ctaUrl: '#order', note: 'Free delivery · Cash on delivery available', imageUrl: pic(5), tone: 'band' });

    if (template.recipe === 'editorial') {
      return [
        sec('lpHero', { ...base, layout: template.hero ?? 'editorial', eyebrow: 'The new edit', heading: P, subheading: blurb, imageUrl: pic(0), image2Url: pic(1), price, compareAtPrice: compareAt, rating: '4.9', reviewCount: '2,300+ reviews', ctaLabel: 'Shop now', ctaUrl: '#order', highlights: 'Natural fibres\nMade in small batches\nFree returns' }),
        chapters,
        looks,
        callouts,
        lookReviews,
        order,
        faq,
        footer,
      ];
    }
    if (template.recipe === 'drop') {
      return [
        ticker,
        sec('lpHero', { ...base, layout: template.hero ?? 'split', eyebrow: 'Drop 04 — out now', heading: P, subheading: blurb, imageUrl: pic(0), image2Url: pic(2), price, compareAtPrice: compareAt, rating: '4.9', reviewCount: '2,300+ reviews', badge: 'Limited', ctaLabel: 'Cop it now', ctaUrl: '#order', secondaryLabel: 'See the lookbook', secondaryUrl: '#details' }),
        sec('lpStats', { ...base, eyebrow: 'The drop', heading: '', note: '', tone: 'band' }, [
          blk('lpStat', { value: '500', label: 'pieces in this run' }),
          blk('lpStat', { value: '6', label: 'colourways' }),
          blk('lpStat', { value: '48h', label: 'average sell-out' }),
          blk('lpStat', { value: '4.9★', label: 'average rating' }),
        ]),
        { ...looks, settings: { ...looks.settings, layout: 'asymmetric' } },
        sec('lpBenefits', { ...base, eyebrow: 'Why you’ll love it', heading: 'Made different', text: '', columns: '3', tone: 'base', anchor: 'details' }, [
          blk('lpBenefit', { icon: 'sparkles', title: 'Heavyweight feel', text: 'Substantial fabric that holds its shape all day.' }),
          blk('lpBenefit', { icon: 'leaf', title: 'Responsibly made', text: 'Low-impact dyes and recycled packaging.' }),
          blk('lpBenefit', { icon: 'refresh', title: 'Easy returns', text: 'Not right? Swap or return within 7 days.' }),
        ]),
        lookReviews,
        order,
        faq,
        footer,
      ];
    }
    // campaign
    return [
      sec('lpHero', { ...base, layout: template.hero ?? 'fullbleed', eyebrow: 'New collection', heading: P, subheading: blurb, imageUrl: template.hero && template.hero !== 'fullbleed' ? pic(0) : pic(1), image2Url: pic(2), price: template.hero && template.hero !== 'fullbleed' ? price : '', compareAtPrice: compareAt, rating: template.hero && template.hero !== 'fullbleed' ? '4.9' : '', reviewCount: '2,300+ reviews', ctaLabel: 'Shop the look', ctaUrl: '#order', secondaryLabel: 'Explore the story', secondaryUrl: '#details' }),
      ticker,
      looks,
      chapters,
      callouts,
      lookReviews,
      closing,
      order,
      faq,
      footer,
    ];
  }

  // ---- Problem Solver recipes
  const pains = sec(
    'lpPainPoints',
    {
      ...base,
      eyebrow: 'Sound familiar?',
      heading: 'You’ve tried everything. It still isn’t working.',
      text: '',
      solutionEyebrow: 'The fix',
      solutionHeading: `Meet ${P}`,
      solutionText: blurb,
      solutionPoints: 'Visible results in days, not months\nNo complicated routine\nSafe for everyday use',
      imageUrl: pic(1),
      tone: 'tint',
    },
    ['It works for a week, then stops', 'Too complicated to use every day', 'Expensive fixes that don’t last', 'Nothing seems made for your problem'].map((text) => blk('lpPain', { text })),
  );
  const benefits = sec('lpBenefits', { ...base, eyebrow: 'Why it works', heading: `What makes ${P} different`, text: '', columns: '3', tone: 'base', anchor: 'details' }, [
    blk('lpBenefit', { icon: 'zap', title: 'Fast results', text: 'Most customers notice a difference within the first week.' }),
    blk('lpBenefit', { icon: 'shield', title: 'Safe & gentle', text: 'Tested and suitable for daily use — no harsh side effects.' }),
    blk('lpBenefit', { icon: 'clock', title: 'Takes seconds', text: 'Fits into the routine you already have.' }),
    blk('lpBenefit', { icon: 'leaf', title: 'Clean formula', text: 'Only what works, nothing you don’t need.' }),
    blk('lpBenefit', { icon: 'award', title: 'Proven quality', text: 'Made to a standard we’d stake our name on.' }),
    blk('lpBenefit', { icon: 'heart', title: 'Loved by thousands', text: 'Rated 4.9 by over 2,300 customers.' }),
  ]);
  const steps = sec('lpSteps', { ...base, eyebrow: 'How it works', heading: 'Three steps. That’s it.', text: '', tone: 'base' }, [
    blk('lpStep', { imageUrl: pic(2), title: 'Apply', text: `Use ${P} as directed — it takes less than a minute.` }),
    blk('lpStep', { imageUrl: pic(3), title: 'Let it work', text: 'It gets to work right away while you get on with your day.' }),
    blk('lpStep', { imageUrl: pic(4), title: 'See the difference', text: 'Notice real results within days, and keep them.' }),
  ]);
  const stats = sec('lpStats', { ...base, eyebrow: 'Real results', heading: 'Customers saw the difference', note: 'Based on a survey of 500 customers after 14 days of use.', tone: 'band' }, [
    blk('lpStat', { value: '94%', label: 'saw a visible improvement' }),
    blk('lpStat', { value: '89%', label: 'said it was easier than what they used before' }),
    blk('lpStat', { value: '7 days', label: 'average time to first results' }),
  ]);
  const compare = sec('lpCompare', { ...base, eyebrow: 'The difference', heading: `${P} vs the usual fixes`, text: '', usLabel: P.length > 18 ? 'Ours' : P, themLabel: 'Others', tone: 'base' }, [
    blk('lpCompareRow', { feature: 'Results you can see', us: 'yes', them: 'Sometimes' }),
    blk('lpCompareRow', { feature: 'Easy to use every day', us: 'yes', them: 'no' }),
    blk('lpCompareRow', { feature: 'Gentle, no side effects', us: 'yes', them: 'no' }),
    blk('lpCompareRow', { feature: 'Money-back guarantee', us: 'yes', them: 'no' }),
    blk('lpCompareRow', { feature: 'Price per month', us: '৳630', them: '৳1,500+' }),
  ]);
  const psReviews = reviews('Real people, real results', [
    ['Finally something that works', 'I’d given up after trying so many things. Two weeks in and the difference is obvious.', 'Farhana M.'],
    ['Worth it', 'Simple to use and it actually does what it says.', 'Arif H.'],
    ['Changed my routine', 'I use it every day now — easiest habit I’ve picked up.', 'Lamia T.'],
    ['Skeptic converted', 'Bought it expecting nothing. Now I’ve ordered one for my mum.', 'Zubair K.'],
    ['Fast delivery too', 'Arrived next day and I saw results by the weekend.', 'Nusrat J.'],
    ['Five stars', 'Better than the expensive brands I used before.', 'Sabbir R.'],
  ]);
  const guarantee = sec('lpGuarantee', { ...base, days: '30', sealLabel: 'Money-back guarantee', heading: 'Try it risk-free for 30 days', text: `If ${P} doesn’t work for you, tell us within 30 days and we’ll refund you in full. No forms, no fuss.`, tone: 'base' }, [
    blk('lpTrust', { icon: 'truck', label: 'Fast delivery' }),
    blk('lpTrust', { icon: 'creditCard', label: 'Cash on delivery' }),
    blk('lpTrust', { icon: 'refresh', label: '30-day guarantee' }),
    blk('lpTrust', { icon: 'headphones', label: 'Real human support' }),
  ]);
  const faq = sec('lpFaq', { ...base, eyebrow: 'FAQ', heading: 'Questions, answered', text: 'Still unsure? Message us — we reply within a few hours.' }, [
    blk('lpQuestion', { question: 'How soon will I see results?', answer: 'Most customers notice a difference within 7 days of daily use.' }),
    blk('lpQuestion', { question: 'Is it safe to use every day?', answer: 'Yes — it’s designed for daily use and is gentle enough for sensitive users.' }),
    blk('lpQuestion', { question: 'How long does delivery take?', answer: 'Inside Dhaka 1–2 days, outside Dhaka 3–5 days. Cash on delivery available.' }),
    blk('lpQuestion', { question: 'What if it doesn’t work for me?', answer: 'You’re covered by our 30-day money-back guarantee.' }),
  ]);
  const closing = sec('lpFinalCta', { ...base, eyebrow: 'Don’t wait', heading: `Fix it for good with ${P}`, text: 'Join thousands of happy customers. Stock is limited at this price.', ctaLabel: 'Order now', ctaUrl: '#order', note: '30-day money-back guarantee · Cash on delivery', imageUrl: '', tone: 'band' });
  const ticker = sec('lpTicker', { ...base, items: 'Rated 4.9 by 2,300+ customers\n30-day money-back guarantee\nCash on delivery\nFast delivery nationwide', speed: 40 });
  const hero = (layout: string, eyebrow: string, heading: string) =>
    sec('lpHero', {
      ...base,
      layout: template.hero ?? layout,
      eyebrow,
      heading,
      subheading: blurb,
      highlights: 'Results in 7 days\nGentle enough for daily use\n30-day money-back guarantee',
      imageUrl: pic(0),
      image2Url: (template.hero ?? layout) === 'split' ? pic(1) : '',
      price,
      compareAtPrice: compareAt,
      rating: '4.9',
      reviewCount: '2,300+ reviews',
      badge: compareAt ? 'Sale' : 'Bestseller',
      ctaLabel: 'Get yours now',
      ctaUrl: '#order',
      secondaryLabel: 'How it works',
      secondaryUrl: '#details',
    });

  if (template.recipe === 'clinical') {
    return [
      hero('centered', 'Clinically inspired', `${P}: visible results in 7 days`),
      ticker,
      stats,
      sec('lpCallouts', { ...base, eyebrow: 'Inside every bottle', heading: 'What’s inside, and why', text: '', imageUrl: pic(1), tone: 'tint' }, [
        blk('lpCallout', { title: 'Active ingredient', text: 'Does the heavy lifting — targeted, effective, proven.' }),
        blk('lpCallout', { title: 'Soothing complex', text: 'Calms and protects while it works.' }),
        blk('lpCallout', { title: 'Lightweight base', text: 'Absorbs fast, never sticky.' }),
        blk('lpCallout', { title: 'Nothing else', text: 'No fillers, no fragrance, no guesswork.' }),
      ]),
      { ...benefits, settings: { ...benefits.settings, anchor: '' } },
      { ...steps, settings: { ...steps.settings, anchor: 'details' } },
      compare,
      psReviews,
      guarantee,
      order,
      faq,
      footer,
    ];
  }
  if (template.recipe === 'story') {
    return [
      sec('lpHero', { ...base, layout: 'editorial', eyebrow: 'Customer story', heading: `Why thousands are switching to ${P}`, subheading: blurb, imageUrl: pic(0), image2Url: pic(1), price: '', rating: '4.9', reviewCount: '2,300+ reviews', ctaLabel: 'Check availability', ctaUrl: '#order', highlights: 'Results in 7 days\nNo complicated routine\n30-day guarantee' }),
      pains,
      sec('lpChapters', { ...base, eyebrow: '', heading: '', text: '', tone: 'base' }, [
        blk('lpChapter', { imageUrl: pic(2), eyebrow: 'Reason #1', heading: 'It works where others don’t', text: `Most fixes treat the symptom. ${P} goes after the cause, which is why results last.` }),
        blk('lpChapter', { imageUrl: pic(3), eyebrow: 'Reason #2', heading: 'It fits into real life', text: 'No 10-step routine. Use it once a day and forget about it.' }),
        blk('lpChapter', { imageUrl: pic(4), eyebrow: 'Reason #3', heading: 'It’s guaranteed', text: 'If it doesn’t work for you, you get your money back. Simple.' }),
      ]),
      psReviews,
      compare,
      guarantee,
      order,
      faq,
      footer,
    ];
  }
  if (template.recipe === 'direct') {
    // The standard Bangladeshi COD page: hero, then the order form straight
    // away, with the selling points and proof below for anyone still unsure.
    return [
      ticker,
      hero('centered', 'Cash on delivery · nationwide', `${P} — the easy fix`),
      { ...order, settings: { ...order.settings, eyebrow: 'Order now, pay on delivery', heading: 'Fill in the form to order' } },
      benefits,
      pains,
      steps,
      psReviews,
      guarantee,
      faq,
      closing,
      footer,
    ];
  }
  if (template.recipe === 'offer') {
    return [
      sec('lpTicker', { ...base, items: `Today only: special price on ${P}\nCash on delivery\nFast delivery nationwide\nLimited stock`, speed: 35 }),
      ((h) => ({ ...h, settings: { ...h.settings, badge: compareAt ? 'Sale' : 'Hot deal', ctaLabel: 'Grab the deal' } }))(hero('split', 'Limited-time offer', `${P} at a special price`)),
      sec('lpStats', { ...base, eyebrow: 'Why people are buying', heading: '', note: '', tone: 'band' }, [
        blk('lpStat', { value: compareAt ? `${Math.round((1 - Number(price) / Number(compareAt)) * 100)}%` : '30%', label: 'off the regular price' }),
        blk('lpStat', { value: '2,300+', label: 'happy customers' }),
        blk('lpStat', { value: '4.9★', label: 'average rating' }),
      ]),
      benefits,
      compare,
      order,
      psReviews,
      guarantee,
      faq,
      closing,
      footer,
    ];
  }
  if (template.recipe === 'proof') {
    return [
      hero('split', 'Trusted by 2,300+ customers', `${P}: the fix people recommend`),
      psReviews,
      stats,
      pains,
      steps,
      { ...benefits, settings: { ...benefits.settings, anchor: '' } },
      guarantee,
      order,
      faq,
      footer,
    ];
  }
  // pas — problem, agitate, solve
  return [
    ticker,
    hero('split', 'The #1 fix customers swear by', `Say goodbye to the problem with ${P}`),
    pains,
    benefits,
    { ...steps, settings: { ...steps.settings } },
    stats,
    compare,
    psReviews,
    guarantee,
    order,
    faq,
    closing,
    footer,
  ];
}

/** Every landing template for a category, store-style entry first. */
export function landingTemplatesFor(category: LandingCategory, store?: { themeId: ThemeId; themeName: string; design: ThemeGlobalSettings }): LandingTemplate[] {
  const list = LANDING_TEMPLATES.filter((t) => t.category === category);
  return store ? [storeStyleTemplate(category, store.themeId, store.themeName, store.design), ...list] : list;
}
