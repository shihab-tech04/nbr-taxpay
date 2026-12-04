import {expect, test, type Page} from '@playwright/test';

async function openGiftTax(page: Page, language: 'en' | 'bn') {
  const bn = language === 'bn';
  await page.goto('/?action=landing&lang=' + language);
  await page.locator('.public-hero-carousel__slide[data-active="true"]')
    .getByRole('button', {name: bn ? 'অন্যান্য কর' : 'Other Tax'}).click();
  const access = page.locator('.taxpay-modal[data-public-service="login"]');
  await expect(access).toBeVisible();
  await access.getByRole('button', {name: bn ? 'ওয়াক-ইন পেমেন্ট' : 'Walk-in Payment'}).click();
  await page.getByTestId('other-tax-chooser')
    .getByRole('button', {name: /Gift Tax|দানকর/}).click();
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
    await expect(rail).toHaveCount(1);
    await expect(gift.getByTestId('gift-tax-selected-count')).toHaveText('0');
    await expect(gift.getByTestId('gift-tax-identity-rail')).toContainText(bn ? 'কোনো দাতা বা গ্রহীতা যোগ করা হয়নি' : 'No donor or donee added');
    await expect(gift.locator('.unified-taxpayer-workspace__empty')).toHaveCount(1);
    await expect(gift.getByTestId('gift-donee-section')).toHaveCount(0);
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
    if (sample.width > 650) {
      expect(bounds.width).toBeCloseTo(Math.min(1160, sample.width - 32), 0);
      expect(bounds.height).toBeLessThanOrEqual(Math.min(sample.height * .9, 800) + 1);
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
    if (sample.width > 900) {
      const [editorRect, railRect, bodyRect] = await Promise.all([
        editor.boundingBox(), rail.boundingBox(), gift.locator('.taxpay-modal__body').boundingBox(),
      ]);
      expect(editorRect && railRect && bodyRect).toBeTruthy();
      if (editorRect && railRect && bodyRect) {
        // No inset card/gap: full-height rail meets the editor at its edge.
        expect(Math.abs(editorRect.x + editorRect.width - railRect.x)).toBeLessThanOrEqual(2);
        expect(Math.abs(bodyRect.x + bodyRect.width - (railRect.x + railRect.width))).toBeLessThanOrEqual(2);
        expect(Math.abs(editorRect.y - railRect.y)).toBeLessThanOrEqual(2);
      }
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
    const searchDonor = donor.getByRole('button', {name: bn ? /খুঁজুন:/ : /Search Donor/});
    await expect(searchDonor).toBeEnabled();
    await searchDonor.click();
    await expect(gift.getByTestId('gift-donor-result')).toBeVisible();
    await donor.getByRole('button', {name: bn ? 'দাতা যোগ করুন' : 'Add Donor'}).click();

    const donee = gift.getByTestId('gift-donee-section');
    await donee.locator('#gift-donee-tin').fill('222222222222');
    await donee.getByRole('button', {name: bn ? /খুঁজুন:/ : /Search Donee/}).click();
    await donee.locator('#gift-donee-relationship').click();
    await page.getByRole('option', {name: bn ? 'বাবা' : 'Father'}).click();
    await expect(donee.getByRole('button', {name: bn ? 'গ্রহীতা যোগ করুন' : 'Add Donee'})).toBeEnabled();
    await donee.getByRole('button', {name: bn ? 'গ্রহীতা যোগ করুন' : 'Add Donee'}).click();

    await expect(gift.getByTestId('gift-tax-selected-count')).toHaveText('2');
    await expect(gift.getByTestId('gift-added-donee')).toContainText(bn ? 'বাবা' : 'Father');
    const header = gift.locator('.taxpay-modal__title');
    await expect(header).toHaveCSS('text-align', 'left');
    await expect(gift.locator('.gift-tax-aside').first()).toHaveClass(/payment-form-summary/);
    const continueButton = gift.getByRole('button', {name: bn ? 'দান ও করের তথ্যে এগিয়ে যান' : 'Continue to Gift & Tax Information'});
    await expect(continueButton).toBeEnabled();
    await continueButton.click();
    const details = gift.getByTestId('gift-tax-details-form');
    await expect(details).toBeVisible();
    await expect(gift.locator('.taxpay-modal__progress')).toHaveAttribute('aria-valuenow', '2');
    // Revised gift information has date, amount, derived AY and one claim control.
    await expect(details.locator('.gift-tax-field-control')).toHaveCount(2);
    expect(await details.locator('.gift-tax-field-control').evaluateAll(fields => fields.map(field => field.id))).toEqual(['gift-tax-date', 'gift-tax-amount']);
    await expect(details.getByTestId('gift-tax-payment-summary').getByTestId('gift-details-assessment-year')).toBeVisible();
    await expect(details.locator('.gift-tax-main').getByTestId('gift-details-assessment-year')).toHaveCount(0);
    await expect(details.getByTestId('gift-tax-claim-exemption')).toBeVisible();
    await expect(details.locator('#gift-tax-description,#gift-tax-remarks,#gift-review-payer-name')).toHaveCount(0);
    if(sample.width>900){
      const left=await details.locator('.gift-tax-main').boundingBox(),right=await details.getByTestId('gift-tax-payment-summary').boundingBox();
      expect(left&&right).toBeTruthy();
      expect(left!.width/(left!.width+right!.width)).toBeCloseTo(0.55,1);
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
    const claim=gift.getByTestId('gift-tax-claim-exemption');
    await claim.check();
    await expect(slab.getByTestId('gift-tax-slab-exempt-rate')).toBeVisible();
    await expect(summary.getByTestId('gift-summary-exempt')).toHaveText(money(2500000));
    await expect(summary.getByTestId('gift-summary-taxable')).toHaveText(money(0));
    await expect(gift.getByTestId('gift-tax-estimate')).toHaveText(money(0));
    await claim.uncheck();
    await expect(gift.getByTestId('gift-tax-estimate')).toHaveText(money(272000));
    expect(await gift.locator('.taxpay-modal__body').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
    await toggle.click();
    await expect(firstSlabRate).toBeHidden();
    await gift.getByRole('button', {name: bn ? 'পরিশোধকারীর তথ্যে এগিয়ে যান' : 'Continue to Payer Details'}).click();
    await expect(gift.getByTestId('gift-tax-payer-stage')).toBeVisible();
    await expect(gift.locator('.taxpay-modal__progress')).toHaveAttribute('aria-valuenow', '3');
    await gift.locator('#gift-review-phone').fill('01712345678');
    await gift.getByRole('button', {name: bn ? 'চূড়ান্ত পর্যালোচনায় এগিয়ে যান' : 'Continue to Final Preview'}).click();
    await expect(gift.getByTestId('gift-tax-review')).toBeVisible();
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
      // Approved preview is now the semantic Field / Donor / Donee matrix.
      const table=gift.locator('.gift-tax-parties-table');
      await expect(table).toBeVisible();
      await expect(table.locator('thead th')).toHaveText(bn?['বিবরণ','দাতা','গ্রহীতা']:['Field','Donor','Donee']);
      const rows=table.locator('tbody tr');
      await expect(rows).toHaveCount(4);
      await expect(rows.locator('th[scope="row"]')).toHaveText(bn?['মাস্ককৃত নাম','মাস্ককৃত টিআইএন','কর অঞ্চল','কর সার্কেল']:['Masked name','Masked TIN','Tax zone','Tax circle']);
      for(const row of await rows.all()){
        await expect(row.locator('th')).toHaveCount(1);
        await expect(row.locator('td')).toHaveCount(2);
        const result=await row.evaluate(element=>{
          const cells=Array.from(element.querySelectorAll('th,td'));
          const rects=cells.map(cell=>cell.getBoundingClientRect());
          const table=element.closest('table')!.getBoundingClientRect();
          return {positive:rects.every(r=>r.width>0&&r.height>0),
            ordered:rects.every((r,i)=>!i||rects[i-1].right<=r.left+2),
            inside:rects.every(r=>r.left>=table.left-1&&r.right<=table.right+1),
            readable:cells.every(cell=>cell.scrollWidth<=cell.clientWidth+2&&cell.scrollHeight<=cell.clientHeight+2&&Boolean(cell.textContent?.trim()))};
        });
        expect(result).toEqual({positive:true,ordered:true,inside:true,readable:true});
      }
      for(const id of ['gift-preview-donor-name','gift-preview-donee-name','gift-preview-donor','gift-preview-donee','gift-preview-zone','gift-preview-circle','gift-preview-donee-zone','gift-preview-donee-circle','gift-preview-date','gift-preview-assessment-year','gift-preview-relationship','gift-preview-gift-amount','gift-preview-payable']){
        const field=gift.getByTestId(id);
        await expect(field).toBeVisible();
        await expect(field).not.toHaveText('');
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
