import {expect, test} from '@playwright/test';
import {DEMO_USERS} from '../../src/data/demoUsers';
import {demoTaxpayerFixtureForTin} from '../../src/data/demoTaxpayerCatalogue';
import {assertGiftSamplePdf,assertGiftSamplePrint} from './giftTaxSampleDocumentChecks';

for (const locale of ['en', 'bn'] as const) {
  test('Other Tax routes to Gift Tax payer-role journey in ' + locale, async ({page}) => {
    await page.emulateMedia({reducedMotion: 'reduce'});
    await page.goto(locale === 'bn' ? '/?action=home-2&lang=bn' : '/?action=home-2&lang=en');
    const bn = locale === 'bn';
    const hero = page.getByTestId('home2-root');
    await hero.getByRole('button', {name: bn ? 'অন্যান্য কর' : 'Other Tax'}).click();
    const entry = page.locator('.taxpay-modal[data-public-service="login"]');
    await expect(entry.locator('.taxpayer-login-dialog')).toBeVisible();
    await entry.getByRole('button', {name: bn ? 'ওয়াক-ইন পেমেন্ট' : 'Walk-in Payment'}).click();
    const chooser = page.getByTestId('other-tax-chooser');
    const chooserDialog = page.getByRole('dialog', {name: bn ? 'অন্যান্য কর পরিশোধ' : 'Other tax payments'});
    await expect(chooserDialog.locator('.taxpay-modal__footer')).toHaveCount(0);
    await expect(chooserDialog.locator('.taxpay-modal__title')).toHaveCSS('text-align', 'left');
    await expect(chooser.getByRole('button', {name: /Travel Tax|ভ্রমণ কর/i})).toBeVisible();
    await chooser.getByRole('button', {name: /Gift Tax|দানকর/i}).click();

    const gift = page.getByRole('dialog', {name: bn ? 'দানকর' : 'Gift Tax'});
    await expect(gift.getByTestId('gift-tax-entry-form')).toBeVisible();
    await expect(gift.locator('.taxpay-modal__title')).toHaveText(bn?'দানকর':'Gift tax');
    await expect(gift.locator('#gift-tax-amount')).toHaveCount(0);
    const nextDetails = gift.getByRole('button', {name: bn ? 'দান ও করের তথ্যে এগিয়ে যান' : 'Continue to Gift & Tax Information'});
    await expect(nextDetails).toBeDisabled();
    await expect(gift.getByTestId('gift-tax-declared-role')).toHaveCount(0);
    await expect(gift.getByTestId('gift-tax-claim-exemption')).toHaveCount(0);
    await expect(gift.getByTestId('gift-donee-section')).toHaveCount(0);

    const donor = gift.getByTestId('gift-donor-section');
    await donor.locator('#gift-donor-tin').fill('111111111111');
    await donor.getByRole('button', {name: bn ? /খুঁজুন:/ : /Search Donor/i}).click();
    await expect(gift.getByTestId('gift-donor-result')).toBeVisible();
    await donor.getByRole('button', {name: bn ? 'দাতা যোগ করুন' : 'Add Donor'}).click();
    await expect(gift.getByTestId('gift-tax-identity-rail')).toHaveCount(0);
    await expect(gift.getByTestId('gift-tax-selected-count')).toHaveCount(0);
    await expect(donor.getByRole('heading', {name: bn ? 'দাতা' : 'Donor', exact:true})).toBeVisible();
    await expect(donor.getByTestId('gift-confirmed-donor')).toContainText('111*********');
    await expect(donor.getByTestId('gift-confirmed-donor').locator('strong').first()).toHaveText(bn?'ই*** *':'U*** *');
    await expect(donor.getByTestId('gift-confirmed-donor').locator('.gift-tax-added-hint')).toHaveCount(0);

    const donee = gift.getByTestId('gift-donee-section');
    await donee.locator('#gift-donee-tin').fill('222222222222');
    await donee.getByRole('button', {name: bn ? /খুঁজুন:/ : /Search Donee/i}).click();
    await expect(donee.getByTestId('gift-donee-next-step')).toContainText(
      bn ? 'সম্পর্ক নির্বাচন করুন' : 'Select a relationship');
    await expect(donee.getByRole('button', {name: bn ? 'গ্রহীতা যোগ করুন' : 'Add Donee'})).toBeDisabled();
    await donee.locator('#gift-donee-relationship').click();
    await page.getByRole('option', {name: bn ? 'বাবা' : 'Father'}).click();
    await expect(donee.getByRole('button', {name: bn ? 'গ্রহীতা যোগ করুন' : 'Add Donee'})).toBeEnabled();
    await expect(donee.getByTestId('gift-donee-next-step')).toContainText(
      bn ? 'সম্পর্ক নির্বাচন হয়েছে' : 'Relationship selected');
    await expect(donee.getByTestId('gift-tax-claim-exemption')).toBeVisible();
    await expect(donee.getByTestId('gift-tax-claim-exemption')).not.toBeChecked();
    await donee.getByRole('button', {name: bn ? 'গ্রহীতা যোগ করুন' : 'Add Donee'}).click();
    await expect(donee.getByRole('heading', {name: bn ? 'গ্রহীতা' : 'Donee', exact:true})).toBeVisible();
    await expect(donee.getByTestId('gift-confirmed-donee')).toContainText('222*********');
    await expect(donee.getByTestId('gift-committed-relationship')).toContainText(bn ? 'বাবা' : 'Father');
    await expect(donee.getByTestId('gift-committed-exemption')).toContainText(bn ? 'দাবি করা হয়নি' : 'Not claimed');
    // Keep both confirmed identity cards compact in the single-column Step 1 flow.
    const editor = gift.getByTestId('gift-tax-entry-form').locator('.gift-tax-main');
    await expect(editor).toHaveCSS('display', 'flex');
    const [donorBounds, doneeBounds] = await Promise.all([donor.boundingBox(), donee.boundingBox()]);
    expect(donorBounds && doneeBounds, 'Both donor and donee must render').toBeTruthy();
    if (donorBounds && doneeBounds) {
      expect(doneeBounds.y - donorBounds.y - donorBounds.height).toBeLessThanOrEqual(28);
    }
    await expect(nextDetails).toBeEnabled();
    await nextDetails.click();
    await expect(gift.getByTestId('gift-tax-details-form')).toBeVisible();
    await expect(gift.getByTestId('gift-tax-declared-role')).toHaveCount(0);
    await expect(gift.getByTestId('gift-tax-claim-exemption')).toHaveCount(0);
    await gift.locator('#gift-tax-amount').fill('2500000');
    await expect(gift.locator('#gift-tax-description')).toHaveCount(0);
    await gift.locator('#gift-tax-date').fill('2025-01-15');
    await expect(gift.locator('#gift-tax-remarks')).toHaveCount(0);
    await expect(gift.getByTestId('gift-tax-payment-summary').getByTestId('gift-details-assessment-year')).toHaveText('2025-26');
    await expect(gift.locator('.gift-tax-main').getByTestId('gift-details-assessment-year')).toHaveCount(0);
    await gift.locator('#gift-tax-date').fill('2025-07-01');
    await expect(gift.getByTestId('gift-tax-payment-summary').getByTestId('gift-details-assessment-year')).toHaveText('2026-27');
    await gift.locator('#gift-tax-date').fill('2025-01-15');
    await expect(gift.getByTestId('gift-tax-estimate')).toContainText(bn ? '২,৭২,০০০' : '2,72,000');

    await gift.getByRole('button', {name: bn ? 'আগের দানকর স্ক্রিনে ফিরুন' : 'Back to previous Gift Tax screen'}).click();
    await expect(gift.getByTestId('gift-tax-entry-form')).toBeVisible();
    await donee.getByRole('button', {name: bn ? 'গ্রহীতা সম্পাদনা করুন' : 'Edit donee'}).click();
    await donee.getByTestId('gift-tax-claim-exemption').check();
    await donee.getByRole('button', {name: bn ? 'পরিবর্তন সংরক্ষণ করুন' : 'Save changes'}).click();
    await expect(donee.getByTestId('gift-committed-exemption')).toContainText(bn ? 'শুধু নমুনার জন্য নিশ্চিত' : 'Confirmed for sample only');
    await expect(donee.getByTestId('gift-withdraw-exemption')).toHaveCount(0);
    await nextDetails.click();
    await expect(gift.getByTestId('gift-tax-estimate')).toHaveText(bn ? '৳ ০.০০' : '৳ 0.00');
    await gift.getByRole('button', {name: bn ? 'আগের দানকর স্ক্রিনে ফিরুন' : 'Back to previous Gift Tax screen'}).click();
    await donee.getByRole('button', {name: bn ? 'গ্রহীতা সম্পাদনা করুন' : 'Edit donee'}).click();
    await donee.getByTestId('gift-tax-claim-exemption').uncheck();
    await donee.getByRole('button', {name: bn ? 'সম্পাদনা বাতিল' : 'Cancel editing'}).click();
    await expect(donee.getByTestId('gift-committed-exemption')).toContainText(bn ? 'শুধু নমুনার জন্য নিশ্চিত' : 'Confirmed for sample only');
    await donee.getByRole('button', {name: bn ? 'গ্রহীতা সম্পাদনা করুন' : 'Edit donee'}).click();
    await donee.getByTestId('gift-tax-claim-exemption').uncheck();
    await donee.getByRole('button', {name: bn ? 'পরিবর্তন সংরক্ষণ করুন' : 'Save changes'}).click();
    await expect(donee.getByTestId('gift-committed-exemption')).toContainText(bn ? 'দাবি করা হয়নি' : 'Not claimed');
    await nextDetails.click();
    await expect(gift.locator('#gift-tax-amount')).toHaveValue('2500000');
    await expect(gift.getByTestId('gift-tax-estimate')).toContainText(bn ? '২,৭২,০০০' : '2,72,000');
    await gift.getByRole('button', {name: bn ? 'পরিশোধকারীর তথ্যে এগিয়ে যান' : 'Continue to Payer Details'}).click();
    const payer=gift.getByTestId('gift-tax-payer-stage');
    await expect(payer).toBeVisible();
    const roles=payer.getByTestId('gift-tax-declared-role');
    await expect(roles.getByRole('radio')).toHaveCount(2);
    const donorRole=roles.getByRole('radio',{name:bn?'দাতা':'Donor',exact:true});
    const facilitatorRole=roles.getByRole('radio',{name:bn?'সহায়তাকারী':'Facilitator',exact:true});
    await expect(roles.locator('#gift-role-donor-hint')).toHaveText(bn?'আমি এই দান করছি।':'I am giving this gift.');
    await expect(roles.locator('#gift-role-facilitator-hint')).toHaveText(bn?'আমি দাতাকে সহায়তা করছি।':'I am assisting the donor.');
    await expect(donorRole).toBeChecked();
    await expect(payer.locator('#gift-review-payer-name')).toHaveValue(bn?'ইউজার 1':'User 1');
    await expect(payer.locator('#gift-review-payer-name')).toHaveAttribute('readonly','');
    await expect(payer.locator('#gift-review-payer-tin')).toHaveAttribute('readonly','');
    await facilitatorRole.check();
    await expect(payer.locator('#gift-review-payer-name')).toBeEditable();
    await expect(payer.locator('#gift-review-payer-name')).toHaveValue('');
    await expect(payer.locator('#gift-review-payer-tin')).toBeEditable();
    await donorRole.check();
    await expect(payer.locator('#gift-review-payer-name')).toHaveValue(bn?'ইউজার 1':'User 1');
    await expect(payer.locator('#gift-review-payer-tin')).toHaveValue('111111111111');
    await payer.locator('#gift-review-phone').fill('01712345678');
    const remarksField=payer.locator('#gift-tax-final-remarks');
    const unit=bn?'ক':'a';
    await expect(payer.getByTestId('payment-remarks-counter')).toHaveText(bn?'০/৪৫০':'0/450');
    for(const length of [449,450,451]){
      const value=unit.repeat(length);
      await remarksField.fill(value);
      const expectedLength=Math.min(length,450);
      await expect(remarksField).toHaveValue(unit.repeat(expectedLength));
      await expect(payer.getByTestId('payment-remarks-counter')).toHaveText(
        bn?`${new Intl.NumberFormat('bn-BD',{useGrouping:false}).format(expectedLength)}/৪৫০`:`${expectedLength}/450`);
      if(length===451){
        await expect(payer.getByTestId('payment-remarks-validation')).toHaveCount(1);
        await expect(remarksField).toHaveAttribute('aria-describedby','gift-remarks-limit');
      }
    }
    await remarksField.fill('Gift tax review');
    await expect(payer.locator('#gift-review-reference')).toHaveCount(0);
    await gift.getByRole('button', {name: bn ? 'চূড়ান্ত পর্যালোচনায় এগিয়ে যান' : 'Continue to Final Preview'}).click();
    await expect(gift.getByTestId('gift-tax-review')).toBeVisible();
    await expect(gift.getByTestId('gift-tax-review').locator('input,textarea')).toHaveCount(0);
    await expect(gift.getByTestId('gift-tax-review')).toContainText('Gift tax review');
    await expect(gift.getByTestId('gift-role-preview')).toHaveText(bn?'দাতা':'Donor');
    await expect(gift.getByTestId('gift-preview-zone')).toHaveText(demoTaxpayerFixtureForTin('111111111111')!.jurisdiction.taxZone);
    await expect(gift.getByTestId('gift-preview-circle')).toHaveText(DEMO_USERS.user1.taxCircle);
    await expect(gift.getByTestId('gift-tax-review')).toContainText(bn ? 'বাবা' : 'Father');
    await expect(gift.getByRole('button', {name: bn ? 'দানের তথ্য সম্পাদনা' : 'Edit gift information'})).toBeVisible();
    await expect(gift.getByTestId('gift-tax-review')).toContainText(bn ? 'মাধ্যম' : 'Through');
    await expect(gift.getByTestId('gift-tax-review')).toContainText(bn ? 'যার পক্ষে' : 'On behalf of');
    await expect(gift.getByTestId('gift-tax-review-complete')).toContainText(bn ? 'কোনো টাকা কাটা হয়নি' : 'No money was charged');
    await expect(page.locator('.receipt-view')).toHaveCount(0);
    await gift.getByRole('button', {name: bn ? 'পর্যালোচনা বন্ধ করুন' : 'Close preview'}).click();
    const discard = page.getByTestId('walkin-payment-exit-overlay');
    await expect(discard).toBeVisible();
    await discard.getByRole('button', {name: bn ? 'সম্পাদনা চালিয়ে যান' : 'Keep editing'}).click();
    await expect(gift.getByTestId('gift-tax-review')).toBeVisible();
    await gift.getByRole('button', {name: bn ? 'পর্যালোচনা বন্ধ করুন' : 'Close preview'}).click();
    await discard.getByRole('button', {name: bn ? 'কর পরিশোধ বাদ দিন' : 'Discard tax payment'}).click();
    await expect(gift).toHaveCount(0);

    await hero.getByRole('button', {name: bn ? 'অন্যান্য কর' : 'Other Tax'}).click();
    await entry.getByRole('button', {name: bn ? 'ওয়াক-ইন পেমেন্ট' : 'Walk-in Payment'}).click();
    await page.getByTestId('other-tax-chooser').getByRole('button', {name: /Travel Tax|ভ্রমণ কর/i}).click();
    await expect(page.getByRole('dialog', {name: bn ? /ভ্রমণ কর/ : /Travel tax/i})).toBeVisible();
  });

  test('Gift Tax does not accept missing or duplicated identities in ' + locale, async ({page}) => {
    await page.goto(locale === 'bn' ? '/?action=home-2&lang=bn' : '/?action=home-2&lang=en');
    const bn = locale === 'bn';
    await page.getByTestId('home2-root')
      .getByRole('button', {name: bn ? 'অন্যান্য কর' : 'Other Tax'}).click();
    await page.locator('.taxpay-modal[data-public-service="login"]')
      .getByRole('button', {name: bn ? 'ওয়াক-ইন পেমেন্ট' : 'Walk-in Payment'}).click();
    await page.getByTestId('other-tax-chooser').getByRole('button', {name: /Gift Tax|দানকর/i}).click();
    const gift = page.getByRole('dialog', {name: bn ? 'দানকর' : 'Gift Tax'});
    const donor = gift.getByTestId('gift-donor-section');
    const donee = gift.getByTestId('gift-donee-section');
    await donor.locator('#gift-donor-tin').fill('111111111111');
    await donor.getByRole('button', {name: bn ? /খুঁজুন:/ : /Search Donor/i}).click();
    await donor.getByRole('button', {name: bn ? 'দাতা যোগ করুন' : 'Add Donor'}).click();
    await donee.locator('#gift-donee-tin').fill('111111111111');
    await donee.getByRole('button', {name: bn ? /খুঁজুন:/ : /Search Donee/i}).click();
    await donee.locator('#gift-donee-relationship').click();
    await page.getByRole('option', {name: bn ? 'বাবা' : 'Father'}).click();
    await expect(donee.getByRole('button', {name: bn ? 'গ্রহীতা যোগ করুন' : 'Add Donee'})).toBeEnabled();
    await donee.getByRole('button', {name: bn ? 'গ্রহীতা যোগ করুন' : 'Add Donee'}).click();
    await expect(donee.getByRole('alert')).toBeVisible();
    const nextDetails = gift.getByRole('button', {name: bn ? 'দান ও করের তথ্যে এগিয়ে যান' : 'Continue to Gift & Tax Information'});
    await expect(nextDetails).toBeDisabled();
    // Donor removal must hide donee entry; never permit an orphan donee.
    await gift.getByRole('button', {name: bn ? 'সরান: দাতা' : 'Remove Donor', exact: true}).click();
    await expect(donee).toHaveCount(0);
    await expect(donor.getByTestId('gift-confirmed-donor')).toHaveCount(0);
    await expect(gift.getByTestId('gift-tax-undo')).toBeVisible();
    await expect(nextDetails).toBeDisabled();
    const search = donor.getByRole('button', {name: bn ? /খুঁজুন:/ : /Search Donor/i});
    await donor.locator('#gift-donor-tin').fill('123');
    await expect(search).toBeDisabled();
    await donor.locator('#gift-donor-tin').fill('123456789012');
    await search.click();
    await expect(donor.getByRole('alert')).toBeVisible();
    await expect(donor.getByTestId('gift-donor-result')).toHaveCount(0);
    await expect(nextDetails).toBeDisabled();
    await donor.locator('#gift-donor-tin').fill('222222222222');
    await search.click();
    await donor.getByRole('button', {name: bn ? 'দাতা যোগ করুন' : 'Add Donor'}).click();
    await expect(gift.getByTestId('gift-tax-undo')).toHaveCount(0);
    await expect(donee.locator('#gift-donee-tin')).toHaveValue('');
    await expect(donee.getByTestId('gift-donee-result')).toHaveCount(0);
    await donee.locator('#gift-donee-tin').fill('111111111111');
    await donee.getByRole('button', {name: bn ? /খুঁজুন:/ : /Search Donee/i}).click();
    await donee.locator('#gift-donee-relationship').click();
    await page.getByRole('option', {name: bn ? 'বাবা' : 'Father'}).click();
    await donee.getByRole('button', {name: bn ? 'গ্রহীতা যোগ করুন' : 'Add Donee'}).click();
    await expect(donor.getByTestId('gift-confirmed-donor')).toBeVisible();
    await expect(donee.getByTestId('gift-confirmed-donee')).toBeVisible();
    await expect(nextDetails).toBeEnabled();
  });
}


test('Gift Tax Others needs a description and close uses the shared walk-in confirmation', async ({page}) => {
  await page.goto('/?action=landing&lang=en');
  await page.getByTestId('home2-root').getByRole('button', {name:'Other Tax'}).click();
  await page.locator('.taxpay-modal[data-public-service="login"]').getByRole('button', {name:'Walk-in Payment'}).click();
  await page.getByTestId('other-tax-chooser').getByRole('button', {name:/Gift Tax/i}).click();
  const gift = page.getByRole('dialog', {name:'Gift Tax'});
  const donor=gift.getByTestId('gift-donor-section');
  await donor.locator('#gift-donor-tin').fill('111111111111');
  await donor.getByRole('button',{name:/Search Donor/i}).click();
  await donor.getByRole('button',{name:'Add Donor'}).click();
  const donee = gift.getByTestId('gift-donee-section');
  await donee.locator('#gift-donee-tin').fill('222222222222');
  await donee.getByRole('button', {name:/Search Donee/i}).click();
  await donee.locator('#gift-donee-relationship').click();
  await page.getByRole('option', {name:/Others — specify/}).click();
  await expect(donee.getByRole('button', {name:'Add Donee'})).toBeDisabled();
  await donee.locator('#gift-donee-other').fill('Cousin');
  await expect(donee.getByRole('button', {name:'Add Donee'})).toBeEnabled();
  await donee.getByRole('button', {name: 'Add Donee'}).click();
  await expect(gift.getByTestId('gift-confirmed-donee')).toContainText('Cousin');
  await gift.getByRole('button', {name: 'Close Gift Tax'}).click();
  const confirmation = page.getByTestId('walkin-payment-exit-overlay');
  await expect(confirmation).toBeVisible();
  await confirmation.getByRole('button', {name: 'Keep editing'}).click();
  await expect(gift.getByTestId('gift-confirmed-donee')).toContainText('Cousin');
  await gift.getByRole('button', {name: 'Close Gift Tax'}).click();
  await confirmation.getByRole('button', {name: 'Discard tax payment'}).click();
  await expect(gift).toHaveCount(0);
});


for (const language of ['en', 'bn'] as const) {
  test('Gift Tax edit/Cancel/Undo never silently drops a selected identity (' + language + ')', async ({page}) => {
    const bn = language === 'bn';
    await page.goto('/?action=landing&lang=' + language);
    await page.getByTestId('home2-root')
      .getByRole('button', {name: bn ? 'অন্যান্য কর' : 'Other Tax'}).click();
    await page.locator('.taxpay-modal[data-public-service="login"]')
      .getByRole('button', {name: bn ? 'ওয়াক-ইন পেমেন্ট' : 'Walk-in Payment'}).click();
    await page.getByTestId('other-tax-chooser').getByRole('button', {name: /Gift Tax|দানকর/i}).click();
    const gift = page.getByRole('dialog', {name: bn ? 'দানকর' : 'Gift Tax'});
    const donor = gift.getByTestId('gift-donor-section');
    await expect(gift.getByTestId('gift-tax-identity-rail')).toHaveCount(0);
    await expect(gift.getByTestId('gift-tax-selected-count')).toHaveCount(0);
    await donor.locator('#gift-donor-tin').fill('111111111111');
    await donor.getByRole('button', {name: bn ? /খুঁজুন:/ : /Search Donor/i}).click();
    await donor.getByRole('button', {name: bn ? 'দাতা যোগ করুন' : 'Add Donor'}).click();
    await expect(donor.getByTestId('gift-confirmed-donor').locator('strong').first()).toHaveText(bn?'ই*** *':'U*** *');
    await expect(donor.getByTestId('gift-confirmed-donor')).toContainText('111*********');

    await donor.getByRole('button', {name: bn ? 'দাতা সম্পাদনা করুন' : 'Edit donor'}).click();
    await expect(donor.locator('#gift-donor-tin')).toHaveValue('111111111111');
    await donor.locator('#gift-donor-tin').fill('333333333333');
    await donor.getByRole('button', {name: bn ? 'সম্পাদনা বাতিল' : 'Cancel editing'}).click();
    await expect(donor.getByTestId('gift-confirmed-donor')).toBeVisible();
    await expect(donor.getByTestId('gift-confirmed-donor').locator('strong').first()).toHaveText(bn?'ই*** *':'U*** *');
    await expect(donor.getByTestId('gift-confirmed-donor')).toContainText('111*********');

    await donor.getByRole('button', {name: bn ? 'দাতা সম্পাদনা করুন' : 'Edit donor'}).click();
    await donor.locator('#gift-donor-tin').fill('333333333333');
    await donor.getByRole('button', {name: bn ? /খুঁজুন:/ : /Search Donor/i}).click();
    await donor.getByRole('button', {name: bn ? 'পরিবর্তন সংরক্ষণ করুন' : 'Save changes'}).click();
    await expect(donor.getByTestId('gift-confirmed-donor').locator('strong').first()).toHaveText(bn?'ই*** *':'U*** *');
    await expect(donor.getByTestId('gift-confirmed-donor')).toContainText('333*********');
    await donor.getByRole('button', {name: bn ? 'সরান: দাতা' : 'Remove Donor'}).click();
    await expect(donor.getByTestId('gift-confirmed-donor')).toHaveCount(0);
    await expect(gift.getByTestId('gift-tax-undo')).toBeVisible();
    await gift.getByTestId('gift-tax-undo').click();
    await expect(donor.getByTestId('gift-confirmed-donor').locator('strong').first()).toHaveText(bn?'ই*** *':'U*** *');
    await expect(donor.getByTestId('gift-confirmed-donor')).toContainText('333*********');
    await expect(gift.getByTestId('gift-tax-undo')).toHaveCount(0);
  });

  test('Gift Tax date errors and relationship popup keyboard are accessible (' + language + ')', async ({page}) => {
    const bn = language === 'bn';
    await page.goto('/?action=landing&lang=' + language);
    await page.getByTestId('home2-root')
      .getByRole('button', {name: bn ? 'অন্যান্য কর' : 'Other Tax'}).click();
    await page.locator('.taxpay-modal[data-public-service="login"]')
      .getByRole('button', {name: bn ? 'ওয়াক-ইন পেমেন্ট' : 'Walk-in Payment'}).click();
    await page.getByTestId('other-tax-chooser').getByRole('button', {name: /Gift Tax|দানকর/i}).click();
    const gift = page.getByRole('dialog', {name: bn ? 'দানকর' : 'Gift Tax'});
    await expect(gift.locator('.taxpay-modal__progress')).toHaveAttribute('aria-label',
      bn ? 'পেমেন্টের অগ্রগতি' : 'Payment progress');
    await expect(gift.locator('.taxpay-modal__progress')).toHaveAttribute('aria-valuetext',
      bn ? '৩ ধাপের ১ নম্বর ধাপ' : 'Step 1 of 3');
    const donor = gift.getByTestId('gift-donor-section');
    await donor.locator('#gift-donor-tin').fill('111111111111');
    await donor.getByRole('button', {name: bn ? /খুঁজুন:/ : /Search Donor/i}).click();
    await donor.getByRole('button', {name: bn ? 'দাতা যোগ করুন' : 'Add Donor'}).click();
    const donee = gift.getByTestId('gift-donee-section');
    await donee.locator('#gift-donee-tin').fill('222222222222');
    await donee.getByRole('button', {name: bn ? /খুঁজুন:/ : /Search Donee/i}).click();
    const chooser = donee.locator('#gift-donee-relationship');
    await chooser.click();
    await page.getByRole('option', {name: bn ? 'বাবা' : 'Father'}).click();
    await chooser.click();
    const search = page.getByRole('combobox', {name: bn ? 'সম্পর্ক খুঁজুন' : 'Search relationships'});
    await expect(search).toBeFocused();
    await search.press('Tab');
    await expect(donee.getByTestId('gift-tax-claim-exemption')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(donee.getByTestId('gift-exemption-info')).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(donee.getByRole('button', {name: bn ? 'গ্রহীতা যোগ করুন' : 'Add Donee'})).toBeFocused();
    await chooser.click();
    await search.press('Shift+Tab');
    // Native reverse Tab reaches the adjacent search-result Reveal TIN control,
    // rather than skipping that keyboard-accessible identity privacy action.
    await expect(donee.getByRole('button', {name: bn ? 'টিআইএন দেখুন' : 'Reveal TIN'})).toBeFocused();
    await donee.getByRole('button', {name: bn ? 'গ্রহীতা যোগ করুন' : 'Add Donee'}).click();
    await gift.getByRole('button', {name: bn ? 'দান ও করের তথ্যে এগিয়ে যান' : 'Continue to Gift & Tax Information'}).click();
    await gift.locator('#gift-tax-amount').fill('2500000');
    await gift.getByRole('button', {name: bn ? 'পরিশোধকারীর তথ্যে এগিয়ে যান' : 'Continue to Payer Details'}).click();
    const date = gift.locator('#gift-tax-date');
    await expect(date).toBeFocused();
    await expect(date).toHaveAttribute('aria-invalid', 'true');
    await expect(date).toHaveAttribute('aria-describedby', 'gift-tax-date-error');
    await expect(gift.locator('#gift-tax-date-error')).toBeVisible();
    await date.fill('2025-01-15');
    await expect(date).toHaveAttribute('aria-invalid', 'false');
    await gift.getByRole('button', {name: bn ? 'পরিশোধকারীর তথ্যে এগিয়ে যান' : 'Continue to Payer Details'}).click();
    await gift.locator('#gift-review-phone').fill('01712345678');
    await gift.getByRole('button', {name: bn ? 'চূড়ান্ত পর্যালোচনায় এগিয়ে যান' : 'Continue to Final Preview'}).click();
    await expect(gift.getByTestId('gift-tax-review')).toBeVisible();
  });
}


/** Additional GT-09 acceptance in the local public browser suite only.
 * The walk-in path uses the isolated browser-local demo repository and never
 * submits to a hosted financial API. */
for (const locale of ['en','bn'] as const) for (const zero of [true,false]) {
  test('Gift Tax local walk-in donor '+(zero?'zero':'positive')+' result '+locale, async ({page,baseURL})=>{
    test.setTimeout(60_000);
    const origin=new URL(baseURL??'');
    if(origin.protocol!=='http:'||!['127.0.0.1','localhost','[::1]'].includes(origin.hostname))
      throw new Error('Gift Tax sample result test requires the local application');
    const bn=locale==='bn';
    const disconnectedStore=()=>page.evaluate(()=>{
      const raw=localStorage.getItem('sohojkor.disconnected-demo-repository.v1');
      return raw?JSON.parse(raw) as {transactions:Array<{service:string;status:string;simulationOnly:boolean;totalMinor:number;
        payer:{kind:string;id:string};allocations:Array<{recipient:string|null;assessmentYear:string;amountMinor:number;
          zone:string|null;circle:string|null;range:string|null}>}>}:{transactions:[]};
    });
    const financialRequests:string[]=[];
    await page.route('**/*',async route=>{
      const request=route.request(),url=new URL(request.url());
      if(url.origin!==origin.origin&&!['GET','HEAD','OPTIONS'].includes(request.method())){
        if(/payment|gift|challan|credit|ledger|receipt/i.test(url.pathname))
          financialRequests.push(request.method()+' '+url.pathname);
        await route.abort();return;
      }
      await route.continue();
    });
    await page.emulateMedia({reducedMotion:'reduce'});
    await page.goto('/?action=landing&lang='+locale);
    await page.getByTestId('home2-root').getByRole('button',{name:bn?'অন্যান্য কর':'Other Tax'}).click();
    await page.locator('.taxpay-modal[data-public-service="login"]').getByRole('button',{name:bn?'ওয়াক-ইন পেমেন্ট':'Walk-in Payment'}).click();
    await page.getByTestId('other-tax-chooser').getByRole('button',{name:/Gift Tax|দানকর/i}).click();
    const gift=page.getByRole('dialog',{name:bn?'দানকর':'Gift Tax'});
    await expect(gift.getByTestId('gift-tax-declared-role')).toHaveCount(0);
    const donor=gift.getByTestId('gift-donor-section'),donee=gift.getByTestId('gift-donee-section');
    await donor.locator('#gift-donor-tin').fill('111111111111');
    await donor.getByRole('button',{name:bn?/খুঁজুন:/:/Search Donor/i}).click();
    await donor.getByRole('button',{name:bn?'দাতা যোগ করুন':'Add Donor'}).click();
    await donee.locator('#gift-donee-tin').fill('222222222222');
    await donee.getByRole('button',{name:bn?/খুঁজুন:/:/Search Donee/i}).click();
    await donee.locator('#gift-donee-relationship').click();
    await page.getByRole('option',{name:bn?'বাবা':'Father',exact:true}).click();
    if(zero)await donee.getByTestId('gift-tax-claim-exemption').check();
    await donee.getByRole('button',{name:bn?'গ্রহীতা যোগ করুন':'Add Donee'}).click();
    await gift.getByRole('button',{name:bn?'দান ও করের তথ্যে এগিয়ে যান':'Continue to Gift & Tax Information'}).click();
    await gift.locator('#gift-tax-date').fill('2025-01-15');
    await gift.locator('#gift-tax-amount').fill('2500000');
    await expect(gift.getByTestId('gift-tax-claim-exemption')).toHaveCount(0);
    await gift.locator('.taxpay-modal__footer .tax-service-choice__continue').click();
    const payer=gift.getByTestId('gift-tax-payer-stage');
    if(!zero){
      await expect(payer).toBeVisible();
      const roleGroup=payer.getByTestId('gift-tax-declared-role');
      await expect(roleGroup.getByRole('radio',{name:bn?'দাতা':'Donor',exact:true})).toBeChecked();
      await expect(roleGroup.locator('#gift-role-donor-hint')).toHaveText(bn?'আমি এই দান করছি।':'I am giving this gift.');
      await expect(payer.locator('#gift-review-payer-name')).toHaveValue(bn?'ইউজার 1':'User 1');
      await payer.locator('#gift-review-phone').fill('01712345678');
      await gift.getByRole('button',{name:bn?'চূড়ান্ত পর্যালোচনায় এগিয়ে যান':'Continue to Final Preview'}).click();
    }
    await expect(payer).toHaveCount(0);
    const review=gift.getByTestId('gift-tax-review');
    await expect(review).toBeVisible();
    if(zero)await expect(review.getByTestId('gift-role-preview')).toHaveCount(0);
    else await expect(review.getByTestId('gift-role-preview')).toHaveText(bn?'দাতা':'Donor');
    await expect(review.getByTestId('gift-preview-donor')).toContainText('111*********');
    await expect(review.getByTestId('gift-preview-donee')).toContainText('222*********');
    await expect(review.getByTestId('gift-preview-zone')).toHaveText(demoTaxpayerFixtureForTin('111111111111')!.jurisdiction.taxZone);
    await expect(review.getByTestId('gift-preview-payable')).toHaveText(
      '৳ '+new Intl.NumberFormat(bn?'bn-BD':'en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}).format(zero?0:272000));
    if(zero){
      expect((await disconnectedStore()).transactions.filter(tx=>tx.service==='GIFT_TAX')).toHaveLength(0);
      await gift.getByRole('button',{name:bn?'নমুনা সনদ তৈরি করুন':'Generate Sample Certificate'}).click();
    }else{
      await gift.getByRole('button',{name:bn?'পেমেন্ট করুন':'Make payment',exact:true}).click();
      await gift.getByRole('button',{name:bn?'অনলাইনে পরিশোধ':'Pay online'}).click();
      await gift.getByRole('button',{name:bn?'মোবাইল ব্যাংকিং':'Mobile banking'}).click();
      await gift.getByRole('radio',{name:'bKash'}).check();
      await gift.locator('.payment-review__ack input[type=checkbox]').check();
      await gift.getByRole('button',{name:bn?'নমুনা পেমেন্ট নিশ্চিত করুন':'Confirm sample payment'}).click();
      const result=gift.getByTestId('gift-tax-payment-result');
      await expect(result).toContainText(bn?'পেমেন্ট রেকর্ড সংরক্ষিত':'Payment record saved');
      await expect(result).toContainText('SIM-GIFT-');
      const savedTransactions=(await disconnectedStore()).transactions.filter(tx=>tx.service==='GIFT_TAX');
      expect(savedTransactions).toHaveLength(1);
      expect(savedTransactions[0]).toMatchObject({service:'GIFT_TAX',status:'COMPLETED',simulationOnly:true,totalMinor:27200000,
        payer:{kind:'guest'},allocations:[{recipient:'user1',assessmentYear:'2025-26',amountMinor:27200000,
          zone:'Taxes Zone 1',circle:'circle-1',range:'Range-1'}]});
      const guestSession=await page.evaluate(()=>sessionStorage.getItem('taxpay-guest-simulation-session'));
      expect(savedTransactions[0].payer.id).toBe(guestSession);
      const paymentReference=await result.locator('.payment-lifecycle__reference-value').innerText();
      await gift.getByRole('button',{name:bn?'নমুনা সনদ দেখুন':'View sample certificate'}).click();
      await page.reload({waitUntil:'domcontentloaded'});
      await page.getByTestId('home2-root').getByRole('button',{name:bn?'অন্যান্য কর':'Other Tax'}).click();
      await page.locator('.taxpay-modal[data-public-service="login"]').getByRole('button',{name:bn?'ওয়াক-ইন পেমেন্ট':'Walk-in Payment'}).click();
      await page.getByTestId('other-tax-chooser').getByRole('button',{name:/Gift Tax|দানকর/i}).click();
      const recoveredResult=page.getByTestId('gift-tax-payment-result');
      await expect(recoveredResult).toContainText(bn?'পেমেন্ট রেকর্ড সংরক্ষিত':'Payment record saved');
      await expect(recoveredResult.locator('.payment-lifecycle__reference-value')).toHaveText(paymentReference);
      expect((await disconnectedStore()).transactions.filter(tx=>tx.service==='GIFT_TAX')).toHaveLength(1);
      await gift.getByRole('button',{name:bn?'নমুনা সনদ দেখুন':'View sample certificate'}).click();
    }
    const sample=gift.getByTestId('gift-tax-sample-certificate');
    await expect(sample).toBeVisible();
    await expect(sample.getByTestId('gift-tax-sample-disclosure')).toContainText(bn?'সরকারি সনদ নয়':'NOT AN OFFICIAL CERTIFICATE');
    await expect(sample).toContainText('111*********');
    await expect(sample).toContainText('222*********');
    if(zero)await expect(sample).not.toContainText('SIM-GIFT-');
    else await expect(sample).toContainText('SIM-GIFT-');
    await expect(gift.getByTestId('gift-tax-settled-documents')).toHaveCount(0);
    await assertGiftSamplePdf(page,sample,bn,test.info().outputPath('gift-tax-'+(zero?'zero':'positive')+'-sample.pdf'));
    await assertGiftSamplePrint(page,sample,bn,!zero);
    expect(financialRequests,'walk-in result must not attempt remote financial mutation').toEqual([]);
  });
}

test('Group 14: logged-out facilitator TIN lookup feedback, validation errors, and donor removal hygiene', async ({page}) => {
  await page.goto('/?action=home-2&lang=en');
  await page.getByTestId('home2-root').getByRole('button', {name: 'Other Tax'}).click();
  await page.locator('.taxpay-modal[data-public-service="login"]').getByRole('button', {name: 'Walk-in Payment'}).click();
  await page.getByTestId('other-tax-chooser').getByRole('button', {name: /Gift Tax/i}).click();
  const gift = page.getByRole('dialog', {name: 'Gift Tax'});

  // Step 1: Donor User 1, Donee User 2 (Father)
  const donor = gift.getByTestId('gift-donor-section');
  await donor.locator('#gift-donor-tin').fill('111111111111');
  await donor.getByRole('button', {name: /Search Donor/i}).click();
  await donor.getByRole('button', {name: 'Add Donor'}).click();
  const donee = gift.getByTestId('gift-donee-section');
  await donee.locator('#gift-donee-tin').fill('222222222222');
  await donee.getByRole('button', {name: /Search Donee/i}).click();
  await donee.locator('#gift-donee-relationship').click();
  await page.getByRole('option', {name: 'Father'}).click();
  await donee.getByRole('button', {name: 'Add Donee'}).click();
  await gift.getByRole('button', {name: 'Continue to Gift & Tax Information'}).click();

  // Step 2: Positive tax -> Step 5 (Payer details)
  await gift.locator('#gift-tax-date').fill('2025-07-01');
  await gift.locator('#gift-tax-amount').fill('2500000');
  await gift.getByRole('button', {name: 'Continue to Payer Details'}).click();
  const payer = gift.getByTestId('gift-tax-payer-stage');
  await expect(payer).toBeVisible();

  // Switch to Facilitator (logged out): manual fields editable, optional TIN search renders visible feedback
  await payer.getByTestId('gift-tax-declared-role').getByRole('radio', {name: 'Facilitator', exact: true}).check();
  await expect(payer.locator('#gift-review-payer-name')).toBeEditable();
  await payer.locator('#gift-review-payer-name').fill('Custom Facilitator');

  // Invalid phone, invalid email, invalid short TIN show clear validation errors
  await payer.locator('#gift-review-phone').fill('01234');
  await gift.getByRole('button', {name: 'Continue to Final Preview'}).click();
  await expect(payer).toContainText('Enter a valid Bangladeshi mobile number.');

  await payer.locator('#gift-review-phone').fill('01712345678');
  await payer.locator('#gift-review-email').fill('invalid-email');
  await gift.getByRole('button', {name: 'Continue to Final Preview'}).click();
  await expect(payer).toContainText('Enter a valid email or leave blank.');

  await payer.locator('#gift-review-email').fill('facilitator@example.test');
  await payer.locator('#gift-review-payer-tin').fill('12345');
  await gift.getByRole('button', {name: 'Continue to Final Preview'}).click();
  await expect(payer).toContainText('Use 12 or 13 digits, or leave blank.');

  // Optional facilitator TIN search: unmatched shows status, matched shows card without overwriting manual name
  await payer.locator('#gift-review-payer-tin').fill('987654321098');
  await payer.getByRole('button', {name: 'Search facilitator TIN'}).click();
  await expect(payer.getByTestId('gift-facilitator-tin-not-found')).toBeVisible();
  await expect(payer.getByTestId('gift-facilitator-tin-result')).toHaveCount(0);

  await payer.locator('#gift-review-payer-tin').fill('333333333333');
  await payer.getByRole('button', {name: 'Search facilitator TIN'}).click();
  const tinResult = payer.getByTestId('gift-facilitator-tin-result');
  await expect(tinResult).toBeVisible();
  await expect(tinResult).toContainText('Us** 3');
  await expect(tinResult).toContainText('333*********');
  await expect(payer.locator('#gift-review-payer-name')).toHaveValue('Custom Facilitator');

  // Continue to Final Preview verifies Facilitator information heading and masked TIN
  await gift.getByRole('button', {name: 'Continue to Final Preview'}).click();
  const review = gift.getByTestId('gift-tax-review');
  await expect(review).toBeVisible();
  await expect(review).toContainText('Facilitator information');
  await expect(review).toContainText('Custom Facilitator');
  await expect(review).toContainText('333*********');

  // Positive -> Zero tax -> Positive transition skips Step 5 for zero and preserves clean flow
  await review.getByRole('button', {name: 'Edit gift information'}).click();
  await gift.locator('#gift-tax-amount').fill('15000');
  await gift.getByRole('button', {name: 'Continue to Final Preview'}).click();
  await expect(gift.getByTestId('gift-tax-review')).toBeVisible();
  await expect(gift.getByTestId('gift-role-preview')).toHaveCount(0);

  // Back to Step 1 as Donor: remove donor clears stale donor phone/email draft
  await gift.getByTestId('gift-tax-review').getByRole('button', {name: 'Edit gift information'}).click();
  await gift.locator('#gift-tax-amount').fill('2500000');
  await gift.getByRole('button', {name: 'Continue to Facilitator Details'}).click();
  await payer.getByTestId('gift-tax-declared-role').getByRole('radio', {name: 'Donor', exact: true}).check();
  await payer.locator('#gift-review-phone').fill('01812345678');
  await gift.getByRole('button', {name: 'Back to previous Gift Tax screen'}).click();
  await gift.getByRole('button', {name: 'Back to previous Gift Tax screen'}).click();
  await gift.getByRole('button', {name: 'Remove Donor', exact: true}).click();
  await donor.locator('#gift-donor-tin').fill('333333333333');
  await donor.getByRole('button', {name: /Search Donor/i}).click();
  await donor.getByRole('button', {name: 'Add Donor'}).click();
  await donee.locator('#gift-donee-relationship').click();
  await page.getByRole('option', {name: 'Father'}).click();
  await donee.getByRole('button', {name: 'Save changes'}).click();
  await gift.getByRole('button', {name: 'Continue to Gift & Tax Information'}).click();
  await gift.getByRole('button', {name: 'Continue to Payer Details'}).click();
  await expect(payer.locator('#gift-review-payer-name')).toHaveValue('User 3');
  await expect(payer.locator('#gift-review-phone')).toHaveValue('');
});

test('GIFT-01: verified authenticated session fails closed without sample-review notice or Close preview button', async ({page}) => {
  const supabaseUrl = process.env.VITE_SUPABASE_URL;
  test.skip(!supabaseUrl || process.env.VITE_SUPABASE_DISABLED === 'true', 'Requires configured Supabase client to test verified authenticated Gift Tax path.');
  const hostPrefix = new URL(supabaseUrl!).hostname.split('.')[0];
  const authOwner = {
    id: '00000000-0000-4000-8000-000000000902',
    aud: 'authenticated',
    role: 'authenticated',
    email: 'gift01-auth@example.invalid',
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

  const profileFields = {
    source: 'NBR_TIN',
    sourceUpdatedAt: '2026-01-01T00:00:00Z',
    taxpayerName: 'Md. Arif Rahman',
    tin: '111111111111',
    tinType: 'Individual',
    taxesCircle: 'Circle-001',
    registeredOn: '2020-01-01',
    lastLoginAt: '2026-12-01T00:00:00Z',
    taxpayerStatus: 'Active',
    tinSubtype: 'Individual (Bangladeshi)',
    userType: 'Individual',
    localTaxpayer: 'Yes',
    mobileNumber: '01712345678',
    emailAddress: 'gift01-auth@example.invalid',
    registeredAddress: 'Dhaka',
    currentAddress: 'Dhaka',
    taxesZone: 'Taxes Zone 1',
    taxesRange: 'Range-1',
    district: 'Dhaka',
    country: 'Bangladesh',
    previousTin: null,
    certificateIssuedOn: '2020-01-01',
    certificateLastUpdatedOn: '2025-01-01',
    issuingOfficer: 'Deputy Commissioner of Taxes',
    taxOfficeAddress: 'Segunbagicha, Dhaka',
    taxOfficePhone: '02-000000',
  };

  await page.route(`${supabaseUrl}/**`, async route => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname === '/auth/v1/user') return route.fulfill({ json: authOwner });
    if (pathname === '/rest/v1/rpc/sim_my_taxpayer_profile') return route.fulfill({ json: 'user1' });
    if (pathname === '/rest/v1/taxpay_taxpayer_registration_profiles') {
      return route.fulfill({
        json: {
          account_id: 'user1',
          tin: '111111111111',
          profile: profileFields,
          revision: 1,
          updated_at: '2026-01-01T00:00:00Z',
        },
      });
    }
    return route.fulfill({ json: [] });
  });

  await page.goto('/?action=landing&lang=en');
  await page.getByTestId('home2-other').click();
  await page.getByTestId('other-tax-chooser').getByRole('button', { name: /Gift tax/i }).click();
  const gift = page.getByRole('dialog', { name: 'Gift Tax' });
  await expect(gift).toBeVisible();
  const donor = gift.getByTestId('gift-donor-section');
  const donee = gift.getByTestId('gift-donee-section');
  const donorTinInput = donor.locator('#gift-donor-tin');
  const doneeTinInput = donee.locator('#gift-donee-tin');
  await expect(donorTinInput.or(doneeTinInput)).toBeVisible();
  if (await donorTinInput.isVisible()) {
    await donorTinInput.fill('111111111111');
    await donor.getByRole('button', { name: /Search Donor/i }).click();
    await donor.getByRole('button', { name: 'Add Donor' }).click();
  }
  await doneeTinInput.fill('222222222222');
  await donee.getByRole('button', { name: /Search Donee/i }).click();
  await donee.locator('#gift-donee-relationship').click();
  await page.getByRole('option', { name: 'Father' }).click();
  await donee.getByRole('button', { name: 'Add Donee' }).click();
  await gift.getByRole('button', { name: 'Continue to Gift & Tax Information' }).click();
  await gift.locator('#gift-tax-amount').fill('2500000');
  await gift.locator('#gift-tax-date').fill('2025-01-15');
  await gift.getByRole('button', { name: 'Continue to Payer Details' }).click();
  const payerNameInput = gift.locator('#gift-review-payer-name');
  if (await payerNameInput.isEditable()) {
    await payerNameInput.fill('Verified Donor');
  }
  const phoneInput = gift.locator('#gift-review-phone');
  if (await phoneInput.isEditable()) {
    await phoneInput.fill('01712345678');
  }
  await gift.getByRole('button', { name: 'Continue to Final Preview' }).click();

  const review = gift.getByTestId('gift-tax-review');
  await expect(review).toBeVisible();
  await expect(review.getByTestId('gift-tax-review-complete')).toHaveCount(0);
  await expect(review.locator('.gift-tax-close-preview')).toHaveCount(0);

  await gift.getByRole('button', { name: 'Make payment' }).click();
  await expect(review.getByRole('alert')).toContainText('Official Gift Tax payment is not configured. No payment was initiated.');
  await expect(page.locator('.receipt-view')).toHaveCount(0);
  await expect(gift.getByTestId('gift-tax-payment-result')).toHaveCount(0);
  await expect(gift.getByRole('button', { name: 'Back to previous Gift Tax screen' })).toBeVisible();
  await gift.getByRole('button', { name: 'Close Gift Tax' }).click();
  await expect(gift).toHaveCount(0);
});

test('GT01/GT02 Step 1 candidate/committed declaration transitions, Cancel, donor replacement, and Undo hygiene', async ({page}) => {
  await page.goto('/?action=home-2&lang=en');
  await page.getByTestId('home2-root').getByRole('button', {name: 'Other Tax'}).click();
  await page.locator('.taxpay-modal[data-public-service="login"]').getByRole('button', {name: 'Walk-in Payment'}).click();
  await page.getByTestId('other-tax-chooser').getByRole('button', {name: /Gift Tax/i}).click();
  const gift = page.getByRole('dialog', {name: 'Gift Tax'});
  const donor = gift.getByTestId('gift-donor-section');
  const donee = gift.getByTestId('gift-donee-section');
  const nextDetails = gift.getByRole('button', {name: 'Continue to Gift & Tax Information'});

  // Add Donor 111
  await donor.locator('#gift-donor-tin').fill('111111111111');
  await donor.getByRole('button', {name: /Search Donor/i}).click();
  await donor.getByRole('button', {name: 'Add Donor'}).click();

  // Search Donee 222, select Father, check claim, then change relationship -> candidate claim resets
  await donee.locator('#gift-donee-tin').fill('222222222222');
  await donee.getByRole('button', {name: /Search Donee/i}).click();
  await donee.locator('#gift-donee-relationship').click();
  await page.getByRole('option', {name: 'Father', exact: true}).click();
  await donee.getByTestId('gift-tax-claim-exemption').check();
  await expect(donee.getByTestId('gift-tax-claim-status')).toContainText('Qualifying relationship declared');
  await donee.locator('#gift-donee-relationship').click();
  await page.getByRole('option', {name: 'Mother', exact: true}).click();
  await expect(donee.getByTestId('gift-tax-claim-exemption')).not.toBeChecked();

  // Check claim for Mother and Save/Add -> survives commit
  await donee.getByTestId('gift-tax-claim-exemption').check();
  await donee.getByRole('button', {name: 'Add Donee'}).click();
  await expect(donee.getByTestId('gift-committed-relationship')).toContainText('Mother');
  await expect(donee.getByTestId('gift-committed-exemption')).toContainText('Confirmed for sample only');

  // Edit Donee -> Cancel editing preserves original pair (222, Mother) & valid claim
  await donee.getByRole('button', {name: 'Edit donee'}).click();
  await expect(donee.getByTestId('gift-tax-claim-exemption')).toBeChecked();
  await donee.locator('#gift-donee-relationship').click();
  await page.getByRole('option', {name: 'Friends', exact: true}).click();
  await expect(donee.getByTestId('gift-tax-claim-exemption')).not.toBeChecked();
  await donee.getByRole('button', {name: 'Cancel editing'}).click();
  await expect(donee.getByTestId('gift-committed-relationship')).toContainText('Mother');
  await expect(donee.getByTestId('gift-committed-exemption')).toContainText('Confirmed for sample only');

  // Remove Donee -> Undo restores identity & relationship but NOT stale exemption claim
  await donee.getByRole('button', {name: 'Remove Donee', exact: true}).click();
  await expect(nextDetails).toBeDisabled();
  await gift.getByTestId('gift-tax-undo').click();
  await expect(donee.getByTestId('gift-committed-relationship')).toContainText('Mother');
  await expect(donee.getByTestId('gift-committed-exemption')).toContainText('Not claimed');
  await expect(donee.getByTestId('gift-withdraw-exemption')).toHaveCount(0);

  // Re-claim via Edit donee -> Save changes, then replace Donor -> invalidates relationship & clears claim
  await donee.getByRole('button', {name: 'Edit donee'}).click();
  await donee.getByTestId('gift-tax-claim-exemption').check();
  await donee.getByRole('button', {name: 'Save changes'}).click();
  await expect(donee.getByTestId('gift-committed-exemption')).toContainText('Confirmed for sample only');

  await donor.getByRole('button', {name: 'Edit donor'}).click();
  await expect(donee).toHaveCount(0);
  await donor.locator('#gift-donor-tin').fill('333333333333');
  await donor.getByRole('button', {name: /Search Donor/i}).click();
  await donor.getByRole('button', {name: 'Save changes'}).click();
  await expect(donee.getByTestId('gift-confirmed-donee')).toHaveCount(0);
  await expect(nextDetails).toBeDisabled();
  await expect(donee.getByTestId('gift-donee-classification')).toBeVisible();
  await donee.locator('#gift-donee-relationship').click();
  await page.getByRole('option', {name: 'Siblings', exact: true}).click();
  await expect(donee.getByTestId('gift-tax-claim-exemption')).not.toBeChecked();
  await expect(donee.getByTestId('gift-donee-classification')).toContainText('full sibling');
  await donee.getByRole('button', {name: 'Save changes'}).click();
  await expect(donee.getByTestId('gift-committed-exemption')).toContainText('Full brother or sister declaration required');
  await expect(nextDetails).toBeEnabled();
});

