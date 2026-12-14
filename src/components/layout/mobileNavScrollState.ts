export const MOBILE_NAV_TOP_RESET_Y = 64;
export const MOBILE_NAV_COMPACT_MIN_Y = 120;
export const MOBILE_NAV_DOWN_THRESHOLD = 28;
export const MOBILE_NAV_UP_THRESHOLD = 24;
export const MOBILE_NAV_DEADZONE = 2;

export interface MobileNavScrollState {
  compact: boolean;
  lastY: number;
  accumulated: number;
}

export interface MobileNavScrollInput {
  scrollY: number;
  isDesktop: boolean;
  disabled: boolean;
  holdState?: boolean;
}

export function createInitialMobileNavScrollState(scrollY = 0): MobileNavScrollState {
  return {
    compact: false,
    lastY: Math.max(0, scrollY),
    accumulated: 0,
  };
}

/**
 * Pure scroll-compaction state machine for the mobile main navigation.
 *
 * - Default state (`compact: false`): full top bar + floating bottom pill & Pay tax CTA.
 * - Scroll-down state (`compact: true`): 4 floating corner bordered icon buttons.
 * - Smoothly restores the default state when scrolling back up or returning near top.
 */
export function stepMobileNavScrollState(
  prev: MobileNavScrollState,
  input: MobileNavScrollInput,
): MobileNavScrollState {
  const nextY = Math.max(0, Number.isFinite(input.scrollY) ? input.scrollY : 0);

  if (input.isDesktop || input.disabled) {
    return { compact: false, lastY: nextY, accumulated: 0 };
  }

  if (input.holdState) {
    return { compact: prev.compact, lastY: nextY, accumulated: 0 };
  }

  if (nextY < MOBILE_NAV_TOP_RESET_Y) {
    return { compact: false, lastY: nextY, accumulated: 0 };
  }

  const delta = nextY - prev.lastY;
  if (Math.abs(delta) < MOBILE_NAV_DEADZONE) {
    return { compact: prev.compact, lastY: nextY, accumulated: prev.accumulated };
  }

  const baseAccumulated =
    (delta > 0 && prev.accumulated < 0) || (delta < 0 && prev.accumulated > 0)
      ? 0
      : prev.accumulated;
  const nextAccumulated = baseAccumulated + delta;

  if (nextY >= MOBILE_NAV_COMPACT_MIN_Y && nextAccumulated >= MOBILE_NAV_DOWN_THRESHOLD) {
    return { compact: true, lastY: nextY, accumulated: 0 };
  }

  if (nextAccumulated <= -MOBILE_NAV_UP_THRESHOLD) {
    return { compact: false, lastY: nextY, accumulated: 0 };
  }

  return { compact: prev.compact, lastY: nextY, accumulated: nextAccumulated };
}

export type CompactHomeAction = 'scroll-top' | 'navigate-home';

/**
 * Determines what the bottom-left Home corner button should do when tapped
 * in the mobile scroll-down state.
 */
export function resolveCompactHomeAction(currentRoute: string): CompactHomeAction {
  return currentRoute === 'taxpayer_home' || currentRoute === 'dashboard'
    ? 'scroll-top'
    : 'navigate-home';
}

/**
 * Determines what the bottom-left Home corner button should do when tapped
 * in the public/Home2 mobile scroll-down state.
 */
export function resolvePublicCompactHomeAction(activeKey: 'home' | 'guide' | 'report' | null): CompactHomeAction {
  return activeKey === 'home' ? 'scroll-top' : 'navigate-home';
}
