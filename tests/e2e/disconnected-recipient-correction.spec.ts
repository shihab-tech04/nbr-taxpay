import {expect,test} from '@playwright/test';
import {ASSESSMENT_YEARS} from '../../src/data/mockData';
import {V11_PAYMENT_OPTIONS} from '../../src/data/v11PaymentOptions';
import {createDisconnectedDemoRepository,type DemoActor} from '../../src/services/disconnectedDemoRepository';

const paymentId='00000000-0000-4000-8000-000000009921';
const allocationId='ws04-recipient-allocation-01';
const reference='WS04-RECIPIENT-001';
const createdAt='2026-11-30T10:30:00.000Z';
const completedAt='2026-12-02T08:00:00.000Z';
const correctionReason='Please correct this payment allocation to the proper assessment.';
const storageKey='sohojkor.disconnected-demo-repository.v1';
const intentKey='sohojkor.received-payment-case-intent.v1';

for(const language of ['en','bn'] as const){
 test('disconnected recipient correction stays on the exact allocation, persists and retries safely ('+language+')',async({page})=>{
  test.skip(process.env.VITE_SUPABASE_DISABLED!=='true','Requires explicit disconnected demo mode.');
  const bn=language==='bn';
  const head=V11_PAYMENT_OPTIONS[0];
  const localStore=new Map<string,string>();
  let currentActor:DemoActor={kind:'account',id:'user1'};
  const repository=()=>createDisconnectedDemoRepository(
   {getItem:key=>localStore.get(key)??null,setItem:(key,value)=>{localStore.set(key,value);}},
   ()=>currentActor,true,()=>completedAt,()=>paymentId);
  const transaction=repository().begin({idempotencyKey:'ws04-local-correction-fixture',reference,service:'INCOME_TAX',
   allocations:[{id:allocationId,recipient:'user2',headId:head.id,economicCode:head.economicCode,
    assessmentYear:'2026-27',amountMinor:12345,zone:'Zone 7',circle:'Circle 11',range:'Range 4'}]},'BKASH');
  repository().transition(transaction.id,'COMPLETED');
  currentActor={kind:'account',id:'user2'};
  const [notice]=repository().notices();
  expect(notice?.transaction.id).toBe(paymentId);
  expect(notice?.allocation.id).toBe(allocationId);
  const intent={eventId:notice.eventId,originalReference:reference,targetAllocationId:allocationId,
   caseKind:'CORRECTION_REVIEW',createdAt:Date.now(),source:'local-demo'};
  const repositoryState=localStore.get(storageKey);
  if(!repositoryState)throw Error('Shared repository did not persist the synthetic correction fixture');
  const apiRequests:string[]=[];
  page.on('request',request=>{
   const path=new URL(request.url()).pathname;
   if(/\/(?:functions|auth|rest|storage)\/v1\//.test(path))apiRequests.push(path);
  });
  await page.route('**/functions/v1/**',route=>route.abort());
  await page.route('**/auth/v1/**',route=>route.abort());
  await page.addInitScript(({repositoryState,intent,storageKey,intentKey})=>{
   if(!sessionStorage.getItem('ws04-correction-fixture-initialized')){
    sessionStorage.setItem('ws04-correction-fixture-initialized','1');
    sessionStorage.setItem('taxpay-taxpayer-preview-user','user2');
    sessionStorage.setItem(intentKey,JSON.stringify(intent));
    localStorage.setItem(storageKey,repositoryState);
   }
  },{repositoryState,intent,storageKey,intentKey});
  const url='/?action=corrections&originalReference='+encodeURIComponent(reference)+'&lang='+language;
  await page.goto(url);
  const form=page.getByTestId('correction-request-form');
  await expect(form).toBeVisible();
  await expect(page.locator('#correction-challan')).toHaveValue(reference);
  await expect(page.locator('#correction-current-year')).toHaveValue('2026-27');
  await expect(page.locator('#correction-current-circle')).toHaveValue('Circle 11');
  await expect(page.locator('#correction-current-head')).toHaveValue(head.economicCode);
  await expect(page.locator('#correction-proposed-year')).toBeVisible();
  const proposedYear=ASSESSMENT_YEARS.find(year=>year!=='2026-27');
  expect(proposedYear).toBeTruthy();
  await page.locator('#correction-proposed-year').selectOption(proposedYear!);
  await page.locator('#correction-proposed-circle').fill('Circle 42');
  const headValues=await page.locator('#correction-proposed-head option').evaluateAll(options=>
   options.map(option=>(option as HTMLOptionElement).value).filter(Boolean));
  const proposedHead=headValues.find(value=>value!==head.economicCode);
  expect(proposedHead).toBeTruthy();
  await page.locator('#correction-proposed-head').selectOption(proposedHead!);
  await page.locator('#correction-reason').fill(correctionReason);
  await form.locator('button[type="submit"]').click();
  const savedStatus=page.getByRole('status').filter({hasText:bn?'স্থানীয় খসড়া সংরক্ষিত':'Request saved locally'});
  await expect(savedStatus).toContainText(bn?'স্থানীয় খসড়া সংরক্ষিত':'Request saved locally');
  await expect(page.getByTestId('preview-correction-register')).not.toContainText(bn?'অফিসে পাঠানো হচ্ছে':'Awaiting Office');
  const stored=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)??'{}'),storageKey);
  expect(stored.cases).toHaveLength(1);
  const saved=stored.cases[0];
  expect(saved).toMatchObject({transactionId:paymentId,allocationId,reference,kind:'CORRECTION_REVIEW'});
  const storedMap=new Map([[storageKey,JSON.stringify(stored)]]);
  const savedRepository=createDisconnectedDemoRepository(
   {getItem:key=>storedMap.get(key)??null,setItem:(key,value)=>{storedMap.set(key,value);}},
   ()=>({kind:'account',id:'user2'}),true,()=>completedAt,()=>paymentId);
  expect(savedRepository.cases()).toHaveLength(1);
  expect(savedRepository.submitCase({transactionId:paymentId,allocationId,kind:'CORRECTION_REVIEW',reasonCode:saved.reasonCode,note:saved.note,
   ...(typeof saved.requestKey==='string'?{requestKey:saved.requestKey}:{}),
   ...(typeof saved.recipientEventId==='string'?{recipientEventId:saved.recipientEventId}:{}),
   ...(saved.details&&typeof saved.details==='object'?{details:saved.details}:{})}).id).toBe(saved.id);
  const expectedDetails={proposedAY:proposedYear,proposedCircle:'Circle 42',proposedHeadCode:proposedHead};
  const legacyPrefix='SOHOJKOR-RECIPIENT-CORRECTION-V1:';
  let expectedRequestKey:string;
  if(typeof saved.requestKey==='string'){
   // Current shared repository contract: structured fields, exact recipient event and stable request key.
   expect(saved).toMatchObject({
    requestKey:expect.stringMatching(/^recipient-[a-f0-9]{16}$/),
    recipientEventId:paymentId+':'+allocationId,
    note:correctionReason,
    details:expectedDetails,
   });
   expectedRequestKey=saved.requestKey;
  }else{
   // Backward-compatible Main contract until the accepted shared adapter is merged.
   expect(saved.note).toContain(legacyPrefix);
   const envelope=JSON.parse(saved.note.slice(legacyPrefix.length));
   expect(envelope).toMatchObject({version:1,reason:correctionReason,details:expectedDetails});
   expect(envelope.requestKey).toMatch(/^recipient-[a-f0-9]{16}$/);
   expectedRequestKey=envelope.requestKey;
  }

  const retryIntent={...intent,createdAt:Date.now()};
  await page.evaluate(({intent,intentKey})=>sessionStorage.setItem(intentKey,JSON.stringify(intent)),{intent:retryIntent,intentKey});
  await page.reload();
  const retryForm=page.getByTestId('correction-request-form');
  await expect(retryForm).toBeVisible();
  await page.locator('#correction-proposed-year').selectOption(proposedYear!);
  await page.locator('#correction-proposed-circle').fill('Circle 42');
  await page.locator('#correction-proposed-head').selectOption(proposedHead!);
  await page.locator('#correction-reason').fill(correctionReason);
  await retryForm.locator('button[type="submit"]').click();
  await expect(page.getByRole('status').filter({hasText:bn?'স্থানীয় খসড়া সংরক্ষিত':'Request saved locally'})).toContainText(saved.id);
  const retried=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)??'{}'),storageKey);
  expect(retried.cases).toHaveLength(1);
  expect(retried.cases[0].id).toBe(saved.id);
  const retriedMap=new Map([[storageKey,JSON.stringify(retried)]]);
  const retriedRepository=createDisconnectedDemoRepository(
   {getItem:key=>retriedMap.get(key)??null,setItem:(key,value)=>{retriedMap.set(key,value);}},
   ()=>({kind:'account',id:'user2'}),true,()=>completedAt,()=>paymentId);
  expect(retriedRepository.cases()[0]?.id).toBe(saved.id);
  if(typeof saved.requestKey==='string'){
   expect(retried.cases[0].requestKey).toBe(expectedRequestKey);
   expect(retried.cases[0].recipientEventId).toBe(paymentId+':'+allocationId);
  }

  await page.reload();
  const register=page.getByTestId('preview-correction-register');
  await register.getByRole('searchbox').fill(reference);
  const savedRow=register.locator('tbody tr[data-clickable-row="true"]:visible,li.taxpay-mobile-table-card[role="button"]:visible');
  await expect(savedRow).toHaveCount(1);
  await expect(savedRow).toContainText(bn?'সংশোধনের আবেদন':'Requested for correction');
  await register.getByRole('searchbox').fill(reference+'-not-matching');
  await expect(savedRow).toHaveCount(0);
  await register.getByRole('searchbox').fill(reference);
  await expect(savedRow).toHaveCount(1);
  await savedRow.click();
  const savedDetails=page.getByRole('dialog',{name:bn?'সংশোধনের আবেদনের বিবরণ':'Correction request details'});
  await expect(savedDetails).toContainText(correctionReason);
  await expect(savedDetails).toContainText('Circle 42');
  await expect(savedDetails).toContainText('2025-2026');
  expect(apiRequests).toEqual([]);
 });
}
