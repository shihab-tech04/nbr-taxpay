import {expect,test} from '@playwright/test';
const backend='https://nbr-taxpay-test.invalid';
const owner={id:'00000000-0000-4000-8000-000000000202',aud:'authenticated',role:'authenticated',email:'fixture-owner@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};
const paymentId='00000000-0000-4000-8000-000000000501';
const timestamp='2026-08-01T08:00:00Z';
const allocationFixture={paymentId,eventId:paymentId+':allocation:1',receiptReference:'FIXTURE-STATE',assessmentYear:'2026-27',amountMinor:28000,
 createdAt:timestamp,recipientTin:null,recordState:'RECORDED_NOT_CONFIRMED_TAX_CREDIT',allocationId:'fixture-state',headId:'121',
 serviceCode:'ADVANCE_TAX',payerName:'Recorded payer',paymentStatus:'SIMULATED_SUCCESS'};
for(const mode of ['allocation','return'] as const){
test('independent popup dismissal leaves register unread after reload ('+mode+')',async({page})=>{
 const fixture=mode==='return'?{...allocationFixture,eventId:paymentId+':legacy:1',allocationId:null,headId:'125',serviceCode:'TAX_WITH_RETURN'}:allocationFixture;
 test.skip(process.env.VITE_RECEIVED_NOTICE_STATE_ENABLED!=='true','Requires independent state rollout flag');
 const expiresAt=Math.floor(Date.now()/1000)+3600;
 const claims=Buffer.from(JSON.stringify({sub:owner.id,aud:'authenticated',exp:expiresAt})).toString('base64url');
 await page.addInitScript(({user,token,expiresAt})=>{
   localStorage.setItem('sb-nbr-taxpay-test-auth-token',JSON.stringify({access_token:token,refresh_token:'fixture-refresh',expires_at:expiresAt,user}));
 },{user:owner,token:'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.'+claims+'.fixture',expiresAt});
 let dismissed=false;let read=false;let readCalls=0;let unreadCalls=0;let listCalls=0;let dismissCalls=0;let legacyAcks=0;const certificateTargets:(string|null)[]=[];
 await page.route(backend+'/**',async route=>{
   const request=route.request();
   const path=new URL(request.url()).pathname;
   const respond=(json:unknown)=>route.fulfill({json,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'authorization, apikey, content-type, prefer, x-client-info','access-control-allow-methods':'GET, POST, OPTIONS'}});
   if(request.method()==='OPTIONS')return respond({});
   if(path==='/auth/v1/user')return respond(owner);
   const state={...fixture,isRead:read,acknowledgedAt:read?timestamp:null,isDismissed:dismissed,dismissedAt:dismissed?timestamp:null};
   if(path.endsWith('/taxpay_account_received_payment_certificate')){
     const body=request.postDataJSON();
     const expectedEvent=fixture.eventId;
     expect(body).toEqual({p_payment_id:fixture.paymentId,...(expectedEvent?{p_event_id:expectedEvent}:{})});
     certificateTargets.push(expectedEvent);
     const legacy=mode==='return';
     const head=legacy?{headId:125,headNameEn:'Tax with Return',headNameBn:'রিটার্নের সাথে কর',economicCode:'111'}:
       {headId:121,headNameEn:'Advance Tax',headNameBn:'অগ্রিম কর',economicCode:'64'};
     return respond({id:paymentId,paymentTransactionId:paymentId,challanNo:fixture.receiptReference,tokenNumber:'',
       paymentCategory:legacy?'TAX_WITH_RETURN':'OTHER_TAX_PAYMENT',assessmentYear:fixture.assessmentYear,payerName:fixture.payerName,payerTin:'',
       taxpayerName:'Verified recipient fixture',taxpayerTin:'111111111111',isRepresentativePayment:true,
       taxZone:'',taxCircle:'',isWithholding:false,
       items:[{...head,taxAmount:280,penaltyAmount:0,surchargeAmount:0,interestAmount:0,totalAmount:280}],
       ...(legacy?{}:{allocationItems:[{allocationId:fixture.allocationId,taxpayerName:'Verified recipient fixture',
         taxpayerTin:'111111111111',paymentServiceEn:head.headNameEn,paymentServiceBn:head.headNameBn,
         assessmentYear:fixture.assessmentYear,amountMinor:fixture.amountMinor,economicCode:head.economicCode}]}),
       totalAmount:280,paymentMethod:'BKASH',gatewayTransactionId:paymentId,treasuryStatus:'GATEWAY_SUCCESS',
       taxCreditStatus:'PENDING_RECONCILIATION',createdAt:timestamp,completedAt:timestamp,isSimulatedDemo:true});
   }
   if(path.endsWith('/taxpay_account_received_notice_state')){
     const body=request.postDataJSON();
     if(body.p_action==='dismiss'){expect(body.p_event_id).toBe(fixture.eventId);dismissed=true;dismissCalls++;return respond({...state,isDismissed:true,dismissedAt:timestamp});}
     if(body.p_action==='mark-read'||body.p_action==='mark-unread'){
       expect(body.p_event_id).toBe(fixture.eventId);
       read=body.p_action==='mark-read';if(read)readCalls++;else unreadCalls++;
       return respond({...state,isRead:read,acknowledgedAt:read?timestamp:null});
     }
     expect(body.p_action).toBe('list');listCalls++;return respond({items:[state],total:1,offset:body.p_offset,limit:body.p_limit,hasMore:false});
   }
   if(path.endsWith('/taxpay_account_received_payment_notices')){
     const body=request.postDataJSON();
     if(body.p_action==='ack'){legacyAcks++;return respond({eventId:fixture.eventId,isRead:true,acknowledgedAt:timestamp});}
     return respond({items:[{...fixture,isRead:false,acknowledgedAt:null}],total:1,offset:body.p_offset,limit:body.p_limit,hasMore:false});
   }
   return respond([]);
 });
 await page.goto('/?action=history&lang=en');
 const popup=page.getByTestId('received-payment-card-list');
 await expect(popup).toBeVisible();
 {
   await popup.getByRole('button',{name:'View certificate',exact:true}).click();
   const document=page.getByTestId('payment-certificate-document');
   await expect(document).toBeVisible();
   await expect(document).toContainText('Verified recipient fixture');
   await expect(document).toContainText(fixture.receiptReference);
   await expect(document.getByTestId('payment-certificate-line-row')).toHaveCount(1);
   await expect(document.getByTestId('payment-certificate-total')).toHaveText('৳ 280');
   expect(certificateTargets).toEqual([fixture.eventId]);
   await page.getByRole('dialog').filter({has:document}).getByRole('button',{name:'Back',exact:true}).click();
   await expect(popup).toBeVisible();
   expect(dismissCalls).toBe(0);
 }
 await page.getByRole('dialog').filter({has:popup}).getByRole('button',{name:'Close modal',exact:true}).click();
 await expect(popup).toHaveCount(0);
 expect(dismissCalls).toBe(1);
 expect(legacyAcks).toBe(0);
 const previous=listCalls;
 await page.reload();
 await expect.poll(()=>listCalls).toBeGreaterThan(previous);
 await expect(popup).toHaveCount(0);
 expect(read).toBe(false);
 await page.getByRole('button',{name:'Received payments',exact:true}).click();
 const register=page.getByTestId('recipient-activity-payments');
 const row=register.locator('tbody tr[data-clickable-row="true"], li.taxpay-mobile-table-card[role="button"]').filter({visible:true}).first();
 await expect(row).toBeVisible();
 expect(readCalls).toBe(0);
 await row.click();
 const detail=page.getByRole('dialog',{name:'Payment certificate',exact:true});
 const document=detail.getByTestId('payment-certificate-document');
 await expect(document).toBeVisible();
 await expect(document).toContainText('Verified recipient fixture');
 await expect(document).toContainText(fixture.receiptReference);
 await expect(document.getByTestId('payment-certificate-total')).toHaveText('৳ 280');
 await expect(document.getByTestId('payment-certificate-line-row')).toHaveCount(1);
 expect(certificateTargets).toEqual([fixture.eventId,fixture.eventId]);
 const markUnread=detail.getByRole('button',{name:'Mark as unread',exact:true});
 await expect(markUnread).toBeEnabled();
 expect(readCalls).toBe(1);
 await markUnread.click();
 await expect(detail.getByRole('button',{name:'Mark as read',exact:true})).toBeEnabled();
 expect(unreadCalls).toBe(1);
 expect(read).toBe(false);
 expect(dismissed).toBe(true);
 await detail.getByRole('button',{name:'Close modal',exact:true}).click();
 const beforeReload=listCalls;
 await page.reload();
 await expect.poll(()=>listCalls).toBeGreaterThan(beforeReload);
 await expect(register).toBeVisible();
 await expect(popup).toHaveCount(0);
 expect(read).toBe(false);
 expect(dismissCalls).toBe(1);
 expect(legacyAcks).toBe(0);
});
}
