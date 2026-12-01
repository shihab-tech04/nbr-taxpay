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
  await page.getByRole('textbox',{name:'User ID'}).fill(userId);
  await page.getByLabel('Password',{exact:true}).fill(userId);
  await page.getByRole('button',{name:'Login',exact:true}).click();
  const otp=page.getByTestId('demo-otp-input');
  if(await otp.isVisible()){
    await otp.fill('111111');
    await page.getByTestId('taxpayer-login-submit').click();
  }
  await expect(page).toHaveURL(/action=taxpayer_home/);
}


// Synthetic API fixture; no hosted payment writes. Exercise an already mounted
// dashboard, not a reload that would hide the missing invalidation subscription.
for(const user of ['user2','user30'] as const){
  test('mounted dashboard refreshes confirmed payment history for '+user,async({page},info)=>{
    test.skip(!['desktop-1280','mobile-375'].includes(info.project.name),'Targeted responsive coverage');
    const records:unknown[]=[];
    await mockAccount(page,user,false,false,records);
    const dashboard=page.getByTestId('dashboard-unified-preview');
    await expect(dashboard.getByTestId('dashboard-overview-total')).toHaveText('৳0');
    const transaction=(id:string,amountMinor:number)=>({
      id,transactionId:id,payer:user,state:'SIMULATED',createdAt:'2026-12-01T10:00:00Z',simulationOnly:true,
      totalMinor:amountMinor,allocations:[{id:id+'-1',lineNo:1,beneficiary:user,category:'ADVANCE_TAX',
        assessmentYear:'2026-27',amountMinor}],events:[]
    });
    records.push(transaction('payment-01',125000));
    const read=page.waitForRequest(r=>r.url().includes('/profile-history?')&&new URL(r.url()).searchParams.get('view')==='payer');
    await page.evaluate(()=>window.dispatchEvent(new Event('taxpay:story-payments-recovered')));
    await read;
    await expect(dashboard.getByTestId('dashboard-overview-total')).toHaveText('৳1,250');
    await expect(dashboard.getByText('Recorded payment')).toBeVisible();
    records.push(transaction('payment-02',75000));
    // No event: the existing seven-second SQL polling fallback must also work.
    await expect(dashboard.getByTestId('dashboard-overview-total')).toHaveText('৳2,000',{timeout:20000});
    await expect(dashboard.getByRole('combobox',{name:'Assessment year'})).toHaveValue('2026-2027');
    await dashboard.getByRole('combobox',{name:'Assessment year'}).selectOption('2025-2026');
    await expect(dashboard.getByTestId('dashboard-overview-total')).toHaveText('৳0');
  });
}

// Exact external identity stays owner-scoped and is masked in the dashboard.
test('dashboard masks saved external recipient TIN without losing recorded totals',async({page},info)=>{
  test.skip(info.project.name!=='desktop-1280','Targeted external recipient display');
  const tin='000000000018';
  const records=[{id:'external-01',transactionId:'external-01',payer:'user2',state:'SIMULATED',
    createdAt:'2026-12-01T10:00:00Z',simulationOnly:true,totalMinor:1500,events:[],
    allocations:[{id:'external-1',lineNo:1,beneficiary:'SAVED_TIN:'+tin,category:'ADVANCE_TAX',
      assessmentYear:'2026-27',amountMinor:1500}]}];
  await mockAccount(page,'user2',false,false,records);
  const dashboard=page.getByTestId('dashboard-unified-preview');
  await expect(dashboard.getByTestId('dashboard-overview-total')).toHaveText('৳15');
  await expect(dashboard.getByText('1. Taxpayer TIN 000*********')).toBeVisible();
  await expect(dashboard).not.toContainText(tin);
});
