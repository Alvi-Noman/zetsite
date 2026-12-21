import { demoImage, type ShopSample, type StarterTemplate, type StarterTemplateBlock, type StarterTemplateSection } from '@zetsite/theme-kit';
import { P, type PhotoName } from './photos.js';
import type { ZetDemo } from '../shared.js';

/**
 * One industry's example shop. Everything is sample text the merchant edits:
 * keep claims to what any honest shop could say, and leave out numbers
 * ("10,000 happy customers") that nobody has earned yet.
 */
export interface ZetContent {
  /** One line about the theme for the admin's theme library. */
  blurb: string;
  /** Extra words the theme library's search should find it by. */
  keywords: string;
  store: string;
  offers: string[];
  searchText: string;
  slides: { photo: PhotoName; heading: string; text: string; button: string }[];
  /** Two small banners, for themes whose banner has them. */
  sides?: [PhotoName, string][];
  categories: [string, PhotoName][];
  categoriesHeading?: string;
  /** Category, name, photo, price, earlier price (0 for none), facts or option values. */
  products: [string, string, PhotoName, number, number, string[]][];
  newHeading?: string;
  flashHeading?: string;
  promises?: [string, string, string][];
  special: StarterTemplateSection[];
  faq: [string, string][];
  /** Homepage order; s1, s2... are the `special` sections, c1 and c2 rows of the shop's own collections. */
  order: ('promises' | 'categories' | 'flash' | 'new' | 'c1' | 'c2' | 's1' | 's2' | 's3' | 'faq')[];
}

export const photo = (name: PhotoName, width = 900, height?: number) => demoImage(P[name], width, height);

// ---- Shorthand for the `special` sections

export const shopBy = (heading: string, items: { label: string; text?: string; photo?: PhotoName; icon?: string }[], cornerRadius = 8): StarterTemplateSection => ({
  type: 'shortcuts',
  settings: { heading, text: '', cornerRadius },
  blocks: items.map((i) => ({ type: 'shortcut', settings: { label: i.label, text: i.text ?? '', icon: i.icon ?? '', imageUrl: i.photo ? photo(i.photo, 700, 525) : '', url: '' } })),
});

export const findModel = (heading: string, text: string, labels: [string, string, string], groups: Record<string, string[]>): StarterTemplateSection => ({
  type: 'finder',
  settings: { heading, text, firstLabel: labels[0], secondLabel: labels[1], buttonText: labels[2] },
  blocks: Object.entries(groups).map(([name, options]) => ({ type: 'finderGroup', settings: { name, options: options.join('\n') } })),
});

export const table = (heading: string, text: string, columns: string, rows: string[], note = ''): StarterTemplateSection => ({
  type: 'infoTable',
  settings: { heading, text, columns, rows: rows.map((cells) => ({ cells })), note },
});

export const orderSteps = (heading: string, steps: [string, string][]): StarterTemplateSection => ({
  type: 'steps',
  settings: { heading, text: '' },
  blocks: steps.map(([h, text]) => ({ type: 'step', settings: { heading: h, text } })),
});

export const why = (picture: PhotoName, heading: string, text: string, points: string[], imageSide: 'left' | 'right' = 'left', cornerRadius = 8): StarterTemplateSection => ({
  type: 'whyPanel',
  settings: { imageUrl: photo(picture, 1200, 900), heading, text, points: points.join('\n'), imageSide, cornerRadius },
});

const PROMISES: [string, string, string][] = [
  ['truck', 'সারা দেশে ডেলিভারি', 'ঢাকায় ১–২ দিন, বাইরে ২–৪ দিন'],
  ['creditCard', 'ক্যাশ অন ডেলিভারি', 'পণ্য হাতে পেয়ে টাকা দিন'],
  ['refresh', 'সহজ এক্সচেঞ্জ', 'সমস্যা হলে ৭ দিনের মধ্যে জানান'],
  ['headphones', 'ফোনে সহায়তা', 'সকাল ১০টা থেকে রাত ১০টা'],
];

// ---- Content to what the admin uses

export function demoOf(c: ZetContent): ZetDemo {
  return {
    categories: c.categories.map(([name, p]) => ({ name, photo: P[p] })),
    samples: c.products.map(([group, title, p, price, compareAt, chips]): ShopSample => ({ group, title, photo: P[p], price, ...(compareAt ? { compareAt } : {}), chips })),
  };
}

const block = (type: string, settings: Record<string, unknown>): StarterTemplateBlock => ({ type, settings });

export function starterOf(id: string, c: ZetContent): StarterTemplate {
  const groups = [...new Set(c.products.map(([group]) => group))];
  const row = (n: 1 | 2): StarterTemplateSection => ({ type: 'featuredCollection', settings: { heading: '', source: `c${n}`, exampleGroup: groups[n - 1] } });
  const parts: Record<ZetContent['order'][number], StarterTemplateSection | undefined> = {
    promises: { type: 'promises', settings: {}, blocks: (c.promises ?? PROMISES).map(([icon, heading, text]) => block('promise', { icon, heading, text })) },
    categories: { type: 'collectionList', settings: { heading: c.categoriesHeading ?? 'ক্যাটাগরি' } },
    flash: { type: 'flashSale', settings: { heading: c.flashHeading ?? 'আজকের অফার' } },
    new: { type: 'featuredCollection', settings: { heading: c.newHeading ?? 'নতুন পণ্য', source: 'newest' } },
    c1: row(1),
    c2: row(2),
    s1: c.special[0],
    s2: c.special[1],
    s3: c.special[2],
    faq: {
      type: 'faq',
      settings: {},
      blocks: [block('heading', { text: 'সাধারণ প্রশ্ন', size: 'md' }), ...c.faq.map(([question, answer]) => block('faqItem', { question, answer }))],
    },
  };
  return {
    id: `${id}-default`,
    name: 'Default homepage',
    description: c.blurb,
    previewImageUrl: photo(c.slides[0].photo, 600, 400),
    sections: [
      { type: 'announcementBar', settings: {}, blocks: c.offers.map((text) => block('announcement', { text, url: '' })) },
      { type: 'header', settings: { storeName: c.store, searchText: c.searchText } },
      {
        type: 'heroSlideshow',
        settings: {},
        blocks: [
          ...c.slides.map((s) => block('slide', { imageUrl: photo(s.photo, 1600, 900), heading: s.heading, subheading: s.text, buttonText: s.button, buttonUrl: '/' })),
          ...(c.sides ?? []).map(([p, heading]) => block('sideBanner', { imageUrl: photo(p, 800, 450), heading, buttonUrl: '/' })),
        ],
      },
      ...c.order.map((key) => parts[key]).filter((s): s is StarterTemplateSection => !!s),
      // The admin swaps the sample name for the store's own, here and in the header.
      { type: 'footer', settings: { text: c.store } },
    ],
  };
}
