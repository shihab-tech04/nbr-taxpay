import {expect,test} from '@playwright/test';
const backend='https://nbr-taxpay-test.invalid';
const owner={id:'00000000-0000-4000-8000-000000000202',aud:'authenticated',role:'authenticated',email:'fixture-owner@example.invalid',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};
const paymentId='00000000-0000-4000-8000-000000000501';
const timestamp='2026-08-01T08:00:00Z';
const fixture={paymentId,eventId:paymentId+':allocation:1',receiptReference:'FIXTURE-STATE',assessmentYear:'2026-27',amountMinor:28000,
 createdAt:timestamp,recipientTin:null,recordState:'RECORDED_NOT_CONFIRMED_TAX_CREDIT',allocationId:'fixture-state',headId:'121',
 serviceCode:'ADVANCE_TAX',payerName:'Recorded payer',paymentStatus:'SIMULATED_SUCCESS'};
test('independent popup dismissal leaves register unread after reload',async({page})=>{
 test.skip(process.env.VITE_RECEIVED_NOTICE_STATE_ENABLED!=='true','Requires independent state rollout flag');
 const expiresAt=Math.floor(Date.now()/1000)+3600;
 const claims=Buffer.from(JSON.stringify({sub:owner.id,aud:'authenticated',exp:expiresAt})).toString('base64url');
 await page.addInitScript(({user,token,expiresAt})=>{
   localStorage.setItem('sb-nbr-taxpay-test-auth-token',JSON.stringify({access_token:token,refresh_token:'fixture-refresh',expires_at:expiresAt,user}));
 },{user:owner,token:'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.'+claims+'.fixture',expiresAt});
 let dismissed=false;let listCalls=0;let dismissCalls=0;let legacyAcks=0;
 await page.route(backend+'/**',async route=>{
   const request=route.request();
   const path=new URL(request.url()).pathname;
   const respond=(json:unknown)=>route.fulfill({json,headers:{'access-control-allow-origin':'*','access-control-allow-headers':'authorization, apikey, content-type, prefer, x-client-info','access-control-allow-methods':'GET, POST, OPTIONS'}});
   if(request.method()==='OPTIONS')return respond({});
   if(path==='/auth/v1/user')return respond(owner);
   const state={...fixture,isRead:false,acknowledgedAt:null,isDismissed:dismissed,dismissedAt:dismissed?timestamp:null};
   if(path.endsWith('/taxpay_account_received_notice_state')){
     const body=request.postDataJSON();
     if(body.p_action==='dismiss'){expect(body.p_event_id).toBe(fixture.eventId);dismissed=true;dismissCalls++;return respond({...state,isDismissed:true,dismissedAt:timestamp});}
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
 await page.getByRole('dialog').filter({has:popup}).getByRole('button',{name:'Close modal',exact:true}).click();
 await expect(popup).toHaveCount(0);
 expect(dismissCalls).toBe(1);
 expect(legacyAcks).toBe(0);
 const previous=listCalls;
 await page.reload();
 await expect.poll(()=>listCalls).toBeGreaterThan(previous);
 await expect(popup).toHaveCount(0);
 expect(legacyAcks).toBe(0);
});
