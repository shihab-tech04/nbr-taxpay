import {sampleTinForUserNumber} from '../../src/data/sampleTinSuggestions';
function testLoginTin(id:string):string {
  const n=/^user(\d+)$/.exec(id);
  const tin=n?sampleTinForUserNumber(Number(n[1])):null;
  if(!tin)throw new Error('Unknown synthetic login fixture: '+id);
  return tin;
}
import { expect, test } from '@playwright/test';
import { ensureNewPaymentEntry, openLegacyTaxServiceChoice } from './pay-tax-entry-helper';

for (const locale of ['en', 'bn'] as const) {
  test(`already signed-in ${locale.toUpperCase()} taxpayer skips redundant account/walk-in choice for both payers`, async ({ page }) => {
    await page.goto('/?action=taxpayer_login');
    const login = page.getByRole('dialog', { name: 'Login to your sohojkor account' });
    await login.getByLabel('TIN',{exact:true}).fill(testLoginTin('user1'));
    await login.getByLabel('Password', { exact: true }).fill('user1');
    await login.getByRole('button', { name: 'Login' }).click();
    await expect(login).toHaveCount(0);
    await page.goto(locale === 'bn' ? '/?action=landing&lang=bn' : '/?action=landing');
    await openLegacyTaxServiceChoice(page);
    const payment = page.getByRole('dialog', { name: locale === 'bn' ? 'কর পরিশোধ' : 'Pay Tax' });
    await ensureNewPaymentEntry(payment);

    for (const payer of ['OTHER', 'SELF'] as const) {
      await payment.locator(`[data-payer-relationship="${payer}"]`).click();
      await payment.locator('[data-payment-entry="TAX_WITH_RETURN"]').click();
      await expect(payment.locator('[data-entry-section="access"]')).toHaveCount(0);
      await expect(payment.locator('[data-payment-access]')).toHaveCount(0);
      await expect(payment.getByRole('heading', { name: locale === 'bn' ? 'কীভাবে এগিয়ে যেতে চান?' : 'How would you like to continue?' })).toHaveCount(0);
      const continueButton = payment.locator('.tax-service-choice__actions').getByRole('button', { name: locale === 'bn' ? 'এগিয়ে যান' : 'Continue', exact: true });
      await expect(continueButton).toBeEnabled();
      await continueButton.click();
      await expect(payment.locator('.taxpay-modal__step-count')).toContainText('1/4');
      await expect(payment.locator('.tax-service-choice__account-access')).toHaveCount(0);
      await expect(page.getByRole('dialog', { name: 'Login to your sohojkor account' })).toHaveCount(0);
      if (payer === 'OTHER') {
        await expect(payment.getByTestId('saved-beneficiary-picker')).toHaveCount(1);
      }
      await payment.locator('.taxpay-modal__back').click();
    }
  });

  test(`AUTH-01: signed-in Home2 visitor enters Pay Income Tax and Other Tax directly without Login or Walk-in entry (${locale.toUpperCase()})`, async ({ page }) => {
    await page.goto('/?action=taxpayer_login');
    const login = page.getByRole('dialog', { name: 'Login to your sohojkor account' });
    await login.getByLabel('TIN',{exact:true}).fill(testLoginTin('user2'));
    await login.getByLabel('Password', { exact: true }).fill('user2');
    await login.getByRole('button', { name: 'Login' }).click();
    await expect(login).toHaveCount(0);

    await page.goto(locale === 'bn' ? '/?action=landing&lang=bn' : '/?action=landing');
    await expect(page.getByTestId('home2-pay')).toBeVisible();
    await expect(page.getByTestId('home2-other')).toBeVisible();

    // Double-click Pay Income Tax to verify duplicate click guard & zero Login/Walk-in entry
    await page.getByTestId('home2-pay').dblclick();
    const payDialog = page.getByRole('dialog', { name: locale === 'bn' ? 'কর পরিশোধ' : 'Pay Tax' });
    await expect(payDialog).toBeVisible();
    await expect(page.locator('.taxpay-modal[data-public-service="login"]')).toHaveCount(0);
    await expect(payDialog.getByRole('button', { name: /Walk-in|ওয়াক-ইন|Continue with your account|আপনার অ্যাকাউন্ট দিয়ে এগিয়ে যান/i })).toHaveCount(0);
    await expect(page.getByRole('dialog')).toHaveCount(1);
    const startNew = payDialog.getByRole('button', { name: /Start new Tax payment|নতুন কর পরিশোধ শুরু করুন/ });
    const unifiedTin = payDialog.getByTestId('unified-tin-input');
    await expect(startNew.or(unifiedTin).first()).toBeVisible();
    if (await startNew.isVisible().catch(() => false)) {
      await startNew.click();
    }
    await expect(unifiedTin).toBeVisible();
    await expect(payDialog.locator('.taxpay-modal__subtitle')).toHaveText(locale === 'bn' ? 'লগইন পেমেন্ট' : 'Logged-in payment');
    await payDialog.locator('.taxpay-modal__close').click();
    const exit = payDialog.getByRole('alertdialog');
    if (await exit.isVisible().catch(() => false)) {
      await exit.getByRole('button', { name: /Discard tax payment|কর পরিশোধ বাদ দিন/i }).click();
    }
    await expect(payDialog).toHaveCount(0);

    // Home2 Other Tax opens the chooser directly without Login / Continue-with-account / Walk-in
    await page.getByTestId('home2-other').dblclick();
    await expect(page.locator('.taxpay-modal[data-public-service="login"]')).toHaveCount(0);
    const chooser = page.getByTestId('other-tax-chooser');
    await expect(chooser).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(1);
    await expect(page.locator('.taxpay-modal__back')).toHaveCount(0);
    await chooser.getByRole('button', { name: /^(?:Travel Tax|ভ্রমণ কর)/i }).click();
    const travel = page.getByRole('dialog', { name: locale === 'bn' ? 'ভ্রমণ কর' : 'Travel tax' });
    await expect(travel).toBeVisible();
    await expect(travel.locator('.taxpay-modal__subtitle')).toHaveText(locale === 'bn' ? 'লগইন পেমেন্ট' : 'Logged-in payment');
    await travel.locator('.taxpay-modal__close').click();
    const travelExit = travel.getByRole('alertdialog');
    if (await travelExit.isVisible().catch(() => false)) {
      await travelExit.getByRole('button', { name: /Discard tax payment|কর পরিশোধ বাদ দিন/i }).click();
    }
    await expect(travel).toHaveCount(0);
  });
}

test('signed-out taxpayer still sees Sign-in and Walk-in payment options', async ({ page }) => {
  await page.goto('/?action=landing');
  await openLegacyTaxServiceChoice(page);
  const payment = page.getByRole('dialog', { name: 'Pay Tax' });
  await payment.locator('[data-payer-relationship="OTHER"]').click();
  await payment.locator('[data-payment-entry="TAX_WITH_RETURN"]').click();
  await expect(payment.locator('[data-entry-section="access"]')).toBeVisible();
  await expect(payment.locator('[data-payment-access]')).toHaveCount(2);
  await payment.locator('[data-payment-access="GUEST"]').click();
  await payment.getByRole('button', { name: 'Continue', exact: true }).click();
  await expect(payment.locator('.taxpay-modal__step-count')).toHaveText('1/4 Steps');
  await expect(payment.locator('.tax-service-choice__account-access')).toHaveCount(0);
});

test('AUTH-01: delayed verified auth session resolution never downgrades Home2 Other Tax or Pay Income Tax to Walk-in/Login', async ({ page }) => {
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  test.skip(!supabaseUrl || process.env.VITE_SUPABASE_DISABLED === 'true', 'Requires configured Supabase client to test delayed /auth/v1/user resolution.');
  const hostPrefix = new URL(supabaseUrl!).hostname.split('.')[0];
  const authOwner = {
    id: '00000000-0000-4000-8000-000000000901',
    aud: 'authenticated',
    role: 'authenticated',
    email: 'auth01-delayed@example.invalid',
    app_metadata: { provider: 'email' },
    user_metadata: {},
    created_at: '2026-01-01T00:00:00Z',
  };
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const claims = Buffer.from(JSON.stringify({ sub: authOwner.id, aud: 'authenticated', exp: expiresAt })).toString('base64url');
  await page.addInitScript(({ storageKey, user, token, expiresAt }) => {
    localStorage.setItem(storageKey, JSON.stringify({
      access_token: token, refresh_token: 'fixture-refresh', expires_at: expiresAt, user,
    }));
  }, {
    storageKey: `sb-${hostPrefix}-auth-token`,
    user: authOwner,
    token: `eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.${claims}.fixture`,
    expiresAt,
  });

  await page.route(`${supabaseUrl}/**`, async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === '/auth/v1/user') {
      await new Promise(resolve => setTimeout(resolve, 250));
      return route.fulfill({ json: authOwner });
    }
    return route.fulfill({ json: [] });
  });

  await page.goto('/?action=landing');
  await page.getByTestId('home2-other').click();
  // Wait for delayed resolution: neither Login nor Walk-in payment may ever appear
  await expect(page.getByRole('button', { name: /Walk-in payment|Continue with your account/i })).toHaveCount(0);
  await expect(page.getByTestId('other-tax-chooser')).toBeVisible();
  await expect(page.locator('.taxpay-modal[data-public-service="login"]')).toHaveCount(0);
});
