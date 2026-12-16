// Groups section types for the "Add section" library, mirroring how
// Shopify/Elementor/PageFly organize their section pickers (Banners,
// Products, Content, Social proof, Marketing) rather than one flat list.
export const SECTION_CATEGORIES: { label: string; types: string[] }[] = [
  {
    label: 'Modern landing',
    types: ['lpHero', 'lpTicker', 'lpLookGrid', 'lpChapters', 'lpCallouts', 'lpBenefits', 'lpPainPoints', 'lpSteps', 'lpStats', 'lpCompare', 'lpReviews', 'lpGuarantee', 'lpFaq', 'lpFinalCta', 'lpOrder', 'lpFooter'],
  },
  { label: 'Banners', types: ['hero', 'heroSlideshow', 'heroVideo', 'announcementBar', 'marquee', 'tileGrid'] },
  { label: 'Products', types: ['featuredCollection', 'collectionList', 'productSpecs', 'variantSwatches', 'productTabs', 'specSheet', 'hotspots'] },
  { label: 'Content', types: ['richText', 'multiColumn', 'gallery', 'videoBlock', 'beforeAfter', 'customHtml', 'seasonCalendar', 'harvestTimeline'] },
  { label: 'Social proof', types: ['testimonials', 'faq', 'logoBar', 'socialProofBar', 'comparisonTable', 'ratingBadge', 'trustBadges', 'promises'] },
  { label: 'Conversion', types: ['problemSolution', 'howItWorks', 'finalCta', 'orderForm'] },
  { label: 'Marketing', types: ['newsletter', 'countdownBanner', 'deal', 'contactForm'] },
];

export function categoryForType(type: string): string {
  return SECTION_CATEGORIES.find((c) => c.types.includes(type))?.label ?? 'Other';
}
