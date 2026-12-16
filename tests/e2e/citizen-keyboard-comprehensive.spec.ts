import { mockPublishedBannerCms } from './mock-published-banners';
import { expect, test } from '@playwright/test';

test('Public skip link and FAQ disclosure work with keyboard alone', async ({ page }) => {
  await page.goto('/?action=landing');
  const skip = page.getByRole('link', { name: /Skip to main content/ });
  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('main#main-content')).toBeFocused();

  await expect(page.locator('#public-faq')).toBeHidden();
  await page.goto('/?action=user_guide');
  const faq = page.locator('.public-guide-questions details').first();
  const summary = faq.locator('summary');
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(faq).toHaveAttribute('open', '');
  await page.keyboard.press('Space');
  await expect(faq).not.toHaveAttribute('open');
});

test('Home 2 Help menu and mobile floating dock support keyboard entry and Escape focus return', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?action=landing');
  const trigger = page.getByTestId('home2-help-trigger');
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  const guide = page.getByTestId('home2-guide-action');
  const chat = page.getByTestId('home2-chat-action');
  await expect(guide).toBeVisible();
  await expect(chat).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(guide).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(chat).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(trigger).toBeFocused();

  await page.setViewportSize({ width: 375, height: 812 });
  const dock = page.getByTestId('public-unified-bottom-nav');
  await expect(dock).toBeVisible();
  const guideTab = dock.getByRole('button', { name: 'Guide', exact: true });
  await guideTab.focus();
  await expect(guideTab).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/action=user_guide/);
});

test('Travel Tax dialog keeps keyboard entry, close, and trigger focus return while receipt lookup is full page', async ({ page }) => {
  await page.goto('/?action=landing');
  const search = page.getByTestId('home2-reference');
  await expect(search).toBeVisible();
  await expect(page.getByRole('dialog', { name: 'Payment status & receipt' })).toHaveCount(0);
  const open = page.getByTestId('home2-other');
  await open.focus();
  await page.keyboard.press('Enter');
  const access = page.locator('.taxpay-modal[data-public-service="login"]');
  await expect(access).toBeVisible();
  await access.getByRole('button', { name: 'Walk-in Payment' }).click();
  const chooser = page.getByRole('dialog', { name: 'Other tax payments' });
  await expect(chooser).toBeVisible();
  await chooser.getByRole('button', {name:/Travel tax/i}).click();
  const dialog = page.getByRole('dialog', { name: 'Travel tax' });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Close modal' })).toBeFocused();
  await page.keyboard.press('Escape');
  const discard = dialog.getByRole('alertdialog', {name:'Discard tax payment?'});
  await expect(discard).toBeVisible();
  await expect(discard.getByRole('button', {name:'Keep editing'})).toBeFocused();
  await discard.getByRole('button', {name:'Discard tax payment'}).click();
  await expect(dialog).toHaveCount(0);
  await expect(open).toBeVisible();
});

test('Taxpayer dashboard contains two-line section introductions and keyboard-operable filters', async ({ page }) => {
  await page.goto('/?action=taxpayer_home');
  await page.getByRole('button', { name: 'Explore taxpayer workspace' }).click();
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  await expect(page.getByText('Taxpayer workspace / Dashboard')).toHaveCount(0);
  await expect(page.getByText('Currently showing assessment year')).toHaveCount(0);

  const income = page.getByRole('button', { name: 'Income tax', exact: true });
  await income.focus();
  await page.keyboard.press('Space');
  await expect(income).toHaveAttribute('aria-pressed', 'true');

  const all = page.getByRole('button', { name: 'All transactions' });
  await all.focus();
  await page.keyboard.press('Enter');
  await expect(all).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('searchbox', { name: 'Search transactions' })).toBeVisible();
});

test('Citizen route matrix never adds static text and containers to the Tab sequence', async ({ page }) => {
  for (const route of ['landing', 'user_guide', 'incident', 'guest', 'travel', 'verify', 'secure_workspace']) {
    await page.goto('/?action=' + route);
    await expect(page.locator('main#main-content')).toBeVisible();
    // Wait for asynchronous screen content before testing focus order.
    await expect.poll(
      () => page.locator('main a[href], main button:not([disabled]), main input:not([disabled]), main select:not([disabled]), main summary').count(),
      { message: 'No accessible native controls found for ' + route },
    ).toBeGreaterThan(0);
    await expect(page.locator('main h1[tabindex="0"],main h2[tabindex="0"],main p[tabindex="0"],main div[tabindex="0"]')).toHaveCount(0);
  }
});

test('Signed-in mobile navigation remains keyboard accessible when compacted and restored', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.goto('/?action=taxpayer_home');
  await page.getByRole('button', { name: 'Explore taxpayer workspace' }).click();
  await expect(page.getByRole('heading', { name: 'Overview' })).toBeVisible();
  const header = page.locator('.citizen-header');
  const bottomNav = page.locator('.citizen-bottom-nav');
  await expect(header).toBeVisible();
  await expect(bottomNav).toBeVisible();
  for (const label of ['Home', 'Beneficiaries', 'Activity', 'Pay — select payment type']) {
    await expect(bottomNav.getByRole('button', { name: label, exact:true })).toBeVisible();
  }
  // The approved scroll state exposes four accessible corner controls rather
  // than a hidden focusable header. Fixture-only scroll space ensures it is exercised.
  await page.evaluate(() => {
    const spacer=document.createElement('div');
    spacer.style.height='1000px';spacer.setAttribute('aria-hidden','true');
    document.querySelector('main#main-content')!.append(spacer);
    window.scrollTo(0,650);
  });
  await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeGreaterThan(145);
  const compact=page.getByTestId('mobile-compact-nav');
  await expect(compact).toBeVisible();
  await expect(header).toHaveAttribute('inert','');
  await expect(header).toBeHidden();
  await expect(bottomNav).toHaveCount(0);
  for(const label of ['Notifications','Open menu','Home','Pay — select payment type']){
    const control=compact.getByRole('button',{name:label,exact:true});
    await expect(control).toBeVisible();
    await control.focus();
    await expect(control).toBeFocused();
    const box=await control.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }
  await compact.getByRole('button',{name:'Home',exact:true}).focus();
  await page.keyboard.press('Enter');
  await expect.poll(()=>page.evaluate(()=>window.scrollY)).toBeLessThan(64);
  await expect(header).not.toHaveAttribute('inert','');
  await expect(header).toBeVisible();
  await expect(bottomNav).toBeVisible();
  await expect(compact).toHaveCount(0);
  await expect(page).toHaveURL(/action=taxpayer_home/);
});

// Banner-dependent browser checks use explicitly published CMS rows;
// unavailable CMS must not revive unpublished bundled artwork.
test.beforeEach(async ({ page }) => { await mockPublishedBannerCms(page); });
