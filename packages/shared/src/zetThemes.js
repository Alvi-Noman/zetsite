/**
 * Zetsite's own industry themes, in the order the admin shows them. All of
 * them are one design with a different setup per industry: see
 * packages/theme-zet. Plain data, so the API can read it without React.
 */
export const ZET_THEMES = [
  { id: 'zet-gadget', name: 'Zet Gadget' },
  { id: 'zet-fashion', name: 'Zet Fashion' },
  { id: 'zet-shoes', name: 'Zet Shoes' },
  { id: 'zet-fit', name: 'Zet Fit' },
  { id: 'zet-cover', name: 'Zet Cover' },
  { id: 'zet-china', name: 'Zet China' },
  { id: 'zet-beauty', name: 'Zet Beauty' },
  { id: 'zet-home', name: 'Zet Home' },
  { id: 'zet-kids', name: 'Zet Kids' },
  { id: 'zet-food', name: 'Zet Food' },
  { id: 'zet-bags', name: 'Zet Bags' },
  { id: 'zet-mart', name: 'Zet Mart' },
  { id: 'zet-modest', name: 'Zet Modest' },
  { id: 'zet-jewel', name: 'Zet Jewel' },
  { id: 'zet-attar', name: 'Zet Attar' },
  { id: 'zet-books', name: 'Zet Books' },
  { id: 'zet-grocery', name: 'Zet Grocery' },
  { id: 'zet-auto', name: 'Zet Auto' },
  { id: 'zet-furniture', name: 'Zet Furniture' },
  { id: 'zet-plants', name: 'Zet Plants' },
  { id: 'zet-watch', name: 'Zet Watch' },
  { id: 'zet-computer', name: 'Zet Computer' },
  { id: 'zet-electric', name: 'Zet Electric' },
  { id: 'zet-pets', name: 'Zet Pets' },
  { id: 'zet-cake', name: 'Zet Cake' },
  { id: 'zet-craft', name: 'Zet Craft' },
  { id: 'zet-gift', name: 'Zet Gift' },
  { id: 'zet-sports', name: 'Zet Sports' },
  { id: 'zet-islamic', name: 'Zet Islamic' },
  { id: 'zet-tools', name: 'Zet Tools' },
];

export const ZET_THEME_IDS = ZET_THEMES.map((t) => t.id);
