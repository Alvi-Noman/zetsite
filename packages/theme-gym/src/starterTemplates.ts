import { defaultHomepageTemplate, demoImage, DEMO_PHOTOS, DEFAULT_HOMEPAGE_PRESETS, type DefaultHomepagePreset, type StarterTemplate, type StarterTemplateSection } from '@zetsite/theme-kit';

export type { StarterTemplate, StarterTemplateBlock, StarterTemplateSection } from '@zetsite/theme-kit';

const DARK = '#0B0B0C';
const SURF = '#151517';
const RED = '#FF3D2E';

const photo = (key: keyof typeof DEMO_PHOTOS, w = 900, h?: number) => demoImage(DEMO_PHOTOS[key], w, h);

const schedule: StarterTemplateSection = {
  type: 'classSchedule',
  settings: { eyebrow: 'Timetable', heading: 'THIS WEEK AT IRONHOUSE', text: 'Over 60 coached classes a week. Book in the app or at the front desk.', buttonText: 'Book a class', buttonUrl: '/' },
  blocks: [
    ['Mon', '06:30', 'Strength Foundations', 'Coach Rafi', '60 min', 'medium'],
    ['Mon', '12:15', 'Lunch Express HIIT', 'Coach Nusrat', '30 min', 'high'],
    ['Mon', '18:00', 'Barbell Club', 'Coach Rafi', '75 min', 'high'],
    ['Mon', '19:30', 'Mobility & Recovery', 'Coach Tania', '45 min', 'low'],
    ['Tue', '07:00', 'Spin Sprint', 'Coach Imran', '45 min', 'high'],
    ['Tue', '17:30', 'Boxing Conditioning', 'Coach Sakib', '60 min', 'high'],
    ['Tue', '19:00', 'Yoga Flow', 'Coach Tania', '60 min', 'low'],
    ['Wed', '06:30', 'Metcon', 'Coach Nusrat', '45 min', 'high'],
    ['Wed', '18:00', 'Glutes & Core', 'Coach Maliha', '45 min', 'medium'],
    ['Thu', '07:00', 'Strength Foundations', 'Coach Rafi', '60 min', 'medium'],
    ['Thu', '18:30', 'Boxing Technique', 'Coach Sakib', '60 min', 'medium'],
    ['Fri', '06:30', 'HIIT Burn', 'Coach Nusrat', '45 min', 'high'],
    ['Fri', '18:00', 'Olympic Lifting', 'Coach Rafi', '75 min', 'high'],
    ['Sat', '09:00', 'Team WOD', 'All coaches', '60 min', 'high'],
    ['Sat', '11:00', 'Beginners Bootcamp', 'Coach Maliha', '60 min', 'medium'],
    ['Sun', '10:00', 'Stretch & Restore', 'Coach Tania', '45 min', 'low'],
  ].map(([day, time, name, coach, duration, intensity]) => ({ type: 'classSlot', settings: { day, time, name, coach, duration, intensity } })),
};

const plans: StarterTemplateSection = {
  type: 'membershipPlans',
  settings: { eyebrow: 'Memberships', heading: 'PICK YOUR PLAN', text: 'No joining fee this month. Freeze or cancel any time with 30 days’ notice.', yearlyDiscount: 20, footnote: 'Every plan includes a free body-composition scan and coached onboarding.', backgroundColor: SURF },
  blocks: [
    { type: 'membershipPlan', settings: { name: 'Basic', price: '৳2,500', period: '/month', description: 'Gym floor access on your schedule.', features: 'Gym floor access\nOpen 5am – 11pm\nFree fitness assessment\nApp workout library', buttonText: 'Choose Basic', buttonUrl: '/' } },
    { type: 'membershipPlan', settings: { name: 'Pro', price: '৳4,000', period: '/month', description: 'Our most popular all-access plan.', features: 'Everything in Basic\nUnlimited group classes\nRecovery zone & sauna\n1 PT session every month', highlighted: true, badge: 'Most popular', buttonText: 'Choose Pro', buttonUrl: '/' } },
    { type: 'membershipPlan', settings: { name: 'Elite', price: '৳7,500', period: '/month', description: 'Coached, programmed and accountable.', features: 'Everything in Pro\n8 PT sessions every month\nCustom nutrition plan\n2 guest passes a month', buttonText: 'Choose Elite', buttonUrl: '/' } },
  ],
};

const coaches: StarterTemplateSection = {
  type: 'trainers',
  settings: { eyebrow: 'The team', heading: 'MEET YOUR COACHES', text: 'Certified, experienced and obsessed with your progress.' },
  blocks: [
    { type: 'trainer', settings: { imageUrl: photo('trainerMan', 700, 930), name: 'Rafi Ahmed', role: 'Head coach', specialties: 'Strength, Olympic lifting', instagramUrl: 'https://instagram.com' } },
    { type: 'trainer', settings: { imageUrl: photo('pullWoman', 700, 930), name: 'Nusrat Jahan', role: 'HIIT lead', specialties: 'Conditioning, Fat loss', instagramUrl: 'https://instagram.com' } },
    { type: 'trainer', settings: { imageUrl: photo('curlMan', 700, 930), name: 'Sakib Khan', role: 'Boxing coach', specialties: 'Boxing, Footwork', instagramUrl: 'https://instagram.com' } },
    { type: 'trainer', settings: { imageUrl: photo('womanFocus', 700, 930), name: 'Maliha Rahman', role: 'Personal trainer', specialties: 'Glutes, Beginners', instagramUrl: 'https://instagram.com' } },
  ],
};

const stats: StarterTemplateSection = {
  type: 'statsBand',
  settings: { variant: 'accent' },
  blocks: [
    { type: 'stat', settings: { value: '1,200+', label: 'Active members', iconName: 'users' } },
    { type: 'stat', settings: { value: '60+', label: 'Classes a week', iconName: 'calendar' } },
    { type: 'stat', settings: { value: '15', label: 'Certified coaches', iconName: 'trophy' } },
    { type: 'stat', settings: { value: '98%', label: 'Would recommend', iconName: 'thumbsUp' } },
  ],
};

const bmi: StarterTemplateSection = {
  type: 'bmiCalculator',
  settings: { eyebrow: 'Know your numbers', heading: 'BMI CALCULATOR', text: 'A quick starting point. Your coach does a full body-composition scan on day one.', imageUrl: photo('dumbbellGrip', 900, 1120), buttonText: 'Get a free plan', buttonUrl: '/' },
};

const gymPreset: DefaultHomepagePreset = {
  ...DEFAULT_HOMEPAGE_PRESETS.gym,
  look: {
    announcement: { backgroundColor: RED, textColor: '#ffffff' },
    header: { layout: 'menu-center' },
    hero: { height: 'full', width: 'full', contentPosition: 'bottom-left', headingSize: 'xxl', overlay: 55, overlayStyle: 'gradient', indicatorStyle: 'dots', imageBehavior: 'ambient' },
    surface: { backgroundColor: DARK, textColor: '#ffffff' },
    storyBand: { backgroundColor: SURF, textColor: '#ffffff' },
    marquee: {
      items: ['STRENGTH', 'HIIT', 'BOXING', 'SPIN', 'YOGA', 'MOBILITY'],
      settings: { backgroundColor: RED, textColor: DARK, size: 'lg', separator: 'star', speed: 30 },
    },
    trustItems: [
      { icon: 'clock', heading: 'OPEN 5AM – 11PM', text: 'Seven days a week, holidays included.' },
      { icon: 'users', heading: 'COACHED CLASSES', text: '60+ sessions every week, all levels.' },
      { icon: 'heartPulse', heading: 'RECOVERY ZONE', text: 'Sauna, ice bath and mobility area.' },
      { icon: 'badgeCheck', heading: 'NO LOCK-IN', text: 'Freeze or cancel with 30 days’ notice.' },
    ],
    trust: { variant: 'strip', columns: 4, align: 'left', backgroundColor: DARK, textColor: '#ffffff' },
    featuresHeading: 'PROGRAMS BUILT FOR RESULTS',
    features: { variant: 'boxes', columns: 4, align: 'left', backgroundColor: DARK, textColor: '#ffffff', gap: 16 },
    statement: { backgroundColor: DARK, textColor: '#ffffff', align: 'left' },
    collections: { align: 'left', shape: 'rectangle', cornerRadius: 0, labelPosition: 'overlay-bottom', labelSize: 'lg', overlayOpacity: 50, gapDesktop: 8, gapMobile: 8, hover: 'zoom' },
    products: { align: 'left', imageAspect: 'portrait', gap: 16, backgroundColor: DARK },
    productButton: { variant: 'outline' },
    promo: {
      settings: { textAlign: 'left', mobileAlign: 'left', verticalAlign: 'bottom', overlayOpacity: 0.55, height: 'large' },
      style: { layout: 'full-bleed' },
      button: { variant: 'accent' },
    },
    countdown: { backgroundColor: RED, textColor: '#ffffff' },
    gallery: { gap: 4 },
    reviewsHeading: 'REAL MEMBERS. REAL RESULTS.',
    testimonials: { layout: 'grid', backgroundColor: SURF, textColor: '#ffffff' },
    faqHeading: 'GOT QUESTIONS?',
    newsletter: { backgroundColor: SURF, textColor: '#ffffff', align: 'left' },
    closingMarquee: {
      items: ['IRONHOUSE', 'NO SHORTCUTS', 'JUST RESULTS'],
      settings: { backgroundColor: DARK, textColor: '#ffffff', size: 'xl', separator: 'asterisk', tilt: -2, borders: true, speed: 40, direction: 'right' },
    },
    footer: { wordmark: 'IRONHOUSE', backgroundColor: SURF, textColor: '#ffffff' },
    sequence: ['marquee', 'trust', 'features', 'story', 'promo', 'testimonials', 'gallery', 'products', 'collections', 'countdown', 'faq', 'contact', 'newsletter'],
    omit: ['newArrivals', 'stories', 'statement'],
    extras: [
      { after: 'features', section: stats },
      { after: 'story', section: schedule },
      { after: 'story', section: plans },
      { after: 'promo', section: coaches },
      { after: 'gallery', section: bmi },
    ],
  },
};

export const starterTemplates: StarterTemplate[] = [defaultHomepageTemplate('gym-default', gymPreset)];
