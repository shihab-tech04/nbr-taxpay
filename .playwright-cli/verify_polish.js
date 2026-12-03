async (page) => {
  const origin = 'https://nbr-taxpay-test.invalid';
  const SESS = '00000000-0000-4000-8000-000000009001';
  const hdrs = {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'GET,POST,OPTIONS',
    'access-control-allow-headers': '*',
  };

  await page.route(origin + '/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: hdrs });
    if (path === '/auth/v1/user') return route.fulfill({ status: 401, headers: hdrs, json: { message: 'No session' } });
    if (path.endsWith('/functions/v1/taxpay-guest-beneficiaries')) {
      const body = req.postDataJSON() || {};
      if (body.action === 'demo-login') return route.fulfill({ status: 200, headers: hdrs, json: { success: true, data: { profileId: 'user1', capability: 'C'.repeat(43), language: 'en', selectedListId: null, paymentSessionId: SESS } } });
      if (body.action === 'demo-registration') return route.fulfill({ status: 200, headers: hdrs, json: { success: true, data: null } });
      if (body.action === 'demo-settings') return route.fulfill({ status: 200, headers: hdrs, json: { success: true, data: { language: body.value || 'en', selectedListId: null, paymentSessionId: SESS } } });
      if (body.action === 'open') return route.fulfill({ status: 200, headers: hdrs, json: { success: true, data: { active: true } } });
      return route.fulfill({ status: 200, headers: hdrs, json: { success: true, data: [] } });
    }
    if (path.endsWith('/functions/v1/demo-story1-taxpay/profile-history')) {
      const mkTx = (id, createdAt, allocs) => ({
        transactionId: id, reference: 'REF-' + id, service: 'OTHER_TAX_PAYMENT',
        state: 'SIMULATED', simulationOnly: true, payer: 'user1', createdAt,
        totalMinor: allocs.reduce((s, a) => s + a.amountMinor, 0), allocations: allocs
      });
      const data = [
        mkTx('tx-1', '2026-08-05T10:30:00Z', [
          { recipient: 'user1', category: 'OTHER_TAX_PAYMENT', headId: 148, economicCode: 'SRO214', assessmentYear: '2026-27', amountMinor: 250000 },
          { recipient: 'user1', category: 'ADVANCE_TAX', headId: 121, economicCode: '64', assessmentYear: '2026-27', amountMinor: 450000 },
        ]),
        mkTx('tx-2', '2026-08-06T08:15:00Z', [
          { recipient: 'user1', category: 'OTHER_TAX_PAYMENT', headId: 148, economicCode: 'SRO214', assessmentYear: '2026-27', amountMinor: 200000 },
          { recipient: 'user1', category: 'ADVANCE_TAX', headId: 121, economicCode: '64', assessmentYear: '2026-27', amountMinor: 300000 },
          { recipient: 'user1', category: 'OTHER_TAX_PAYMENT', headId: 6, economicCode: '19BBBBB', assessmentYear: '2026-27', amountMinor: 120000 },
        ]),
        mkTx('tx-3', '2026-08-07T04:00:00Z', [
          { recipient: 'user1', category: 'OTHER_TAX_PAYMENT', headId: 148, economicCode: 'SRO214', assessmentYear: '2026-27', amountMinor: 180000 },
        ])
      ];
      return route.fulfill({ status: 200, headers: hdrs, json: { success: true, simulationOnly: true, data } });
    }
    if (path.includes('/functions/v1/demo-story1-taxpay/payments')) {
      return route.fulfill({ status: 200, headers: hdrs, json: { success: true, simulationOnly: true, data: { items: [], total: 0 } } });
    }
    return route.fulfill({ status: 200, headers: hdrs, json: { success: true, simulationOnly: true, data: [] } });
  });

  // 1) Sign in as user1 & check SRO214 + keyboard ArrowRight/ArrowLeft + Escape + click focus
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.goto('http://127.0.0.1:4173/?action=taxpayer_login&lang=en');
  await page.evaluate(() => localStorage.setItem('korbritto.demo-login-otp.v1:user1', 'complete'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#taxpayer-login-user-id').fill('user1');
  await page.locator('#taxpayer-login-password').fill('user1');
  await page.getByTestId('taxpayer-login-submit').click();
  await page.waitForFunction(() => window.location.search.includes('action=taxpayer_home'));

  await page.getByRole('button', { name: /Pay Tax menu|Pay — select payment type/ }).click();
  await page.getByRole('menuitem', { name: 'Pay Income Tax', exact: true }).click();
  const dlg = page.getByRole('dialog', { name: 'Pay Tax' });
  const startBtn = dlg.getByRole('button', { name: /Start new Tax payment/ });
  const contBtn = dlg.getByRole('button', { name: /Continue to Payment Head/ });
  await startBtn.or(contBtn).first().waitFor({ state: 'visible' });
  if (await startBtn.isVisible().catch(() => false)) await startBtn.click();
  const ownBox = dlg.getByTestId('unified-account-own').getByRole('checkbox');
  await ownBox.waitFor({ state: 'visible' });
  if (!(await ownBox.isChecked())) await ownBox.check();
  await contBtn.click();

  const freq = dlg.getByTestId('frequent-tax-categories');
  await freq.waitFor({ state: 'visible' });
  const sroBtn = freq.locator('button[data-frequent-head-id="148"]');
  const sroText = await sroBtn.locator('.other-tax-frequent-head__code').innerText();
  await sroBtn.focus();
  await page.waitForTimeout(150);
  const tooltipOnFocus = await dlg.getByTestId('frequent-category-section').locator('[role="tooltip"]').textContent().catch(() => null);
  await page.screenshot({ path: '.playwright-cli/c4-frequent-sro-1280.png' });
  await page.keyboard.press('ArrowRight');
  const arrowRightId = await page.evaluate(() => document.activeElement?.getAttribute('data-frequent-head-id'));
  await page.keyboard.press('ArrowLeft');
  const arrowLeftId = await page.evaluate(() => document.activeElement?.getAttribute('data-frequent-head-id'));
  await page.keyboard.press('Escape');
  const tooltipAfterEscape = await dlg.getByTestId('frequent-category-section').locator('[role="tooltip"]').count();
  await sroBtn.click();
  const focusAfterClick = await page.evaluate(() => {
    const a = document.activeElement;
    return { tag: a?.tagName, type: a?.getAttribute('type'), checked: a?.checked, ariaLabel: a?.getAttribute('aria-label') };
  });

  // 2) Signed-in Gift Tax unavailable facilitator binding -> warning box + disabled button
  await page.goto('http://127.0.0.1:4173/?action=taxpayer_home&lang=en');
  await page.getByRole('button', { name: /Pay Tax menu|Pay — select payment type/ }).click();
  await page.getByRole('menuitem', { name: 'Gift Tax', exact: true }).click();
  const giftDlg = page.getByRole('dialog', { name: 'Gift tax' });
  const donorSec = giftDlg.getByTestId('gift-donor-section');
  const changeDonorBtn = donorSec.getByRole('button', { name: 'Change', exact: true });
  await donorSec.locator('#gift-donor-tin').or(changeDonorBtn).first().waitFor({ state: 'visible' });
  if (await changeDonorBtn.isVisible().catch(() => false)) await changeDonorBtn.click();
  await donorSec.locator('#gift-donor-tin').fill('333333333333');
  await donorSec.getByRole('button', { name: /Search Donor/i }).click();
  await donorSec.getByRole('button', { name: /Add Donor/i }).click();
  const doneeSec = giftDlg.getByTestId('gift-donee-section');
  await doneeSec.locator('#gift-donee-tin').fill('222222222222');
  await doneeSec.getByRole('button', { name: /Search Donee/i }).click();
  await doneeSec.locator('#gift-donee-relationship').click();
  await page.getByRole('option', { name: 'Others — specify', exact: true }).click();
  await doneeSec.locator('#gift-donee-other').fill('Friend');
  await doneeSec.getByRole('button', { name: /Add Donee/i }).click();
  await giftDlg.getByRole('button', { name: /Continue to Gift/i }).click();
  await giftDlg.locator('#gift-tax-date').fill('2026-08-01');
  await giftDlg.locator('#gift-tax-amount').fill('2500000');
  await giftDlg.getByRole('button', { name: /Continue to Payer Details/i }).click();
  await giftDlg.getByRole('radio', { name: 'Facilitator', exact: true }).check();
  await page.waitForTimeout(300);
  await page.screenshot({ path: '.playwright-cli/c4-gift-facilitator-unavail-1280.png' });
  const giftStep5Checks = {
    noticeVisible: await giftDlg.getByTestId('gift-facilitator-binding-notice').isVisible(),
    manualNameCount: await giftDlg.locator('#gift-review-payer-name').count(),
    continueDisabled: await giftDlg.getByRole('button', { name: 'Continue to Final Preview', exact: true }).isDisabled()
  };

  // 3) Check BN 320px Gift Preview + Remarks + Travel Preview
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.goto('http://127.0.0.1:4173/?action=taxpayer_home');
  const langBtn = page.getByRole('button', { name: /Language.*বাংলা/ });
  await langBtn.waitFor({ state: 'visible' });
  await langBtn.click();
  await page.getByRole('button', { name: /কর পরিশোধের মেনু|কর পরিশোধের ধরন নির্বাচন/ }).waitFor({ state: 'visible' });
  await page.getByRole('button', { name: /কর পরিশোধের মেনু|কর পরিশোধের ধরন নির্বাচন/ }).click();
  await page.getByRole('menuitem', { name: 'দানকর', exact: true }).click();
  const bnGift = page.getByRole('dialog', { name: 'দানকর' });
  const bnDonorSec = bnGift.getByTestId('gift-donor-section');
  await bnDonorSec.locator('#gift-donor-tin').or(bnDonorSec.getByTestId('gift-confirmed-donor')).first().waitFor({ state: 'visible' });
  if (!(await bnDonorSec.getByTestId('gift-confirmed-donor').isVisible().catch(() => false))) {
    await bnDonorSec.locator('#gift-donor-tin').fill('111111111111');
    await bnDonorSec.getByRole('button', { name: /দাতার তথ্য/ }).click();
    await bnDonorSec.getByRole('button', { name: /দাতা যোগ করুন/ }).click();
  }
  const bnDoneeSec = bnGift.getByTestId('gift-donee-section');
  await bnDoneeSec.locator('#gift-donee-tin').fill('222222222222');
  await bnDoneeSec.getByRole('button', { name: /গ্রহীতার তথ্য/ }).click();
  await bnDoneeSec.locator('#gift-donee-relationship').click();
  await page.getByRole('option', { name: 'অন্যান্য — লিখুন', exact: true }).click();
  await bnDoneeSec.locator('#gift-donee-other').fill('বন্ধু');
  await bnDoneeSec.getByRole('button', { name: /গ্রহীতা যোগ করুন/ }).click();
  await bnGift.getByRole('button', { name: /দান ও করের তথ্যে/ }).click();
  await bnGift.locator('#gift-tax-date').fill('2026-08-01');
  await bnGift.locator('#gift-tax-amount').fill('2500000');
  await bnGift.getByRole('button', { name: /পরিশোধকারীর তথ্যে/ }).click();
  await bnGift.locator('#gift-review-phone').fill('01712345678');
  await bnGift.locator('#gift-tax-final-remarks').fill('নমুনা মন্তব্য');
  await page.setViewportSize({ width: 320, height: 680 });
  await bnGift.locator('#gift-tax-final-remarks').scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  await page.screenshot({ path: '.playwright-cli/c4-remarks-bn-320.png' });
  const bnRemarksOverflow = await page.evaluate(() => ({ docScrollW: document.documentElement.scrollWidth, winW: window.innerWidth }));
  await bnGift.getByRole('button', { name: /চূড়ান্ত পর্যালোচনায়/ }).click();
  await bnGift.getByTestId('gift-tax-review').waitFor({ state: 'visible' });
  await page.waitForTimeout(300);
  await page.screenshot({ path: '.playwright-cli/c4-gift-preview-bn-320.png' });
  const bnGiftPreviewOverflow = await page.evaluate(() => {
    const tbl = document.querySelector('.gift-tax-parties-table');
    return {
      docScrollW: document.documentElement.scrollWidth, winW: window.innerWidth,
      tblScrollW: tbl?.scrollWidth, tblClientW: tbl?.clientWidth
    };
  });

  // Travel Tax BN 320px
  await page.setViewportSize({ width: 1280, height: 850 });
  await page.goto('http://127.0.0.1:4173/?action=taxpayer_home');
  await page.getByRole('button', { name: /কর পরিশোধের মেনু|কর পরিশোধের ধরন নির্বাচন/ }).click();
  await page.getByRole('menuitem', { name: 'ভ্রমণ কর', exact: true }).click();
  const bnTravel = page.getByRole('dialog');
  const startTravel = bnTravel.getByRole('button', { name: /নতুন ভ্রমণ|Start new Travel/ });
  if (await startTravel.isVisible().catch(() => false)) await startTravel.click();
  const passportInp = bnTravel.locator('input[id^="travel-passport-"]').first();
  await passportInp.waitFor({ state: 'visible' });
  await passportInp.fill('TEST123456');
  await bnTravel.locator('button[id^="travel-lookup-"]').first().click();
  const confirmPassengerBtn = bnTravel.locator('.travel-flow__confirm-passenger').first();
  await confirmPassengerBtn.waitFor({ state: 'visible' });
  await confirmPassengerBtn.click();
  await bnTravel.getByRole('button', { name: /ভ্রমণের তথ্য দিতে এগিয়ে যান/ }).click();
  await bnTravel.locator('#travel-port').waitFor({ state: 'visible' });
  await bnTravel.locator('#travel-port').selectOption('Benapole');
  await bnTravel.locator('#travel-destination').fill('India');
  await bnTravel.locator('#travel-departure-date').fill('2026-12-20');
  await bnTravel.getByRole('button', { name: /পেমেন্ট পর্যালোচনায় যান/ }).click();
  await bnTravel.locator('.travel-flow__review--unified').waitFor({ state: 'visible' });
  await page.setViewportSize({ width: 320, height: 680 });
  await page.waitForTimeout(300);
  await page.screenshot({ path: '.playwright-cli/c4-travel-preview-bn-320.png' });
  const bnTravelOverflow = await page.evaluate(() => {
    const t1 = document.querySelector('.travel-flow__review--unified');
    const t2 = document.querySelector('.travel-flow__passenger-table');
    return {
      docScrollW: document.documentElement.scrollWidth, winW: window.innerWidth,
      t1ScrollW: t1?.scrollWidth, t1ClientW: t1?.clientWidth,
      t2ScrollW: t2?.scrollWidth, t2ClientW: t2?.clientWidth
    };
  });

  const out = {
    sroText, tooltipOnFocus, arrowRightId, arrowLeftId, tooltipAfterEscape, focusAfterClick,
    giftStep5Checks, bnRemarksOverflow, bnGiftPreviewOverflow, bnTravelOverflow
  };
  await page.evaluate(s => { window.name = s; }, JSON.stringify(out));
  return out;
}
