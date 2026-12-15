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
type StoredStoryRecord = {
  id: string;
  idempotencyKey: string;
  sessionId: string;
  payer: string;
  service: string;
  amountMinor: number;
  status: string;
  createdAt: string;
  details: Record<string, unknown>;
};

async function installScopedMultiAccountMock(
  page: import('@playwright/test').Page,
  historyByUser: ScopedHistoryMap,
  options?: {
    failNextReads?: number;
    delayUserMs?: Record<string, number>;
    activeAuthorizations?: Array<{ id: number; payerId: string; taxpayerId: string; status: string; requestedAt: string }>;
  },
) {
  let activeCap = '';
  let activeUser = '';
  let activeSessionId = sessionId;
  let activeLanguage: 'en' | 'bn' = 'en';
  let remainingFailures = options?.failNextReads ?? 0;
  let capCounter = 0;
  let seq = 1;
  const storedById = new Map<string, StoredStoryRecord>();
  const authRows = options?.activeAuthorizations ?? [];
  const corsHeaders = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization, apikey, content-type, x-taxpay-guest-capability, prefer, x-client-info',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
  };
  const fulfillJson = (route: import('@playwright/test').Route, data: unknown, status = 200) =>
    route.fulfill({ status, contentType: 'application/json', headers: corsHeaders, body: JSON.stringify(data) });

  await page.route('**/auth/v1/user', route =>
    route.request().method() === 'OPTIONS' ? fulfillJson(route, {}) : fulfillJson(route, {}, 401),
  );
  await page.route('**/functions/v1/demo-story1-taxpay/authorizations*', route =>
    route.request().method() === 'OPTIONS' ? fulfillJson(route, {}) : fulfillJson(route, { success: true, data: authRows }),
  );
  await page.route('**/functions/v1/demo-story1-taxpay/notices*', route =>
    route.request().method() === 'OPTIONS' ? fulfillJson(route, {}) : fulfillJson(route, { success: true, notices: [] }),
  );
  await page.route('**/functions/v1/demo-story1-taxpay/payments**', async route => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return fulfillJson(route, {});
    const url = new URL(req.url());
    const cap = req.headers()['x-taxpay-guest-capability'];
    if (cap !== activeCap) {
      return fulfillJson(route, { success: false }, 403);
    }
    if (req.method() === 'POST' && url.pathname.endsWith('/payments')) {
      const payload = req.postDataJSON() as {
        idempotencyKey?: string;
        sessionId?: string;
        service?: string;
        amountMinor?: number;
        details?: Record<string, unknown> & {
          lines?: Array<{ beneficiary?: string; category?: string; assessmentYear?: string; amountMinor?: number; headId?: number; totalAmount?: number }>;
          allocations?: Array<{ taxpayerTin?: string; assessmentYear?: string; amountMinor?: number; headId?: number }>;
        };
      };
      const id = `00000000-0000-4000-8000-00000000${String(500 + seq).padStart(4, '0')}`;
      seq += 1;
      const createdAt = new Date(Date.UTC(2026, 11, 5, 10, seq, 0)).toISOString();
      const rawLines = payload.details?.lines ?? [];
      const rawAllocs = payload.details?.allocations ?? [];
      const lines = rawLines.length > 0 && rawLines.every(line => typeof line.beneficiary === 'string' && typeof line.amountMinor === 'number')
        ? rawLines.map((line, index) => ({
            id: `${id}-alloc-${index + 1}`,
            lineNo: index + 1,
            beneficiary: String(line.beneficiary),
            category: String(line.category ?? payload.service ?? 'ADVANCE_TAX'),
            assessmentYear: String(line.assessmentYear ?? '2026-27'),
            amountMinor: Number(line.amountMinor ?? 0),
          }))
        : rawAllocs.map((alloc, index) => ({
            id: `${id}-alloc-${index + 1}`,
            lineNo: index + 1,
            beneficiary: alloc.taxpayerTin === '222222222222' ? 'user2' : `SAVED_TIN:${alloc.taxpayerTin ?? '222222222222'}`,
            category: alloc.headId === 4 || alloc.headId === 104 ? 'ADVANCE_TAX' : String(payload.service ?? 'OTHER_TAX_PAYMENT'),
            assessmentYear: String(alloc.assessmentYear ?? '2026-27'),
            amountMinor: Number(alloc.amountMinor ?? payload.amountMinor ?? 0),
          }));
      const tx = {
        id,
        transactionId: id,
        payer: activeUser,
        state: 'SIMULATED',
        createdAt,
        simulationOnly: true,
        totalMinor: payload.amountMinor ?? 0,
        reviewStatus: 'PENDING_OFFICER',
        allocations: lines,
        events: [{ id: `ev-${id}`, occurredAt: createdAt, action: 'PAYMENT_RECORD_CREATED', note: 'Saved in preview SQL' }],
      };
      if (!historyByUser[activeUser]) historyByUser[activeUser] = { payer: [], beneficiary: [] };
      historyByUser[activeUser].payer.unshift(tx);
      for (const recipient of new Set(lines.map(l => l.beneficiary))) {
        if (recipient !== activeUser && historyByUser[recipient]) {
          historyByUser[recipient].beneficiary.unshift(tx);
        }
      }
      storedById.set(id, {
        id,
        idempotencyKey: String(payload.idempotencyKey ?? ''),
        sessionId: String(payload.sessionId ?? ''),
        payer: activeUser,
        service: String(payload.service ?? 'ADVANCE_TAX'),
        amountMinor: Number(payload.amountMinor ?? 0),
        status: 'SIMULATED_SUCCESS',
        createdAt,
        details: payload.details ?? {},
      });
      return fulfillJson(route, { success: true, id, status: 'SIMULATED_SUCCESS', mirrored: true, simulationOnly: true });
    }
    if (req.method() === 'GET' && url.pathname.endsWith('/payments')) {
      return fulfillJson(route, { success: true, data: { items: [], total: 0 } });
    }
    if (req.method() === 'GET') {
      const id = url.pathname.split('/').pop() ?? '';
      const found = storedById.get(id);
      if (!found) return fulfillJson(route, { success: false }, 404);
      return fulfillJson(route, {
        success: true,
        simulationOnly: true,
        data: {
          id: found.id,
          status: found.status,
          createdAt: found.createdAt,
          data: {
            origin: 'TAXPAY_UI',
            idempotencyKey: found.idempotencyKey,
            sessionId: found.sessionId,
            service: found.service,
            amountMinor: found.amountMinor,
            details: found.details,
          },
        },
      });
    }
    return fulfillJson(route, { success: false }, 405);
  });
  await page.route('**/functions/v1/taxpay-guest-beneficiaries', async route => {
    if (route.request().method() === 'OPTIONS') return fulfillJson(route, {});
    const request = route.request().postDataJSON() as Record<string, unknown>;
    let data: unknown;
    if (request.action === 'demo-login') {
      const uid = String(request.userId ?? '');
      if (request.password !== uid || !(uid in historyByUser)) {
        return fulfillJson(route, { success: false }, 401);
      }
      capCounter += 1;
      activeUser = uid;
      activeLanguage = 'en';
      activeCap = String.fromCharCode(65 + (capCounter % 24)).repeat(43);
      activeSessionId = `00000000-0000-4000-8000-00000000${String(capCounter).padStart(4, '0')}`;
      data = {
        profileId: uid,
        capability: activeCap,
        paymentSessionId: activeSessionId,
        language: activeLanguage,
        selectedListId: null,
      };
    } else if (request.action === 'lists' || request.action === 'people' || request.action === 'payment-draft-list') {
      data = [];
    } else if (request.action === 'demo-settings') {
      if (request.key === 'language' && (request.value === 'en' || request.value === 'bn')) {
        activeLanguage = request.value;
      }
      data = { language: activeLanguage, selectedListId: null, paymentSessionId: activeSessionId };
    } else if (request.action === 'open' || request.action === 'demo-logout') {
      data = { active: request.action === 'open' };
    } else {
      return fulfillJson(route, { success: false }, 404);
    }
    return fulfillJson(route, { success: true, data });
  });
  await page.route('**/functions/v1/demo-story1-taxpay/profile-history*', async route => {
    if (route.request().method() === 'OPTIONS') return fulfillJson(route, {});
    const url = new URL(route.request().url());
    const view = url.searchParams.get('view') === 'beneficiary' ? 'beneficiary' : 'payer';
    const userParam = url.searchParams.get('user') ?? activeUser;
    const delay = options?.delayUserMs?.[userParam] ?? 0;
    if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
    if (remainingFailures > 0) {
      remainingFailures -= 1;
      return fulfillJson(route, { error: 'transient' }, 503);
    }
    if (route.request().headers()['x-taxpay-guest-capability'] !== activeCap) {
      return fulfillJson(route, {}, 403);
    }
    const items = historyByUser[userParam]?.[view] ?? [];
    return fulfillJson(route, { success: true, simulationOnly: true, data: items });
  });
}

async function loginAsPreviewUser(page: import('@playwright/test').Page, userId: string) {
  await page.goto('/?action=taxpayer_login');
  await page.getByLabel('TIN',{exact:true}).fill(testLoginTin(userId));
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

test('DASH-01: real UI payment submission reconciles Dashboard, History, Received Payments, Ledger, and Tax Journey without reload (EN/BN)', async ({ page }, info) => {
  test.skip(!['desktop-1280', 'mobile-375'].includes(info.project.name), 'Runs desktop and mobile end-to-end payment reconciliation');
  test.setTimeout(180_000);
  const historyByUser: ScopedHistoryMap = {
    user2: { payer: [], beneficiary: [] },
    user5: { payer: [], beneficiary: [] },
  };
  await installScopedMultiAccountMock(page, historyByUser, {
    activeAuthorizations: [
      { id: 77, payerId: 'user2', taxpayerId: 'user5', status: 'ACTIVE', requestedAt: '2026-12-01T00:00:00Z' },
    ],
  });

  // Sign in as user2 and submit an actual UI multi-allocation payment (self ৳500 + authorized user5 ৳1,000)
  await loginAsPreviewUser(page, 'user2');
  const dash = page.getByTestId('dashboard-unified-preview');
  await expect(dash.getByTestId('dashboard-overview-total')).toHaveText('৳0');

  await page.goto('/?action=history');
  await page.locator('[data-payment-service="ADVANCE_TAX"]').first().click();
  await page.getByRole('button', { name: 'Make payment →' }).click();

  const fieldsets = page.locator('form fieldset');
  await fieldsets.nth(0).getByRole('spinbutton').or(fieldsets.nth(0).getByRole('textbox', { name: /Amount/ })).fill('500.00');
  await page.getByRole('button', { name: 'Add beneficiary / category' }).click();
  await fieldsets.nth(1).getByRole('combobox', { name: 'Pay for' }).selectOption('user5');
  await fieldsets.nth(1).getByRole('combobox', { name: 'Payment category' }).selectOption('ADVANCE_TAX');
  await fieldsets.nth(1).getByRole('textbox', { name: /Amount/ }).fill('1000.00');

  const submitDone = page.waitForResponse(r => r.url().includes('/functions/v1/demo-story1-taxpay/payments') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Save payment record' }).click();
  await submitDone;
  const savedHeading = page.getByRole('heading', { name: 'Payment record saved' });
  await expect(savedHeading).toBeVisible();
  const txRef = (await page.locator('.font-mono.break-all').first().innerText()).trim();
  expect(txRef).toMatch(/^00000000-0000-4000-8000-/);

  // Verify reconciliation across Dashboard, History, Ledger, and Tax Journey for payer user2
  await page.goto('/?action=taxpayer_home');
  await expect(dash.getByTestId('dashboard-overview-total')).toHaveText('৳1,500');
  const relCard = dash.getByTestId('dashboard-role-breakdown');
  await expect(relCard).toContainText('For myself');
  await expect(relCard).toContainText('৳ 500');
  await expect(relCard).toContainText('For other taxpayers');
  await expect(relCard).toContainText('৳ 1,000');
  const serviceCard = dash.getByTestId('dashboard-service-breakdown');
  await expect(serviceCard).toContainText('Advance Tax');
  await expect(serviceCard).toContainText('৳ 1,500');

  await page.goto('/?action=history');
  await expect(page.getByTestId('signed-in-payment-activity')).toContainText(txRef);
  await expect(page.getByTestId('signed-in-payment-activity')).toContainText('৳1,500.00');

  await page.goto('/?action=ledger');
  const ledger = page.getByTestId('event-tax-ledger');
  await expect(ledger).toBeVisible();
  await ledger.getByRole('button', { name: 'Payment lifecycle', exact: true }).click();
  await expect(ledger).toContainText(txRef);
  await expect(ledger).toContainText('500');
  await expect(ledger).toContainText('1,000');

  await page.goto('/?action=journey');
  const journey = page.getByTestId('preview-sql-tax-journey');
  await expect(journey).toBeVisible();
  await expect(journey).toHaveAttribute('data-account-id', 'user2');
  await expect(journey).toContainText(txRef);
  await expect(journey).toContainText('৳ 500.00');
  await expect(journey).toContainText('৳ 1,000.00');
  await expect(journey.locator('[data-journey-role="payer"]')).toHaveCount(2);

  // Switch to recipient user5, toggle UI language to BN, and verify Dashboard, History/Received, Ledger, Journey see ONLY ৳১,০০০!
  await loginAsPreviewUser(page, 'user5');
  const langBtnDesktop = page.locator('.taxpayer-reference-rail-bottom button', { hasText: 'বাংলা' });
  if (await langBtnDesktop.isVisible()) {
    await langBtnDesktop.click();
  } else {
    await page.locator('[data-mobile-dock-more="true"]').click();
    await page.getByRole('dialog', { name: 'Services & menu' }).getByRole('button', { name: 'বাংলা', exact: true }).click();
    await page.getByRole('dialog', { name: 'সেবা ও মেনু' }).getByRole('button', { name: 'বন্ধ করুন' }).click();
  }
  const dash5 = page.getByTestId('dashboard-unified-preview');
  await expect(dash5).toHaveAttribute('data-account-id', 'user5');
  await expect(dash5.getByTestId('dashboard-overview-total')).toHaveText('৳১,০০০');
  await expect(dash5).not.toContainText('৳১,৫০০');
  await expect(dash5).not.toContainText('৳৫০০');

  await page.goto('/?action=history');
  const activity5 = page.getByTestId('signed-in-payment-activity');
  await expect(activity5).toContainText(txRef);
  await expect(activity5).toContainText('৳১,০০০.০০');
  await expect(activity5).not.toContainText('1,500');
  await expect(activity5).not.toContainText('500');

  await page.goto('/?action=journey');
  const journey5 = page.getByTestId('preview-sql-tax-journey');
  await expect(journey5).toContainText(txRef);
  await expect(journey5).toContainText('৳ ১,০০০.০০');
  await expect(journey5).not.toContainText('৫০০');
  await expect(journey5.locator('[data-journey-role="recipient"]')).toHaveCount(1);

  await page.goto('/?action=ledger');
  const ledger5 = page.getByTestId('event-tax-ledger');
  await ledger5.getByRole('button', { name: 'পেমেন্টের ধাপ', exact: true }).click();
  await expect(ledger5).toContainText(txRef);
  await expect(ledger5).toContainText('১,০০০');
  await expect(ledger5).not.toContainText('৫০০');
});

test('DASH-01: delayed stale response on owner switch (user5 -> user6) never overwrites active owner', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Runs delayed stale owner-switch race check once');
  const tx5 = {
    id: 'stale-u5-tx', transactionId: 'stale-u5-tx', payer: 'user5', state: 'SIMULATED',
    createdAt: '2026-12-03T10:00:00Z', simulationOnly: true, totalMinor: 77700,
    allocations: [{ id: 'u5-a', lineNo: 1, beneficiary: 'user5', category: 'ADVANCE_TAX', assessmentYear: '2026-27', amountMinor: 77700 }],
    events: [],
  };
  const tx6 = {
    id: 'fresh-u6-tx', transactionId: 'fresh-u6-tx', payer: 'user6', state: 'SIMULATED',
    createdAt: '2026-12-04T10:00:00Z', simulationOnly: true, totalMinor: 33300,
    allocations: [{ id: 'u6-a', lineNo: 1, beneficiary: 'user6', category: 'ADVANCE_TAX', assessmentYear: '2026-27', amountMinor: 33300 }],
    events: [],
  };
  await installScopedMultiAccountMock(
    page,
    { user5: { payer: [tx5], beneficiary: [] }, user6: { payer: [tx6], beneficiary: [] } },
    { delayUserMs: { user5: 650, user6: 20 } },
  );
  await loginAsPreviewUser(page, 'user5');
  // Trigger user5 load and immediately switch to user6 before user5 delayed response settles
  await loginAsPreviewUser(page, 'user6');
  const dash6 = page.getByTestId('dashboard-unified-preview');
  await expect(dash6).toHaveAttribute('data-account-id', 'user6');
  await expect(dash6.getByTestId('dashboard-overview-total')).toHaveText('৳333');
  await page.waitForTimeout(800);
  await expect(dash6).toHaveAttribute('data-account-id', 'user6');
  await expect(dash6.getByTestId('dashboard-overview-total')).toHaveText('৳333');
  await expect(dash6).not.toContainText('৳777');
});

test('DASH-01: browser sweep reconciles all 30 preview profiles (user2..user30 + user1) with exact isolated totals', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Runs 30-user preview dashboard sweep once');
  test.setTimeout(360_000);
  const historyByUser: ScopedHistoryMap = {};
  for (let n = 1; n <= 30; n += 1) {
    const uid = `user${n}`;
    const amountMinor = n * 10000;
    historyByUser[uid] = {
      payer: [{
        id: `sweep-${uid}`,
        transactionId: `sweep-${uid}`,
        payer: uid,
        state: 'SIMULATED',
        createdAt: '2026-12-05T10:00:00Z',
        simulationOnly: true,
        totalMinor: amountMinor,
        allocations: [{ id: `sweep-a-${n}`, lineNo: 1, beneficiary: uid, category: 'ADVANCE_TAX', assessmentYear: '2026-27', amountMinor }],
        events: [],
      }],
      beneficiary: [],
    };
  }
  await installScopedMultiAccountMock(page, historyByUser);

  for (let n = 2; n <= 30; n += 1) {
    const uid = `user${n}`;
    await loginAsPreviewUser(page, uid);
    const dash = page.getByTestId('dashboard-unified-preview');
    await expect(dash).toHaveAttribute('data-account-id', uid);
    const expectedTotal = `৳${(n * 100).toLocaleString('en-BD')}`;
    await expect(dash.getByTestId('dashboard-overview-total'), `Isolated DASH-01 total for ${uid}`).toHaveText(expectedTotal);
  }

  // Switch cleanly from user30 to user1 and verify user1 isolates away user30's total with shared breakdown cards visible
  await loginAsPreviewUser(page, 'user1');
  const user1Bento = page.getByTestId('taxpayer-overview-bento');
  await expect(user1Bento).toBeVisible();
  const recordedAySelect = page.getByRole('combobox', { name: 'Assessment year' });
  await expect(recordedAySelect).toBeVisible();
  await recordedAySelect.selectOption('2026-2027');
  await expect(user1Bento.getByTestId('dashboard-overview-total')).toHaveText('—');
  await expect(user1Bento).not.toContainText('3,000');
  await expect(user1Bento.getByTestId('dashboard-payment-extra').locator('details, summary')).toHaveCount(0);
  await expect(user1Bento.getByTestId('dashboard-service-breakdown')).toBeVisible();
  await expect(user1Bento.getByTestId('dashboard-role-breakdown')).toBeVisible();

  // Also verify user1 storybook QA scenario exact totals and AY switching with zero cross-account leakage
  await page.goto('/?action=taxpayer_home&demoUser=user1&qaScenario=1&scenarioYear=2025-2026');
  await expect(user1Bento).toBeVisible();
  await expect(user1Bento.getByTestId('dashboard-service-breakdown')).toContainText('113,500');
  await expect(user1Bento.getByTestId('dashboard-payment-extra').locator('details, summary')).toHaveCount(0);
  await expect(user1Bento.getByTestId('dashboard-role-breakdown')).toBeVisible();
  const qaAySelect = page.getByRole('combobox', { name: 'Assessment year' });
  await qaAySelect.selectOption('2024-2025');
  await expect(user1Bento.getByTestId('dashboard-service-breakdown')).toContainText('90,000');
  await expect(user1Bento).not.toContainText('sweep-user2');
  await expect(user1Bento).not.toContainText('sweep-user30');
});

test('DASH-01: same-document mounted dashboard payment modal updates totals, analytics, and journey Details without reload', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1280', 'Targeted mounted same-document live refresh check');
  test.setTimeout(180_000);
  const historyByUser: ScopedHistoryMap = {
    user2: { payer: [], beneficiary: [] },
  };
  await installScopedMultiAccountMock(page, historyByUser);

  await loginAsPreviewUser(page, 'user2');
  const dash = page.getByTestId('dashboard-unified-preview');
  await expect(dash.getByTestId('dashboard-overview-total')).toHaveText('৳0');
  await page.evaluate(() => {
    (window as unknown as { __mountedDocMarker?: string }).__mountedDocMarker = 'same-doc';
  });

  await dash.getByRole('button', { name: 'Make your first payment' }).click();
  const dialog = page.getByRole('dialog', { name: 'Pay Tax' });
  await expect(dialog).toBeVisible();
  const startNewBtn = dialog.getByRole('button', { name: /Start new Tax payment/i });
  await expect(startNewBtn).toBeVisible();
  await startNewBtn.click();
  await dialog.getByTestId('unified-tin-input').fill('222222222222');
  await dialog.getByRole('button', { name: 'Search taxpayer TIN' }).click();
  await expect(dialog.getByTestId('unified-taxpayer-search-result')).toBeVisible();
  await dialog.getByRole('button', { name: 'Add taxpayer' }).click();
  await dialog.getByRole('button', { name: /Continue to payment head/i }).click();

  const batch = dialog.getByTestId('other-tax-batch');
  const advGroup = batch.locator('[data-head-group="Advance Tax"]');
  if (await advGroup.getAttribute('open') === null) {
    await advGroup.locator('summary').click();
  }
  await batch.getByRole('checkbox', { name: /Select 68A/ }).check();
  await batch.getByTestId('other-tax-line').first().locator('input[id^="other-tax-amount"]').fill('3500');
  await dialog.getByRole('button', { name: /Continue to Final Preview/i }).click();
  const phoneInput = dialog.locator('#guest-phone');
  if (await phoneInput.isVisible()) {
    await phoneInput.fill('01712345678');
  }

  await dialog.getByRole('button', { name: /Make Payment/i }).click();
  await dialog.getByRole('button', { name: 'Pay online' }).click();
  await dialog.getByRole('button', { name: 'Mobile banking' }).click();
  await dialog.getByRole('radio', { name: 'bKash' }).check();
  await dialog.getByRole('checkbox', { name: /I have checked/i }).check();
  const submitDone = page.waitForResponse(r => r.url().includes('/functions/v1/demo-story1-taxpay/payments') && r.request().method() === 'POST');
  await dialog.getByRole('button', { name: 'Confirm payment' }).click();
  await submitDone;
  await expect(dialog.getByRole('heading', { name: 'Payment record saved' })).toBeVisible({ timeout: 20_000 });
  await dialog.getByRole('button', { name: 'Close payment services' }).click();
  await expect(dialog).toHaveCount(0);

  // Exact same DOM document: no goto/reload occurred, and mounted dashboard updates live
  expect(await page.evaluate(() => (window as unknown as { __mountedDocMarker?: string }).__mountedDocMarker)).toBe('same-doc');
  await expect(dash.getByTestId('dashboard-overview-total')).toHaveText('৳3,500');
  await expect(dash.getByTestId('dashboard-service-breakdown')).toContainText('By payment service');
  await expect(dash.getByTestId('dashboard-service-breakdown')).toContainText('৳ 3,500');
  await expect(dash.getByTestId('dashboard-role-breakdown')).toContainText('For myself');
  await expect(dash.getByTestId('dashboard-role-breakdown')).toContainText('৳ 3,500');
  await dash.getByRole('button', { name: 'Details' }).first().click();
  const detailModal = page.getByRole('dialog', { name: 'Payment details' });
  await expect(detailModal).toBeVisible();
  await expect(detailModal).toContainText('3,500');
  await detailModal.getByRole('button', { name: 'Close modal' }).click();
});


