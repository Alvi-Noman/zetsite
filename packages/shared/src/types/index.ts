export type ThemeId = 'minimal' | 'bold' | 'advertorial' | 'funnel' | 'editorial' | 'ad-funnel' | 'conversion-pro' | 'product-launch' | 'lookbook' | 'classic' | 'gym' | 'organic' | 'gadget';

/**
 * Landing pages pick their own theme independently of the storefront's
 * ThemeId — a separate id-space that happens to render through the same
 * theme-kit component packages under the hood (see
 * `@zetsite/shared/landingThemes` for the translation table). Never use
 * ThemeId for landing-page data; keeping the two distinct is deliberate.
 */
export type LandingPageThemeId = 'product-launch' | 'lookbook';

export interface SectionVisibility {
  desktop: boolean;
  tablet: boolean;
  mobile: boolean;
}

export type SectionAnimation =
  | 'none'
  | 'fade-in'
  | 'fade-up'
  | 'fade-down'
  | 'fade-left'
  | 'fade-right'
  | 'zoom-in'
  | 'slide-up';

export interface PageBlock {
  id: string;
  type: string;
  settings: Record<string, unknown>;
  /** Elementor-style per-block overrides (typography, spacing, colours, button shape). */
  style?: BlockStyle;
}

/** A value that can differ per preview device; tablet falls back to desktop, mobile to tablet. */
export interface DeviceValues<T> {
  desktop?: T;
  tablet?: T;
  mobile?: T;
}

export type SectionContentWidth = 'default' | 'narrow' | 'page' | 'wide' | 'full' | 'custom';

/**
 * Elementor-style, theme-independent style overrides for one section
 * instance. Applied by theme-kit's sectionStyleCss() as CSS scoped to the
 * section, so every section of every theme gets the same controls without
 * each component having to implement them. Unset keys leave the theme's own
 * design untouched.
 */
export interface SectionStyle {
  /** 'boxed' constrains the whole section (background included) to the content width. */
  layout?: 'full-bleed' | 'boxed';
  contentWidth?: SectionContentWidth;
  /** px, used when contentWidth is 'custom'. */
  customWidth?: number;
  paddingTop?: DeviceValues<number>;
  paddingBottom?: DeviceValues<number>;
  paddingX?: DeviceValues<number>;
  marginTop?: DeviceValues<number>;
  marginBottom?: DeviceValues<number>;
  minHeight?: DeviceValues<number>;
  /** Card/grid controls — apply to the section's top-level grid(s) of cards. */
  columns?: DeviceValues<number>;
  cardGap?: DeviceValues<number>;
  /** px; caps each card's width (cards centre when narrower than their column). */
  cardMaxWidth?: number;
  cardRadius?: number;
  backgroundColor?: string;
  backgroundImage?: string;
  /** 0–1 dark overlay drawn over backgroundImage. */
  backgroundOverlay?: number;
  textColor?: string;
  borderRadius?: number;
  shadow?: 'none' | 'sm' | 'md' | 'lg';
  /** Phones only: how the section's cards are arranged ('auto' = best default for the section type). */
  mobileLayout?: 'auto' | 'stack' | 'grid' | 'carousel';
  /** Phones, carousel layout: how many cards fit on screen (fractions peek the next card). */
  mobileCardsVisible?: number;
  /** Phones only: text alignment override. */
  mobileTextAlign?: 'left' | 'center' | 'right';
  /** Phones only: reverse the stacking order (e.g. text above image). */
  mobileReverse?: boolean;
}

/**
 * Elementor-style overrides for one block (heading, text, button, image…),
 * applied by theme-kit's blockStyleCss() to the block's root element.
 */
export interface BlockStyle {
  align?: 'left' | 'center' | 'right';
  textColor?: string;
  fontFamily?: string;
  fontSize?: DeviceValues<number>;
  fontWeight?: number;
  lineHeight?: number;
  /** em */
  letterSpacing?: number;
  textTransform?: 'none' | 'uppercase' | 'capitalize' | 'lowercase';
  marginTop?: DeviceValues<number>;
  marginBottom?: DeviceValues<number>;
  maxWidth?: number;
  backgroundColor?: string;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number;
  paddingX?: number;
  paddingY?: number;
  fullWidth?: boolean;
}

export interface PageSection {
  id: string;
  type: string;
  settings: Record<string, unknown>;
  visibility?: SectionVisibility;
  customClass?: string;
  sticky?: boolean;
  animation?: SectionAnimation;
  scheduleStart?: string | null;
  scheduleEnd?: string | null;
  /** When set, this section's settings mirror a shared `global_sections` doc. */
  globalId?: string;
  /** Child blocks — one level deep (e.g. Header's Logo/Menu, Footer's Copyright/Links). */
  blocks?: PageBlock[];
  /** Extra vertical spacing (px) added on top of the section's own built-in padding. */
  paddingTop?: number;
  paddingBottom?: number;
  /** Bottom border, e.g. to separate sections visually without a full divider block. */
  dividerThickness?: number;
  dividerColor?: string;
  /** Raw CSS scoped to this section instance only. */
  customCss?: string;
  /** Elementor-style per-section style overrides (spacing, width, grid, background). */
  style?: SectionStyle;
}

export interface PageRevision {
  sections: PageSection[];
  publishedAt: string;
  publishedBy: string | null;
  label?: string;
}

export interface PageMeta {
  triggerType?: 'delay' | 'scroll' | 'exit_intent';
  triggerValue?: number;
}

export interface PageDocument {
  page: string;
  sections: PageSection[];
  meta?: PageMeta;
  updatedAt?: string;
}

export interface ThemeGlobalSettings {
  colors: {
    primary: string;
    background: string;
    text: string;
    accent: string;
  };
  fonts: {
    heading: string;
    body: string;
    /** Buttons; falls back to body */
    button?: string;
    /** Header navigation links; falls back to body */
    nav?: string;
  };
  typography?: {
    headingWeight?: number;
    headingCase?: 'none' | 'uppercase' | 'capitalize';
    /** em */
    headingTracking?: number;
  };
  buttons?: {
    /** px; 999 = pill */
    radius?: number;
    case?: 'none' | 'uppercase';
    weight?: number;
    /** em */
    tracking?: number;
    shadow?: 'none' | 'soft' | 'hard';
  };
  media?: {
    /** px corner radius applied to product/collection imagery */
    radius?: number;
  };
}

export interface PublishedPageResponse {
  page: string;
  sections: PageSection[];
  meta?: PageMeta;
  themeId: ThemeId;
  globalSettings: ThemeGlobalSettings;
  publishedAt: string | null;
}

export interface StoreSummary {
  id: string;
  name: string;
  /** Current platform subdomain (requests for an old one still resolve). */
  slug: string;
  /** Always-on platform address, e.g. acme.zetsite.com. */
  defaultDomain?: string;
  /** Connected custom domain chosen as primary, if any. */
  primaryDomain?: string | null;
  /** Where visitors should end up: primaryDomain, else defaultDomain. */
  primaryHost?: string;
}

export interface GlobalSection {
  id: string;
  type: string;
  label: string;
  settings: Record<string, unknown>;
}

export type LandingPageStatus = 'draft' | 'published' | 'archived';

export type LandingPageGenerationStatus = 'idle' | 'generating' | 'native' | 'ai-enhanced' | 'ai-partial' | 'ai-structural';

export type GenerationStyle = 'direct-response' | 'storytelling' | 'minimal';

export interface LandingPageGenerationMeta {
  status: LandingPageGenerationStatus;
  model?: string;
  startedAt?: string;
  completedAt?: string;
  error?: string;
  style?: GenerationStyle;
  /** Section types skipped for lack of enough product images (e.g. "gallery"). */
  omittedSections: string[];
  /** How this page's sections were originally generated. */
  source?: 'product' | 'description';
}

export interface LandingPageSeo {
  metaTitle: string;
  metaDescription: string;
  ogImage: string;
  canonicalUrl: string;
  noindex: boolean;
}

export interface LandingPageAnalyticsSummary {
  views: number;
  conversions: number;
  conversionRate: number;
  daily: { date: string; views: number; conversions: number }[];
}

export interface LandingPagePixels {
  googleAnalyticsId: string;
  facebookPixelId: string;
  tiktokPixelId: string;
}

export interface AudienceVariant {
  utmSource: string;
  heroHeading: string;
}

export interface LandingPageAbTest {
  variantOfId: string | null;
  isVariant: boolean;
  trafficWeight: number;
}

export interface LandingPageSchedule {
  publishAt: string | null;
  unpublishAt: string | null;
}

export interface LandingPageSummary {
  id: string;
  slug: string;
  title: string;
  status: LandingPageStatus;
  themeId: LandingPageThemeId;
  sourceProductId: string | null;
  generation: LandingPageGenerationMeta | null;
  updatedAt: string;
  pinned: boolean;
  tags: string[];
  passwordProtected: boolean;
  schedule: LandingPageSchedule;
  abTest: LandingPageAbTest;
  analytics: { views: number; conversions: number };
  sectionCount: number;
  imageCount: number;
  /** Made by importing code; opens in its own editor. */
  imported: boolean;
}

/**
 * A whole page brought in as code (from Claude, a developer...). It is stored
 * as the page's only section, so drafts, publishing, history and tracking work
 * as for any landing page. The real order form goes into the element marked
 * `data-zetsite-order`.
 */
/** The parts of a store theme imported as code ("coded theme"). */
export type CodedPartName = 'header' | 'footer' | 'home' | 'product' | 'collection';

/**
 * A whole store theme written as HTML (by Claude, Gemini or a developer): the
 * same header and footer on every page, one template per kind of page, and
 * data-zs attributes where the store fills in products, prices and pictures.
 * The cart, checkout and buy box stay the store's own.
 */
export interface CodedTheme {
  parts: Record<CodedPartName, string>;
  /** Scripts the pages share (menus, sliders), put after the footer on every page. */
  scripts: string;
  css: string;
  stylesheets: string[];
  htmlAttrs: Record<string, string>;
  bodyAttrs: Record<string, string>;
  /** The buy box's button. Empty: black. */
  buttonColor: string;
  buttonTextColor: string;
}

/** What a store page needs to show one page of a coded theme. */
export interface CodedPagePayload extends Omit<CodedTheme, 'parts'> {
  header: string;
  footer: string;
  /** The page's own template; empty for pages the store draws itself (cart). */
  html: string;
}

export interface ImportedPageSettings {
  productId: string;
  /** What was inside <body>, scripts included. */
  html: string;
  css: string;
  /** Style files on other sites, mostly Google Fonts. */
  stylesheets: string[];
  /** class, lang, dir and data-* of <html> and <body>. */
  htmlAttrs: Record<string, string>;
  bodyAttrs: Record<string, string>;
  /** The order form's button. Empty: black. */
  buttonColor: string;
  buttonTextColor: string;
}

export interface LandingPageDocument {
  id: string;
  slug: string;
  title: string;
  status: LandingPageStatus;
  themeId: LandingPageThemeId;
  sourceProductId: string | null;
  sections: PageSection[];
  generation: LandingPageGenerationMeta | null;
  updatedAt?: string;
  seo: LandingPageSeo;
  pixels: LandingPagePixels;
  headCode: string;
  pinned: boolean;
  tags: string[];
  passwordProtected: boolean;
  schedule: LandingPageSchedule;
  abTest: LandingPageAbTest;
  audienceVariants: AudienceVariant[];
  returningVisitorHeading: string;
  unavailableRedirect: boolean;
  productOutOfStock: boolean;
}
