import {expect,test,type Page} from '@playwright/test';
import {blockDisconnectedFunctions,completedDemoTransaction,seedDisconnectedAuthorizations,seedDisconnectedRepository} from './disconnected-demo-fixtures';
import type {DemoActor,DemoLocalAllocation} from '../../src/services/disconnectedDemoRepository';
import type {DemoAuthorization} from '../../src/services/demoAuthorizations';

const session = '22222222-2222-4222-8222-222222222222';
const paymentId = '33333333-3333-4333-8333-333333333333';
const disconnected=process.env.VITE_SUPABASE_DISABLED==='true';

async function installPreviewProfile(page:Page,userId='user1',language:'en'|'bn'='en'){
  await page.addInitScript(({id,language})=>{
    sessionStorage.setItem('taxpay-taxpayer-preview-user',id);
    sessionStorage.setItem('korbritto.demo-profile-session.v1',JSON.stringify({
      profileId:id,capability:'A'.repeat(43),
      paymentSessionId:'00000000-0000-4000-8000-000000000099',
      selectedListId:null,language
    }));
  },{id:userId,language});
}

function allocation(id:string,recipient:'user1'|'user2'|'user4',amountMinor:number):DemoLocalAllocation{
  return {id,recipient,headId:125,economicCode:'1110101',assessmentYear:'2026-27',amountMinor,
    zone:'Zone 1',circle:'Circle 1',range:'Range 1',taxpayerTin:recipient==='user1'?'111111111111':null,
    taxpayerName:recipient==='user1'?'User 1':null,serviceCode:'TAX_WITH_RETURN'};
}

function authorizationFixture(now=Date.now(),status:DemoAuthorization['status']='ACTIVE'):DemoAuthorization{
  return {id:'e2e-notification-authorization',payerId:'user1',taxpayerId:'user2',status,
    requestedAt:now-60_000,codeExpiresAt:now+900_000,consentCode:'4826',confirmedAt:now-30_000,
    activeUntil:now+900_000,attempts:0,revokedAt:null,codeSentAt:now-60_000,codeResends:0};
}

async function mockSessionNotifications(page:Page,amountMinor:number|null,payer:DemoActor={kind:'guest',id:session}) {
  const noRemote=disconnected?await blockDisconnectedFunctions(page):()=>0;
  await page.addInitScript(({session}) => {
    if(session.kind==='guest')sessionStorage.setItem('taxpay-guest-simulation-session',session.id);
    sessionStorage.setItem('taxpay-guest-story-payment','true');
  }, {session:payer});
  if(disconnected){
    const transactions=amountMinor===null?[]:[completedDemoTransaction({
      id:paymentId,payer,allocations:[allocation('line-1','user1',amountMinor)],totalMinor:amountMinor,
      reference:'SIM-SESSION-NOTICE-001',
    })];
    await seedDisconnectedRepository(page,transactions,payer,{hasStoryPayment:true});
    return noRemote;
  }
  await page.route('**/functions/v1/demo-story1-taxpay/notifications?**', async route => {
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,data:[
      {id:10,paymentId,type:'SIMULATED_PAYMENT_SUCCESS',createdAt:'2026-10-24T10:00:00Z'}
    ]})});
  });
  await page.route('**/functions/v1/demo-story1-taxpay/payments?**', async route => {
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,data:{
      items:amountMinor===null?[]:[{id:paymentId,service:'TAX_WITH_RETURN',amountMinor,status:'SIMULATED_SUCCESS',createdAt:'2026-10-24T10:00:00Z'}],
      total:amountMinor===null?0:1
    }})});
  });
  return noRemote;
}

test('in-app notice shows the exact SQL amount and says no funds moved',async({page},info)=>{
  test.skip(info.project.name!=='mobile-375','Session-notice regression on mobile layout');
  const noRemote=await mockSessionNotifications(page,125050);
  await page.goto('/?action=notifications');
  await expect(page.getByRole('heading',{name:'Payment record saved'})).toBeVisible();
  await expect(page.getByText('Amount: ৳1,250.50').filter({visible:true})).toBeVisible();
  await expect(page.getByText('Payment completed successfully')).toHaveCount(0);
  expect(noRemote()).toBe(0);
});

test('in-app notice fails closed if stored payment amount cannot be verified',async({page},info)=>{
  test.skip(info.project.name!=='mobile-375','Session-notice regression on mobile layout');
  const noRemote=await mockSessionNotifications(page,null);
  await page.goto('/?action=notifications');
  if(disconnected){
    // The browser-only repository cannot contain a corrupt SQL row. With no
    // local source transaction, it must show no session payment notification.
    await expect(page.getByRole('heading',{name:'Payment notifications',exact:true})).toBeVisible();
    await expect(page.getByText('No notifications yet.')).toBeVisible();
    await expect(page.getByText(/Amount:/)).toHaveCount(0);
  }else{
    await expect(page.getByRole('alert')).toContainText('Could not verify the amount');
    await expect(page.getByText(/Amount:/)).toHaveCount(0);
  }
  expect(noRemote()).toBe(0);
});

test('preview account notifications show only the payer’s recorded simulation amounts',async({page},info)=>{
  test.skip(info.project.name!=='mobile-375','Synthetic account notification regression on mobile');
  await installPreviewProfile(page);
  const noRemote=disconnected?await blockDisconnectedFunctions(page):()=>0;
  if(disconnected){
    await seedDisconnectedRepository(page,[completedDemoTransaction({
      id:paymentId,payer:{kind:'account',id:'user1'},allocations:[allocation('line-1','user2',234567)],
      totalMinor:234567,reference:'SIM-PAYER-NOTICE-001',
    })],{kind:'account',id:'user1'});
    await seedDisconnectedAuthorizations(page,[]);
  }
  if(!disconnected)await page.route('**/functions/v1/demo-story1-taxpay/profile-history?**',async route=>{
    const view=new URL(route.request().url()).searchParams.get('view');
    const payment=(payer:string,amountMinor:number)=>({
      id:'id-'+payer,transactionId:'txn-'+payer,payer,state:'SIMULATED',
      createdAt:'2026-10-24T10:00:00Z',simulationOnly:true,totalMinor:amountMinor,
      reviewStatus:'PENDING_OFFICER',allocations:[],events:[]
    });
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({
      success:true,simulationOnly:true,data:view==='payer'?[payment('user1',234567)]:[]
    })});
  });
  if(!disconnected)await page.route('**/functions/v1/demo-story1-taxpay/authorizations?**',async route=>{
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({success:true,data:[]})});
  });
  await page.goto('/?action=notifications');
  await expect(page.getByRole('heading',{name:'Payment updates'})).toBeVisible();
  const paymentUpdates=page.getByRole('region',{name:'Payment updates'});
  const payerRecords=paymentUpdates.getByRole('list',{name:'Recorded payment updates'});
  await expect(payerRecords.getByText('৳2,345.67')).toBeVisible();
  await expect(paymentUpdates.getByText('৳9,999.99')).toHaveCount(0);
  await expect(paymentUpdates.getByText('No funds transferred or tax credit issued.',{exact:false})).toBeVisible();
  expect(noRemote()).toBe(0);
});

test('beneficiary in-app notification shows only allocated demo amount, not payer total',async({page},info)=>{
  test.skip(info.project.name!=='mobile-375','Account-scoped allocation notification regression');
  await installPreviewProfile(page);
  const noRemote=disconnected?await blockDisconnectedFunctions(page):()=>0;
  if(disconnected){
    await seedDisconnectedRepository(page,[completedDemoTransaction({
      id:'60000000-0000-4000-8000-000000000001',payer:{kind:'account',id:'user4'},
      allocations:[allocation('line-1','user1',3250),allocation('line-2','user4',121750)],
      totalMinor:125000,reference:'SIM-BENEFICIARY-NOTICE-001',
    })],{kind:'account',id:'user1'});
    await seedDisconnectedAuthorizations(page,[]);
  }
  if(!disconnected)await page.route('**/functions/v1/demo-story1-taxpay/profile-history?**',async route=>{
    const view=new URL(route.request().url()).searchParams.get('view');
    const beneficiary={
      id:'SIM-bene-1',transactionId:'60000000-0000-4000-8000-000000000001',
      payer:'user4',state:'SIMULATED',createdAt:'2026-10-24T13:00:00Z',
      simulationOnly:true,totalMinor:125000,reviewStatus:'MIRRORED_TO_OFFICE',
      allocations:[{id:'line-1',lineNo:1,beneficiary:'user1',category:'TAX_WITH_RETURN',
        assessmentYear:'2026-27',amountMinor:3250}],events:[],
    };
    await route.fulfill({status:200,contentType:'application/json',
      body:JSON.stringify({success:true,simulationOnly:true,data:view==='beneficiary'?[beneficiary]:[]})});
  });
  await page.goto('/?action=notifications');
  if(disconnected){
    // The received-payment modal intentionally isolates the background route.
    // Inspect its own allocation first, then close it to verify the register.
    const recipientPopup=page.getByTestId('received-payment-card-list');
    await expect(recipientPopup).toBeVisible();
    const recipientCards=recipientPopup.getByTestId('received-payment-card');
    await expect(recipientCards).toHaveCount(1);
    await expect(recipientCards).toContainText('৳32.50');
    await expect(recipientCards).not.toContainText('৳1,250.00');
    await expect(recipientPopup.getByTestId('received-payment-card-summary')).toHaveText('A payment has been made on your behalf.');
    await page.getByRole('dialog',{name:'Received payments'}).getByRole('button',{name:'Close modal'}).click();
    await expect(recipientPopup).toHaveCount(0);
  }
  await expect(page.getByRole('heading',{name:'Payment updates'})).toBeVisible();
  const paymentUpdates=page.getByRole('region',{name:'Payment updates'});
  const payerRecords=paymentUpdates.getByRole('list',{name:'Recorded payment updates'});
  await expect(payerRecords.getByText('৳32.50',{exact:true})).toBeVisible();
  await expect(payerRecords.getByText('Allocated to you by user4',{exact:true})).toBeVisible();
  await expect(paymentUpdates.getByText('৳1,250.00',{exact:true})).toHaveCount(0);
  await expect(page.getByText('৳1,250.00',{exact:true})).toHaveCount(0);
  await expect(paymentUpdates.getByText('No funds transferred or tax credit issued.',{exact:false})).toBeVisible();
  expect(noRemote()).toBe(0);
});

test('preview account also shows this browser session SQL payment notice', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-375', 'Session notification regression');
  const noRemote=await mockSessionNotifications(page, 125050,{kind:'account',id:'user1'});
  await installPreviewProfile(page);
  if(disconnected)await seedDisconnectedAuthorizations(page,[]);
  if(!disconnected)await page.route('**/functions/v1/demo-story1-taxpay/profile-history?**', async route => {
    await route.fulfill({ status: 200, contentType: 'application/json',
      body: JSON.stringify({success:true,simulationOnly:true,data:[]}) });
  });
  if(!disconnected)await page.route('**/functions/v1/demo-story1-taxpay/authorizations?**', async route => {
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ success: true, data: [] }) });
  });
  await page.goto('/?action=notifications');
  await expect(page.getByRole('heading', { name: 'This browser’s payment notifications' })).toBeVisible();
  await expect(page.getByTestId('session-payment-cards').getByText('৳1,250.50')).toBeVisible();
  expect(noRemote()).toBe(0);
});


test('guest hides notification actions while session-only payment events retain direct receipt access', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile-375', 'Guest bell regression on mobile layout');
  const noRemote=await mockSessionNotifications(page, 125050);
  await page.goto('/?action=head_catalogue');
  await expect(page.getByRole('button', { name: 'Notifications' })).toHaveCount(0);
  await page.goto('/?action=payment_notifications');
  await expect(page).toHaveURL(/action=payment_notifications/);
  await expect(page.getByRole('heading', { name: 'Payment record saved' })).toBeVisible();
  await expect(page.getByText('Amount: ৳1,250.50').filter({visible:true})).toBeVisible();
  await expect(page.getByText('No stored draft activity for this account.')).toHaveCount(0);
  expect(noRemote()).toBe(0);
});


/** All rows are synthetic, scope-limited test fixtures. No real taxpayer data. */
async function mockNotificationRegisters(page:Page,language:'en'|'bn'){
  await installPreviewProfile(page,'user1',language);
  const noRemote=disconnected?await blockDisconnectedFunctions(page):()=>0;
  if(disconnected){
    await seedDisconnectedRepository(page,[completedDemoTransaction({
      id:'70000000-0000-4000-8000-000000000001',payer:{kind:'account',id:'user1'},
      allocations:[allocation('line-1','user2',234567)],totalMinor:234567,reference:'SIM-REGISTER-001',
    })],{kind:'account',id:'user1'},{hasStoryPayment:true});
    await seedDisconnectedAuthorizations(page,[authorizationFixture()]);
    return noRemote;
  }
  await page.route('**/functions/v1/demo-story1-taxpay/profile-history?**',async route=>{
    const rows=[{id:'p1',transactionId:'txn-user1-001',payer:'user1',state:'SIMULATED',
      createdAt:'2026-10-24T10:00:00Z',simulationOnly:true,totalMinor:234567,
      reviewStatus:'PENDING_OFFICER',allocations:[],events:[]}];
    const view=new URL(route.request().url()).searchParams.get('view');
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({
      success:true,simulationOnly:true,data:view==='payer'?rows:[]
    })});
  });
  await page.route('**/functions/v1/demo-story1-taxpay/authorizations?**',async route=>{
    await route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({
      success:true,data:[{id:'a1',payerId:'user1',taxpayerId:'user2',status:'ACTIVE',
        requestedAt:1793277508000}]
    })});
  });
  return noRemote;
}

for(const language of ['en','bn'] as const){
  test('notification registers preserve actions, filters, amounts and mobile containment in '+language,async({page},info)=>{
    const noRemote=await mockNotificationRegisters(page,language);
    await page.goto('/?action=notifications&lang='+language);
    const authorizationUpdates=page.getByRole('region',{name:language==='bn'?'অনুমোদনের হালনাগাদ':'Authorization updates'});
    const paymentUpdates=page.getByRole('region',{name:language==='bn'?'পেমেন্ট হালনাগাদ':'Payment updates'});
    const authorizationRecords=authorizationUpdates.locator('table.taxpay-unified-table');
    const paymentRecords=paymentUpdates.locator('table.taxpay-unified-table');
    const visiblePaymentRecords=info.project.name==='desktop-1280'
      ?paymentRecords:paymentUpdates.locator('ul.taxpay-mobile-table-cards:visible');
    await expect(authorizationRecords).toHaveCount(1);
    await expect(paymentRecords).toHaveCount(1);
    await expect(authorizationRecords.locator('tbody tr')).toHaveCount(1);
    await expect(paymentRecords.locator('tbody tr')).toHaveCount(1);
    await expect(authorizationRecords.locator('thead th')).toHaveText(
      language==='bn'?['অনুমোদন','অবস্থা','অনুরোধের সময়','কার্যক্রম']
        :['Authorization','Status','Requested','Actions']);
    await expect(paymentRecords.locator('thead th')).toHaveText(
      language==='bn'?['পেমেন্ট','রেফারেন্স','পরিমাণ (৳)','অবস্থা']
        :['Payment','Reference','Amount (৳)','Status']);
    await expect(visiblePaymentRecords.getByText(language==='bn'?'৳২,৩৪৫.৬৭':'৳2,345.67')).toBeVisible();
    const visibleRegister=info.project.name==='desktop-1280'
      ?authorizationRecords:authorizationUpdates.locator('ul.taxpay-mobile-table-cards:visible');
    await expect(visibleRegister.getByRole('button',{name:language==='bn'?'অনুমোদন দেখুন':'Review authorization'})).toBeVisible();

    const authSearch=page.getByRole('searchbox',{name:language==='bn'?'অনুমোদন খুঁজুন':'Search authorizations'});
    await authSearch.fill('no-match-999');
    await expect(authorizationRecords).toHaveCount(0);
    await page.getByRole('button',{name:language==='bn'?'ফিল্টার মুছুন':'Clear filters'}).click();
    await expect(authorizationRecords).toHaveCount(1);

    const paymentSearch=paymentUpdates.getByRole('searchbox',{name:language==='bn'?'পেমেন্টের হালনাগাদ খুঁজুন':'Search payment updates'});
    await paymentSearch.fill('no-match-999');
    await expect(paymentRecords).toHaveCount(0);
    await paymentUpdates.getByRole('button',{name:language==='bn'?'অনুসন্ধান মুছুন':'Clear search'}).click();
    await expect(paymentRecords).toHaveCount(1);

    expect(await page.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth)).toBeLessThanOrEqual(2);
    if(info.project.name==='desktop-1280'){
      await expect(authorizationRecords).toBeVisible();
      await expect(authorizationRecords.locator('tbody tr td')).toHaveCount(4);
    }else{
      await expect(authorizationRecords).toBeHidden();
      const authorizationCards=authorizationUpdates.locator('ul.taxpay-mobile-table-cards:visible');
      const paymentCards=paymentUpdates.locator('ul.taxpay-mobile-table-cards:visible');
      await expect(authorizationCards).toHaveCount(1);
      await expect(paymentCards).toHaveCount(1);
      await expect(authorizationCards.locator('li')).toHaveCount(1);
      await expect(paymentCards.locator('li')).toHaveCount(1);
    }
    expect(noRemote()).toBe(0);
  });
}
