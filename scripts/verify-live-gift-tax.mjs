import { fillHostedLoginIdentifier } from './hosted-login-identifier.mjs';
import {chromium, expect} from '@playwright/test';
import {mkdir,readFile} from 'node:fs/promises';

/**
 * Nonfinancial, signed-out production acceptance for the approved Gift Tax UI.
 * Do not replace this with source-only fixtures: the point is to test deployed
 * HTML, real pointer/keyboard interaction, viewport geometry and safe checkout navigation.
 */
const target=process.env.TAXPAY_LIVE_URL;
if(!target)throw new Error('TAXPAY_LIVE_URL is required');
const base=new URL(target);
if(base.protocol!=='https:'||base.hostname!=='shihab-tech04.github.io'||
    !base.pathname.startsWith('/nbr-taxpay/')) {
  throw new Error('Gift Tax browser acceptance must target actual Sohojkor Pages production');
}
await mkdir('test-results',{recursive:true});
const browser=await chromium.launch({headless:true});
try{
  for(const sample of [
    {name:'desktop-en',width:1280,height:850,lang:'en'},
    {name:'mobile-375-bn',width:375,height:812,lang:'bn'},
    {name:'mobile-320-en',width:320,height:720,lang:'en'},
  ]){
    const bn=sample.lang==='bn';
    const mobile=sample.width<=650;
    const page=await browser.newPage({
      viewport:{width:sample.width,height:sample.height},isMobile:mobile,hasTouch:mobile,
    });
    let financialWrites=[];
    let watchWrites=false;
    page.on('request',request=>{
      if(!watchWrites||request.method()==='GET')return;
      try{
        const url=new URL(request.url());
        if(url.hostname.endsWith('.supabase.co')&&
            /payment|gift|challan|credit|ledger|receipt/i.test(url.pathname)) {
          financialWrites.push(request.method()+' '+url.pathname);
        }
      }catch{}
    });
    try{
      await page.emulateMedia({reducedMotion:'reduce'});
      // Prevent legacy CMS image downloads from affecting the geometry test.
      await page.route('https://eyqhoavnitkrajvyqvxn.supabase.co/storage/v1/object/public/**',
        route=>route.abort('blockedbyclient'));
      const url=new URL(base);
      url.searchParams.set('action','home-2');
      url.searchParams.set('lang',sample.lang);
      await page.goto(url.toString(),{waitUntil:'domcontentloaded',timeout:45000});
      const hero=page.getByTestId('home2-root');
      await hero.getByRole('button',{name:bn?'অন্যান্য কর':'Other Tax'}).click();
      const access=page.locator('.taxpay-modal[data-public-service="login"]');
      await expect(access).toBeVisible({timeout:20000});
      await access.getByRole('button',{name:bn?'ওয়াক-ইন পেমেন্ট':'Walk-in Payment'}).click();
      await page.getByTestId('other-tax-chooser')
        .getByRole('button',{name:bn?/^দানকর/:/^Gift tax/}).click();
      const gift=page.getByRole('dialog',{name:bn?'দানকর':'Gift tax'});
      await expect(gift.getByTestId('gift-tax-entry-form')).toBeVisible();
      await expect(gift.locator('.taxpay-modal__progress')).toHaveAttribute('aria-valuenow','1');
      await expect(gift.locator('.taxpay-modal__progress')).toHaveAttribute(
        'aria-label',bn?'পেমেন্টের অগ্রগতি':'Payment progress');
      const modalBox=await gift.boundingBox();
      if(!mobile&&modalBox&&Math.abs(modalBox.width-760)>2)throw new Error('Step 1 must use the 760px payment modal');
      if(!modalBox)throw new Error('Gift Tax production dialog has no bounds');
      if(mobile&&Math.abs(modalBox.width-sample.width)>2) {
        throw new Error('Mobile Gift Tax modal does not fill viewport: '+JSON.stringify(modalBox));
      }
      const roles=gift.getByTestId('gift-tax-declared-role');
      await expect(roles).toHaveCount(0);
      await expect(gift.getByTestId('gift-donee-section')).toHaveCount(0);
      await expect(gift.getByTestId('gift-tax-claim-exemption')).toHaveCount(0);
      const donor=gift.getByTestId('gift-donor-section');
      const donee=gift.getByTestId('gift-donee-section');
      const donorInput=donor.locator('#gift-donor-tin');
      await expect(donorInput).toBeVisible();
      await donorInput.fill('111111111111');
      await donor.getByRole('button',{name:bn?'খুঁজুন: দাতার তথ্য':'Search donor information'}).click();
      await expect(gift.getByTestId('gift-donor-result')).toBeVisible();
      await donor.getByRole('button',{name:bn?'দাতা যোগ করুন':'Add donor'}).click();
      await expect(gift.getByTestId('gift-tax-identity-rail')).toHaveCount(0);
      await expect(gift.getByTestId('gift-tax-selected-count')).toHaveCount(0);
      await donee.locator('#gift-donee-tin').fill('222222222222');
      await donee.getByRole('button',{name:bn?'খুঁজুন: গ্রহীতার তথ্য':'Search donee information'}).click();
      await expect(gift.getByTestId('gift-donee-result')).toBeVisible();
      const classification=donee.locator('#gift-donee-relationship');
      await classification.click();
      const popup=page.locator('[data-searchable-popup-id="gift-donee-relationship"]');
      await expect(popup).toBeVisible();
      const popBox=await popup.boundingBox();
      if(!popBox||popBox.x<0||popBox.y<0||
          popBox.x+popBox.width>sample.width+2||
          popBox.y+popBox.height>sample.height+2) {
        throw new Error('Viewport-portal relationship options clipped: '+JSON.stringify(popBox));
      }
      await page.getByRole('option',{name:bn?'বাবা':'Father'}).click();
      await donee.getByRole('button',{name:bn?'গ্রহীতা যোগ করুন':'Add donee'}).click();
      await expect(gift.getByTestId('gift-tax-identity-rail')).toHaveCount(0);
      await expect(gift.getByTestId('gift-tax-selected-count')).toHaveCount(0);
      await expect(donee.getByTestId('gift-committed-relationship')).toContainText(bn?'বাবা':'Father');
      await expect(donee.getByTestId('gift-committed-exemption')).toContainText(bn?'দাবি করা হয়নি':'Not claimed');
      await expect(donor.getByTestId('gift-confirmed-donor')).toBeVisible();
      await expect(donee.getByTestId('gift-confirmed-donee')).toBeVisible();
      for(const [party,tin] of [['donor','111*********'],['donee','222*********']]){
        await expect(gift.getByTestId('gift-confirmed-name-'+party)).toHaveText(bn?'ই*** *':'U*** *');
        await expect(gift.getByTestId('gift-confirmed-name-'+party)).toHaveCount(1);
        await expect(gift.getByTestId('gift-confirmed-'+party)).toContainText(tin);
      }
      await expect(gift.locator('.taxpay-modal__title')).toHaveText(bn?'দানকর':'Gift tax');
      // Guard against the previously observed gap between confirmed identities.
      const editor=gift.getByTestId('gift-tax-entry-form').locator('.gift-tax-main');
      await expect(editor).toHaveCSS('display','flex');
      const [donorBounds,doneeBounds]=await Promise.all([
        donor.boundingBox(),donee.boundingBox()
      ]);
      if(!donorBounds||!doneeBounds||
         doneeBounds.y-donorBounds.y-donorBounds.height>28) {
        throw new Error('Gift Tax donor/donee stretched apart in production: '+
          JSON.stringify({donorBounds,doneeBounds}));
      }
      const body=gift.locator('.taxpay-modal__body');
      const footer=gift.locator('.taxpay-modal__footer');
      const [bodyBox,footerBox]=await Promise.all([body.boundingBox(),footer.boundingBox()]);
      if(!bodyBox||!footerBox||bodyBox.y+bodyBox.height>footerBox.y+2) {
        throw new Error('Gift Tax footer obscures scrollable body');
      }
      const overflow=await body.evaluate(element=>element.scrollWidth-element.clientWidth);
      if(overflow>2)throw new Error('Horizontal overflow in selected Gift Tax state: '+overflow);
      await gift.screenshot({path:'test-results/live-gift-tax-identities-'+sample.name+'.png',
        animations:'disabled'});
      if(sample.name==='desktop-en'){
        await donor.getByRole('button',{name:'Edit donor'}).click();
        await donor.locator('#gift-donor-tin').fill('333333333333');
        await expect(donee).toHaveCount(0);
        await donor.getByRole('button',{name:'Cancel editing'}).click();
        await expect(donor.getByTestId('gift-confirmed-donor')).toBeVisible();
      }
      const nextDetails=gift.getByRole('button',{name:bn?'দান ও করের তথ্যে এগিয়ে যান':'Continue to Gift & Tax Information'});
      await gift.getByRole('button',{name:bn?'সরান: দাতা':'Remove Donor',exact:true}).click();
      await expect(nextDetails).toBeDisabled();
      await expect(donee).toHaveCount(0);
      await gift.getByTestId('gift-tax-undo').click();
      await expect(nextDetails).toBeEnabled();
      await gift.getByRole('button',{name:bn?'সরান: গ্রহীতা':'Remove Donee',exact:true}).click();
      await expect(nextDetails).toBeDisabled();
      await gift.getByTestId('gift-tax-undo').click();
      const editDonee=()=>donee.getByRole('button',{name:bn?'গ্রহীতা সম্পাদনা করুন':'Edit donee'}).click();
      const saveDonee=()=>donee.getByRole('button',{name:bn?'পরিবর্তন সংরক্ষণ করুন':'Save changes'}).click();
      const backToIdentity=()=>gift.getByRole('button',{name:bn?'আগের দানকর স্ক্রিনে ফিরুন':'Back to previous Gift Tax screen'}).click();
      await editDonee();
      const controls=donee.getByTestId('gift-tax-role-exemption');
      const claim=controls.getByTestId('gift-tax-claim-exemption');
      await expect(controls.getByRole('radio')).toHaveCount(0);
      await expect(controls.locator('#gift-tax-exemption-conditions')).toHaveCount(0);
      const info=controls.getByTestId('gift-exemption-info');
      const tip=page.getByTestId('gift-exemption-tooltip');
      await info.scrollIntoViewIfNeeded();
      if(mobile)await info.click();else await info.hover();
      await expect(tip).toBeVisible();
      await expect(tip).toContainText(bn?'২০,০০০':'20,000');
      expect(await tip.evaluate(el=>getComputedStyle(el).fontFamily)).toMatch(bn?/Noto Sans Bengali/:/Poppins/);
      await page.keyboard.press('Escape');
      await expect(tip).toHaveCount(0);
      await claim.focus();await info.focus();await expect(tip).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(tip).toHaveCount(0);
      await claim.check();
      await saveDonee();
      await expect(donee.getByTestId('gift-committed-exemption')).toContainText(bn?'শুধু নমুনার জন্য নিশ্চিত':'Confirmed for sample only');
      await expect(donee.getByTestId('gift-withdraw-exemption')).toHaveCount(0);
      await gift.screenshot({path:'test-results/live-gift-tax-claim-'+sample.name+'.png',animations:'disabled'});
      await editDonee();
      await claim.uncheck();
      await saveDonee();
      await expect(donee.getByTestId('gift-committed-exemption')).toContainText(bn?'দাবি করা হয়নি':'Not claimed');
      await nextDetails.click();
      await expect(gift.getByTestId('gift-tax-claim-exemption')).toHaveCount(0);
      const commitExemption=async requested=>{
        await backToIdentity();
        await editDonee();
        if(requested)await claim.check();
        else await claim.uncheck();
        await saveDonee();
        await expect(donee.getByTestId('gift-committed-exemption')).toContainText(requested?(bn?'শুধু নমুনার জন্য নিশ্চিত':'Confirmed for sample only'):(bn?'দাবি করা হয়নি':'Not claimed'));
        await nextDetails.click();
        await expect(gift.getByTestId('gift-tax-claim-exemption')).toHaveCount(0);
      };
      const details=gift.getByTestId('gift-tax-details-form');
      await expect(details).toBeVisible();
      if(!mobile){
        const wide=await gift.boundingBox();
        if(!wide||Math.abs(wide.width-1160)>2)throw new Error('Step 2 must use the 1160px payment modal');
        const columns=await details.locator('.payment-form-layout').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').map(parseFloat));
        if(columns.length!==2||Math.abs(columns[0]/(columns[0]+columns[1])-.6)>.015)throw new Error('Step 2 must retain the approved 60:40 columns');
      }
      const slab=gift.getByTestId('gift-tax-slab-breakdown');
      const slabToggle=slab.locator('summary');
      const firstSlab=slab.getByTestId('gift-slab-rate-5');
      const summary=gift.getByTestId('gift-tax-payment-summary');
      const total=summary.getByTestId('gift-tax-estimate');
      const money=value=>'৳ '+new Intl.NumberFormat(bn?'bn-BD':'en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}).format(value);
      await expect(firstSlab).toBeHidden();
      await slabToggle.focus();
      await slabToggle.press('Enter');
      await expect(firstSlab).toBeVisible();
      await expect(total).toHaveText('—');
      await details.locator('#gift-tax-amount').fill('2500000');
      await expect(summary.getByTestId('gift-summary-exempt')).toHaveText(money(20000));
      await expect(summary.getByTestId('gift-summary-taxable')).toHaveText(money(2480000));
      await expect(total).toHaveText(money(272000));
      for(const [rate,base,tax] of [[5,500000,25000],[10,1000000,100000],[15,980000,147000],[20,0,0]]){
        await expect(slab.getByTestId('gift-slab-base-'+rate)).toHaveText(money(base));
        await expect(slab.getByTestId('gift-slab-tax-'+rate)).toHaveText(money(tax));
      }
      await details.locator('#gift-tax-amount').fill('20000');
      await expect(summary.getByTestId('gift-summary-taxable')).toHaveText(money(0));
      await expect(total).toHaveText(money(0));
      await details.locator('#gift-tax-amount').fill('4520000');
      await expect(slab.getByTestId('gift-slab-tax-20')).toHaveText(money(200000));
      await expect(total).toHaveText(money(625000));
      await details.locator('#gift-tax-amount').fill('2500000');
      if(await body.evaluate(el=>el.scrollWidth-el.clientWidth)>2)throw new Error('R04 expanded breakdown horizontal overflow');
      await firstSlab.scrollIntoViewIfNeeded();
      await gift.screenshot({path:'test-results/live-gift-tax-slabs-'+sample.name+'.png',animations:'disabled'});
      await slabToggle.click();
      await expect(firstSlab).toBeHidden();
      await expect(details.locator('#gift-tax-description')).toHaveCount(0);
      await expect(details.locator('#gift-tax-remarks')).toHaveCount(0);
      const nextPayer=gift.getByRole('button',{name:bn?'পরিশোধকারীর তথ্যে এগিয়ে যান':'Continue to payer details'});
      await nextPayer.click();
      await expect(details.locator('#gift-tax-date')).toBeFocused();
      await expect(details.locator('#gift-tax-date')).toHaveAttribute('aria-invalid','true');
      await expect(details.locator('#gift-tax-date-error')).toBeVisible();
      await details.locator('#gift-tax-date').fill('2025-01-15');
      await nextPayer.click();
      const payer=gift.getByTestId('gift-tax-payer-stage');
      await expect(payer).toBeVisible();
      await expect(roles.getByRole('radio',{name:bn?'দাতা':'Donor',exact:true})).toBeChecked();
      await expect(payer.locator('#gift-review-payer-tin')).toHaveValue('111111111111');
      await expect(payer.locator('#gift-review-payer-tin')).toHaveAttribute('readonly','');
      await roles.getByRole('radio',{name:bn?'সহায়তাকারী':'Facilitator',exact:true}).check();
      await expect(payer.locator('#gift-review-payer-name')).toBeEditable();
      await expect(payer.locator('#gift-review-payer-name')).toHaveValue('');
      await payer.locator('#gift-review-payer-name').fill('Sample Payer');
      await payer.locator('#gift-review-phone').fill('01712345678');
      await payer.locator('#gift-review-email').fill('sample@example.com');
      const remarksField=payer.locator('#gift-tax-final-remarks');
      const unit=bn?'ক':'a';
      const counter=payer.getByTestId('payment-remarks-counter');
      const validation=payer.getByTestId('payment-remarks-validation');
      const counterValue=length=>{
        const format=new Intl.NumberFormat(bn?'bn-BD':'en',{useGrouping:false});
        return `${format.format(length)}/${format.format(450)}`;
      };
      const maxRemarks=unit.repeat(449)+'🙂';
      await expect(counter).toHaveText(counterValue(0));
      for(const [value,expected,length] of [
        [unit.repeat(448)+'🙂',unit.repeat(448)+'🙂',449],
        [maxRemarks,maxRemarks,450],
        [maxRemarks+'🙂',maxRemarks,450],
      ]){
        await remarksField.fill(value);
        await expect(remarksField).toHaveValue(expected);
        await expect(counter).toHaveText(counterValue(length));
        await expect(remarksField).not.toHaveAttribute('aria-invalid','true');
      }
      await expect(validation).toHaveCount(1);
      await expect(remarksField).toHaveAttribute('aria-describedby','gift-remarks-limit');
      if(!mobile){
        await page.context().grantPermissions(['clipboard-read','clipboard-write'],{origin:base.origin});
        await page.evaluate(value=>navigator.clipboard.writeText(value),maxRemarks+'🙂');
        await remarksField.fill('');
        await remarksField.focus();
        await page.keyboard.press('Control+V');
        await expect(remarksField).toHaveValue(maxRemarks);
        await expect(counter).toHaveText(counterValue(450));
        await expect(validation).toHaveCount(1);
        console.log('PASS: deployed clipboard paste preserves 450 Unicode code points and reports the limit');
      }
      await remarksField.fill('Gift Tax production UX acceptance only');
      console.log('PASS: deployed Gift Tax Unicode limit, live counter and accessible validation '+sample.name);
      await expect(payer.locator('#gift-review-reference')).toHaveCount(0);
      await gift.getByRole('button',{name:bn?'চূড়ান্ত পর্যালোচনায় এগিয়ে যান':'Continue to final preview'}).click();
      const review=gift.getByTestId('gift-tax-review');
      await expect(review).toBeVisible();
      await expect(review.getByTestId('gift-role-preview')).toHaveText(bn?'সহায়তাকারী':'Facilitator');
      await expect(review.getByTestId('gift-claim-preview')).toHaveText(bn?'দাবি করা হয়নি':'Not claimed');
      await expect(gift.locator('.taxpay-modal__progress')).toHaveAttribute('aria-valuenow','4');
      await expect(review.getByTestId('unified-v3-gift-payment-details')).toBeVisible();
      await expect(review.getByTestId('gift-preview-donor-name')).toHaveText(bn?'ই*** *':'U*** *');
      await expect(review.getByTestId('gift-preview-donor')).toContainText('111*********');
      await expect(review.getByTestId('gift-preview-donee-name')).toHaveText(bn?'ই*** *':'U*** *');
      await expect(review.getByTestId('gift-preview-donee')).toContainText('222*********');
      await expect(review.getByTestId('gift-preview-relationship')).toHaveText(bn?/ · বাবা$/:/ · Father$/);
      // The User 1 sample alias has no exact registration row, so the approved
      // shared fictional catalogue supplies its display-only jurisdiction.
      await expect(review.getByTestId('gift-preview-zone')).toHaveText('Taxes Zone 1');
      await expect(review.getByTestId('gift-preview-circle')).toHaveText('circle-1');
      await expect(review.getByTestId('gift-preview-assessment-year')).toHaveText('2025-26');
      await expect(review.getByTestId('gift-preview-date')).toHaveText('2025-01-15');
      await expect(review.getByTestId('gift-preview-gift-amount')).toHaveText(money(2500000));
      await expect(review.getByTestId('gift-preview-rates')).toHaveText(bn?'৫% / ১০% / ১৫%':'5% / 10% / 15%');
      await expect(review.getByTestId('gift-preview-exempt')).toHaveText(money(20000));
      await expect(review.getByTestId('gift-preview-taxable')).toHaveText(money(2480000));
      await expect(review.getByTestId('gift-preview-payable')).toHaveText(money(272000));
      await expect(review.getByTestId('gift-tax-slab-breakdown')).toHaveCount(0);
      await expect(review.getByRole('heading',{name:bn?'সহায়তাকারীর তথ্য':'Facilitator information'})).toBeVisible();
      await expect(review.locator('input,textarea')).toHaveCount(0);
      await expect(review).toContainText('Gift Tax production UX acceptance only');
      await expect(review.locator('.gift-tax-approved-table')).not.toContainText('111111111111');
      await expect(review.locator('.unified-taxpayer-workspace__rail')).toHaveCount(0);
      await gift.getByRole('button',{name:bn?'দানের তথ্য সম্পাদনা':'Edit gift information'}).click();
      await gift.locator('#gift-tax-date').fill('2025-07-01');
      await expect(gift.getByTestId('gift-tax-payment-summary').getByTestId('gift-details-assessment-year')).toBeVisible();
      await expect(gift.locator('.gift-tax-main').getByTestId('gift-details-assessment-year')).toHaveCount(0);
      await gift.locator('#gift-tax-amount').fill('4520000');
      await gift.getByRole('button',{name:bn?'সহায়তাকারীর তথ্যে এগিয়ে যান':'Continue to facilitator details'}).click();
      await expect(payer).toBeVisible();
      await expect(payer.locator('#gift-review-payer-name')).toHaveValue('Sample Payer');
      await expect(payer.locator('#gift-tax-final-remarks')).toHaveValue('Gift Tax production UX acceptance only');
      await gift.getByRole('button',{name:bn?'চূড়ান্ত পর্যালোচনায় এগিয়ে যান':'Continue to final preview'}).click();
      await expect(review.getByTestId('gift-preview-assessment-year')).toHaveText('2026-27');
      await expect(review.getByTestId('gift-preview-rates')).toHaveText(bn?'৫% / ১০% / ১৫% / ২০%':'5% / 10% / 15% / 20%');
      await expect(review.getByTestId('gift-preview-payable')).toHaveText(money(625000));
      await gift.getByRole('button',{name:bn?'দানের তথ্য সম্পাদনা':'Edit gift information'}).click();
      await gift.locator('#gift-tax-date').fill('2025-01-15');
      await gift.locator('#gift-tax-amount').fill('2500000');
      await gift.getByRole('button',{name:bn?'সহায়তাকারীর তথ্যে এগিয়ে যান':'Continue to facilitator details'}).click();
      await expect(payer).toBeVisible();
      await expect(payer.locator('#gift-review-payer-name')).toHaveValue('Sample Payer');
      await expect(payer.locator('#gift-tax-final-remarks')).toHaveValue('Gift Tax production UX acceptance only');
      await gift.getByRole('button',{name:bn?'চূড়ান্ত পর্যালোচনায় এগিয়ে যান':'Continue to final preview'}).click();
      await expect(review.getByTestId('gift-preview-assessment-year')).toHaveText('2025-26');
      await expect(review.getByTestId('gift-preview-payable')).toHaveText(money(272000));
      await expect(review).toContainText('Sample Payer');
      await expect(review).toContainText('01712345678');
      await expect(review).toContainText('sample@example.com');
      await expect(review).not.toContainText('GIFT-UX-ACCEPTANCE');
      await expect(review).toContainText('Gift Tax production UX acceptance only');
      // Validate the current donor/donee comparison rows at narrow widths.
      if(mobile){
        const table=review.locator('.gift-tax-parties-table');
        const rows=table.locator('tbody tr');
        await expect(rows).toHaveCount(4);
        for(const row of await rows.all()){
          const cells=row.locator('th,td');
          await expect(cells).toHaveCount(3);
          const [label,donorCell,doneeCell]=await Promise.all([0,1,2].map(i=>cells.nth(i).boundingBox()));
          if(!label||!donorCell||!doneeCell||label.width<55||donorCell.width<55||doneeCell.width<55||
             label.x+label.width>donorCell.x+2||donorCell.x+donorCell.width>doneeCell.x+2||
             Math.abs(label.y-donorCell.y)>2||Math.abs(donorCell.y-doneeCell.y)>2){
            throw new Error('Gift Tax mobile preview has unreadable or overlapping party cells: '+JSON.stringify({label,donorCell,doneeCell}));
          }
        }
      }
      const previewOverflow=await body.evaluate(element=>element.scrollWidth-element.clientWidth);
      if(previewOverflow>2)throw new Error('Final review horizontal overflow: '+previewOverflow);
      await gift.screenshot({path:'test-results/live-gift-tax-preview-'+sample.name+'.png',
        animations:'disabled'});
      await gift.getByRole('button',{name:bn?'পেমেন্ট করুন':'Make payment'}).click();
      await expect(gift.getByTestId('gift-tax-checkout')).toBeVisible();
      await gift.getByRole('button',{name:bn?'অনলাইনে পরিশোধ':'Pay online'}).click();
      await gift.getByRole('button',{name:bn?'মোবাইল ব্যাংকিং':'Mobile banking'}).click();
      await gift.getByRole('radio',{name:'bKash'}).check();
      await gift.locator('.payment-review__ack input[type=checkbox]').check();
      // Production acceptance must not settle or create a sample payment.
      watchWrites=true;
      await gift.screenshot({path:'test-results/live-gift-tax-checkout-'+sample.name+'.png',animations:'disabled'});
      await gift.getByRole('button',{name:bn?'আগের দানকর স্ক্রিনে ফিরুন':'Back to previous Gift Tax screen'}).click();
      watchWrites=false;
      await expect(review).toBeVisible();
      await expect(review).toContainText('Sample Payer');
      await expect(review).toContainText('01712345678');
      if(financialWrites.length)throw new Error('Gift Tax checkout navigation wrote financial data');
      // R02: verify the legally qualified sample scenario and reversible calculation.
      await gift.getByRole('button',{name:bn?'দানের তথ্য সম্পাদনা':'Edit gift information'}).click();
      const exemption=gift.getByTestId('gift-exemption-summary');
      const estimate=gift.getByTestId('gift-tax-estimate');
      await expect(gift.getByTestId('gift-claim-summary')).toHaveText(bn?'দাবি করা হয়নি':'Not claimed');
      await expect(estimate).toContainText(bn?'২,৭২,০০০':'2,72,000');
      await commitExemption(true);
      await expect(exemption).toContainText(bn?'০%':'0%');
      await expect(estimate).toHaveText(bn?'৳ ০.০০':'৳ 0.00');
      await slabToggle.click();
      await expect(slab.getByTestId('gift-tax-slab-exempt-rate')).toBeVisible();
      await expect(summary.getByTestId('gift-summary-exempt')).toHaveText(money(2500000));
      await expect(summary.getByTestId('gift-summary-taxable')).toHaveText(money(0));
      await expect(total).toHaveText(money(0));
      await commitExemption(false);
      await expect(estimate).toContainText(bn?'২,৭২,০০০':'2,72,000');
      await expect(total).toHaveText(money(272000));
      await expect(firstSlab).toBeHidden();
      await commitExemption(true);
      await gift.getByRole('button',{name:bn?'চূড়ান্ত পর্যালোচনায় এগিয়ে যান':'Continue to final preview'}).click();
      await expect(gift.getByTestId('gift-exemption-preview')).toContainText(bn?'০%':'0%');
      await expect(gift.getByTestId('gift-claim-preview')).toHaveText(bn?'শুধু নমুনার জন্য নিশ্চিত':'Confirmed for sample only');
      await expect(gift.getByTestId('gift-role-preview')).toHaveCount(0);
      await expect(review.getByTestId('gift-preview-rates')).toHaveText(bn?'০%':'0%');
      await expect(review.getByTestId('gift-preview-exempt')).toHaveText(money(2500000));
      await expect(review.getByTestId('gift-preview-taxable')).toHaveText(money(0));
      await expect(review.getByTestId('gift-preview-payable')).toHaveText(money(0));
      watchWrites=true;
      await gift.getByRole('button',{name:bn?'নমুনা সনদ তৈরি করুন':'Generate Sample Certificate'}).click();
      const sampleDocument=gift.getByTestId('gift-tax-sample-certificate');
      await expect(sampleDocument).toContainText(bn?'সরকারি সনদ নয়':'NOT AN OFFICIAL CERTIFICATE');
      await expect(sampleDocument).toContainText(money(0));
      await expect(sampleDocument).not.toContainText('SIM-GIFT-');
      await expect(gift.getByTestId('gift-tax-settled-documents')).toHaveCount(0);
      await gift.screenshot({path:'test-results/live-gift-tax-sample-certificate-'+sample.name+'.png',animations:'disabled'});
      // Exercise the existing sample-only PDF and exact print surface on the actual
      // published application. No payment or official certificate issuance occurs.
      const [download]=await Promise.all([
        page.waitForEvent('download',{timeout:30000}),
        gift.locator('.taxpay-modal__footer').getByRole('button',{name:bn?'নমুনা ডাউনলোড':'Download sample'}).click()
      ]);
      expect(download.suggestedFilename()).toBe('Sohojkor-GIFT_TAX_SAMPLE_ONLY.pdf');
      expect(await download.failure()).toBeNull();
      const pdf=await readFile(await download.path());
      expect(pdf.subarray(0,5).toString()).toBe('%PDF-');
      expect(pdf.toString('latin1')).toContain('/Title (SIMULATION ONLY - NOT AN OFFICIAL CERTIFICATE)');
      expect(pdf.toString('latin1')).toMatch(/\/Count 1\b/);
      expect(pdf.length).toBeGreaterThan(10000);
      // Suppress only the OS print dialog, not document construction or image loading.
      // Capture the exact marked document delivered to window.print.
      await page.evaluate(()=>{
        const nativeAppend=document.body.appendChild.bind(document.body);
        document.body.appendChild=function(node){
          if(node instanceof HTMLIFrameElement&&node.id==='gift-tax-sample-print-frame'){
            const handler=node.onload;
            node.onload=function(event){
              if(node.contentWindow){
                const frameWindow=node.contentWindow;
                frameWindow.print=()=>{
                  window.giftSamplePrintedText=frameWindow.document.body.innerText;
                  frameWindow.dispatchEvent(new Event('afterprint'));
                };
              }
              handler?.call(node,event);
            };
          }
          return nativeAppend(node);
        };
      });
      await gift.locator('.taxpay-modal__footer').getByRole('button',{name:bn?'নমুনা প্রিন্ট':'Print sample'}).click();
      await expect.poll(()=>page.evaluate(()=>window.giftSamplePrintedText??''),{timeout:30000})
        .toContain(bn?'সরকারি সনদ নয়':'NOT AN OFFICIAL CERTIFICATE');
      const printed=await page.evaluate(()=>window.giftSamplePrintedText??'');
      expect(printed).not.toContain('SIM-GIFT-');
      await expect(page.locator('#gift-tax-sample-print-frame')).toHaveCount(0);
      console.log('PASS: deployed zero-tax sample certificate PDF download and isolated print '+sample.name);
      await gift.getByRole('button',{name:bn?'পেমেন্টের ফলে ফিরুন':'Back to payment result'}).click();
      await expect(gift.getByTestId('walkin-challan-action')).toHaveCount(0);
      await gift.getByRole('button',{name:bn?'চূড়ান্ত পর্যালোচনায় ফিরুন':'Back to Final Preview'}).click();
      watchWrites=false;
      if(financialWrites.length)throw new Error('Zero-tax sample review initiated financial writes');
      await gift.getByRole('button',{name:bn?'দাতা / গ্রহীতা':'Donor / Donee',exact:true}).click();
      await editDonee();
      await expect(claim).toBeChecked();
      await classification.click();
      await page.getByRole('option',{name:bn?'ভাইবোন':'Siblings',exact:true}).click();
      await expect(claim).not.toBeChecked();
      await saveDonee();
      await nextDetails.click();
      await expect(exemption).toContainText(bn?'আপন ভাই বা বোন':'Full brother or sister declaration required');
      await expect(estimate).toContainText(bn?'২,৭২,০০০':'2,72,000');
      await commitExemption(true);
      await expect(exemption).toContainText(bn?'০%':'0%');
      await backToIdentity();
      await editDonee();
      await classification.click();
      await page.getByRole('option',{name:bn?'বন্ধু':'Friends',exact:true}).click();
      await expect(claim).not.toBeChecked();
      await claim.check();
      await expect(controls.getByTestId('gift-relationship-confirm-entry')).toHaveCount(0);
      await saveDonee();
      await nextDetails.click();
      await expect(gift.getByTestId('gift-tax-claim-exemption')).toHaveCount(0);
      await expect(gift.getByTestId('gift-claim-summary')).toContainText(bn?'প্রযোজ্য হয়নি':'not applied');
      await expect(exemption).toContainText(bn?'অব্যাহতি প্রতিষ্ঠিত নয়':'exemption not established');
      await expect(estimate).toContainText(bn?'২,৭২,০০০':'2,72,000');
      if(await body.evaluate(element=>element.scrollWidth-element.clientWidth)>2)throw new Error('R02 details horizontal overflow');
      console.log('PASS: deployed R05 final preview, masked identities, explicit unverified jurisdiction, assessment-year boundary, reconciled rates/totals and payer/remarks retention '+sample.name);
      console.log('PASS: deployed R04 three fields, accessible collapse/expand, progressive slab amounts, allowance boundaries, exemption recalculation and no financial writes '+sample.name);
      console.log('PASS: deployed R03 exclusive role selection, conditional claim, revoked confirmation, recovery, preview and ineligible relationship '+sample.name);
      console.log('PASS: deployed R02 relationship qualification, confirmed zero estimate, cancellation, sibling clarification, changed relationship and no financial writes '+sample.name);
      console.log('PASS: deployed Gift Tax '+sample.name+
        ' entry, roles, selector bounds, recovery, validation, preview, checkout navigation and no unauthorized certificate');
    }catch(error){
      await page.screenshot({path:'test-results/live-gift-tax-failure-'+sample.name+'.png',
        animations:'disabled'}).catch(()=>{});
      throw error;
    }finally{
      await page.close();
    }
  }
  // Read-only signed-in role acceptance using the already authorized fictional
  // account's normal published Login flow. No payment submission, profile mutation,
  // registration changes, or assertion of genuine taxpayer Auth.
  const accountPage=await browser.newPage({viewport:{width:1600,height:900}});
  const writes=[];
  let watchAccountWrites=false;
  accountPage.on('request',req=>{
    if(!watchAccountWrites||req.method()==='GET'||req.method()==='OPTIONS')return;
    const u=new URL(req.url());
    if(u.hostname.endsWith('.supabase.co')&&/payment|gift|challan|credit|ledger|receipt/i.test(u.pathname))writes.push(req.method()+' '+u.pathname);
  });
  try{
    const accountUrl=new URL(base);
    accountUrl.searchParams.set('action','taxpayer_home');
    accountUrl.searchParams.set('lang','en');
    await accountPage.goto(accountUrl.toString(),{waitUntil:'domcontentloaded',timeout:45000});
    const login=accountPage.getByRole('dialog',{name:process.env.GITHUB_EVENT_NAME==='pull_request'?/Log in to your Sohojkor account|Login to your sohojkor account|Sign In To Your Sohojkor Account/i:'Log in to your Sohojkor account'});
    await expect(login).toBeVisible({timeout:30000});
    // These are the same fictional User1 credentials and approved demo OTP
    // used by scripts/verify-live-public-auth.mjs, not real taxpayer credentials.
    await fillHostedLoginIdentifier(login, 'user1');
    await login.getByLabel('Password',{exact:true}).fill('user1');
    await login.getByRole('button',{name:/^(Login|Sign In)$/}).click();
    const demoOtp=login.getByTestId('demo-otp-input');
    await expect.poll(async()=>await demoOtp.isVisible().catch(()=>false)||/action=taxpayer_home/.test(accountPage.url()),{timeout:30000}).toBe(true);
    if(await demoOtp.isVisible().catch(()=>false)){
      await demoOtp.fill('111111');
      await login.getByRole('button',{name:'Verify code'}).click();
    }
    await expect(accountPage).toHaveURL(/action=taxpayer_home/,{timeout:30000});
    await expect(accountPage.getByTestId('user1-synthetic-workspace')).toBeVisible({timeout:30000});
    // Honor the existing account language instead of changing saved preferences.
    const bn=(await accountPage.locator('.taxpay-citizen-shell').getAttribute('lang'))==='bn';
    const rail=accountPage.getByRole('complementary',{name:bn?'করদাতা ডেস্কটপ নেভিগেশন':'Taxpayer desktop navigation'});
    await rail.getByRole('button',{name:bn?'কর পরিশোধের মেনু':'Pay Tax menu'}).click();
    await accountPage.getByRole('menu',{name:bn?/^(?:কর পরিশোধের বিকল্প|পরিশোধের ধরন)$/:/^Payment options$/})
      .getByRole('menuitem',{name:bn?'দানকর':'Gift tax',exact:true}).click();
    watchAccountWrites=true;
    const gift=accountPage.getByRole('dialog',{name:bn?'দানকর':'Gift tax'});
    const roles=gift.getByTestId('gift-tax-declared-role');
    const donor=gift.getByTestId('gift-donor-section');
    const donee=gift.getByTestId('gift-donee-section');
    const addDonee=async()=>{
      await donee.locator('#gift-donee-tin').fill('222222222222');
      await donee.getByRole('button',{name:bn?'খুঁজুন: গ্রহীতার তথ্য':'Search donee information'}).click();
      await donee.locator('#gift-donee-relationship').click();
      await accountPage.getByRole('option',{name:bn?'বাবা':'Father',exact:true}).click();
      await donee.getByRole('button',{name:bn?'গ্রহীতা যোগ করুন':'Add donee'}).click();
    };
    const details=async(role)=>{
      await gift.getByRole('button',{name:bn?'দান ও করের তথ্যে এগিয়ে যান':'Continue to Gift & Tax Information'}).click();
      await gift.locator('#gift-tax-date').fill('2025-01-15');
      await gift.locator('#gift-tax-amount').fill('2500000');
      await gift.locator('.taxpay-modal__footer .tax-service-choice__continue').click();
      const payer=gift.getByTestId('gift-tax-payer-stage');
      const review=gift.getByTestId('gift-tax-review');
      await expect(payer).toBeVisible();
      await expect(roles.getByRole('radio',{name:bn?'দাতা':'Donor',exact:true})).toBeChecked();
      if(role==='facilitator'){
        await expect(payer.getByTestId('gift-tax-donor-role-mismatch')).toBeVisible();
        await expect(payer.locator('#gift-review-payer-tin')).toHaveValue('333333333333');
        await roles.getByRole('radio',{name:bn?'সহায়তাকারী':'Facilitator',exact:true}).check();
        await expect(payer.getByTestId('gift-tax-donor-role-mismatch')).toHaveCount(0);
        const bindingNotice=payer.getByTestId('gift-facilitator-binding-notice');
        if(await bindingNotice.isVisible()){
          await expect(payer.getByTestId('gift-facilitator-unavailable-guard')).toBeVisible();
          await expect(payer.locator('#gift-review-payer-name,#gift-review-payer-tin')).toHaveCount(0);
          await expect(gift.getByRole('button',{name:bn?'চূড়ান্ত পর্যালোচনায় এগিয়ে যান':'Continue to final preview'})).toBeDisabled();
          await bindingNotice.getByRole('button',{name:bn?'ধাপ ১-এ দাতা পরিবর্তন করুন':'Change donor in Step 1'}).click();
          await expect(donor.getByTestId('gift-confirmed-donor')).toContainText('333*********');
          await expect(review).toHaveCount(0);
          return null;
        }
        await expect(payer.locator('#gift-review-payer-name')).toHaveAttribute('readonly','');
        await expect(payer.locator('#gift-review-payer-tin')).toHaveAttribute('readonly','');
        await expect(payer.locator('#gift-review-payer-tin')).toHaveValue('111111111111');
      }else{
        await expect(payer.getByTestId('gift-tax-donor-role-mismatch')).toHaveCount(0);
        await expect(payer.locator('#gift-review-payer-tin')).toHaveValue('111111111111');
        await expect(payer.locator('#gift-review-payer-tin')).toHaveAttribute('readonly','');
        await expect(payer.locator('#gift-review-payer-name')).toHaveAttribute('readonly','');
      }
      const phone=payer.locator('#gift-review-phone');
      if(!/^01[3-9]\d{8}$/.test(await phone.inputValue()))await phone.fill('01712345678');
      await payer.locator('#gift-tax-final-remarks').fill('Hosted fictional Gift Tax role acceptance');
      await gift.getByRole('button',{name:bn?'চূড়ান্ত পর্যালোচনায় এগিয়ে যান':'Continue to final preview'}).click();
      await expect(review).toBeVisible();
      await expect(review.locator('input,textarea')).toHaveCount(0);
      return review;
    };
    await expect(roles).toHaveCount(0);
    await expect(donor.getByTestId('gift-confirmed-donor')).toContainText('111*********');
    await expect(donor.locator('#gift-donor-tin')).toHaveCount(0);
    await addDonee();
    const review=await details('donor');
    await expect(review.getByTestId('gift-role-preview')).toHaveText(bn?'দাতা':'Donor');
    await expect(review.getByTestId('gift-preview-donor')).toContainText('111*********');
    await expect(review.getByTestId('gift-preview-payable')).toContainText(bn?'২,৭২,০০০':'2,72,000');
    await gift.getByRole('button',{name:bn?'দাতা / গ্রহীতা':'Donor / Donee',exact:true}).click();
    await expect(roles).toHaveCount(0);
    await donor.getByRole('button',{name:bn?'দাতা সম্পাদনা করুন':'Edit donor',exact:true}).click();
    await expect(donee).toHaveCount(0);
    await donor.locator('#gift-donor-tin').fill('333333333333');
    await donor.getByRole('button',{name:bn?'খুঁজুন: দাতার তথ্য':'Search donor information'}).click();
    await donor.getByRole('button',{name:bn?'পরিবর্তন সংরক্ষণ করুন':'Save changes'}).click();
    await expect(donee.getByTestId('gift-confirmed-donee')).toHaveCount(0);
    await donee.locator('#gift-donee-relationship').click();
    await accountPage.getByRole('option',{name:bn?'বাবা':'Father',exact:true}).click();
    await expect(donee.getByTestId('gift-tax-claim-exemption')).not.toBeChecked();
    await donee.getByRole('button',{name:bn?'পরিবর্তন সংরক্ষণ করুন':'Save changes'}).click();
    const facilitated=await details('facilitator');
    if(facilitated){
      await expect(facilitated.getByTestId('gift-role-preview')).toHaveText(bn?'সহায়তাকারী':'Facilitator');
      await expect(facilitated.getByTestId('gift-preview-donor')).toContainText('333*********');
      // The User 3 sample alias likewise resolves through the shared fixture catalogue.
      await expect(facilitated.getByTestId('gift-preview-zone')).toHaveText('Taxes Zone 3');
      await expect(facilitated.getByTestId('gift-preview-circle')).toHaveText('circle-3');
      await expect(facilitated.getByTestId('gift-preview-donee')).toContainText('222*********');
      await expect(facilitated.getByTestId('gift-preview-relationship')).toHaveText(bn?/ · বাবা$/:/ · Father$/);
      await expect(facilitated).toContainText('Hosted fictional Gift Tax role acceptance');
      await expect(facilitated.getByRole('heading',{name:bn?'সহায়তাকারীর তথ্য':'Facilitator information'})).toBeVisible();
    }
    expect(writes,'Read-only Gift Tax role acceptance must never submit a payment').toEqual([]);
    console.log(facilitated
      ?'PASS: hosted signed-in donor and verified account-bound facilitator previews'
      :'PASS: hosted signed-in donor preview and absent-registration facilitator denial with Step 1 recovery');
  }finally{
    await accountPage.close();
  }
}finally{
  await browser.close();
}
console.log('PASS: nonfinancial Gift Tax production UX at desktop 1280, mobile 375 Bengali and mobile 320 English, plus fictional signed-in role acceptance');
