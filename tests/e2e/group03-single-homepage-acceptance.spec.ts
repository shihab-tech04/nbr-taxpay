import { expect, test, type Page } from '@playwright/test';
import { OFFICE_MANAGEMENT_ROUTE_ALIASES } from '../../src/services/routeContract';
import { mockPublishedBannerCms } from './mock-published-banners';

async function stubDemoApis(page: Page) {
  await mockPublishedBannerCms(page);
  await page.route('**/functions/v1/demo-story1-taxpay/**', async route => {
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
  await dialog.locator('#taxpayer-login-user-id').fill('user1');
  await dialog.locator('#taxpayer-login-password').fill('user1');
  await dialog.getByTestId('taxpayer-login-submit').click();
  await expect(page.getByTestId('user1-synthetic-workspace')).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await stubDemoApis(page);
});

test('G03-01: root, empty, invalid, and retired Home1/Home3 URLs normalize in place to canonical ?action=home-2 without duplicate history or loops', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'URL normalization matrix runs once cleanly on desktop');
  const consoleErrors: string[] = [];
  page.on('console', msg => { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  page.on('pageerror', err => consoleErrors.push(err.message));

  const inputs: Array<{ url: string; expectBn?: boolean }> = [
    { url: '/' },
    { url: '/?' },
    { url: '/?action=' },
    { url: '/?action=invalid_route_xyz' },
    { url: '/?action=landing' },
    { url: '/?action=home-1' },
    { url: '/?action=home-3' },
    { url: '/?lang=bn', expectBn: true },
    { url: '/?action=home-3&lang=bn', expectBn: true },
    { url: '/?action=landing&lang=bn', expectBn: true },
    { url: '/?action=home-2&fromHome3=1&fromHome2=1' },
  ];

  for (const item of inputs) {
    const historyBefore = await page.evaluate(() => window.history.length);
    await page.goto(item.url);
    await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
    if (item.expectBn) {
      await expect(page).toHaveURL(/[?&]lang=bn(?:&|$)/);
    }
    const urlNow = new URL(page.url());
    expect(urlNow.searchParams.get('action')).toBe('home-2');
    expect(urlNow.searchParams.has('fromHome3')).toBe(false);
    expect(urlNow.searchParams.has('fromHome2')).toBe(false);

    // Exactly one canonical Home2 root; zero retired Home1/Home3 roots.
    await expect(page.getByTestId('home2-root')).toHaveCount(1);
    await expect(page.getByTestId('home2-root')).toBeVisible();
    await expect(page.locator('[data-testid="home3-root"], .home3-layout, .home3-import-shell, .public-home-sections')).toHaveCount(0);

    // Confirm replaceState normalization added at most the single page.goto entry (no extra pushState entry).
    const historyAfter = await page.evaluate(() => window.history.length);
    expect(historyAfter - historyBefore).toBeLessThanOrEqual(1);
  }
  expect(consoleErrors).toEqual([]);
});

test('G03-04: all retired Office management route aliases resolve to canonical Home2 without rendering Office shell', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Office alias matrix runs once cleanly on desktop');
  for (const alias of OFFICE_MANAGEMENT_ROUTE_ALIASES) {
    await page.goto(`/?action=${alias}`);
    await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
    await expect(page.getByTestId('home2-root')).toHaveCount(1);
    await expect(page.getByTestId('home2-root')).toBeVisible();
    await expect(page.locator('[data-testid="home3-root"], .office-workspace, .officer-shell')).toHaveCount(0);
  }
});

test('G03-02 & G03-06 & G03-07: guest brand/logo/Home navigation returns to Home2, while contextual modals/flows preserve context', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Desktop guest navigation & overlay matrix');
  await page.emulateMedia({ reducedMotion: 'reduce' });

  // 1. From Home2 -> User Guide -> Header brand logo -> Home2
  await page.goto('/?action=home-2');
  const home2 = page.getByTestId('home2-root');
  await expect(home2).toBeVisible();
  await home2.getByTestId('home2-card-guide-action').click();
  await expect(page).toHaveURL(/action=user_guide/);
  await expect(page.getByRole('heading', { name: 'Sohojkor user guide' })).toBeVisible();

  await page.locator('.public-home-brand').click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await expect(home2).toBeVisible();

  // 2. From Home2 -> User Guide -> PublicHomeHeader "Home" nav link -> Home2
  await home2.getByTestId('home2-card-guide-action').click();
  await expect(page).toHaveURL(/action=user_guide/);
  await page.locator('.public-home-nav').getByRole('link', { name: 'Home' }).click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await expect(home2).toBeVisible();

  // 3. From Home2 -> Footer Report -> Footer Sohojkor brand -> Home2
  await home2.getByRole('contentinfo').getByRole('button', { name: 'Report', exact: true }).click();
  await expect(page).toHaveURL(/action=incident/);
  await page.locator('.public-footer__identity a').click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await expect(home2).toBeVisible();

  // 4. Login modal open/close returns to canonical Home2
  await home2.getByRole('banner').getByRole('button', { name: 'Login' }).click();
  await expect(page).toHaveURL(/action=taxpayer_login/);
  const loginDialog = page.getByRole('dialog');
  await expect(loginDialog).toBeVisible();
  await loginDialog.getByRole('button', { name: /Close/i }).first().click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await expect(home2).toBeVisible();

  // 5. Public receipt lookup modal closes to canonical Home2
  await page.goto('/?action=verify');
  const verifyModal = page.getByRole('dialog', { name: 'Payment status & receipt' });
  await expect(verifyModal).toBeVisible();
  await verifyModal.getByRole('button', { name: 'Close modal' }).click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await expect(home2).toBeVisible();

  // 6. Pay Income Tax & Other Tax journeys remain intact from Home2
  await home2.getByTestId('home2-pay').click();
  const payDialog = page.getByRole('dialog', { name: 'Pay Tax' });
  await expect(payDialog.getByRole('button', { name: 'Walk-in Payment' })).toBeVisible();
  await payDialog.getByRole('button', { name: 'Close payment services' }).click();
  await expect(home2).toBeVisible();
});

test('G03-03 & G03-06: signed-in brand/logo returns to Home2 with session intact, Dashboard returns without re-login, Logout returns signed out', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Desktop signed-in navigation & session lifecycle');
  await signInPreviewUser1(page, 'en');

  // Navigate to Activity (history) then click desktop rail brand logo -> Home2
  await page.getByRole('complementary', { name: 'Taxpayer desktop navigation' }).getByRole('button', { name: 'Activity' }).click();
  await expect(page).toHaveURL(/action=history/);

  // Contextual receipt modal opened from signed-in Activity must close back to Activity, not Home2
  await page.goto('/?action=payment_details&returnTo=history');
  const receiptModal = page.getByRole('dialog');
  await expect(receiptModal).toBeVisible();
  await receiptModal.getByRole('button', { name: /Close/i }).first().click();
  await expect(page).toHaveURL(/action=history/);

  // Click sidebar Sohojkor brand logo -> canonical Home2 while keeping session intact
  await page.locator('.taxpayer-reference-brand').click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  const home2 = page.getByTestId('home2-root');
  await expect(home2).toBeVisible();
  await expect(home2.getByRole('banner').getByRole('button', { name: 'Dashboard' })).toBeVisible();
  await expect(home2.getByRole('banner').getByRole('button', { name: 'Login' })).toHaveCount(0);

  // Clicking Dashboard returns directly to taxpayer_home without re-login
  await home2.getByRole('banner').getByRole('button', { name: 'Dashboard' }).click();
  await expect(page).toHaveURL(/action=taxpayer_home/);
  await expect(page.getByTestId('user1-synthetic-workspace')).toBeVisible();

  // Logout from desktop rail returns to canonical Home2 in signed-out state
  await page.getByRole('complementary', { name: 'Taxpayer desktop navigation' }).getByRole('button', { name: 'Logout' }).click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await expect(home2).toBeVisible();
  await expect(home2.getByRole('banner').getByRole('button', { name: 'Login' })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('taxpay-taxpayer-preview-user'))).toBeNull();
});

test('G03-08 & G03-09: browser Back, Forward, Reload, and legacy popstate preserve canonical Home2 cleanly', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'History stack & reload stability check');
  await page.goto('/?action=landing');
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);

  // Navigate Home2 -> User Guide -> Report
  await page.getByTestId('home2-card-guide-action').click();
  await expect(page).toHaveURL(/action=user_guide/);
  await page.locator('.public-home-brand').click();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);

  // Reload on Home2
  await page.reload();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await expect(page.getByTestId('home2-root')).toHaveCount(1);
  await expect(page.getByTestId('home2-root')).toBeVisible();

  // Browser Back -> User Guide -> Back -> Home2 -> Forward -> User Guide
  await page.goBack();
  await expect(page).toHaveURL(/action=user_guide/);
  await page.goBack();
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await expect(page.getByTestId('home2-root')).toBeVisible();
  await page.goForward();
  await expect(page).toHaveURL(/action=user_guide/);

  // Simulated legacy history entry popstate (?action=home-3) normalizes to ?action=home-2
  await page.evaluate(() => {
    window.history.pushState({ route: 'home-3', params: { fromHome3: true } }, '', '/?action=home-3&fromHome3=1');
    window.dispatchEvent(new PopStateEvent('popstate', { state: { route: 'home-3', params: { fromHome3: true } } }));
  });
  await expect(page).toHaveURL(/[?&]action=home-2(?:&|$)/);
  await expect(page.getByTestId('home2-root')).toHaveCount(1);
  await expect(page.locator('[data-testid="home3-root"]')).toHaveCount(0);
});

test('G03-10 & G03-11: responsive & EN/BN matrix across all required widths and keyboard operability', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Single runner executes full 9-viewport EN/BN responsive matrix');
  test.setTimeout(90_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const viewports = [
    { width: 320, height: 812 },
    { width: 375, height: 812 },
    { width: 390, height: 844 },
    { width: 430, height: 932 },
    { width: 667, height: 375 }, // short mobile landscape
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

      // Zero horizontal overflow
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `horizontal overflow at ${vp.width}x${vp.height} (${lang})`).toBeLessThanOrEqual(2);

      // Header logos & actions visible
      await expect(root.getByTestId('home2-nbr-logo')).toBeVisible();
      await expect(root.getByTestId('home2-sohojkor-logo')).toBeVisible();
      await expect(root.getByTestId('home2-pay')).toBeVisible();
      await expect(root.getByTestId('home2-other')).toBeVisible();
      await expect(root.getByTestId('home2-reference')).toBeVisible();
      await expect(root.getByRole('contentinfo')).toBeVisible();
    }
  }

  // Keyboard accessibility check on desktop EN: Tab focus, Enter opens Help menu, Escape closes it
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
