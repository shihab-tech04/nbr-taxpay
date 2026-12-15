import {sampleTinForUserNumber} from '../../src/data/sampleTinSuggestions';
function testLoginTin(id:string):string {
  const n=/^user(\d+)$/.exec(id);
  const tin=n?sampleTinForUserNumber(Number(n[1])):null;
  if(!tin)throw new Error('Unknown synthetic login fixture: '+id);
  return tin;
}
import {test,expect} from '@playwright/test';

test('profile-scoped tags reconcile dashboard family/friends/clients and filter Activity',async({page})=>{
  const date='2026-11-07T00:00:00Z';
  const list={id:'00000000-0000-4000-8000-000000000101',name:'Family and clients',created_at:date};
  const people=[
    {tin:'222222222222',display_name:'User 2',tag:'friends_family',relationship:'mother',other_label:null},
    {tin:'888888888888',display_name:'User 8',tag:'friends_family',relationship:'friends',other_label:null},
    {tin:'909000000011',display_name:'Taxpayer Account 11',tag:'clients',relationship:null,other_label:null},
    {tin:'909000000019',display_name:'Taxpayer Account 19',tag:'others',relationship:null,other_label:'Vendor'},
  ].map((data,index)=>({id:'00000000-0000-4000-8000-'+String(index+200).padStart(12,'0'),list_id:list.id,created_at:date,updated_at:date,...data}));
  await page.route('**/auth/v1/user',route=>route.fulfill({status:401,contentType:'application/json',body:'{"message":"No session"}'}));
  await page.route('**/functions/v1/taxpay-guest-beneficiaries',route=>{
    const body=route.request().postDataJSON() as {action?:string;offset?:number;limit?:number};
    const settings={language:'en',selectedListId:list.id,paymentSessionId:'00000000-0000-4000-8000-000000000099'};
    const data=body.action==='demo-login'?{...settings,profileId:'user1',capability:'A'.repeat(43)}
      :body.action==='demo-settings'?settings
      :body.action==='open'?{active:true}
      :body.action==='lists'?[list]
      :body.action==='people'?people.slice(body.offset??0,(body.offset??0)+(body.limit??500))
      :[];
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,data})});
  });
  await page.goto('/?action=taxpayer_login');
  const login=page.getByRole('dialog',{name:'Login to your sohojkor account'});
  await login.getByLabel('TIN',{exact:true}).fill(testLoginTin('user1'));
  await login.getByLabel('Password',{exact:true}).fill('user1');
  await login.getByRole('button',{name:'Login'}).click();
  await expect(login).toHaveCount(0);
  await page.goto('/?action=taxpayer_home&qaScenario=1');
  await page.getByRole('combobox',{name:'Assessment year'}).selectOption('2025-2026');
  await page.getByTestId('dashboard-chart-source').getByRole('button',{name:'Examples'}).click();
  await page.getByTestId('dashboard-recipient-advanced').locator('summary').click();
  const summary=page.getByTestId('dashboard-beneficiary-breakdown');
  await expect(summary).toContainText('113,500');
  await expect(summary.locator('[data-tag="family"]')).toContainText('30,000');
  await expect(summary.locator('[data-tag="friends"]')).toContainText('6,500');
  await expect(summary.locator('[data-tag="clients"]')).toContainText('45,000');
  await expect(summary.locator('[data-tag="unassigned"]')).toContainText('32,000');
  await summary.locator('[data-tag="friends"]').click();
  await expect(summary.getByTestId('dashboard-selected-tag')).toContainText('Friends');
  await summary.locator('[data-tag="friends"]').click();
  // The example-only tag assertions are an isolated local QA scenario.
  await page.goto('/?action=history&qaScenario=1&scenarioYear=2025-2026');
  await page.getByRole('button',{name:'Filter',exact:true}).click();
  const assertReference=async(reference:string)=>{
    const panel=page.locator('.taxpayer-transaction-panel');
    const search=panel.getByRole('searchbox');
    await search.fill(reference);
    const row=panel.locator('tbody tr[data-clickable-row="true"]:visible,li.taxpay-mobile-table-card[role="button"]:visible');
    await expect(row).toHaveCount(1);
    await expect(row).toBeVisible();
    await row.click();
    const detail=page.getByTestId('payment-lifecycle-details');
    await expect(detail).toContainText(reference);
    await page.keyboard.press('Escape');
    await expect(detail).toHaveCount(0);
    await search.fill('');
  };
  const filter=page.getByRole('combobox',{name:'Filter transactions by beneficiary tag'});
  await expect(filter).toBeVisible();
  await filter.selectOption('friends');
  await expect(page.locator('.taxpay-office-register__count')).toContainText('1 / 14');
  await assertReference('DEMO-TRAVEL-01');
  await filter.selectOption('clients');
  await expect(page.locator('.taxpay-office-register__count')).toContainText('1 / 14');
  await assertReference('DEMO-PAY-02');
  await filter.selectOption('all');
  await expect(page.locator('.taxpay-office-register__count')).toContainText('14');
  const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(2);
});


test('unclassified saved beneficiary payments remain unassigned with an actionable secondary repair path',async({page})=>{
  const date='2026-11-08T00:00:00Z';
  const list={id:'00000000-0000-4000-8000-000000000111',name:'Saved beneficiaries',created_at:date};
  const people=[
    {tin:'222222222222',display_name:'Saved taxpayer',tag:null,relationship:null,other_label:null},
    {tin:'888888888888',display_name:'Saved friend',tag:'friends_family',relationship:'friends',other_label:null},
    {tin:'909000000011',display_name:'Saved client',tag:'clients',relationship:null,other_label:null},
  ].map((data,index)=>({id:'00000000-0000-4000-8000-'+String(index+241).padStart(12,'0'),list_id:list.id,created_at:date,updated_at:date,...data}));
  await page.route('**/auth/v1/user',route=>route.fulfill({status:401,contentType:'application/json',body:'{"message":"No session"}'}));
  await page.route('**/functions/v1/taxpay-guest-beneficiaries',route=>{
    const body=route.request().postDataJSON() as {action?:string;offset?:number;limit?:number};
    const settings={language:'en',selectedListId:list.id,paymentSessionId:'00000000-0000-4000-8000-000000000099'};
    const data=body.action==='demo-login'?{...settings,profileId:'user1',capability:'A'.repeat(43)}
      :body.action==='demo-settings'?settings
      :body.action==='open'?{active:true}
      :body.action==='lists'?[list]
      :body.action==='people'?people.slice(body.offset??0,(body.offset??0)+(body.limit??500))
      :[];
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,data})});
  });
  await page.goto('/?action=taxpayer_login');
  const login=page.getByRole('dialog',{name:'Login to your sohojkor account'});
  await login.getByLabel('TIN',{exact:true}).fill(testLoginTin('user1'));
  await login.getByLabel('Password',{exact:true}).fill('user1');
  await login.getByRole('button',{name:'Login'}).click();
  await expect(login).toHaveCount(0);
  await page.goto('/?action=taxpayer_home&qaScenario=1');
  await page.getByRole('combobox',{name:'Assessment year'}).selectOption('2025-2026');
  await page.getByTestId('dashboard-chart-source').getByRole('button',{name:'Examples'}).click();
  await page.getByTestId('dashboard-recipient-advanced').locator('summary').click();
  const spending=page.getByTestId('dashboard-beneficiary-breakdown');
  await expect(spending).toContainText('113,500');
  await expect(spending.locator('[data-tag="family"]')).toHaveCount(0);
  await expect(spending.locator('[data-tag="friends"]')).toContainText('6,500');
  await expect(spending.locator('[data-tag="unassigned"]')).toContainText('62,000');
  await spending.locator('[data-tag="unassigned"]').click();
  await expect(spending.getByTestId('dashboard-selected-tag')).toContainText('Unclassified');
  await spending.getByRole('button',{name:'View payment records'}).click();
  await expect(page.getByRole('heading',{name:'Payments & activity'})).toBeVisible();

});
