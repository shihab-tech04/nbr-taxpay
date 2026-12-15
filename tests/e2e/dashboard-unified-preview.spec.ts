import {sampleTinForUserNumber} from '../../src/data/sampleTinSuggestions';
function testLoginTin(id:string):string {
  const n=/^user(\d+)$/.exec(id);
  const tin=n?sampleTinForUserNumber(Number(n[1])):null;
  if(!tin)throw new Error('Unknown synthetic login fixture: '+id);
  return tin;
}
import {expect,test} from '@playwright/test';

const capability='A'.repeat(43);
const sessionId='00000000-0000-4000-8000-000000004444';
type PreviewUser = 'user2'|'user30';
async function mockAccount(page:import('@playwright/test').Page, userId:PreviewUser, populated=false, failHistory=false, historyRecords?:unknown[], language:'en'|'bn'='en') {
  await page.route('**/auth/v1/user',route=>route.fulfill({status:401,contentType:'application/json',body:'{}'}));
  await page.route('**/functions/v1/taxpay-guest-beneficiaries',async route=>{
    const request=route.request().postDataJSON() as Record<string,unknown>;
    let data:unknown;
    if(request.action==='demo-login'){
      if(request.userId!==userId||request.password!==userId)
        return route.fulfill({status:401,contentType:'application/json',body:'{"success":false}'});
      data={profileId:userId,capability,paymentSessionId:sessionId,language,selectedListId:null};
    }else if(request.action==='lists'||request.action==='people'||request.action==='payment-draft-list'){data=[];}
    else if(request.action==='demo-settings'){data={language,selectedListId:null,paymentSessionId:sessionId};}
    else if(request.action==='open'){data={active:true};}
    else return route.fulfill({status:404,contentType:'application/json',body:'{"success":false}'});
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,data})});
  });
  await page.route('**/functions/v1/demo-story1-taxpay/authorizations*',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,data:[]})}));
  await page.route('**/functions/v1/demo-story1-taxpay/profile-history*',route=>{
    if(failHistory)return route.fulfill({status:503,contentType:'application/json',body:'{"error":"unavailable"}'});
    if(route.request().headers()['x-taxpay-guest-capability']!==capability)
      return route.fulfill({status:403,contentType:'application/json',body:'{}'});
    const items=historyRecords??(populated?[{
      id:'account-owned-01',transactionId:'account-owned-01',payer:userId,
      state:'SIMULATED',createdAt:'2026-11-15T10:00:00Z',simulationOnly:true,
      totalMinor:2500000,reviewStatus:'PENDING_OFFICER',
      allocations:[{id:'own-01',lineNo:1,beneficiary:userId,category:'ADVANCE_TAX',
        assessmentYear:'2026-27',amountMinor:2500000}],events:[]
    }]:[]);
    return route.fulfill({status:200,contentType:'application/json',
      body:JSON.stringify({success:true,simulationOnly:true,data:items})});
  });
  await page.goto('/?action=taxpayer_login');
  await page.getByLabel('TIN',{exact:true}).fill(testLoginTin(userId));
  await page.getByLabel('Password',{exact:true}).fill(userId);
  await page.getByTestId('taxpayer-login-submit').click();
  const otp=page.getByTestId('demo-otp-input');
  if(await otp.isVisible()){
    await otp.fill('111111');
    await page.getByTestId('taxpayer-login-submit').click();
  }
  await expect(page).toHaveURL(/action=taxpayer_home/);
}

for(const user of ['user2','user30'] as const){
  test('recipient-first dashboard keeps the approved structure with an empty '+user,async({page},info)=>{
    test.skip(!['desktop-1280','mobile-375'].includes(info.project.name),'Targeted responsive coverage');
    await mockAccount(page,user);
    const dashboard=page.getByTestId('dashboard-unified-preview');
    const analytics=dashboard.getByTestId('dashboard-payment-analytics');
    await expect(dashboard).toBeVisible();
    await expect(analytics).toHaveAttribute('data-analytics-state','empty');
    await expect(dashboard.getByRole('heading',{name:'Your tax overview'})).toBeVisible();
    await expect(dashboard.getByRole('heading',{name:'Payments at a glance'})).toBeVisible();
    await expect(dashboard.getByRole('heading',{name:'Payment recipients'})).toBeVisible();
    await expect(analytics.getByTestId('dashboard-beneficiary-breakdown')).toBeVisible();
    await expect(analytics.getByTestId('dashboard-beneficiary-breakdown').getByRole('heading',{name:'Payment relationships'})).toBeVisible();
    await expect(analytics.getByTestId('dashboard-ranked-beneficiaries')).toBeVisible();
    await expect(dashboard.getByRole('heading',{name:'Top beneficiaries'})).toBeVisible();
    // Both breakdown cards stay directly visible without details/summary disclosure even when empty.
    await expect(analytics.getByTestId('dashboard-payment-extra').locator('details, summary')).toHaveCount(0);
    await expect(analytics.getByTestId('dashboard-service-breakdown')).toBeVisible();
    await expect(analytics.getByTestId('dashboard-service-breakdown').getByRole('heading',{name:'By payment service'})).toBeVisible();
    await expect(analytics.getByTestId('dashboard-service-breakdown').locator('.taxpay-bento-analytics__total')).toHaveText('—');
    await expect(analytics.getByTestId('dashboard-role-breakdown')).toBeVisible();
    await expect(analytics.getByTestId('dashboard-role-breakdown').getByRole('heading',{name:'Payment relationships'})).toBeVisible();
    await expect(analytics.getByTestId('dashboard-recipient-advanced')).toBeVisible();
    await expect(dashboard.getByRole('heading',{name:'My tax journey'})).toBeVisible();
    await expect(dashboard.getByRole('heading',{name:'Follow-ups'})).toBeVisible();
    await expect(analytics).toContainText('No payment relationships yet');
    await expect(analytics).toContainText('No beneficiaries to show');
    await expect(analytics).toContainText('No itemized account payments');
    await expect(dashboard.getByText('Your tax journey is empty')).toBeVisible();
    await expect(dashboard.getByTestId('dashboard-overview-total')).toHaveText('৳0');
    await expect(dashboard.getByTestId('demo-sql-service-panel')).toHaveAttribute('data-scenario-user',user);
    await expect(dashboard.getByRole('heading',{name:'Payment composition'})).toHaveCount(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth))
      .toBeLessThanOrEqual(2);
  });
}

test('recipient-only dashboard keeps both breakdown cards visible and separates received allocations from payer totals',async({page},info)=>{
  test.skip(!['desktop-1280','mobile-375'].includes(info.project.name),'Targeted responsive recipient-only coverage');
  const receivedRecords=[{
    id:'third-party-rcpt-01',transactionId:'third-party-rcpt-01',payer:'user5',
    state:'SIMULATED',createdAt:'2026-11-18T10:00:00Z',simulationOnly:true,
    totalMinor:150000,reviewStatus:'PENDING_OFFICER',
    allocations:[{id:'rcpt-alloc-01',lineNo:1,beneficiary:'user2',category:'TAX_WITH_RETURN',
      assessmentYear:'2026-27',amountMinor:150000}],events:[]
  }];
  await page.route('**/auth/v1/user',route=>route.fulfill({status:401,contentType:'application/json',body:'{}'}));
  await page.route('**/functions/v1/taxpay-guest-beneficiaries',async route=>{
    const request=route.request().postDataJSON() as Record<string,unknown>;
    let data:unknown;
    if(request.action==='demo-login'){data={profileId:'user2',capability,paymentSessionId:sessionId,language:'en',selectedListId:null};}
    else if(request.action==='lists'||request.action==='people'||request.action==='payment-draft-list'){data=[];}
    else if(request.action==='demo-settings'){data={language:'en',selectedListId:null,paymentSessionId:sessionId};}
    else if(request.action==='open'){data={active:true};}
    else return route.fulfill({status:404,contentType:'application/json',body:'{"success":false}'});
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,data})});
  });
  await page.route('**/functions/v1/demo-story1-taxpay/authorizations*',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,data:[]})}));
  await page.route('**/functions/v1/demo-story1-taxpay/profile-history*',route=>{
    const view=new URL(route.request().url()).searchParams.get('view');
    const items=view==='beneficiary'?receivedRecords:[];
    return route.fulfill({status:200,contentType:'application/json',
      body:JSON.stringify({success:true,simulationOnly:true,data:items})});
  });
  await page.goto('/?action=taxpayer_login');
  await page.getByLabel('TIN',{exact:true}).fill(testLoginTin('user2'));
  await page.getByLabel('Password',{exact:true}).fill('user2');
  await page.getByTestId('taxpayer-login-submit').click();
  await expect(page).toHaveURL(/action=taxpayer_home/);
  const dashboard=page.getByTestId('dashboard-unified-preview');
  const analytics=dashboard.getByTestId('dashboard-payment-analytics');
  await expect(dashboard.getByTestId('dashboard-overview-total')).toHaveText('৳1,500');
  await expect(analytics).toHaveAttribute('data-analytics-state','recipient_only');
  await expect(analytics.getByTestId('dashboard-payment-extra').locator('details, summary')).toHaveCount(0);
  await expect(analytics.getByTestId('dashboard-service-breakdown')).toBeVisible();
  await expect(analytics.getByTestId('dashboard-role-breakdown')).toBeVisible();
  await expect(analytics.getByTestId('dashboard-service-breakdown')).not.toContainText('1,500');
  await expect(analytics.getByTestId('dashboard-role-breakdown')).not.toContainText('1,500');
  await expect(analytics.getByTestId('dashboard-service-breakdown')).toContainText('separate from payer service totals');
  await expect(analytics.getByTestId('dashboard-role-breakdown')).toContainText('remain separate');
  expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth))
    .toBeLessThanOrEqual(2);
});

test('new-account completed activity changes data inside the same layout',async({page},info)=>{
  test.skip(info.project.name!=='desktop-1280','Targeted populated record gate');
  await mockAccount(page,'user2',true);
  const dashboard=page.getByTestId('dashboard-unified-preview');
  const analytics=dashboard.getByTestId('dashboard-payment-analytics');
  await expect(analytics).toHaveAttribute('data-analytics-state','populated');
  await expect(dashboard.getByTestId('dashboard-overview-total')).toContainText('25,000');
  await expect(dashboard.getByRole('heading',{name:'Payments at a glance'})).toBeVisible();
  await expect(dashboard.getByRole('heading',{name:'Top beneficiaries'})).toBeVisible();
  await expect(analytics.getByTestId('dashboard-payment-extra').locator('details, summary')).toHaveCount(0);
  await expect(dashboard.getByTestId('dashboard-service-breakdown')).toContainText('By payment service');
  await expect(dashboard.getByTestId('dashboard-service-breakdown')).toContainText('Advance Tax');
  await expect(dashboard.getByTestId('dashboard-service-breakdown')).toContainText('৳ 25,000');
  await expect(dashboard.getByTestId('dashboard-role-breakdown')).toContainText('For myself');
  await expect(dashboard.getByTestId('dashboard-role-breakdown')).toContainText('৳ 25,000');
  await expect(dashboard.getByText('Your tax journey is empty')).toHaveCount(0);
  await expect(dashboard.getByText('Recorded payment')).toBeVisible();
  await expect(dashboard.getByText('No identifiable third-party beneficiaries in the selected records.')).toBeVisible();
  await dashboard.getByRole('button',{name:'Details'}).click();
  const detailDialog=page.getByRole('dialog',{name:'Payment details'});
  await expect(detailDialog).toBeVisible();
  await expect(detailDialog).toContainText('account-owned-01');
  await detailDialog.getByRole('button',{name:'Close modal'}).click();
  await expect(detailDialog).toHaveCount(0);
  await dashboard.getByRole('combobox',{name:'Assessment year'}).selectOption('2025-2026');
  await expect(dashboard.getByTestId('dashboard-overview-total')).toHaveText('৳0');
  await expect(analytics).toHaveAttribute('data-analytics-state','empty');
  await expect(analytics.getByTestId('dashboard-service-breakdown')).toBeVisible();
  await expect(analytics.getByTestId('dashboard-role-breakdown')).toBeVisible();
});

test('unavailable and loading history must keep both breakdown cards visible without fake zeros',async({page},info)=>{
  test.skip(info.project.name!=='desktop-1280','Owner-read outage and loading regression');
  let releaseHistory!:()=>void;
  const historyGate=new Promise<void>(resolve=>{releaseHistory=resolve;});
  await page.route('**/auth/v1/user',route=>route.fulfill({status:401,contentType:'application/json',body:'{}'}));
  await page.route('**/functions/v1/taxpay-guest-beneficiaries',async route=>{
    const request=route.request().postDataJSON() as Record<string,unknown>;
    const data=request.action==='demo-login'
      ?{profileId:'user2',capability,paymentSessionId:sessionId,language:'en',selectedListId:null}
      :request.action==='demo-settings'?{language:'en',selectedListId:null,paymentSessionId:sessionId}
      :request.action==='open'?{active:true}:[];
    return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,data})});
  });
  await page.route('**/functions/v1/demo-story1-taxpay/authorizations*',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,data:[]})}));
  await page.route('**/functions/v1/demo-story1-taxpay/profile-history*',async route=>{
    await historyGate;
    return route.fulfill({status:503,contentType:'application/json',body:'{"error":"unavailable"}'});
  });
  await page.goto('/?action=taxpayer_login');
  await page.getByLabel('TIN',{exact:true}).fill(testLoginTin('user2'));
  await page.getByLabel('Password',{exact:true}).fill('user2');
  await page.getByTestId('taxpayer-login-submit').click();
  await expect(page).toHaveURL(/action=taxpayer_home/);
  const dashboard=page.getByTestId('dashboard-unified-preview');
  const analytics=dashboard.getByTestId('dashboard-payment-analytics');
  // Loading state: both breakdown cards visible, never showing fake ৳ 0 or 0%.
  await expect(analytics).toHaveAttribute('data-analytics-state','loading');
  await expect(analytics.getByTestId('dashboard-service-breakdown')).toBeVisible();
  await expect(analytics.getByTestId('dashboard-role-breakdown')).toBeVisible();
  await expect(analytics.getByTestId('dashboard-recipient-snapshot')).not.toContainText('৳ 0');
  await expect(analytics.getByTestId('dashboard-recipient-snapshot')).not.toContainText('0%');
  releaseHistory();
  // Error state: both breakdown cards visible, retry offered, never masquerading as empty.
  await expect(dashboard.getByTestId('dashboard-overview-total')).toHaveText('—');
  await expect(analytics).toHaveAttribute('data-analytics-state','error');
  await expect(analytics.getByTestId('dashboard-payment-extra').locator('details, summary')).toHaveCount(0);
  await expect(analytics.getByTestId('dashboard-service-breakdown')).toBeVisible();
  await expect(analytics.getByTestId('dashboard-role-breakdown')).toBeVisible();
  await expect(analytics.getByTestId('dashboard-analytics-retry')).toBeVisible();
  await expect(analytics.getByTestId('dashboard-recipient-snapshot')).not.toContainText('৳ 0');
  await expect(analytics.getByTestId('dashboard-recipient-snapshot')).not.toContainText('0%');
  await expect(analytics).toContainText('Payment relationships unavailable');
  await expect(analytics).toContainText('Payment recipients unavailable');
  await expect(dashboard.getByText('Payment activity unavailable')).toBeVisible();
  await expect(dashboard.getByText('No payment relationships yet')).toHaveCount(0);
  await expect(dashboard.getByText('Your tax journey is empty')).toHaveCount(0);
  await expect(dashboard.locator('.taxpay-unified-donut')).toHaveCount(0);
});

test('User2 real preview History renderer preserves recorded dedicated-service categories',async({page},info)=>{
  const language=info.project.name==='mobile-320'?'bn':'en';
  const mobile=info.project.name.startsWith('mobile-');
  const records=['GIFT_TAX','TRAVEL_TAX','ADVANCE_TAX'].map((category,i)=>({
    id:'QA-HISTORY-0'+(i+1),transactionId:'00000000-0000-4000-8000-00000000090'+(i+1),
    payer:'user2',state:'SIMULATED',createdAt:'2026-11-15T10:00:00Z',simulationOnly:true,
    totalMinor:12345,reviewStatus:'PENDING_OFFICER',
    allocations:[{id:'allocation-'+i,lineNo:1,beneficiary:'user2',category,
      assessmentYear:'2026-27',amountMinor:12345}],events:[]
  }));
  // Test-only response, scoped to the fictional profile capability. No hosted writes.
  await page.route('**/functions/v1/demo-story1-taxpay/authorizations?*',route=>{
    if(route.request().headers()['x-taxpay-guest-capability']!==capability)
      return route.fulfill({status:403,contentType:'application/json',body:'{}'});
    return route.fulfill({status:200,contentType:'application/json',body:'{"success":true,"data":[]}'});
  });
  await mockAccount(page,'user2',true,false,records,language);
  await expect(page.getByTestId('dashboard-unified-preview')).toHaveAttribute('data-account-id','user2');
  await page.goto('/?action=history&lang='+language);
  const panel=page.getByTestId('signed-in-payment-activity');
  const register=panel.getByTestId(mobile?'signed-in-payment-activity-cards':'signed-in-payment-activity-table');
  const rows=register.locator(mobile?':scope > li':'tbody tr');
  await expect(register).toBeVisible();
  await expect(rows).toHaveCount(3);
  const labels=language==='bn'?['দানকর','ভ্রমণ কর','অগ্রিম কর']:['Gift Tax','Travel Tax','Advance tax'];
  for(const [i,payment] of records.entries()){
    const row=rows.filter({hasText:payment.id});
    await expect(row).toBeVisible();
    await expect(row).toContainText(labels[i]);
    await expect(row.locator('button')).toHaveCount(0);
    await row.click();
    const dialog=page.getByRole('dialog',{name:language==='bn'?'পেমেন্টের বিবরণ':'Payment details'});
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(labels[i]);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  }
  await page.reload();
  await expect(rows).toHaveCount(3);
});


test('external saved-recipient TIN stays masked across Activity, filters and payment details',async({page},info)=>{
  test.skip(!['desktop-1280','mobile-375'].includes(info.project.name),'Targeted responsive privacy coverage');
  const mobile=info.project.name==='mobile-375';
  const tin='123456789012';
  const records=[{id:'external-recipient-01',transactionId:'external-recipient-01',payer:'user2',
    state:'SIMULATED',createdAt:'2026-11-30T10:00:00Z',simulationOnly:true,totalMinor:1500,
    reviewStatus:'PENDING_OFFICER',events:[],allocations:[{id:'external-allocation-01',lineNo:1,
      beneficiary:'SAVED_TIN:'+tin,category:'ADVANCE_TAX',assessmentYear:'2026-27',amountMinor:1500}]}];
  await mockAccount(page,'user2',true,false,records);
  await expect(page.getByTestId('dashboard-unified-preview')).toHaveAttribute('data-account-id','user2');
  await page.getByRole('button',{name:'Activity',exact:true}).first().click();
  await expect(page).toHaveURL(/action=history/);
  const panel=page.getByTestId('signed-in-payment-activity');
  const register=panel.getByTestId(mobile?'signed-in-payment-activity-cards':'signed-in-payment-activity-table');
  await expect(register).toBeVisible();
  await expect(register).toContainText('Taxpayer 1234••••9012');
  await expect(register).toContainText('2026-27');
  await expect(register).toContainText('৳15.00');
  await panel.getByRole('button',{name:'Filter'}).click();
  const recipientFilter=panel.getByRole('combobox',{name:'Filter transactions by beneficiary'}).first();
  await expect(recipientFilter).toContainText('Taxpayer 1234••••9012');
  await recipientFilter.selectOption({label:'Taxpayer 1234••••9012'});
  const row=register.locator(mobile?':scope > li':'tbody tr').filter({hasText:'external-recipient-01'});
  await expect(row).toBeVisible();
  await row.click();
  const details=page.getByRole('dialog',{name:'Payment details'});
  await expect(details).toBeVisible();
  await expect(details).toContainText('Taxpayer 1234••••9012');
  await expect(panel).not.toContainText(tin);
  await expect(details).not.toContainText(tin);
});
