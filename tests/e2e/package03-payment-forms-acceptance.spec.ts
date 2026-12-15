import {sampleTinForUserNumber} from '../../src/data/sampleTinSuggestions';
function testLoginTin(id:string):string {
  const n=/^user(\d+)$/.exec(id);
  const tin=n?sampleTinForUserNumber(Number(n[1])):null;
  if(!tin)throw new Error('Unknown synthetic login fixture: '+id);
  return tin;
}
import { expect, test, type Page } from '@playwright/test';
import { mockSubmittedPaymentSqlReadback } from './mock-submitted-payment-readback';
import { enterTaxPayService, openLegacyTaxServiceChoice } from './pay-tax-entry-helper';

async function openSignedInUnifiedOtherTax(
  page: Page,
  options: {
    language?: 'en' | 'bn';
    failFirstHistory?: boolean;
    frequentRows?: Array<{ headId: number; economicCode: string; createdAt: string; category?: string }>;
  },
) {
  const language = options.language ?? 'en';
  const bn = language === 'bn';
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
      data = { language, selectedListId: null, paymentSessionId: '00000000-0000-4000-8000-000000000099', profileId: 'user1', capability: 'A'.repeat(43) };
    } else if (body.action === 'demo-settings') {
      data = { language, selectedListId: null, paymentSessionId: '00000000-0000-4000-8000-000000000099' };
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

  await page.goto('/?action=taxpayer_login&lang=en');
  const login = page.getByRole('dialog', { name: 'Login to your sohojkor account' });
  await login.getByLabel('TIN',{exact:true}).fill(testLoginTin('user1'));
  await login.getByLabel('Password', { exact: true }).fill('user1');
  await login.getByRole('button', { name: 'Login' }).click();
  await expect(login).toHaveCount(0);

  await page.goto(`/?action=taxpayer_home&lang=${language}`);
  // Use the current visible desktop rail or mobile dock. Their Bengali
  // menu names differ, so scope the menu to the actual trigger's surface.
  const rail = page.locator('.taxpayer-reference-rail');
  const desktop = (page.viewportSize()?.width ?? 1280) > 900;
  const pay = desktop
    ? rail.getByRole('button',{name:bn?'কর পরিশোধের মেনু':'Pay tax menu',exact:true})
    : page.locator('[data-mobile-dock-pay="true"]');
  await expect(pay).toBeVisible();
  await pay.click();
  const menu = desktop
    ? rail.getByRole('menu',{name:bn?'কর পরিশোধের বিকল্প':'Payment options',exact:true})
    : page.getByRole('menu',{name:bn?'পরিশোধের ধরন':'Payment options',exact:true});
  await expect(menu).toBeVisible();
  await menu.getByRole('menuitem',{name:bn?'আয়কর পরিশোধ করুন':'Pay income tax',exact:true}).click();
  const dialog = page.getByRole('dialog', { name: bn ? 'কর পরিশোধ' : 'Pay Tax' });
  await dialog.getByRole('button', { name: bn ? 'নতুন কর পরিশোধ শুরু করুন' : 'Start new Tax payment' }).click();
  await dialog.getByTestId('unified-account-own').getByRole('checkbox').check();
  await dialog.getByRole('button', { name: bn ? 'পেমেন্ট খাতে এগিয়ে যান' : 'Continue to Payment Head' }).click();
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
  // PH-01: Never expose a duplicate native title attribute on frequent head cards or ancestors.
  const nativeTitles=await buttons.evaluateAll(nodes=>nodes.map(n=>({
    self:n.getAttribute('title'),
    ancestor:Boolean(n.closest('[title]')),
  })));
  expect(nativeTitles.every(item=>item.self===null&&!item.ancestor)).toBe(true);
  const ariaFull=(await long.getAttribute('aria-label'))??'';
  const full=ariaFull.split(/\s+·\s+(?:Last|শেষ):/)[0].trim();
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

  // PH-01: Sustained hover renders exactly one black tooltip with full text and updates across cards.
  await buttons.first().hover();
  const tooltip=section.getByRole('tooltip');
  await expect(tooltip).toHaveCount(1);
  await expect(tooltip).toBeVisible();
  const tooltipStyle=await tooltip.evaluate(el=>{
    const cs=getComputedStyle(el);
    const rect=el.getBoundingClientRect();
    return {
      bg:cs.backgroundColor,
      color:cs.color,
      height:rect.height,
      width:rect.width,
    };
  });
  expect(tooltipStyle.bg).toBe('rgb(17, 24, 39)');
  expect(tooltipStyle.color).toBe('rgb(255, 255, 255)');
  expect(tooltipStyle.height).toBeGreaterThan(20);
  await long.hover({ position: { x: 12, y: 12 } });
  await expect(tooltip).toHaveCount(1);
  await expect(tooltip).toHaveText(full);

  // Keyboard navigation: focus first, ArrowRight, End, Home, Escape dismisses tooltip.
  await buttons.first().focus();
  await expect(tooltip).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(buttons.nth(1)).toBeFocused();
  await expect(tooltip).toHaveText(full);
  await page.keyboard.press('End');
  await expect(buttons.nth(2)).toBeFocused();
  await page.keyboard.press('Home');
  await expect(buttons.first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(tooltip).toHaveCount(0);

  // Clicking a shortcut opens and focuses the original checkbox without selecting or mutating lines.
  await buttons.first().click();
  const returnCheckbox = batch.getByTestId('unified-v5-return-checkbox');
  await expect(returnCheckbox).toBeVisible();
  await expect(returnCheckbox).not.toBeChecked();
  await expect(batch.getByTestId('other-tax-line')).toHaveCount(0);
});

test('Group 23: covers 0/1/5 frequent heads, Bengali UI, reduced motion, and 320–1440 responsive overlay arrow bounds', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Explicitly checks responsive 320 through 1440 breakpoints');
  test.setTimeout(120_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });

  // 0 eligible heads: frequent section does not render.
  const emptyRun = await openSignedInUnifiedOtherTax(page, { frequentRows: [] });
  await expect(emptyRun.dialog.getByTestId('frequent-category-section')).toHaveCount(0);

  // 1 frequent head: fits without arrows at 320px.
  const singleRun = await openSignedInUnifiedOtherTax(page, {
    frequentRows: [
      { headId: 125, economicCode: '74', createdAt: '2026-12-05T18:30:00.000Z', category: 'TAX_WITH_RETURN' },
      { headId: 125, economicCode: '74', createdAt: '2026-12-04T10:00:00.000Z', category: 'TAX_WITH_RETURN' },
    ],
  });
  const singleSection = singleRun.dialog.getByTestId('frequent-category-section');
  await expect(singleSection.locator('[data-frequent-head-id]')).toHaveCount(1);
  await expect(singleSection.getByTestId('frequent-head-previous')).toHaveCount(0);
  await expect(singleSection.getByTestId('frequent-head-next')).toHaveCount(0);

  // 5 frequent heads in Bengali with reduced-motion across all required viewports.
  const fiveRun = await openSignedInUnifiedOtherTax(page, {
    language: 'bn',
    frequentRows: [
      { headId: 125, economicCode: '74', createdAt: '2026-12-05T18:30:00.000Z', category: 'TAX_WITH_RETURN' },
      { headId: 125, economicCode: '74', createdAt: '2026-12-05T17:00:00.000Z', category: 'TAX_WITH_RETURN' },
      { headId: 122, economicCode: '68A', createdAt: '2026-12-04T10:00:00.000Z', category: 'ADVANCE_TAX' },
      { headId: 123, economicCode: '68B', createdAt: '2026-12-03T10:00:00.000Z', category: 'ADVANCE_TAX' },
      { headId: 124, economicCode: '73A', createdAt: '2026-12-02T10:00:00.000Z', category: 'OTHER_TAX_PAYMENT' },
      { headId: 120, economicCode: '63', createdAt: '2026-12-01T10:00:00.000Z', category: 'ASSESSED_DEMAND' },
    ],
  });
  const section = fiveRun.dialog.getByTestId('frequent-category-section');
  await expect(section.locator('h3')).toContainText('বেশি ব্যবহৃত');
  const cards = section.locator('[data-frequent-head-id]');
  await expect(cards).toHaveCount(5);
  await expect(cards.first()).toContainText('শেষ:');
  await expect(cards.first()).toContainText('Sec.');
  await expect(cards.first()).toContainText('74');

  const transitionDuration = await section
    .getByTestId('frequent-tax-categories')
    .evaluate(el => getComputedStyle(el).transitionDuration);
  expect(parseFloat(transitionDuration)).toBe(0);

  await cards.first().focus();
  await expect(section.getByRole('tooltip')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(cards.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(cards.first()).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(section.getByRole('tooltip')).toHaveCount(0);

  for (const width of [320, 375, 390, 430, 768, 1280, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    const widths = await cards.evaluateAll(nodes => nodes.map(n => Math.round(n.getBoundingClientRect().width)));
    const heights = await cards.evaluateAll(nodes => nodes.map(n => Math.round(n.getBoundingClientRect().height)));
    expect(new Set(widths).size, `equal card width at ${width}`).toBe(1);
    expect(new Set(heights).size, `equal card height at ${width}`).toBe(1);
    expect(heights[0]).toBe(60);
    const nextArrow = section.getByTestId('frequent-head-next');
    if (await nextArrow.isVisible()) {
      const box = await nextArrow.boundingBox();
      const vpBox = await section.getByTestId('frequent-head-viewport').boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.x + box!.width).toBeLessThanOrEqual(vpBox!.x + vpBox!.width + 1);
    }
    const pageOverflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(pageOverflow, `no page overflow at ${width}`).toBeLessThanOrEqual(2);
  }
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
