import { demoImage, DEMO_PHOTOS, type ShopSample, type StarterTemplate, type StarterTemplateBlock } from '@zetsite/theme-kit';

// Sample content for a new store: the merchant replaces all of it.
const PHOTO = {
  earbudsFlat: '1590658268037-6bf12165a8df',
  earbudsRed: '1606220588913-b3aacb4d2f46',
  keyboardWhite: '1587829741301-dc798b83add3',
  mouse: '1527864550417-7fd91fc51a46',
  headphonesGrey: '1583394838336-acd977736f90',
  headphonesBlack: '1618366712010-f4ae9c647dcb',
  keycaps: '1595225476474-87563907a212',
  speaker: '1545454675-3531b543be5d',
  headphonesTan: '1484704849700-f032a568e944',
  desk: '1616440347437-b1c73416efc2',
  gaming: '1600861194942-f883de0dfe96',
  camera: '1526170375885-4d8ecf77b99f',
  laptopGlow: '1531297484001-80022131f5a1',
  headphonesYellow: DEMO_PHOTOS.headphonesYellow,
  watchWhite: DEMO_PHOTOS.watchWhite,
} as const;

const photo = (key: keyof typeof PHOTO, w = 900, h?: number) => demoImage(PHOTO[key], w, h);

export const GADGET_SAMPLES: ShopSample[] = [
  { group: 'Audio', title: 'Wireless over-ear headphones', photo: PHOTO.headphonesGrey, price: 4990, compareAt: 5900, chips: ['40 h battery', 'Foldable'] },
  { group: 'Desk', title: 'Mechanical keyboard, 75%', photo: PHOTO.keycaps, price: 6450, chips: ['Hot-swap', 'USB-C'] },
  { group: 'Wearables', title: 'Fitness watch', photo: PHOTO.watchWhite, price: 3750, chips: ['7 day battery', '5 ATM'] },
  { group: 'Audio', title: 'True wireless earbuds', photo: PHOTO.earbudsRed, price: 2490, compareAt: 2990, chips: ['Bluetooth 5.3', '24 h'] },
  { group: 'Desk', title: 'Silent wireless mouse', photo: PHOTO.mouse, price: 1290, chips: ['2.4 GHz', '1600 DPI'] },
  { group: 'Audio', title: 'Bookshelf speaker', photo: PHOTO.speaker, price: 8900, chips: ['60 W', 'Optical in'] },
  { group: 'Desk', title: 'Slim keyboard', photo: PHOTO.keyboardWhite, price: 2850, chips: ['Bluetooth', '3 devices'] },
  { group: 'Cameras', title: 'Instant camera', photo: PHOTO.camera, price: 12500, chips: ['Flash', 'USB charging'] },
];

const tile = (settings: Record<string, unknown>): StarterTemplateBlock => ({ type: 'tile', settings: { url: '/', ...settings } });
const promise = (icon: string, heading: string, text: string): StarterTemplateBlock => ({ type: 'promise', settings: { icon, heading, text } });
const point = (x: number, y: number, heading: string, text: string): StarterTemplateBlock => ({ type: 'hotspot', settings: { x, y, heading, text } });
const review = (quote: string, author: string, avatar: string): StarterTemplateBlock => ({ type: 'testimonial', settings: { quote, author, rating: 5, avatarUrl: demoImage(avatar, 160, 160) } });
const question = (q: string, answer: string): StarterTemplateBlock => ({ type: 'faqItem', settings: { question: q, answer } });
const model = (settings: Record<string, unknown>): StarterTemplateBlock => ({ type: 'specModel', settings: { buttonText: 'View', url: '/', ...settings } });

const sections: StarterTemplate['sections'] = [
  {
    type: 'header',
    settings: { storeName: 'Plugged', tagline: '', layout: 'menu-center' },
    blocks: [
      {
        type: 'menu',
        settings: {
          items: [
            { label: 'Audio', url: '/' },
            { label: 'Wearables', url: '/' },
            { label: 'Desk', url: '/' },
            { label: 'Cameras', url: '/' },
            { label: 'Deals', url: '/' },
          ],
        },
      },
    ],
  },
  {
    type: 'tileGrid',
    settings: { layout: 'mosaic', cornerRadius: 24 },
    style: { paddingTop: { desktop: 16, mobile: 10 }, paddingBottom: { desktop: 8, mobile: 4 } },
    blocks: [
      tile({ size: 'large', imageUrl: photo('headphonesYellow', 1800), heading: 'Sound that stays all week', text: 'Over-ear headphones with a 40-hour battery.', buttonText: 'Shop headphones' }),
      tile({ size: 'small', imageUrl: photo('keycaps', 900), heading: 'Keyboards', text: 'From ৳2,850' }),
      tile({ size: 'small', imageUrl: photo('watchWhite', 900), heading: 'Watches', text: 'From ৳3,750' }),
      tile({ size: 'wide', imageUrl: photo('desk', 1400), badge: 'Save ৳3,000', heading: 'The whole desk, one price', text: 'Keyboard, mouse, speakers and stand' }),
    ],
  },
  {
    type: 'promises',
    settings: {},
    blocks: [
      promise('badgeCheck', '1-year warranty', 'Repaired or replaced in Dhaka'),
      promise('truck', 'Delivered in 1–3 days', 'Anywhere in Bangladesh'),
      promise('refresh', '7-day exchange', 'Opened the box? Still fine'),
      promise('lock', 'Cash on delivery', 'Or bKash, Nagad and card'),
    ],
  },
  { type: 'productTabs', settings: { heading: 'Selling fast', text: '', limit: 8, columns: 4 } },
  {
    type: 'hotspots',
    settings: { heading: 'Built to be repaired', text: 'Every part that wears out can be swapped at home.', imageUrl: photo('headphonesTan', 1600), buttonText: 'See the headphones', buttonUrl: '/' },
    blocks: [
      point(45, 55, 'Aluminium cups', 'Machined from one piece, so there is no seam to crack.'),
      point(84, 33, 'Cushions that twist off', 'Memory foam under soft leather. New ones cost ৳350.'),
      point(40, 18, 'Steel headband', 'Bend it, sit on it, pack it. It springs back.'),
      point(64, 72, 'Detachable cable', 'Plug in when the battery is flat and keep listening.'),
    ],
  },
  {
    type: 'specSheet',
    settings: { heading: 'Which headphones are for you?', text: '' },
    blocks: [
      model({ name: 'Lite', price: '৳2,990', imageUrl: photo('headphonesGrey', 700, 700), specs: 'Battery: 30 hours\nNoise cancelling: No\nWeight: 190 g\nCharging: USB-C\nBluetooth: 5.3\nWarranty: 1 year' }),
      model({ name: 'Studio', price: '৳4,990', badge: 'Our pick', imageUrl: photo('headphonesBlack', 700, 700), specs: 'Battery: 40 hours\nNoise cancelling: Yes\nWeight: 250 g\nCharging: USB-C, fast\nBluetooth: 5.3\nWarranty: 1 year' }),
      model({ name: 'Reference', price: '৳9,490', imageUrl: photo('headphonesTan', 700, 700), specs: 'Battery: 50 hours\nNoise cancelling: Adaptive\nWeight: 270 g\nCharging: USB-C, fast\nBluetooth: 5.3\nWarranty: 1 year' }),
    ],
  },
  {
    type: 'deal',
    settings: {
      heading: 'Earbuds, half the fuss',
      text: 'They connect when you open the case and charge fully in an hour.',
      price: '৳2,490',
      wasPrice: '৳2,990',
      buttonText: 'Get the deal',
      buttonUrl: '/',
      imageUrl: photo('earbudsFlat', 1400, 1100),
      panelColor: '#15171A',
      textColor: '#ffffff',
      endsAt: '',
    },
  },
  {
    type: 'tileGrid',
    settings: { heading: 'Pick your setup', layout: 'even', cornerRadius: 24 },
    blocks: [
      tile({ imageUrl: photo('keyboardWhite', 1100), heading: 'Work from home', text: 'Quiet keys, clear calls' }),
      tile({ imageUrl: photo('gaming', 1100), heading: 'Play after dark', text: 'Controllers, headsets, lights' }),
      tile({ imageUrl: photo('laptopGlow', 1100), heading: 'On the move', text: 'Chargers, hubs and sleeves' }),
    ],
  },
  {
    type: 'testimonials',
    settings: { cardColor: '#ffffff', cornerRadius: 24 },
    blocks: [
      { type: 'heading', settings: { text: 'After a month of use', size: 'md' } },
      review('I charge the headphones on Sunday and forget about it until the next one.', 'Sakib R.', DEMO_PHOTOS.avatarB),
      review('One key stopped working. They posted a new switch and I fixed it in a minute.', 'Nusrat J.', DEMO_PHOTOS.avatarC),
      review('The comparison table told me to buy the cheaper model. It was right.', 'Fahim K.', DEMO_PHOTOS.avatarD),
    ],
  },
  {
    type: 'faq',
    settings: {},
    blocks: [
      { type: 'heading', settings: { text: 'Questions we get', size: 'md' } },
      question('Are these original products?', 'Yes. Every item comes from the brand or its official distributor, with the box and serial number intact.'),
      question('What does the warranty cover?', 'Any fault that isn’t an accident, for 12 months. Bring it to us or send it by courier; we pay the return.'),
      question('Can I open the box and still exchange it?', 'Yes, within 7 days, as long as everything that was in the box comes back.'),
      question('How long does delivery take?', 'One day in Dhaka, two to three days elsewhere.'),
    ],
  },
  {
    type: 'newsletter',
    settings: { panelColor: '#ffffff', buttonText: 'Tell me first' },
    blocks: [
      { type: 'heading', settings: { text: 'Hear about restocks first', size: 'md' } },
      { type: 'text', settings: { content: 'New arrivals and price drops. Two emails a month at most.' } },
    ],
  },
  { type: 'footer', settings: {} },
];

export const starterTemplates: StarterTemplate[] = [
  {
    id: 'gadget-default',
    name: 'Default homepage',
    description: 'A complete gadget store: photo mosaic, products by category, hotspots, a spec comparison, deals, reviews and questions.',
    previewImageUrl: photo('headphonesYellow', 600, 400),
    sections,
  },
];
