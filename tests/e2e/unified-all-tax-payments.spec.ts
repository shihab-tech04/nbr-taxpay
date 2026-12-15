import {sampleTinForUserNumber} from '../../src/data/sampleTinSuggestions';
function testLoginTin(id:string):string {
  const n=/^user(\d+)$/.exec(id);
  const tin=n?sampleTinForUserNumber(Number(n[1])):null;
  if(!tin)throw new Error('Unknown synthetic login fixture: '+id);
  return tin;
}
import { expect, test } from '@playwright/test';

async function openV5(page: import('@playwright/test').Page, language: 'en'|'bn' = 'en') {
  await page.goto(`/?action=landing&lang=${language}`);
  await page.locator('[data-benefit="payments"]').click();
  const modal = page.getByRole('dialog', {name:language==='bn'?'কর পরিশোধ':'Pay Tax'});
  await modal.getByRole('button',{name:language==='bn'?'ওয়াক-ইন পেমেন্ট':'Walk-in Payment'}).click();
  await expect(modal.getByTestId('unified-taxpayer-workspace')).toBeVisible();
  return modal;
}

async function addTaxpayer(modal: import('@playwright/test').Locator, tin: string) {
  await modal.getByTestId('unified-tin-input').fill(tin);
  await modal.getByRole('button',{name:'Search taxpayer TIN'}).click();
  await expect(modal.getByTestId('unified-taxpayer-search-result')).toBeVisible();
  await modal.getByRole('button',{name:'Add taxpayer'}).click();
}

test('v5 frozen Step 1: exactly twelve blocks, entity alongside name and selected rail', async ({page}) => {
  await page.setViewportSize({width:1280,height:900});
  const modal=await openV5(page);
  await expect(modal.getByTestId('unified-v5-tin-blocks').locator('span')).toHaveCount(12);
  const input=modal.getByTestId('unified-tin-input');
  await expect(input).toHaveAttribute('maxlength','12');
  const search = modal.getByRole('button',{name:'Search taxpayer TIN'});
  await input.fill('22222222222');
  // The matched screenshot has no extra Clear (×) beside the label. Users
  // still edit or erase the controlled TIN with their keyboard.
  await expect(modal.getByRole('button',{name:'Clear TIN search'})).toHaveCount(0);
  await input.fill('');
  await expect(input).toHaveValue('');
  await input.fill('22222222222');
  await expect(search).toBeDisabled();
  await expect(search).toHaveCSS('background-color','rgb(245, 246, 248)');
  await input.fill('222222222222');
  await expect(search).toBeEnabled();
  await expect(search).toHaveCSS('background-color','rgb(255, 255, 255)');
  await search.click();
  const result=modal.getByTestId('unified-taxpayer-search-result');
  await expect(result.locator('.unified-v5-profile-name')).toContainText('Us** 2');
  await expect(result.locator('.unified-v5-profile-name')).toContainText('Individual');
  await expect(result.getByText('Income tax type')).toHaveCount(0);
  await expect(result.getByText('Taxpayer type')).toHaveCount(0);
  const add = modal.getByRole('button',{name:'Add taxpayer'});
  await expect(add).toHaveCSS('background-color','rgb(255, 255, 255)');
  // Approved Government Blue dark token from the shared design system.
  await expect(add).toHaveCSS('color','rgb(30, 68, 132)');
  await add.click();
  await expect(modal.getByRole('button',{name:'Continue to Payment Head'})).toBeEnabled();
  await expect(modal.getByTestId('unified-taxpayer-count')).toHaveText('1');
  await expect(modal.getByTestId('unified-taxpayer-workspace')).toContainText('Us** 2');
});

test('v5 Return checkbox composes with other taxpayer/head and written final total', async ({page}) => {
  await page.setViewportSize({width:1280,height:900});
  const modal=await openV5(page);
  await addTaxpayer(modal,'222222222222');
  await addTaxpayer(modal,'333333333333');
  await modal.getByRole('button',{name:'Continue to Payment Head'}).click();
  await expect(modal.getByText('Paying tax for').first()).toBeVisible();
  await expect(modal.getByText('Search and select').first()).toBeVisible();
  const catalogue = modal.getByTestId('other-tax-head-catalogue');
  const returnGroup = catalogue.getByTestId('unified-v5-return-group');
  await expect(returnGroup).toHaveAttribute('data-head-group', 'Tax with Return');
  await expect(returnGroup.locator('summary')).toContainText('Tax with Return');
  await expect(returnGroup.locator('.other-tax-category-trigger__count')).toHaveText('1 head');
  await expect(returnGroup.locator('[data-head-row="125"]')).toHaveCount(1);
  await returnGroup.locator('summary').click();
  const checkbox = returnGroup.getByTestId('unified-v5-return-checkbox');
  await expect(checkbox).toBeVisible();
  await expect(returnGroup.locator('[data-head-row="125"] > label')).not.toContainText(/Section 17[34]|Can be combined with other tax heads|ধারা ১৭[৩৪]|অন্যান্য কর খাতের সঙ্গে পরিশোধ করা যায়/);
  await checkbox.check();
  // Return is inside the SAME catalogue and uses exactly the same line editor,
  // not a separate custom card above the Tax head section.
  await expect(modal.locator('.unified-v5-return-card')).toHaveCount(0);
  await expect(returnGroup.getByTestId('other-tax-line')).toHaveCount(1);
  await expect(returnGroup.getByTestId('other-tax-line').locator('select[id^="other-tax-year-"]')).toHaveValue('2026-27');
  await expect(returnGroup.getByRole('button',{name:'Add another assessment year'})).toHaveCount(0);
  await expect(modal.getByText(/168 available payment heads/)).toBeVisible();
  const returnAmount=modal.getByTestId('unified-v5-return-amount');
  await returnAmount.fill('1500');
  const returnCheckboxBox = await checkbox.boundingBox();
  expect(returnCheckboxBox).not.toBeNull();
  const taxpayerTabs=modal.getByTestId('other-tax-taxpayer-tabs').locator('button[data-taxpayer-id]');
  await expect(taxpayerTabs).toHaveCount(2);
  await taxpayerTabs.nth(1).click();
  // Each taxpayer retains independent Return and ordinary head selections.
  await expect(returnGroup.getByTestId('unified-v5-return-checkbox')).not.toBeChecked();
  const batch=modal.getByTestId('other-tax-batch');
  await batch.locator('[data-head-group="Advance Tax"] > summary').click();
  const group=batch.locator('[data-head-group="Advance Tax"]');
  await expect(group).toHaveAttribute('open','');
  const catalogCheck = batch.getByRole('checkbox',{name:/Select 68A/});
  // Both Return and catalogue checkboxes belong on the LEFT of their labels.
  const leftAlignment = [
    returnCheckboxBox, await catalogCheck.boundingBox(),
  ];
  expect(leftAlignment[0]).not.toBeNull();
  expect(leftAlignment[1]).not.toBeNull();
  expect(Math.abs(leftAlignment[0]!.x - leftAlignment[1]!.x)).toBeLessThan(13);
  await catalogCheck.check();
  await batch.getByTestId('other-tax-line').first().locator('select[id^="other-tax-year-"]').selectOption('2025-26');
  await batch.getByTestId('other-tax-line').first().locator('input[id^="other-tax-amount"]').fill('4000');
  await modal.getByRole('button',{name:'Continue to Final Preview'}).click();
  await expect(modal.locator('.taxpay-modal__title')).toHaveText('Final preview');
  const review=modal.getByTestId('unified-v3-payment-details');
  await expect(review).toBeVisible();
  await expect(review.locator('tbody tr[data-taxpayer-first="true"]')).toHaveCount(2);
  const jurisdictionRows=review.getByTestId('preview-taxpayer-jurisdiction');
  await expect(jurisdictionRows).toHaveCount(2);
  await expect(jurisdictionRows.nth(0)).toContainText('Circle: 2');
  await expect(jurisdictionRows.nth(0)).toContainText('Range: 2');
  await expect(jurisdictionRows.nth(0)).toContainText('Zone: 2');
  await expect(jurisdictionRows.nth(1)).toContainText('Circle: 3');
  await expect(jurisdictionRows.nth(1)).toContainText('Range: 3');
  await expect(jurisdictionRows.nth(1)).toContainText('Zone: 3');
  const yearCells=review.locator('tbody tr td[data-year-prefix]');
  const yearLabels=await yearCells.evaluateAll(nodes=>nodes.map(node=>(node.getAttribute('data-year-prefix')||'')+node.textContent?.trim()));
  expect(yearLabels).toContain('AY 2026-27');
  expect(yearLabels).toContain('AY 2025-26');
  await expect(review).toContainText('Tax with Return');
  await expect(review).toContainText(/advance tax/i);
  const total=modal.getByTestId('unified-v5-payment-total');
  await expect(total).toContainText('5,500');
  await expect(total).toContainText('Five Thousand Five Hundred Taka only');
  // Unified Final preview uses one outer card, framed 5-column table, and standalone soft-blue total card.
  await expect(review).toHaveCSS('padding-top','0px');
  await expect(total).toHaveCSS('border-top-width','1px');
  await expect(modal.locator('.payment-review--unified-v5 .payment-review__aside')).toBeHidden();
  await expect(modal.getByTestId('unified-v5-total-in-words')).toBeVisible();
});

test('v5 390px mobile stacks taxpayer rail without page overflow', async ({page}) => {
  await page.setViewportSize({width:390,height:844});
  const modal=await openV5(page);
  await addTaxpayer(modal,'111111111111');
  const mobile=await modal.evaluate(node=>{
    const left=node.querySelector<HTMLElement>('.unified-taxpayer-workspace__editor')?.getBoundingClientRect();
    const right=node.querySelector<HTMLElement>('.unified-taxpayer-workspace__rail')?.getBoundingClientRect();
    return {leftBottom:left?.bottom,rightTop:right?.top,overflow:document.documentElement.scrollWidth>window.innerWidth+2};
  });
  expect(mobile.overflow).toBe(false);
  expect(mobile.rightTop).toBeGreaterThanOrEqual((mobile.leftBottom??0)-2);
});

test('v5 withholding-role sample profiles use their explicit read-only classifications', async ({page}) => {
  const modal = await openV5(page);
  await modal.getByTestId('unified-tin-input').fill('909000000021');
  await modal.getByRole('button', {name:'Search taxpayer TIN'}).click();
  const first = modal.getByTestId('unified-taxpayer-search-result');
  await expect(first).toContainText('Ta' + '*'.repeat(15) + '21');
  await expect(first).not.toContainText('Taxpayer Account 21');
  await expect(first.locator('.unified-v5-profile-name')).toContainText('Individual');
  await expect(first).not.toContainText('Income tax type is not confirmed for this sample profile.');
  await expect(first.getByRole('button', {name:'Add taxpayer'})).toBeEnabled();
  await first.getByRole('button', {name:'Add taxpayer'}).click();

  await modal.getByTestId('unified-tin-input').fill('909000000028');
  await modal.getByRole('button', {name:'Search taxpayer TIN'}).click();
  const second = modal.getByTestId('unified-taxpayer-search-result');
  await expect(second).toContainText('Ta' + '*'.repeat(15) + '28');
  await expect(second).not.toContainText('Taxpayer Account 28');
  await expect(second.locator('.unified-v5-profile-name')).toContainText('Company');
  await expect(second).not.toContainText('Income tax type is not confirmed for this sample profile.');
  await expect(second.getByRole('button', {name:'Add taxpayer'})).toBeEnabled();
  await second.getByRole('button', {name:'Add taxpayer'}).click();

  await expect(modal.getByRole('combobox', {name:/income tax type/i})).toHaveCount(0);
  await expect(modal.getByTestId('unified-taxpayer-count')).toHaveText('2');
  await expect(modal.getByTestId('unified-taxpayer-workspace')).toContainText('Individual');
  await expect(modal.getByTestId('unified-taxpayer-workspace')).toContainText('Company');
  await expect(modal.getByRole('button', {name:'Continue to Payment Head'})).toBeEnabled();
});

test('v5 withholding-role sample classifications remain localized in Bangla', async ({page}) => {
  const modal = await openV5(page, 'bn');
  await modal.getByTestId('unified-tin-input').fill('909000000021');
  await modal.getByRole('button', {name:'করদাতার টিআইএন অনুসন্ধান'}).click();
  const first = modal.getByTestId('unified-taxpayer-search-result');
  await expect(first.locator('.unified-v5-profile-name')).toContainText('ব্যক্তি');
  await expect(first.getByRole('button', {name:'করদাতা যোগ করুন'})).toBeEnabled();
  await first.getByRole('button', {name:'করদাতা যোগ করুন'}).click();

  await modal.getByTestId('unified-tin-input').fill('909000000028');
  await modal.getByRole('button', {name:'করদাতার টিআইএন অনুসন্ধান'}).click();
  const second = modal.getByTestId('unified-taxpayer-search-result');
  await expect(second.locator('.unified-v5-profile-name')).toContainText('কোম্পানি');
  await expect(second.getByRole('button', {name:'করদাতা যোগ করুন'})).toBeEnabled();
  await expect(modal.getByRole('combobox', {name:/আয়করের ধরন/})).toHaveCount(0);
});

test('Group 31: signed-in Accounts 21 and 28 show automatic read-only classification on own card and mixed preview without dropdowns', async ({page}, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Runs full desktop + 320px responsive check once');
  await page.setViewportSize({width: 1280, height: 900});
  await page.addInitScript(() => {
    localStorage.setItem('korbritto.demo-login-otp.v1:user21', 'complete');
    localStorage.setItem('korbritto.demo-login-otp.v1:user28', 'complete');
  });

  // Sign in as User 21 (Withholding Agent role, NON_COMPANY -> Individual)
  await page.goto('/?action=taxpayer_login&lang=en');
  const login = page.getByRole('dialog');
  await expect(login).toBeVisible();
  await login.locator('#taxpayer-login-user-id').fill(testLoginTin('user21'));
  await login.locator('#taxpayer-login-password').fill('user21');
  await login.getByTestId('taxpayer-login-submit').click();
  await expect(page).toHaveURL(/action=(?:taxpayer_home|dashboard)/);

  const openSignedInPayTax = async () => {
    await page.getByRole('complementary', {name: 'Taxpayer desktop navigation'}).getByRole('button', {name: 'Pay Tax'}).click();
    await page.getByRole('menuitem', {name: 'Pay income tax'}).click();
    const dialog = page.getByRole('dialog', {name: 'Pay Tax'});
    const startNew = dialog.getByRole('button', {name: 'Start new Tax payment'});
    const workspace = dialog.getByTestId('unified-taxpayer-workspace');
    await Promise.race([
      workspace.waitFor({state: 'visible', timeout: 8000}).catch(() => undefined),
      startNew.waitFor({state: 'visible', timeout: 8000}).catch(() => undefined),
    ]);
    if (await startNew.isVisible()) await startNew.click();
    await expect(workspace).toBeVisible();
    return dialog;
  };

  // Open Unified Pay Tax -> My taxpayer information card displays Individual (read-only, no dropdown)
  const modal = await openSignedInPayTax();
  const ownCard = modal.getByTestId('unified-account-own');
  await expect(ownCard).toContainText('Individual');
  await expect(ownCard).not.toContainText('Company');
  await expect(modal.getByRole('combobox', {name: /income tax type/i})).toHaveCount(0);

  // Select own card (Account 21: Individual) and search Account 28 (Company)
  await ownCard.getByRole('checkbox').check();
  await expect(modal.getByTestId('unified-taxpayer-count')).toHaveText('1');
  await expect(modal.getByRole('complementary', {name: 'Taxpayers in this payment'})).toContainText('Individual');
  await modal.getByTestId('unified-tin-input').fill('909000000028');
  await modal.getByRole('button', {name: 'Search taxpayer TIN'}).click();
  const searched28 = modal.getByTestId('unified-taxpayer-search-result');
  await expect(searched28).toContainText('Ta' + '*'.repeat(15) + '28');
  await expect(searched28).not.toContainText('Taxpayer Account 28');
  await expect(searched28).toContainText('Company');
  await expect(searched28).not.toContainText('Individual');

  // Verify 320px mobile width has no horizontal overflow on Step 1
  await page.setViewportSize({width: 320, height: 640});
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(2);

  // Switch to User 28 (Withholding Agent role, COMPANY -> Company) and verify own card reads Company
  await page.setViewportSize({width: 1280, height: 900});
  await page.evaluate(() => sessionStorage.clear());
  await page.goto('/?action=taxpayer_login&lang=en');
  await expect(login).toBeVisible();
  await login.locator('#taxpayer-login-user-id').fill(testLoginTin('user28'));
  await login.locator('#taxpayer-login-password').fill('user28');
  await login.getByTestId('taxpayer-login-submit').click();
  await expect(page).toHaveURL(/action=(?:taxpayer_home|dashboard)/);
  const modal28 = await openSignedInPayTax();
  const ownCard28 = modal28.getByTestId('unified-account-own');
  await expect(ownCard28).toContainText('Company');
  await expect(ownCard28).not.toContainText('Individual');
  await ownCard28.getByRole('checkbox').check();
  await expect(modal28.getByRole('complementary', {name: 'Taxpayers in this payment'})).toContainText('Company');
  await expect(modal28.getByRole('combobox', {name: /income tax type/i})).toHaveCount(0);
});

