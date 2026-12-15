import type { SectionStyle } from '@zetsite/shared';

/**
 * Default homepage content shared by every storefront theme.
 *
 * A brand-new store (or a store switching theme) gets a complete, polished
 * homepage instead of a blank canvas: announcement bar, header, a photo hero
 * slideshow, trust row, category + product grids, two image-with-text
 * stories, a feature row, a lookbook gallery, reviews, FAQ, newsletter and
 * footer. Every theme shares the same core section/block types and setting
 * keys, so one builder serves all of them; each theme supplies a preset
 * (niche, copy, photography, colors) so the themes don't all look alike.
 *
 * Images are Unsplash CDN URLs (Unsplash explicitly permits hotlinking).
 * They are placeholder content the merchant is expected to replace —
 * external URLs fall through deriveImageVariants() to a plain <img>.
 */

export interface StarterTemplateBlock {
  type: string;
  settings: Record<string, unknown>;
}

export interface StarterTemplateSection {
  type: string;
  settings: Record<string, unknown>;
  blocks?: StarterTemplateBlock[];
  /** Optional Style-panel overrides (spacing, width, grid…) the section starts with. */
  style?: SectionStyle;
}

export interface StarterTemplate {
  id: string;
  name: string;
  /** One-line pitch shown in the template picker. */
  description?: string;
  /** Thumbnail shown in the template picker. */
  previewImageUrl?: string;
  sections: StarterTemplateSection[];
}

/** Builds a sized, cropped Unsplash CDN URL from a photo id. */
export function demoImage(photoId: string, width = 1600, height?: number): string {
  const size = height ? `&h=${height}&fit=crop` : '';
  return `https://images.unsplash.com/photo-${photoId}?w=${width}${size}&q=80&auto=format`;
}

/** Curated, unbranded demo photography, grouped by subject. */
export const DEMO_PHOTOS = {
  // apparel
  rackNeutral: '1558769132-cb1aea458c5e',
  rackLight: '1490481651871-ab68de25d43d',
  rackBusy: '1512436991641-6745cdb1723f',
  knit: '1434389677669-e08b4cac3105',
  flatlay: '1556905055-8f358a7a47b2',
  teesGreen: '1523381210434-271e8be1f52b',
  dressBeach: '1496747611176-843222e1e57c',
  yellowSet: '1515886657613-9f3515b0c78f',
  shopperBags: '1483985988355-763728e1935b',
  storeInterior: '1441986300917-64674bd600d8',
  tote: '1544816155-12df9643f363',
  sneakerBlack: '1491553895911-0055eca6402d',
  sneakersColor: '1560769629-975ec94e6a86',
  // home
  livingYellowChair: '1586023492125-27b2c045efd7',
  sofaGreen: '1555041469-a586c61ea9bc',
  loungeBright: '1524758631624-e2822e304c36',
  sofaGrey: '1493663284031-b7e3aefcae8e',
  gallerywall: '1513519245088-0e12902e5a38',
  sofaBlue: '1484101403633-562f891dc89a',
  stool: '1503602642458-232111445657',
  // tech
  deskGadgets: '1498049794561-7780e7231661',
  watchWhite: '1523275335684-37898b6baf30',
  smartwatch: '1546868871-7041f2a55e12',
  headphonesYellow: '1505740420928-5e560c06d30e',
  laptopDesk: '1593642632559-0c6d3fc62b89',
  // food & drink
  coffeeCheers: '1495474472287-4d71bcdd2085',
  latte: '1509042239860-f550ce710b93',
  beans: '1447933601403-0c6688de566e',
  juice: '1525904097878-94fb15835963',
  // beauty & wellness
  amberBottle: '1608571423902-eed4a5ad8108',
  serum: '1617897903246-719242758050',
  // fitness
  gymRack: '1534438327276-14e5300c3a48',
  barbellLegs: '1517836357463-d25dfeac3438',
  crunch: '1571019613454-1cb2f99b2d8b',
  gymFloor: '1540497077202-7c8a3999166f',
  curlMan: '1581009146145-b5ef050c2e1e',
  battleRopes: '1599058917212-d750089bc07e',
  dumbbellGrip: '1583454110551-21f2fa2afe61',
  squatWoman: '1574680096145-d05b474e2155',
  gymDark: '1593079831268-3381b0db4a77',
  deadliftDark: '1605296867304-46d5465a13f1',
  pushup: '1594737625785-a6cbdabd333c',
  classStudio: '1518611012118-696072aa579a',
  barbellGrip: '1549060279-7e168fcee0c2',
  dumbbellsRow: '1576678927484-cc907957088c',
  proteinScoop: '1593095948071-474c5cc2989d',
  yogaSunset: '1544367567-0f2fcb009e0b',
  womanFocus: '1550345332-09e3ac987658',
  backBw: '1526506118085-60ce8714f8c5',
  pullWoman: '1541534741688-6078c6bfb5c5',
  bandsWeights: '1584735935682-2f2b69dff9d2',
  trainerMan: '1597452485669-2c7bb5fef90d',
  barbellFloor: '1517963879433-6ad2b056d712',
  benchPress: '1532029837206-abbe2b7620e3',
  flexBack: '1603287681836-b174ce5074c2',
  // people (testimonial avatars)
  avatarA: '1494790108377-be9c29b29330',
  avatarB: '1507003211169-0a1dd7228f2d',
  avatarC: '1438761681033-6461ffad8d80',
  avatarD: '1500648767791-00dcc994a43e',
  avatarE: '1544005313-94ddf0286df2',
} as const;

type PhotoKey = keyof typeof DEMO_PHOTOS;

export interface DefaultHomepagePreset {
  /** Store name shown in the header/footer until the merchant changes it. */
  storeName: string;
  tagline: string;
  announcements: string[];
  /** Colors for the bars and tinted bands; usually the theme's own palette. */
  colors: { ink: string; onInk: string; tint: string };
  slides: { photo: PhotoKey; heading: string; subheading: string; buttonText: string; eyebrow?: string; secondaryButtonText?: string }[];
  categoriesHeading: string;
  productsHeading: string;
  productsDescription: string;
  stories: { photo: PhotoKey; eyebrow: string; heading: string; text: string }[];
  features: { icon: string; heading: string; text: string }[];
  galleryHeading: string;
  gallery: { photo: PhotoKey; caption: string }[];
  reviews: { quote: string; author: string; avatar: PhotoKey }[];
  faqs: { question: string; answer: string }[];
  newsletter: { heading: string; text: string; buttonText: string };
  /** Big centred brand line between the product grids and the stories. */
  statement: { eyebrow: string; text: string };
  /** Full-width promotional banner over a photo. */
  promo: { photo: PhotoKey; eyebrow: string; heading: string; text: string; buttonText: string };
  newArrivalsHeading: string;
  countdownHeading: string;
  help: { heading: string };
  /** How this theme composes the page — what makes it look like itself. */
  look?: HomepageLook;
}

type Settings = Record<string, unknown>;

/**
 * Per-theme page composition, modelled on how Shopify's free themes differ:
 * not just colors, but header layout, hero treatment, card shapes, which
 * sections become colored bands, and signature sections (e.g. Bold's tickers).
 * Each entry is merged over the shared section settings.
 */
export interface HomepageLook {
  announcement?: Settings;
  header?: Settings;
  hero?: Settings;
  /** Scrolling ticker inserted right under the hero. */
  marquee?: { items: string[]; settings?: Settings };
  trust?: Settings;
  trustStyle?: SectionStyle;
  collections?: Settings;
  products?: Settings;
  /** Settings for the "View all" buttons on product grids. */
  productButton?: Settings;
  statement?: Settings;
  /** Extra section styling for the statement band (e.g. a dark background). */
  statementStyle?: SectionStyle;
  /** Page surface for sections that default to white (dark themes set this). */
  surface?: { backgroundColor: string; textColor?: string };
  /** Background/text for the second story band (first stays white). */
  storyBand?: { backgroundColor: string; textColor?: string };
  promo?: { settings?: Settings; style?: SectionStyle; button?: Settings };
  countdown?: Settings;
  features?: Settings;
  gallery?: Settings;
  testimonials?: Settings;
  newsletter?: Settings;
  /** Big ticker just above the footer. */
  closingMarquee?: { items: string[]; settings?: Settings };
  footer?: Settings;
  /** Section types or part names (see `HomepagePart`) left out of this theme's default page. */
  omit?: string[];
  /**
   * Order of the parts between the hero and the footer. Parts not listed
   * follow in their usual order.
   */
  sequence?: HomepagePart[];
  featuresHeading?: string;
  reviewsHeading?: string;
  faqHeading?: string;
  /** Replaces the default trust row (delivery, returns, COD, support). */
  trustItems?: { icon: string; heading: string; text: string }[];
  /** Theme-specific sections placed right after a named part (applied after `sequence`). */
  extras?: { after: HomepagePart; section: StarterTemplateSection }[];
}

/** Named parts of the default homepage, used by `HomepageLook.sequence` and `omit`. */
export type HomepagePart =
  | 'announcement'
  | 'header'
  | 'hero'
  | 'marquee'
  | 'trust'
  | 'collections'
  | 'products'
  | 'statement'
  | 'story'
  | 'promo'
  | 'newArrivals'
  | 'countdown'
  | 'stories'
  | 'features'
  | 'gallery'
  | 'testimonials'
  | 'faq'
  | 'newsletter'
  | 'contact'
  | 'closingMarquee'
  | 'footer';

function heading(text: string, size: 'sm' | 'md' | 'lg' = 'md'): StarterTemplateBlock {
  return { type: 'heading', settings: { text, size } };
}
function text(content: string): StarterTemplateBlock {
  return { type: 'text', settings: { content } };
}

const TRUST_ROW = [
  { icon: 'truck', heading: 'Fast nationwide delivery', text: 'Dispatched within 24 hours, at your door in 2–3 days.' },
  { icon: 'refresh', heading: '7-day easy returns', text: "Not right? Send it back — no questions, no hassle." },
  { icon: 'lock', heading: 'Cash on delivery', text: 'Pay when it arrives, or checkout securely online.' },
  { icon: 'headphones', heading: 'Real human support', text: 'Message us any day — we reply within the hour.' },
];

function storySection(
  s: DefaultHomepagePreset['stories'][number],
  i: number,
  colors: DefaultHomepagePreset['colors'],
  band?: HomepageLook['storyBand'],
  surface?: HomepageLook['surface'],
): StarterTemplateSection {
  const banded = i % 2 === 1;
  return {
    type: 'richText',
    settings: {
      eyebrow: s.eyebrow,
      imagePosition: i % 2 === 0 ? 'left' : 'right',
      backgroundColor: banded ? (band?.backgroundColor ?? colors.tint) : (surface?.backgroundColor ?? '#ffffff'),
      ...(banded && band?.textColor ? { textColor: band.textColor } : !banded && surface?.textColor ? { textColor: surface.textColor } : {}),
      gap: 56,
    },
    blocks: [heading(s.heading, 'lg'), text(s.text), { type: 'image', settings: { url: demoImage(DEMO_PHOTOS[s.photo], 1400, 1100) } }],
  };
}

/** Builds a complete homepage from a theme preset. */
export function buildDefaultHomepage(preset: DefaultHomepagePreset): StarterTemplateSection[] {
  const { colors } = preset;
  const look = preset.look ?? {};
  const marquee = (m: NonNullable<HomepageLook['marquee']>): StarterTemplateSection => ({
    type: 'marquee',
    settings: { items: m.items.map((text) => ({ text })), ...m.settings },
  });
  // Each part of the page gets a name, so a theme's look can reorder (`sequence`)
  // or drop (`omit`) parts by name rather than by section type.
  const names = new WeakMap<StarterTemplateSection, HomepagePart>();
  const tag = (name: HomepagePart, section: StarterTemplateSection): StarterTemplateSection => {
    names.set(section, name);
    return section;
  };
  const sections: (StarterTemplateSection | null)[] = [
    tag('announcement', {
      type: 'announcementBar',
      settings: { backgroundColor: colors.ink, textColor: colors.onInk, intervalSeconds: 4, ...look.announcement },
      blocks: preset.announcements.map((t) => ({ type: 'announcement', settings: { text: t, url: '' } })),
    }),
    tag('header', {
      type: 'header',
      settings: { storeName: preset.storeName, tagline: preset.tagline, ...look.header },
      blocks: [
        {
          type: 'menu',
          settings: {
            items: [
              { label: 'New in', url: '/' },
              { label: 'Shop all', url: '/' },
              { label: 'Best sellers', url: '/' },
              { label: 'Our story', url: '/' },
            ],
          },
        },
      ],
    }),
    tag('hero', {
      type: 'heroSlideshow',
      settings: { height: 'large', intervalSeconds: 6, transition: 'fade', imageBehavior: 'ambient', autoplay: true, ...look.hero },
      blocks: preset.slides.map((s) => ({
        type: 'slide',
        settings: {
          imageUrl: demoImage(DEMO_PHOTOS[s.photo], 2000),
          mobileImageUrl: demoImage(DEMO_PHOTOS[s.photo], 900, 1300),
          heading: s.heading,
          subheading: s.subheading,
          buttonText: s.buttonText,
          buttonUrl: '/',
          ...(s.eyebrow ? { eyebrow: s.eyebrow } : {}),
          ...(s.secondaryButtonText ? { secondaryButtonText: s.secondaryButtonText, secondaryButtonUrl: '/' } : {}),
        },
      })),
    }),
    look.marquee ? tag('marquee', marquee(look.marquee)) : null,
    tag('trust', {
      type: 'multiColumn',
      settings: { columns: 4, gap: 24, align: 'center', imageShape: 'circle', ...look.trust },
      ...(look.trustStyle ? { style: look.trustStyle } : {}),
      blocks: (look.trustItems ?? TRUST_ROW).map((f) => ({
        type: 'column',
        settings: { mediaType: 'icon', iconName: f.icon, imageUrl: '', heading: f.heading, text: f.text, linkUrl: '' },
      })),
    }),
    tag('collections', {
      type: 'collectionList',
      settings: { columnsDesktop: 4, columnsTablet: 3, columnsMobile: 2, aspect: 'portrait', layoutMobile: 'carousel', ...look.collections },
      blocks: [heading(preset.categoriesHeading)],
    }),
    tag('products', {
      type: 'featuredCollection',
      settings: {
        columns: '4',
        limit: 8,
        showDescription: true,
        description: preset.productsDescription,
        imageAspect: 'portrait',
        ...look.products,
      },
      blocks: [
        { type: 'collectionTitle', settings: { fallbackText: preset.productsHeading } },
        { type: 'button', settings: { text: 'View all', url: '/', ...look.productButton } },
      ],
    }),
    tag('statement', {
      type: 'richText',
      settings: { eyebrow: preset.statement.eyebrow, imagePosition: 'none', align: 'center', backgroundColor: look.surface?.backgroundColor ?? '#ffffff', ...(look.surface?.textColor ? { textColor: look.surface.textColor } : {}), ...look.statement },
      style: { contentWidth: 'narrow', paddingTop: { desktop: 112, mobile: 64 }, paddingBottom: { desktop: 112, mobile: 64 }, ...look.statementStyle },
      blocks: [heading(preset.statement.text, 'lg')],
    }),
    ...preset.stories.slice(0, 1).map((s) => tag('story', storySection(s, 0, colors, look.storyBand, look.surface))),
    tag('promo', {
      type: 'hero',
      settings: {
        imageUrl: demoImage(DEMO_PHOTOS[preset.promo.photo], 2000),
        mobileImageUrl: demoImage(DEMO_PHOTOS[preset.promo.photo], 900, 1200),
        overlayOpacity: 0.4,
        textAlign: 'center',
        mobileAlign: 'center',
        verticalAlign: 'middle',
        height: 'large',
        imageBehavior: 'ambient',
        ...look.promo?.settings,
      },
      // Default: boxed + rounded, a contained "campaign" card rather than another full-bleed band.
      style: look.promo?.style ?? { layout: 'boxed', borderRadius: 24, marginTop: { desktop: 24 }, marginBottom: { desktop: 24 } },
      blocks: [
        { type: 'text', settings: { content: preset.promo.eyebrow.toUpperCase() } },
        heading(preset.promo.heading, 'lg'),
        text(preset.promo.text),
        { type: 'button', settings: { text: preset.promo.buttonText, url: '/', ...look.promo?.button } },
      ],
    }),
    tag('newArrivals', {
      type: 'featuredCollection',
      settings: { columns: '4', columnsMobile: '2', limit: 8, enableCarousel: true, imageAspect: 'portrait', ...look.products },
      blocks: [
        { type: 'collectionTitle', settings: { fallbackText: preset.newArrivalsHeading } },
        { type: 'button', settings: { text: 'Shop new in', url: '/', ...look.productButton } },
      ],
    }),
    tag('countdown', {
      type: 'countdownBanner',
      settings: {
        // A week from whenever the template is applied; the section hides itself once it passes.
        targetDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        expiredText: 'This offer has ended',
        backgroundColor: colors.ink,
        textColor: colors.onInk,
        hideWhenExpired: true,
        ...look.countdown,
      },
      blocks: [heading(preset.countdownHeading, 'sm')],
    }),
    ...preset.stories.slice(1).map((s, i) => tag('stories', storySection(s, i + 1, colors, look.storyBand, look.surface))),
    tag('features', {
      type: 'multiColumn',
      settings: { columns: 3, gap: 40, align: 'center', imageShape: 'circle', ...look.features },
      blocks: [
        heading(look.featuresHeading ?? 'Made to be loved, built to last'),
        ...preset.features.map((f) => ({
          type: 'column',
          settings: { mediaType: 'icon', iconName: f.icon, imageUrl: '', heading: f.heading, text: f.text, linkUrl: '' },
        })),
      ],
    }),
    tag('gallery', {
      type: 'gallery',
      settings: { layout: 'masonry', columns: '3', gap: 12, enableLightbox: true, ...look.gallery },
      blocks: [
        heading(preset.galleryHeading),
        ...preset.gallery.map((g) => ({
          type: 'galleryImage',
          settings: { imageUrl: demoImage(DEMO_PHOTOS[g.photo], 1000), caption: g.caption },
        })),
      ],
    }),
    tag('testimonials', {
      type: 'testimonials',
      settings: { autoplay: true, autoplaySeconds: 6, ...look.testimonials },
      blocks: [
        heading(look.reviewsHeading ?? 'Loved by thousands of customers'),
        ...preset.reviews.map((r) => ({
          type: 'testimonial',
          settings: { quote: r.quote, author: r.author, rating: 5, avatarUrl: demoImage(DEMO_PHOTOS[r.avatar], 160, 160) },
        })),
      ],
    }),
    tag('faq', {
      type: 'faq',
      settings: { align: 'center', allowMultipleOpen: false, enableSchema: true },
      blocks: [heading(look.faqHeading ?? 'Questions? We have answers'), ...preset.faqs.map((f) => ({ type: 'faqItem', settings: f }))],
    }),
    tag('newsletter', {
      type: 'newsletter',
      settings: {
        buttonText: preset.newsletter.buttonText,
        backgroundColor: colors.tint,
        align: 'center',
        successMessage: "You're in! Check your inbox for a welcome gift.",
        ...look.newsletter,
      },
      blocks: [heading(preset.newsletter.heading), text(preset.newsletter.text)],
    }),
    tag('contact', {
      type: 'contactForm',
      settings: { submitButtonText: 'Send message', align: 'center' },
      style: { contentWidth: 'narrow' },
      blocks: [
        heading(preset.help.heading),
        { type: 'formField', settings: { label: 'Name', fieldType: 'text' } },
        { type: 'formField', settings: { label: 'Phone or email', fieldType: 'text' } },
        { type: 'formField', settings: { label: 'How can we help?', fieldType: 'textarea' } },
      ],
    }),
    look.closingMarquee ? tag('closingMarquee', marquee(look.closingMarquee)) : null,
    tag('footer', {
      type: 'footer',
      settings: { text: `${preset.storeName}. All rights reserved.`, showYear: true, aboutText: preset.statement.text, ...look.footer },
      blocks: [
        { type: 'policyLinks', settings: {} },
        { type: 'socialLinks', settings: {} },
      ],
    }),
  ];
  const omit = new Set(look.omit ?? []);
  const kept = sections.filter((x): x is StarterTemplateSection => !!x && !omit.has(x.type) && !omit.has(names.get(x) ?? ''));
  const ordered = orderParts(kept);
  if (!look.extras?.length) return ordered;
  // Insert each extra after the last section of the part it follows.
  const out = [...ordered];
  for (const extra of look.extras) {
    let at = -1;
    out.forEach((x, i) => {
      if (names.get(x) === extra.after) at = i;
    });
    out.splice(at === -1 ? Math.max(0, out.length - 1) : at + 1, 0, extra.section);
    names.set(extra.section, extra.after);
  }
  return out;

  function orderParts(kept: StarterTemplateSection[]): StarterTemplateSection[] {
  if (!look.sequence?.length) return kept;
  // Announcement, header and hero always open the page; closing marquee and
  // footer always close it. Everything between follows `look.sequence`, with
  // any part it doesn't mention kept afterwards in its usual order.
  const FIXED_START = ['announcement', 'header', 'hero'];
  const FIXED_END = ['closingMarquee', 'footer'];
  const nameOf = (x: StarterTemplateSection) => names.get(x) ?? '';
  const rank = (x: StarterTemplateSection) => {
    const i = (look.sequence as string[]).indexOf(nameOf(x));
    return i === -1 ? look.sequence!.length : i;
  };
  const start = kept.filter((x) => FIXED_START.includes(nameOf(x)));
  const end = kept.filter((x) => FIXED_END.includes(nameOf(x)));
  const body = kept.filter((x) => !FIXED_START.includes(nameOf(x)) && !FIXED_END.includes(nameOf(x)));
  // Array.prototype.sort is stable, so equal ranks keep their original order.
  return [...start, ...body.sort((a, b) => rank(a) - rank(b)), ...end];
  }
}

const COMMON_FAQS = [
  { question: 'How long does delivery take?', answer: 'Orders inside the city arrive in 1–2 days and everywhere else in 2–4 days. You get a tracking update the moment your parcel ships.' },
  { question: 'Can I pay cash on delivery?', answer: 'Yes — cash on delivery is available nationwide. You can also pay securely online at checkout.' },
  { question: 'What if it doesn’t fit or I change my mind?', answer: 'Return or exchange any unused item within 7 days of delivery. Just message us and we’ll arrange the pickup.' },
  { question: 'How do I contact you?', answer: 'Message us on any of our social channels or reply to your order confirmation — a real person answers, usually within the hour.' },
];

/** Named presets, one per storefront theme. */
export const DEFAULT_HOMEPAGE_PRESETS = {
  minimal: {
    storeName: 'Atelier',
    tagline: 'Considered essentials',
    announcements: ['Free delivery on orders over ৳2,000', 'New season pieces just landed'],
    colors: { ink: '#111111', onInk: '#ffffff', tint: '#f6f5f3' },
    slides: [
      { photo: 'rackNeutral', heading: 'Quiet luxury, everyday prices', subheading: 'Timeless wardrobe staples in natural fabrics.', buttonText: 'Shop the collection' },
      { photo: 'knit', heading: 'The knitwear edit', subheading: 'Soft, breathable layers for every season.', buttonText: 'Discover knitwear' },
      { photo: 'dressBeach', heading: 'Made for slow days', subheading: 'Easy silhouettes you will reach for again and again.', buttonText: 'Shop new in' },
    ],
    categoriesHeading: 'Shop by category',
    productsHeading: 'Best sellers',
    productsDescription: 'The pieces our customers come back for, season after season.',
    stories: [
      { photo: 'flatlay', eyebrow: 'Our philosophy', heading: 'Fewer, better things', text: 'We design a small collection of pieces that work together, use natural fibres that age beautifully, and price them fairly — so your wardrobe gets better with time, not fuller.' },
      { photo: 'storeInterior', eyebrow: 'Responsibly made', heading: 'From our studio to your door', text: 'Every garment is cut and sewn in small batches by makers we know by name. Less waste, better quality, and a story behind every stitch.' },
    ],
    features: [
      { icon: 'leaf', heading: 'Natural fabrics', text: 'Cotton, linen and wool that breathe and last.' },
      { icon: 'award', heading: 'Quality checked', text: 'Every piece is inspected by hand before it ships.' },
      { icon: 'heart', heading: 'Fairly made', text: 'Paid fairly, made carefully, priced honestly.' },
    ],
    galleryHeading: 'Worn by our community',
    gallery: [
      { photo: 'rackLight', caption: 'The capsule rail' },
      { photo: 'yellowSet', caption: 'Sunday set' },
      { photo: 'teesGreen', caption: 'Everyday tees' },
      { photo: 'tote', caption: 'The canvas tote' },
      { photo: 'shopperBags', caption: 'Weekend haul' },
      { photo: 'rackBusy', caption: 'New arrivals' },
    ],
    reviews: [
      { quote: 'The fabric quality is honestly better than brands three times the price. I have bought four more pieces since my first order.', author: 'Nadia R.', avatar: 'avatarA' },
      { quote: 'Delivered in two days, beautifully packed, and the fit was perfect. This is my new go-to store.', author: 'Tanvir H.', avatar: 'avatarB' },
      { quote: 'Exchanged a size with zero hassle — they picked it up the next morning. Customer service like this is rare.', author: 'Sara K.', avatar: 'avatarC' },
    ],
    faqs: COMMON_FAQS,
    newsletter: { heading: 'Get 10% off your first order', text: 'Join our list for early access to new collections and members-only offers.', buttonText: 'Subscribe' },
    statement: { eyebrow: 'The Atelier promise', text: 'Beautifully made essentials, designed to be worn for years — not seasons.' },
    promo: { photo: 'shopperBags', eyebrow: 'Mid-season sale', heading: 'Up to 30% off selected styles', text: 'Our biggest edit of the season, for one week only.', buttonText: 'Shop the sale' },
    newArrivalsHeading: 'Just landed',
    countdownHeading: 'Mid-season sale ends in',
    help: { heading: 'Need help finding your size?' },
    // Dawn-like: quiet, airy, photography-led; rectangles, labels under images.
    look: {
      // Clean Scandinavian fashion: product first, lots of white, no urgency.
      header: { layout: 'menu-center' },
      collections: { shape: 'rectangle', cornerRadius: 4, labelPosition: 'below', labelAlign: 'left' },
      promo: { style: { layout: 'boxed', borderRadius: 4, marginTop: { desktop: 24 }, marginBottom: { desktop: 24 } } },
      features: { align: 'left', columns: 3 },
      newsletter: { backgroundColor: '' },
      sequence: ['products', 'collections', 'statement', 'story', 'newArrivals', 'promo', 'features', 'testimonials', 'stories', 'gallery', 'trust', 'faq', 'newsletter'],
      omit: ['countdownBanner', 'contactForm'],
    },
  },
  classic: {
    storeName: 'Everyday Goods',
    tagline: 'Good things for every day',
    announcements: ['Free delivery on orders over ৳1,500', 'Cash on delivery available nationwide'],
    colors: { ink: '#121212', onInk: '#ffffff', tint: '#F3F3F3' },
    slides: [
      { photo: 'storeInterior', heading: 'Everything you love, all in one place', subheading: 'Fashion, home and tech picked for quality and value.', buttonText: 'Shop all' },
      { photo: 'livingYellowChair', heading: 'Refresh your home', subheading: 'New furniture and décor at prices that make sense.', buttonText: 'Shop home' },
      { photo: 'deskGadgets', heading: 'Tech that just works', subheading: 'Reliable gadgets with a full one-year warranty.', buttonText: 'Shop tech' },
    ],
    categoriesHeading: 'Shop by category',
    productsHeading: 'Featured products',
    productsDescription: 'Our most popular picks this week.',
    stories: [
      { photo: 'shopperBags', eyebrow: 'About us', heading: 'A store you can trust', text: 'We started with a simple idea: carefully chosen products, fair prices and service that treats you like a neighbour. Thousands of customers later, that is still how we work.' },
      { photo: 'flatlay', eyebrow: 'Quality first', heading: 'Checked before it ships', text: 'Every order is inspected and packed by our own team, so what arrives at your door is exactly what you expected.' },
    ],
    features: [
      { icon: 'truck', heading: 'Fast delivery', text: 'Inside Dhaka in 24 hours, nationwide in 2–3 days.' },
      { icon: 'shield', heading: 'Secure checkout', text: 'Pay online or cash on delivery — whatever suits you.' },
      { icon: 'refresh', heading: 'Easy returns', text: 'Changed your mind? Return within 7 days.' },
    ],
    galleryHeading: 'Shop the feed',
    gallery: [
      { photo: 'rackLight', caption: 'New arrivals' },
      { photo: 'sofaGrey', caption: 'Living room' },
      { photo: 'headphonesYellow', caption: 'Audio' },
      { photo: 'tote', caption: 'Bags' },
      { photo: 'latte', caption: 'Kitchen' },
      { photo: 'sneakersColor', caption: 'Footwear' },
    ],
    reviews: [
      { quote: 'Great prices and the delivery was faster than promised. Everything was packed really well.', author: 'Rafiq M.', avatar: 'avatarB' },
      { quote: 'I order from here almost every month now. Customer service always replies quickly.', author: 'Farhana A.', avatar: 'avatarA' },
      { quote: 'Returned a jacket that did not fit and got my refund in two days. No arguments.', author: 'Imran S.', avatar: 'avatarD' },
    ],
    faqs: COMMON_FAQS,
    newsletter: { heading: 'Subscribe to our emails', text: 'Be the first to know about new collections and exclusive offers.', buttonText: 'Subscribe' },
    statement: { eyebrow: 'Our promise', text: 'Quality products, honest prices and friendly service — every single order.' },
    promo: { photo: 'shopperBags', eyebrow: 'Weekend deals', heading: 'Save up to 40% this weekend', text: 'Hundreds of products marked down for three days only.', buttonText: 'Shop the sale' },
    newArrivalsHeading: 'New arrivals',
    countdownHeading: 'Weekend deals end in',
    help: { heading: 'Questions? Send us a message' },
    look: {
      // General-purpose retail: familiar, tidy and quick to scan.
      header: { layout: 'logo-left' },
      hero: { height: 'large' },
      collections: { shape: 'rectangle', cornerRadius: 0, aspect: 'square', labelPosition: 'below', labelAlign: 'left' },
      promo: { style: { layout: 'full-bleed' } },
      features: { align: 'center', columns: 3 },
      sequence: ['collections', 'products', 'trust', 'promo', 'newArrivals', 'story', 'testimonials', 'countdown', 'statement', 'stories', 'gallery', 'features', 'faq', 'newsletter', 'contact'],
    },
  },
  gym: {
    storeName: 'IRONHOUSE',
    tagline: 'Strength & conditioning club',
    announcements: ['FIRST WEEK FREE — BOOK YOUR TRIAL', 'OPEN 5AM – 11PM, 7 DAYS A WEEK'],
    colors: { ink: '#FF3D2E', onInk: '#0B0B0C', tint: '#151517' },
    slides: [
      { photo: 'deadliftDark', eyebrow: 'Strength & conditioning', heading: 'NO SHORTCUTS. JUST RESULTS.', subheading: 'Coached training, world-class equipment and a community that shows up.', buttonText: 'Start free trial', secondaryButtonText: 'View memberships' },
      { photo: 'battleRopes', eyebrow: 'HIIT & conditioning', heading: 'TRAIN HARDER THAN YESTERDAY', subheading: '45-minute classes that burn, build and push you further.', buttonText: 'See the timetable' },
      { photo: 'benchPress', eyebrow: 'Personal training', heading: 'YOUR GOAL. OUR PLAN.', subheading: 'One-to-one coaching built around your body and your schedule.', buttonText: 'Meet the coaches' },
    ],
    categoriesHeading: 'SHOP THE GEAR',
    productsHeading: 'TRAINING ESSENTIALS',
    productsDescription: 'Supplements, apparel and kit our coaches actually use.',
    stories: [
      { photo: 'trainerMan', eyebrow: 'Coaching', heading: 'EVERY REP COACHED', text: 'Our certified coaches design your programme, correct your form and track your progress — so every session moves you closer to your goal.' },
      { photo: 'gymFloor', eyebrow: 'The floor', heading: '1,200 m² OF SERIOUS EQUIPMENT', text: 'Competition racks, calibrated plates, a full turf lane and recovery zone. Everything you need, nothing you don’t.' },
    ],
    features: [
      { icon: 'dumbbell', heading: 'STRENGTH', text: 'Barbell programmes for building real, lasting strength.' },
      { icon: 'flame', heading: 'HIIT', text: 'High-intensity classes that torch calories fast.' },
      { icon: 'heartPulse', heading: 'CARDIO', text: 'Engines built on rowers, bikes and the turf lane.' },
      { icon: 'activity', heading: 'MOBILITY', text: 'Yoga and recovery to keep you moving pain-free.' },
    ],
    galleryHeading: '#IRONHOUSEFAMILY',
    gallery: [
      { photo: 'pullWoman', caption: 'Pull day' },
      { photo: 'curlMan', caption: 'Arms' },
      { photo: 'classStudio', caption: 'Glute class' },
      { photo: 'barbellGrip', caption: 'Grip it' },
      { photo: 'womanFocus', caption: 'Focus' },
      { photo: 'flexBack', caption: 'Progress' },
    ],
    reviews: [
      { quote: 'Lost 14 kg in five months and deadlift 140 now. The coaches here genuinely care about your progress.', author: 'Arif H.', avatar: 'avatarB' },
      { quote: 'Best gym in the city, full stop. Clean, never crowded at peak and the classes are brutal in the best way.', author: 'Maliha R.', avatar: 'avatarC' },
      { quote: 'I was nervous as a total beginner. My coach built my confidence from day one — now I never miss a session.', author: 'Sabbir K.', avatar: 'avatarD' },
    ],
    faqs: [
      { question: 'Can I try the gym before joining?', answer: 'Yes — your first week is free. Book a trial online and a coach will show you around and plan your first sessions.' },
      { question: 'Do I need experience?', answer: 'Not at all. Every programme can be scaled, and new members get an onboarding session with a coach.' },
      { question: 'Can I freeze or cancel my membership?', answer: 'Monthly plans can be frozen for up to 2 months a year or cancelled with 30 days’ notice. No hidden fees.' },
      { question: 'Is there parking and showers?', answer: 'Free parking for members, plus changing rooms with showers, lockers and towels.' },
    ],
    newsletter: { heading: 'GET THE WEEKLY WORKOUT', text: 'A new programme, nutrition tip and class drop every Monday.', buttonText: 'Sign me up' },
    statement: { eyebrow: 'The IRONHOUSE way', text: 'STRONGER EVERY WEEK. NO EGOS. NO EXCUSES. JUST WORK.' },
    promo: { photo: 'gymDark', eyebrow: 'New members', heading: 'YOUR FIRST WEEK IS ON US', text: 'Unlimited classes, a coached intro session and a body-composition scan.', buttonText: 'Claim free week' },
    newArrivalsHeading: 'NEW IN THE PRO SHOP',
    countdownHeading: 'FOUNDING MEMBER PRICING ENDS IN',
    help: { heading: 'BOOK YOUR FREE TRIAL' },
    look: {},
  },
  bold: {
    storeName: 'KICKSTAND',
    tagline: 'Streetwear & sneakers',
    announcements: ['DROP 07 IS LIVE — limited pairs', 'Free delivery over ৳3,000'],
    colors: { ink: '#000000', onInk: '#ffffff', tint: '#f4f4f5' },
    slides: [
      { photo: 'sneakerBlack', eyebrow: 'Drop 07 — out now', heading: 'BUILT FOR THE STREETS', subheading: 'The new drop is here. Once it is gone, it is gone.', buttonText: 'Shop the drop', secondaryButtonText: 'Lookbook' },
      { photo: 'yellowSet', eyebrow: 'New season', heading: 'LOUD BY DESIGN', subheading: 'Colour-blocked sets made to be noticed.', buttonText: 'Shop sets' },
      { photo: 'sneakersColor', eyebrow: 'Just restocked', heading: 'STEP DIFFERENT', subheading: 'Fresh colourways, all-day comfort.', buttonText: 'Shop sneakers' },
    ],
    categoriesHeading: 'Shop the categories',
    productsHeading: 'Trending now',
    productsDescription: 'What everyone is copping this week.',
    stories: [
      { photo: 'sneakersColor', eyebrow: 'The drop', heading: 'Limited runs. Zero restocks.', text: 'Every release is made in a single small batch. When a colourway sells out it is retired for good — so what you wear stays yours.' },
      { photo: 'shopperBags', eyebrow: 'Community first', heading: 'Made with the culture', text: 'We design alongside the skaters, dancers and creatives who wear our gear every day. Real feedback, real street-tested product.' },
    ],
    features: [
      { icon: 'zap', heading: 'Limited drops', text: 'Small batches, never mass-produced.' },
      { icon: 'shield', heading: '100% authentic', text: 'Every pair verified before it ships.' },
      { icon: 'gift', heading: 'Members get first dibs', text: 'Early access to every release.' },
    ],
    galleryHeading: '#KICKSTANDCREW',
    gallery: [
      { photo: 'sneakerBlack', caption: 'Phantom Runner' },
      { photo: 'yellowSet', caption: 'Court set' },
      { photo: 'sneakersColor', caption: 'Drop 06' },
      { photo: 'teesGreen', caption: 'Heavyweight tees' },
      { photo: 'headphonesYellow', caption: 'Studio session' },
      { photo: 'shopperBags', caption: 'Launch day' },
    ],
    reviews: [
      { quote: 'Copped the last drop in under a minute and the quality is crazy for the price. Already waiting on the next one.', author: 'Rafi A.', avatar: 'avatarD' },
      { quote: 'Fits true to size and super comfortable all day. Got so many compliments the first time I wore them.', author: 'Mehjabin S.', avatar: 'avatarE' },
      { quote: 'Fast delivery, sick packaging, legit product. This is the only place I shop now.', author: 'Arif J.', avatar: 'avatarB' },
    ],
    faqs: COMMON_FAQS,
    newsletter: { heading: 'NEVER MISS A DROP', text: 'Get release alerts before anyone else. No spam — just heat.', buttonText: 'Notify me' },
    statement: { eyebrow: 'Our manifesto', text: 'NO RESTOCKS. NO COMPROMISES. MADE FOR THE ONES WHO MOVE DIFFERENT.' },
    promo: { photo: 'sneakersColor', eyebrow: 'Drop 07', heading: 'THE COLOURWAY EVERYONE IS WAITING FOR', text: 'Limited pairs. Members get first access.', buttonText: 'Get notified' },
    newArrivalsHeading: 'FRESH DROPS',
    countdownHeading: 'NEXT DROP GOES LIVE IN',
    help: { heading: 'QUESTIONS? HIT US UP' },
    // Streetwear poster: lime ticker tape, black bands, massive type, framed cards, giant footer wordmark.
    look: {
      announcement: { backgroundColor: '#0A0A0A', textColor: '#ffffff' },
      header: { layout: 'menu-center', backgroundColor: '#ffffff', textColor: '#0A0A0A', showBorder: true },
      hero: { height: 'full', width: 'full', contentPosition: 'bottom-left', headingSize: 'xxl', overlay: 40, overlayStyle: 'gradient', indicatorStyle: 'dots', imageBehavior: 'ambient' },
      marquee: {
        items: ['Drop 07 out now', 'Limited pairs', 'No restocks', 'Free delivery over ৳3,000', 'Cash on delivery'],
        settings: { backgroundColor: '#D4FF3F', textColor: '#0A0A0A', size: 'lg', separator: 'star', speed: 28 },
      },
      trust: { variant: 'strip', columns: 4, align: 'left', backgroundColor: '#ffffff', textColor: '#0A0A0A' },
      collections: { align: 'left', shape: 'rectangle', cornerRadius: 0, labelPosition: 'overlay-bottom', labelSize: 'lg', overlayOpacity: 45, gapDesktop: 12, gapMobile: 8, hover: 'zoom' },
      products: { align: 'left', imageAspect: 'portrait', gap: 16 },
      productButton: { variant: 'outline' },
      statement: { backgroundColor: '#0A0A0A', textColor: '#ffffff', align: 'left' },
      storyBand: { backgroundColor: '#D4FF3F', textColor: '#0A0A0A' },
      promo: {
        settings: { textAlign: 'left', mobileAlign: 'left', verticalAlign: 'bottom', overlayOpacity: 0.5, height: 'large' },
        style: { layout: 'full-bleed' },
        button: { variant: 'accent' },
      },
      countdown: { backgroundColor: '#0A0A0A', textColor: '#D4FF3F' },
      features: { variant: 'boxes', align: 'left', backgroundColor: '#0A0A0A', textColor: '#ffffff', gap: 16 },
      gallery: { gap: 4 },
      testimonials: { layout: 'grid' },
      newsletter: { backgroundColor: '#0A0A0A', textColor: '#ffffff', align: 'left' },
      closingMarquee: {
        items: ['KICKSTAND', 'Streetwear', 'Sneakers', 'Drop 07'],
        settings: { backgroundColor: '#ffffff', textColor: '#0A0A0A', size: 'xl', separator: 'asterisk', tilt: -2, borders: true, speed: 40, direction: 'right' },
      },
      footer: { wordmark: 'KICKSTAND', backgroundColor: '#0A0A0A', textColor: '#ffffff' },
      omit: ['contactForm'],
    },
  },
  editorial: {
    storeName: 'Hearth & Co.',
    tagline: 'Furniture & objects for slow living',
    announcements: ['Free white-glove delivery on furniture', 'Design consultations now available'],
    colors: { ink: '#1C1917', onInk: '#FBFAF8', tint: '#F3F0EA' },
    slides: [
      { photo: 'livingYellowChair', heading: 'Rooms that feel like you', subheading: 'Thoughtful furniture and objects for everyday living.', buttonText: 'Explore the collection' },
      { photo: 'sofaGreen', heading: 'The velvet sofa, reimagined', subheading: 'Deep seats, solid frames, made to be lived on.', buttonText: 'Shop sofas' },
      { photo: 'loungeBright', heading: 'Bring the light in', subheading: 'Lighting and accents to transform any corner.', buttonText: 'Shop lighting' },
    ],
    categoriesHeading: 'Shop by room',
    productsHeading: 'Most loved pieces',
    productsDescription: 'Designs our customers have welcomed into thousands of homes.',
    stories: [
      { photo: 'sofaGrey', eyebrow: 'Craftsmanship', heading: 'Made by hand, made to last', text: 'Each piece is built from solid, responsibly sourced timber by skilled craftspeople — joinery you can feel, finishes that age gracefully, and a 5-year guarantee on every frame.' },
      { photo: 'gallerywall', eyebrow: 'Styling service', heading: 'Your home, styled by us', text: 'Not sure where to start? Our designers will put together a room plan from your photos and measurements — free with any furniture order.' },
    ],
    features: [
      { icon: 'leaf', heading: 'Sustainably sourced', text: 'Certified timber and natural, low-impact finishes.' },
      { icon: 'shield', heading: '5-year frame guarantee', text: 'Built properly, backed properly.' },
      { icon: 'truck', heading: 'White-glove delivery', text: 'Delivered, assembled and packaging taken away.' },
    ],
    galleryHeading: 'Inside our customers’ homes',
    gallery: [
      { photo: 'sofaBlue', caption: 'The Linen sofa' },
      { photo: 'stool', caption: 'Oak counter stool' },
      { photo: 'loungeBright', caption: 'Studio lounge' },
      { photo: 'gallerywall', caption: 'Gallery wall' },
      { photo: 'sofaGreen', caption: 'Velvet three-seater' },
      { photo: 'livingYellowChair', caption: 'The reading corner' },
    ],
    reviews: [
      { quote: 'The sofa is even more beautiful in person. Delivery team assembled everything and took all the packaging — flawless.', author: 'Farhana M.', avatar: 'avatarC' },
      { quote: 'Solid wood, gorgeous finish, and it arrived exactly when promised. Worth every taka.', author: 'Imran Q.', avatar: 'avatarD' },
      { quote: 'Their free styling advice completely changed our living room. We ended up furnishing the whole house here.', author: 'Lamia T.', avatar: 'avatarA' },
    ],
    faqs: [
      { question: 'Do you assemble furniture on delivery?', answer: 'Yes — every furniture order includes free white-glove delivery: we bring it in, assemble it and take the packaging away.' },
      ...COMMON_FAQS.slice(1),
    ],
    newsletter: { heading: 'Ideas for a beautiful home', text: 'Styling tips, new collections and private sale invitations — once a month.', buttonText: 'Join the list' },
    statement: { eyebrow: 'Our belief', text: 'A home should be collected slowly, filled with pieces you love and that last a lifetime.' },
    promo: { photo: 'sofaGreen', eyebrow: 'The living room edit', heading: 'Save 20% on sofas & armchairs', text: 'Hand-finished seating with free white-glove delivery.', buttonText: 'Shop seating' },
    newArrivalsHeading: 'New this season',
    countdownHeading: 'Seating event ends in',
    help: { heading: 'Book a free design consultation' },
    // Magazine: centred masthead, arches, cream bands, full-bleed campaign.
    look: {
      // Luxury magazine: a manifesto straight after the hero, slow scroll, no countdown.
      header: { layout: 'logo-center' },
      collections: { shape: 'arch', aspect: 'portrait', labelPosition: 'below', labelAlign: 'center' },
      statement: { backgroundColor: '#F7F3EC' },
      promo: { style: { layout: 'full-bleed' }, settings: { textAlign: 'left', verticalAlign: 'middle' } },
      features: { align: 'left' },
      newsletter: { backgroundColor: '' },
      sequence: ['statement', 'collections', 'products', 'story', 'promo', 'newArrivals', 'testimonials', 'gallery', 'stories', 'features', 'trust', 'newsletter', 'faq'],
      omit: ['countdownBanner', 'contactForm'],
    },
  },
  funnel: {
    storeName: 'Voltline',
    tagline: 'Smart tech, honest prices',
    announcements: ['1-year warranty on every device', 'Free delivery over ৳2,500'],
    colors: { ink: '#4C1D95', onInk: '#ffffff', tint: '#F5F3FF' },
    slides: [
      { photo: 'headphonesYellow', heading: 'Hear every detail', subheading: 'Wireless sound with 40-hour battery life.', buttonText: 'Shop audio' },
      { photo: 'deskGadgets', heading: 'Upgrade your everyday', subheading: 'Smart gadgets that just work — no learning curve.', buttonText: 'Shop all tech' },
      { photo: 'smartwatch', heading: 'Your health, on your wrist', subheading: 'Track sleep, steps and heart rate around the clock.', buttonText: 'Shop wearables' },
    ],
    categoriesHeading: 'Shop by category',
    productsHeading: 'Best-selling gadgets',
    productsDescription: 'Top-rated tech, tested by our team and loved by customers.',
    stories: [
      { photo: 'laptopDesk', eyebrow: 'Tested in-house', heading: 'We test everything we sell', text: 'Before a product makes it to our store it spends two weeks on our desks and in our bags. If it does not impress us, it does not make the cut.' },
      { photo: 'watchWhite', eyebrow: 'Peace of mind', heading: '1-year warranty, zero fine print', text: 'If something goes wrong in the first year, we repair or replace it — free. Our local support team handles everything, no shipping overseas.' },
    ],
    features: [
      { icon: 'shield', heading: '1-year warranty', text: 'Free repair or replacement, no fine print.' },
      { icon: 'zap', heading: 'Same-day dispatch', text: 'Order before 3pm and it ships today.' },
      { icon: 'headphones', heading: 'Local tech support', text: 'Real experts, in your language.' },
    ],
    galleryHeading: 'Tech in the wild',
    gallery: [
      { photo: 'deskGadgets', caption: 'Desk setup' },
      { photo: 'smartwatch', caption: 'Pulse smartwatch' },
      { photo: 'headphonesYellow', caption: 'Studio wireless' },
      { photo: 'laptopDesk', caption: 'Work from anywhere' },
      { photo: 'watchWhite', caption: 'Minimal watch' },
      { photo: 'sneakerBlack', caption: 'Run tracking' },
    ],
    reviews: [
      { quote: 'Battery life is unreal and the sound quality beats headphones I paid double for. Delivery was next-day.', author: 'Sakib R.', avatar: 'avatarB' },
      { quote: 'My watch had an issue after three months — they replaced it in two days, no arguments. That is real service.', author: 'Nusrat J.', avatar: 'avatarE' },
      { quote: 'Every gadget I have bought here has been solid. Honest descriptions, fair prices.', author: 'Fahim K.', avatar: 'avatarD' },
    ],
    faqs: [
      { question: 'What does the warranty cover?', answer: 'Any manufacturing defect within 12 months of delivery is repaired or replaced free of charge — just message our support team.' },
      ...COMMON_FAQS,
    ],
    newsletter: { heading: 'Get first access to tech deals', text: 'Flash sales and new launches, straight to your inbox.', buttonText: 'Sign me up' },
    statement: { eyebrow: 'Why Voltline', text: 'Tech that makes life easier — tested by us, backed by a real warranty, at an honest price.' },
    promo: { photo: 'deskGadgets', eyebrow: 'Mega tech week', heading: 'Up to 40% off audio & wearables', text: 'Our lowest prices of the year on best-sellers.', buttonText: 'Shop the deals' },
    newArrivalsHeading: 'New releases',
    countdownHeading: 'Tech week deals end in',
    help: { heading: 'Not sure which gadget is right for you?' },
    // Product-tech: rounded cards, labels set inside tiles, violet bands.
    look: {
      // Dark glowing tech launch: alternating night bands, proof before the pitch.
      announcement: { backgroundColor: '#7C3AED', textColor: '#ffffff' },
      collections: { shape: 'rectangle', cornerRadius: 20, aspect: 'square', labelPosition: 'overlay-center', overlayOpacity: 35, hover: 'lift' },
      statement: { backgroundColor: '#0A0A12' },
      statementStyle: { textColor: '#ffffff' },
      promo: { style: { layout: 'boxed', borderRadius: 28, marginTop: { desktop: 32 }, marginBottom: { desktop: 32 } } },
      countdown: { backgroundColor: '#0A0A12', textColor: '#ffffff' },
      newsletter: { backgroundColor: '' },
      sequence: ['trust', 'products', 'features', 'promo', 'newArrivals', 'testimonials', 'statement', 'countdown', 'collections', 'story', 'stories', 'gallery', 'faq', 'newsletter'],
      omit: ['contactForm'],
    },
  },
  adFunnel: {
    storeName: 'Ember Roasters',
    tagline: 'Small-batch specialty coffee',
    announcements: ['Roasted fresh every Monday', 'Free delivery on 2+ bags'],
    colors: { ink: '#3B2416', onInk: '#FDF6EC', tint: '#FBF3E9' },
    slides: [
      { photo: 'coffeeCheers', heading: 'Better mornings start here', subheading: 'Specialty coffee, roasted fresh and delivered to your door.', buttonText: 'Shop coffee' },
      { photo: 'beans', heading: 'Roasted this week, not this year', subheading: 'Every bag is roasted to order in small batches.', buttonText: 'Find your roast' },
      { photo: 'latte', heading: 'Café quality at home', subheading: 'Everything you need to brew like a barista.', buttonText: 'Shop brewing gear' },
    ],
    categoriesHeading: 'Find your brew',
    productsHeading: 'Customer favourites',
    productsDescription: 'Our most-loved roasts, from bright and fruity to rich and chocolatey.',
    stories: [
      { photo: 'beans', eyebrow: 'Farm to cup', heading: 'Sourced directly from growers', text: 'We buy straight from the farms we work with and pay well above fair-trade prices. Traceable beans, better coffee, better livelihoods.' },
      { photo: 'latte', eyebrow: 'Fresh, always', heading: 'Roasted to order, every Monday', text: 'Coffee is at its best within weeks of roasting. That is why we never stockpile — your bag is roasted after you order it, then shipped the same day.' },
    ],
    features: [
      { icon: 'leaf', heading: 'Ethically sourced', text: 'Direct trade with partner farms.' },
      { icon: 'clock', heading: 'Roasted to order', text: 'Fresh every week, never stale stock.' },
      { icon: 'heart', heading: 'Love it or it’s free', text: 'Not your cup? We’ll replace it.' },
    ],
    galleryHeading: 'Brewed by our community',
    gallery: [
      { photo: 'latte', caption: 'Morning flat white' },
      { photo: 'coffeeCheers', caption: 'Sunday brunch' },
      { photo: 'beans', caption: 'House espresso' },
      { photo: 'juice', caption: 'Cold brew season' },
      { photo: 'laptopDesk', caption: 'Work fuel' },
      { photo: 'tote', caption: 'Market day' },
    ],
    reviews: [
      { quote: 'You can genuinely taste the freshness. I cancelled my supermarket coffee and haven’t looked back.', author: 'Ayesha P.', avatar: 'avatarA' },
      { quote: 'The house espresso is incredible — chocolatey and smooth. Arrived two days after roasting.', author: 'Rahim U.', avatar: 'avatarD' },
      { quote: 'Great coffee, beautiful packaging and lovely people. Makes the perfect gift too.', author: 'Tasnim F.', avatar: 'avatarE' },
    ],
    faqs: [
      { question: 'Whole bean or ground?', answer: 'Both! Choose whole bean, or pick your brew method at checkout and we’ll grind it perfectly for you.' },
      ...COMMON_FAQS,
    ],
    newsletter: { heading: 'Your first bag, 15% off', text: 'Brewing guides, new origins and subscriber-only roasts.', buttonText: 'Claim my discount' },
    statement: { eyebrow: 'Our craft', text: 'Great coffee is simple: exceptional beans, roasted with care, brewed fresh.' },
    promo: { photo: 'latte', eyebrow: 'Subscribe & save', heading: 'Never run out — save 15% on every bag', text: 'Fresh coffee on your schedule. Skip or cancel anytime.', buttonText: 'Start my subscription' },
    newArrivalsHeading: 'New origins',
    countdownHeading: 'Limited roast available for',
    help: { heading: 'Need help choosing a roast?' },
    // Warm & playful: organic blob shapes, pill buttons, cream bands.
    look: {
      // Pastel and playful: a ticker under the hero, stickers, rotated cards.
      header: { layout: 'menu-center' },
      marquee: {
        items: ['Roasted this week', 'Free delivery on 2+ bags', 'Single origin', 'Brew guides inside', 'Ethically sourced'],
        settings: { backgroundColor: '#F59E0B', textColor: '#2A1A10', size: 'md', font: 'heading', separator: '✦', tilt: 0, borders: true, speed: 40 },
      },
      collections: { shape: 'blob', aspect: 'square', labelPosition: 'below', labelAlign: 'center' },
      statement: { backgroundColor: '#FBF3E9' },
      promo: { style: { layout: 'boxed', borderRadius: 40, marginTop: { desktop: 32 }, marginBottom: { desktop: 32 } } },
      newsletter: { backgroundColor: '' },
      sequence: ['marquee', 'collections', 'products', 'story', 'testimonials', 'promo', 'newArrivals', 'features', 'statement', 'gallery', 'countdown', 'stories', 'trust', 'faq', 'newsletter'],
      omit: ['contactForm'],
    },
  },
  wellness: {
    storeName: 'Lumière',
    tagline: 'Clean skincare that works',
    announcements: ['Dermatologist tested · Cruelty free', 'Free gift with orders over ৳2,500'],
    colors: { ink: '#134E4A', onInk: '#F0FDFA', tint: '#F4F1EC' },
    slides: [
      { photo: 'serum', heading: 'Your glow, naturally', subheading: 'Clean, gentle formulas that deliver visible results in 14 days.', buttonText: 'Shop skincare' },
      { photo: 'amberBottle', heading: 'The radiance serum', subheading: 'Vitamin C + niacinamide for brighter, even skin.', buttonText: 'Discover the serum' },
      { photo: 'juice', heading: 'Glow from the inside out', subheading: 'Wellness essentials for your daily ritual.', buttonText: 'Shop wellness' },
    ],
    categoriesHeading: 'Shop by concern',
    productsHeading: 'Bestsellers',
    productsDescription: 'The formulas behind thousands of five-star reviews.',
    stories: [
      { photo: 'amberBottle', eyebrow: 'Clean science', heading: 'Only what your skin needs', text: 'Every formula is free from parabens, sulfates and synthetic fragrance — built around proven actives at concentrations that actually make a difference.' },
      { photo: 'serum', eyebrow: 'Visible results', heading: 'Brighter skin in 14 days', text: 'In our customer trial, 9 out of 10 people saw a more radiant, even skin tone after two weeks of daily use. Gentle enough for sensitive skin.' },
    ],
    features: [
      { icon: 'leaf', heading: 'Clean ingredients', text: 'No parabens, sulfates or fillers.' },
      { icon: 'sparkles', heading: 'Results you can see', text: 'Clinically proven actives.' },
      { icon: 'heart', heading: 'Cruelty free', text: 'Never tested on animals.' },
    ],
    galleryHeading: 'Your daily ritual',
    gallery: [
      { photo: 'serum', caption: 'Radiance serum' },
      { photo: 'amberBottle', caption: 'Night oil' },
      { photo: 'juice', caption: 'Morning ritual' },
      { photo: 'tote', caption: 'The gift set' },
      { photo: 'knit', caption: 'Self-care Sunday' },
      { photo: 'gallerywall', caption: 'Shelfie' },
    ],
    reviews: [
      { quote: 'My skin has never looked this clear. Two weeks in and people are asking what I changed!', author: 'Rumana A.', avatar: 'avatarA' },
      { quote: 'I have very sensitive skin and this is the first serum that hasn’t caused any irritation. Obsessed.', author: 'Priya D.', avatar: 'avatarE' },
      { quote: 'Gorgeous packaging, fast delivery, and it genuinely works. Already on my third bottle.', author: 'Sumaiya L.', avatar: 'avatarC' },
    ],
    faqs: [
      { question: 'Is it suitable for sensitive skin?', answer: 'Yes — all our formulas are dermatologist tested and free from common irritants. We still recommend a patch test before first use.' },
      ...COMMON_FAQS,
    ],
    newsletter: { heading: 'Join for 10% off + skincare tips', text: 'Personalised routines, new launches and exclusive offers.', buttonText: 'Get my 10% off' },
    statement: { eyebrow: 'Our promise', text: 'Clean, effective skincare that respects your skin — and shows real results.' },
    promo: { photo: 'amberBottle', eyebrow: 'Bundle & save', heading: 'The complete glow routine — save 25%', text: 'Cleanser, serum and moisturiser, perfectly paired.', buttonText: 'Shop the bundle' },
    newArrivalsHeading: 'New launches',
    countdownHeading: 'Bundle offer ends in',
    help: { heading: 'Get a free personalised routine' },
    // Trust-first beauty: pill tiles, soft teal bands, review-forward.
    look: {
      // Trust-first beauty: guarantees and reviews before anything else.
      header: { layout: 'menu-center' },
      collections: { shape: 'pill', aspect: 'portrait', labelPosition: 'below', labelAlign: 'center' },
      statement: { backgroundColor: '#F0FDFA' },
      promo: { style: { layout: 'boxed', borderRadius: 24, marginTop: { desktop: 24 }, marginBottom: { desktop: 24 } } },
      newsletter: { backgroundColor: '' },
      sequence: ['trust', 'testimonials', 'products', 'story', 'features', 'promo', 'newArrivals', 'countdown', 'collections', 'statement', 'stories', 'gallery', 'faq', 'newsletter'],
    },
  },
} satisfies Record<string, DefaultHomepagePreset>;

/** Convenience: wraps a preset as a ready-to-apply starter template. */
export function defaultHomepageTemplate(
  id: string,
  preset: DefaultHomepagePreset,
  name = 'Default homepage',
): StarterTemplate {
  return {
    id,
    name,
    description: `A complete ${preset.tagline.toLowerCase()} storefront — hero slideshow, collections, stories, reviews, FAQ and more.`,
    previewImageUrl: demoImage(DEMO_PHOTOS[preset.slides[0].photo], 600, 400),
    sections: buildDefaultHomepage(preset),
  };
}
