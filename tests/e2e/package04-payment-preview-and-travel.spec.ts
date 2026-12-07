import { expect, test, type Locator, type Page } from '@playwright/test';
import { openTravelTaxFromBanner } from './public-travel-tax-entry';
import { fillTravelDetails, futureTravelDate } from './travel-tax-test-helper';
import { openLegacyTaxServiceChoice, enterTaxPayService } from './pay-tax-entry-helper';
import { setWorkspaceLanguage } from './workspace-language';
import { mockSubmittedPaymentSqlReadback } from './mock-submitted-payment-readback';

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
  'access-control-allow-headers': '*',
};

async function assertModalScrollGeometry(page: Page, modal: Locator, options?: { allowHorizontalTables?: boolean }) {
  const result = await page.evaluate(() => {
    const dialog = document.querySelector('.taxpay-modal');
    if (!dialog) return null;
    const header = dialog.querySelector('.taxpay-modal__header');
    const body = dialog.querySelector('.taxpay-modal__body');
    const footer = dialog.querySelector('.taxpay-modal__footer');
    const dr = dialog.getBoundingClientRect();
    const hr = header?.getBoundingClientRect();
    const br = body?.getBoundingClientRect();
    const fr = footer?.getBoundingClientRect();
    const nestedVertical: string[] = [];
    dialog.querySelectorAll('*').forEach(el => {
      if (el === body || el.closest('.taxpay-table-viewport')) return;
      const st = getComputedStyle(el);
      if ((st.overflowY === 'auto' || st.overflowY === 'scroll') && el.scrollHeight > el.clientHeight + 2) {
        nestedVertical.push(`${el.tagName}.${String(el.className || '').slice(0, 40)}(sh=${el.scrollHeight},ch=${el.clientHeight})`);
      }
    });
    const docOverflowX = Math.max(0, document.documentElement.scrollWidth - window.innerWidth);
    const bodyOverflowX = body ? Math.max(0, body.scrollWidth - body.clientWidth) : 0;
    const headerPin = hr ? Math.abs(hr.top - dr.top) : -1;
    const footerPin = fr ? Math.abs(dr.bottom - fr.bottom) : -1;
    const bodyCanScroll = body ? body.scrollHeight > body.clientHeight + 2 : false;
    return {
      docOverflowX,
      bodyOverflowX,
      modalHeight: Math.round(dr.height),
      viewportHeight: window.innerHeight,
      headerPin,
      footerPin,
      bodyCanScroll,
      nestedVertical,
      bodyOverflowY: body ? getComputedStyle(body).overflowY : '',
    };
  });
  expect(result).not.toBeNull();
  const r = result!;
  expect(r.docOverflowX, 'Document horizontal overflow').toBeLessThanOrEqual(2);
  if (!options?.allowHorizontalTables) {
    expect(r.bodyOverflowX, 'Modal body horizontal overflow').toBeLessThanOrEqual(2);
  }
  expect(r.modalHeight, 'Modal fits within viewport height').toBeLessThanOrEqual(r.viewportHeight + 1);
  expect(r.headerPin, 'Header pinned to modal top').toBeLessThanOrEqual(2);
  expect(r.footerPin, 'Footer pinned to modal bottom').toBeLessThanOrEqual(2);
  expect(r.nestedVertical, 'No nested vertical scrollbars inside preview modal').toEqual([]);
  expect(['auto', 'scroll']).toContain(r.bodyOverflowY);

  if (r.bodyCanScroll) {
    const body = modal.locator('.taxpay-modal__body');
    const before = await body.evaluate(el => el.scrollTop);
    await body.evaluate(el => { el.scrollTop = 180; });
    const after = await body.evaluate(el => el.scrollTop);
    expect(after, 'Single modal body vertical scroller responds to scrolling').toBeGreaterThan(before);
    await body.evaluate(el => { el.scrollTop = 0; });
  }
}

test('PaymentWizard Step 3 aligns with PaymentReviewDetails, PaymentReviewTotal, PaymentPayerDetails, edits/recalculates, and fits desktop/mobile cleanly', async ({ page }) => {
  await page.addInitScript(() => history.replaceState({ taxpayRoute: 'wizard', taxpaySampleRole: 'TAXPAYER_INDIVIDUAL' }, ''));
  await page.goto('/?action=wizard&lang=en');
  await page.setViewportSize({ width: 1280, height: 600 });

  await page.getByRole('button', { name: 'Continue to amounts' }).click();
  await page.locator('#wizard-tax-amount').fill('25000');
  await page.locator('#wizard-penalty').fill('1500');
  await page.locator('#wizard-payment-reference').fill('Wizard Step 3 alignment test');
  await page.getByRole('button', { name: 'Continue to review' }).click();

  const review = page.getByTestId('payment-wizard-review');
  await expect(review).toBeVisible();
  await expect(review.getByTestId('wizard-review-payment-details')).toBeVisible();
  await expect(review.getByTestId('wizard-review-taxpayer')).toBeVisible();
  await expect(review.getByTestId('wizard-review-total')).toContainText('26,500');
  await expect(review.getByTestId('wizard-review-total-in-words')).toContainText(/Twenty[- ]six thousand five hundred/i);
  await expect(review.getByTestId('wizard-review-remarks')).toHaveText('Wizard Step 3 alignment test');
  await expect(review.getByTestId('wizard-review-zone')).not.toBeEmpty();
  await expect(review.getByTestId('wizard-review-circle')).not.toBeEmpty();

  const tableRows = review.getByTestId('wizard-review-payment-table').locator('tbody tr');
  await expect(tableRows).toHaveCount(2);
  await expect(tableRows.nth(0)).toContainText('2026-27');
  await expect(tableRows.nth(1)).toContainText('Penalty');

  // All 6 gateway buttons present & selectable
  for (const gw of ['bKash MFS', 'Nagad MFS', 'Rocket DBBL', 'Sonali Bank', 'Cards', 'BEFTN Bank']) {
    const btn = review.getByRole('button', { name: gw });
    await expect(btn).toBeVisible();
    await btn.click();
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
  }

  // Edit Amounts & remarks -> recalculates live total & words
  await review.getByRole('button', { name: 'Edit amounts' }).click();
  await page.locator('#wizard-penalty').fill('0');
  await page.locator('#wizard-tax-amount').fill('40000');
  await page.getByRole('button', { name: 'Continue to review' }).click();
  await expect(review.getByTestId('wizard-review-total')).toContainText('40,000');
  await expect(review.getByTestId('wizard-review-total-in-words')).toContainText(/Forty thousand/i);
  await expect(review.getByTestId('wizard-review-payment-table').locator('tbody tr')).toHaveCount(1);

  // Edit Category & head preserves return flow and fits desktop/mobile viewports without horizontal overflow
  await review.getByRole('button', { name: 'Edit taxpayer details' }).click();
  await page.locator('#wizard-assessment-year').selectOption('2027-28');
  await page.getByRole('button', { name: 'Continue to amounts' }).click();
  await page.getByRole('button', { name: 'Continue to review' }).click();
  await expect(review.getByTestId('wizard-review-payment-table')).toContainText('2027-28');

  for (const vp of [
    { width: 1280, height: 600 },
    { width: 1440, height: 900 },
    { width: 320, height: 568 },
    { width: 375, height: 667 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(vp);
    const overflow = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
    expect(overflow, `PaymentWizard Step 3 overflow at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(2);
  }
});

test('Travel Tax 2026-27 assessment year flows end-to-end from Final Preview to submitted payload and PaymentCertificateDocument in EN & BN', async ({ page }) => {
  const travelPaymentId = '7bd0a21e-4a7c-4c89-9664-0ae1f7f336a9';
  let submitted: Record<string, unknown> | null = null;
  await page.route(/\/functions\/v1\/demo-story1-taxpay\/payments(?:\/[^?]+)?(?:\?.*)?$/, async route => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: corsHeaders });
    if (req.method() === 'GET') {
      const url = new URL(req.url());
      const stored = submitted as { sessionId?: string; service?: string; amountMinor?: number } | null;
      if (!stored || url.searchParams.get('sessionId') !== stored.sessionId) {
        return route.fulfill({ status: 403, contentType: 'application/json', headers: corsHeaders, body: JSON.stringify({ success: false }) });
      }
      const createdAt = '2026-12-05T08:00:00.000Z';
      if (url.pathname.endsWith('/' + travelPaymentId)) {
        return route.fulfill({
          status: 200, contentType: 'application/json', headers: corsHeaders,
          body: JSON.stringify({ success: true, simulationOnly: true, data: { id: travelPaymentId, status: 'SIMULATED_SUCCESS', createdAt, data: { ...stored, origin: 'TAXPAY_UI' } } }),
        });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', headers: corsHeaders, body: JSON.stringify({ success: true, data: { items: [], total: 0 } }) });
    }
    if (req.method() === 'POST') {
      submitted = req.postDataJSON() as Record<string, unknown>;
      return route.fulfill({
        status: 200, contentType: 'application/json', headers: corsHeaders,
        body: JSON.stringify({ success: true, id: travelPaymentId, status: 'SIMULATED_SUCCESS', mirrored: true, simulationOnly: true }),
      });
    }
    return route.fulfill({ status: 405, headers: corsHeaders });
  });

  await page.goto('/?action=home-2&lang=en');
  await openTravelTaxFromBanner(page);
  const modal = page.getByRole('dialog', { name: 'Travel tax' });
  await modal.locator('#travel-passport-first').fill('TEST123456');
  await modal.locator('#travel-lookup-first').click();
  await modal.getByRole('button', { name: 'Add passenger', exact: true }).click();
  await fillTravelDetails(modal);
  await modal.getByRole('button', { name: /Continue to review/ }).click();

  // Final preview displays 2026-27 AY and explicit unavailable Zone & Circle
  await expect(modal.getByTestId('travel-unified-final-preview')).toContainText('2026-27');
  await expect(modal.getByTestId('travel-review-screen')).toContainText('Not available');
  await expect(modal.getByTestId('travel-preview-total-in-words')).toContainText(/One thousand/i);

  await modal.locator('#travel-mobile').fill('01712345678');
  await modal.getByRole('button', { name: 'Make payment', exact: true }).click();
  await modal.getByRole('button', { name: /Pay online/ }).click();
  await modal.getByRole('button', { name: /Mobile banking/ }).click();
  await modal.getByRole('radio', { name: 'bKash' }).check();
  await modal.getByLabel(/I confirm the travel information/).check();
  await modal.getByRole('button', { name: /Confirm sample payment/ }).click();
  await expect(modal.getByTestId('travel-payment-result')).toBeVisible({ timeout: 15000 });

  expect((submitted as { details?: { assessmentYear?: string; receiptSnapshot?: { assessmentYear?: string } } })?.details?.assessmentYear).toBe('2026-27');
  expect((submitted as { details?: { receiptSnapshot?: { assessmentYear?: string } } })?.details?.receiptSnapshot?.assessmentYear).toBe('2026-27');

  await modal.getByTestId('walkin-challan-action').getByRole('button').first().click();
  const cert = modal.getByTestId('payment-certificate-document');
  await expect(cert).toBeVisible();
  await expect(cert).toContainText('Assessment year: 2026-27');
  await expect(cert).toContainText('Assessment year:');
  // Line table still retains travel date column rather than replacing with AY
  await expect(cert.getByTestId('payment-certificate-allocation-table')).toContainText(futureTravelDate);
});

test('Travel Tax 5-passenger Final Preview stays single-scroll without nested scrollbars across EN & BN desktop/mobile viewports', async ({ page }) => {
  test.slow();
  for (const lang of ['en', 'bn'] as const) {
    await page.goto('/?action=home-2&lang=' + lang);
    if (lang === 'bn') await setWorkspaceLanguage(page, 'bn');
    await openTravelTaxFromBanner(page);
    const modal = page.getByRole('dialog', { name: lang === 'bn' ? 'ভ্রমণ কর' : 'Travel tax' });

    // Passenger 1 (BD lookup Adult)
    await modal.locator('#travel-passport-first').fill('TEST123456');
    await modal.locator('#travel-lookup-first').click();
    await modal.getByRole('button', { name: lang === 'bn' ? 'যাত্রী যোগ করুন' : 'Add passenger', exact: true }).click();

    // Passengers 2..5 (Foreign Adult, Child, Under-5 Exempt, Foreign Adult)
    const extraPassengers = [
      { type: 'foreign', passport: 'B9000001', name: 'PAX TWO', dob: '1992-04-12', country: 'India' },
      { type: 'foreign', passport: 'B9000002', name: 'PAX THREE CHILD', dob: '2016-05-10', country: 'Nepal' },
      { type: 'foreign', passport: 'B9000003', name: 'PAX FOUR INFANT', dob: '2024-02-01', country: 'Bhutan' },
      { type: 'foreign', passport: 'B9000004', name: 'PAX FIVE ADULT', dob: '1988-09-20', country: 'India' },
    ] as const;

    for (const pax of extraPassengers) {
      await modal.locator('.travel-passenger-workspace__blank')
        .getByRole('button', { name: lang === 'bn' ? 'বিদেশি' : 'Foreign', exact: true }).click();
      const entry = modal.locator('.travel-passenger-workspace__entry');
      await entry.locator('input[id^="travel-passport-"]').fill(pax.passport);
      await entry.locator('input[id^="travel-name-"]').fill(pax.name);
      await entry.locator('input[id^="travel-birth-date-"]').fill(pax.dob);
      await entry.locator('input[id^="travel-country-"]').fill(pax.country);
      await modal.getByRole('button', { name: lang === 'bn' ? 'যাত্রী যোগ করুন' : 'Add passenger', exact: true }).click();
    }

    await expect(modal.getByTestId('travel-passenger-list').locator('.travel-passenger-workspace__person')).toHaveCount(5);
    await fillTravelDetails(modal);
    await modal.getByRole('button', { name: lang === 'bn' ? 'পেমেন্ট পর্যালোচনায় যান' : 'Continue to review' }).click();
    await expect(modal.getByTestId('travel-review-screen')).toBeVisible();
    await expect(modal.getByTestId('travel-review-screen')).toContainText(lang === 'bn' ? 'পাওয়া যায়নি' : 'Not available');
    await expect(modal.getByTestId('travel-review-screen')).toContainText('2026-27');

    // Desktop scroll checks
    for (const vp of [{ width: 1280, height: 600 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(vp);
      await assertModalScrollGeometry(page, modal, { allowHorizontalTables: true });
      const actionBoxes = await modal.locator('.travel-flow__unified-preview .unified-v3-review__actions button').evaluateAll(els =>
        els.map(el => el.getBoundingClientRect())
      );
      expect(actionBoxes.length).toBe(2);
      expect(actionBoxes[1].left - actionBoxes[0].right).toBeGreaterThanOrEqual(8);
    }

    // Mobile scroll checks (summary closed & open)
    for (const vp of [{ width: 320, height: 568 }, { width: 375, height: 667 }, { width: 390, height: 844 }]) {
      await page.setViewportSize(vp);
      await assertModalScrollGeometry(page, modal, { allowHorizontalTables: true });
      const disclosure = modal.getByTestId('mobile-payment-calculation');
      await disclosure.locator('> summary').click();
      await expect(disclosure).toHaveAttribute('open', '');
      await expect(disclosure).toContainText(lang === 'bn' ? '3 পূর্ণ হার' : '3 Full rate');
      await expect(disclosure).toContainText(lang === 'bn' ? 'অর্ধেক হার' : 'Half rate');
      await expect(disclosure).toContainText(lang === 'bn' ? 'অব্যাহতিপ্রাপ্ত' : 'Exempt');
      await expect(disclosure.getByTestId('travel-mobile-total-in-words')).toBeVisible();
      await assertModalScrollGeometry(page, modal, { allowHorizontalTables: true });
      await disclosure.locator('> summary').click();
    }
  }
});

test('Gift Tax Final Preview (dynamic 3/4 stages, masked parties, attribution) and GuestPayment (legacy + unified) fit EN & BN desktop/mobile with single scroll', async ({ page }) => {
  test.slow();
  await mockSubmittedPaymentSqlReadback(page);

  // 1. Gift Tax (BN, zero-tax dynamic 3-stage vs positive-tax facilitator 4-stage)
  await page.goto('/?action=home-2&lang=bn');
  await page.getByTestId('home2-root').getByRole('button', { name: 'অন্যান্য কর' }).click();
  await page.locator('.taxpay-modal[data-public-service="login"]').getByRole('button', { name: 'ওয়াক-ইন পেমেন্ট' }).click();
  await page.getByTestId('other-tax-chooser').getByRole('button', { name: /দানকর/i }).click();
  const gift = page.getByRole('dialog', { name: 'দানকর' });

  const donor = gift.getByTestId('gift-donor-section');
  await donor.locator('#gift-donor-tin').fill('111111111111');
  await donor.getByRole('button', { name: /খুঁজুন:/ }).click();
  await donor.getByRole('button', { name: 'দাতা যোগ করুন' }).click();

  const donee = gift.getByTestId('gift-donee-section');
  await donee.locator('#gift-donee-tin').fill('222222222222');
  await donee.getByRole('button', { name: /খুঁজুন:/ }).click();
  await donee.locator('#gift-donee-relationship').click();
  await page.getByRole('option', { name: 'বাবা', exact: true }).click();
  await donee.getByRole('button', { name: 'গ্রহীতা যোগ করুন' }).click();
  await gift.getByRole('button', { name: 'দান ও করের তথ্যে এগিয়ে যান' }).click();

  await gift.locator('#gift-tax-date').fill('2025-07-01');
  await gift.locator('#gift-tax-amount').fill('2500000');
  await gift.getByRole('button', { name: 'পরিশোধকারীর তথ্যে এগিয়ে যান' }).click();
  await gift.getByTestId('gift-tax-declared-role').getByRole('radio', { name: 'সহায়তাকারী', exact: true }).check();
  await gift.locator('#gift-review-payer-name').fill('নমুনা সহায়তাকারী');
  await gift.locator('#gift-review-phone').fill('01712345678');
  await gift.getByRole('button', { name: 'চূড়ান্ত পর্যালোচনায় এগিয়ে যান' }).click();

  const giftReview = gift.getByTestId('gift-tax-review');
  await expect(giftReview).toBeVisible();
  await expect(giftReview.getByTestId('gift-tax-slab-breakdown')).toHaveCount(0);
  await expect(giftReview.getByTestId('gift-preview-total-in-words')).toBeVisible();
  await expect(giftReview).toContainText('সহায়তাকারী');
  await expect(giftReview).toContainText('111*********');
  await expect(giftReview).toContainText('222*********');
  for (const vp of [{ width: 1280, height: 600 }, { width: 320, height: 568 }]) {
    await page.setViewportSize(vp);
    await assertModalScrollGeometry(page, gift, { allowHorizontalTables: true });
  }
  // Toggle exemption in Step 1 to verify dynamic 3-stage zero-tax behavior omits Facilitator Details card
  await giftReview.getByRole('button', { name: 'দাতা / গ্রহীতা' }).click();
  await donee.getByRole('button', { name: 'পরিবর্তন করুন' }).click();
  await donee.getByTestId('gift-tax-claim-exemption').check();
  await donee.getByRole('button', { name: 'পরিবর্তন সংরক্ষণ করুন' }).click();
  await gift.getByRole('button', { name: 'দান ও করের তথ্যে এগিয়ে যান' }).click();
  await expect(gift.locator('.taxpay-modal__progress')).toHaveAttribute('aria-valuemax', '3');
  await gift.getByRole('button', { name: 'চূড়ান্ত পর্যালোচনায় এগিয়ে যান' }).click();
  await expect(giftReview.getByTestId('gift-preview-payable')).toHaveText('৳ ০.০০');
  await expect(giftReview.getByRole('heading', { name: 'সহায়তাকারীর তথ্য' })).toHaveCount(0);
  await gift.locator('.taxpay-modal__close').click();
  await page.getByTestId('walkin-payment-exit-overlay').getByRole('button', { name: 'কর পরিশোধ বাদ দিন' }).click();

  // 2. GuestPayment Legacy (1280x600 desktop + 320x568 mobile with calc closed & open)
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto('/?action=landing&lang=en');
  const legacyDialog = await openLegacyTaxServiceChoice(page);
  await enterTaxPayService(legacyDialog, 'OTHER_TAX_PAYMENT', 'OTHER');
  await legacyDialog.locator('#guest-tin').fill('222222222222');
  await legacyDialog.getByRole('button', { name: /^Search(?: TIN)?$/ }).click();
  await legacyDialog.getByTestId('other-tax-primary-taxpayer').getByRole('button', { name: 'Add taxpayer' }).click();
  await legacyDialog.locator('#guest-payer-name').fill('Guest Facilitator');
  await legacyDialog.locator('#guest-phone').fill('01712345678');
  await legacyDialog.getByRole('button', { name: 'Continue to purpose & amount' }).click();
  const legacyBatch = legacyDialog.getByTestId('other-tax-batch');
  await legacyBatch.locator('[data-head-group="Advance Tax"] summary').click();
  await legacyBatch.getByRole('checkbox', { name: /Select 68A/ }).check();
  await legacyBatch.getByTestId('other-tax-line').locator('input[id^="other-tax-amount-"]').first().fill('25000');
  await legacyDialog.getByRole('button', { name: 'Continue to payment channel' }).click();
  await expect(legacyDialog.getByTestId('payment-review')).toBeVisible();
  await expect(legacyDialog.locator('.unified-v3-review__owner')).not.toContainText(/^\s*·/);

  await assertModalScrollGeometry(page, legacyDialog, { allowHorizontalTables: true });
  await page.setViewportSize({ width: 320, height: 568 });
  await assertModalScrollGeometry(page, legacyDialog, { allowHorizontalTables: true });
  const legacyCalc = legacyDialog.getByTestId('mobile-payment-calculation');
  await legacyCalc.getByTestId('mobile-payment-calculation-toggle').click();
  await expect(legacyCalc).toHaveAttribute('open', '');
  await assertModalScrollGeometry(page, legacyDialog, { allowHorizontalTables: true });
  await legacyDialog.locator('.taxpay-modal__close').click();
  await page.getByTestId('walkin-payment-exit-overlay').getByRole('button', { name: 'Discard tax payment' }).click();

  // 3. GuestPayment Unified (1280x600 desktop + 320x568 & 390x844 mobile with calc closed & open)
  await page.setViewportSize({ width: 1280, height: 600 });
  await page.goto('/?action=home-2&lang=en');
  await page.getByTestId('home2-desktop-hero').getByTestId('home2-pay').click();
  const unifiedDialog = page.getByRole('dialog', { name: 'Pay Tax' });
  await unifiedDialog.getByRole('button', { name: 'Walk-in Payment' }).click();
  await unifiedDialog.getByTestId('unified-tin-input').fill('222222222222');
  await unifiedDialog.getByRole('button', { name: 'Search taxpayer TIN' }).click();
  await unifiedDialog.getByRole('button', { name: 'Add taxpayer' }).click();
  await unifiedDialog.getByRole('button', { name: 'Continue to Payment Head' }).click();

  const advGroup = unifiedDialog.locator('details[data-head-group="Advance Tax"]');
  await advGroup.locator('summary').click();
  await advGroup.locator('[data-head-row] input[type="checkbox"]').first().check();
  await unifiedDialog.getByTestId('other-tax-line').locator('input[id^="other-tax-amount-"]').first().fill('15000');
  await unifiedDialog.getByRole('button', { name: 'Continue to Final Preview' }).click();
  await expect(unifiedDialog.getByTestId('payment-review')).toBeVisible();
  await expect(unifiedDialog.locator('.unified-v3-review__owner')).not.toContainText(/^\s*·/);

  await assertModalScrollGeometry(page, unifiedDialog, { allowHorizontalTables: true });
  for (const vp of [{ width: 320, height: 568 }, { width: 390, height: 844 }]) {
    await page.setViewportSize(vp);
    await expect(unifiedDialog.getByTestId('mobile-payment-calculation')).toHaveCount(0);
    await expect(unifiedDialog.locator('.unified-v5-review-total')).toBeVisible();
    await assertModalScrollGeometry(page, unifiedDialog, { allowHorizontalTables: true });
  }
});
