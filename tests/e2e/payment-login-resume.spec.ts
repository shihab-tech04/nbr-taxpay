import {sampleTinForUserNumber} from '../../src/data/sampleTinSuggestions';
function testLoginTin(id:string):string {
  const n=/^user(\d+)$/.exec(id);
  const tin=n?sampleTinForUserNumber(Number(n[1])):null;
  if(!tin)throw new Error('Unknown synthetic login fixture: '+id);
  return tin;
}
import { expect, test } from '@playwright/test';
import { enterTaxPayService, openLegacyTaxServiceChoice } from './pay-tax-entry-helper';

test('account sign-in preserves tax and payer selections and resumes payment Step 1', async ({ page }) => {
  await page.goto('/?action=landing');
  await openLegacyTaxServiceChoice(page);
  const payment = page.getByRole('dialog', { name: 'Pay Tax' });
  await payment.locator('[data-payer-relationship="SELF"]').click();
  await payment.locator('[data-payment-entry="OTHER_TAX"]').click();
  await payment.locator('[data-payment-access="ACCOUNT"]').click();
  await payment.getByRole('button', { name: 'Continue', exact: true }).click();

  const login = page.getByRole('dialog', { name: 'Login to your sohojkor account' });
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(page.locator('.taxpay-modal__overlay')).toHaveCount(1);
  await expect(page.locator('.taxpayer-login-backdrop')).toHaveCount(0);
  await expect(login.locator('.taxpayer-login-dialog--embedded')).toBeVisible();
  await expect(login.getByRole('textbox', { name: 'TIN' })).toBeFocused();
  await expect(login.getByRole('button', { name: 'Login' })).toBeDisabled();
  await login.getByRole('textbox', { name: 'TIN' }).fill(testLoginTin('user2'));
  await expect(login.getByRole('button', { name: 'Login' })).toBeDisabled();
  await login.getByLabel('Password', { exact: true }).fill('user2');
  await expect(login.getByRole('button', { name: 'Login' })).toBeEnabled();
  await login.getByRole('button', { name: 'Login' }).click();

  await expect(login).toHaveCount(0);
  await expect(payment).toBeVisible();
  await expect(payment.locator('.taxpay-modal__title')).toHaveText('Taxpayer details');
  await expect(payment.locator('[data-payment-entry]')).toHaveCount(0);
  await expect(payment.locator('.taxpay-modal__subtitle')).toContainText('My Tax Liability');
  await expect(payment.locator('.taxpay-modal__subtitle')).toContainText('Other Tax Payment');
  await expect(payment.locator('.taxpay-modal__step-count')).toHaveText('1/4 Steps');
  await expect(payment.locator('.payment-form-payer-confirmation')).toHaveCount(0);
  await expect(payment.locator('.taxpay-modal__subtitle')).toContainText('My Tax Liability');
  await expect(payment.locator('#signed-in-account-taxpayer-card')).toContainText('2222222222222');
  await expect(payment.locator('#guest-tin, #guest-phone')).toHaveCount(0);
  await expect(payment.locator('#guest-notice-ref')).toHaveCount(0);
  await expect(payment.getByText('Continuing with your account')).toHaveCount(0);
  await expect(page).not.toHaveURL(/action=taxpayer_home/);
});

test('guest payment bypasses login and continues to the standard four steps', async ({ page }) => {
  await page.goto('/?action=landing');
  await openLegacyTaxServiceChoice(page);
  const payment = page.getByRole('dialog', { name: 'Pay Tax' });
  await enterTaxPayService(payment, 'OTHER_TAX_PAYMENT', 'OTHER');
  await expect(payment).toBeVisible();
  await expect(payment.locator('.taxpay-modal__step-count')).toHaveText('1/4 Steps');
  await expect(payment.locator('.payment-form-payer-confirmation')).toHaveCount(0);
  await expect(payment.locator('.taxpay-modal__subtitle')).toContainText('Facilitate another taxpayer’s payment');
  await expect(payment.getByRole('radio', { name: 'Facilitate another taxpayer’s payment' })).toHaveCount(0);
  await expect(payment.locator('#guest-tin')).toBeVisible();
  await expect(page.getByRole('alertdialog')).toHaveCount(0);
});

test('payment account login preserves payer and access on Back, errors and close', async ({ page }) => {
  await page.goto('/?action=landing');
  await openLegacyTaxServiceChoice(page);
  const payment = page.getByRole('dialog', { name: 'Pay Tax' });
  await payment.locator('[data-payer-relationship="OTHER"]').click();
  await payment.locator('[data-payment-entry="TAX_WITH_RETURN"]').click();
  await payment.locator('[data-payment-access="ACCOUNT"]').click();
  await payment.getByRole('button', { name: 'Continue', exact: true }).click();
  const login = page.getByRole('dialog', { name: 'Login to your sohojkor account' });
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await expect(login.locator('.taxpayer-login-dialog--embedded')).toBeVisible();
  await login.getByRole('textbox', { name: 'TIN' }).fill('012345678901');
  await login.getByLabel('Password', { exact: true }).fill('incorrect');
  await login.getByRole('button', { name: 'Login' }).click();
  await expect(login.getByRole('alert')).toContainText('Incorrect TIN or password');

  await login.getByRole('button', { name: 'Back' }).click();
  await expect(payment.locator('[data-payment-access="ACCOUNT"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(payment.locator('[data-payment-entry="TAX_WITH_RETURN"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(payment.locator('[data-payer-relationship="OTHER"]')).toHaveAttribute('aria-pressed', 'true');
  await payment.getByRole('button', { name: 'Continue', exact: true }).click();
  const retry = page.getByRole('dialog', { name: 'Login to your sohojkor account' });
  await expect(retry.getByRole('textbox', { name: 'TIN' })).toHaveValue('');
  await expect(retry.getByRole('button', { name: 'Login' })).toBeDisabled();
  // The first Escape dismisses the 55-account suggestions; the second closes
  // the parent Pay Tax modal. Keep the approved selections on Back and retry.
  const userId=retry.getByRole('textbox', { name: 'TIN' });
  await expect(userId).toHaveAttribute('aria-expanded','true');
  await page.keyboard.press('Escape');
  await expect(userId).toHaveAttribute('aria-expanded','false');
  await expect(retry).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('.taxpay-modal__overlay')).toHaveCount(0);
});

test('progressive tax and access decisions stay on the same modal and require all choices', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/?action=landing');
  await openLegacyTaxServiceChoice(page);
  const payment = page.getByRole('dialog', { name: 'Pay Tax' });
  const next = payment.getByRole('button', { name: 'Continue', exact: true });
  await expect(next).toBeDisabled();
  await payment.locator('[data-payer-relationship="SELF"]').click();
  await expect(payment.locator('[data-payment-entry]')).toHaveCount(2);
  await expect(next).toBeDisabled();
  await payment.locator('[data-payment-entry="TAX_WITH_RETURN"]').click();
  await expect(payment.locator('[data-payment-access]')).toHaveCount(2);
  await expect(payment.locator('[data-payer-relationship]')).toHaveCount(2);
  await expect(next).toBeDisabled();
  await payment.locator('[data-payment-access="ACCOUNT"]').click();
  await expect(next).toBeEnabled();
});
