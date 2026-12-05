import { expect, test, type Page } from '@playwright/test';
import { mockSubmittedPaymentSqlReadback } from './mock-submitted-payment-readback';
import { enterTaxPayService, openLegacyTaxServiceChoice } from './pay-tax-entry-helper';

async function openSignedInUnifiedOtherTax(
  page: Page,
  options: { failFirstHistory?: boolean; frequentRows?: Array<{ headId: number; economicCode: string; createdAt: string; category?: string }> },
) {
  let historyCalls = 0;
  await page.route('**/functions/v1/demo-story1-taxpay/profile-history?**', route => {
    historyCalls += 1;
    if (options.failFirstHistory && historyCalls === 1) {
      return route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ success: false, error: 'TEMPORARILY_UNAVAILABLE' }),
      });
    }
    const rows = (options.frequentRows ?? []).map((item, index) => ({
      id: `SIM-FREQ-${index + 1}`,
      transactionId: `00000000-0000-4000-8000-00000000010${index + 1}`,
      payer: 'user1',
      state: 'SIMULATED',
      createdAt: item.createdAt,
      simulationOnly: true,
      totalMinor: 10000,
      reviewStatus: 'MIRRORED_TO_OFFICE',
      events: [],
      allocations: [{
        id: `freq-line-${index + 1}`,
        lineNo: 1,
        beneficiary: 'user1',
        category: item.category ?? 'ADVANCE_TAX',
        assessmentYear: '2026-27',
        amountMinor: 10000,
        headId: item.headId,
        economicCode: item.economicCode,
      }],
    }));
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, simulationOnly: true, data: rows }),
    });
  });

  const list = { id: '00000000-0000-4000-8000-000000000001', name: 'Family', created_at: '2026-01-01T00:00:00Z' };
  const people = [
    { id: '00000000-0000-4000-8000-000000000002', list_id: list.id, tin: '222222222222', display_name: 'Saved Taxpayer Two', tag: 'friends_family', relationship: 'father', created_at: list.created_at, updated_at: list.created_at },
  ];
  await page.route('**/functions/v1/demo-story1-taxpay/authorizations?actor=user1', route => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ success: true, data: [], simulationOnly: true }),
  }));
  await page.route('**/functions/v1/taxpay-guest-beneficiaries', async route => {
    const body = route.request().postDataJSON() as { action?: string };
    let data: unknown = [];
    if (body.action === 'demo-login') {
      data = { language: 'en', selectedListId: null, paymentSessionId: '00000000-0000-4000-8000-000000000099', profileId: 'user1', capability: 'A'.repeat(43) };
    } else if (body.action === 'demo-settings') {
      data = { language: 'en', selectedListId: null, paymentSessionId: '00000000-0000-4000-8000-000000000099' };
    } else if (body.action === 'open') {
      data = { active: true };
    } else if (body.action === 'lists') {
      data = [list];
    } else if (body.action === 'people') {
      data = people;
    } else if (body.action === 'payment-draft-list') {
      data = [];
    } else if (body.action === 'demo-registration') {
      data = {
        accountId: 'user1',
        tin: '123456789012',
        revision: 1,
        updatedAt: '2026-01-01T00:00:00Z',
        profile: { source: 'REVIEWED_CERTIFICATE', sourceUpdatedAt: '2026-01-01T00:00:00Z', tin: '123456789012', emailAddress: 'facilitator@example.invalid' },
      };
    }
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) });
  });

  await page.goto('/?action=taxpayer_login');
  const login = page.getByRole('dialog', { name: 'Login to your sohojkor account' });
  await login.getByRole('textbox', { name: 'User ID' }).fill('user1');
  await login.getByLabel('Password', { exact: true }).fill('user1');
  await login.getByRole('button', { name: 'Login' }).click();
  await expect(login).toHaveCount(0);

  await page.goto('/?action=taxpayer_home');
  const pay = page.getByRole('button', { name: 'Pay — select payment type' });
  const viewport = page.viewportSize();
  if (viewport && viewport.width > 900 && !(await pay.isVisible())) {
    await page.setViewportSize({ width: 900, height: viewport.height });
  }
  await pay.click();
  await page.getByRole('menu', { name: 'Payment options' }).getByRole('menuitem', { name: 'Pay Income Tax', exact: true }).click();
  if (viewport) await page.setViewportSize(viewport);
  const dialog = page.getByRole('dialog', { name: 'Pay Tax' });
  await dialog.getByRole('button', { name: 'Start new Tax payment' }).click();
  await dialog.getByTestId('unified-account-own').getByRole('checkbox').check();
  await dialog.getByRole('button', { name: 'Continue to Payment Head' }).click();
  return { dialog, getHistoryCalls: () => historyCalls };
}

test('Group 22 & Group 24: removes obsolete notice inputs, enforces 450-char remarks with round-trip, and formats section vs economic codes cleanly', async ({ page }) => {
  await mockSubmittedPaymentSqlReadback(page);
  await page.route('**/functions/v1/demo-story1-taxpay/payments', async route => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, id: '44444444-4444-4444-8444-444444444444', status: 'SIMULATED_SUCCESS', mirrored: true, simulationOnly: true }),
    });
  });

  await page.goto('/?action=landing');
  await openLegacyTaxServiceChoice(page);
  const dialog = page.getByRole('dialog', { name: 'Pay Tax' });
  await enterTaxPayService(dialog, 'OTHER_TAX_PAYMENT', 'SELF');

  // Group 22.01: no obsolete NBR Notice / Payment Reference input anywhere on Step 1.
  await expect(dialog.locator('#guest-notice-ref')).toHaveCount(0);
  await expect(dialog.getByLabel(/NBR Notice/i)).toHaveCount(0);

  await dialog.locator('#guest-tin').fill('123456789012');
  await dialog.locator('#guest-phone').fill('01712345678');
  await dialog.getByRole('button', { name: 'Continue to purpose & amount' }).click();

  const batch = dialog.getByTestId('other-tax-batch');
  // Group 23.05: signed-out walk-in never shows Frequently Used heads.
  await expect(batch.getByTestId('frequent-category-section')).toHaveCount(0);
  await expect(batch.getByTestId('frequent-category-unavailable')).toHaveCount(0);

  // Group 24: head catalogue renders Sec. prefix for source sections and never prefixes SRO/artifacts.
  await batch.locator('[data-head-group="Advance Tax"] summary').click();
  await expect(batch.locator('[data-head-row]')).toContainText(['Sec. 68A']);
  await batch.getByRole('checkbox', { name: /Select 68A/ }).check();
  await batch.getByTestId('other-tax-line').locator('input[id^="other-tax-amount-"]').fill('1500');

  // Group 22.03–22.04: PaymentRemarksField live counter, 449/450/451 clamping, single inline notice.
  const remarks = dialog.locator('#guest-payment-remarks');
  await expect(remarks).toBeVisible();
  await expect(dialog.getByTestId('payment-remarks-counter')).toHaveText('0/450');

  const valid449 = 'A'.repeat(449);
  await remarks.fill(valid449);
  await expect(dialog.getByTestId('payment-remarks-counter')).toHaveText('449/450');

  const over451 = 'ক'.repeat(451);
  await remarks.fill(over451);
  await expect(remarks).toHaveValue('ক'.repeat(450));
  await expect(dialog.getByTestId('payment-remarks-counter')).toHaveText('450/450');
  await expect(dialog.getByTestId('payment-remarks-validation')).toContainText('450');

  const finalNote = 'Invoice INV-2026-09 · বাংলা মন্তব্য';
  await remarks.fill(finalNote);
  await expect(dialog.getByTestId('payment-remarks-validation')).toHaveCount(0);

  await dialog.getByRole('button', { name: 'Continue to payment channel' }).click();
  // Group 22.07 & Group 24.06: Final review shows Sec. 68A and exact remarks.
  await expect(dialog.getByTestId('payment-review')).toContainText('Sec. 68A');
  await expect(dialog.getByTestId('payment-review-remarks')).toContainText(finalNote);

  await dialog.getByRole('button', { name: 'Pay online' }).click();
  await dialog.getByRole('button', { name: 'Mobile banking' }).click();
  await dialog.getByRole('radio', { name: 'bKash' }).check();
  await dialog.locator('.payment-review__ack input[type="checkbox"]').check();
  await dialog.getByRole('button', { name: /Pay ৳ 1,500/ }).click();
  await expect(dialog.getByRole('heading', { name: 'Payment record saved' })).toBeVisible({ timeout: 12000 });
  await dialog.getByRole('button', { name: 'Payment certificate' }).click();
  await expect(dialog.getByTestId('receipt-payment-remarks')).toContainText(finalNote);
});

test('Group 23: frequently used payment heads retry from unavailable state, navigate by keyboard/Escape, format Asia/Dhaka date, and never auto-select', async ({ page }) => {
  const { dialog, getHistoryCalls } = await openSignedInUnifiedOtherTax(page, {
    failFirstHistory: true,
    frequentRows: [
      { headId: 125, economicCode: '74', createdAt: '2026-12-05T18:30:00.000Z', category: 'TAX_WITH_RETURN' },
      { headId: 125, economicCode: '74', createdAt: '2026-12-04T10:00:00.000Z', category: 'TAX_WITH_RETURN' },
      { headId: 122, economicCode: '68A', createdAt: '2026-12-03T10:00:00.000Z', category: 'ADVANCE_TAX' },
      { headId: 123, economicCode: '68B', createdAt: '2026-12-02T10:00:00.000Z', category: 'ADVANCE_TAX' },
    ],
  });

  const batch = dialog.getByTestId('other-tax-batch');
  // Unavailable state displays status and Retry control without blocking payment entry.
  const unavailable = batch.getByTestId('frequent-category-unavailable');
  await expect(unavailable).toBeVisible();
  const retryBtn = unavailable.getByTestId('frequent-category-retry');
  await expect(retryBtn).toBeVisible();
  expect(getHistoryCalls()).toBe(1);

  await retryBtn.click();
  const section = batch.getByTestId('frequent-category-section');
  await expect(section).toBeVisible();
  expect(getHistoryCalls()).toBe(2);

  const buttons = section.locator('[data-frequent-head-id]');
  await expect(buttons).toHaveCount(3);
  // 2026-12-05T18:30:00Z renders as 6 Dec in Asia/Dhaka (UTC+6).
  await expect(buttons.first()).toContainText('6 Dec');
  await expect(buttons.first()).toContainText('Sec.');
  await expect(buttons.first()).toContainText('74');

  // The new arrow-only carousel retains all exact-head cards in the DOM.
  // At 320px, overlay controls move a clipped track without native scroll.
  const originalViewport=page.viewportSize()!;
  await page.setViewportSize({width:320,height:720});
  const viewport=section.getByTestId('frequent-head-viewport');
  const track=section.getByTestId('frequent-tax-categories');
  const previous=section.getByTestId('frequent-head-previous');
  const next=section.getByTestId('frequent-head-next');
  await expect(next).toBeVisible();
  await expect(previous).toHaveCount(0);
  const cardWidths=await buttons.evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().width));
  const cardHeights=await buttons.evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().height));
  expect(new Set(cardWidths).size).toBe(1);
  expect(new Set(cardHeights).size).toBe(1);
  const long=buttons.nth(1);
  const full=await long.getAttribute('title');
  expect(full).toBeTruthy();
  const shortLabel=await long.getByTestId('frequent-head-label').textContent();
  expect(shortLabel).toMatch(/…$/);
  expect(shortLabel).not.toBe(full);
  await expect.poll(()=>viewport.evaluate(el=>getComputedStyle(el).overflowX)).toBe('clip');
  const before=await viewport.boundingBox();
  const arrow=await next.boundingBox();
  expect(before&&arrow).toBeTruthy();
  expect(arrow!.x).toBeGreaterThanOrEqual(before!.x);
  expect(arrow!.x+arrow!.width).toBeLessThanOrEqual(before!.x+before!.width+1);
  expect(Math.abs(arrow!.y+arrow!.height/2-(before!.y+before!.height/2))).toBeLessThanOrEqual(5);
  // Manual scroll must not move the track or create horizontal scroll.
  await viewport.evaluate(el=>{el.scrollLeft=100;});
  expect(await viewport.evaluate(el=>el.scrollLeft)).toBe(0);
  await expect(track).toHaveAttribute('data-offset','0');
  await next.click();
  await expect(previous).toBeVisible();
  await expect.poll(async()=>Number(await track.getAttribute('data-offset'))).toBeGreaterThan(0);
  expect((await viewport.boundingBox())!.width).toBeCloseTo(before!.width,1);
  for(let i=0;i<5&&await next.isVisible();i++)await next.click();
  await expect(next).toHaveCount(0);
  for(let i=0;i<5&&await previous.isVisible();i++)await previous.click();
  await expect(previous).toHaveCount(0);
  await expect(track).toHaveAttribute('data-offset','0');
  await expect(batch.getByTestId('other-tax-line')).toHaveCount(0);
  await page.setViewportSize(originalViewport);

  // Keyboard navigation: focus first, ArrowRight, End, Home, Escape dismisses tooltip.
  await buttons.first().focus();
  await expect(section.getByRole('tooltip')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(buttons.nth(1)).toBeFocused();
  await expect(section.getByRole('tooltip')).toHaveText(full!);
  await page.keyboard.press('End');
  await expect(buttons.nth(2)).toBeFocused();
  await page.keyboard.press('Home');
  await expect(buttons.first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(section.getByRole('tooltip')).toHaveCount(0);

  // Clicking a shortcut opens and focuses the original checkbox without selecting or mutating lines.
  await buttons.first().click();
  const returnCheckbox = batch.getByTestId('unified-v5-return-checkbox');
  await expect(returnCheckbox).toBeVisible();
  await expect(returnCheckbox).not.toBeChecked();
  await expect(batch.getByTestId('other-tax-line')).toHaveCount(0);
});

test('Package 02 Closure (Groups 14 & 31) + Group 22: Gift Tax Donor/Donee cards display classification and remarks enforce 450-char single-alert rule', async ({ page }) => {
  await page.goto('/?action=home-2&lang=en');
  await page.getByTestId('home2-root').getByRole('button', { name: 'Other Tax' }).click();
  await page.locator('.taxpay-modal[data-public-service="login"]').getByRole('button', { name: 'Walk-in Payment' }).click();
  await page.getByTestId('other-tax-chooser').getByRole('button', { name: /Gift Tax/i }).click();
  const dialog = page.getByRole('dialog', { name: 'Gift Tax' });
  await expect(dialog).toBeVisible();

  // Search Donor TIN (User 1 Individual) and verify classification label on Donor search result card.
  await dialog.locator('#gift-donor-tin').fill('111111111111');
  await dialog.getByRole('button', { name: /Search donor information/i }).click();
  const donorResult = dialog.getByTestId('gift-donor-result');
  await expect(donorResult).toBeVisible();
  await expect(donorResult).toContainText('Individual');
  await donorResult.getByRole('button', { name: /Add donor/i }).click();

  // Search Donee TIN (User 3 Company) and verify Company classification label on Donee search result card.
  await dialog.locator('#gift-donee-tin').fill('333333333333');
  await dialog.getByRole('button', { name: /Search donee information/i }).click();
  const doneeResult = dialog.getByTestId('gift-donee-result');
  await expect(doneeResult).toBeVisible();
  await expect(doneeResult).toContainText('Company');

  // Complete Donee relationship and advance to Gift & tax information.
  await dialog.locator('#gift-donee-relationship').click();
  await page.getByRole('option', { name: 'Father', exact: true }).click();
  await dialog.getByRole('button', { name: /Add donee/i }).click();
  await dialog.getByRole('button', { name: /Continue to gift & tax information/i }).click();

  await dialog.locator('#gift-tax-date').fill('2025-01-15');
  await dialog.locator('#gift-tax-amount').fill('2500000');
  await dialog.getByRole('button', { name: /Continue to Payer Details/i }).click();

  // Step 5 (Payer details & remarks): verify PaymentRemarksField counter, clamping, and single inline notice.
  const payerStage = dialog.getByTestId('gift-tax-payer-stage');
  await expect(payerStage).toBeVisible();
  await payerStage.locator('#gift-review-phone').fill('01712345678');
  const giftRemarks = dialog.locator('#gift-tax-final-remarks');
  await expect(dialog.getByTestId('payment-remarks-counter')).toHaveText('0/450');
  await giftRemarks.fill('X'.repeat(455));
  await expect(giftRemarks).toHaveValue('X'.repeat(450));
  await expect(dialog.getByTestId('payment-remarks-counter')).toHaveText('450/450');
  await expect(dialog.getByTestId('payment-remarks-validation')).toHaveCount(1);
  await expect(dialog.getByTestId('payment-remarks-validation')).toContainText('450');
  await expect(payerStage.locator('.unified-taxpayer-workspace__error')).toHaveCount(0);

  const giftNote = 'Gift doc ref 2026-INV';
  await giftRemarks.fill(giftNote);
  await expect(dialog.getByTestId('payment-remarks-validation')).toHaveCount(0);
  await dialog.getByRole('button', { name: /Continue to final preview/i }).click();
  await expect(dialog.getByTestId('gift-tax-review')).toBeVisible();
  await expect(dialog.getByTestId('gift-tax-review')).toContainText(giftNote);
});
