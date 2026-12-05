import { openLegacyTaxServiceChoice } from './pay-tax-entry-helper';
import { fillTravelDetails } from './travel-tax-test-helper';
import { expect, test, type Page } from '@playwright/test';

const paymentId = '10000000-0000-4000-8000-000000000002';
type PaymentInput = { idempotencyKey: string; sessionId: string; service: string; amountMinor: number; details: Record<string, unknown> & { receiptReference: string; receiptSnapshot: Record<string, unknown> } };
async function mockStoryPayments(page: Page) {
  const submissions: PaymentInput[] = [];
  // No test makes a hosted write, even if another backend call is introduced.
  await page.route('**/*.supabase.co/**', route => route.abort());
  await page.route('**/functions/v1/demo-story1-taxpay/payments**', async route => {
    const request = route.request();
    if (request.method() === 'OPTIONS') {
      await route.fulfill({ status: 204, headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': 'GET, POST, OPTIONS',
        'access-control-allow-headers': '*',
      } });
      return;
    }
    if (request.method() === 'POST') {
      submissions.push(request.postDataJSON() as PaymentInput);
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
        success: true, id: paymentId, status: 'SIMULATED_SUCCESS', mirrored: true, simulationOnly: true,
      }) });
      return;
    }
    if (request.method() !== 'GET') return route.abort();
    const url = new URL(request.url());
    const headers = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': '*',
    };
    if (url.pathname.endsWith('/' + paymentId) && submissions.length) {
      const saved = submissions[submissions.length - 1];
      await route.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify({
        success: true, simulationOnly: true,
        data: { id: paymentId, status: 'SIMULATED_SUCCESS', createdAt: '2026-11-22T00:00:00.000Z',
          data: { ...saved, origin: 'TAXPAY_UI' } },
      }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: 'application/json', headers, body: JSON.stringify({
      success: true, simulationOnly: true, data: { items: [], total: 0 },
    }) });
  });
  return submissions;
}
function expectSafeSnapshot(input: PaymentInput) {
  const snapshot = input.details.receiptSnapshot;
  expect(snapshot.isSimulatedDemo).toBe(true);
  expect(snapshot.challanNo).toBe('SIM-' + input.idempotencyKey);
  expect(snapshot.gatewayTransactionId).toBe('SIM-TXN-' + input.idempotencyKey);
  expect(snapshot.treasuryStatus).toBe('GATEWAY_SUCCESS');
  expect(snapshot.treasuryScrollNo).toBeUndefined();
  expect(snapshot.treasuryDate).toBeUndefined();
  expect(input.details.receiptReference).toContain(input.idempotencyKey);
}
async function travelReview(page: Page) {
  await page.goto('/?action=travel');
  await expect(page.locator('#travel-tax-route-results')).toHaveCount(0);
  await fillTravelDetails(page);
  await expect(page.locator('#travel-tax-route-0')).toBeChecked();
  await page.getByRole('button', { name: 'Continue to review' }).click();
  await page.locator('#travel-mobile').fill('01712345678');
  await page.getByRole('button', { name: 'Make Payment' }).click();
  await expect(page.getByTestId('travel-payment-channel-screen')).toBeVisible();
}

test('guest submission and receipt use only synthetic references', async ({ page }) => {
  const submissions = await mockStoryPayments(page);
  await page.goto('/?action=landing');
  await openLegacyTaxServiceChoice(page);
  const dialog = page.getByRole('dialog', { name: 'Pay Tax' });
  const ownPayer = dialog.locator('[data-payer-relationship="SELF"]');
  await ownPayer.click();
  await expect(ownPayer).toHaveAttribute('aria-pressed', 'true');
  const withReturn = dialog.locator('[data-payment-entry="TAX_WITH_RETURN"]');
  await withReturn.click();
  await expect(withReturn).toHaveAttribute('aria-pressed', 'true');
  const guest = dialog.locator('[data-payment-access="GUEST"]');
  await guest.click();
  await expect(guest).toHaveAttribute('aria-pressed', 'true');
  await dialog.getByRole('button', { name: 'Continue', exact: true }).click();
  await dialog.locator('#guest-tin').fill('123456789012');
  await dialog.locator('#guest-phone').fill('01712345678');
  await dialog.getByRole('button', { name: 'Continue to purpose & amount' }).click();
  await dialog.getByRole('radio', { name: /Person other than company/ }).check();
  await dialog.locator('#guest-tax-amount').fill('12500');
  await dialog.getByRole('button', { name: 'Continue to payment channel' }).click();
  await dialog.getByRole('button', { name: 'Pay online' }).click();
  await dialog.getByRole('button', { name: 'Mobile banking' }).click();
  await dialog.getByRole('radio', { name: 'bKash' }).check();
  await dialog.getByRole('checkbox', { name: /I confirm/ }).check();
  await dialog.getByRole('button', { name: /Pay ৳ 12,500/ }).click();
  await expect(dialog.getByRole('heading', { name: 'Payment record saved' })).toBeVisible({ timeout: 12000 });
  expect(submissions).toHaveLength(1);
  expectSafeSnapshot(submissions[0]);
  await expect(dialog.getByText('Payment reference', { exact: true }).first()).toBeVisible();
  await dialog.getByRole('button', { name: 'Payment certificate' }).click();
  await expect(dialog.locator('.receipt-view')).toContainText('No Treasury scroll issued');
  await expect(dialog.locator('.receipt-view')).not.toContainText('BB-SCRL');
});

test('legacy wizard submits only a synthetic receipt', async ({ page }) => {
  const submissions = await mockStoryPayments(page);
  // Local visual-only role enables the old wizard without an authenticated account.
  await page.addInitScript(() => history.replaceState({ taxpayRoute: 'wizard', taxpaySampleRole: 'TAXPAYER_INDIVIDUAL' }, ''));
  await page.goto('/?action=wizard');
  const progress = page.getByRole('list', { name: 'Payment steps' });
  await expect(progress.locator('li')).toHaveCount(4);
  await expect(progress.locator('li[data-progress-status="current"]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Continue to amounts' }).click();
  const remarks=page.locator('#wizard-payment-reference');
  for(const length of [449,450,451]){
    const value='ক'.repeat(length);
    await remarks.fill(value);
    const expectedLength=Math.min(length,450);
    await expect(remarks).toHaveValue('ক'.repeat(expectedLength));
    await expect(page.getByTestId('payment-remarks-counter')).toHaveText(`${expectedLength}/450`);
    if(length>450){
      await expect(page.locator('#wizard-payment-remarks-limit')).toContainText('450');
      await expect(remarks).toHaveAttribute('aria-describedby','wizard-payment-remarks-limit');
    }
  }
  await remarks.fill('ক'.repeat(450));
  await page.getByRole('button', { name: 'Continue to review' }).click();
  const jurisdiction=page.getByTestId('wizard-review-taxpayer');
  await expect(jurisdiction).toContainText('Tax zone');
  await expect(jurisdiction).toContainText('Tax circle');
  await expect(page.getByTestId('wizard-review-zone')).not.toBeEmpty();
  await expect(page.getByTestId('wizard-review-circle')).not.toBeEmpty();
  const reviewTable=page.getByTestId('wizard-review-payment-table');
  await expect(reviewTable.getByRole('columnheader',{name:'Assessment year'})).toBeVisible();
  await expect(reviewTable.locator('tbody')).toContainText('2026-27');
  await expect(reviewTable.locator('tbody')).toContainText('25,000');
  await expect(page.getByTestId('wizard-review-remarks')).toHaveText('ক'.repeat(450));
  await page.getByRole('button', { name: /Continue payment/ }).click();
  await expect(page.locator('.receipt-view')).toBeVisible();
  const receiptProgress = page.getByRole('list', { name: 'Payment steps' });
  await expect(receiptProgress.locator('li')).toHaveCount(4);
  await expect(receiptProgress.locator('li[data-progress-status="current"]')).toContainText('Receipt');
  expect(submissions).toHaveLength(1);
  expectSafeSnapshot(submissions[0]);
  await expect(page.locator('.receipt-view')).toContainText('No Treasury scroll issued');
});

test('travel online records simulation only, with no Treasury scroll', async ({ page }) => {
  const submissions = await mockStoryPayments(page);
  await travelReview(page);
  await page.getByRole('button', { name: 'Pay online' }).click();
  await page.getByRole('button', { name: 'Mobile banking' }).click();
  await page.getByRole('radio', { name: 'bKash' }).check();
  await page.locator('.payment-review__ack input[type="checkbox"]').check();
  await page.getByRole('button', { name: 'Confirm sample payment' }).click();
  await expect(page.locator('.receipt-view')).toBeVisible();
  expect(submissions).toHaveLength(1);
  expectSafeSnapshot(submissions[0]);
  await expect(page.locator('.receipt-view')).toContainText('No Treasury scroll issued');
  await expect(page.locator('.receipt-view')).toContainText('Record type: Simulated payment');
  await expect(page.locator('.receipt-view')).not.toContainText('BB-SCRL');
});

test('travel bank-slip simulation cannot instruct a real bank payment', async ({ page }) => {
  const submissions = await mockStoryPayments(page);
  await travelReview(page);
  await page.getByRole('button', { name: 'Pay at a bank branch' }).click();
  await expect(page.getByTestId('travel-payment-channel-screen')).toBeVisible();
  await page.locator('.payment-review__ack input[type="checkbox"]').check();
  await page.getByRole('button', { name: 'Confirm sample payment' }).click();
  await expect(page.getByText('Bank slip pending')).toBeVisible();
  await expect(page.getByText('No actual bank or Treasury settlement has occurred.',{exact:false})).toBeVisible();
  expect(submissions).toHaveLength(0);
  await page.getByRole('button', { name: 'Confirm sample bank settlement' }).click();
  await expect(page.locator('.receipt-view')).toBeVisible();
  expect(submissions).toHaveLength(1);
  expectSafeSnapshot(submissions[0]);
  await expect(page.locator('.receipt-view')).toContainText('No Treasury scroll issued');
});

for (const language of ['en', 'bn'] as const) test(`legacy ${language} receipt stays searchable but hides a sample Treasury scroll`, async ({ page }) => {
  const reference = 'ACS-2026-99887766';
  const snapshot = {
    id: 'rcpt-legacy', challanNo: reference, tokenNumber: 'TKN-998877',
    gatewayTransactionId: 'BKSH-TXN-998877', paymentCategory: 'TAX_WITH_RETURN',
    assessmentYear: '2026-27', payerName: 'Sample Taxpayer', payerTin: 'GUEST',
    taxpayerTin: '123456789012', receiptMobile: '01712345678', isRepresentativePayment: false,
    taxZone: '—', taxCircle: '—', isWithholding: false,
    items: [{ headId: 74, economicCode: '74', headNameEn: 'Tax with return', taxAmount: 1,
      penaltyAmount: 0, surchargeAmount: 0, interestAmount: 0, totalAmount: 1 }],
    totalAmount: 1, paymentMethod: 'BKASH', treasuryStatus: 'TREASURY_SCROLLED',
    treasuryScrollNo: 'BB-SCRL-2026-99999', taxCreditStatus: 'PENDING_RECONCILIATION',
    createdAt: '2026-10-24 10:00:00', completedAt: '2026-10-24 10:00:00', isSimulatedDemo: true,
  };
  await page.route('**/*.supabase.co/**', route => route.abort());
  await page.route(/\/demo-story1-taxpay\/payments\?sessionId=/, route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: {
      items: [{ id: paymentId, service: 'TAX_WITH_RETURN', amountMinor: 100, status: 'SIMULATED_SUCCESS' }], total: 1,
    } }),
  }));
  await page.route(/\/demo-story1-taxpay\/payments\/[0-9a-f-]+\?sessionId=/, route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, simulationOnly: true,
      data: { id: paymentId, status: 'SIMULATED_SUCCESS', data: { details: { receiptSnapshot: snapshot } } },
    }),
  }));
  await page.goto('/?action=verify&lang=' + language);
  await page.locator('#receipt-lookup-reference').fill(reference);
  await page.locator('#receipt-lookup-mobile').fill('01712345678');
  await page.locator('.receipt-lookup__submit').click();
  const receipt = page.locator('.receipt-view');
  await expect(receipt).toContainText(reference);
  await expect(receipt).toContainText(language === 'bn' ? 'ট্রেজারি স্ক্রল ইস্যু হয়নি' : 'No Treasury scroll issued');
  await expect(receipt).not.toContainText('BB-SCRL-2026-99999');
  await expect(receipt.getByRole('button', { name: language === 'bn' ? 'পেমেন্ট সনদ দেখুন' : 'View payment certificate' })).toHaveCount(0);
  await expect(receipt.getByTestId('payment-certificate-document')).toBeVisible();
  await expect(receipt.getByTestId('payment-certificate-reference')).toContainText('SK-PC-' + paymentId);
  await page.goto('/?action=verify&lang=' + language);
  await page.locator('#receipt-lookup-reference').fill('SK-PC-' + paymentId);
  await page.locator('#receipt-lookup-mobile').fill('01712345678');
  await page.locator('.receipt-lookup__submit').click();
  await expect(receipt.getByTestId('payment-certificate-reference')).toContainText('SK-PC-' + paymentId);
  await expect(receipt).toContainText(reference);
  await expect(receipt).not.toContainText('BB-SCRL-2026-99999');
});


test('legacy wizard progress labels include the receipt step in Bengali',async({page})=>{
 await page.addInitScript(()=>history.replaceState({taxpayRoute:'wizard',taxpaySampleRole:'TAXPAYER_INDIVIDUAL'},''));
 await page.goto('/?action=wizard&lang=bn');
 const progress=page.getByRole('list',{name:'পেমেন্টের ধাপ'});
 await expect(progress.locator('li')).toHaveCount(4);
 await expect(progress.locator('li').nth(3)).toContainText('রসিদ');
});
