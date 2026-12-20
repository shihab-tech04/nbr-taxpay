import { expectApprovedPaymentCertificate } from './approved-payment-certificate-checks';
import { expect, test } from '@playwright/test';

test('public payment status opens in the existing light-shell modal, not the legacy blue page', async ({ page }) => {
  await page.goto('/?action=verify');
  const modal = page.getByRole('dialog', { name: 'Payment status & receipt' });
  await expect(modal).toBeVisible();
  const home2 = page.getByTestId('home2-root');
  await expect(home2).toHaveCount(1);
  await expect(home2).toBeVisible();
  await expect(home2).toHaveAttribute('data-viewport', page.viewportSize()!.width <= 900 ? 'mobile' : 'desktop');
  await expect(home2.locator('header')).toHaveCount(1);
  await expect(home2.locator('footer')).toHaveCount(1);
  await expect(home2.getByTestId('home2-sohojkor-logo')).toBeVisible();
  await expect(home2.getByTestId('home2-footer-sohojkor-logo')).toBeVisible();
  await expect(page.locator('[data-testid="home3-root"], .home3-layout, .home3-import-shell')).toHaveCount(0);
  await expect(page.locator('.public-home-header, .taxpay-public-mobile-navigation .citizen-header, .public-information-hub')).toHaveCount(0);
  const mainContent = page.locator('main#main-content');
  await expect(mainContent).toHaveAttribute('aria-hidden', 'true');
  await expect.poll(() => mainContent.evaluate(el => (el as HTMLElement).inert)).toBe(true);
  await expect(page.locator('.receipt-lookup--page')).toHaveCount(0);
  await expect(modal.getByRole('textbox', { name: 'Challan, token or transaction reference' })).toBeVisible();
  await expect(modal.getByRole('button', { name: 'Close modal' })).toBeVisible();
  await expect(modal.locator('.taxpay-modal__footer-close')).toHaveCount(0);
  await modal.getByRole('button', { name: /Use reference:/ }).first().click();
  await expect(modal.locator('.receipt-view--embedded')).toBeVisible();
  await expect(modal.getByTestId('universal-certificate-header')).toBeVisible();
  await expect(modal.locator('.payment-certificate-document__summary-amount')).not.toBeEmpty();
  await expect(modal.locator('.payment-certificate-document__references')).toBeVisible();
  await expect(modal.locator('.payment-certificate-document__paid-by-card')).toBeVisible();
  await expect(modal.locator('.receipt-view__status')).toHaveCount(0);
  await expect(modal.locator('.receipt-view__paper')).not.toContainText('Tax credit recognition');
  await expect(modal.locator('.taxpay-modal__footer .receipt-view__actions')).toBeVisible();
  await expect(modal.locator('.taxpay-modal__body .receipt-view__actions')).toHaveCount(0);
  await expect(modal.locator('.receipt-lookup__form')).toHaveCount(0);
  await expect(modal.getByRole('button', { name:'Print certificate' })).toHaveCount(0);
  await expect(modal.getByRole('button', { name: 'Download' })).toBeVisible();
  await expect(modal.locator('.receipt-view__notice')).toHaveCount(0);
  await expect(modal.getByTestId('payment-certificate-document')).toContainText('Sample payment certificate');
  await expect(modal.getByTestId('certificate-local-preview')).toBeVisible();
  await expect(modal.getByTestId('certificate-verification')).toHaveCount(0);
  await expect(modal.locator('.receipt-view__paper')).not.toContainText('Demo receipt only');
  await expect(modal.locator('.receipt-view__paper')).not.toContainText('Simulation record');
  await expectApprovedPaymentCertificate(modal.getByTestId('payment-certificate-document'));
  await expect(modal.getByRole('button', { name: 'Back to search' })).toHaveCount(0);
  await expect(modal.locator('.receipt-view__action-group button')).toHaveCount(1);
  await modal.getByRole('button', { name: 'Close modal' }).click();
  await expect(page).toHaveURL(/action=home-2/);
  await expect(home2).toBeVisible();
  await expect(mainContent).not.toHaveAttribute('aria-hidden', 'true');
  await expect.poll(() => mainContent.evaluate(el => (el as HTMLElement).inert)).toBe(false);
  await expect(home2.getByRole('banner')).toBeVisible();
  await expect(home2.getByRole('contentinfo')).toBeVisible();
  await expect(home2.getByRole('searchbox', { name: 'Find a payment record' })).toBeEnabled();
  await expect(home2.getByTestId('home2-card-guide-action')).toBeEnabled();
});

test('receipt modal uses a readable desktop table, mobile cards, and isolated printing', async ({ page }, testInfo) => {
  await page.goto('/?action=verify');
  const modal = page.getByRole('dialog', { name: 'Payment status & receipt' });
  await modal.getByRole('button', { name: /Use reference:/ }).first().click();
  const receipt = modal.locator('.receipt-view--embedded');
  await expect(receipt).toBeVisible();
  if (testInfo.project.name === 'desktop-1280') {
    await expect(receipt.getByTestId('payment-certificate-allocation-table')).toBeVisible();
    await expect(receipt.getByTestId('payment-certificate-mobile-lines')).toBeHidden();
  } else {
    await expect(receipt.getByTestId('payment-certificate-mobile-lines')).toBeVisible();
    await expect(receipt.getByTestId('payment-certificate-allocation-table')).toBeHidden();
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.public-home-header')).toHaveCount(0);
  await expect(page.getByTestId('home2-root')).toBeHidden();
  await expect(receipt.locator('.receipt-view__paper')).toBeVisible();
  await expect(modal.locator('.receipt-view__actions')).toBeHidden();
  await expect(modal.locator('.taxpay-modal__footer')).toBeHidden();
});

test('Bangla receipt lookup stays inside the same modal and keeps the standard close interaction', async ({ page }) => {
  await page.goto('/?action=verify&lang=bn');
  const modal = page.getByRole('dialog', { name: 'পেমেন্টের অবস্থা ও রসিদ' });
  await expect(modal).toBeVisible();
  const home2 = page.getByTestId('home2-root');
  await expect(home2).toBeVisible();
  await expect(home2).toHaveAttribute('lang', 'bn');
  const mainContent = page.locator('main#main-content');
  await expect(mainContent).toHaveAttribute('aria-hidden', 'true');
  await expect.poll(() => mainContent.evaluate(el => (el as HTMLElement).inert)).toBe(true);
  await expect(modal.getByLabel('চালান, টোকেন বা লেনদেনের রেফারেন্স')).toBeVisible();
  await modal.getByRole('button', { name: 'বন্ধ করুন' }).click();
  await expect(page).toHaveURL(/action=home-2/);
  await expect(home2).toBeVisible();
  await expect(mainContent).not.toHaveAttribute('aria-hidden', 'true');
  await expect.poll(() => mainContent.evaluate(el => (el as HTMLElement).inert)).toBe(false);
  await expect(home2.getByRole('banner')).toBeVisible();
  await expect(home2.getByTestId('home2-reference')).toBeEnabled();
});

test('receipt modal has exactly one action footer and a readable reference on each viewport', async ({ page }) => {
  await page.goto('/?action=verify');
  const modal = page.getByRole('dialog', { name: 'Payment status & receipt' });
  await modal.getByRole('button', { name: /Use reference:/ }).first().click();
  await expect(modal.getByTestId('universal-certificate-header')).toBeVisible();
  await expect(modal.locator('.payment-certificate-document__summary-amount')).not.toBeEmpty();
  await expect(modal.locator('.payment-certificate-document__references')).toBeVisible();
  const footer = modal.locator('.taxpay-modal__footer');
  await expect(footer.getByRole('button', { name: 'Back to search' })).toHaveCount(0);
  await expect(footer.getByRole('button', { name:'Print certificate' })).toHaveCount(0);
  await expect(footer.getByRole('button', { name: 'Download' })).toBeVisible();
  await expect(modal.locator('.receipt-view__actions')).toHaveCount(1);
  await expect(modal.locator('.receipt-lookup__back')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
  await expect(footer.locator('.receipt-view__action-group button')).toHaveCount(1);
  await modal.getByRole('button', { name: 'Close modal' }).click();
  await expect(page).toHaveURL(/action=home-2/);
  await expect(page.getByTestId('home2-root')).toBeVisible();
});

test('retired Home3 URL normalizes to canonical Home2, opens receipt lookup modal over Home2 and closes to home-2', async ({ page }) => {
  await page.goto('/?action=home-3');
  await expect(page).toHaveURL(/action=home-2/);
  const home2 = page.getByTestId('home2-root');
  await expect(home2).toHaveCount(1);
  await expect(home2).toBeVisible();
  await expect(page.locator('[data-testid="home3-root"], .home3-layout, .home3-import-shell')).toHaveCount(0);
  await page.goto('/?action=verify');
  const modal = page.getByRole('dialog', { name: 'Payment status & receipt' });
  await expect(modal).toBeVisible();
  await expect(home2).toHaveCount(1);
  await expect(home2).toBeVisible();
  await expect(page.locator('[data-testid="home3-root"], .home3-layout, .home3-import-shell')).toHaveCount(0);
  await expect(page.locator('.public-home-header, .taxpay-public-mobile-navigation .citizen-header')).toHaveCount(0);
  const mainContent = page.locator('main#main-content');
  await expect(mainContent).toHaveAttribute('aria-hidden', 'true');
  await expect.poll(() => mainContent.evaluate(el => (el as HTMLElement).inert)).toBe(true);
  await modal.getByRole('button', { name: 'Close modal' }).click();
  await expect(page).toHaveURL(/action=home-2/);
  await expect(home2).toBeVisible();
  await expect(mainContent).not.toHaveAttribute('aria-hidden', 'true');
  await expect.poll(() => mainContent.evaluate(el => (el as HTMLElement).inert)).toBe(false);
});


