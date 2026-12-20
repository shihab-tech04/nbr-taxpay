import {fillHostedLoginIdentifier} from '../hosted-login-identifier.mjs';
import {chromium,expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';

// Read-only hosted check. It consumes existing fictional recipient data and never
// changes production notices, creates payments or submits a report.
const hostedLoginTitle=process.env.GITHUB_EVENT_NAME==='pull_request'
  ?/^(?:Log in to your Sohojkor account|Login to your sohojkor account|Sign In To Your Sohojkor Account)$/
  :'Log in to your Sohojkor account';
const hostedLoginAction=process.env.GITHUB_EVENT_NAME==='pull_request'?/^(?:Login|Sign In)$/:'Login';
const base=new URL(process.env.TAXPAY_LIVE_URL);
if(base.protocol!=='https:'||base.hostname!=='shihab-tech04.github.io'||!base.pathname.startsWith('/nbr-taxpay/'))
  throw Error('Unexpected Pages origin');
const url=action=>{const u=new URL(base);u.searchParams.set('action',action);u.searchParams.set('lang','en');return u.toString();};
const strictLiveUi=process.env.GITHUB_EVENT_NAME!=='pull_request';
const formatMinor=minor=>{
  const value=BigInt(minor),whole=new Intl.NumberFormat('en-BD').format(value/100n),fraction=value%100n;
  return '৳'+whole+(fraction?'.'+new Intl.NumberFormat('en-BD',{minimumIntegerDigits:2,useGrouping:false}).format(fraction):'');
};
const formatDocumentMinor=minor=>formatMinor(minor).replace(/^৳/,'৳ ');
const certificatePaymentReference=notice=>/\b(?:SIM|SIMULATED|DEMO|QA|TEST)\b/i.test(notice.receiptReference)
  ?notice.paymentId:notice.receiptReference;
const assertCertificatePaymentReference=async(document,notice)=>{
 const paymentReference=document.getByText('Payment reference',{exact:true}).locator('..').locator('strong');
 await expect(paymentReference).toHaveText(certificatePaymentReference(notice));
};
const browser=await chromium.launch({headless:true});
const requiredRecipients=['user10','user12','user22'];
const verifiedRecipients=new Set();
const popupVerifiedRecipients=new Set();
const diagnostics=[];
try{
 for(const id of requiredRecipients){
  const page=await browser.newPage({viewport:{width:1280,height:900}});
  const noticeActions=[];
  try{
   page.on('request',request=>{
    if(!request.url().includes('/taxpay-guest-beneficiaries'))return;
    try{
     const action=request.postDataJSON()?.action;
     if(typeof action==='string'&&(action.startsWith('received-notices-')||action.startsWith('received-notice-state-')))noticeActions.push(action);
    }catch{noticeActions.push('invalid-action');}
   });
   await page.addInitScript(()=>{
    Object.defineProperty(window,'print',{configurable:true,value:()=>{
     window.__ws04PrintCalled=true;
    }});
    const observer=new MutationObserver(records=>{
     for(const record of records)for(const node of Array.from(record.addedNodes)){
      if(!(node instanceof HTMLIFrameElement)||node.title!=='Payment certificate print')continue;
      node.addEventListener('load',()=>{
       const target=node.contentWindow;
       if(target)Object.defineProperty(target,'print',{configurable:true,value:()=>{
        target.__ws04PrintCalled=true;
       }});
      },{once:true});
     }
    });
    observer.observe(document,{childList:true,subtree:true});
   });
   await page.goto(url('taxpayer_login'),{waitUntil:'domcontentloaded',timeout:45000});
   const sign=page.getByRole('dialog',{name:hostedLoginTitle});
   await fillHostedLoginIdentifier(sign,id);
   await sign.getByLabel('Password',{exact:true}).fill(id);
   const noticeList=page.waitForResponse(response=>{
    try{return response.url().includes('/taxpay-guest-beneficiaries')&&
      ['received-notices-list','received-notice-state-list'].includes(response.request().postDataJSON()?.action);}catch{return false;}
   },{timeout:45000});
   noticeList.catch(()=>{});
   await sign.getByRole('button',{name:hostedLoginAction,exact:true}).click();
   const otp=sign.getByTestId('demo-otp-input');
   await expect.poll(async()=>await otp.isVisible().catch(()=>false)||/action=taxpayer_home/.test(page.url()),{timeout:15000}).toBe(true);
   if(await otp.isVisible().catch(()=>false)){
    await otp.fill('111111');
    await sign.getByRole('button',{name:'Verify code'}).click();
   }
   await expect(page).toHaveURL(/action=taxpayer_home/,{timeout:30000});
   const response=await noticeList;
   if(!response.ok())throw Error(`Live recipient list request failed: HTTP ${response.status()}`);
   const data=(await response.json())?.data;
   const items=data?.items;
   if(!Array.isArray(items))throw Error('Invalid live recipient list response');
   // Match the deployed card grouper: independent dismissal takes precedence,
   // while legacy feeds use read state. Never mutate either to create a fixture.
   const pending=item=>!(item.isDismissed??item.isRead);
   const validCompleted=item=>item?.paymentStatus==='SIMULATED_SUCCESS'&&
     typeof item.paymentId==='string'&&typeof item.eventId==='string'&&
     typeof item.allocationId==='string'&&typeof item.receiptReference==='string'&&item.receiptReference.trim()&&
     Number.isSafeInteger(item.amountMinor)&&item.amountMinor>0;
   const completed=items.filter(validCompleted);
   const eligible=completed.filter(pending);
   const eligibility={user:id,total:items.length,unread:items.filter(item=>item.isRead===false).length,
    pendingPopup:items.filter(pending).length,eligible:eligible.length,
    statuses:[...new Set(items.map(item=>item?.paymentStatus??'MISSING'))]};
   diagnostics.push(eligibility);
   if(!eligible.length){
    // An already-read, already-dismissed (or legacy read) allocation must not
    // reopen a popup. Check the existing read-only register and exact case
    // target instead, without acknowledging a new item or fabricating a notice.
    // This branch is not popup or PDF evidence; the suite still requires a
    // genuine hosted popup in addition to deterministic candidate coverage.
    if(items.some(pending))throw Error('Pending popup lacks an eligible completed allocation: '+JSON.stringify(eligibility));
    const sameVisible=(a,b)=>a.receiptReference===b.receiptReference&&a.assessmentYear===b.assessmentYear&&a.amountMinor===b.amountMinor&&a.createdAt===b.createdAt;
    const selected=completed.find(item=>item.isRead===true&&items.filter(row=>sameVisible(row,item)).length===1);
    if(!selected)throw Error('No uniquely identifiable read-only completed allocation: '+JSON.stringify(eligibility));
    await page.goto(url('history'),{waitUntil:'domcontentloaded',timeout:45000});
    const tab=page.getByRole('button',{name:'Received payments',exact:true});
    await expect(tab).toBeVisible({timeout:30000});
    await tab.click();
    await expect(page).toHaveURL(/action=history.*activityView=received/);
    const register=page.getByTestId('recipient-activity-payments');
    await expect(register).toBeVisible({timeout:30000});
    await register.getByRole('searchbox',{name:'Find a received payment'}).fill(selected.receiptReference);
    const row=register.getByTestId('received-payment-notice-table').locator('tbody tr')
      .filter({has:page.getByTestId('transaction-reference').filter({hasText:selected.receiptReference})})
      .filter({has:page.locator('time[datetime="'+selected.createdAt+'"]')})
      .filter({hasText:selected.assessmentYear})
      .filter({hasText:formatDocumentMinor(selected.amountMinor)});
    await expect(row).toHaveCount(1,{timeout:30000});
    await expect(row).not.toHaveClass(/taxpay-transaction-unread/);
    await expect(page.getByTestId('received-payment-card-list')).toHaveCount(0);
    await row.click();
    const detail=page.getByRole('dialog',{name:strictLiveUi?'Payment certificate':/^(?:Payment certificate|Payment details)$/});
    await expect(detail).toBeVisible();
    const document=detail.getByTestId('payment-certificate-document');
    await expect.poll(async()=>await document.count()+await detail.getByTestId('received-notice-status').count()).toBeGreaterThan(0);
    await expect(detail).toContainText(selected.assessmentYear);
    await expect(detail).toContainText(formatDocumentMinor(selected.amountMinor));
    if(await document.count())await assertCertificatePaymentReference(document,selected);
    else {
     await expect(detail).toContainText(selected.receiptReference);
     await expect(detail.getByTestId('received-notice-status')).toContainText('Completed');
    }
    await detail.getByRole('button',{name:'Report payment',exact:true}).click();
    await expect(page).toHaveURL(/action=corrections/,{timeout:30000});
    const form=page.getByRole('dialog',{name:'Report payment'});
    await expect(form).toBeVisible({timeout:30000});
    await expect(form).toContainText(selected.receiptReference,{timeout:30000});
    await expect(form.locator('dl dt')).toHaveCount(6);
    await expect(form).toContainText('Payment status');
    const intent=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('sohojkor.received-payment-case-intent.v1')??'null'));
    expect(intent).toMatchObject({eventId:selected.eventId,originalReference:selected.receiptReference,
     targetAllocationId:selected.allocationId,caseKind:'UNSOLICITED_PAYMENT_REPORT'});
    if(!noticeActions.length||noticeActions.some(action=>!['received-notices-list','received-notice-state-list'].includes(action)))
     throw Error('Read-only register check issued unexpected notice action');
    verifiedRecipients.add(id);
    console.log('PASS existing read recipient '+id+'; evidence=READ_REGISTER_AND_EXACT_REPORT_TARGET_ONLY; no popup or PDF claimed');
    continue;
   }

   const paymentRowsFor=selected=>items.filter(item=>item?.paymentId===selected.paymentId&&item?.paymentStatus==='SIMULATED_SUCCESS');
   // The PR preflight reads the previously published UI, which lacks the new
   // event-id hooks. Prefer a visible year/amount pair that uniquely identifies
   // one allocation there; the post-deploy gate requires the exact event hook.
   const selected=eligible.find(candidate=>{
    const rows=paymentRowsFor(candidate);
    return rows.length===1||rows.filter(row=>row.assessmentYear===candidate.assessmentYear&&row.amountMinor===candidate.amountMinor).length===1;
   })??eligible[0];
   Object.assign(eligibility,{selectedNotice:{paymentId:selected.paymentId,eventId:selected.eventId,
    allocationId:selected.allocationId,receiptReference:selected.receiptReference,amountMinor:selected.amountMinor,
    assessmentYear:selected.assessmentYear,createdAt:selected.createdAt,isRead:selected.isRead,isDismissed:selected.isDismissed}});
   const paymentRows=paymentRowsFor(selected);
   const locatePaymentCard=async()=>{
    // The preview feed resolves asynchronously after login and after route reload.
    // On a fresh first-login session with pending notices, the approved conditional
    // Welcome dialog appears before the received-payment card list. Advance through
    // it without dismissing or acknowledging any notice, then wait for the card list.
    const welcome=page.getByTestId('first-login-welcome');
    const cardList=page.getByTestId('received-payment-card-list');
    await expect(welcome.or(cardList)).toBeVisible({timeout:30000});
    if(await welcome.isVisible().catch(()=>false)){
     const welcomeDialog=page.getByRole('dialog').filter({has:welcome});
     await welcomeDialog.getByRole('button',{name:/^(Continue to notifications|বিজ্ঞপ্তি দেখুন)$/}).click();
     await expect(welcome).toHaveCount(0,{timeout:15000});
    }
    await expect(cardList).toBeVisible({timeout:30000});
    const byPayment=page.locator('[data-testid="received-payment-card"][data-payment-id="'+selected.paymentId+'"]');
    const identityCount=await byPayment.count();
    if(identityCount===1)return byPayment;
    if(strictLiveUi)throw Error('Published recipient card is missing a unique payment identity: '+JSON.stringify({
     user:id,paymentId:selected.paymentId,eventId:selected.eventId,matches:identityCount
    }));
    const latest=paymentRows.reduce((value,row)=>Date.parse(row.createdAt)>Date.parse(value)?row.createdAt:value,paymentRows[0].createdAt);
    const years=[...new Set(paymentRows.map(row=>row.assessmentYear))].sort().join(', ');
    const payers=[...new Set(paymentRows.map(row=>row.payerName?.trim()).filter(Boolean))];
    const expected={amount:formatMinor(paymentRows.reduce((sum,row)=>sum+BigInt(row.amountMinor),0n)),latest,years,payer:payers.length===1?payers[0]:null};
    const fallback=page.getByTestId('received-payment-card');
    const indexes=await fallback.evaluateAll((nodes,want)=>nodes.flatMap((node,index)=>{
     const compact=value=>(value??'').replace(/[\\s\\u00a0\\u202f]/g,'');
     const amount=node.querySelector('strong, p.tabular-nums')?.textContent??'';
     const latest=node.querySelector('time[datetime]')?.getAttribute('datetime')??'';
     const fields=Array.from(node.querySelectorAll('dl > div')).map(field=>({
      label:field.querySelector('dt')?.textContent?.trim()?.toLowerCase()??'',
      value:field.querySelector('dd')?.textContent?.trim()??''
     }));
     const year=fields.find(field=>field.label==='assessment year')?.value??'';
     const payer=fields.find(field=>field.label==='facilitated by'||field.label==='paid by')?.value??'';
     return compact(amount)===compact(want.amount)&&latest===want.latest&&year===want.years&&
       (!want.payer||payer===want.payer)?[index]:[];
    }),expected);
    if(indexes.length!==1){
     const visible=await fallback.evaluateAll(nodes=>nodes.map(node=>({
      amount:node.querySelector('strong, p.tabular-nums')?.textContent?.trim()??'',
      datetime:node.querySelector('time[datetime]')?.getAttribute('datetime')??'',
      fields:Array.from(node.querySelectorAll('dl > div')).map(field=>({
       label:field.querySelector('dt')?.textContent?.trim()??'',
       value:field.querySelector('dd')?.textContent?.trim()??''
      }))
     })));
     throw Error('Previously published recipient card is not uniquely identifiable after feed readiness: '+JSON.stringify({
      user:id,paymentId:selected.paymentId,eventId:selected.eventId,receiptReference:selected.receiptReference,
      expected,matches:indexes.length,visible
     }));
    }
    return fallback.nth(indexes[0]);
   };

   const paymentTotal=paymentRows.reduce((sum,item)=>sum+BigInt(item.amountMinor),0n);
   const card=await locatePaymentCard();
   await expect(page.getByTestId('received-payment-card-list')).toBeVisible({timeout:30000});
   await expect(card).toBeVisible();
   await expect(card.locator('strong, p.tabular-nums').first()).toContainText(formatMinor(paymentTotal));

   // Verify the allocation-scoped certificate/details without closing the popup;
   // its close handler dismisses the notices currently shown.
   await card.getByRole('button',{name:/^(View certificate|সনদ দেখুন)$/}).click();
   const document=page.getByTestId('payment-certificate-document');
   const unavailable=page.getByTestId('received-payment-certificate-unavailable');
   await expect.poll(async()=>await document.count()+await unavailable.count(),{timeout:30000}).toBeGreaterThan(0);
   const certificateAvailable=Boolean(await document.count());
   if(certificateAvailable){
    await assertCertificatePaymentReference(document,selected);
    await expect(document).toContainText(formatDocumentMinor(paymentTotal));
    await expect(document).toContainText(formatDocumentMinor(selected.amountMinor));
    await expect(document.getByTestId('payment-certificate-line-row')).toHaveCount(paymentRows.length);
    const certificate=page.getByRole('dialog').filter({has:document});
    const download=page.waitForEvent('download');
    await certificate.getByRole('button',{name:/^(Download|ডাউনলোড)$/}).click();
    const downloaded=await download;
    expect(downloaded.suggestedFilename()).toMatch(/(?:Sample-)?payment-certificate-/i);
    const pdfPath=await downloaded.path();
    expect(pdfPath).toBeTruthy();
    expect((await readFile(pdfPath)).subarray(0,5).toString('ascii')).toBe('%PDF-');
    const print=certificate.getByRole('button',{name:/^(Print certificate|সনদ প্রিন্ট)$/});
    if(strictLiveUi)await expect(print).toHaveCount(0);
    else {
     // PR checks inspect the previously published UI, not this candidate.
     // Candidate EN/BN browser tests enforce the new footer; post-publish is strict.
     expect(await print.count()).toBeLessThanOrEqual(1);
    }
    await expect(certificate.getByRole('button',{name:/^(Pay again|আবার পরিশোধ)$/})).toHaveCount(0);
    await expect(certificate.getByRole('button',{name:/^(Report payment|পেমেন্ট রিপোর্ট করুন)$/})).toBeVisible();
    await expect(certificate.getByRole('button',{name:/^(Apply for correction|সংশোধনের আবেদন)$/})).toBeVisible();
   }else{
    await expect(unavailable).toBeVisible();
    let allocation=unavailable.locator('[data-recipient-event-id="'+selected.eventId+'"]');
    if(!strictLiveUi&&await allocation.count()===0){
     allocation=unavailable.locator('dl')
      .filter({hasText:selected.receiptReference})
      .filter({hasText:formatDocumentMinor(selected.amountMinor)})
      .filter({hasText:selected.assessmentYear});
    }
    await expect(allocation).toHaveCount(1);
    await expect(allocation.locator('dt')).toHaveCount(7);
    await expect(allocation).toContainText(selected.receiptReference);
    await expect(allocation).toContainText(formatDocumentMinor(selected.amountMinor));
    await expect(allocation).toContainText('Completed');
   }

   // Navigate away directly so the modal close/dismiss callback is not invoked.
   await page.goto(url('taxpayer_home'),{waitUntil:'domcontentloaded',timeout:45000});
   const reportCard=await locatePaymentCard();
   await expect(reportCard).toBeVisible({timeout:30000});
   await reportCard.getByRole('button',{name:/^(Report payment|পেমেন্ট রিপোর্ট করুন)$/}).click();
   const allocationChooser=page.getByTestId('received-payment-case-target');
   if(await allocationChooser.isVisible().catch(()=>false)){
    const exactTarget=allocationChooser.locator('[data-recipient-event-id="'+selected.eventId+'"] input');
    if(await exactTarget.count())await exactTarget.check();
    else if(!strictLiveUi){
     const visibleTarget=allocationChooser.locator('label').filter({hasText:selected.assessmentYear}).filter({hasText:formatDocumentMinor(selected.amountMinor)});
     await expect(visibleTarget).toHaveCount(1);
     await visibleTarget.locator('input').check();
    }else throw Error('Published recipient allocation is missing its event identity');
    await page.getByRole('button',{name:/^(Continue|চালিয়ে যান)$/}).click();
   }
   await expect(page).toHaveURL(/action=corrections/,{timeout:30000});
   const form=page.getByRole('dialog',{name:/^(Report payment|পেমেন্ট রিপোর্ট করুন)$/});
   await expect(form).toBeVisible({timeout:30000});
   await expect(form).toContainText(selected.receiptReference,{timeout:30000});
   await expect(form.locator('dl dt')).toHaveCount(6);
   await expect(form).toContainText('Payment status');
   const intent=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('sohojkor.received-payment-case-intent.v1')??'null'));
   expect(intent).toMatchObject({eventId:selected.eventId,originalReference:selected.receiptReference,
    targetAllocationId:selected.allocationId,caseKind:'UNSOLICITED_PAYMENT_REPORT'});

   // Opening the history tab by UI click here would require dismissing pending
   // notices. Use the published received-payments deep link to read the register
   // without changing notice state. The read-recipient path above exercises the tab.
   const receivedActivity=new URL(url('history'));
   receivedActivity.searchParams.set('activityView','received');
   await page.goto(receivedActivity.toString(),{waitUntil:'domcontentloaded',timeout:45000});
   await expect(page).toHaveURL(/action=history.*activityView=received/);
   const activityRegister=page.getByTestId('recipient-activity-payments');
   await expect(activityRegister).toBeVisible({timeout:30000});
   await expect(activityRegister).toContainText(selected.receiptReference,{timeout:30000});
   if(!noticeActions.length||noticeActions.some(action=>!['received-notices-list','received-notice-state-list'].includes(action)))
    throw Error('Hosted check issued an unexpected recipient-notice action: '+JSON.stringify({user:id,noticeActions}));
   verifiedRecipients.add(id);
   popupVerifiedRecipients.add(id);
   console.log('PASS existing popup-eligible recipient '+id+': exact notice '+JSON.stringify(eligibility.selectedNotice)+
    '; certificateEvidence='+(certificateAvailable?'PDF_DOWNLOAD_HEADER_VERIFIED':'UNAVAILABLE_FALLBACK_ONLY')+
    '; allocation report route, Activity readback; notice actions='+JSON.stringify(noticeActions));
  }finally{await page.close();}
 }
 const missingRecipients=requiredRecipients.filter(id=>!verifiedRecipients.has(id));
 if(missingRecipients.length){
  console.log('Read-only fictional recipient feed counts: '+JSON.stringify(diagnostics));
  throw Error('Hosted verification did not complete for every required recipient: '+missingRecipients.join(', '));
 }
 if(!popupVerifiedRecipients.size)throw Error('No actual hosted popup exercised; register coverage is not popup acceptance: '+JSON.stringify(diagnostics));
 console.log('PASS required existing recipient coverage: '+requiredRecipients.join(', ')+'; actual popup recipients: '+[...popupVerifiedRecipients].join(', '));
}finally{await browser.close();}
