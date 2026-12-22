import {
  BarChart3,
  Building2,
  Grid3x3,
  Home,
  Images,
  Megaphone,
  Settings,
  Share2,
  ShoppingBag,
  Store,
  Tag,
  Users,
  Video,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  children?: { label: string; to: string }[];
}

/** The admin's pages, shared by the sidebar, the phone bar and Ctrl K search. */
export const NAV_GROUPS: { label: string; items: NavItem[] }[] = [
  {
    label: 'Sell',
    items: [
      { label: 'Home', to: '/home', icon: Home },
      {
        label: 'Orders',
        to: '/orders',
        icon: ShoppingBag,
        children: [
          { label: 'All orders', to: '/orders' },
          { label: 'Abandoned checkouts', to: '/orders/abandoned' },
        ],
      },
      {
        label: 'Products',
        to: '/products',
        icon: Tag,
        children: [
          { label: 'All products', to: '/products' },
          { label: 'Collections', to: '/products/collections' },
        ],
      },
      { label: 'Customers', to: '/customers', icon: Users },
    ],
  },
  {
    label: 'Grow',
    items: [
      {
        label: 'Storefront',
        to: '/storefront',
        icon: Store,
        children: [
          { label: 'Themes', to: '/storefront' },
          { label: 'Landing pages', to: '/storefront/landing-pages' },
        ],
      },
      { label: 'Files', to: '/files', icon: Images },
      { label: 'Recordings', to: '/recordings', icon: Video },
      {
        label: 'Marketing',
        to: '/marketing',
        icon: Megaphone,
        children: [
          { label: 'Overview', to: '/marketing' },
          { label: 'Discounts', to: '/discounts' },
        ],
      },
      {
        label: 'Analytics',
        to: '/analytics',
        icon: BarChart3,
        children: [
          { label: 'Overview', to: '/analytics' },
          { label: 'Live view', to: '/analytics/live' },
        ],
      },
    ],
  },
  {
    label: 'Manage',
    items: [
      { label: 'Apps', to: '/apps', icon: Grid3x3 },
      { label: 'B2B', to: '/b2b', icon: Building2 },
      { label: 'Channels', to: '/channels', icon: Share2 },
      {
        label: 'Settings',
        to: '/settings',
        icon: Settings,
        children: [
          { label: 'Checkout', to: '/settings/checkout' },
          { label: 'Shipping and delivery', to: '/settings/shipping' },
          { label: 'Fraud protection', to: '/settings/fraud' },
          { label: 'Facebook Pixel', to: '/settings/facebook-pixel' },
          { label: 'Domains', to: '/settings/domains' },
          { label: 'Connected apps', to: '/settings/connected-apps' },
        ],
      },
    ],
  },
];

const under = (path: string, to: string) => path === to || path.startsWith(`${to}/`);

/** True when the current page belongs to this sidebar section. */
export function isInSection(path: string, item: NavItem): boolean {
  return under(path, item.to) || !!item.children?.some((c) => under(path, c.to));
}

/** The child link for the current page: the longest match, so /orders doesn't also light up on /orders/abandoned. */
export function activeChild(path: string, item: NavItem): string | undefined {
  return item.children?.filter((c) => under(path, c.to)).sort((a, b) => b.to.length - a.to.length)[0]?.to;
}

export function pageLabel(path: string): string {
  const pages = NAV_GROUPS.flatMap((g) => g.items).flatMap((i) => [
    { label: i.label, to: i.to },
    ...(i.children ?? []).filter((c) => c.to !== i.to),
  ]);
  return pages.filter((p) => under(path, p.to)).sort((a, b) => b.to.length - a.to.length)[0]?.label ?? 'Page';
}
