import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOBILE_NAV_COMPACT_MIN_Y,
  MOBILE_NAV_TOP_RESET_Y,
  createInitialMobileNavScrollState,
  resolveCompactHomeAction,
  resolvePublicCompactHomeAction,
  stepMobileNavScrollState,
} from '../src/components/layout/mobileNavScrollState.ts';
import {
  MOBILE_TAXPAYER_PILL_TABS,
  isMobileDockSlotActive,
} from '../src/components/layout/taxpayerNavContract.ts';

test('mobile nav stays in default state near top and compacts cleanly on sustained downward scroll', () => {
  let state = createInitialMobileNavScrollState(0);

  // Small scroll inside top zone never compacts
  state = stepMobileNavScrollState(state, { scrollY: 40, isDesktop: false, disabled: false });
  assert.equal(state.compact, false);

  // Still below compact min Y
  state = stepMobileNavScrollState(state, { scrollY: MOBILE_NAV_COMPACT_MIN_Y - 10, isDesktop: false, disabled: false });
  assert.equal(state.compact, false);

  // Sustained scroll down past compact threshold enters scroll-down corner mode
  state = stepMobileNavScrollState(state, { scrollY: MOBILE_NAV_COMPACT_MIN_Y + 40, isDesktop: false, disabled: false });
  assert.equal(state.compact, true);
});

test('mobile nav restores default state on upward scroll or returning near top of page', () => {
  let state = createInitialMobileNavScrollState(0);
  state = stepMobileNavScrollState(state, { scrollY: 240, isDesktop: false, disabled: false });
  assert.equal(state.compact, true);

  // Micro jitter (< 2px) keeps compact state
  state = stepMobileNavScrollState(state, { scrollY: 239, isDesktop: false, disabled: false });
  assert.equal(state.compact, true);

  // Small upward scroll below up-threshold keeps compact state
  state = stepMobileNavScrollState(state, { scrollY: 228, isDesktop: false, disabled: false });
  assert.equal(state.compact, true);

  // Sustained upward scroll restores default state
  state = stepMobileNavScrollState(state, { scrollY: 195, isDesktop: false, disabled: false });
  assert.equal(state.compact, false);

  // Compact again, then jump straight back to top
  state = stepMobileNavScrollState(state, { scrollY: 320, isDesktop: false, disabled: false });
  assert.equal(state.compact, true);
  state = stepMobileNavScrollState(state, { scrollY: MOBILE_NAV_TOP_RESET_Y - 10, isDesktop: false, disabled: false });
  assert.equal(state.compact, false);
});

test('compact Home rebases the expanded state at the actual scroll position before scrolling upward', () => {
  let state = createInitialMobileNavScrollState(440);
  for (const scrollY of [440, 435, 390, 240, 100, 0]) {
    state = stepMobileNavScrollState(state, { scrollY, isDesktop: false, disabled: false });
    assert.equal(state.compact, false, `must stay expanded while returning from ${scrollY}`);
  }
  state = stepMobileNavScrollState(state, { scrollY: 400, isDesktop: false, disabled: false });
  assert.equal(state.compact, true, 'a new downward gesture still compacts');
});

test('desktop viewport, disabled mode, rubber-band negative scroll, and holdState behave safely', () => {
  let state = createInitialMobileNavScrollState(0);

  // Desktop never compacts
  state = stepMobileNavScrollState(state, { scrollY: 400, isDesktop: true, disabled: false });
  assert.equal(state.compact, false);

  // Compact on mobile
  state = stepMobileNavScrollState(state, { scrollY: 0, isDesktop: false, disabled: false });
  state = stepMobileNavScrollState(state, { scrollY: 220, isDesktop: false, disabled: false });
  assert.equal(state.compact, true);

  // Hold state (e.g. pay popover open) preserves compact state without jumping
  state = stepMobileNavScrollState(state, { scrollY: 20, isDesktop: false, disabled: false, holdState: true });
  assert.equal(state.compact, true);

  // Disabled (input focused or transaction route) resets immediately
  state = stepMobileNavScrollState(state, { scrollY: 220, isDesktop: false, disabled: true });
  assert.equal(state.compact, false);

  // Negative iOS overscroll clamps to 0 and stays expanded
  state = stepMobileNavScrollState(state, { scrollY: -24, isDesktop: false, disabled: false });
  assert.equal(state.compact, false);
  assert.equal(state.lastY, 0);
});

test('mobile pill tabs match approved Home -> Beneficiaries -> Activity order and compact home action resolves cleanly', () => {
  assert.deepEqual(
    MOBILE_TAXPAYER_PILL_TABS.map((tab) => ({ id: tab.id, route: tab.route, en: tab.en })),
    [
      { id: 'overview', route: 'taxpayer_home', en: 'Home' },
      { id: 'beneficiaries', route: 'beneficiaries', en: 'Beneficiaries' },
      { id: 'activity', route: 'history', en: 'Activity' },
    ],
  );

  for (const tab of MOBILE_TAXPAYER_PILL_TABS) {
    assert.equal(isMobileDockSlotActive(tab.id, tab.route), true);
  }

  assert.equal(resolveCompactHomeAction('taxpayer_home'), 'scroll-top');
  assert.equal(resolveCompactHomeAction('dashboard'), 'scroll-top');
  assert.equal(resolveCompactHomeAction('beneficiaries'), 'navigate-home');
  assert.equal(resolveCompactHomeAction('history'), 'navigate-home');

  assert.equal(resolvePublicCompactHomeAction('home'), 'scroll-top');
  assert.equal(resolvePublicCompactHomeAction('guide'), 'navigate-home');
  assert.equal(resolvePublicCompactHomeAction('report'), 'navigate-home');
  assert.equal(resolvePublicCompactHomeAction(null), 'navigate-home');
});
