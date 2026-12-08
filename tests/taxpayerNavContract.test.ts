import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DESKTOP_ACCOUNT_LINKS,
  DESKTOP_PRIMARY_LINKS,
  MOBILE_TAXPAYER_DOCK_SLOTS,
  isDesktopAccountRouteActive,
  isDesktopRailRouteActive,
  isDrawerRouteActive,
  isMobileDockSlotActive,
} from '../src/components/layout/taxpayerNavContract.ts';

test('desktop rail contract has 6 primary destinations and strictly isolates certificates from Activity', () => {
  assert.deepEqual(
    DESKTOP_PRIMARY_LINKS.map((item) => item.route),
    ['taxpayer_home', 'beneficiaries', 'history', 'ledger', 'certificates', 'account_notifications'],
  );

  // Certificates activates ONLY certificates
  assert.equal(isDesktopRailRouteActive('certificates', 'certificates'), true);
  assert.equal(isDesktopRailRouteActive('history', 'certificates'), false);
  assert.equal(isDesktopRailRouteActive('taxpayer_home', 'certificates'), false);

  // Overview handles both taxpayer_home and dashboard
  assert.equal(isDesktopRailRouteActive('taxpayer_home', 'taxpayer_home'), true);
  assert.equal(isDesktopRailRouteActive('taxpayer_home', 'dashboard'), true);
  assert.equal(isDesktopRailRouteActive('history', 'dashboard'), false);

  // Activity group includes history, journey, corrections, verify (never certificates)
  for (const route of ['history', 'journey', 'corrections', 'verify']) {
    assert.equal(isDesktopRailRouteActive('history', route), true, `${route} activates Activity`);
    assert.equal(isDesktopRailRouteActive('certificates', route), false, `${route} does not activate Certificates`);
  }

  // Notifications group
  for (const route of ['account_notifications', 'notifications', 'payment_notifications']) {
    assert.equal(isDesktopRailRouteActive('account_notifications', route), true);
  }
});

test('desktop account links separate Profile and Profile settings independently', () => {
  assert.deepEqual(
    DESKTOP_ACCOUNT_LINKS.map((item) => item.route),
    ['account_profile', 'account_settings'],
  );

  assert.equal(isDesktopAccountRouteActive('account_profile', 'account_profile'), true);
  assert.equal(isDesktopAccountRouteActive('account_settings', 'account_profile'), false);
  assert.equal(isDesktopAccountRouteActive('account_settings', 'account_settings'), true);
  assert.equal(isDesktopAccountRouteActive('account_profile', 'account_settings'), false);
});

test('mobile signed-in bottom dock defines 5 cells with mutually exclusive active states', () => {
  assert.deepEqual(
    MOBILE_TAXPAYER_DOCK_SLOTS.map((slot) => slot.id),
    ['overview', 'activity', 'pay', 'beneficiaries', 'more'],
  );

  const allRoutes = [
    'taxpayer_home',
    'dashboard',
    'history',
    'journey',
    'corrections',
    'certificates',
    'verify',
    'beneficiaries',
    'ledger',
    'account_profile',
    'account_settings',
    'account_notifications',
    'notifications',
    'payment_notifications',
    'services',
    'manage_authorization',
    'secure_workspace',
  ];

  for (const route of allRoutes) {
    const activeSlots = MOBILE_TAXPAYER_DOCK_SLOTS.filter((slot) =>
      isMobileDockSlotActive(slot.id, route),
    );
    assert.equal(
      activeSlots.length,
      1,
      `Route "${route}" must activate exactly 1 mobile dock cell, got [${activeSlots.map((s) => s.id).join(', ')}]`,
    );
    assert.equal(isMobileDockSlotActive('pay', route), false, `Pay tax must never have aria-current on "${route}"`);
  }

  assert.equal(isMobileDockSlotActive('more', 'ledger'), true);
  assert.equal(isMobileDockSlotActive('more', 'account_settings'), true);
  assert.equal(isMobileDockSlotActive('more', 'services'), true);
  assert.equal(isMobileDockSlotActive('overview', 'ledger'), false);
  assert.equal(isMobileDockSlotActive('activity', 'ledger'), false);
});

test('drawer highlights exact destination rather than aliasing journey/corrections onto Activity', () => {
  assert.equal(isDrawerRouteActive({ route: 'history' }, 'journey', {}, true), false);
  assert.equal(isDrawerRouteActive({ route: 'journey' }, 'journey', {}, true), true);
  assert.equal(isDrawerRouteActive({ route: 'taxpayer_home' }, 'dashboard', {}, true), true);
  assert.equal(isDrawerRouteActive({ route: 'user_guide', category: 'security' }, 'user_guide', { category: 'security' }, false), true);
  assert.equal(isDrawerRouteActive({ route: 'user_guide', category: 'security' }, 'user_guide', {}, false), false);
});
