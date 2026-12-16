import { testLoginTin } from '../testLoginTin';
import { expect, test, type Page } from '@playwright/test';
import { OFFICE_MANAGEMENT_ROUTE_ALIASES } from '../../src/services/routeContract';
import { mockPublishedBannerCms } from './mock-published-banners';

const SAMPLE_CONFIRMED_TX_ID = 'fd718297-1e32-421c-a951-987f4e92a991';
const SAMPLE_CONFIRMED_RECORD = {
  id: SAMPLE_CONFIRMED_TX_ID,
  status: 'SIMULATED_SUCCESS',
  createdAt: '2026-10-18T08:00:00.000Z',
  data: {
    origin: 'TAXPAY_UI',
    service: 'PENALTY',
    amountMinor: 260000,
    details: {
      payerMode: 'OTHER',
      payerName: 'Md. Arif Rahman',
      payerTin: '9999999999999',
      taxpayerName: 'Nusrat Jahan',
      taxpayerTin: '1111111111111',
      assessmentYear: '2026-27',
      receiptReference: 'ACS-2026-000123',
      paymentMethod: 'BKASH',
      taxZone: 'Taxes Zone 1',
      taxCircle: 'circle-1',
      lines: [{
        headId: 120,
        economicCode: '120',
        headNameEn: 'Penalty',
        taxAmount: 0,
        penaltyAmount: 2600,
        surchargeAmount: 0,
        interestAmount: 0,
        totalAmount: 2600,
      }],
    },
  },
};

async function stubDemoApis(page: Page) {
  await mockPublishedBannerCms(page);
  await page.route('**/functions/v1/demo-story1-taxpay/payments/*', async route => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, simulationOnly: true, data: SAMPLE_CONFIRMED_RECORD }),
    });
  });
  await page.route('**/functions/v1/demo-story1-taxpay/**', async route => {
    if (route.request().url().includes('/payments/')) {
      await route.fallback();
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ authorizations: [], notices: [], items: [], unreadCount: 0 }),
    });
  });
}

async function signInPreviewUser1(page: Page, lang: 'en' | 'bn' = 'en') {
  await page.addInitScript(() => {
    localStorage.setItem('korbritto.demo-login-otp.v1:user1', 'complete');
  });
  await page.goto('/?action=taxpayer_login' + (lang === 'bn' ? '&lang=bn' : ''));
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await dialog.locator('#taxpayer-login-user-id').fill(testLoginTin('user1'));
  await dialog.locator('#taxpayer-login-password').fill('user1');
  await dialog.getByTestId('taxpayer-login-submit').click();
  await expect(page.getByTestId('user1-synthetic-workspace')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await stubDemoApis(page);
});

test('G03-01: root, empty, invalid, and retired Home1/Home3 URLs normalize in place to canonical ?action=home-2', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Canonical URL normalization matrix runs once cleanly on desktop');
  const consoleErrors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  page.on('pageerror', err => consoleErrors.push(err.message));

  const inputs: Array<{ url: string; expectBn?: boolean; expectHash?: string }> = [
    { url: '/' },
    { url: '/?' },
    { url: '/?action=' },
    { url: '/?action=invalid_route_xyz' },
    { url: '/?action=landing' },
    { url: '/?action=home-1' },
    { url: '/?action=home-3' },
    { url: '/?lang=bn', expectBn: true },
    { url: '/?action=home-3&lang=bn#top', expectBn: true, expectHash: '#top' },
    { url: '/?action=landing&lang=bn', expectBn: true },
    { url: '/?action=home-2&fromHome3=1&fromHome2=1' },
  ];

  for (const item of inputs) {
    const historyBefore = await page.evaluate(() => window.history.length);
    await page.goto(item.url);
    await expect(page).toHaveURL(/[?&]action=home-2(?:&|#|$)/);
    if (item.expectBn) await expect(page).toHaveURL(/[?&]lang=bn(?:&|#|$)/);
    const urlNow = new URL(page.url());
    expect(urlNow.searchParams.get('action')).toBe('home-2');
    expect(urlNow.searchParams.has('fromHome3')).toBe(false);
    expect(urlNow.searchParams.has('fromHome2')).toBe(false);
    if (item.expectHash) expect(urlNow.hash).toBe(item.expectHash);

    await expect(page.getByTestId('home2-root')).toHaveCount(1);
    await expect(page.getByTestId('home2-root')).toBeVisible();
    await expect(page.locator('[data-testid="home3-root"], .home3-layout, .home3-import-shell, .public-home-sections')).toHaveCount(0);

    const historyAfter = await page.evaluate(() => window.history.length);
    expect(historyAfter - historyBefore).toBeLessThanOrEqual(1);
  }
  expect(consoleErrors).toEqual([]);
});

test('G03-04: all retired Office management route aliases resolve to canonical ?action=home-2 without Office shell', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Office alias matrix runs once cleanly on desktop');
  for (const alias of OFFICE_MANAGEMENT_ROUTE_ALIASES) {
    await page.goto(`/?action=${alias}`);
    await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
    await expect(page.getByTestId('home2-root')).toHaveCount(1);
    await expect(page.locator('[data-testid="home3-root"], .office-workspace, .officer-shell')).toHaveCount(0);
  }
});

test('G03-02 & G03-06 & G03-07: every NBR & Sohojkor logo click target returns to Home2, transaction discard confirms, and direct public receipts close to Home2', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Full logo-target & guest receipt close matrix');
  test.setTimeout(60_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });

  // 1. Home2 desktop NBR logo, Sohojkor logo, and footer Sohojkor logo individually preserve canonical home-2 and modifier-click href
  await page.goto('/?action=home-2&lang=en');
  const home2 = page.getByTestId('home2-root');
  await expect(home2).toBeVisible();
  await expect(home2.getByTestId('home2-header-brand')).toHaveAttribute('href', /[?&]action=home-2(?:&|$)/);
  await home2.getByTestId('home2-nbr-logo').click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await home2.getByTestId('home2-sohojkor-logo').click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await home2.getByTestId('home2-footer-sohojkor-logo').click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);

  // 2. Unified header NBR logo & Sohojkor logo individually on user_guide (EN + BN)
  await home2.getByTestId('home2-card-guide-action').click();
  await expect(page).toHaveURL(/action=user_guide/);
  await expect(page.getByTestId('home2-header-brand')).toHaveAttribute('href', /[?&]action=home-2(?:&|$)/);
  await page.getByTestId('home2-nbr-logo').click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await expect(home2).toBeVisible();

  await page.goto('/?action=user_guide&lang=bn');
  await expect(page.getByTestId('home2-header-brand')).toHaveAttribute('href', /[?&]action=home-2&lang=bn$/);
  await page.getByTestId('home2-sohojkor-logo').click();
  await expect(page).toHaveURL(/[?&]action=home-2&lang=bn(?:&|$)/);
  await expect(home2).toBeVisible();

  // 3. Unified empty-center header brand link + footer Sohojkor logo on incident
  await page.goto('/?action=user_guide&lang=en');
  await expect(page.locator('.public-home-nav')).toHaveCount(0);
  await page.getByTestId('home2-header-brand').click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);

  await home2.getByRole('contentinfo').getByRole('button', { name: 'Report', exact: true }).click();
  await expect(page).toHaveURL(/action=incident/);
  await page.getByTestId('home2-footer-sohojkor-logo').click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await expect(home2).toBeVisible();

  // 4. Mobile logo click targets: Home2 mobile NBR emblem, mobile Sohojkor logo, unified header brand on user_guide, and ConfirmDialog transaction discard on guest
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/?action=home-2&lang=en');
  await home2.getByTestId('home2-nbr-logo').click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await home2.getByTestId('home2-sohojkor-logo').click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);

  await page.goto('/?action=user_guide&lang=en');
  await page.getByTestId('home2-header-brand').click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await expect(home2).toBeVisible();

  // Transaction discard confirmation: ConfirmDialog cancel stays on guest payment; confirm returns to home-2
  await page.goto('/?action=guest&lang=en');
  await page.getByTestId('home2-header-brand').click();
  const leaveDialog = page.getByRole('dialog', { name: 'Leave this payment step?' });
  await expect(leaveDialog).toBeVisible();
  await leaveDialog.getByRole('button', { name: 'Stay here' }).click();
  await expect(leaveDialog).toHaveCount(0);
  await expect(page).toHaveURL(/action=guest/);
  await page.getByTestId('home2-header-brand').click();
  await expect(leaveDialog).toBeVisible();
  await leaveDialog.getByRole('button', { name: 'Leave payment' }).click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);

  // 5. R04: Direct guest public confirmed receipt closes to canonical home-2 (NEVER private history)
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto(`/?action=payment_details&transactionId=${SAMPLE_CONFIRMED_TX_ID}`);
  const confirmedDialog = page.getByRole('dialog');
  await expect(confirmedDialog).toBeVisible();
  expect(new URL(page.url()).searchParams.has('returnTo')).toBe(false);
  const paper = confirmedDialog.locator('.receipt-view__paper');
  const alert = confirmedDialog.getByRole('alert');
  await expect(paper.or(alert)).toBeVisible();
  const renderedConfirmedPaper = await paper.isVisible();
  if (renderedConfirmedPaper) {
    await expect(paper).toContainText(SAMPLE_CONFIRMED_TX_ID);
  }
  await confirmedDialog.getByRole('button', { name: 'Close modal' }).click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await expect(home2).toBeVisible();

  if (renderedConfirmedPaper) {
    // Footer back button on loaded confirmed public certificate uses truthful Back to home label and returns cleanly to home-2
    await page.goto(`/?action=payment_details&transactionId=${SAMPLE_CONFIRMED_TX_ID}`);
    await expect(paper).toBeVisible();
    await confirmedDialog.getByRole('button', { name: 'Back to home', exact: true }).click();
    await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
    await expect(home2).toBeVisible();

    // Direct guest public receipt NOT_FOUND error path still closes cleanly to home-2
    await page.route('**/functions/v1/demo-story1-taxpay/payments/*', route => route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({ success: false, error: 'NOT_FOUND' }),
    }));
    await page.goto(`/?action=payment_details&transactionId=${SAMPLE_CONFIRMED_TX_ID}`);
    await expect(alert).toBeVisible();
    await confirmedDialog.getByRole('button', { name: 'Close modal' }).click();
    await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
    await expect(home2).toBeVisible();
  }

  // 5b. Standalone TravelTax receipt back action displays Back to home (not Back to confirmation) and returns to home-2
  await page.goto('/?action=travel&lang=en');
  const travelMain = page.locator('main');
  await expect(travelMain.getByRole('heading', { name: 'Travel tax', level: 1 })).toBeVisible();
  await travelMain.locator('#travel-passport-first').fill('TEST123456');
  await travelMain.locator('#travel-lookup-first').click();
  await travelMain.getByRole('button', { name: 'Add passenger', exact: true }).click();
  await travelMain.getByRole('button', { name: 'Continue to travel details' }).click();
  await travelMain.locator('#travel-port').selectOption('Benapole');
  await travelMain.locator('#travel-destination').fill('India');
  await travelMain.locator('#travel-departure-date').fill(new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10));
  await travelMain.getByRole('button', { name: 'Continue to review' }).click();
  if (await travelMain.locator('#travel-mobile').isVisible()) {
    await travelMain.locator('#travel-mobile').fill('01712345678');
  }
  if (await travelMain.getByRole('button', { name: 'Make payment', exact: true }).isVisible()) {
    await travelMain.getByRole('button', { name: 'Make payment', exact: true }).click();
  }
  await travelMain.getByRole('button', { name: 'Pay online' }).click();
  await travelMain.getByRole('button', { name: 'Mobile banking' }).click();
  await travelMain.getByRole('radio', { name: 'Nagad' }).check();
  await travelMain.getByLabel(/I confirm the travel information/).check();
  await travelMain.getByRole('button', { name: 'Confirm sample payment' }).click();
  await expect(travelMain.locator('.receipt-view__paper')).toBeVisible({ timeout: 15000 });
  const standaloneBackBtn = travelMain.getByRole('button', { name: 'Back to home', exact: true });
  await expect(standaloneBackBtn).toBeVisible();
  await expect(travelMain.getByRole('button', { name: 'Back to confirmation', exact: true })).toHaveCount(0);
  await standaloneBackBtn.click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await expect(home2).toBeVisible();

  // 6. Login modal, verify modal, and Pay Income Tax journey remain intact
  await home2.getByRole('banner').getByRole('button', { name: 'Log in' }).click();
  await expect(page).toHaveURL(/action=taxpayer_login/);
  await page.getByRole('dialog').getByRole('button', { name: /Close/i }).first().click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);

  await page.goto('/?action=verify');
  const verifyModal = page.getByRole('dialog', { name: 'Payment status & receipt' });
  await expect(verifyModal).toBeVisible();
  await verifyModal.getByRole('button', { name: 'Close modal' }).click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);

  await home2.getByTestId('home2-pay').click();
  const payDialog = page.getByRole('dialog', { name: 'Pay Tax' });
  await expect(payDialog.getByRole('button', { name: 'Walk-in Payment' })).toBeVisible();
  await payDialog.getByRole('button', { name: 'Close payment services' }).click();
  await expect(home2).toBeVisible();
});

test('G03-03 & G03-05: signed-in desktop & mobile brand navigation, private receipt return, logout, and failed-logout retry', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Signed-in desktop + mobile session lifecycle');
  await signInPreviewUser1(page, 'en');

  // Desktop: contextual receipt from Activity returns to Activity, NOT Home2
  await page.getByRole('complementary', { name: 'Taxpayer desktop navigation' }).getByRole('button', { name: 'Activity' }).click();
  await expect(page).toHaveURL(/action=history/);
  await page.goto('/?action=payment_details&returnTo=history');
  const receiptModal = page.getByRole('dialog');
  await expect(receiptModal).toBeVisible();
  await receiptModal.getByRole('button', { name: /Close/i }).first().click();
  await expect(page).toHaveURL(/action=history/);

  // Desktop rail Sohojkor logo returns to Home2 keeping session intact; Dashboard returns without re-login
  await page.locator('.taxpayer-reference-brand').click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  const home2 = page.getByTestId('home2-root');
  await expect(home2.getByRole('banner').getByRole('button', { name: 'Dashboard' })).toBeVisible();
  await expect(home2.getByRole('banner').getByRole('button', { name: 'Log in' })).toHaveCount(0);
  await home2.getByRole('banner').getByRole('button', { name: 'Dashboard' }).click();
  await expect(page).toHaveURL(/action=taxpayer_home/);
  await expect(page.getByTestId('user1-synthetic-workspace')).toBeVisible();

  // Desktop Logout returns to canonical Home2 signed out
  await page.getByRole('complementary', { name: 'Taxpayer desktop navigation' }).getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await expect(home2.getByRole('banner').getByRole('button', { name: 'Log in' })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('taxpay-taxpayer-preview-user'))).toBeNull();

  // Mobile signed-in lifecycle (375x812): logo -> Home2 keeping session -> Dashboard -> mobile menu Logout -> Home2 signed out
  await page.setViewportSize({ width: 375, height: 812 });
  await signInPreviewUser1(page, 'en');
  await page.getByTestId('home2-header-brand').click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await expect(home2.getByRole('banner').getByRole('button', { name: 'Dashboard' })).toBeVisible();
  await home2.getByRole('banner').getByRole('button', { name: 'Dashboard' }).click();
  await expect(page).toHaveURL(/action=taxpayer_home/);
  await page.locator('[data-mobile-dock-more="true"]').click();
  await page.getByRole('dialog', { name: 'Services & menu' }).getByRole('button', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await expect(home2.getByRole('banner').getByRole('button', { name: 'Log in' })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('taxpay-taxpayer-preview-user'))).toBeNull();
});

test('G03-08 & G03-09: Back/Forward/Reload and real taxpayRoute/taxpayParams/taxpaySampleRole history-state sanitization', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'History stack & real state sanitization checks');
  await page.goto('/?action=landing');
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);

  // Poison history.state on an ALREADY-CANONICAL ?action=home-2 URL before reload/boot
  await page.evaluate(() => {
    window.history.replaceState(
      {
        taxpayRoute: 'home-3',
        taxpayParams: { fromHome3: true, fromHome2: true },
        taxpaySampleRole: 'TAXPAYER_INDIVIDUAL',
        fromHome3: true,
      },
      '',
      '/?action=home-2'
    );
  });
  await page.reload();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  const bootState = await page.evaluate(() => window.history.state);
  expect(bootState.taxpayRoute).toBe('home-2');
  expect(bootState.taxpayParams).toEqual({});
  expect('taxpaySampleRole' in bootState).toBe(false);
  expect('fromHome3' in bootState).toBe(false);

  // Navigate Home2 -> User Guide -> Home2 -> Back -> Back -> Forward
  await page.getByTestId('home2-card-guide-action').click();
  await expect(page).toHaveURL(/action=user_guide/);
  await page.getByTestId('home2-header-brand').click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await page.goBack();
  await expect(page).toHaveURL(/action=user_guide/);
  await page.goBack();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await page.goForward();
  await expect(page).toHaveURL(/action=user_guide/);

  // Real-key legacy popstate (?action=home-3 with taxpayRoute/taxpayParams/taxpaySampleRole) sanitizes in place
  await page.evaluate(() => {
    const legacyState = {
      taxpayRoute: 'home-3',
      taxpayParams: { fromHome3: true },
      taxpaySampleRole: 'TAXPAYER_INDIVIDUAL',
    };
    window.history.pushState(legacyState, '', '/?action=home-3&fromHome3=1');
    window.dispatchEvent(new PopStateEvent('popstate', { state: legacyState }));
  });
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await expect(page.getByTestId('home2-root')).toHaveCount(1);
  await expect(page.locator('[data-testid="home3-root"]')).toHaveCount(0);
  const afterPopState = await page.evaluate(() => window.history.state);
  expect(afterPopState.taxpayRoute).toBe('home-2');
  expect(afterPopState.taxpayParams).toEqual({});
  expect('taxpaySampleRole' in afterPopState).toBe(false);
});

test('G03-10, G03-11 & G03-12: 9-viewport EN/BN matrix, keyboard accessibility, and non-home CSS sanity', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Single runner executes full 9-viewport EN/BN matrix and non-home CSS check');
  test.setTimeout(90_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const viewports = [
    { width: 320, height: 812 },
    { width: 375, height: 812 },
    { width: 390, height: 844 },
    { width: 430, height: 932 },
    { width: 667, height: 375 },
    { width: 768, height: 1024 },
    { width: 960, height: 900 },
    { width: 1280, height: 900 },
    { width: 1440, height: 900 },
  ];

  for (const vp of viewports) {
    await page.setViewportSize(vp);
    for (const lang of ['en', 'bn'] as const) {
      await page.goto('/?action=home-2&lang=' + lang);
      await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
      const root = page.getByTestId('home2-root');
      await expect(root).toHaveCount(1);
      await expect(root).toBeVisible();
      await expect(root).toHaveAttribute('lang', lang);

      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `horizontal overflow at ${vp.width}x${vp.height} (${lang})`).toBeLessThanOrEqual(2);

      await expect(root.getByTestId('home2-nbr-logo')).toBeVisible();
      await expect(root.getByTestId('home2-sohojkor-logo')).toBeVisible();
      await expect(root.getByTestId('home2-pay')).toBeVisible();
      await expect(root.getByTestId('home2-other')).toBeVisible();
      await expect(root.getByTestId('home2-reference')).toBeVisible();
      await expect(root.getByRole('contentinfo')).toBeVisible();
    }
  }

  // Non-home public pages (user_guide, incident) CSS sanity on desktop (1280) and mobile (375)
  for (const vp of [{ width: 1280, height: 900 }, { width: 375, height: 812 }]) {
    await page.setViewportSize(vp);
    for (const route of ['user_guide', 'incident']) {
      await page.goto(`/?action=${route}&lang=en`);
      await expect(page.locator('main')).toBeVisible();
      await expect(page.locator('footer')).toBeVisible();
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `non-home ${route} overflow at ${vp.width}`).toBeLessThanOrEqual(2);
    }
  }

  // Keyboard operability on Home2
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/?action=home-2&lang=en');
  const brand = page.getByTestId('home2-header-brand');
  await brand.focus();
  await expect(brand).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);

  const helpTrigger = page.getByTestId('home2-help-trigger');
  await helpTrigger.focus();
  await expect(helpTrigger).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('home2-guide-action')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('home2-guide-action')).toHaveCount(0);
});
