export type NavLocale = 'en' | 'bn';

export interface TaxpayerNavItem {
  id: string;
  route: string;
  en: string;
  bn: string;
  category?: string;
}

export type MobileDockSlotId =
  | 'overview'
  | 'activity'
  | 'pay'
  | 'beneficiaries'
  | 'more';

export interface MobileDockSlot {
  id: MobileDockSlotId;
  route?: string;
  en: string;
  bn: string;
  kind: 'route' | 'pay' | 'more';
}

export const DESKTOP_PRIMARY_LINKS: readonly TaxpayerNavItem[] = [
  { id: 'overview', route: 'taxpayer_home', en: 'Overview', bn: 'সংক্ষিপ্ত বিবরণ' },
  { id: 'beneficiaries', route: 'beneficiaries', en: 'Beneficiaries', bn: 'উপকারভোগী' },
  { id: 'activity', route: 'history', en: 'Activity', bn: 'লেনদেন' },
  { id: 'ledger', route: 'ledger', en: 'Tax ledger', bn: 'কর লেজার' },
  { id: 'certificates', route: 'certificates', en: 'Tax credit certificates', bn: 'কর ক্রেডিট সনদপত্র' },
  { id: 'notifications', route: 'account_notifications', en: 'Notifications', bn: 'বিজ্ঞপ্তি' },
] as const;

export const DESKTOP_ACCOUNT_LINKS: readonly TaxpayerNavItem[] = [
  { id: 'profile', route: 'account_profile', en: 'Profile', bn: 'প্রোফাইল' },
  { id: 'settings', route: 'account_settings', en: 'Profile settings', bn: 'প্রোফাইল সেটিংস' },
] as const;

export const MOBILE_TAXPAYER_DOCK_SLOTS: readonly MobileDockSlot[] = [
  { id: 'overview', route: 'taxpayer_home', en: 'Overview', bn: 'সংক্ষিপ্ত বিবরণ', kind: 'route' },
  { id: 'activity', route: 'history', en: 'Activity', bn: 'লেনদেন', kind: 'route' },
  { id: 'pay', en: 'Pay tax', bn: 'কর পরিশোধ', kind: 'pay' },
  { id: 'beneficiaries', route: 'beneficiaries', en: 'Beneficiaries', bn: 'উপকারভোগী', kind: 'route' },
  { id: 'more', en: 'More', bn: 'আরও', kind: 'more' },
] as const;

export interface MobileTaxpayerPillTab {
  id: 'overview' | 'beneficiaries' | 'activity';
  route: string;
  en: string;
  bn: string;
}

export const MOBILE_TAXPAYER_PILL_TABS: readonly MobileTaxpayerPillTab[] = [
  { id: 'overview', route: 'taxpayer_home', en: 'Home', bn: 'হোম' },
  { id: 'beneficiaries', route: 'beneficiaries', en: 'Beneficiaries', bn: 'উপকারভোগী' },
  { id: 'activity', route: 'history', en: 'Activity', bn: 'লেনদেন' },
] as const;

export const DESKTOP_ACTIVITY_ROUTES = new Set<string>([
  'history',
  'journey',
  'corrections',
  'verify',
]);

export const DESKTOP_NOTIFICATION_ROUTES = new Set<string>([
  'account_notifications',
  'notifications',
  'payment_notifications',
]);

export const MOBILE_DOCK_OVERVIEW_ROUTES = new Set<string>([
  'taxpayer_home',
  'dashboard',
]);

export const MOBILE_DOCK_ACTIVITY_ROUTES = new Set<string>([
  'history',
  'journey',
  'corrections',
  'certificates',
  'verify',
]);

export const MOBILE_DOCK_BENEFICIARIES_ROUTES = new Set<string>([
  'beneficiaries',
]);

export const MOBILE_DOCK_MORE_ROUTES = new Set<string>([
  'ledger',
  'account_profile',
  'account_settings',
  'account_notifications',
  'notifications',
  'payment_notifications',
  'services',
  'manage_authorization',
  'secure_workspace',
]);

/**
 * Desktop left rail active matcher.
 * Enforces D2: `certificates` activates ONLY Tax credit certificates, never Activity.
 */
export function isDesktopRailRouteActive(itemRoute: string, currentRoute: string): boolean {
  if (itemRoute === 'taxpayer_home') {
    return currentRoute === 'taxpayer_home' || currentRoute === 'dashboard';
  }
  if (itemRoute === 'history') {
    return DESKTOP_ACTIVITY_ROUTES.has(currentRoute);
  }
  if (itemRoute === 'account_notifications') {
    return DESKTOP_NOTIFICATION_ROUTES.has(currentRoute);
  }
  return currentRoute === itemRoute;
}

/**
 * Desktop account card active matcher.
 * Profile and Profile settings highlight independently.
 */
export function isDesktopAccountRouteActive(itemRoute: string, currentRoute: string): boolean {
  return currentRoute === itemRoute;
}

/**
 * Mobile bottom dock active matcher (signed-in 5-cell dock).
 * Enforces D2: Pay is never active, and Overview / Activity / Beneficiaries / More
 * are strictly mutually exclusive route groups.
 */
export function isMobileDockSlotActive(slotId: MobileDockSlotId, currentRoute: string): boolean {
  switch (slotId) {
    case 'overview':
      return MOBILE_DOCK_OVERVIEW_ROUTES.has(currentRoute);
    case 'activity':
      return MOBILE_DOCK_ACTIVITY_ROUTES.has(currentRoute);
    case 'pay':
      return false;
    case 'beneficiaries':
      return MOBILE_DOCK_BENEFICIARIES_ROUTES.has(currentRoute);
    case 'more':
      return MOBILE_DOCK_MORE_ROUTES.has(currentRoute);
  }
}

/**
 * Exact destination highlighter for items inside the More / Services drawer.
 */
export function isDrawerRouteActive(
  item: { route: string; category?: string },
  currentRoute: string,
  routeParams: Record<string, string | undefined>,
  isTaxpayer: boolean,
): boolean {
  if (item.category && routeParams.category !== item.category) return false;
  if (currentRoute === item.route) return true;
  if (isTaxpayer && item.route === 'taxpayer_home' && currentRoute === 'dashboard') return true;
  return false;
}
