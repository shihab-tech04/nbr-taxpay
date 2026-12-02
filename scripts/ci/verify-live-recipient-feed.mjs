import {chromium,expect} from '@playwright/test';

// PR preflight reads the previously published Pages build. Strict new copy remains required after deployment.
const hostedLoginTitle = process.env.GITHUB_EVENT_NAME === 'pull_request'
  ? /^(?:Login to your sohojkor account|Sign In To Your Sohojkor Account)$/ : 'Login to your sohojkor account';
const hostedLoginAction = process.env.GITHUB_EVENT_NAME === 'pull_request' ? /^(?:Login|Sign In)$/ : 'Login';
const base=new URL(process.env.TAXPAY_LIVE_URL);
if(base.protocol!=='https:'||base.hostname!=='shihab-tech04.github.io'||!base.pathname.startsWith('/nbr-taxpay/'))throw Error('Unexpected Pages origin');
const url=action=>{const u=new URL(base);u.searchParams.set('action',action);u.searchParams.set('lang','en');return u.toString();};
const browser=await chromium.launch({headless:true});
let verified=false;
const diagnostics=[];
try{
 // Prefer the known fictional sample accounts, then cover every authorized User1–30
 // identity. Read state is user-owned and changes over time; do not reset it or
 // manufacture payments to create a release fixture.
 const fictionalProfiles=[...new Set(['user10','user12','user22','user2','user3','user4','user30','user1',
   ...Array.from({length:30},(_,i)=>`user${i+1}`)])];
 for(const id of fictionalProfiles){
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  try{
   await page.goto(url('taxpayer_login'),{waitUntil:'domcontentloaded',timeout:45000});
   const sign=page.getByRole('dialog',{name: hostedLoginTitle});
   await sign.getByRole('textbox',{name:'User ID'}).fill(id);
   await sign.getByLabel('Password',{exact:true}).fill(id);
   const noticeList=page.waitForResponse(r=>{try{return r.url().includes('/taxpay-guest-beneficiaries')&&r.request().postDataJSON()?.action==='received-notices-list';}catch{return false;}},{timeout:45000});
   // Attach rejection handling immediately: a failed login must not leave a rejected listener unhandled.
   noticeList.catch(()=>{});
   await sign.getByRole('button',{name: hostedLoginAction, exact: true}).click();
   const otp=sign.getByTestId('demo-otp-input');
   await expect.poll(async()=>await otp.isVisible().catch(()=>false)||/action=taxpayer_home/.test(page.url()),{timeout:15000}).toBe(true);
   if(await otp.isVisible().catch(()=>false)){await otp.fill('111111');await sign.getByRole('button',{name:'Verify code'}).click();}
   await expect(page).toHaveURL(/action=taxpayer_home/,{timeout:30000});
   const response=await noticeList;
   if(!response.ok())throw Error(`Live recipient list request failed: HTTP ${response.status()}`);
   const data=(await response.json())?.data;
   if(!Array.isArray(data?.items))throw Error('Invalid live recipient list response');
   const unread=data.items.filter(item=>item?.isRead===false);
   const completedUnread=unread.filter(item=>item?.paymentStatus==='SIMULATED_SUCCESS');
   const eligibleUnread=completedUnread.filter(item=>typeof item?.receiptReference==='string'&&item.receiptReference.trim());
   diagnostics.push({user:id,total:data.items.length,unread:unread.length,completedUnread:completedUnread.length,withReceiptReference:eligibleUnread.length,
    paymentStatuses:[...new Set(data.items.map(item=>item?.paymentStatus==='SIMULATED_SUCCESS'||item?.paymentStatus==='SIMULATED_INITIATED'?item.paymentStatus:'MISSING_OR_UNSUPPORTED'))]});
   if(!eligibleUnread.length)continue;
   const popup=page.getByTestId('received-payment-notice');
   if(!await popup.isVisible().catch(()=>false)){
    try{await popup.waitFor({state:'visible',timeout:10000});}catch{continue;}
   }
   const reference=eligibleUnread[0].receiptReference;
   await expect(popup.locator('dt')).toHaveCount(7);
   await expect(popup).toContainText(reference);
   const dialog=page.getByRole('dialog').filter({has:popup});
   await expect(dialog.getByRole('button',{name:/^(Report Payment|পেমেন্ট রিপোর্ট করুন)$/})).toBeVisible();
   await dialog.getByRole('button',{name:/^(Report Payment|পেমেন্ট রিপোর্ট করুন)$/}).click();
   const form=page.getByRole('dialog',{name:/^(Report Payment|পেমেন্ট রিপোর্ট করুন)$/});
   await expect(form.getByRole('textbox')).toBeVisible({timeout:30000});
   await expect(form).toContainText(reference);
   await expect(page).toHaveURL(/action=corrections/);
   // No report submission or acknowledgement; leave all production notices intact.
   await page.goto(url('history'),{waitUntil:'domcontentloaded',timeout:45000});
   const receivedPaymentsTab=page.getByRole('button',{name:'Received Payments',exact:true});
   await expect(receivedPaymentsTab).toBeVisible({timeout:30000});
   await receivedPaymentsTab.click();
   await expect(page).toHaveURL(/action=history.*activityView=received/);
   await expect(page.getByTestId('recipient-activity-payments')).toContainText(reference,{timeout:30000});
   verified=true;console.log('PASS real fictional recipient popup, seven fields, exact report target and Activity readback; no acknowledgement or report write');break;
  }finally{await page.close();}
 }
 if(!verified){
  console.log('Read-only fictional recipient feed counts (no receipt data): '+JSON.stringify(diagnostics));
  throw Error('No available unread fictional recipient popup could be verified');
 }
}finally{await browser.close();}
