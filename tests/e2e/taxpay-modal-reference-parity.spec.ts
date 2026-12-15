import {sampleTinForUserNumber} from '../../src/data/sampleTinSuggestions';
function testLoginTin(id:string):string {
  const n=/^user(\d+)$/.exec(id);
  const tin=n?sampleTinForUserNumber(Number(n[1])):null;
  if(!tin)throw new Error('Unknown synthetic login fixture: '+id);
  return tin;
}
import { openLegacyTaxServiceChoice } from './pay-tax-entry-helper';
import { expect, test } from '@playwright/test';

test('the approved single modal progressively reveals all three choice groups and one Continue', async ({ page }) => {
  await page.goto('/?action=landing');
  await openLegacyTaxServiceChoice(page);
  const dialog = page.getByRole('dialog', { name: 'Pay Tax' });
  const next = dialog.getByRole('button', { name: 'Continue', exact: true });
  await expect(dialog.locator('.taxpay-modal__title')).toHaveText('Pay Tax');
  await expect(dialog.locator('.taxpay-modal__close')).toBeVisible();
  await expect(dialog.locator('.taxpay-modal__back')).toHaveCount(0);
  await expect(dialog.locator('[data-payer-relationship]')).toHaveCount(2);
  await expect(dialog.locator('[data-payer-relationship="SELF"]')).toContainText('Pay tax for myself.');
  await expect(dialog.locator('[data-payer-relationship="OTHER"]')).toContainText('Pay on behalf of another taxpayer.');
  await expect(dialog.locator('[data-payment-entry]')).toHaveCount(0);
  await expect(dialog.locator('[data-payment-access]')).toHaveCount(0);
  await expect(dialog.locator('.tax-service-choice__actions button')).toHaveCount(1);
  const title = await dialog.locator('.taxpay-modal__title').boundingBox();
  const modal = await dialog.boundingBox();
  expect(title).not.toBeNull();
  expect(modal).not.toBeNull();
  await expect(dialog.locator('.taxpay-modal__title')).toHaveCSS('text-align', 'left');
  expect(title!.x).toBeLessThan(modal!.x + modal!.width / 3);
  await expect(next).toBeDisabled();
  await dialog.locator('[data-payer-relationship="OTHER"]').click();
  await expect(dialog.locator('[data-payment-entry]')).toHaveCount(2);
  await expect(dialog.locator('[data-payment-entry="TAX_WITH_RETURN"]')).toContainText('Section 173');
  await expect(next).toBeDisabled();
  await dialog.locator('[data-payment-entry="OTHER_TAX"]').click();
  await expect(dialog.locator('[data-payment-access]')).toHaveCount(2);
  await expect(dialog.locator('[data-payer-relationship]')).toHaveCount(2);
  await expect(dialog.locator('[data-payment-entry]')).toHaveCount(2);
  await expect(dialog.getByRole('heading', { name: 'How would you like to continue?' })).toBeVisible();
  await expect(dialog.locator('[data-payment-access="ACCOUNT"]')).toContainText('Login payment');
  await expect(dialog.locator('[data-payment-access="ACCOUNT"]')).toContainText('Use your account details and records.');
  await expect(dialog.locator('[data-payment-access="GUEST"]')).toContainText('Walk-in payment');
  await expect(dialog.locator('[data-payment-access="GUEST"]')).toContainText('Enter your details and make this payment.');
  await expect(next).toBeDisabled();
  await dialog.locator('[data-payment-access="GUEST"]').click();
  await expect(next).toBeEnabled();
  await expect(dialog.locator('[data-payment-access]').first()).toHaveAttribute('data-payment-access', 'ACCOUNT');
  await next.click();
  await expect(dialog.locator('.taxpay-modal__step-count')).toHaveText('1/4 Steps');
  await expect(dialog.locator('.taxpay-modal__step-count')).toHaveClass(/sr-only/);
  await expect(dialog.locator('.taxpay-modal__subtitle')).toHaveText('Other Tax Payment › Facilitate another taxpayer’s payment');
  await expect(dialog.getByRole('progressbar', { name: 'Payment progress' })).toHaveAttribute('aria-valuenow', '1');
  await expect(dialog.locator('.tax-service-choice__selected-service')).toHaveCount(0);
  await expect(dialog.locator('.payment-flow-embedded__footer-actions .tax-service-choice__cancel')).toBeHidden();
  await expect(dialog.locator('.payment-flow-embedded__footer-actions .tax-service-choice__continue')).toBeVisible();
  await dialog.locator('.taxpay-modal__back').click();
  await expect(dialog.locator('[data-payer-relationship="OTHER"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.locator('[data-payment-entry="OTHER_TAX"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.locator('[data-payment-access="GUEST"]')).toHaveAttribute('aria-pressed', 'true');
});

test('standalone login uses shared modal chrome, left heading, Back and full-width footer', async ({ page }) => {
  await page.goto('/?action=taxpayer_login');
  const dialog=page.getByRole('dialog',{name:'Login to your sohojkor account'});
  await expect(dialog).toHaveClass(/taxpay-modal/);
  await expect(dialog.locator('.taxpay-modal__header')).toBeVisible();
  await expect(dialog.locator('.taxpay-modal__body .taxpayer-login-dialog--embedded')).toBeVisible();
  await expect(dialog.locator('.taxpay-modal__footer')).toBeVisible();
  await expect(dialog.locator('.taxpay-modal__close')).toBeVisible();
  await expect(dialog.locator('.taxpay-modal__back')).toBeVisible();
  await expect(dialog.locator('.taxpay-modal__title')).toHaveCSS('text-align', 'left');
  await expect(dialog.locator('.taxpayer-login-heading,.taxpayer-login-backdrop')).toHaveCount(0);
  await expect(dialog.getByLabel('TIN',{exact:true})).toBeFocused();
  await expect(dialog.getByLabel('Password',{exact:true})).toBeVisible();
  await expect(dialog.locator('.taxpay-modal__footer').getByRole('button',{name:'Login'})).toBeDisabled();
  await dialog.getByLabel('TIN',{exact:true}).fill(testLoginTin('user1'));
  await dialog.getByLabel('Password',{exact:true}).fill('user1');
  await expect(dialog.locator('.taxpay-modal__footer').getByRole('button',{name:'Login'})).toBeEnabled();
  const actionWidths = await dialog.locator('.taxpayer-login-actions').evaluate(element => ({
    action: element.clientWidth,
    button: element.querySelector('button')!.clientWidth,
  }));
  expect(actionWidths.button).toBeGreaterThanOrEqual(actionWidths.action - 2);
});
test('both login entry points use the identical reusable login modal variant', async ({ page }) => {
  await page.goto('/?action=taxpayer_login');
  const standalone = page.getByRole('dialog', { name: 'Login to your sohojkor account' });
  await expect(standalone).toHaveAttribute('data-public-service', 'login');
  await expect(standalone).toHaveClass(/taxpayer-login-modal/);
  await standalone.evaluate(async dialog => {
    await Promise.all(dialog.getAnimations().map(animation => animation.finished));
  });
  const width = await standalone.evaluate(el => getComputedStyle(el).width);
  const padding = await standalone.locator('.taxpay-modal__body').evaluate(el => getComputedStyle(el).padding);
  const standaloneFooter = await standalone.locator('.taxpayer-login-actions').evaluate(el => ({
    display: getComputedStyle(el).display,
    justify: getComputedStyle(el).justifyContent,
  }));
  await page.evaluate(async () => { await document.fonts.ready; });
  const standaloneButton = await standalone.getByRole('button',{name:'Login'}).evaluate(el => ({
    height: Math.round(el.getBoundingClientRect().height),
    width: Math.round(el.getBoundingClientRect().width),
  }));
  await expect(standalone.locator('.taxpayer-login-actions')).toHaveCount(1);
  await expect(standalone.locator('.taxpay-modal__footer-close')).toHaveCount(0);
  await expect(page.locator('.taxpay-modal__overlay')).toHaveCount(1);
  await standalone.getByRole('button', { name: 'Close modal' }).click();
  await expect(page.getByTestId('home2-root')).toBeVisible();
  await expect(page).toHaveURL(/action=home-2/);
  // Directly exercise the preserved legacy chooser for this modal parity test.
  await page.goto('/?action=landing');
  await openLegacyTaxServiceChoice(page);
  const payment = page.getByRole('dialog', { name: 'Pay Tax' });
  await payment.locator('[data-payer-relationship="SELF"]').click();
  await payment.locator('[data-payment-entry="TAX_WITH_RETURN"]').click();
  await payment.locator('[data-payment-access="ACCOUNT"]').click();
  await payment.getByRole('button', { name: 'Continue', exact: true }).click();
  const embedded = page.getByRole('dialog', { name: 'Login to your sohojkor account' });
  await expect(embedded).toHaveAttribute('data-public-service', 'login');
  await expect(embedded).toHaveClass(/taxpayer-login-modal/);
  await expect(embedded.locator('.taxpay-modal__back')).toBeVisible();
  await expect(embedded.locator('.taxpay-modal__footer').getByRole('button', { name: 'Login' })).toBeDisabled();
  await embedded.evaluate(async dialog => {
    await Promise.all(dialog.getAnimations().map(animation => animation.finished));
  });
  await expect.poll(() => embedded.evaluate(el => getComputedStyle(el).width)).toBe(width);
  expect(await embedded.locator('.taxpay-modal__body').evaluate(el => getComputedStyle(el).padding)).toBe(padding);
  await expect(embedded.locator('.taxpayer-login-actions')).toHaveCount(1);
  await expect(embedded.locator('.taxpay-modal__footer-close')).toHaveCount(0);
  await expect(page.locator('.taxpay-modal__overlay')).toHaveCount(1);
  expect(await embedded.locator('.taxpayer-login-actions').evaluate(el => ({
    display: getComputedStyle(el).display,
    justify: getComputedStyle(el).justifyContent,
  }))).toEqual(standaloneFooter);
  await page.evaluate(async () => { await document.fonts.ready; });
  const embeddedButton = embedded.getByRole('button', { name: 'Login' });
  await expect.poll(async () => {
    const box = await embeddedButton.boundingBox();
    return box && Math.round(box.height);
  }).toBe(standaloneButton.height);
  await expect.poll(async () => {
    const box = await embeddedButton.boundingBox();
    return box ? Math.abs(Math.round(box.width) - standaloneButton.width) : Number.POSITIVE_INFINITY;
  }, { message: 'Reusable login footer button widths agree within one CSS pixel' }).toBeLessThanOrEqual(1);
  await embedded.getByRole('button', { name: 'Back' }).click();
  await expect(payment.locator('[data-payment-access="ACCOUNT"]')).toHaveAttribute('aria-pressed', 'true');
});

test('homepage Login and payment journey account login use the same modal chrome', async ({ page }) => {
  await page.goto('/?action=landing');
  await page.getByTestId('home2-root').getByRole('banner').getByRole('button',{name:'Log in'}).click();
  const standalone=page.getByRole('dialog',{name:'Login to your sohojkor account'});
  await expect(standalone.locator('.taxpay-modal__header')).toBeVisible();
  await expect(standalone.locator('.taxpay-modal__body .taxpayer-login-dialog--embedded')).toBeVisible();
  await expect(standalone.locator('.taxpay-modal__footer').getByRole('button',{name:'Login'})).toBeVisible();
  await standalone.getByRole('button',{name:'Close modal'}).click();
  await expect(page.getByTestId('home2-root')).toBeVisible();
  await expect(page).toHaveURL(/action=home-2/);
  await page.goto('/?action=landing');
  await openLegacyTaxServiceChoice(page);
  const payment=page.getByRole('dialog',{name:'Pay Tax'});
  await payment.locator('[data-payer-relationship="SELF"]').click();
  await payment.locator('[data-payment-entry="TAX_WITH_RETURN"]').click();
  await payment.locator('[data-payment-access="ACCOUNT"]').click();
  await payment.getByRole('button',{name:'Continue',exact:true}).click();
  // The shared modal stays mounted but its accessible name changes with the workflow step.
  const paymentLogin=page.getByRole('dialog',{name:'Login to your sohojkor account'});
  await expect(paymentLogin.locator('.taxpay-modal__title')).toContainText('Login to your sohojkor account');
  await expect(paymentLogin.locator('.taxpay-modal__body .taxpayer-login-dialog--embedded')).toBeVisible();
  await expect(paymentLogin.locator('.taxpay-modal__footer').getByRole('button',{name:'Login'})).toBeDisabled();
  await expect(paymentLogin.locator('.taxpay-modal__back')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(1);
  await paymentLogin.locator('.taxpay-modal__back').click();
  await expect(payment.locator('[data-payment-access="ACCOUNT"]')).toHaveAttribute('aria-pressed', 'true');

  await expect(payment.locator('[data-payer-relationship="SELF"]')).toBeVisible();
  await payment.locator('.taxpay-modal__close').click();
  await expect(payment).toHaveCount(0);
});


test('changing payer without leaving the modal retains tax type and account preference', async ({ page }) => {
  await page.goto('/?action=landing');
  await openLegacyTaxServiceChoice(page);
  const dialog = page.getByRole('dialog', { name: 'Pay Tax' });
  await dialog.locator('[data-payer-relationship="SELF"]').click();
  await dialog.locator('[data-payment-entry="OTHER_TAX"]').click();
  await dialog.locator('[data-payment-access="ACCOUNT"]').click();
  await dialog.locator('[data-payer-relationship="OTHER"]').click();
  await expect(dialog.locator('[data-payer-relationship="OTHER"]')).toHaveAttribute('aria-pressed','true');
  await expect(dialog.locator('[data-payment-entry="OTHER_TAX"]')).toHaveAttribute('aria-pressed','true');
  await expect(dialog.locator('[data-payment-access="ACCOUNT"]')).toHaveAttribute('aria-pressed','true');
  await expect(dialog.getByRole('button',{name:'Continue',exact:true})).toBeEnabled();
});

test('access cards align side by side on desktop and stack on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/?action=landing');
  await openLegacyTaxServiceChoice(page);
  const dialog = page.getByRole('dialog', { name: 'Pay Tax' });
  await dialog.locator('[data-payer-relationship="SELF"]').click();
  await dialog.locator('[data-payment-entry="OTHER_TAX"]').click();
  const guest = dialog.locator('[data-payment-access="GUEST"]');
  const login = dialog.locator('[data-payment-access="ACCOUNT"]');
  // The dialog itself is deliberately animating its height and vertical position.
  // Compare both cards only once that transition has settled.
  await expect.poll(async () => {
    const first = await guest.boundingBox();
    const second = await login.boundingBox();
    return first && second ? Math.abs(first.y - second.y) : Infinity;
  }).toBeLessThan(2);
  await expect(dialog.locator('[data-payment-access]').first()).toHaveAttribute('data-payment-access', 'ACCOUNT');
  await expect(dialog.locator('[data-payment-access]').last()).toHaveAttribute('data-payment-access', 'GUEST');
  const first = await guest.boundingBox();
  const second = await login.boundingBox();
  expect(first).not.toBeNull();
  expect(second).not.toBeNull();
  expect(Math.abs(first!.width - second!.width)).toBeLessThan(2);
  await login.click();
  await expect(login).toHaveAttribute('aria-pressed', 'true');
  await expect(login.locator('.tax-service-choice__access-radio > span')).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
  await page.setViewportSize({ width: 375, height: 812 });
  // The approved order is account first and walk-in second; wait for responsive layout to settle.
  await expect.poll(async () => {
    const mobileFirst = await login.boundingBox();
    const mobileSecond = await guest.boundingBox();
    return mobileFirst && mobileSecond ? mobileSecond.y - (mobileFirst.y + mobileFirst.height) : -Infinity;
  }).toBeGreaterThanOrEqual(0);
});

test('single modal expands when groups are revealed and respects reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/?action=landing');
  await openLegacyTaxServiceChoice(page);
  const dialog = page.getByRole('dialog', { name: 'Pay Tax' });
  await expect(dialog).toHaveAttribute('data-size-motion', 'true');
  await dialog.locator('[data-payer-relationship="SELF"]').click();
  await expect(dialog.locator('[data-payment-entry]')).toHaveCount(2);
  await expect(dialog).toHaveCSS('transition-property', /height/);
  await dialog.locator('[data-payment-entry="OTHER_TAX"]').click();
  await expect(dialog.locator('[data-payment-access]')).toHaveCount(2);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(dialog).toHaveCSS('animation-name', 'none');
  await expect(dialog).toHaveCSS('transition-property', 'none');
});


test('standalone sign-in Back returns to the public landing page without a second dialog', async ({ page }) => {
  await page.goto('/?action=taxpayer_login');
  const dialog = page.getByRole('dialog', { name: 'Login to your sohojkor account' });
  await expect(dialog.getByRole('button', { name: 'Back' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Back' }).click();
  await expect(page.locator('.taxpay-modal')).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Tax payment service banners' }).getByRole('button', { name: 'Pay income tax', exact: true })).toBeVisible();
});

test('Bengali Tax with Return choice displays the legal section number', async ({ page }) => {
  await page.goto('/?action=landing&lang=bn');
  await openLegacyTaxServiceChoice(page);
  const dialog = page.getByRole('dialog', { name: 'কর পরিশোধ' });
  await dialog.locator('[data-payer-relationship="SELF"]').click();
  await expect(dialog.locator('[data-payment-entry="TAX_WITH_RETURN"]')).toContainText('ধারা ১৭৩');
});
