import { demoImage, DEMO_PHOTOS, type ShopSample, type StarterTemplate, type StarterTemplateBlock } from '@zetsite/theme-kit';

// Sample content for a new store: the merchant replaces all of it.
const PHOTO = {
  marketVeg: '1464226184884-fa280b87c399',
  stall: '1557844352-761f2565b576',
  crates: '1471193945509-9ad0617afabf',
  carrots: '1582515073490-39981397c445',
  mango: '1553279768-865429fa0078',
  watermelon: '1587049352846-4a222e784d38',
  honey: '1558642452-9d2a7deb7f62',
  rice: '1586201375761-83865001e31c',
  potato: '1518977676601-b53f82aba655',
  tomato: '1592924357228-91a4daadcfea',
  ploughing: '1574943320219-553eb213f72d',
  spices: '1596040033229-a9821ebd058d',
  broccoli: '1615485290382-441e4d049cb5',
  milk: '1550583724-b2692b85b150',
  eggs: '1506976785307-8732e854ad03',
  banana: '1481349518771-20055b2a7b24',
  lettuce: '1622206151226-18ca2c9ab4a1',
  oil: '1474979266404-7eaacbcd87c5',
  strawberry: '1464965911861-746a04b4bca6',
} as const;

const photo = (key: keyof typeof PHOTO, w = 900, h?: number) => demoImage(PHOTO[key], w, h);

export const ORGANIC_SAMPLES: ShopSample[] = [
  { group: 'Fruit', title: 'Himsagar mango', photo: PHOTO.mango, price: 140, compareAt: 170, chips: ['1 kg'] },
  { group: 'Vegetables', title: 'Vine tomato', photo: PHOTO.tomato, price: 60, chips: ['500 g'] },
  { group: 'Pantry', title: 'Raw Sundarbans honey', photo: PHOTO.honey, price: 650, chips: ['500 g'] },
  { group: 'Dairy & eggs', title: 'Free-range eggs', photo: PHOTO.eggs, price: 165, chips: ['12 pieces'] },
  { group: 'Vegetables', title: 'Young carrots', photo: PHOTO.carrots, price: 70, chips: ['500 g'] },
  { group: 'Pantry', title: 'Chinigura rice', photo: PHOTO.rice, price: 150, chips: ['1 kg'] },
  { group: 'Fruit', title: 'Watermelon', photo: PHOTO.watermelon, price: 220, compareAt: 260, chips: ['About 4 kg'] },
  { group: 'Dairy & eggs', title: 'Farm milk', photo: PHOTO.milk, price: 95, chips: ['1 litre'] },
  { group: 'Vegetables', title: 'New potatoes', photo: PHOTO.potato, price: 45, chips: ['1 kg'] },
  { group: 'Fruit', title: 'Sagar banana', photo: PHOTO.banana, price: 110, chips: ['12 pieces'] },
];

const season = (name: string, note: string, image: keyof typeof PHOTO, from: number, to: number): StarterTemplateBlock => ({
  type: 'seasonItem',
  settings: { name, note, imageUrl: photo(image, 400, 400), from: String(from), to: String(to), url: '/' },
});

const step = (time: string, heading: string, text: string): StarterTemplateBlock => ({ type: 'harvestStep', settings: { time, heading, text } });
const tile = (settings: Record<string, unknown>): StarterTemplateBlock => ({ type: 'tile', settings: { url: '/', ...settings } });
const promise = (icon: string, heading: string, text: string): StarterTemplateBlock => ({ type: 'promise', settings: { icon, heading, text } });
const review = (quote: string, author: string, avatar: string): StarterTemplateBlock => ({ type: 'testimonial', settings: { quote, author, rating: 5, avatarUrl: demoImage(avatar, 160, 160) } });
const question = (q: string, answer: string): StarterTemplateBlock => ({ type: 'faqItem', settings: { question: q, answer } });

const sections: StarterTemplate['sections'] = [
  {
    type: 'announcementBar',
    settings: { backgroundColor: '#F4B41A', textColor: '#17301C', intervalSeconds: 4 },
    blocks: [
      { type: 'announcement', settings: { text: 'Order by 10 pm, delivered tomorrow morning', url: '' } },
      { type: 'announcement', settings: { text: 'Free delivery over ৳1,000', url: '' } },
    ],
  },
  {
    type: 'header',
    settings: { storeName: 'Matir Bazar', tagline: '', layout: 'menu-center' },
    blocks: [
      {
        type: 'menu',
        settings: {
          items: [
            { label: 'Vegetables', url: '/' },
            { label: 'Fruit', url: '/' },
            { label: 'Dairy & eggs', url: '/' },
            { label: 'Pantry', url: '/' },
            { label: 'Our farms', url: '/' },
          ],
        },
      },
    ],
  },
  {
    type: 'tileGrid',
    settings: { layout: 'lead', cornerRadius: 28 },
    style: { paddingTop: { desktop: 24, mobile: 12 }, paddingBottom: { desktop: 12, mobile: 8 } },
    blocks: [
      tile({ imageUrl: photo('stall', 1800), heading: 'Picked this morning', text: 'Vegetables, fruit and staples from farms we know by name.', buttonText: 'Start shopping' }),
      tile({ imageUrl: photo('honey', 900), badge: '10% off', heading: 'Raw honey from the Sundarbans', text: 'This week only' }),
      tile({ backgroundColor: '#DDEBC8', imageUrl: photo('broccoli', 900), imageStyle: 'cutout', heading: 'The weekly box', text: '7 kinds of greens, chosen by the farm', buttonText: 'See the box' }),
    ],
  },
  {
    type: 'promises',
    settings: {},
    blocks: [
      promise('truck', 'Next-morning delivery', 'Order by 10 pm'),
      promise('leaf', 'Grown without chemicals', 'Every farm is visited by us'),
      promise('refresh', 'Not fresh? Money back', 'Tell us within 24 hours'),
      promise('lock', 'Cash on delivery', 'Or bKash, Nagad and card'),
    ],
  },
  {
    type: 'collectionList',
    settings: { columnsDesktop: 6, columnsTablet: 4, columnsMobile: 3, shape: 'circle', aspect: 'square', labelPosition: 'below', labelAlign: 'center', layoutMobile: 'carousel', gapDesktop: 24, gapMobile: 14, align: 'left' },
    blocks: [{ type: 'heading', settings: { text: 'What do you need today?', size: 'md' } }],
  },
  { type: 'productTabs', settings: { heading: 'Fresh in today', text: '', limit: 10, columns: 5 } },
  {
    type: 'seasonCalendar',
    settings: {},
    blocks: [
      season('Himsagar mango', 'Rajshahi', 'mango', 5, 8),
      season('Watermelon', 'Khulna', 'watermelon', 2, 5),
      season('Vine tomato', 'Jashore', 'tomato', 11, 3),
      season('Carrot', 'Manikganj', 'carrots', 12, 3),
      season('New potato', 'Munshiganj', 'potato', 1, 3),
      season('Strawberry', 'Rajshahi', 'strawberry', 1, 3),
      season('Lettuce', 'Savar', 'lettuce', 11, 2),
      season('Sundarbans honey', 'Satkhira', 'honey', 4, 6),
      season('Bitter gourd', 'Narsingdi', 'marketVeg', 4, 10),
      season('Aman rice', 'Dinajpur', 'rice', 11, 1),
      season('Sagar banana', 'Narsingdi', 'banana', 1, 12),
    ],
  },
  {
    type: 'tileGrid',
    settings: { heading: 'Good reasons to fill the basket', layout: 'even', cornerRadius: 28 },
    blocks: [
      tile({ imageUrl: photo('strawberry', 900), badge: '20% off', heading: 'Strawberries by the tray', text: '2 kg, straight from the field' }),
      tile({ imageUrl: photo('spices', 900), heading: 'Ground this week', text: 'Turmeric, chilli and coriander' }),
      tile({ imageUrl: photo('oil', 900), heading: 'Cold-pressed oils', text: 'Mustard, sesame and coconut' }),
      tile({ imageUrl: photo('eggs', 900), heading: 'Eggs every week', text: 'Set it once, skip any time' }),
    ],
  },
  {
    type: 'harvestTimeline',
    settings: { heading: 'From the field to your door', text: 'Nothing waits in a warehouse. We pick what you ordered.', imageUrl: photo('ploughing', 1400, 1500), caption: 'One of our partner farms' },
    blocks: [
      step('10:00 pm', 'Orders close', 'We send each farm the exact list.'),
      step('5:30 am', 'Picking starts', 'In the cool of the morning, so leaves stay crisp.'),
      step('7:00 am', 'Washed and packed', 'In paper and crates we take back and use again.'),
      step('9:00 am', 'At your door', 'You check it before you pay.'),
    ],
  },
  {
    type: 'deal',
    settings: {
      heading: 'The family basket',
      text: 'Rice, eggs, potatoes, onions and six seasonal vegetables. Enough for four people for a week.',
      price: '৳1,450',
      wasPrice: '৳1,720',
      buttonText: 'Order the basket',
      buttonUrl: '/',
      imageUrl: photo('crates', 1400, 1100),
      panelColor: '#1F5130',
      textColor: '#ffffff',
      cornerRadius: 28,
      endsAt: '',
    },
  },
  {
    type: 'testimonials',
    settings: { cardColor: '#EEF4E4', cornerRadius: 28 },
    blocks: [
      { type: 'heading', settings: { text: 'From our customers’ kitchens', size: 'md' } },
      review('The spinach still had dew on it. I haven’t been to the bazaar in three months.', 'Farhana M.', DEMO_PHOTOS.avatarA),
      review('My children eat the carrots raw before I can cook them. That never happened before.', 'Imran Q.', DEMO_PHOTOS.avatarB),
      review('Two tomatoes arrived soft, and the money was back the same afternoon.', 'Lamia T.', DEMO_PHOTOS.avatarE),
    ],
  },
  {
    type: 'faq',
    settings: {},
    blocks: [
      { type: 'heading', settings: { text: 'Before you order', size: 'md' } },
      question('When will my order arrive?', 'Order by 10 pm and it reaches you the next morning. Outside Dhaka it takes one day longer.'),
      question('What if something isn’t fresh?', 'Send us a photo within 24 hours and we refund that item. No need to send it back.'),
      question('Can I choose the size or ripeness?', 'Yes. Write it in the order note and the packer will look for it.'),
      question('How can I pay?', 'Cash when it arrives, or bKash, Nagad and card when you order.'),
    ],
  },
  {
    type: 'newsletter',
    settings: { panelColor: '#FFE9B8', buttonText: 'Send me the list', cornerRadius: 28 },
    blocks: [
      { type: 'heading', settings: { text: 'What’s ripe this week', size: 'md' } },
      { type: 'text', settings: { content: 'One short email every Friday with the new harvest.' } },
    ],
  },
  { type: 'footer', settings: { wordmark: 'Matir Bazar' } },
];

export const starterTemplates: StarterTemplate[] = [
  {
    id: 'organic-default',
    name: 'Default homepage',
    description: 'A complete organic food store: offers, categories, products with add to cart, a season calendar, reviews and questions.',
    previewImageUrl: photo('stall', 600, 400),
    sections,
  },
];
