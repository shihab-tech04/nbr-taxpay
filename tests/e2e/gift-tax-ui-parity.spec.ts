import {expect, test, type Page} from '@playwright/test';

async function openGiftTax(page: Page, language: 'en' | 'bn') {
  const bn = language === 'bn';
  await page.goto('/?action=landing&lang=' + language);
  await page.getByTestId('home2-root')
    .getByRole('button', {name: bn ? 'অন্যান্য কর' : 'Other Tax'}).click();
  const access = page.locator('.taxpay-modal[data-public-service="login"]');
  await expect(access).toBeVisible();
  await access.getByRole('button', {name: bn ? 'ওয়াক-ইন পেমেন্ট' : 'Walk-in Payment'}).click();
  await page.getByTestId('other-tax-chooser')
    .getByRole('button', {name: /Gift Tax|দানকর/i}).click();
  const gift = page.getByRole('dialog', {name: bn ? 'দানকর' : 'Gift Tax'});
  await expect(gift).toBeVisible();
  return gift;
}

for (const sample of [
  {language: 'en' as const, width: 1280, height: 850},
  {language: 'bn' as const, width: 375, height: 812},
  {language: 'en' as const, width: 320, height: 720},
]) {
  test('Gift Tax shared TIN input, summary and disabled controls keep approved parity ' + sample.language + ' ' + sample.width, async ({page}) => {
    await page.setViewportSize({width: sample.width, height: sample.height});
    await page.emulateMedia({reducedMotion: 'reduce'});
    const gift = await openGiftTax(page, sample.language);
    const bn = sample.language === 'bn';
    // Match the REAL approved Taxpayer workspace, not just the shell width.
    await expect(gift).toHaveAttribute('data-payment-stage', 'true');
    await expect(gift.locator('.taxpay-modal__progress')).toHaveAttribute('aria-valuenow', '1');
    await expect(gift.locator('.taxpay-modal__subtitle')).toHaveText(bn ? 'ওয়াক-ইন পেমেন্ট' : 'Walk-in payment');
    await expect(gift.getByTestId('gift-tax-entry-form')).toHaveClass(/payment-flow-embedded--unified/);
    const editor = gift.locator('.unified-taxpayer-workspace__editor');
    const rail = gift.locator('.unified-taxpayer-workspace__rail');
    await expect(editor).toHaveCount(1);
    await expect(rail).toHaveCount(0);
    await expect(gift.getByTestId('gift-tax-selected-count')).toHaveCount(0);
    await expect(gift.getByTestId('gift-tax-identity-rail')).toHaveCount(0);
    await expect(gift.locator('.unified-taxpayer-workspace__empty')).toHaveCount(0);
    await expect(gift.getByTestId('gift-donor-section').getByText(bn ? 'টিআইএন লিখে অনুসন্ধান করুন।' : 'Enter a TIN and search.')).toBeVisible();
    await expect(gift.getByTestId('gift-donor-section').getByRole('button',{name:bn ? /খুঁজুন:/ : /Search Donor/i})).toBeDisabled();
    await expect(gift.getByTestId('gift-donor-result')).toHaveCount(0);
    await expect(gift.getByTestId('gift-donee-section')).toHaveCount(0);
    await expect(gift.getByTestId('language-switcher')).toHaveCount(0);
    const bounds = await gift.evaluate(element => {
      const rect = element.getBoundingClientRect();
      const body = element.querySelector('.taxpay-modal__body')?.getBoundingClientRect();
      const footer = element.querySelector('.taxpay-modal__footer')?.getBoundingClientRect();
      const maxHeight = Number.parseFloat(getComputedStyle(element).maxHeight);
      return {
        width:rect.width,height:rect.height,top:rect.top,bottom:rect.bottom,
        viewportHeight:window.innerHeight,
        maxHeight:Number.isFinite(maxHeight)?maxHeight:window.innerHeight,
        bodyTop:body?.top??-1,bodyBottom:body?.bottom??-1,
        footerTop:footer?.top??-1,footerBottom:footer?.bottom??-1,
      };
    });
    if (sample.width > 900) {
      expect(bounds.width).toBeCloseTo(Math.min(760, sample.width - 32), 0);
      expect(bounds.height).toBeLessThanOrEqual(Math.min(sample.height * .9, 800) + 1);
      const [editorRect, bodyRect] = await Promise.all([
        editor.boundingBox(), gift.locator('.taxpay-modal__body').boundingBox(),
      ]);
      expect(editorRect && bodyRect).toBeTruthy();
      if (editorRect && bodyRect) {
        expect(editorRect.width).toBeGreaterThan(bodyRect.width - 64);
      }
    } else {
      // The shared mobile sheet is content-sized, bottom-anchored and capped by the safe viewport.
      expect(bounds.width).toBeCloseTo(sample.width, 0);
      expect(bounds.bottom).toBeCloseTo(bounds.viewportHeight, 0);
      expect(bounds.height).toBeGreaterThan(0);
      expect(bounds.height).toBeLessThanOrEqual(Math.min(bounds.viewportHeight,bounds.maxHeight)+1);
      expect(bounds.bodyTop).toBeGreaterThanOrEqual(bounds.top);
      expect(bounds.bodyTop).toBeLessThan(bounds.bodyBottom);
      expect(bounds.bodyBottom).toBeLessThanOrEqual(bounds.footerTop+1);
      expect(bounds.footerBottom).toBeCloseTo(bounds.bottom, 0);
    }

    // TinyFish suggested clicking the digit row closed Gift Tax; verify a real
    // trusted pointer interaction rather than treating browser-agent inference as proof.
    const donor = gift.getByTestId('gift-donor-section');
    const digitRow = donor.getByTestId('taxpayer-tin-digits');
    await expect(digitRow.locator(':scope > span')).toHaveCount(12);
    await digitRow.click({position: {x: 12, y: 16}});
    await expect(gift).toBeVisible();
    await expect(donor.locator('#gift-donor-tin')).toBeFocused();
    await donor.locator('#gift-donor-tin').fill('111111111111');
    const searchDonor = donor.getByRole('button', {name: bn ? /খুঁজুন:/ : /Search Donor/i});
    await expect(searchDonor).toBeEnabled();
    await searchDonor.click();
    await expect(gift.getByTestId('gift-donor-result')).toBeVisible();
    await donor.getByRole('button', {name: bn ? 'দাতা যোগ করুন' : 'Add Donor'}).click();

    const donee = gift.getByTestId('gift-donee-section');
    await donee.locator('#gift-donee-tin').fill('222222222222');
    await donee.getByRole('button', {name: bn ? /খুঁজুন:/ : /Search Donee/i}).click();
    await donee.locator('#gift-donee-relationship').click();
    await page.getByRole('option', {name: bn ? 'বাবা' : 'Father'}).click();
    await expect(donee.getByTestId('gift-tax-claim-exemption')).toBeVisible();
    const [relBox, claimBox, addBtnBox] = await Promise.all([
      donee.locator('#gift-donee-relationship').boundingBox(),
      donee.getByTestId('gift-tax-claim-exemption').boundingBox(),
      donee.getByRole('button', {name: bn ? 'গ্রহীতা যোগ করুন' : 'Add Donee'}).boundingBox(),
    ]);
    expect(relBox && claimBox && addBtnBox).toBeTruthy();
    if (relBox && claimBox && addBtnBox) {
      expect(claimBox.y).toBeGreaterThan(relBox.y);
      expect(addBtnBox.y).toBeGreaterThan(claimBox.y);
    }
    await expect(donee.getByRole('button', {name: bn ? 'গ্রহীতা যোগ করুন' : 'Add Donee'})).toBeEnabled();
    await donee.getByRole('button', {name: bn ? 'গ্রহীতা যোগ করুন' : 'Add Donee'}).click();

    await expect(gift.getByTestId('gift-confirmed-donee')).toContainText(bn ? 'বাবা' : 'Father');
    const header = gift.locator('.taxpay-modal__title');
    await expect(header).toHaveCSS('text-align', 'left');
    const continueButton = gift.getByRole('button', {name: bn ? 'দান ও করের তথ্যে এগিয়ে যান' : 'Continue to Gift & Tax Information'});
    await expect(continueButton).toBeEnabled();
    await continueButton.click();
    const details = gift.getByTestId('gift-tax-details-form');
    await expect(details).toBeVisible();
    await expect(gift.locator('.taxpay-modal__progress')).toHaveAttribute('aria-valuenow', '2');
    // Revised gift information has date, amount, derived AY and NO interactive exemption control.
    await expect(details.locator('.gift-tax-field-control')).toHaveCount(2);
    expect(await details.locator('.gift-tax-field-control').evaluateAll(fields => fields.map(field => field.id))).toEqual(['gift-tax-date', 'gift-tax-amount']);
    await expect(details.getByTestId('gift-tax-payment-summary').getByTestId('gift-details-assessment-year')).toBeVisible();
    await expect(details.locator('.gift-tax-main').getByTestId('gift-details-assessment-year')).toHaveCount(0);
    await expect(details.getByTestId('gift-tax-claim-exemption')).toHaveCount(0);
    await expect(details.locator('#gift-tax-description,#gift-tax-remarks,#gift-review-payer-name')).toHaveCount(0);
    if (sample.width > 900) {
      const detailsWidth = await gift.evaluate(el => el.getBoundingClientRect().width);
      expect(detailsWidth).toBeCloseTo(Math.min(1160, sample.width - 32), 0);
    }
    if (sample.width >= 801) {
      const left = await details.locator('.gift-tax-main').boundingBox();
      const right = await details.getByTestId('gift-tax-payment-summary').boundingBox();
      expect(left && right).toBeTruthy();
      expect(left!.width / (left!.width + right!.width)).toBeCloseTo(0.6, 1);
      expect(Math.abs(left!.x + left!.width - right!.x)).toBeLessThanOrEqual(2);
    }
    await expect(details.locator('#gift-tax-amount')).toHaveCSS('font-size', '16px');
    await expect(gift.getByTestId('gift-tax-payment-summary')).toHaveClass(/payment-form-summary/);
    await expect(gift.getByTestId('gift-tax-estimate')).toHaveAttribute('aria-live', 'polite');

    const slab=gift.getByTestId('gift-tax-slab-breakdown');
    const summary=gift.getByTestId('gift-tax-payment-summary');
    const toggle=slab.locator('summary');
    const firstSlabRate=slab.getByTestId('gift-slab-rate-5');
    const money=(v:number)=>'৳ '+new Intl.NumberFormat(bn?'bn-BD':'en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}).format(v);
    await expect(firstSlabRate).toBeHidden();
    await toggle.focus();
    await toggle.press('Enter');
    await expect(firstSlabRate).toBeVisible();
    await expect(slab.getByTestId('gift-tax-breakdown-totals')).toHaveCount(0);
    await expect(slab.getByTestId('gift-slab-gift')).toHaveCount(0);
    await expect(slab.getByTestId('gift-slab-exempt')).toHaveCount(0);
    await expect(slab.getByTestId('gift-slab-taxable')).toHaveCount(0);
    await expect(slab.getByTestId('gift-slab-total')).toHaveCount(0);
    await expect(gift.getByTestId('gift-tax-estimate')).toHaveText('—');
    await details.locator('#gift-tax-amount').fill('2500000');
    await details.locator('#gift-tax-date').fill('2025-01-15');
    await expect(gift.getByTestId('gift-tax-estimate')).toHaveText(money(272000));
    await expect(summary.getByTestId('gift-summary-gift')).toHaveText(money(2500000));
    await expect(summary.getByTestId('gift-summary-exempt')).toHaveText(money(20000));
    await expect(summary.getByTestId('gift-summary-taxable')).toHaveText(money(2480000));
    for(const [rate,base,tax] of [[5,500000,25000],[10,1000000,100000],[15,980000,147000],[20,0,0]]){
      await expect(slab.getByTestId('gift-slab-base-'+rate)).toHaveText(money(base));
      await expect(slab.getByTestId('gift-slab-tax-'+rate)).toHaveText(money(tax));
    }
    await details.locator('#gift-tax-amount').fill('20000');
    await expect(summary.getByTestId('gift-summary-taxable')).toHaveText(money(0));
    await expect(gift.getByTestId('gift-tax-estimate')).toHaveText(money(0));
    await details.locator('#gift-tax-amount').fill('4520000');
    await expect(slab.getByTestId('gift-slab-tax-20')).toHaveText(money(200000));
    await expect(gift.getByTestId('gift-tax-estimate')).toHaveText(money(625000));
    await details.locator('#gift-tax-amount').fill('2500000');
    // Verify Step 1 exemption claim carries through to Step 2 summary and withdrawal resets cleanly
    await gift.getByRole('button', {name: bn ? 'আগের দানকর স্ক্রিনে ফিরুন' : 'Back to previous Gift Tax screen'}).click();
    await donee.getByRole('button', {name: bn ? 'গ্রহীতা সম্পাদনা করুন' : 'Edit donee'}).click();
    await donee.getByTestId('gift-tax-claim-exemption').check();
    await donee.getByRole('button', {name: bn ? 'পরিবর্তন সংরক্ষণ করুন' : 'Save changes'}).click();
    await expect(donee.getByTestId('gift-withdraw-exemption')).toHaveCount(0);
    await continueButton.click();
    await toggle.click();
    await expect(slab.getByTestId('gift-tax-slab-exempt-rate')).toBeVisible();
    await expect(summary.getByTestId('gift-summary-exempt')).toHaveText(money(2500000));
    await expect(summary.getByTestId('gift-summary-taxable')).toHaveText(money(0));
    await expect(gift.getByTestId('gift-tax-estimate')).toHaveText(money(0));
    await gift.getByRole('button', {name: bn ? 'আগের দানকর স্ক্রিনে ফিরুন' : 'Back to previous Gift Tax screen'}).click();
    await donee.getByRole('button', {name: bn ? 'গ্রহীতা সম্পাদনা করুন' : 'Edit donee'}).click();
    await donee.getByTestId('gift-tax-claim-exemption').uncheck();
    await donee.getByRole('button', {name: bn ? 'পরিবর্তন সংরক্ষণ করুন' : 'Save changes'}).click();
    await continueButton.click();
    await expect(gift.getByTestId('gift-tax-estimate')).toHaveText(money(272000));
    expect(await gift.locator('.taxpay-modal__body').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
    await expect(firstSlabRate).toBeHidden();
    await gift.getByRole('button', {name: bn ? 'পরিশোধকারীর তথ্যে এগিয়ে যান' : 'Continue to Payer Details'}).click();
    await expect(gift.getByTestId('gift-tax-payer-stage')).toBeVisible();
    await expect(gift.locator('.taxpay-modal__progress')).toHaveAttribute('aria-valuenow', '3');
    if (sample.width > 900) {
      const payerWidth = await gift.evaluate(el => el.getBoundingClientRect().width);
      expect(payerWidth).toBeCloseTo(Math.min(760, sample.width - 32), 0);
    }
    await gift.locator('#gift-review-phone').fill('01712345678');
    await gift.getByRole('button', {name: bn ? 'চূড়ান্ত পর্যালোচনায় এগিয়ে যান' : 'Continue to Final Preview'}).click();
    await expect(gift.getByTestId('gift-tax-review')).toBeVisible();
    if (sample.width > 900) {
      const previewWidth = await gift.evaluate(el => el.getBoundingClientRect().width);
      expect(previewWidth).toBeCloseTo(Math.min(1160, sample.width - 32), 0);
    }
    const minTableFontPx = await gift.getByTestId('gift-tax-review').locator('table th, table td').evaluateAll(nodes =>
      Math.min(...nodes.map(node => parseFloat(getComputedStyle(node).fontSize) || 0)),
    );
    expect(minTableFontPx).toBeGreaterThanOrEqual(14);
    await expect(gift.locator('.taxpay-modal__progress')).toHaveAttribute('aria-valuenow', '4');
    await expect(gift.getByTestId('gift-tax-review').locator('input,textarea')).toHaveCount(0);
    await expect(gift.getByTestId('gift-tax-review').getByTestId('gift-tax-slab-breakdown')).toHaveCount(0);
    await expect(gift.getByTestId('gift-tax-review-complete')).toBeVisible();
    await expect(gift.getByRole('button', {name: /pay now|এখনই পরিশোধ/i})).toHaveCount(0);
    if (sample.width <= 520) {
      const rows = gift.locator('.gift-tax-approved-table tbody tr:not(.unified-v3-review__owner)');
      await expect(rows).toHaveCount(4);
      for (const row of await rows.all()) {
        const cells = row.locator('th, td');
        await expect(cells).toHaveCount(3);
        const [label, donorCell, doneeCell] = await Promise.all([0, 1, 2].map(i => cells.nth(i).boundingBox()));
        expect(label && donorCell && doneeCell, 'Gift Tax preview requires visible field, donor and donee cells').toBeTruthy();
        if (label && donorCell && doneeCell) {
          expect(label.width).toBeGreaterThanOrEqual(70);
          expect(donorCell.width).toBeGreaterThanOrEqual(70);
          expect(doneeCell.width).toBeGreaterThanOrEqual(70);
          expect(label.x + label.width).toBeLessThanOrEqual(donorCell.x + 2);
          expect(donorCell.x + donorCell.width).toBeLessThanOrEqual(doneeCell.x + 2);
          expect(Math.abs(donorCell.y - doneeCell.y)).toBeLessThanOrEqual(2);
        }
      }
    }
    const overflow = await gift.locator('.taxpay-modal__body').evaluate(element => element.scrollWidth - element.clientWidth);
    expect(overflow, 'Gift Tax modal body must not overflow at ' + sample.width + 'px').toBeLessThanOrEqual(2);
  });
}

test('Gift Tax uses the same approved payment footer action as Taxpayer Information', async ({page}) => {
  const gift = await openGiftTax(page, 'en');
  const button = gift.getByRole('button', {name: 'Continue to Gift & Tax Information'});
  await expect(button).toBeDisabled();
  await expect(button).toHaveClass(/tax-service-choice__continue/);
  await expect(button.locator('svg')).toHaveCount(1);
  // Approved v5 explicitly uses an opaque muted-blue fill for disabled primary actions.
  await expect(button).toHaveCSS('background-color', 'rgb(137, 166, 211)');
  await expect(button).toHaveCSS('opacity', '1');
  const footerRect = await gift.locator('.taxpay-modal__footer').boundingBox();
  const buttonRect = await button.boundingBox();
  expect(footerRect && buttonRect).toBeTruthy();
  if (footerRect && buttonRect) {
    expect(buttonRect.width).toBeGreaterThan(footerRect.width - 80);
  }
});

test('GT03/GT04 Gift Tax all stage widths and breakpoints enforce 760/1160 tokens, 60:40 split, zero switcher, and zero overflow', async ({page}) => {
  test.setTimeout(90_000);
  await page.emulateMedia({reducedMotion: 'reduce'});
  await page.setViewportSize({width: 1440, height: 900});
  const gift = await openGiftTax(page, 'en');

  const checkStageAtViewports = async (
    expectedDesktopWidth: number,
    options: {checkSplit?: boolean; checkFooter?: boolean} = {},
  ) => {
    const viewports = [
      {width: 1920, height: 1080},
      {width: 1280, height: 850},
      {width: 1280, height: 600},
      {width: 1024, height: 768},
      {width: 901, height: 800},
      {width: 900, height: 800},
      {width: 801, height: 800},
      {width: 800, height: 800},
      {width: 768, height: 800},
      {width: 651, height: 800},
      {width: 650, height: 800},
      {width: 649, height: 800},
      {width: 430, height: 812},
      {width: 390, height: 844},
      {width: 375, height: 812},
      {width: 360, height: 780},
      {width: 320, height: 680},
    ];
    for (const vp of viewports) {
      await page.setViewportSize(vp);
      const metrics = await gift.evaluate(el => {
        const rect = el.getBoundingClientRect();
        const body = el.querySelector('.taxpay-modal__body');
        const footer = el.querySelector('.taxpay-modal__footer');
        const main = el.querySelector('.gift-tax-main');
        const aside = el.querySelector('.gift-tax-aside');
        const langButtons = el.querySelectorAll('[data-testid="language-switcher"], .language-switcher');
        return {
          modalW: rect.width,
          modalH: rect.height,
          vh: window.innerHeight,
          docOverflow: document.documentElement.scrollWidth - window.innerWidth,
          bodyOverflow: body ? body.scrollWidth - body.clientWidth : 0,
          footerBottom: footer ? footer.getBoundingClientRect().bottom : rect.bottom,
          mainW: main ? main.getBoundingClientRect().width : 0,
          asideW: aside ? aside.getBoundingClientRect().width : 0,
          langCount: langButtons.length,
        };
      });
      expect(metrics.langCount, 'No language switcher inside Gift modal').toBe(0);
      expect(metrics.docOverflow, `Doc overflow at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(2);
      expect(metrics.bodyOverflow, `Modal body overflow at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(2);
      if (vp.width > 900) {
        const expectedCap = Math.min(vp.width - 32, vp.width - 2 * Math.min(24, Math.max(9.6, vp.width * 0.025)));
        expect(metrics.modalW, `Desktop modal width at ${vp.width}`).toBeCloseTo(Math.min(expectedDesktopWidth, expectedCap), 0);
      } else {
        expect(metrics.modalW, `Mobile modal width at ${vp.width}`).toBeCloseTo(vp.width, 0);
      }
      if (options.checkFooter !== false) {
        expect(metrics.footerBottom, `Footer reachable at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(metrics.vh + 1);
      }
      if (options.checkSplit && vp.width >= 801) {
        expect(metrics.mainW / (metrics.mainW + metrics.asideW), `60:40 ratio at ${vp.width}`).toBeCloseTo(0.6, 1);
      }
      if (options.checkSplit && vp.width <= 800) {
        expect(metrics.mainW, `Single column main width at ${vp.width}`).toBeCloseTo(metrics.asideW, 0);
      }
    }
    await page.setViewportSize({width: 1440, height: 900});
  };

  // Stage 1: 760px
  await checkStageAtViewports(760);

  const donor = gift.getByTestId('gift-donor-section');
  await donor.locator('#gift-donor-tin').fill('111111111111');
  await donor.getByRole('button', {name: /Search Donor/i}).click();
  await donor.getByRole('button', {name: 'Add Donor'}).click();
  const donee = gift.getByTestId('gift-donee-section');
  await donee.locator('#gift-donee-tin').fill('222222222222');
  await donee.getByRole('button', {name: /Search Donee/i}).click();
  await donee.locator('#gift-donee-relationship').click();
  await page.getByRole('option', {name: 'Father', exact: true}).click();
  await donee.getByRole('button', {name: 'Add Donee'}).click();
  await gift.getByRole('button', {name: 'Continue to Gift & Tax Information'}).click();

  // Stage 2: 1160px + 60:40 >= 801px, stacked <= 800px
  await checkStageAtViewports(1160, {checkSplit: true});
  await gift.locator('#gift-tax-date').fill('2025-01-15');
  await gift.locator('#gift-tax-amount').fill('2500000');
  await gift.getByRole('button', {name: 'Continue to Payer Details'}).click();

  // Stage 5 (Payer details): 760px
  await checkStageAtViewports(760);
  await gift.locator('#gift-review-phone').fill('01712345678');
  await gift.getByRole('button', {name: 'Continue to Final Preview'}).click();

  // Stage 3 Preview: 1160px
  await checkStageAtViewports(1160);
  await gift.getByRole('button', {name: 'Make Payment'}).click();

  // Stage 3 Checkout: 1160px
  await checkStageAtViewports(1160);
  await gift.getByRole('button', {name: 'Pay online'}).click();
  await gift.getByRole('button', {name: 'Mobile banking'}).click();
  await gift.getByRole('radio', {name: 'bKash'}).check();
  await gift.locator('.payment-review__ack input[type=checkbox]').check();
  await gift.getByRole('button', {name: 'Confirm sample payment'}).click();

  // Stage 4 Result: 760px (no footer)
  await expect(gift.getByTestId('gift-tax-payment-result')).toBeVisible();
  await checkStageAtViewports(760, {checkFooter: false});
});

