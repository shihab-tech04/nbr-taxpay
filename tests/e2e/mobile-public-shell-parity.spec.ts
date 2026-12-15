import { testLoginTin } from '../testLoginTin';
import { expect, test } from '@playwright/test';
import { openPublicInformationFromDefaultHome } from './public-default-shell';

test('guest mobile uses unified header, 5-slot public bottom nav, and Help chat without exposing account features', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openPublicInformationFromDefaultHome(page);

  const shell = page.getByTestId('public-unified-shell');
  await expect(shell).toBeVisible();
  await expect(shell).toHaveAttribute('data-viewport', 'mobile');

  const header = page.getByTestId('unified-top-nav');
  await expect(header).toBeVisible();
  const brand = header.getByTestId('home2-header-brand');
  const nbrLogo = header.getByTestId('home2-nbr-logo');
  const sohojkorLogo = header.getByTestId('home2-sohojkor-logo');
  const login = header.getByRole('button', { name: 'Log in', exact: true });
  await expect(brand).toBeVisible();
  await expect(nbrLogo).toBeVisible();
  await expect(sohojkorLogo).toBeVisible();
  await expect(login).toBeVisible();
  await expect(header.getByRole('button', { name: 'Notifications' })).toHaveCount(0);
  await expect(header.getByRole('button')).toHaveCount(1);

  const bounds = await page.evaluate(() => {
    const b = document.querySelector('[data-testid="home2-header-brand"]')!.getBoundingClientRect();
    const l = document.querySelector('[data-testid="unified-top-nav"] button')!.getBoundingClientRect();
    return {
      width: document.documentElement.scrollWidth,
      viewport: document.documentElement.clientWidth,
      brandRight: b.x + b.width,
      loginLeft: l.x,
    };
  });
  expect(bounds.brandRight).toBeLessThanOrEqual(bounds.loginLeft + 2);
  expect(bounds.width - bounds.viewport).toBeLessThanOrEqual(2);

  // Unified floating pill bottom navigation (Home | Guide | Report) + separate Pay tax CTA without private account items
  const dock = page.getByTestId('public-unified-bottom-nav');
  await expect(dock).toBeVisible();
  for (const item of ['Home', 'Guide', 'Report', 'Pay tax']) {
    await expect(dock.getByRole('button', { name: item, exact: true })).toBeVisible();
  }
  await expect(dock.getByRole('button', { name: 'Beneficiaries' })).toHaveCount(0);

  // Pay tax CTA opens shared modal
  await dock.getByRole('button', { name: 'Pay tax', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Pay Tax' })).toBeVisible();
  await expect(page).toHaveURL(/action=user_guide/);
  await expect(page.getByRole('heading', { name: 'Private taxpayer workspace' })).toHaveCount(0);
  await page.getByRole('dialog', { name: 'Pay Tax' }).getByRole('button', { name: 'Close payment services' }).click();

  // Help live chat opens modal sheet from Home2 mobile card
  await dock.getByRole('button', { name: 'Home', exact: true }).click();
  await expect(page.getByTestId('home2-root')).toBeVisible();
  await page.getByTestId('home2-card-chat-action').click();
  await expect(page.locator('#public-help-title')).toBeVisible();
  const helpPanel = page.locator('#public-help-panel');
  await expect(helpPanel).toBeVisible();
  const panelBox = await helpPanel.boundingBox();
  expect(panelBox).not.toBeNull();
  await expect.poll(async () => {
    const b = await helpPanel.boundingBox();
    return b ? Math.abs(b.y + b.height - 812) : Infinity;
  }).toBeLessThanOrEqual(2);
  expect(panelBox!.height).toBeLessThan(812 * 0.8);
  await expect(page.locator('.public-help-backdrop')).toBeVisible();
  await expect(helpPanel).toHaveAttribute('aria-modal', 'true');
  expect(await page.evaluate(() => getComputedStyle(document.body).overflow)).toBe('hidden');
  await page.getByRole('textbox', { name: 'Your question' }).focus();
  await page.getByRole('button', { name: 'Close chat' }).click();
  await expect(helpPanel).toHaveCount(0);
});

test('mobile public bottom nav and header compact into floating corner buttons on scroll and restore at top', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openPublicInformationFromDefaultHome(page);
  const header = page.getByTestId('unified-top-nav');
  const dock = page.getByTestId('public-unified-bottom-nav');
  await expect(header).toBeVisible();
  await expect(dock).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, 600));
  const compactNav = page.getByTestId('public-mobile-compact-nav');
  await expect(compactNav).toBeVisible();
  await expect(header).toHaveClass(/public-mobile-header--hidden/);
  const payCorner = compactNav.getByRole('button', { name: 'Pay tax', exact: true });
  const payBox = await payCorner.boundingBox();
  expect(payBox).not.toBeNull();
  expect(payBox!.y + payBox!.height).toBeLessThanOrEqual(812);
  await payCorner.click();
  await expect(page.getByRole('dialog', { name: 'Pay Tax' })).toBeVisible();
});

test('public mobile footer stays clean white card above bottom nav', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openPublicInformationFromDefaultHome(page);
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  const footer = page.getByRole('contentinfo');
  await expect(footer).toBeVisible();
  const brandBox = footer.getByTestId('public-footer-brand-box');
  await expect(brandBox).toBeVisible();
  const bg = await brandBox.evaluate(el => getComputedStyle(el).backgroundColor);
  expect(bg).toBe('rgb(255, 255, 255)');
  const navLinks = footer.getByRole('navigation', { name: 'Footer' });
  await expect(navLinks.getByRole('button', { name: 'Payment status & details' })).toBeVisible();
  await expect(navLinks.getByRole('button', { name: 'Payment records & corrections' })).toBeVisible();
  await expect(navLinks.getByRole('button', { name: 'Security & support' })).toBeVisible();
  await expect(navLinks.getByRole('link', { name: 'NBR publications' })).toHaveAttribute('href', 'https://nbr.gov.bd/');
  const activeBottomControl = page.locator('[data-testid="public-mobile-compact-nav"] [data-mobile-dock-pay="true"], [data-testid="public-unified-bottom-nav"]').first();
  const dockBox = (await activeBottomControl.boundingBox())!;
  const brandRect = (await brandBox.boundingBox())!;
  expect(brandRect.y + brandRect.height).toBeLessThanOrEqual(dockBox.y);
});

test('426px scrolled mobile footer has zero horizontal overflow and clean white brand surface', async ({ page }, testInfo) => {
  test.skip(!testInfo.project.name.startsWith('mobile-'), 'Mobile footer geometry requires a mobile browser project');
  await page.setViewportSize({ width: 426, height: 882 });
  await openPublicInformationFromDefaultHome(page);
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo(0, document.documentElement.scrollHeight);
  });
  const result = await page.evaluate(() => {
    const activeBottom = document.querySelector('[data-testid="public-mobile-compact-nav"] [data-mobile-dock-pay="true"], [data-testid="public-unified-bottom-nav"]')!;
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      brandBg: getComputedStyle(document.querySelector('[data-testid="public-footer-brand-box"]')!).backgroundColor,
      brandBottom: document.querySelector('[data-testid="public-footer-brand-box"]')!.getBoundingClientRect().bottom,
      dockTop: activeBottom.getBoundingClientRect().top,
    };
  });
  expect(result.overflow).toBeLessThanOrEqual(2);
  expect(result.brandBg).toBe('rgb(255, 255, 255)');
  expect(result.brandBottom).toBeLessThanOrEqual(result.dockTop);
});

test('320px Bengali public footer remains accessible with unified links', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await openPublicInformationFromDefaultHome(page, 'bn');
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const footer = page.getByRole('contentinfo');
  await expect(footer.getByTestId('public-footer-brand-box')).toContainText('© ২০২৬ সহজকর');
  const extent = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(extent).toBeLessThanOrEqual(2);
  await expect(footer.getByRole('button', { name: 'পেমেন্ট রেকর্ড ও সংশোধন' })).toBeVisible();
  await expect(footer.getByRole('button', { name: 'নিরাপত্তা ও সহায়তা' })).toBeVisible();
  await expect(footer.getByRole('link', { name: 'এনবিআর প্রকাশনা' })).toBeVisible();
  await footer.getByRole('button', { name: 'পেমেন্ট রেকর্ড ও সংশোধন' }).click();
  await expect(page).toHaveURL(/action=user_guide/);
});

test('mobile Pay Tax sheet stays bottom-fixed and grows with each existing choice', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openPublicInformationFromDefaultHome(page);
  await page.getByRole('button', { name: 'Open payment services', exact: true }).click();
  const choice = page.getByRole('dialog', { name: 'Pay Tax' });
  const bottom = async () => {
    const box = await choice.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeLessThanOrEqual(844);
    return { height: box!.height, offset: Math.abs(box!.y + box!.height - 844) };
  };
  await expect.poll(async () => (await bottom()).offset).toBeLessThanOrEqual(2);
  await expect.poll(async () => (await bottom()).height).toBeLessThan(844 * 0.8);
  const initial = (await bottom()).height;
  await choice.locator('[data-payer-relationship="SELF"]').click();
  await expect(choice.locator('[data-payment-entry]')).toHaveCount(2);
  await expect.poll(async () => {
    const measurement = await bottom();
    return measurement.offset <= 2 ? measurement.height : initial;
  }).toBeGreaterThan(initial);
  await choice.locator('[data-payment-entry="OTHER_TAX"]').click();
  await expect(choice.locator('[data-payment-access]')).toHaveCount(2);
  await expect.poll(async () => (await bottom()).offset).toBeLessThanOrEqual(2);
  const expanded = (await bottom()).height;
  expect(expanded).toBeGreaterThan(initial);
  await choice.locator('[data-payment-access="GUEST"]').click();
  await choice.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(choice.getByRole('progressbar', { name: 'Payment progress' })).toBeVisible();
  await expect.poll(async () => (await bottom()).offset).toBeLessThanOrEqual(2);
  await choice.getByRole('button', { name: 'Close payment services' }).click();
});

test('mobile Help bottom sheet closes by Escape and backdrop without changing navigation', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/?action=landing');
  await expect(page.getByTestId('home2-root')).toBeVisible();
  const chatBtn = page.getByTestId('home2-card-chat-action');
  await chatBtn.click();
  const dialog = page.locator('#public-help-panel');
  await expect(dialog).toBeVisible();
  const rect = await dialog.boundingBox();
  expect(rect).not.toBeNull();
  await expect.poll(async () => {
    const b = await dialog.boundingBox();
    return b ? Math.abs(b.y + b.height - 812) : Infinity;
  }).toBeLessThanOrEqual(2);
  await expect(dialog.getByRole('button', { name: 'Close chat' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await chatBtn.click();
  await expect(dialog).toBeVisible();
  await page.locator('.public-help-backdrop').click({ position: { x: 5, y: 5 } });
  await expect(dialog).toHaveCount(0);
  await page.evaluate(() => window.scrollTo(0, 0));
  const dock = page.getByTestId('public-unified-bottom-nav');
  await expect(dock).toBeVisible();
  await expect(dock.getByRole('button', { name: 'Pay tax', exact: true })).toBeVisible();
});

test('public desktop header is unchanged, with no mobile navigation duplication', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await openPublicInformationFromDefaultHome(page);
  const header = page.getByTestId('unified-top-nav');
  await expect(header).toBeVisible();
  const desktopFooter = page.getByRole('contentinfo');
  await expect(desktopFooter.getByRole('navigation', { name: 'Footer' })).toBeVisible();
  await expect(header.getByRole('navigation')).toHaveCount(0);
  await expect(header.getByRole('link', { name: 'Sohojkor home' })).toBeVisible();
  await expect(header.getByRole('button', { name: 'Log in' })).toBeVisible();
  await expect(header.getByRole('button')).toHaveCount(1);
  await expect(page.getByTestId('public-unified-bottom-nav')).toHaveCount(0);
  await expect(page.getByRole('navigation', { name: 'Mobile primary navigation' })).toHaveCount(0);
});

test('signed-in mobile continues to use its existing private shell after login', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/?action=taxpayer_login');
  const login = page.getByRole('dialog', { name: 'Login to your sohojkor account' });
  await login.getByLabel('TIN',{exact:true}).fill(testLoginTin('user1'));
  await login.getByLabel('Password', { exact: true }).fill('user1');
  await login.getByRole('button', { name: 'Login' }).click();
  await expect(page).toHaveURL(/action=taxpayer_home/);
  await expect(page.locator('.citizen-header')).toBeVisible();
  await expect(page.getByTestId('public-unified-shell')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Pay — select payment type' })).toHaveText('Pay tax');
});
