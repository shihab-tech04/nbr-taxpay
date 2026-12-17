import { testLoginTin } from '../testLoginTin';
import { expectTaxHeadSpacing } from './payment-head-spacing-assertion';
import { expect, test, type Page } from '@playwright/test';
import {mockSubmittedPaymentSqlReadback} from './mock-submitted-payment-readback';
import { enterTaxPayService, ensureNewPaymentEntry, openLegacyTaxServiceChoice } from './pay-tax-entry-helper';
import { recordWs1BrowserOrigin } from './ws1-browser-origin-evidence';
import { assertAccountDraftFooter } from './account-draft-footer-assertion';

const getFlow = async (page: import('@playwright/test').Page) => {
  await page.goto('/?action=landing');
  await openLegacyTaxServiceChoice(page);
  const dialog = page.getByRole('dialog', { name: 'Pay Tax' });
  await enterTaxPayService(dialog, 'OTHER_TAX_PAYMENT', 'OTHER');
  return dialog;
};

async function mockSignedInOtherTax(page: Page, writes: string[], language: 'en' | 'bn' = 'en', relationship: 'SELF' | 'OTHER' = 'OTHER', unified = false, frequentHistory = false) {
  let sessionLanguage: 'en' | 'bn' = 'en';
  await page.route('**/functions/v1/demo-story1-taxpay/profile-history?**', route=>{
    const payer=route.request().headers()['x-taxpay-guest-capability'];
    const rows=frequentHistory&&payer==='A'.repeat(43) ? [20,21].map(day=>({id:'SIM-'+day,transactionId:'00000000-0000-4000-8000-0000000000'+day,payer:'user1',state:'SIMULATED',createdAt:'2026-11-'+day+'T10:00:00Z',simulationOnly:true,totalMinor:10000,reviewStatus:'MIRRORED_TO_OFFICE',events:[],allocations:[{id:'line-'+day,lineNo:1,beneficiary:'user1',category:'TAX_WITH_RETURN',assessmentYear:'2026-27',amountMinor:10000,headId:125,economicCode:'74'}]})) : [];
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,simulationOnly:true,data:rows})});
  });
  const list={id:'00000000-0000-4000-8000-000000000001',name:'Family',created_at:'2026-01-01T00:00:00Z'};
  const people=[
    {id:'00000000-0000-4000-8000-000000000002',list_id:list.id,tin:'222222222222',display_name:'Saved Taxpayer Two',tag:'friends_family',relationship:'father',created_at:list.created_at,updated_at:list.created_at},
    {id:'00000000-0000-4000-8000-000000000003',list_id:list.id,tin:'333333333333',display_name:'Saved Taxpayer Three',tag:'clients',relationship:null,created_at:list.created_at,updated_at:list.created_at},
  ];
  await page.route('**/functions/v1/demo-story1-taxpay/authorizations?actor=user1',route=>route.fulfill({
    status:200,contentType:'application/json',body:JSON.stringify({success:true,data:[],simulationOnly:true})
  }));
  await page.route('**/functions/v1/taxpay-guest-beneficiaries',async route=>{
    const body=route.request().postDataJSON() as {action?:string;offset?:number;limit?:number;key?:string;value?:string};
    let data:unknown;
    if(body.action==='demo-login') data={language:'en',selectedListId:null,paymentSessionId:'00000000-0000-4000-8000-000000000099',profileId:'user1',capability:'A'.repeat(43)};
    else if(body.action==='demo-settings') {
      if(body.key==='language' && (body.value==='bn'||body.value==='en')) sessionLanguage=body.value;
      data={language:sessionLanguage,selectedListId:null,paymentSessionId:'00000000-0000-4000-8000-000000000099'};
    }
    else if(body.action==='open') data={active:true};
    else if(body.action==='lists') data=[list];
    else if(body.action==='people') data=people.slice(body.offset??0,(body.offset??0)+(body.limit??500));
    // Signed-in payment entry reads saved drafts independently of the beneficiary
    // address book. A read must not be counted as a beneficiary write.
    else if(body.action==='payment-draft-list') data=[];
    else if(body.action==='demo-registration') {
      expect(route.request().headers()['x-taxpay-guest-capability']).toBe('A'.repeat(43));
      expect((body as {profileId?:string}).profileId).toBe('user1');
      data={accountId:'user1',tin:'123456789012',revision:1,updatedAt:'2026-01-01T00:00:00Z',
        profile:{source:'REVIEWED_CERTIFICATE',sourceUpdatedAt:'2026-01-01T00:00:00Z',
           tin:'123456789012',taxpayerName:'Fixture taxpayer',taxpayerStatus:'Individual',
           tinType:null,tinSubtype:null,registeredOn:null,userType:null,localTaxpayer:null,
           previousTin:null,taxesCircle:null,taxesZone:null,taxesRange:null,district:null,
           country:null,registeredAddress:null,currentAddress:null,mobileNumber:null,
           emailAddress:'facilitator@example.invalid',certificateIssuedOn:null,certificateLastUpdatedOn:null,
           issuingOfficer:null,taxOfficeAddress:null,taxOfficePhone:null,lastLoginAt:null}};
    }
    else { writes.push(String(body.action??'unknown')); data=[]; }
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,data})});
  });
  await page.goto('/?action=taxpayer_login');
  const login=page.getByRole('dialog',{name:'Log In to your Shohojkor Account'});
  await login.locator('#taxpayer-login-user-id').fill(testLoginTin('user1'));
  await expect(login.locator('#taxpayer-login-user-id')).toHaveValue(testLoginTin('user1'));
  await login.getByLabel('Password',{exact:true}).fill('user1');
  await login.getByRole('button',{name:'Login'}).click();
  await expect(login).toHaveCount(0);
  await page.goto('/?action=landing');
  if(language==='bn') {
    // The approved signed-in workspace keeps language in the desktop rail
    // or mobile account menu, not the public landing header.
    await page.goto('/?action=taxpayer_home');
    if((page.viewportSize()?.width??1280)>=901){
      await page.locator('.taxpayer-reference-rail-bottom').getByRole('button',{name:/Language/}).click();
    }else{
      await page.getByRole('button',{name:'Open menu',exact:true}).click();
      await page.getByRole('dialog',{name:'Services & menu'}).getByRole('button',{name:'বাংলা',exact:true}).click();
      await page.getByRole('dialog',{name:'সেবা ও মেনু'}).getByRole('button',{name:'বন্ধ করুন'}).click();
    }
    await expect(page.locator('.taxpay-citizen-shell')).toHaveAttribute('lang','bn');
    await expect.poll(()=>sessionLanguage).toBe('bn');
    await page.goto('/?action=landing');
    await expect(page.getByTestId('home2-root')).toHaveAttribute('lang','bn');
  }
  if(unified){
    await page.goto('/?action=taxpayer_home');
    // Open the actual signed-in Pay Tax action, even when the dashboard has
    // no draft rows or its follow-up panel is showing requests.
    const pay = page.getByRole('button',{name:'Pay — select payment type'});
    const viewport=page.viewportSize();
    if (viewport && viewport.width>900 && !(await pay.isVisible())) await page.setViewportSize({width:900,height:viewport.height});
    await pay.click();
    await page.getByRole('menu',{name:'Payment options'}).getByRole('menuitem',{name:'Pay income tax',exact:true}).click();
    if(viewport) await page.setViewportSize(viewport);
    const dialog=page.getByRole('dialog',{name:'Pay Tax'});
    await dialog.getByRole('button',{name:'Start new Tax payment'}).click();
    await expect(dialog.getByTestId('unified-account-own')).toBeVisible();
    return {dialog,people};
  }
  await openLegacyTaxServiceChoice(page);
  const dialog=page.getByRole('dialog',{name:language==='bn'?'কর পরিশোধ':'Pay Tax'});
  if(language==='en') await enterTaxPayService(dialog,'OTHER_TAX_PAYMENT',relationship);
  else {
    await ensureNewPaymentEntry(dialog);
    await dialog.locator(`[data-payer-relationship="${relationship}"]`).click();
    await dialog.locator('[data-payment-entry="OTHER_TAX"]').click();
    const advance=dialog.locator('.tax-service-choice__actions .tax-service-choice__continue');
    await expect(advance).toBeEnabled();
    await advance.click();
  }
  return {dialog,people};
}

// Reveal the mobile-only calculation in the sticky footer before checking
// the existing exact amounts and per-taxpayer allocation detail.
async function revealMobileCalculation(dialog: import('@playwright/test').Locator) {
  const disclosure = dialog.getByTestId('mobile-payment-calculation');
  if (await disclosure.count()) {
    await expect(disclosure).not.toHaveAttribute('open', '');
    await disclosure.getByTestId('mobile-payment-calculation-toggle').click();
    await expect(disclosure).toHaveAttribute('open', '');
  }
}

test('M03: unmatched searched TIN can be explicitly added without identity verification; edits require a fresh search', async ({ page }) => {
  const dialog = await getFlow(page);
  const first = dialog.getByTestId('other-tax-primary-taxpayer');
  const tin = first.locator('#guest-tin');
  const continueAction = dialog.getByRole('button',{name:'Continue to purpose & amount'});

  await tin.fill('987654321098');
  await expect(first.getByRole('button',{name:'Add taxpayer'})).toHaveCount(0);
  await first.getByRole('button',{name:'Search',exact:true}).click();
  await expect(first.getByText('TIN information not found.')).toBeVisible();
  await expect(first.getByTestId('taxpayer-unmatched-source')).toContainText('Check the TIN before payment.');
  await expect(first.getByRole('button',{name:'Add taxpayer'})).toBeVisible();
  await expect(continueAction).toBeDisabled();
  await first.getByRole('button',{name:'Add taxpayer'}).click();
  await expect(first.getByTestId('confirmed-taxpayer-card')).toContainText('987*********');
  await expect(first.getByTestId('confirmed-taxpayer-card')).toContainText('Not provided');

  await first.getByRole('button',{name:'Edit',exact:true}).click();
  await expect(continueAction).toBeDisabled();
  await expect(first.getByTestId('confirmed-taxpayer-card')).toHaveCount(0);
  // F-136: the 30 example TINs are an explicit, non-authoritative suggestion
  // source; typing alone must not confirm a taxpayer or private ownership.
  await tin.fill('111');
  const suggestions=dialog.getByRole('listbox',{name:'Sample TIN suggestions — not NBR verified'});
  await expect(suggestions).toBeVisible();
  await expect(suggestions.getByRole('option',{name:'111111111111'})).toBeVisible();
  await expect(dialog.getByText('Sample TIN numbers — not verified NBR records')).toBeVisible();
  await tin.fill('111111111111');
  await expect(first.getByRole('button',{name:'Add taxpayer'})).toHaveCount(0);
  await first.getByRole('button',{name:'Search',exact:true}).click();
  await expect(first.locator('#other-tax-primary-name')).toHaveValue('User 1');
  await expect(first.getByTestId('searched-taxpayer-card')).toBeVisible();
  await expect(first.getByTestId('searched-taxpayer-card')).toContainText('Us** 1');
  await first.getByRole('button',{name:'Add taxpayer'}).click();
  await expect(first.getByTestId('confirmed-taxpayer-card')).toContainText('111*********');

  await first.getByRole('button',{name:'Edit',exact:true}).click();
  await tin.fill('987654321098');
  await expect(first.getByRole('button',{name:'Add taxpayer'})).toHaveCount(0);
  await first.getByRole('button',{name:'Search',exact:true}).click();
  await expect(first.getByRole('button',{name:'Add taxpayer'})).toBeVisible();
  await tin.fill('222222222222');
  await expect(first.getByRole('button',{name:'Add taxpayer'})).toHaveCount(0);
  await first.getByRole('button',{name:'Search',exact:true}).click();
  await expect(first.locator('#other-tax-primary-name')).toHaveValue('User 2');
  await first.getByRole('button',{name:'Add taxpayer'}).click();
  await expect(first.getByTestId('confirmed-taxpayer-card')).toContainText('222*********');
});

test('Step 1 primary action enables only after all required payment details are valid', async ({ page }) => {
  const dialog = await getFlow(page);
  const continueButton = dialog.getByRole('button', { name: 'Continue to purpose & amount' });
  await expect(continueButton).toBeDisabled();
  await dialog.locator('#guest-tin').fill('111111111111');
  await expect(continueButton).toBeDisabled();
  await dialog.getByRole('button', { name: /^Search(?: TIN)?$/ }).click();
  await dialog.getByTestId('other-tax-primary-taxpayer').getByRole('button', { name: 'Add taxpayer' }).click();
  await dialog.locator('#guest-payer-name').fill('Sample Payer');
  await expect(continueButton).toBeDisabled();
  await dialog.locator('#guest-phone').fill('01712345678');
  await expect(continueButton).toBeEnabled();
  await dialog.getByRole('button', { name: 'Add another taxpayer' }).click();
  await expect(continueButton).toBeDisabled();
  const secondTin = dialog.locator('input[id^="other-tax-tin-"]');
  await secondTin.fill('111111111111');
  await expect(continueButton).toBeDisabled();
  await secondTin.fill('222222222222');
  await expect(continueButton).toBeDisabled();
  await dialog.getByTestId('other-tax-taxpayer').getByRole('button', { name: 'Search', exact: true }).click();
  await dialog.getByTestId('other-tax-taxpayer').getByRole('button', { name: 'Add taxpayer' }).click();
  await expect(continueButton).toBeEnabled();
  await dialog.locator('#guest-phone').fill('01712');
  await expect(continueButton).toBeDisabled();
  await dialog.locator('#guest-phone').fill('01712345678');
  await expect(continueButton).toBeEnabled();
  await continueButton.click();
  await expect(dialog.getByTestId('other-tax-batch')).toBeVisible();
});

test('Other Tax has five v11 groups, never Return, and uses in-place clickable checkbox rows', async ({ page }) => {
  const dialog = await getFlow(page);
  await dialog.locator('#guest-tin').fill('111111111111');
  await dialog.getByRole('button', { name: /^Search(?: TIN)?$/ }).click();
  await dialog.getByTestId('other-tax-primary-taxpayer').getByRole('button', { name: 'Add taxpayer' }).click();
  await dialog.locator('#guest-payer-name').fill('Sample Payer');
  await dialog.locator('#guest-phone').fill('01712345678');
  // Taxpayer beneficiary names are optional; payer/receipt names stay distinct.
  await dialog.getByRole('button', { name: 'Continue to purpose & amount' }).click();

  const batch = dialog.getByTestId('other-tax-batch');
  await expect(batch).toBeVisible();
  await expect(batch).toContainText('169 payment heads available');
  await expect(batch.locator('[data-head-group]')).toHaveCount(6);
  await expect(batch.locator('[data-head-group="Tax with Return"]')).toHaveCount(0);
  await expect(batch.locator('#other-tax-target')).toHaveCount(0);
  await expect(batch.getByRole('button', { name: /^Add (68A|68B)/ })).toHaveCount(0);
  await expect(batch.getByRole('heading', { name: /Selected payment heads/ })).toHaveCount(0);

  await batch.locator('[data-head-group="Advance Tax"] summary').click();
  const h68a = batch.getByRole('checkbox', { name: /Select 68A/ });
  const h68b = batch.getByRole('checkbox', { name: /Select 68B/ });
  await expect(h68a).toBeVisible();
  await expect(h68b).toBeVisible();
  await expect(batch.locator('[data-head-group="Advance Tax"]')).toContainText('Advance tax on cigarrete manufacturer');
  await expect(batch.locator('[data-head-group="Advance Tax"]')).toContainText('Advance tax for the owners of private motor car');
  await h68a.check();
  await h68b.check();
  await expect(batch.getByTestId('other-tax-line')).toHaveCount(2);
  await batch.getByTestId('other-tax-line').first().locator('input[id^="other-tax-amount"]').fill('1000');
  await batch.getByTestId('other-tax-line').last().locator('input[id^="other-tax-amount"]').fill('2000');
  await expect(dialog.locator('.payment-form-summary__total')).toHaveText('৳ 3,000');
  await expect(dialog.locator('.payment-form-summary__breakdown')).toContainText('68A — Advance tax on cigarrete manufacturer');
  await expect(dialog.locator('.payment-form-summary__breakdown')).toContainText('68B — Advance tax for the owners of private motor car');

  await h68a.uncheck();
  await expect(batch.getByTestId('other-tax-line')).toHaveCount(1);
  await expect(dialog.locator('.payment-form-summary__total')).toHaveText('৳ 2,000');
  await batch.locator('[data-head-group="Others"] summary').click();
  await expect(batch.getByRole('checkbox', { name: /Select 19AAAAA/ })).toBeDisabled();
  await expect(batch.locator('[data-head-row="5"]')).toContainText('Historical section 19AAAAA was omitted in 2022; not available for new payments.');
  await expect(batch.locator('[data-head-row="5"] span.text-taxpay-error, [data-head-row="5"] span.text-rose-700')).toHaveCSS('font-size', '16px');
});

test('all five original non-return liability groups keep an editable year and amount through payment review', async ({ page }) => {
  const dialog = await getFlow(page);
  await dialog.locator('#guest-tin').fill('111111111111');
  await dialog.getByRole('button', { name: /^Search(?: TIN)?$/ }).click();
  await dialog.getByTestId('other-tax-primary-taxpayer').getByRole('button', { name: 'Add taxpayer' }).click();
  await dialog.locator('#guest-payer-name').fill('Sample Payer');
  await dialog.locator('#guest-phone').fill('01712345678');
  await dialog.getByRole('button', { name: 'Continue to purpose & amount' }).click();

  const batch = dialog.getByTestId('other-tax-batch');
  const groupNames = ['Advance Tax', 'Tax against Demand', 'Penalty', 'Appellate Tribunal', 'Others'];
  const years = ['2027-28', '2026-27', '2025-26', '2024-25', '2027-28'];
  for (let index = 0; index < groupNames.length; index += 1) {
    const group = batch.locator(`[data-head-group="${groupNames[index]}"]`);
    await group.locator('summary').click();
    const candidates = group.getByRole('checkbox');
    let selected = false;
    for (let candidate = 0; candidate < await candidates.count(); candidate += 1) {
      const checkbox = candidates.nth(candidate);
      if (await checkbox.isEnabled()) {
        await checkbox.check();
        selected = true;
        break;
      }
    }
    expect(selected, `${groupNames[index]} must have a selectable head`).toBe(true);
    const line = batch.getByTestId('other-tax-line').nth(index);
    await line.locator('select[id^="other-tax-year"]').selectOption(years[index]);
    await line.locator('input[id^="other-tax-amount"]').fill(String((index + 1) * 10));
  }

  await expect(batch.getByTestId('other-tax-line')).toHaveCount(5);
  await expect(dialog.locator('.payment-form-summary__total')).toHaveText('৳ 150');
  for (let index = 0; index < groupNames.length; index += 1) {
    const line = batch.getByTestId('other-tax-line').nth(index);
    await expect(line.locator('select[id^="other-tax-year"]')).toHaveValue(years[index]);
    await expect(line.locator('input[id^="other-tax-amount"]')).toHaveValue(String((index + 1) * 10));
  }

  await dialog.getByRole('button', { name: 'Continue to payment channel' }).click();
  await expect(dialog.getByTestId('payment-review')).toBeVisible();
  await revealMobileCalculation(dialog);
  const liveCalculation = dialog.locator('.payment-form-summary');
  await expect(liveCalculation).toContainText('৳ 150');
  for (const year of [...new Set(years)]) await expect(liveCalculation).toContainText(year);
});

test('switching taxpayer preserves each person’s head, year and amount without a target dropdown', async ({ page }) => {
  // Full mobile journey; prior CI timed out after reaching purpose and amount.
  test.setTimeout(90000);
  const dialog = await getFlow(page);
  await dialog.locator('#guest-tin').fill('111111111111');
  await dialog.getByRole('button', { name: /^Search(?: TIN)?$/ }).click();
  await dialog.getByTestId('other-tax-primary-taxpayer').getByRole('button', { name: 'Add taxpayer' }).click();
  await dialog.locator('#guest-payer-name').fill('Sample Payer');
  await dialog.locator('#guest-phone').fill('01712345678');
  await dialog.getByRole('button', { name: 'Add another taxpayer' }).click();
  const other = dialog.getByTestId('other-tax-taxpayer');
  await other.locator('input[id^="other-tax-tin"]').fill('222222222222');
  await other.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(other.locator('input[id^="other-tax-name"]')).toHaveValue('User 2');
  await other.getByRole('button', { name: 'Add taxpayer' }).click();
  await dialog.getByRole('button', { name: 'Continue to purpose & amount' }).click();
  const batch = dialog.getByTestId('other-tax-batch');
  await batch.locator('[data-head-group="Advance Tax"] summary').click();
  await batch.getByRole('checkbox', { name: /Select 68A/ }).check();
  await batch.getByTestId('other-tax-line').locator('input[id^="other-tax-amount"]').fill('1000');

  const tabs = batch.getByTestId('other-tax-taxpayer-tabs');
  await expect(batch.getByRole('heading', { name: 'Paying tax for' })).toHaveCount(1);
  await expect(batch.getByRole('heading', { name: 'Choose payment heads' })).toHaveCount(1);
  await expect(batch.locator('.other-tax-guidance')).toHaveCount(0);
  await expect(batch.locator('.payment-form-section__heading h2')).toHaveCount(1);
  await expect(batch.locator('.other-tax-head-section__heading h2')).toHaveCount(1);
  await expect(batch.getByText('Select heads, year & amount. Switching taxpayers keeps selections.')).toHaveCount(0);
  await expect(batch.getByText('Switch taxpayers here to select different heads.')).toHaveCount(0);
  await expect(tabs).toHaveCSS('flex-wrap', 'nowrap');
  await expect(tabs).toHaveCSS('overflow-x', 'auto');
  await expect(tabs.getByRole('button')).toHaveCount(2);
  await expect(tabs.getByRole('button').first()).toHaveAttribute('aria-pressed', 'true');
  await expect(tabs.getByRole('button').first()).not.toContainText('111111111111');
  await expect(tabs.getByRole('button').first()).toHaveAttribute('aria-label', /111111111111/);
  await expect(batch.locator('.other-tax-taxpayer-section')).toHaveCSS('border-bottom-style', 'solid');
  await tabs.getByRole('button').nth(1).click();
  await expect(batch.getByTestId('other-tax-line')).toHaveCount(0);
  await batch.getByRole('checkbox', { name: /Select 68A/ }).check();
  await batch.getByTestId('other-tax-line').locator('select[id^="other-tax-year"]').selectOption('2025-26');
  await batch.getByTestId('other-tax-line').locator('input[id^="other-tax-amount"]').fill('2000');
  await expect(dialog.locator('.payment-form-summary__total')).toHaveText('৳ 3,000');
  await revealMobileCalculation(dialog);
  const groupedTotals = dialog.getByTestId('grouped-taxpayer-calculation');
  await expect(groupedTotals.locator('details')).toHaveCount(2);
  await expect(groupedTotals.locator('details').first().locator('summary')).toContainText('1,000');
  await expect(groupedTotals.locator('details').nth(1).locator('summary')).toContainText('2,000');
  await expect(groupedTotals).toContainText('111****');
  await expect(groupedTotals).toContainText('User 2');
  await groupedTotals.locator('details').nth(1).locator('summary').click();
  await expect(groupedTotals.locator('details').nth(1)).toContainText('2025-26');

  await tabs.getByRole('button').first().click();
  await expect(batch.getByTestId('other-tax-line')).toHaveCount(1);
  await expect(batch.getByTestId('other-tax-line').locator('input[id^="other-tax-amount"]')).toHaveValue('1000');
  await dialog.getByRole('button', { name: 'Back', exact: true }).click();
  await dialog.getByRole('button', { name: 'Remove taxpayer 2' }).click();
  await dialog.getByRole('button', { name: 'Yes, remove' }).click();
  await dialog.getByRole('button', { name: 'Continue to purpose & amount' }).click();
  await expect(dialog.locator('.payment-form-summary__total')).toHaveText('৳ 1,000');
});

test('three taxpayers keep separate heads, years and amounts through combined review', async ({ page }) => {
  const dialog = await getFlow(page);
  await dialog.locator('#guest-tin').fill('111111111111');
  await dialog.getByRole('button', { name: /^Search(?: TIN)?$/ }).click();
  await dialog.getByTestId('other-tax-primary-taxpayer').getByRole('button', { name: 'Add taxpayer' }).click();
  await dialog.locator('#guest-payer-name').fill('Sample Payer');
  await dialog.locator('#guest-phone').fill('01712345678');
  for (const tin of ['222222222222', '333333333333']) {
    await dialog.getByRole('button', { name: 'Add another taxpayer' }).click();
    const next = dialog.getByTestId('other-tax-taxpayer').last();
    await next.locator('input[id^="other-tax-tin"]').fill(tin);
    await next.getByRole('button', { name: 'Search', exact: true }).click();
    await next.getByRole('button', { name: 'Add taxpayer' }).click();
  }
  await dialog.getByRole('button', { name: 'Continue to purpose & amount' }).click();

  const batch = dialog.getByTestId('other-tax-batch');
  const tabs = batch.getByTestId('other-tax-taxpayer-tabs').getByRole('button');
  await expect(tabs).toHaveCount(3);
  const plans = [
    { group: 'Advance Tax', year: '2027-28', amount: '15' },
    { group: 'Tax against Demand', year: '2025-26', amount: '25' },
    { group: 'Penalty', year: '2024-25', amount: '35' },
  ];
  for (let index = 0; index < plans.length; index += 1) {
    await tabs.nth(index).click();
    const group = batch.locator(`[data-head-group="${plans[index].group}"]`);
    await group.locator('summary').click();
    const candidates = group.getByRole('checkbox');
    let selected = false;
    for (let candidate = 0; candidate < await candidates.count(); candidate += 1) {
      const checkbox = candidates.nth(candidate);
      if (await checkbox.isEnabled()) {
        await checkbox.check();
        selected = true;
        break;
      }
    }
    expect(selected, `${plans[index].group} must have a selectable head`).toBe(true);
    const line = batch.getByTestId('other-tax-line').first();
    await line.locator('select[id^="other-tax-year"]').selectOption(plans[index].year);
    await line.locator('input[id^="other-tax-amount"]').fill(plans[index].amount);
  }

  await expect(dialog.locator('.payment-form-summary__total')).toHaveText('৳ 75');
  for (let index = 0; index < plans.length; index += 1) {
    await tabs.nth(index).click();
    const line = batch.getByTestId('other-tax-line').first();
    await expect(line.locator('select[id^="other-tax-year"]')).toHaveValue(plans[index].year);
    await expect(line.locator('input[id^="other-tax-amount"]')).toHaveValue(plans[index].amount);
  }

  await dialog.getByRole('button', { name: 'Continue to payment channel' }).click();
  const review = dialog.getByTestId('payment-review');
  await expect(review).toBeVisible();
  await revealMobileCalculation(dialog);
  const calculation = dialog.getByTestId('grouped-taxpayer-calculation');
  await expect(calculation.locator('details')).toHaveCount(3);
  await expect(calculation).toContainText('111****');
  await expect(calculation).toContainText('User 2');
  await expect(calculation).toContainText('User 3');
  await expect(dialog.locator('.payment-form-summary__total')).toHaveText('৳ 75');
  for (const plan of plans) await expect(calculation).toContainText(plan.year);
});

test('Other Tax allocations produce one shared simulation receipt and a reversible confirmation', async ({ page }) => {
  const submitted: Record<string, unknown>[] = [];
  await mockSubmittedPaymentSqlReadback(page);
  await page.route('**/functions/v1/demo-story1-taxpay/payments', async route => {
    submitted.push(route.request().postDataJSON());
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      success: true, id: '00000000-0000-4000-8000-000000000101', status: 'SIMULATED_SUCCESS', mirrored: true, simulationOnly: true,
    }) });
  });
  const dialog = await getFlow(page);
  await dialog.locator('#guest-tin').fill('111111111111');
  await dialog.getByRole('button', { name: /^Search(?: TIN)?$/ }).click();
  await dialog.getByTestId('other-tax-primary-taxpayer').getByRole('button', { name: 'Add taxpayer' }).click();
  await dialog.locator('#guest-payer-name').fill('Sample Payer');
  await dialog.locator('#guest-phone').fill('01712345678');
  await dialog.getByRole('button', { name: 'Continue to purpose & amount' }).click();
  const batch = dialog.getByTestId('other-tax-batch');
  await batch.locator('[data-head-group="Others"] summary').click();
  await batch.getByRole('checkbox', { name: /Select 16A/ }).check();
  await batch.getByTestId('other-tax-line').locator('input[id^="other-tax-amount"]').fill('2500');
  await dialog.getByRole('button', { name: 'Continue to payment channel' }).click();
  await expect(dialog.locator('.taxpay-modal__step-count')).toHaveText('3/4 Steps');
  await expect(dialog.getByText('One combined simulated payment record and receipt will cover all selected taxpayers and heads.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Pay online' }).click();
  await dialog.getByRole('button', { name: 'Mobile banking' }).click();
  await dialog.getByRole('radio', { name: 'bKash' }).check();
  await dialog.getByRole('checkbox', { name: /I confirm each taxpayer TIN/ }).check();
  const pay = dialog.getByRole('button', { name: /Pay ৳ 2,500/ });
  await expect(pay).toBeEnabled();
  await pay.click();
  await expect(dialog.getByRole('heading', { name: 'Payment record saved' })).toBeVisible({ timeout: 15000 });
  expect(submitted).toHaveLength(1);
  expect(submitted[0].amountMinor).toBe(250000);
  const details = submitted[0].details as {combinedPayment:boolean;allocations:Array<{taxpayerTin:string;amountMinor:number}>};
  expect(details.combinedPayment).toBe(true);
  expect(details.allocations).toHaveLength(1);
  expect(details.allocations[0]).toMatchObject({taxpayerTin:'111111111111',amountMinor:250000});
  await expect(dialog.getByTestId('other-tax-batch-result')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Payment certificate' }).click();
  await expect(dialog.locator('.receipt-view__paper')).toContainText('111111111111');
  await expect(dialog.locator('.receipt-view__paper')).toContainText('৳ 2,500');
  await dialog.getByRole('button', { name: 'Back to confirmation' }).click();
  await expect(dialog.getByRole('heading', { name: 'Payment record saved' })).toBeVisible();
});

test('Other Tax starts with one TIN and an optional name, and added rows remain clear on mobile', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  const dialog = await getFlow(page);
  const list = dialog.getByTestId('other-tax-taxpayer-list');
  await expect(list).toContainText('0 taxpayers added');
  await expect(dialog.getByTestId('other-tax-primary-taxpayer')).toContainText('Taxpayer 1');
  await dialog.locator('#guest-tin').fill('111111111111');
  await dialog.getByRole('button', { name: /^Search(?: TIN)?$/ }).click();
  await dialog.getByTestId('other-tax-primary-taxpayer').getByRole('button', { name: 'Add taxpayer' }).click();
  await expect(list).toContainText('1 taxpayer added');
  await dialog.getByTestId('other-tax-primary-taxpayer').getByRole('button', { name: 'Edit' }).click();
  await expect(list).toContainText('0 taxpayers added');
  await expect(dialog.getByTestId('other-tax-primary-taxpayer').getByRole('button', { name: 'Add taxpayer' })).toHaveCount(0);
  await dialog.getByRole('button', { name: /^Search(?: TIN)?$/ }).click();
  await dialog.getByTestId('other-tax-primary-taxpayer').getByRole('button', { name: 'Add taxpayer' }).click();
  await expect(list).toContainText('1 taxpayer added');
  await dialog.locator('#guest-payer-name').fill('Sample Payer');
  await dialog.locator('#guest-phone').fill('01712345678');
  await dialog.getByRole('button', { name: 'Add another taxpayer' }).click();
  await expect(list).toContainText('1 taxpayer added');
  const added = dialog.getByTestId('other-tax-taxpayer');
  await expect(added).toHaveCount(1);
  await expect(added.locator('input[id^="other-tax-tin-"]')).toBeFocused();
  await added.locator('input[id^="other-tax-tin-"]').fill('222222222222');
  await expect(added.getByText('Taxpayer name')).toBeVisible();
  await added.getByRole('button', {name:'Search', exact:true}).click();
  await expect(added.locator('input[id^="other-tax-name-"]')).toHaveValue('User 2');
  await added.getByRole('button', {name:'Add taxpayer'}).click();
  await expect(list).toContainText('2 taxpayers added');
  await added.getByRole('button', {name:'Edit'}).click();
  await expect(list).toContainText('1 taxpayer added');
  await expect(added.getByRole('button', {name:'Add taxpayer'})).toHaveCount(0);
  await added.getByRole('button', {name:'Search', exact:true}).click();
  await added.getByRole('button', {name:'Add taxpayer'}).click();
  await expect(list).toContainText('2 taxpayers added');
  await dialog.getByRole('button', { name: 'Continue to purpose & amount' }).click();
  await expect(dialog.getByTestId('other-tax-batch')).toBeVisible();
  await expect(dialog.getByTestId('other-tax-batch').getByTestId('other-tax-taxpayer-tabs').getByRole('button')).toHaveCount(2);
  await dialog.getByRole('button', { name: 'Back', exact: true }).click();
  await dialog.getByRole('button', { name: 'Remove taxpayer 2' }).click();
  await expect(added).toHaveCount(0);
  await expect(list).toContainText('1 taxpayer added');
  expect(await list.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});
test('Other Tax rejects duplicate TINs but does not require names', async ({ page }) => {
  const dialog = await getFlow(page);
  await dialog.locator('#guest-tin').fill('111111111111');
  await dialog.getByRole('button', { name: /^Search(?: TIN)?$/ }).click();
  await dialog.getByTestId('other-tax-primary-taxpayer').getByRole('button', { name: 'Add taxpayer' }).click();
  await dialog.locator('#guest-payer-name').fill('Sample Payer');
  await dialog.locator('#guest-phone').fill('01712345678');
  await dialog.getByRole('button', { name: 'Add another taxpayer' }).click();
  const tin2 = dialog.locator('input[id^="other-tax-tin-"]');
  const continueButton = dialog.getByRole('button', { name: 'Continue to purpose & amount' });
  await tin2.fill('111111111111');
  await expect(continueButton).toBeDisabled();
  await tin2.fill('222222222222');
  await expect(continueButton).toBeDisabled();
  await dialog.getByTestId('other-tax-taxpayer').getByRole('button', { name: 'Search', exact: true }).click();
  await dialog.getByTestId('other-tax-taxpayer').getByRole('button', { name: 'Add taxpayer' }).click();
  await expect(continueButton).toBeEnabled();
  await dialog.getByRole('button', { name: 'Continue to purpose & amount' }).click();
  await expect(dialog.getByTestId('other-tax-batch')).toBeVisible();
});

test('Other Tax numeric-only amounts and inline invalid-row guidance survive correction', async ({ page }) => {
  const dialog = await getFlow(page);
  await dialog.locator('#guest-tin').fill('111111111111');
  await dialog.getByRole('button', { name: /^Search(?: TIN)?$/ }).click();
  await dialog.getByTestId('other-tax-primary-taxpayer').getByRole('button', { name: 'Add taxpayer' }).click();
  await dialog.locator('#guest-payer-name').fill('Sample Payer');
  await dialog.locator('#guest-phone').fill('01712345678');
  await dialog.getByRole('button', { name: 'Continue to purpose & amount' }).click();
  const batch = dialog.getByTestId('other-tax-batch');
  await batch.locator('[data-head-group="Advance Tax"] summary').click();
  await batch.getByRole('checkbox', { name: /Select 68A/ }).check();
  const amount = batch.getByTestId('other-tax-line').locator('input[id^="other-tax-amount"]');
  await amount.fill('letters and e+');
  await expect(amount).toHaveValue('');
  await amount.fill('123.456');
  await expect(amount).toHaveValue('');
  const next = dialog.getByRole('button', { name: 'Continue to payment channel' });
  await expect(next).toBeDisabled();
  await expect(batch.getByTestId('other-tax-validation-summary')).toHaveCount(0);
  await amount.fill('১২৩.৪৫');
  await expect(amount).toHaveValue('123.45');
  await expect(next).toBeEnabled();
  await dialog.getByRole('button', { name: 'Continue to payment channel' }).click();
  await expect(dialog.locator('.taxpay-modal__step-count')).toHaveText('3/4 Steps');
});

test('Other Tax shows the affected taxpayer when another beneficiary has a missing amount', async ({ page }) => {
  const dialog = await getFlow(page);
  await dialog.locator('#guest-tin').fill('111111111111');
  await dialog.getByRole('button', { name: /^Search(?: TIN)?$/ }).click();
  await dialog.getByTestId('other-tax-primary-taxpayer').getByRole('button', { name: 'Add taxpayer' }).click();
  await dialog.locator('#guest-payer-name').fill('Sample Payer');
  await dialog.locator('#guest-phone').fill('01712345678');
  await dialog.getByRole('button', { name: 'Add another taxpayer' }).click();
  await dialog.getByTestId('other-tax-taxpayer').locator('input[id^="other-tax-tin"]').fill('222222222222');
  await dialog.getByTestId('other-tax-taxpayer').getByRole('button', { name: 'Search', exact: true }).click();
  await dialog.getByTestId('other-tax-taxpayer').getByRole('button', { name: 'Add taxpayer' }).click();
  await dialog.getByRole('button', { name: 'Continue to purpose & amount' }).click();
  const batch = dialog.getByTestId('other-tax-batch');
  await batch.locator('[data-head-group="Advance Tax"] summary').click();
  await batch.getByRole('checkbox', { name: /Select 68A/ }).check();
  const tabs = batch.getByTestId('other-tax-taxpayer-tabs').getByRole('button');
  await tabs.nth(1).click();
  await batch.getByRole('checkbox', { name: /Select 68A/ }).check();
  await batch.getByTestId('other-tax-line').locator('input[id^="other-tax-amount"]').fill('2000');
  const next = dialog.getByRole('button', { name: 'Continue to payment channel' });
  await expect(next).toBeDisabled();
  await expect(tabs.first()).toHaveAttribute('aria-label', /1 selected/);
  await tabs.first().click();
  await batch.getByTestId('other-tax-line').locator('input[id^="other-tax-amount"]').fill('1000');
  await expect(next).toBeEnabled();
  await expect(dialog.locator('.payment-form-summary__total')).toHaveText('৳ 3,000');
});

test('every added taxpayer needs a selected head before review', async ({ page }) => {
  const dialog = await getFlow(page);
  await dialog.locator('#guest-tin').fill('111111111111');
  await dialog.getByRole('button', { name: /^Search(?: TIN)?$/ }).click();
  await dialog.getByTestId('other-tax-primary-taxpayer').getByRole('button', { name: 'Add taxpayer' }).click();
  await dialog.locator('#guest-payer-name').fill('Payer Name');
  await dialog.locator('#guest-phone').fill('01712345678');
  await dialog.getByRole('button', { name: 'Add another taxpayer' }).click();
  await dialog.getByTestId('other-tax-taxpayer').locator('input[id^="other-tax-tin"]').fill('222222222222');
  await dialog.getByTestId('other-tax-taxpayer').getByRole('button', { name: 'Search', exact: true }).click();
  await dialog.getByTestId('other-tax-taxpayer').getByRole('button', { name: 'Add taxpayer' }).click();
  await dialog.getByRole('button', { name: 'Continue to purpose & amount' }).click();
  const batch = dialog.getByTestId('other-tax-batch');
  await batch.locator('[data-head-group="Advance Tax"] summary').click();
  await batch.getByRole('checkbox', { name: /Select 68A/ }).check();
  await batch.getByTestId('other-tax-line').locator('input[id^="other-tax-amount"]').fill('15');
  const next = dialog.getByRole('button', { name: 'Continue to payment channel' });
  await expect(next).toBeDisabled();
  await batch.getByTestId('other-tax-taxpayer-tabs').getByRole('button').nth(1).click();
  await batch.getByRole('checkbox', { name: /Select 68B/ }).check();
  await batch.getByTestId('other-tax-line').locator('input[id^="other-tax-amount"]').fill('35');
  await dialog.getByRole('button', { name: 'Continue to payment channel' }).click();
  await expect(dialog.getByTestId('payment-review')).toBeVisible();
});

test('long ৳ amounts and taxpayer descriptions stay inside the calculation panel', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  const dialog = await getFlow(page);
  await dialog.locator('#guest-tin').fill('111111111111');
  await dialog.getByRole('button', { name: /^Search(?: TIN)?$/ }).click();
  await expect(dialog.locator('#other-tax-primary-name')).toHaveValue('User 1');
  await dialog.getByTestId('other-tax-primary-taxpayer').getByRole('button', { name: 'Add taxpayer' }).click();
  await dialog.locator('#guest-payer-name').fill('Sample Payer');
  await dialog.locator('#guest-phone').fill('01712345678');
  await dialog.getByRole('button', { name: 'Continue to purpose & amount' }).click();
  const batch = dialog.getByTestId('other-tax-batch');
  await batch.locator('[data-head-group="Advance Tax"] summary').click();
  await batch.getByRole('checkbox', { name: /Select 68A/ }).check();
  await batch.getByRole('checkbox', { name: /Select 68B/ }).check();
  await batch.getByTestId('other-tax-line').nth(0).locator('input[id^="other-tax-amount"]').fill('43122314534');
  await batch.getByTestId('other-tax-line').nth(1).locator('input[id^="other-tax-amount"]').fill('124123412124');
  const summary = dialog.locator('.payment-form-summary');
  await expect(summary.locator('.payment-form-summary__entry-description small')).toHaveCount(2);
  await expect(summary.locator('.payment-form-summary__total')).toContainText('1,67,24,57,26,658');
  expect(await summary.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  for (const entry of await summary.locator('.payment-form-summary__entry').all()) {
    expect(await entry.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  }
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await summary.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
});

test('SELF and OTHER guest Other Tax choices use the same grouped heads and omit the legacy income-type UI', async ({ page }) => {
  for (const relationship of ['SELF', 'OTHER'] as const) {
    await page.goto('/?action=landing');
    await openLegacyTaxServiceChoice(page);
    const dialog = page.getByRole('dialog', { name: 'Pay Tax' });
    await enterTaxPayService(dialog, 'OTHER_TAX_PAYMENT', relationship);
    await dialog.locator('#guest-tin').fill('111111111111');
    await dialog.getByRole('button', { name: /^Search(?: TIN)?$/ }).click();
    if (relationship === 'OTHER') await dialog.getByTestId('other-tax-primary-taxpayer').getByRole('button', { name: 'Add taxpayer' }).click();
    if (relationship === 'OTHER') await dialog.locator('#guest-payer-name').fill('Sample Payer');
    await dialog.locator('#guest-phone').fill('01712345678');
    await expect(dialog.getByTestId('other-tax-taxpayer-list')).toBeVisible();
    // Both relationships share the non-Return head composer. Only OTHER
    // may add a second taxpayer; SELF is strictly one taxpayer.
    if (relationship === 'SELF') {
      await expect(dialog.getByRole('button', { name: 'Add another taxpayer' })).toHaveCount(0);
      await expect(dialog.getByTestId('other-tax-taxpayer')).toHaveCount(0);
    } else {
      await expect(dialog.getByRole('button', { name: 'Add another taxpayer' })).toBeVisible();
    }
    await dialog.getByRole('button', { name: 'Continue to purpose & amount' }).click();
    await expect(dialog.getByTestId('other-tax-batch')).toBeVisible();
    await expect(dialog.locator('[data-head-group]')).toHaveCount(6);
    await expect(dialog.locator('#guest-income-type-NON_COMPANY')).toHaveCount(0);
    await expect(dialog.locator('#guest-head-search')).toHaveCount(0);
    await expect(dialog.getByTestId('other-tax-batch')).toContainText('169 payment heads available');
    await dialog.locator('[data-head-group="Advance Tax"] summary').click();
    await dialog.getByRole('checkbox', { name: /Select 68A/ }).check();
    await dialog.getByTestId('other-tax-line').locator('input[id^="other-tax-amount"]').fill('250');
    await expect(dialog.locator('.payment-form-summary__total')).toHaveText('৳ 250');
  }
});

test('walk-in self payer keeps multiple heads and years without adding a second taxpayer', async ({ page }) => {
  const submitted: Array<Record<string, unknown>> = [];
  await mockSubmittedPaymentSqlReadback(page);
  await page.route('**/functions/v1/demo-story1-taxpay/payments', async route => {
    submitted.push(route.request().postDataJSON());
    await route.fulfill({ json: {
      success: true, id: '00000000-0000-4000-8000-000000000102',
      status: 'SIMULATED_SUCCESS', mirrored: true, simulationOnly: true,
    } });
  });
  await page.goto('/?action=landing');
  await openLegacyTaxServiceChoice(page);
  const dialog = page.getByRole('dialog', { name: 'Pay Tax' });
  await enterTaxPayService(dialog, 'OTHER_TAX_PAYMENT', 'SELF');
  await dialog.locator('#guest-tin').fill('111111111111');
  await dialog.getByRole('button', { name: /^Search(?: TIN)?$/ }).click();
  await dialog.locator('#guest-phone').fill('01712345678');
  await expect(dialog.getByRole('button', { name: 'Add another taxpayer' })).toHaveCount(0);
  await expect(dialog.getByTestId('other-tax-taxpayer')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Continue to purpose & amount' }).click();
  const batch = dialog.getByTestId('other-tax-batch');
  // One taxpayer needs no switcher; the existing composer intentionally hides it.
  await expect(batch.getByTestId('other-tax-taxpayer-tabs')).toHaveCount(0);
  await batch.locator('[data-head-group="Advance Tax"] summary').click();
  await batch.getByRole('checkbox', { name: /Select 68A/ }).check();
  await batch.getByRole('checkbox', { name: /Select 68B/ }).check();
  const lines = batch.getByTestId('other-tax-line');
  await lines.nth(0).locator('input[id^="other-tax-amount"]').fill('15');
  await lines.nth(1).locator('select[id^="other-tax-year"]').selectOption('2025-26');
  await lines.nth(1).locator('input[id^="other-tax-amount"]').fill('35');
  await dialog.getByRole('button', { name: 'Continue to payment channel' }).click();
  await dialog.getByRole('button', { name: 'Pay online' }).click();
  await dialog.getByRole('button', { name: 'Mobile banking' }).click();
  await dialog.getByRole('radio', { name: 'bKash' }).check();
  await dialog.getByRole('checkbox', { name: /I confirm each taxpayer TIN/ }).check();
  await dialog.getByRole('button', { name: /Pay ৳ 50/ }).click();
  await expect(dialog.getByRole('heading', { name: 'Payment record saved' })).toBeVisible({ timeout: 15000 });
  expect(submitted).toHaveLength(1);
  expect(submitted[0]).toMatchObject({
    amountMinor: 5000,
    details: {
      payerTin: '111111111111',
      payerMode: 'SELF',
      taxpayerCount: 1,
      combinedPayment: true,
      allocations: [
        { taxpayerTin: '111111111111', assessmentYear: '2026-27', amountMinor: 1500 },
        { taxpayerTin: '111111111111', assessmentYear: '2025-26', amountMinor: 3500 },
      ],
    },
  });
  const details = submitted[0].details as {allocations: Array<{headId: number}>};
  expect(new Set(details.allocations.map(allocation => allocation.headId)).size).toBe(2);
  await dialog.getByRole('button', { name: 'Payment certificate' }).click();
  const document = dialog.locator('.receipt-view__paper');
  await expect(document).toContainText('111111111111');
  await expect(document).toContainText('৳ 50');
  await expect(dialog.getByRole('tablist',{name:'Payment documents'})).toHaveCount(0);
  const certificate = dialog.getByTestId('payment-certificate-document');
  await expect(dialog.locator('.taxpay-modal__header .taxpay-modal__title')).toHaveText('Payment certificate');
  await expect(document.getByTestId('payment-certificate-reference'))
    .toContainText('SK-PC-00000000-0000-4000-8000-000000000102');
  await expect(certificate).toContainText('111111111111');
  await expect(certificate).toContainText('2026-27');
  await expect(certificate).toContainText('2025-26');
  await expect(certificate).toContainText('৳ 15');
  await expect(certificate).toContainText('৳ 35');
  await expect(dialog.getByTestId('payment-certificate-total')).toContainText('৳ 50');
  await expect(certificate).not.toContainText('SIMULATED_SUCCESS');
  expect(submitted).toHaveLength(1);
  await expect(dialog.getByRole('button',{name:'View receipt'})).toHaveCount(0);
  await expect(document.getByTestId('payment-certificate-reference')).toHaveCount(1);
});

test('signed-in SELF Other Tax preserves the locked account identity and canonical head catalogue', async ({ page }) => {
  await page.goto('/?action=taxpayer_login');
  const login = page.getByRole('dialog', { name: 'Log In to your Shohojkor Account' });
  await login.locator('#taxpayer-login-user-id').fill(testLoginTin('user2'));
  await expect(login.locator('#taxpayer-login-user-id')).toHaveValue(testLoginTin('user2'));
  await login.getByLabel('Password', { exact: true }).fill('user2');
  await login.getByRole('button', { name: 'Login' }).click();
  await expect(login).toHaveCount(0);
  await page.goto('/?action=landing');
  await openLegacyTaxServiceChoice(page);
  const dialog = page.getByRole('dialog', { name: 'Pay Tax' });
  await enterTaxPayService(dialog, 'OTHER_TAX_PAYMENT', 'SELF');
  const account = dialog.locator('#signed-in-account-taxpayer-card');
  await expect(account).toContainText('Meghna Trading Ltd.');
  await expect(account).toContainText('2222222222222');
  await expect(account).toContainText('01700000002');
  await expect(dialog.locator('#guest-tin, #guest-taxpayer-name, #guest-phone')).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Search', exact: true })).toHaveCount(0);
  await expect(dialog.locator('.payment-identity__fields input')).toHaveCount(0);
  await expect(dialog.locator('#guest-notice-ref')).toHaveCount(0);
  await expect(dialog.getByTestId('other-tax-primary-taxpayer')).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Add another taxpayer' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Continue to purpose & amount' }).click();
  const batch = dialog.getByTestId('other-tax-batch');
  await expect(batch.locator('[data-head-group]')).toHaveCount(6);
  await expect(batch.locator('[data-head-group="Tax with Return"]')).toHaveCount(0);
});

test('F-039 signed-in OTHER selects multiple saved beneficiaries without writing the saved lists', async ({ page }) => {
  const writes:string[]=[];
  const {dialog}=await mockSignedInOtherTax(page,writes,'en','OTHER');
  const picker=dialog.getByTestId('saved-beneficiary-picker');
  await expect(picker).toBeVisible();
  await expect(dialog.getByTestId('self-payment-add-beneficiaries')).toHaveCount(0);
  await expect(dialog.locator('#signed-in-account-taxpayer-card')).toHaveCount(0);
  const savedTwo=picker.getByRole('checkbox',{name:'Select Saved Taxpayer Two'});
  const savedThree=picker.getByRole('checkbox',{name:'Select Saved Taxpayer Three'});
  await expect(savedTwo).toBeVisible();
  await expect(savedThree).toBeVisible();
  await savedTwo.check();
  await savedThree.check();
  await expect(savedTwo).toBeChecked();
  await expect(savedThree).toBeChecked();
  await expect(dialog.locator('#guest-tin, #guest-taxpayer-name')).toHaveCount(0);
  await dialog.getByRole('button',{name:'Continue to purpose & amount'}).click();
  const batch=dialog.getByTestId('other-tax-batch');
  await expect(batch).toBeVisible();
  await expect(batch.getByTestId('other-tax-taxpayer-tabs').locator('.other-tax-taxpayer-chip')).toHaveCount(2);
  await expect(batch).toContainText('Saved Taxpayer Two');
  await expect(batch).toContainText('Saved Taxpayer Three');
  await expect(batch.locator('[data-head-group="Tax with Return"]')).toHaveCount(0);
  expect(writes).toEqual([]);
});

test('signed-in OTHER Tax uses only saved beneficiaries and never exposes manual taxpayer entry', async ({ page }) => {
  await page.route('**/functions/v1/demo-story1-taxpay/authorizations?actor=user1', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [], simulationOnly: true }),
  }));
  await page.goto('/?action=taxpayer_login');
  const login = page.getByRole('dialog', { name: 'Log In to your Shohojkor Account' });
  await login.locator('#taxpayer-login-user-id').fill(testLoginTin('user1'));
  await expect(login.locator('#taxpayer-login-user-id')).toHaveValue(testLoginTin('user1'));
  await login.getByLabel('Password', { exact: true }).fill('user1');
  await login.getByRole('button', { name: 'Login' }).click();
  await expect(login).toHaveCount(0);
  await page.goto('/?action=landing');
  await openLegacyTaxServiceChoice(page);
  const dialog = page.getByRole('dialog', { name: 'Pay Tax' });
  await enterTaxPayService(dialog, 'OTHER_TAX_PAYMENT', 'OTHER');
  const picker=dialog.getByTestId('saved-beneficiary-picker');
  await expect(picker).toBeVisible();
  await expect(picker.getByRole('button',{name:'Manage beneficiaries'})).toBeVisible();
  await expect(dialog.locator('#guest-tin, #guest-payer-name, #other-tax-primary-name')).toHaveCount(0);
  await expect(dialog.getByTestId('other-tax-taxpayer-list')).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Add another taxpayer' })).toHaveCount(0);
  await expect(dialog.getByText('Authorized taxpayers',{exact:true})).toHaveCount(0);
  await expect(dialog.locator('#guest-notice-ref')).toHaveCount(0);
  await expect(dialog.getByRole('button', { name: 'Continue to purpose & amount' })).toBeDisabled();
  await expect(dialog.getByTestId('other-tax-batch')).toHaveCount(0);
});


test('Step 1 shows a pending calculation rather than a misleading zero', async ({ page }) => {
  const dialog = await getFlow(page);
  await expect(dialog.getByTestId('other-tax-taxpayer-list')).toContainText('0 taxpayers added');
  await expect(dialog.locator('.payment-form-summary__total')).toHaveText('—');
  await expect(dialog.locator('.payment-form-summary__help')).toHaveCount(0);
});

test('additional taxpayers are not blocked by an unapproved 20-person limit', async ({ page }) => {
  test.setTimeout(90000);
  const dialog = await getFlow(page);
  await dialog.locator('#guest-tin').fill('111111111111');
  await dialog.getByTestId('other-tax-primary-taxpayer').getByRole('button', { name: 'Search', exact: true }).click();
  await dialog.getByTestId('other-tax-primary-taxpayer').getByRole('button', { name: 'Add taxpayer' }).click();
  const add = dialog.getByRole('button', { name: 'Add another taxpayer' });
  for (let index = 0; index < 20; index++) {
    await add.click();
    const row = dialog.getByTestId('other-tax-taxpayer').last();
    await row.locator('input[id^="other-tax-tin-"]').fill(String(index + 100).padStart(12, '0'));
    await row.getByRole('button', { name: 'Search', exact: true }).click();
    await row.getByRole('button', { name: 'Add taxpayer' }).click();
  }
  await expect(dialog.getByTestId('other-tax-taxpayer')).toHaveCount(20);
  await expect(dialog.getByTestId('other-tax-taxpayer-list')).toContainText('21 taxpayers added');
  await expect(add).toBeEnabled();
  await expect(dialog.getByText('Maximum 20 taxpayers per payment.')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Remove taxpayer 21' }).click();
  await expect(dialog.getByTestId('other-tax-taxpayer')).toHaveCount(19);
});


test('own-tax payment hides redundant taxpayer picker and keeps bulk actions beside search', async ({ page }) => {
  await page.goto('/?action=taxpayer_login');
  const login = page.getByRole('dialog', { name: 'Log In to your Shohojkor Account' });
  await login.locator('#taxpayer-login-user-id').fill(testLoginTin('user1'));
  await expect(login.locator('#taxpayer-login-user-id')).toHaveValue(testLoginTin('user1'));
  await login.getByLabel('Password', { exact: true }).fill('user1');
  await login.getByRole('button', { name: 'Login' }).click();
  await page.goto('/?action=landing');
  await openLegacyTaxServiceChoice(page);
  const dialog = page.getByRole('dialog', { name: 'Pay Tax' });
  await enterTaxPayService(dialog, 'OTHER_TAX_PAYMENT', 'SELF');
  await dialog.getByRole('button', { name: 'Continue to purpose & amount' }).click();

  const batch = dialog.getByTestId('other-tax-batch');
  await expect(batch.getByTestId('other-tax-taxpayer-tabs')).toHaveCount(0);
  await expect(batch.getByText('Paying tax for')).toHaveCount(0);
  await expect(batch.getByRole('searchbox', { name: 'Find a payment head' })).toBeVisible();
  const selection = batch.getByTestId('other-tax-selection-menu');
  await expect(selection.locator('summary')).toBeVisible();
  const [searchBox, menuBox] = await Promise.all([
    batch.locator('.other-tax-head-tools__search').boundingBox(),
    selection.locator('summary').boundingBox(),
  ]);
  expect(searchBox).not.toBeNull();
  expect(menuBox).not.toBeNull();
  expect(Math.abs(searchBox!.y - menuBox!.y)).toBeLessThanOrEqual(2);
  await batch.getByRole('searchbox', { name: 'Find a payment head' }).fill('68A');
  await selection.locator('summary').click();
  await selection.getByRole('button', { name: 'Select all matching' }).click();
  await expect(selection).not.toHaveAttribute('open', '');
  await expect(batch.getByTestId('other-tax-line')).toHaveCount(1);
  await selection.locator('summary').click();
  await selection.getByRole('button', { name: 'Clear selection' }).click();
  await expect(batch.getByTestId('other-tax-line')).toHaveCount(0);
});

test('other-tax modal scrolls only the head list and keeps calculation and footer fixed on desktop', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Desktop pinned modal and independent scroll contract');
  await page.setViewportSize({ width: 1280, height: 900 });
  const dialog = await getFlow(page);
  await dialog.locator('#guest-tin').fill('111111111111');
  await dialog.getByRole('button', { name: /^Search(?: TIN)?$/ }).click();
  await dialog.getByTestId('other-tax-primary-taxpayer').getByRole('button', { name: 'Add taxpayer' }).click();
  await dialog.locator('#guest-payer-name').fill('Sample Payer');
  await dialog.locator('#guest-phone').fill('01712345678');
  await dialog.getByRole('button', { name: 'Continue to purpose & amount' }).click();
  const batch = dialog.getByTestId('other-tax-batch');
  const menu = batch.getByTestId('other-tax-selection-menu');
  await menu.locator('summary').click();
  await menu.getByRole('button', { name: 'Select all', exact: true }).click();
  await batch.locator('[data-head-group="Penalty"] > summary').click();

  const body = dialog.locator('.taxpay-modal__body');
  const left = batch.locator('.payment-form-layout__sections');
  const calc = dialog.locator('.taxpay-modal__body .payment-form-summary');
  const footer = dialog.locator('.taxpay-modal__footer');
  await expect(body).toHaveCSS('overflow', 'hidden');
  await expect(left).toHaveCSS('overflow-y', 'auto');
  await expect(calc).toHaveCSS('overflow', 'hidden');
  expect(await left.evaluate(el => el.scrollHeight > el.clientHeight + 8)).toBe(true);
  const [calcBefore, footerBefore] = await Promise.all([calc.boundingBox(), footer.boundingBox()]);
  await left.evaluate(el => { el.scrollTop = el.scrollHeight; });
  await expect.poll(() => left.evaluate(el => el.scrollTop)).toBeGreaterThan(40);
  const [calcAfter, footerAfter] = await Promise.all([calc.boundingBox(), footer.boundingBox()]);
  expect(Math.abs(calcAfter!.y - calcBefore!.y)).toBeLessThanOrEqual(2);
  expect(Math.abs(footerAfter!.y - footerBefore!.y)).toBeLessThanOrEqual(2);
  expect(await body.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  expect(await body.evaluate(el => el.scrollHeight - el.clientHeight)).toBeLessThanOrEqual(2);
});

test('compact search/selection stays operable at 320px without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  const dialog = await getFlow(page);
  await dialog.locator('#guest-tin').fill('111111111111');
  await dialog.getByRole('button', { name: /^Search(?: TIN)?$/ }).click();
  await dialog.getByTestId('other-tax-primary-taxpayer').getByRole('button', { name: 'Add taxpayer' }).click();
  await dialog.locator('#guest-payer-name').fill('Sample Payer');
  await dialog.locator('#guest-phone').fill('01712345678');
  await dialog.getByRole('button', { name: 'Continue to purpose & amount' }).click();
  const batch = dialog.getByTestId('other-tax-batch');
  await expect(batch.getByTestId('other-tax-taxpayer-tabs')).toHaveCount(0);
  await batch.getByRole('searchbox', { name: 'Find a payment head' }).fill('68A');
  const menu = batch.getByTestId('other-tax-selection-menu');
  await menu.locator('summary').click();
  await menu.getByRole('button', { name: 'Select all matching' }).click();
  await expect(batch.getByTestId('other-tax-line')).toHaveCount(1);
  expect(await dialog.locator('.taxpay-modal__body').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  await expect(dialog.getByRole('button', { name: 'Continue to payment channel' })).toBeVisible();
});

test('F-039 signed-in Other Tax combines a saved beneficiary with a confirmed one-time recipient without saving it',async({page})=>{
  const writes:string[]=[];
  const submitted:Record<string,any>[]=[];
  const exactPostBodies:string[]=[];
  const {dialog}=await mockSignedInOtherTax(page,writes);
  await mockSubmittedPaymentSqlReadback(page);
  await page.route('**/functions/v1/demo-story1-taxpay/payments',async route=>{
    const rawBody=route.request().postData();
    if(typeof rawBody!=='string')throw Error('Browser payment POST body unavailable');
    exactPostBodies.push(rawBody);
    submitted.push(route.request().postDataJSON() as Record<string,any>);
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({
      success:true,id:'00000000-0000-4000-8000-000000000779',status:'SIMULATED_SUCCESS',
      mirrored:true,simulationOnly:true,
    })});
  });

  const picker=dialog.getByTestId('saved-beneficiary-picker');
  await expect(picker.getByRole('checkbox',{name:'Select Saved Taxpayer Two'})).toBeVisible();
  const continueButton=dialog.getByRole('button',{name:'Continue to purpose & amount'});
  await expect(continueButton).toBeDisabled();
  await picker.getByRole('checkbox',{name:'Select Saved Taxpayer Two'}).check();
  await expect(continueButton).toBeEnabled();
  await continueButton.click();

  const batch=dialog.getByTestId('other-tax-batch');
  await batch.locator('[data-head-group="Advance Tax"] summary').click();
  await batch.getByRole('checkbox',{name:/Select 68A/}).check();
  const firstLine=batch.getByTestId('other-tax-line');
  await firstLine.locator('select[id^="other-tax-year"]').selectOption('2026-27');
  await firstLine.locator('input[id^="other-tax-amount"]').fill('10');
  await dialog.locator('.taxpay-modal__back').click();

  const oneTime=dialog.getByTestId('one-time-taxpayer-entry');
  await expect(oneTime).toBeVisible();
  await oneTime.locator('#other-tax-one-time-tin').fill('222222222222');
  await oneTime.getByRole('button',{name:'Search one-time taxpayer'}).click();
  await expect(oneTime.getByRole('alert')).toContainText('already selected or saved');
  await expect(picker.getByRole('checkbox',{name:'Select Saved Taxpayer Two'})).toBeChecked();

  await oneTime.locator('#other-tax-one-time-tin').fill('123456789012');
  await oneTime.getByRole('button',{name:'Search one-time taxpayer'}).click();
  await expect(oneTime.getByRole('alert')).toContainText('TIN information not found');
  await oneTime.getByRole('button',{name:'Clear TIN search'}).click();
  await expect(picker.getByRole('checkbox',{name:'Select Saved Taxpayer Two'})).toBeChecked();

  await oneTime.locator('#other-tax-one-time-tin').fill('444444444444');
  await oneTime.getByRole('button',{name:'Search one-time taxpayer'}).click();
  await expect(oneTime.getByTestId('one-time-taxpayer-preview')).toContainText('Us** 4');
  await oneTime.getByRole('button',{name:'Add to this payment'}).click();
  await expect(oneTime.getByTestId('confirmed-one-time-taxpayer')).toContainText('444*********');
  // T03: cancel the one-time addition and retry without changing saved payees
  // or discarding the first recipient's existing head/year/amount line.
  await oneTime.getByRole('button',{name:'Remove from this payment'}).click();
  await expect(picker.getByRole('checkbox',{name:'Select Saved Taxpayer Two'})).toBeChecked();
  await expect(oneTime.getByTestId('confirmed-one-time-taxpayer')).toHaveCount(0);
  await oneTime.locator('#other-tax-one-time-tin').fill('444444444444');
  await oneTime.getByRole('button',{name:'Search one-time taxpayer'}).click();
  await oneTime.getByRole('button',{name:'Add to this payment'}).click();
  await expect(oneTime.getByTestId('confirmed-one-time-taxpayer')).toContainText('444*********');
  await expect(picker.getByTestId('beneficiary-list-accordion')).not.toContainText('444444444444');
  await continueButton.click();

  const preserved=batch.getByTestId('other-tax-line');
  await expect(preserved).toHaveCount(1);
  await expect(preserved.locator('input[id^="other-tax-amount"]')).toHaveValue('10');
  const tabs=batch.getByTestId('other-tax-taxpayer-tabs').getByRole('button');
  await expect(tabs).toHaveCount(2);
  await tabs.nth(1).click();
  // Returning from Step 1 remounts the editor with its head groups collapsed.
  // Explicitly open the approved Advance Tax disclosure for this recipient.
  const advanceGroup=batch.locator('[data-head-group="Advance Tax"]');
  await expect(advanceGroup).not.toHaveAttribute('open','');
  await advanceGroup.locator('summary').click();
  await expect(advanceGroup).toHaveAttribute('open','');
  await batch.getByRole('checkbox',{name:/Select 68B/}).check();
  const secondLine=batch.getByTestId('other-tax-line');
  await secondLine.locator('select[id^="other-tax-year"]').selectOption('2025-26');
  await secondLine.locator('input[id^="other-tax-amount"]').fill('20');
  await dialog.getByRole('button',{name:'Continue to payment channel'}).click();
  await dialog.getByRole('button',{name:'Pay online'}).click();
  await dialog.getByRole('button',{name:'Mobile banking'}).click();
  await dialog.getByRole('radio',{name:'bKash'}).check();
  await dialog.getByRole('checkbox',{name:/I confirm each taxpayer TIN/}).check();
  await dialog.getByRole('button',{name:/Pay ৳ 30/}).click();
  await expect(dialog.getByRole('heading',{name:'Payment record saved'})).toBeVisible({timeout:15000});

  expect(submitted).toHaveLength(1);
  expect(submitted[0].amountMinor).toBe(3000);
  const details=submitted[0].details as {payerTin:string;payerMode:string;combinedPayment:boolean;allocationContractVersion:number;allocations:Array<{allocationId:string;taxpayerTin:string;taxpayerName:string;headId:number;assessmentYear:string;amountMinor:number}>};
  expect(details).toMatchObject({payerTin:'1111111111111',payerMode:'OTHER',combinedPayment:true,allocationContractVersion:3});
  expect(details.allocations.map(({taxpayerTin,taxpayerName,headId,assessmentYear,amountMinor})=>
    [taxpayerTin,taxpayerName,headId,assessmentYear,amountMinor])).toEqual([
      ['222222222222','Saved Taxpayer Two',122,'2026-27',1000],
      ['444444444444','User 4',123,'2025-26',2000],
    ]);
  const allocationIds=details.allocations.map(item=>item.allocationId);
  expect(allocationIds.every(id=>typeof id==='string'&&id.trim().length>0)).toBe(true);
  expect(new Set(allocationIds).size).toBe(2);
  expect(submitted[0].details.receiptSnapshot.allocationItems.map(
    (item:{allocationId:string})=>item.allocationId)).toEqual(allocationIds);
  expect(exactPostBodies).toHaveLength(1);
  await recordWs1BrowserOrigin('signed-in',exactPostBodies[0],test.info().project.name);

  await dialog.getByRole('button',{name:'Payment certificate'}).click();
  const receipt=dialog.locator('.receipt-view__paper');
  await expect(receipt).toContainText('222222222222');
  await expect(receipt).toContainText('444444444444');
  await expect(receipt).toContainText('2025-26');
  await expect(receipt).toContainText('৳ 30');
  expect(writes).toEqual([]);
  await page.goto('/?action=beneficiaries');
  await expect(page.getByTestId('beneficiaries-page')).toBeVisible();
  await expect(page.getByTestId('beneficiaries-page')).toContainText('222*********');
  await expect(page.getByTestId('beneficiaries-page')).not.toContainText('444444444444');
});

test('F-039 Bengali saved-and-one-time recipient selection preserves the saved list after cancel and retry',async({page})=>{
  const writes:string[]=[];
  const {dialog}=await mockSignedInOtherTax(page,writes,'bn');
  const picker=dialog.getByTestId('saved-beneficiary-picker');
  const selected=picker.getByRole('checkbox',{name:'নির্বাচন করুন Saved Taxpayer Two'});
  await expect(selected).toBeVisible();
  await selected.check();
  await expect(selected).toBeChecked();

  const oneTime=dialog.getByTestId('one-time-taxpayer-entry');
  await expect(oneTime.getByRole('heading',{name:'এই পেমেন্টের জন্য নতুন করদাতা যোগ করুন'})).toBeVisible();
  await oneTime.locator('#other-tax-one-time-tin').fill('444444444444');
  await oneTime.getByRole('button',{name:'করদাতার টিআইএন খুঁজুন'}).click();
  await expect(oneTime.getByTestId('one-time-taxpayer-preview')).toContainText('444*********');
  await expect(oneTime.getByTestId('one-time-taxpayer-preview').getByRole('button',{name:'টিআইএন দেখুন'})).toBeVisible();
  await oneTime.getByRole('button',{name:'এই পেমেন্টে যোগ করুন'}).click();
  await expect(oneTime.getByTestId('confirmed-one-time-taxpayer')).toContainText('444*********');
  await oneTime.getByRole('button',{name:'পেমেন্ট থেকে সরান'}).click();
  await expect(selected).toBeChecked();
  await oneTime.locator('#other-tax-one-time-tin').fill('444444444444');
  await oneTime.getByRole('button',{name:'করদাতার টিআইএন খুঁজুন'}).click();
  await oneTime.getByRole('button',{name:'এই পেমেন্টে যোগ করুন'}).click();
  await expect(oneTime.getByTestId('confirmed-one-time-taxpayer')).toContainText('444*********');
  await expect(picker.getByTestId('beneficiary-list-accordion')).not.toContainText('444444444444');
  await expect(selected).toBeChecked();
  await dialog.getByRole('button',{name:'খাত ও পরিমাণে এগিয়ে যান'}).click();
  const batch=dialog.getByTestId('other-tax-batch');
  const group=batch.locator('details[data-head-group="Advance Tax"]');
  await group.locator('summary').click();
  const row=group.locator('[data-head-row="121"]');
  const info=row.getByTestId('payment-head-law-info');
  await info.click();
  const tip=page.getByTestId('payment-head-law-tooltip');
  await expect(tip).toBeVisible();
  await expect(tip).toContainText('ধারা ১৫৪–১৫৫');
  await expect(row.getByRole('checkbox')).not.toBeChecked();
  await page.keyboard.press('Escape');
  await expect(tip).toHaveCount(0);
  await expect(dialog).toBeVisible();
  expect(writes).toEqual([]);
});

test('F-039 unified account dashboard: own TIN and saved recipients share the approved workspace without changing saved lists', async ({page})=>{
  const writes:string[]=[];
  const {dialog}=await mockSignedInOtherTax(page,writes,'en','OTHER',true);
  const own=dialog.getByTestId('unified-account-own').getByRole('checkbox');
  const picker=dialog.getByTestId('saved-beneficiary-picker');
  await expect(dialog.getByTestId('unified-v5-tin-blocks').locator('span')).toHaveCount(12);
  await expect(dialog.locator('.unified-account-beneficiaries').getByRole('button',{name:'Manage beneficiaries',exact:true})).toBeVisible();
  await expect(dialog.getByTestId('unified-taxpayer-count')).toHaveText('0');
  await assertAccountDraftFooter(dialog);
  await own.check();
  await expect(dialog.getByTestId('unified-taxpayer-count')).toHaveText('1');
  const saved=picker.getByRole('checkbox',{name:'Select Saved Taxpayer Two'});
  await saved.check();
  await expect(dialog.getByTestId('unified-taxpayer-count')).toHaveText('2');
  await own.uncheck();
  await expect(dialog.getByTestId('unified-taxpayer-count')).toHaveText('1');
  await expect(saved).toBeChecked();
  await dialog.getByRole('button',{name:'Continue to Payment Head'}).click();
  const batch=dialog.getByTestId('other-tax-batch');
  await expect(batch).toBeVisible();
  await expect(batch.getByTestId('unified-v5-return-group')).toBeVisible();
  await assertAccountDraftFooter(dialog);
  await expectTaxHeadSpacing(batch);
  await expect(dialog.getByTestId('frequent-category-section')).toHaveCount(0);
  expect(writes).toEqual([]);
});


test('F-039 unified frequent head is owner-scoped and opens the original editor without adding an allocation', async ({page})=>{
  const writes:string[]=[];
  const {dialog}=await mockSignedInOtherTax(page,writes,'en','OTHER',true,true);
  await dialog.getByTestId('unified-account-own').getByRole('checkbox').check();
  await dialog.getByRole('button',{name:'Continue to Payment Head'}).click();
  const batch=dialog.getByTestId('other-tax-batch');
  const rail=batch.getByTestId('frequent-category-section');
  await expect(rail).toBeVisible();
  await expect(rail.locator('[data-frequent-head-id]')).toHaveCount(1);
  await expect(rail.locator('[data-frequent-head-id="125"]')).toBeVisible();
  await expect(batch.getByTestId('other-tax-line')).toHaveCount(0);
  await rail.locator('[data-frequent-head-id="125"]').click();
  const original=batch.getByTestId('unified-v5-return-checkbox');
  await expect(original).toBeVisible();
  await expect(original).not.toBeChecked();
  await expect(batch.getByTestId('other-tax-line')).toHaveCount(0);
  await original.check();
  await expect(batch.getByTestId('other-tax-line')).toHaveCount(1);
  expect(writes).toEqual([]);
});


test('F-039 signed-in calculation restores independent taxpayer head disclosure without writes',async({page})=>{
  const writes:string[]=[];
  const {dialog}=await mockSignedInOtherTax(page,writes,'en','OTHER',true);
  await dialog.getByTestId('unified-account-own').getByRole('checkbox').check();
  await dialog.getByTestId('saved-beneficiary-picker').getByRole('checkbox',{name:'Select Saved Taxpayer Two'}).check();
  await dialog.getByRole('button',{name:'Continue to Payment Head'}).click();
  const batch=dialog.getByTestId('other-tax-batch');
  const group=batch.locator('[data-head-group="Advance Tax"]');
  await group.locator('summary').click();
  await batch.getByRole('checkbox',{name:/Select 68A/}).check();
  await batch.getByTestId('other-tax-line').first().locator('input[id^="other-tax-amount-"]').fill('125');
  const tabs=batch.getByTestId('other-tax-taxpayer-tabs').locator('button[data-taxpayer-id]');
  await tabs.nth(1).click();
  if(await group.getAttribute('open')===null)await group.locator('summary').click();
  await batch.getByRole('checkbox',{name:/Select 68A/}).check();
  await batch.getByTestId('other-tax-line').first().locator('input[id^="other-tax-amount-"]').fill('75');
  const mobile=dialog.getByTestId('mobile-payment-calculation');
  if(await mobile.count()&&await mobile.getAttribute('open')===null)await mobile.getByTestId('mobile-payment-calculation-toggle').click();
  const calculation=dialog.getByTestId('v5-compact-taxpayer-summary');
  const cards=calculation.locator('details.payment-form-summary__compact-owner');
  await expect(cards).toHaveCount(2);
  await cards.nth(0).locator('summary').click();
  await cards.nth(1).locator('summary').click();
  await expect(cards.nth(0).getByTestId('selected-taxpayer-head-list')).toContainText('125');
  await expect(cards.nth(1).getByTestId('selected-taxpayer-head-list')).toContainText('75');
  await cards.nth(0).locator('summary').click();
  await expect(cards.nth(0)).not.toHaveAttribute('open','');
  await expect(cards.nth(1)).toHaveAttribute('open','');
  await expect(dialog.locator('.payment-form-summary__total')).toContainText('200');
  await expect(dialog.getByRole('button',{name:'Copy TIN'})).toHaveCount(0);
  expect(writes).toEqual([]);
});

for (const other of [false,true]) {
  test('F-039 signed-in Final Preview uses read-only owner details for '+(other?'facilitated':'own')+' payment',async({page})=>{
    const writes:string[]=[];
    const {dialog}=await mockSignedInOtherTax(page,writes,'en','OTHER',true);
    if(other) await dialog.getByTestId('saved-beneficiary-picker').getByRole('checkbox',{name:'Select Saved Taxpayer Two'}).check();
    else await dialog.getByTestId('unified-account-own').getByRole('checkbox').check();
    await dialog.getByRole('button',{name:'Continue to Payment Head'}).click();
    const batch=dialog.getByTestId('other-tax-batch');
    const group=batch.locator('details[data-head-group="Advance Tax"]');
    await group.locator('summary').click();
    await batch.getByRole('checkbox',{name:/Select 68A/}).check();
    await batch.getByTestId('other-tax-line').locator('input[id^="other-tax-amount-"]').fill('700');
    await dialog.getByRole('button',{name:'Continue to Final Preview'}).click();
    await expect(dialog.locator('.taxpay-modal__title')).toHaveText('Final preview');
    const details=dialog.getByTestId('signed-in-facilitator-details');
    await expect(details.locator('dt')).toHaveText(['Facilitator name','Facilitator TIN','Mobile number','Email address']);
    await expect(details.locator('dd')).toHaveText(['Md. Arif Rahman','111'+'*'.repeat(10),'01700000001','facilitator@example.invalid']);
    await expect(dialog.getByRole('heading',{name:'Facilitator details'})).toBeVisible();
    await expect(details.locator('input,button,textarea')).toHaveCount(0);
    await expect(dialog.locator('#guest-payer-name,#guest-payer-tin,#guest-phone,#guest-receipt-email,#guest-notice-ref,.unified-v5-payer-hint')).toHaveCount(0);
    if(other) await expect(dialog.getByTestId('unified-v3-payment-details')).toContainText('Saved Taxpayer Two');
    await expect(dialog.getByTestId('unified-v5-payment-total')).toContainText('700');
    const remarks=dialog.locator('#guest-payment-remarks');
    const counter=dialog.getByTestId('payment-remarks-counter');
    await expect(remarks).toBeEditable();
    await expect(counter).toHaveText('0/450');

    // Count Unicode code points: 449 Bengali characters plus one supplementary-plane emoji.
    const first449='ক'.repeat(449);
    const limit450=first449+'😀';
    await remarks.fill(first449);
    await expect(remarks).toHaveValue(first449);
    await expect(counter).toHaveText('449/450');
    await remarks.focus();
    await page.keyboard.insertText('😀');
    await expect(remarks).toHaveValue(limit450);
    await expect(counter).toHaveText('450/450');
    await expect(dialog.getByTestId('payment-remarks-validation')).toHaveCount(0);

    // An attempted 451st code point is rejected, retained text stays intact, and feedback is announced.
    await page.keyboard.insertText('x');
    await expect(remarks).toHaveValue(limit450);
    await expect(counter).toHaveText('450/450');
    const validation=dialog.getByTestId('payment-remarks-validation');
    await expect(validation).toBeVisible();
    await expect(validation).toHaveAttribute('role','status');
    await expect(validation).toHaveAttribute('aria-live','polite');
    await expect(validation).toContainText('Maximum 450 characters reached. Extra characters were not added.');
    await expect(remarks).not.toHaveAttribute('aria-invalid','true');

    // Filling supplementary-plane characters must also honor the 450-code-point limit.
    const unicode450='😀'.repeat(450);
    await remarks.fill(unicode450);
    await expect(remarks).toHaveValue(unicode450);
    await expect(counter).toHaveText('450/450');
    await expect(validation).toHaveCount(0);
    await remarks.fill('😀'.repeat(451));
    await expect(remarks).toHaveValue(unicode450);
    await expect(counter).toHaveText('450/450');
    await expect(validation).toBeVisible();
    await expect(validation).toContainText('Maximum 450 characters reached. Extra characters were not added.');

    // Valid Unicode input clears the transient limit message and remains eligible for payment.
    await remarks.fill(first449);
    await expect(counter).toHaveText('449/450');
    await expect(validation).toHaveCount(0);
    await remarks.focus();
    await page.keyboard.insertText('😀');
    await expect(remarks).toHaveValue(limit450);
    await expect(counter).toHaveText('450/450');
    await expect(validation).toHaveCount(0);
    await dialog.getByRole('button',{name:'Make Payment'}).click();
    await expect(dialog.getByTestId('unified-v5-payment-channel-screen')).toBeVisible();
    // The payment-method Back action must retain the validated multilingual
    // remarks, selected owner and amount, without issuing any payment write.
    await dialog.getByRole('button',{name:'Back',exact:true}).click();
    await expect(remarks).toHaveValue(limit450);
    await expect(counter).toHaveText('450/450');
    await expect(validation).toHaveCount(0);
    await expect(dialog.getByTestId('unified-v5-payment-total')).toContainText('700');
    if(other) await expect(dialog.getByTestId('unified-v3-payment-details')).toContainText('Saved Taxpayer Two');
    await dialog.getByRole('button',{name:'Make Payment'}).click();
    await expect(dialog.getByTestId('unified-v5-payment-channel-screen')).toBeVisible();
    expect(writes).toEqual([]);
  });
}
