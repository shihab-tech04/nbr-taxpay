import {expect,test} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {V11_PAYMENT_OPTIONS} from '../../src/data/v11PaymentOptions';
import {getDemoUser} from '../../src/data/demoUsers';
import {createDisconnectedDemoRepository,type DemoActor} from '../../src/services/disconnectedDemoRepository';
import {formatRecipientCompletedMinor} from '../../src/services/recipientPaymentActivity';
import {formatCurrency} from '../../src/services/numberFormat';

const paymentId='00000000-0000-4000-8000-000000009931';
const initiatedId='00000000-0000-4000-8000-000000009932';
const allocationId='ws04-popup-recipient-allocation-01';
const otherAllocationId='ws04-popup-other-recipient-allocation-01';
const initiatedAllocationId='ws04-popup-initiated-allocation-01';
const reference='WS04-POPUP-RECIPIENT-001';
const storageKey='sohojkor.disconnected-demo-repository.v1';
const caseReason='I do not recognize this completed payment.';
const createdAt='2026-12-02T08:00:00.000Z';
const completedAt='2026-12-02T08:05:00.000Z';

for(const language of ['en','bn'] as const){
 test('shared disconnected repository drives exact recipient popup, certificate download and report readback ('+language+')',async({page})=>{
  test.skip(process.env.VITE_SUPABASE_DISABLED!=='true','Requires the explicitly disconnected demo workflow.');
  const bn=language==='bn';
  const head=V11_PAYMENT_OPTIONS[0];
  const serialized=new Map<string,string>();
  let currentActor:DemoActor={kind:'account',id:'user1'};
  const ids=[paymentId,initiatedId];let nextId=0;
  const repo=()=>createDisconnectedDemoRepository(
    {getItem:key=>serialized.get(key)??null,setItem:(key,value)=>{serialized.set(key,value);}},
    ()=>currentActor,true,()=>completedAt,()=>ids[nextId++]);
  const completed=repo().begin({idempotencyKey:'ws04-shared-popup-completed',reference,service:'INCOME_TAX',allocations:[
    {id:allocationId,recipient:'user2',headId:head.id,economicCode:head.economicCode,assessmentYear:'2026-27',amountMinor:12345,zone:'Zone 7',circle:'Circle 11',range:'Range 4'},
    {id:otherAllocationId,recipient:'user3',headId:head.id,economicCode:head.economicCode,assessmentYear:'2026-27',amountMinor:98765,zone:'Zone 8',circle:'Circle 12',range:'Range 5'},
  ]},'BKASH');
  repo().transition(completed.id,'COMPLETED');
  repo().begin({idempotencyKey:'ws04-shared-popup-initiated',reference:'WS04-POPUP-INITIATED-001',service:'INCOME_TAX',allocations:[
    {id:initiatedAllocationId,recipient:'user2',headId:head.id,economicCode:head.economicCode,assessmentYear:'2026-27',amountMinor:54321,zone:null,circle:null,range:null},
  ]},'BKASH');
  currentActor={kind:'account',id:'user2'};
  const user2Notices=repo().notices();
  expect(user2Notices).toHaveLength(1);
  expect(user2Notices[0]).toMatchObject({eventId:paymentId+':'+allocationId,allocation:{id:allocationId,recipient:'user2',amountMinor:12345},isRead:false,isDismissed:false});
  expect(repo().receivedHistory()).toHaveLength(1);
  currentActor={kind:'account',id:'user3'};
  expect(repo().notices()).toMatchObject([{allocation:{id:otherAllocationId,recipient:'user3',amountMinor:98765}}]);
  currentActor={kind:'account',id:'user1'};
  expect(repo().notices()).toHaveLength(0);
  currentActor={kind:'account',id:'user2'};
  const repositoryState=serialized.get(storageKey);
  if(!repositoryState)throw Error('Shared repository did not persist the synthetic fixture');
  const recipient=getDemoUser('user2');
  if(!recipient)throw Error('Fictional recipient profile is unavailable');

  const apiRequests:string[]=[];
  page.on('request',request=>{
    const path=new URL(request.url()).pathname;
    if(/\/(?:functions|auth|rest|storage)\/v1\//.test(path))apiRequests.push(path);
  });
  await page.addInitScript(()=>{
    Object.defineProperty(window,'print',{configurable:true,value:()=>{
      (window as Window&{__ws04PrintCalled?:boolean}).__ws04PrintCalled=true;
    }});
    const observer=new MutationObserver(records=>{
      for(const record of records)for(const node of Array.from(record.addedNodes)){
        if(!(node instanceof HTMLIFrameElement)||node.title!=='Payment certificate print')continue;
        node.addEventListener('load',()=>{
          const target=node.contentWindow as (Window&{__ws04PrintCalled?:boolean})|null;
          if(target)Object.defineProperty(target,'print',{configurable:true,value:()=>{
            target.__ws04PrintCalled=true;
          }});
        },{once:true});
      }
    });
    observer.observe(document,{childList:true,subtree:true});
  });
  await page.route('**/functions/v1/**',route=>route.abort());
  await page.route('**/auth/v1/**',route=>route.abort());
  await page.route('**/rest/v1/**',route=>route.abort());
  await page.route('**/storage/v1/**',route=>route.abort());
  await page.addInitScript(({repositoryState,storageKey})=>{
    sessionStorage.setItem('taxpay-taxpayer-preview-user','user2');
    if(!sessionStorage.getItem('ws04-popup-fixture-seeded')){
      localStorage.setItem(storageKey,repositoryState);
      sessionStorage.setItem('ws04-popup-fixture-seeded','1');
    }
  },{repositoryState,storageKey});
  await page.goto('/?action=taxpayer_home&lang='+language);

  const list=page.getByTestId('received-payment-card-list');
  await expect(list).toBeVisible();
  const card=page.locator(`[data-testid="received-payment-card"][data-payment-id="${paymentId}"]`);
  await expect(list.getByTestId('received-payment-card')).toHaveCount(1);
  await expect(card).toContainText('2026-2027');
  await expect(card).toContainText(formatRecipientCompletedMinor(12345n,language));
  // Transaction names remain as recorded while labels and numerals follow the selected language.
  await expect(card).toContainText(getDemoUser('user1')!.nameEn);
  await expect(card).not.toContainText(formatRecipientCompletedMinor(98765n,language));
  await expect(card).not.toContainText('WS04-POPUP-INITIATED-001');

  await card.getByRole('button',{name:bn?'সনদ দেখুন':'View certificate',exact:true}).click();
  const certificate=page.getByRole('dialog').filter({has:page.getByTestId('payment-certificate-document')});
  await expect(certificate).toBeVisible();
  const certificateDocument=certificate.getByTestId('payment-certificate-document');
  await expect(certificateDocument).toContainText('WS04-POPUP-RECIPIENT-001');
  await expect(certificateDocument).toContainText(recipient.nameEn);
  await expect(certificateDocument).toContainText(formatCurrency(123.45,language));
  await expect(certificateDocument).not.toContainText(formatRecipientCompletedMinor(98765n,language));
  await expect(certificate.getByRole('button',{name:bn?'ডাউনলোড':'Download',exact:true})).toBeVisible();
  const pdfDownload=page.waitForEvent('download');
  await certificate.getByRole('button',{name:bn?'ডাউনলোড':'Download',exact:true}).click();
  const downloaded=await pdfDownload;
  expect(downloaded.suggestedFilename()).toContain('Sample-payment-certificate-');
  const pdfPath=await downloaded.path();
  expect(pdfPath).toBeTruthy();
  expect((await readFile(pdfPath!)).subarray(0,5).toString('ascii')).toBe('%PDF-');
  await expect(certificate.getByRole('button',{name:bn?'সনদ প্রিন্ট':'Print certificate',exact:true})).toHaveCount(0);
  await expect(certificate.getByRole('button',{name:bn?'আবার পরিশোধ':'Pay again',exact:true})).toHaveCount(0);
  await expect(certificate.getByRole('button',{name:bn?'সংশোধনের আবেদন':'Apply for correction',exact:true})).toBeVisible();

  await certificate.getByRole('button',{name:bn?'পেমেন্ট রিপোর্ট করুন':'Report payment',exact:true}).click();
  await expect(page).toHaveURL(/action=corrections/);
  const report=page.getByRole('dialog',{name:bn?'পেমেন্ট রিপোর্ট করুন':'Report payment'});
  await expect(report).toBeVisible();
  await expect(report).toContainText(reference);
  await expect(report.locator('dt')).toHaveText(bn
    ?['পেমেন্ট রেফারেন্স নম্বর','পেমেন্টের তারিখ ও সময়','করের ধরন','করবর্ষ','পেমেন্টের পরিমাণ','যার মাধ্যমে পরিশোধ করা হয়েছে']
    :['Payment reference number','Payment date and time','Tax type','Assessment year','Payment amount','Facilitated by']);
  await expect(report).toContainText(bn?'পেমেন্টের অবস্থা':'Payment status');
  await expect(report).toContainText(formatCurrency(123.45,language));
  await expect(report).toContainText(getDemoUser('user1')!.nameEn);
  const intent=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('sohojkor.received-payment-case-intent.v1')??'null'));
  expect(intent).toMatchObject({eventId:paymentId+':'+allocationId,originalReference:reference,targetAllocationId:allocationId,caseKind:'UNSOLICITED_PAYMENT_REPORT'});
  const reason=report.getByLabel(bn?'কারণ':'Reason for reporting');
  const reasonValue=await reason.locator('option').nth(1).getAttribute('value');
  if(!reasonValue)throw Error('Report reason option is missing');
  await reason.selectOption(reasonValue);
  await report.getByLabel(bn?'অতিরিক্ত বিবরণ (ঐচ্ছিক)':'Additional details (optional)').fill(caseReason);
  await report.getByRole('button',{name:bn?'রিপোর্ট জমা দিন':'Submit report',exact:true}).click();
  await expect(report.getByTestId('recipient-report-current-status')).toHaveText(bn?'রিপোর্টকৃত':'Reported');
  await expect(report.getByTestId('recipient-report-confirmation')).toContainText(bn?'শুধু এই ব্রাউজারে সংরক্ষিত; অফিসে পাঠানো হয়নি।':'Saved in this browser only; not sent to Office.');
  await expect(report.getByText(bn?'পেমেন্টের অবস্থা':'Payment status',{exact:false})).toHaveCount(0);
  const savedStore=await page.evaluate(key=>localStorage.getItem(key),storageKey);
  if(!savedStore)throw Error('Submitted report was not stored');
  const savedMap=new Map([[storageKey,savedStore]]);
  const savedRepo=createDisconnectedDemoRepository(
    {getItem:key=>savedMap.get(key)??null,setItem:(key,value)=>{savedMap.set(key,value);}},
    ()=>({kind:'account',id:'user2'}),true,()=>completedAt,()=>paymentId);
  const savedCases=savedRepo.cases();
  expect(savedCases).toHaveLength(1);
  expect(savedCases[0]).toMatchObject({transactionId:paymentId,allocationId,reference,recipient:'user2',kind:'UNSOLICITED_PAYMENT_REPORT'});
  expect(savedCases[0].note).toContain(caseReason);
  await expect(report.getByTestId('recipient-report-confirmation')).toContainText(savedCases[0].id);

  // Popup dismissal and Activity acknowledgement persist as separate state.
  await page.goto('/?action=taxpayer_home&lang='+language);
  const reopenedPopup=page.getByTestId('received-payment-card-list');
  await expect(reopenedPopup).toBeVisible();
  await page.getByRole('dialog').filter({has:reopenedPopup})
    .getByRole('button',{name:bn?'বন্ধ করুন':'Close modal',exact:true}).click();
  let storedNotice=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)??'{}').notices?.[0]??null,storageKey);
  expect(storedNotice).toMatchObject({eventId:paymentId+':'+allocationId,isRead:false,acknowledgedAt:null,isDismissed:true});
  expect(Date.parse(storedNotice.dismissedAt)).not.toBeNaN();

  await page.goto('/?action=history&lang='+language);
  const persistedStore=await page.evaluate(key=>localStorage.getItem(key),storageKey);
  if(!persistedStore)throw Error('Saved report disappeared after navigation');
  const persistedMap=new Map([[storageKey,persistedStore]]);
  const persistedRepo=createDisconnectedDemoRepository(
    {getItem:key=>persistedMap.get(key)??null,setItem:(key,value)=>{persistedMap.set(key,value);}},
    ()=>({kind:'account',id:'user2'}),true,()=>completedAt,()=>paymentId);
  const persistedCases=persistedRepo.cases();
  expect(persistedCases).toHaveLength(1);
  expect(persistedCases[0]).toMatchObject({transactionId:paymentId,allocationId,reference,recipient:'user2',kind:'UNSOLICITED_PAYMENT_REPORT'});
  expect(persistedCases[0].note).toContain(caseReason);
  storedNotice=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)??'{}').notices?.[0]??null,storageKey);
  expect(storedNotice).toMatchObject({eventId:paymentId+':'+allocationId,isRead:false,acknowledgedAt:null,isDismissed:true});
  expect(storedNotice.dismissedAt).toBeTruthy();
  await expect(page.getByTestId('received-payment-card-list')).toHaveCount(0);
  await page.getByRole('button',{name:bn?'প্রাপ্ত পেমেন্ট':'Received payments',exact:true}).click();
  await expect(page).toHaveURL(/action=history.*activityView=received/);
  const activity=page.getByTestId('recipient-activity-payments');
  await activity.getByRole('searchbox').fill(reference);
  const activityRows=activity.locator('tbody tr[data-clickable-row="true"]:visible, li.taxpay-mobile-table-card[role="button"]:visible');
  await expect(activityRows).toHaveCount(1);
  await expect(activityRows).toBeVisible();
  await activityRows.click();
  await expect(page.getByRole('dialog',{name:bn?'পেমেন্ট সনদ':'Payment certificate',exact:true})).toContainText(reference);
  await expect.poll(async()=>{
    const state=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)??'{}').notices?.[0]??null,storageKey);
    return state?.isRead===true&&typeof state?.acknowledgedAt==='string';
  }).toBe(true);
  storedNotice=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)??'{}').notices?.[0]??null,storageKey);
  expect(storedNotice.isDismissed).toBe(true);
  expect(storedNotice.dismissedAt).toBeTruthy();
  expect(storedNotice.acknowledgedAt).not.toBe(storedNotice.dismissedAt);
  await page.reload();
  await page.getByTestId('recipient-activity-payments').getByRole('searchbox').fill(reference);
  await expect(activityRows).toHaveCount(1);
  await activityRows.click();
  await expect(page.getByRole('dialog',{name:bn?'পেমেন্ট সনদ':'Payment certificate',exact:true})).toContainText(reference);
  const reloadedNotice=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)??'{}').notices?.[0]??null,storageKey);
  expect(reloadedNotice).toMatchObject({eventId:paymentId+':'+allocationId,isRead:true,isDismissed:true});
  expect(reloadedNotice.acknowledgedAt).toBe(storedNotice.acknowledgedAt);
  expect(reloadedNotice.dismissedAt).toBe(storedNotice.dismissedAt);
  expect(apiRequests).toEqual([]);
 });
}
