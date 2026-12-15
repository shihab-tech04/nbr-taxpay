import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

test('desktop account links include Profile without Profile settings', () => {
  assert.deepEqual(
    DESKTOP_ACCOUNT_LINKS.map((item) => item.route),
    ['account_profile'],
  );

  assert.equal(isDesktopAccountRouteActive('account_profile', 'account_profile'), true);
  assert.equal(isDesktopAccountRouteActive('account_profile', 'taxpayer_home'), false);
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
    'account_notifications',
    'notifications',
    'payment_notifications',
    'services',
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
  assert.equal(isMobileDockSlotActive('more', 'account_profile'), true);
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

test('desktop main navigation is 10% wider (216px/246px) and nav items never exceed font-weight 400', () => {
  const refCss = readFileSync('src/styles/taxpay-taxpayer-reference.css', 'utf8');
  const parityCss = readFileSync('src/styles/taxpayer-sobaike-parity.css', 'utf8');
  const typoCss = readFileSync('src/styles/taxpay-responsive-typography.css', 'utf8');
  const railTsx = readFileSync('src/components/layout/TaxpayerReferenceRail.tsx', 'utf8');

  assert.match(refCss, /--taxpay-rail-width:\s*216px;/);
  assert.match(refCss, /--taxpay-rail-width:\s*246px;/);
  assert.match(parityCss, /\.taxpayer-reference-links button\s*\{[^}]*font-weight:\s*400;/s);
  assert.match(parityCss, /\.taxpayer-reference-links button\[aria-current="page"\]\s*\{[^}]*font-weight:\s*400;/s);
  assert.match(parityCss, /\.taxpayer-reference-rail-bottom button\[aria-current="page"\]\s*\{[^}]*font-weight:\s*400;/s);
  assert.match(typoCss, /\.taxpayer-reference-links button\s*\{\s*font-weight:\s*var\(--taxpayer-reading-weight\);\s*\}/);
  assert.doesNotMatch(railTsx, /account_notifications[\s\S]*font-semibold/);
});
