import {expect,test} from '@playwright/test';
import {V11_PAYMENT_OPTIONS} from '../../src/data/v11PaymentOptions';

const paymentId='00000000-0000-4000-8000-000000009941';
const allocationId='ws03-user6-recipient-allocation';
const eventId=paymentId+':'+allocationId;
const reference='WS03-USER6-RECEIVED-001';
const createdAt='2026-11-30T10:30:00.000Z';
const completedAt='2026-12-02T08:00:00.000Z';
const storageKey='sohojkor.disconnected-demo-repository.v1';
const rowSelector='tbody tr[data-clickable-row="true"], li.taxpay-mobile-table-card[role="button"]';

for(const language of ['en','bn'] as const){
 test('preview User6 dashboard and Received Payments show only its own completed allocation with independent dismissal and read state ('+language+')',async({page})=>{
  test.skip(process.env.VITE_SUPABASE_DISABLED!=='true','Requires explicit disconnected demo mode.');
  const bn=language==='bn';
  const markReadLabel=bn?'পঠিত করুন':'Mark as read';
  const markUnreadLabel=bn?'অপঠিত করুন':'Mark as unread';
  const closeLabel=bn?'বন্ধ করুন':'Close modal';
  const head=V11_PAYMENT_OPTIONS[0];
  const transaction={
   id:paymentId,payer:{kind:'account',id:'user1'},idempotencyKey:'ws03-user6-dashboard-fixture',
   reference,service:'INCOME_TAX',
   allocations:[{id:allocationId,recipient:'user6',headId:head.id,economicCode:head.economicCode,
    assessmentYear:'2026-27',amountMinor:12345,zone:'Zone 7',circle:'Circle 11',range:'Range 4'}],
   method:'BKASH',status:'COMPLETED',simulationOnly:true,totalMinor:12345,
   createdAt,updatedAt:completedAt,completedAt
  };
  const apiRequests:string[]=[];
  page.on('request',request=>{
   const path=new URL(request.url()).pathname;
   if(path.includes('/functions/v1/')||path.includes('/auth/v1/')||path.includes('/rest/v1/')||path.includes('/storage/v1/'))apiRequests.push(path);
  });
  await page.route('**/functions/v1/**',route=>route.abort());
  await page.route('**/auth/v1/**',route=>route.abort());
  await page.addInitScript(({transaction,storageKey})=>{
   if(!sessionStorage.getItem('ws03-recipient-dashboard-fixture-seeded')){
    sessionStorage.setItem('taxpay-taxpayer-preview-user','user6');
    localStorage.setItem(storageKey,JSON.stringify({version:1,transactions:[transaction],notices:[],cases:[]}));
    sessionStorage.setItem('ws03-recipient-dashboard-fixture-seeded','1');
   }
  },{transaction,storageKey});

  const storedNotice=()=>page.evaluate(({storageKey,eventId})=>{
   const store=JSON.parse(localStorage.getItem(storageKey)||'{}');
   return store.notices?.find((notice:{eventId:string})=>notice.eventId===eventId)??null;
  },{storageKey,eventId});

  await page.goto('/?action=taxpayer_home&lang='+language);
  await expect(page.getByTestId('recipient-dashboard-payments')).toHaveCount(0);

  // Closing the popup dismisses the notice; it must not mark the register row read.
  const popup=page.getByRole('dialog');
  await expect(popup).toBeVisible();
  await expect(popup.getByTestId('received-payment-card')).toContainText(bn?'১২৩.৪৫':'123.45');
  await popup.getByRole('button',{name:closeLabel,exact:true}).click();
  await expect(popup).toBeHidden();
  const dismissed=await storedNotice();
  expect(dismissed?.isDismissed).toBe(true);
  expect(dismissed?.isRead).toBe(false);

  // Navigate to the single standalone Received payments register under Activity.
  await page.goto('/?action=history&lang='+language);
  const receivedTab=page.getByRole('button',{name:bn?'প্রাপ্ত পেমেন্ট':'Received payments',exact:true});
  await expect(receivedTab).toBeVisible();
  await receivedTab.click();
  await expect(page).toHaveURL(/activityView=received/);
  const activity=page.getByTestId('recipient-activity-payments');
  await expect(activity).toBeVisible();
  await activity.getByRole('searchbox').fill(reference);
  const recipientRow=activity.locator(rowSelector).filter({visible:true});
  await expect(recipientRow).toHaveCount(1);
  await expect(recipientRow).toBeVisible();
  await recipientRow.click();
  const detail=page.getByRole('dialog').filter({hasText:reference});
  // Opening an unread register row acknowledges it; the detail modal then offers Mark as unread.
  await expect(detail.getByRole('button',{name:markUnreadLabel,exact:true})).toBeEnabled();
  const readState=await storedNotice();
  expect(readState?.isRead).toBe(true);
  expect(readState?.isDismissed).toBe(true);

  await page.reload();
  const activityAfterRead=page.getByTestId('recipient-activity-payments');
  await expect(page.getByTestId('received-payment-card')).toHaveCount(0);
  await activityAfterRead.getByRole('searchbox').fill(reference);
  const rowAfterRead=activityAfterRead.locator(rowSelector).filter({visible:true});
  await expect(rowAfterRead).toHaveCount(1);
  await expect(rowAfterRead).toBeVisible();
  await rowAfterRead.click();
  const readDetail=page.getByRole('dialog').filter({hasText:reference});
  await expect(readDetail.getByRole('button',{name:markUnreadLabel,exact:true})).toBeEnabled();
  await readDetail.getByRole('button',{name:markUnreadLabel,exact:true}).click();
  await expect(readDetail.getByRole('button',{name:markReadLabel,exact:true})).toBeEnabled();
  const unreadState=await storedNotice();
  expect(unreadState?.isRead).toBe(false);
  expect(unreadState?.isDismissed).toBe(true);

  await page.reload();
  const activityAfterUnread=page.getByTestId('recipient-activity-payments');
  await expect(page.getByTestId('received-payment-card')).toHaveCount(0);
  await activityAfterUnread.getByRole('searchbox').fill(reference);
  const rowAfterUnread=activityAfterUnread.locator(rowSelector).filter({visible:true});
  await expect(rowAfterUnread).toHaveCount(1);
  await expect(rowAfterUnread).toBeVisible();
  const unreadStateAfterReload=await storedNotice();
  expect(unreadStateAfterReload?.isRead).toBe(false);
  expect(unreadStateAfterReload?.isDismissed).toBe(true);

  await page.evaluate(()=>sessionStorage.setItem('taxpay-taxpayer-preview-user','user1'));
  await page.goto('/?action=taxpayer_home&lang='+language);
  await expect(page.getByTestId('recipient-dashboard-payments')).toHaveCount(0);
  await page.goto('/?action=history&activityView=received&lang='+language);
  const payerActivity=page.getByTestId('recipient-activity-payments');
  await expect(payerActivity).toBeVisible();
  await payerActivity.getByRole('searchbox').fill(reference);
  await expect(payerActivity.locator(rowSelector).filter({visible:true})).toHaveCount(0);
  expect(apiRequests).toEqual([]);
 });
}
