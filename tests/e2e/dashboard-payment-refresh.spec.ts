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
  await page.getByTestId('taxpayer-login-submit').click();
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

type ScopedHistoryMap = Record<string, { payer: unknown[]; beneficiary: unknown[] }>;

async function installScopedMultiAccountMock(
  page: import('@playwright/test').Page,
  historyByUser: ScopedHistoryMap,
  options?: { failNextReads?: number; delayUserMs?: Record<string, number> },
) {
  let activeCap = '';
  let activeUser = '';
  let remainingFailures = options?.failNextReads ?? 0;
  let capCounter = 0;

  await page.route('**/auth/v1/user', route => route.fulfill({ status: 401, contentType: 'application/json', body: '{}' }));
  await page.route('**/functions/v1/demo-story1-taxpay/authorizations*', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [] }) }),
  );
  await page.route('**/functions/v1/taxpay-guest-beneficiaries', async route => {
    const request = route.request().postDataJSON() as Record<string, unknown>;
    let data: unknown;
    if (request.action === 'demo-login') {
      const uid = String(request.userId ?? '');
      if (request.password !== uid || !(uid in historyByUser)) {
        return route.fulfill({ status: 401, contentType: 'application/json', body: '{"success":false}' });
      }
      capCounter += 1;
      activeUser = uid;
      activeCap = String.fromCharCode(65 + (capCounter % 24)).repeat(43);
      data = {
        profileId: uid,
        capability: activeCap,
        paymentSessionId: `00000000-0000-4000-8000-00000000${String(capCounter).padStart(4, '0')}`,
        language: 'en',
        selectedListId: null,
      };
    } else if (request.action === 'lists' || request.action === 'people' || request.action === 'payment-draft-list') {
      data = [];
    } else if (request.action === 'demo-settings') {
      data = { language: 'en', selectedListId: null, paymentSessionId: sessionId };
    } else if (request.action === 'open' || request.action === 'demo-logout') {
      data = { active: request.action === 'open' };
    } else {
      return route.fulfill({ status: 404, contentType: 'application/json', body: '{"success":false}' });
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data }) });
  });
  await page.route('**/functions/v1/demo-story1-taxpay/profile-history*', async route => {
    const url = new URL(route.request().url());
    const view = url.searchParams.get('view') === 'beneficiary' ? 'beneficiary' : 'payer';
    const userParam = url.searchParams.get('user') ?? activeUser;
    const delay = options?.delayUserMs?.[userParam] ?? 0;
    if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
    if (remainingFailures > 0) {
      remainingFailures -= 1;
      return route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"transient"}' });
    }
    if (route.request().headers()['x-taxpay-guest-capability'] !== activeCap) {
      return route.fulfill({ status: 403, contentType: 'application/json', body: '{}' });
    }
    const items = historyByUser[userParam]?.[view] ?? [];
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ success: true, simulationOnly: true, data: items }),
    });
  });
}

async function loginAsPreviewUser(page: import('@playwright/test').Page, userId: string) {
  await page.goto('/?action=taxpayer_login');
  await page.getByRole('textbox', { name: 'User ID' }).fill(userId);
  await page.getByLabel('Password', { exact: true }).fill(userId);
  await page.getByTestId('taxpayer-login-submit').click();
  const otp = page.getByTestId('demo-otp-input');
  if (await otp.isVisible()) {
    await otp.fill('111111');
    await page.getByTestId('taxpayer-login-submit').click();
  }
  await expect(page).toHaveURL(/action=taxpayer_home/);
}

test('DASH-01: multi-beneficiary payment isolates each recipient to their own allocation and keeps facilitator totals separate', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Runs full payer + recipient isolation flow once');
  const batchTx = {
    id: 'multi-batch-01',
    transactionId: 'multi-batch-01',
    payer: 'user2',
    state: 'SIMULATED',
    createdAt: '2026-12-03T10:00:00Z',
    simulationOnly: true,
    totalMinor: 350000,
    allocations: [
      { id: 'alloc-u5', lineNo: 1, beneficiary: 'user5', category: 'GIFT_TAX', assessmentYear: '2026-27', amountMinor: 100000 },
      { id: 'alloc-u6', lineNo: 2, beneficiary: 'user6', category: 'TRAVEL_TAX', assessmentYear: '2026-27', amountMinor: 250000 },
    ],
    events: [],
  };
  const ownUser2Tx = {
    id: 'own-u2-01',
    transactionId: 'own-u2-01',
    payer: 'user2',
    state: 'SIMULATED',
    createdAt: '2026-12-02T10:00:00Z',
    simulationOnly: true,
    totalMinor: 125000,
    allocations: [
      { id: 'alloc-u2', lineNo: 1, beneficiary: 'user2', category: 'ADVANCE_TAX', assessmentYear: '2026-27', amountMinor: 125000 },
    ],
    events: [],
  };
  const fromUser3ToUser2 = {
    id: 'u3-to-u2-01',
    transactionId: 'u3-to-u2-01',
    payer: 'user3',
    state: 'SIMULATED',
    createdAt: '2026-12-04T12:00:00Z',
    simulationOnly: true,
    totalMinor: 90000,
    allocations: [
      { id: 'alloc-u2-recv', lineNo: 1, beneficiary: 'user2', category: 'GIFT_TAX', assessmentYear: '2026-27', amountMinor: 40000 },
      { id: 'alloc-u4-recv', lineNo: 2, beneficiary: 'user4', category: 'GIFT_TAX', assessmentYear: '2026-27', amountMinor: 50000 },
    ],
    events: [],
  };

  await installScopedMultiAccountMock(page, {
    user2: { payer: [ownUser2Tx, batchTx], beneficiary: [fromUser3ToUser2] },
    user5: { payer: [], beneficiary: [batchTx] },
    user6: { payer: [], beneficiary: [batchTx] },
  });

  // 1. Recipient user5 sees ONLY user5's ৳1,000 allocation, never user6's ৳2,500 or batch total ৳3,500.
  await loginAsPreviewUser(page, 'user5');
  const dash5 = page.getByTestId('dashboard-unified-preview');
  await expect(dash5).toHaveAttribute('data-account-id', 'user5');
  await expect(dash5.getByTestId('dashboard-overview-total')).toHaveText('৳1,000');
  await expect(dash5.getByTestId('dashboard-received-total')).toContainText('৳1,000');
  await expect(dash5.locator('[data-journey-role="recipient"]')).toHaveCount(1);
  await expect(dash5).not.toContainText('৳3,500');
  await expect(dash5).not.toContainText('৳2,500');

  // 2. Account switch to user6: sees ONLY user6's ৳2,500 allocation, never user5's ৳1,000.
  await loginAsPreviewUser(page, 'user6');
  const dash6 = page.getByTestId('dashboard-unified-preview');
  await expect(dash6).toHaveAttribute('data-account-id', 'user6');
  await expect(dash6.getByTestId('dashboard-overview-total')).toHaveText('৳2,500');
  await expect(dash6.getByTestId('dashboard-received-total')).toContainText('৳2,500');
  await expect(dash6).not.toContainText('৳3,500');
  await expect(dash6).not.toContainText('৳1,000');

  // 3. Account switch to facilitator user2: payer total (৳4,750 = ৳1,250 + ৳3,500) is NOT conflated with received allocation (৳400).
  await loginAsPreviewUser(page, 'user2');
  const dash2 = page.getByTestId('dashboard-unified-preview');
  await expect(dash2).toHaveAttribute('data-account-id', 'user2');
  await expect(dash2.getByTestId('dashboard-overview-total')).toHaveText('৳4,750');
  await expect(dash2.getByTestId('dashboard-received-total')).toContainText('৳400');
  await expect(dash2.locator('[data-journey-role="payer"]')).toHaveCount(2);
  await expect(dash2.locator('[data-journey-role="recipient"]')).toHaveCount(1);
  await expect(dash2).not.toContainText('৳5,150');
});

test('DASH-01: error recovery via Retry, duplicate refresh events, and logout/relogin persistence across non-User1 accounts', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Runs retry, dedup, and relogin flow once');
  const user21Tx = {
    id: 'u21-pay-01',
    transactionId: 'u21-pay-01',
    payer: 'user21',
    state: 'SIMULATED',
    createdAt: '2026-12-05T08:00:00Z',
    simulationOnly: true,
    totalMinor: 180000,
    allocations: [
      { id: 'u21-a1', lineNo: 1, beneficiary: 'user21', category: 'ADVANCE_TAX', assessmentYear: '2026-27', amountMinor: 180000 },
    ],
    events: [],
  };
  const user28Tx = {
    id: 'u28-pay-01',
    transactionId: 'u28-pay-01',
    payer: 'user28',
    state: 'SIMULATED',
    createdAt: '2026-12-05T09:00:00Z',
    simulationOnly: true,
    totalMinor: 620000,
    allocations: [
      { id: 'u28-a1', lineNo: 1, beneficiary: 'user28', category: 'RETURN_TAX', assessmentYear: '2026-27', amountMinor: 620000 },
    ],
    events: [],
  };

  // First 2 reads (payer + beneficiary) fail with 503; clicking Retry must recover cleanly.
  await installScopedMultiAccountMock(
    page,
    {
      user21: { payer: [user21Tx], beneficiary: [] },
      user28: { payer: [user28Tx], beneficiary: [] },
    },
    { failNextReads: 2 },
  );

  await loginAsPreviewUser(page, 'user21');
  const dashboard = page.getByTestId('dashboard-unified-preview');
  await expect(dashboard).toHaveAttribute('data-account-id', 'user21');
  await expect(dashboard.getByTestId('dashboard-overview-total')).toHaveText('—');
  const retryBtn = dashboard.getByTestId('dashboard-retry-button');
  await expect(retryBtn).toBeVisible();
  await retryBtn.click();
  await expect(dashboard.getByTestId('dashboard-overview-total')).toHaveText('৳1,800');
  await expect(retryBtn).toHaveCount(0);

  // Duplicate recovery events must never duplicate totals or journey entries.
  await page.evaluate(() => {
    window.dispatchEvent(new Event('taxpay:story-payments-recovered'));
    window.dispatchEvent(new Event('taxpay:story-payments-recovered'));
    window.dispatchEvent(new Event('taxpay:received-notices-changed'));
  });
  await expect(dashboard.getByTestId('dashboard-overview-total')).toHaveText('৳1,800');
  await expect(dashboard.locator('[data-journey-role="payer"]')).toHaveCount(1);

  // Reload preserves user21 persisted state.
  await page.reload();
  await expect(dashboard.getByTestId('dashboard-overview-total')).toHaveText('৳1,800');

  // Switch to user28 (company account): no user21 leakage, exact user28 total renders.
  await loginAsPreviewUser(page, 'user28');
  await expect(dashboard).toHaveAttribute('data-account-id', 'user28');
  await expect(dashboard.getByTestId('dashboard-overview-total')).toHaveText('৳6,200');
  await expect(dashboard).not.toContainText('৳1,800');
});
