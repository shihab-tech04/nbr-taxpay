import { testLoginTin } from '../testLoginTin';
import {expect,test,type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {DEMO_USERS} from '../../src/data/demoUsers';
import {demoTaxpayerFixtureForTin} from '../../src/data/demoTaxpayerCatalogue';
import {assertGiftSamplePdf,assertGiftSamplePrint} from './giftTaxSampleDocumentChecks';

const GIFT_ID='10000000-0000-4000-8000-000000000901';
// Isolated HTTP fixture for the approved capability-bound fictional account login.
// The invalid host is configured only for the connected CI command. Neither
// sessionStorage nor application authorization is stubbed.
const GIFT_FIXTURE_ORIGIN='https://gift-tax-test.invalid';
const GIFT_CAPABILITY='G'.repeat(43);
const GIFT_SESSION='00000000-0000-4000-8000-000000009001';
async function mockGiftSql(page:Page,language:'en'|'bn',contactMode:boolean|'partial'=false,guest=false){
 const verifiedContact=contactMode===true;
 const hasRegistration=contactMode===true||contactMode==='partial';
 const calls:Record<string,any>[]=[];
 let loggedIn=false,readbacks=0,savedLanguage=language,guestSession:string|undefined;
 const headers={'access-control-allow-origin':'*','access-control-allow-methods':'GET,POST,OPTIONS','access-control-allow-headers':'*'};
 const settings=()=>({language:savedLanguage,selectedListId:null,paymentSessionId:GIFT_SESSION});
 await page.route('**/*.supabase.co/**',route=>route.abort());
 await page.route(GIFT_FIXTURE_ORIGIN+'/**',route=>route.abort());
 await page.route(GIFT_FIXTURE_ORIGIN+'/auth/v1/**',route=>route.fulfill({
   status:401,headers,json:{message:'No verified Auth session'},
 }));
 await page.route(GIFT_FIXTURE_ORIGIN+'/functions/v1/taxpay-guest-beneficiaries',async route=>{
   const req=route.request();
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   const body=req.postDataJSON();
   if(body.action==='demo-login'){
     if(body.userId!=='user1'||body.password!=='user1')return route.fulfill({status:401,headers,json:{success:false,code:'INVALID_DEMO_LOGIN'}});
     loggedIn=true;
     return route.fulfill({status:200,headers,json:{success:true,data:{profileId:'user1',capability:GIFT_CAPABILITY,...settings()}}});
   }
   if(!loggedIn||req.headers()['x-taxpay-guest-capability']!==GIFT_CAPABILITY)
     return route.fulfill({status:403,headers,json:{success:false,code:'SESSION_NOT_AUTHORIZED'}});
   let data:unknown;
   if(body.action==='demo-settings'){
     if(body.key==='language'&&(body.value==='en'||body.value==='bn'))savedLanguage=body.value;
     data=settings();
   }else if(body.action==='demo-registration'){
     if(body.profileId!=='user1')return route.fulfill({status:403,headers,json:{success:false,code:'SESSION_NOT_AUTHORIZED'}});
     // Isolated, capability-scoped fixture: either no registration, identity-only partial registration, or full contacts.
     data=hasRegistration?{accountId:'user1',tin:'111111111111',revision:1,updatedAt:'2026-11-24T06:00:00Z',profile:{
       source:'REVIEWED_CERTIFICATE',sourceUpdatedAt:'2026-11-24T06:00:00Z',tin:'111111111111',
       taxpayerName:language==='bn'?DEMO_USERS.user1.nameBn:DEMO_USERS.user1.nameEn,
       mobileNumber:verifiedContact?'01712345678':null,emailAddress:verifiedContact?'owner@example.test':null,
       taxpayerStatus:null,tinType:null,tinSubtype:null,registeredOn:null,userType:null,localTaxpayer:null,
       previousTin:null,taxesCircle:null,taxesZone:null,taxesRange:null,district:null,country:null,
       registeredAddress:null,currentAddress:null,certificateIssuedOn:null,certificateLastUpdatedOn:null,
       issuingOfficer:null,taxOfficeAddress:null,taxOfficePhone:null,lastLoginAt:null
     }}:null;
   }else if(['lists','people','payment-draft-list'].includes(body.action))data=[];
   else if(body.action==='open')data={active:true};
   else return route.fulfill({status:404,headers,json:{success:false,code:'NOT_FOUND'}});
   return route.fulfill({status:200,headers,json:{success:true,data}});
 });
 await page.route(GIFT_FIXTURE_ORIGIN+'/functions/v1/demo-story1-taxpay/**',async route=>{
   const req=route.request(),url=new URL(req.url());
   if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
   const reject=()=>route.fulfill({status:403,headers,json:{success:false,error:'SESSION_NOT_AUTHORIZED'}});
   if(guest?Boolean(req.headers()['x-taxpay-guest-capability']):!loggedIn||req.headers()['x-taxpay-guest-capability']!==GIFT_CAPABILITY)return reject();
   if(req.method()==='POST'&&url.pathname.endsWith('/payments')){
     const input=req.postDataJSON();
     if(guest&&!guestSession&&typeof input.sessionId==='string'&&/^[0-9a-f-]{36}$/i.test(input.sessionId)&&input.sessionId!==GIFT_SESSION)guestSession=input.sessionId;
     if((guest?(!guestSession||input.sessionId!==guestSession||'payerId' in input.details):input.sessionId!==GIFT_SESSION||input.details?.payerId!=='user1')||input.service!=='GIFT_TAX'||
       input.origin!=='TAXPAY_UI'||input.details?.sampleOnly!==true)return reject();
     if(verifiedContact&&calls.length)expect(input,'Retry must reuse the exact original simulated parent').toEqual(calls[0]);
     calls.push(input);
     if(verifiedContact&&calls.length===1)return route.fulfill({status:503,headers,json:{success:false,error:'OFFICE_SYNC_PENDING',retryable:true,requestId:GIFT_ID}});
     return route.fulfill({status:200,headers,json:{success:true,id:GIFT_ID,status:'SIMULATED_SUCCESS',mirrored:true,officeSyncStatus:'SYNCED',simulationOnly:true}});
   }
   if(req.method()!=='GET')return route.fulfill({status:405,headers});
   const expectedSession=guest?guestSession:GIFT_SESSION;
   if(url.searchParams.has('sessionId')&&url.searchParams.get('sessionId')!==expectedSession)return reject();
   if(url.pathname.endsWith('/payments/'+GIFT_ID)){
     const saved=calls.at(-1);
     if(!saved||url.searchParams.get('sessionId')!==expectedSession)return reject();
     readbacks++;
     return route.fulfill({status:200,headers,json:{success:true,simulationOnly:true,data:{id:GIFT_ID,status:'SIMULATED_SUCCESS',createdAt:'2026-11-24T06:00:00Z',data:saved}}});
   }
   return route.fulfill({status:200,headers,json:{success:true,simulationOnly:true,data:url.pathname.endsWith('/payments')?{items:[],total:0}:[]}});
 });
 return {calls,loggedIn:()=>loggedIn,readbacks:()=>readbacks};
}

/** Gift Tax uses the shared payment channel, lifecycle and receipt components;
 * all simulated records remain visibly nonfinancial and browser-local. */
for(const sample of [
  {lang:'en' as const,width:1280,height:850},
  {lang:'en' as const,width:1024,height:768},
  {lang:'bn' as const,width:375,height:812},
  {lang:'en' as const,width:1600,height:900,signedIn:true},
  {lang:'bn' as const,width:1600,height:900,signedIn:true},
  {lang:'en' as const,width:375,height:812,signedIn:true},
  {lang:'bn' as const,width:375,height:812,signedIn:true},
]) {
  test('Gift Tax shared simulated payment, sample receipt and edit recovery '+sample.lang+' '+sample.width+('signedIn' in sample?' signed in':' guest'),async({page})=>{
    test.setTimeout(90_000);
    await page.setViewportSize({width:sample.width,height:sample.height});
    const signedIn='signedIn' in sample && sample.signedIn;
    const fixture=signedIn?await mockGiftSql(page,sample.lang,'partial'):null;
    const calls=fixture?.calls??[];
    const bn=sample.lang==='bn';
    const expectedPayerName=signedIn?(bn?DEMO_USERS.user1.nameBn:DEMO_USERS.user1.nameEn):'Sample Facilitator';
    if(signedIn){
      await page.goto('/?action=taxpayer_login&lang='+sample.lang);
      const login=page.getByRole('dialog');
      await login.locator('#taxpayer-login-user-id').fill(testLoginTin('user1'));
      await login.locator('#taxpayer-login-password').fill('user1');
      await login.getByTestId('taxpayer-login-submit').click();
      await expect(page).toHaveURL(/action=taxpayer_home/);
      expect(fixture?.loggedIn()).toBe(true);
      // Assert the actual login wrote the exact server-issued session, without
      // injecting a storage key or substituting a legacy demoUser route.
      const session=await page.evaluate(()=>JSON.parse(sessionStorage.getItem('korbritto.demo-profile-session.v1')??'null'));
      expect(session).toMatchObject({profileId:'user1',capability:GIFT_CAPABILITY,paymentSessionId:GIFT_SESSION,language:sample.lang});
      expect(await page.evaluate(()=>sessionStorage.getItem('taxpay-taxpayer-preview-user'))).toBe('user1');
      await expect(page.locator('.taxpay-citizen-shell')).toHaveAttribute('lang',sample.lang);
      if(sample.width>=1600){
        const rail=page.getByRole('complementary',{name:bn?'করদাতা ডেস্কটপ নেভিগেশন':'Taxpayer desktop navigation'});
        await rail.getByRole('button',{name:bn?'লেনদেন':'Activity',exact:true}).click();
        await rail.getByRole('button',{name:bn?'কর পরিশোধের মেনু':'Pay Tax menu'}).click();
      }else await page.getByRole('button',{name:bn?'কর পরিশোধ':'Pay — select payment type'}).click();
      const menu=page.getByRole('menu',{name:bn?(sample.width>=1600?'কর পরিশোধের বিকল্প':'পরিশোধের ধরন'):'Payment options'});
      await expect(menu.getByRole('menuitem')).toHaveText(bn?['আয়কর পরিশোধ করুন','ভ্রমণ কর','দানকর']:['Pay income tax','Travel tax','Gift tax']);
      await menu.getByRole('menuitem',{name:bn?'দানকর':'Gift tax',exact:true}).click();
      await expect(menu).toHaveCount(0);
    }else{
    await page.goto('/?action=landing&lang='+sample.lang);
    await page.getByTestId('home2-root')
      .getByRole('button',{name:bn?'অন্যান্য কর':'Other Tax'}).click();
    await page.locator('.taxpay-modal[data-public-service="login"]')
      .getByRole('button',{name:bn?'ওয়াক-ইন পেমেন্ট':'Walk-in Payment'}).click();
    await page.getByTestId('other-tax-chooser')
      .getByRole('button',{name:/Gift tax|দানকর/i}).click();
    }
    const gift=page.getByRole('dialog',{name:bn?'দানকর':'Gift Tax'});
    await expect(gift.getByTestId('gift-tax-declared-role')).toHaveCount(0);
    await expect(gift.getByTestId('gift-donee-section')).toHaveCount(0);
    const donor=gift.getByTestId('gift-donor-section');
    if(signedIn){
      // A signed-in donor is selected from the linked profile on entry.
      await expect(donor.getByTestId('gift-confirmed-donor').locator('strong').first()).toHaveText(bn?'ই*** *':'U*** *');
      await expect(donor.getByTestId('gift-confirmed-donor')).toContainText('111*********');
    }else{
      await donor.locator('#gift-donor-tin').fill('111111111111');
      await donor.getByRole('button',{name:bn?/খুঁজুন:/:/Search Donor/i}).click();
      await donor.getByRole('button',{name:bn?'দাতা যোগ করুন':'Add Donor'}).click();
    }
    const donee=gift.getByTestId('gift-donee-section');
    await donee.locator('#gift-donee-tin').fill('222222222222');
    await donee.getByRole('button',{name:bn?/খুঁজুন:/:/Search Donee/i}).click();
    await donee.locator('#gift-donee-relationship').click();
    await page.getByRole('option',{name:bn?'বাবা':'Father'}).click();
    const step1Controls=donee.getByTestId('gift-tax-role-exemption');
    const step1Claim=step1Controls.getByTestId('gift-tax-claim-exemption');
    await expect(step1Controls.getByRole('radio')).toHaveCount(0);
    await expect(step1Controls.locator('#gift-tax-exemption-conditions')).toHaveCount(0);
    const info=step1Controls.getByTestId('gift-exemption-info');
    const tip=page.getByTestId('gift-exemption-tooltip');
    await info.scrollIntoViewIfNeeded();
    if(sample.width<768)await info.click();else await info.hover();
    await expect(tip).toBeVisible();
    await expect(tip).toContainText(bn?'২০,০০০':'20,000');
    expect(await tip.evaluate(el=>getComputedStyle(el).fontFamily)).toMatch(bn?/Noto Sans Bengali/:/Poppins/);
    await page.keyboard.press('Escape');
    await expect(tip).toHaveCount(0);
    await step1Claim.focus();await info.focus();await expect(tip).toBeVisible();
    await page.keyboard.press('Escape');
    await step1Claim.check();
    await expect(step1Controls.getByTestId('gift-tax-claim-status')).toBeVisible();
    await step1Claim.uncheck();
    await donee.getByRole('button',{name:bn?'গ্রহীতা যোগ করুন':'Add Donee'}).click();
    await expect(gift.getByTestId('gift-tax-identity-rail')).toHaveCount(0);
    await expect(donor.getByTestId('gift-confirmed-donor').locator('strong').first()).toHaveText(bn?'ই*** *':'U*** *');
    await expect(donor.getByTestId('gift-confirmed-donor')).toContainText('111*********');
    await expect(donee.getByTestId('gift-confirmed-donee').locator('strong').first()).toHaveText(bn?'ই*** *':'U*** *');
    await expect(donee.getByTestId('gift-confirmed-donee')).toContainText('222*********');
    const next=gift.getByRole('button',{name:bn?'দান ও করের তথ্যে এগিয়ে যান':'Continue to Gift & Tax Information'});
    await gift.getByRole('button',{name:bn?'সরান: দাতা':'Remove Donor',exact:true}).click();
    await expect(next).toBeDisabled();
    await expect(donee).toHaveCount(0);
    await gift.getByTestId('gift-tax-undo').click();
    await expect(next).toBeEnabled();
    await gift.getByRole('button',{name:bn?'সরান: গ্রহীতা':'Remove Donee',exact:true}).click();
    await expect(next).toBeDisabled();
    await gift.getByTestId('gift-tax-undo').click();
    await next.click();
    await expect(gift.getByTestId('gift-tax-role-exemption')).toHaveCount(0);
    await expect(gift.getByTestId('gift-tax-claim-exemption')).toHaveCount(0);
    await gift.locator('#gift-tax-amount').fill('2500000');
    await gift.locator('#gift-tax-date').fill('2025-01-15');
    await expect(gift.locator('#gift-tax-remarks')).toHaveCount(0);
    await expect(gift.getByTestId('gift-tax-estimate')).toContainText(bn?'২,৭২,০০০':'2,72,000');
    await gift.getByRole('button',{name:bn?'আগের দানকর স্ক্রিনে ফিরুন':'Back to previous Gift Tax screen'}).click();
    await donee.getByRole('button',{name:bn?'গ্রহীতা সম্পাদনা করুন':'Edit donee'}).click();
    await donee.getByTestId('gift-tax-claim-exemption').check();
    await donee.getByRole('button',{name:bn?'পরিবর্তন সংরক্ষণ করুন':'Save changes'}).click();
    await expect(donee.getByTestId('gift-withdraw-exemption')).toHaveCount(0);
    await next.click();
    await expect(gift.getByTestId('gift-tax-estimate')).toHaveText(bn?'৳ ০.০০':'৳ 0.00');
    await gift.getByRole('button',{name:bn?'আগের দানকর স্ক্রিনে ফিরুন':'Back to previous Gift Tax screen'}).click();
    await donee.getByRole('button',{name:bn?'গ্রহীতা সম্পাদনা করুন':'Edit donee'}).click();
    await donee.getByTestId('gift-tax-claim-exemption').uncheck();
    await donee.getByRole('button',{name:bn?'পরিবর্তন সংরক্ষণ করুন':'Save changes'}).click();
    await next.click();
    await expect(gift.getByTestId('gift-tax-estimate')).toContainText(bn?'২,৭২,০০০':'2,72,000');
    await gift.getByRole('button',{name:bn?'পরিশোধকারীর তথ্যে এগিয়ে যান':'Continue to Payer Details'}).click();
    const payer=gift.getByTestId('gift-tax-payer-stage');
    await expect(payer).toBeVisible();
    const roles=payer.getByTestId('gift-tax-declared-role');
    await expect(roles.getByRole('radio',{name:bn?'দাতা':'Donor',exact:true})).toBeChecked();
    await roles.getByRole('radio',{name:bn?'সহায়তাকারী':'Facilitator',exact:true}).check();
    if(signedIn){
      await expect(payer.locator('#gift-review-payer-name')).toHaveAttribute('readonly','');
      await expect(payer.locator('#gift-review-payer-tin')).toHaveAttribute('readonly','');
      await expect(payer.locator('#gift-review-payer-name')).toHaveValue(expectedPayerName);
      await expect(payer.locator('#gift-review-payer-tin')).toHaveValue('111111111111');
      await expect(payer.locator('#gift-review-phone')).toBeEditable();
      await expect(payer.locator('#gift-review-email')).toBeEditable();
    }else{
      await expect(payer.locator('#gift-review-payer-name')).toBeEditable();
      await expect(payer.locator('#gift-review-payer-tin')).toBeEditable();
      await expect(payer.locator('#gift-review-payer-name')).toHaveValue('');
      await expect(payer.locator('#gift-review-payer-tin')).toHaveValue('');
      await expect(payer.locator('#gift-review-phone')).toHaveValue('');
      await expect(payer.locator('#gift-review-email')).toHaveValue('');
      await payer.locator('#gift-review-payer-name').fill(expectedPayerName);
    }
    await payer.locator('#gift-review-phone').fill('01712345678');
    await payer.locator('#gift-tax-final-remarks').fill('Test gift remarks');
    await expect(payer.locator('#gift-review-reference')).toHaveCount(0);
    await gift.getByRole('button',{name:bn?'চূড়ান্ত পর্যালোচনায় এগিয়ে যান':'Continue to Final Preview'}).click();
    const review=gift.getByTestId('gift-tax-review');
    const returnToPreview=async()=>{
      await gift.getByRole('button',{name:bn?'সহায়তাকারীর তথ্যে এগিয়ে যান':'Continue to Facilitator Details'}).click();
      await expect(payer).toBeVisible();
      await gift.getByRole('button',{name:bn?'চূড়ান্ত পর্যালোচনায় এগিয়ে যান':'Continue to Final Preview'}).click();
    };
    await expect(review).toContainText('Test gift remarks');
    await expect(review.locator('input,textarea')).toHaveCount(0);
    await expect(review.getByTestId('gift-role-preview')).toHaveText(bn?'সহায়তাকারী':'Facilitator');
    await expect(review.getByTestId('gift-claim-preview')).toHaveText(bn?'দাবি করা হয়নি':'Not claimed');
    const previewMoney=(v:number)=>'৳ '+new Intl.NumberFormat(bn?'bn-BD':'en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}).format(v);
    await expect(review.getByTestId('gift-preview-donor-name')).toHaveText(bn?'ই*** *':'U*** *');
    await expect(review.getByTestId('gift-preview-donor')).toContainText('111*********');
    await expect(review.getByTestId('gift-preview-donee-name')).toHaveText(bn?'ই*** *':'U*** *');
    await expect(review.getByTestId('gift-preview-donee')).toContainText('222*********');
    await expect(review.getByTestId('gift-preview-relationship')).toContainText(bn?'বাবা':'Father');
    const unavailableJurisdiction=bn?'নির্বাচিত ডেমো প্রোফাইলে নেই':'Not available in selected demo profile';
    await expect(review.getByTestId('gift-preview-zone')).toHaveText(signedIn?unavailableJurisdiction:demoTaxpayerFixtureForTin('111111111111')!.jurisdiction.taxZone);
    await expect(review.getByTestId('gift-preview-circle')).toHaveText(signedIn?unavailableJurisdiction:DEMO_USERS.user1.taxCircle);
    await expect(review.getByTestId('gift-preview-assessment-year')).toHaveText('2025-26');
    await expect(review.getByTestId('gift-preview-date')).toHaveText('2025-01-15');
    await expect(review.getByTestId('gift-preview-gift-amount')).toHaveText(previewMoney(2500000));
    await expect(review.getByTestId('gift-preview-rates')).toHaveText(bn?'৫% / ১০% / ১৫%':'5% / 10% / 15%');
    await expect(review.getByTestId('gift-preview-exempt')).toHaveText(previewMoney(20000));
    await expect(review.getByTestId('gift-preview-taxable')).toHaveText(previewMoney(2480000));
    await expect(review.getByTestId('gift-preview-payable')).toHaveText(previewMoney(272000));
    await expect(review.getByTestId('gift-tax-slab-breakdown')).toHaveCount(0);
    await expect(review.getByTestId('unified-v3-gift-payment-details')).toBeVisible();
    await expect(review.getByRole('heading',{name:bn?'সহায়তাকারীর তথ্য':'Facilitator Information'})).toBeVisible();
    await expect(review.locator('.unified-taxpayer-workspace__rail')).toHaveCount(0);
    await gift.getByRole('button',{name:bn?'দানের তথ্য সম্পাদনা':'Edit gift information'}).click();
    await gift.locator('#gift-tax-date').fill('2025-07-01');
    await gift.locator('#gift-tax-amount').fill('4520000');
    await returnToPreview();
    await expect(review.getByTestId('gift-preview-assessment-year')).toHaveText('2026-27');
    await expect(review.getByTestId('gift-preview-rates')).toHaveText(bn?'৫% / ১০% / ১৫% / ২০%':'5% / 10% / 15% / 20%');
    await expect(review.getByTestId('gift-preview-payable')).toHaveText(previewMoney(625000));
    await expect(review.locator('[aria-labelledby="gift-approved-payer-title"]')).toContainText(expectedPayerName);
    await expect(review).toContainText('01712345678');
    await expect(review).toContainText('Test gift remarks');
    await gift.getByRole('button',{name:bn?'দানের তথ্য সম্পাদনা':'Edit gift information'}).click();
    await gift.locator('#gift-tax-date').fill('2025-01-15');
    await gift.locator('#gift-tax-amount').fill('2500000');
    await returnToPreview();
    await expect(review.getByTestId('gift-preview-assessment-year')).toHaveText('2025-26');
    await expect(review.getByTestId('gift-preview-payable')).toHaveText(previewMoney(272000));
    await expect(review.locator('[aria-labelledby="gift-approved-payer-title"]')).toContainText(expectedPayerName);
    await expect(review).toContainText('01712345678');
    expect(await gift.locator('.taxpay-modal__body').evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(2);
    await gift.getByRole('button',{name:bn?'পেমেন্ট করুন':'Make Payment'}).click();
    await expect(gift.getByTestId('gift-tax-checkout')).toBeVisible();
    // Approved Taxpayer payment channel is full-width, with no Gift Tax split rail.
    await expect(gift.locator('.gift-tax-checkout .unified-taxpayer-workspace__rail')).toHaveCount(0);
    const channelRect=await gift.getByTestId('gift-tax-checkout').boundingBox();
    const dialogRect=await gift.boundingBox();
    expect(channelRect&&dialogRect).toBeTruthy();
    expect(channelRect!.width).toBeGreaterThan(dialogRect!.width-95);
    await gift.getByRole('button',{name:bn?'অনলাইনে পরিশোধ':'Pay online'}).click();
    await gift.getByRole('button',{name:bn?'মোবাইল ব্যাংকিং':'Mobile banking'}).click();
    await gift.getByRole('radio',{name:'bKash'}).check();
    await gift.locator('.payment-review__ack input[type=checkbox]').check();
    await gift.getByRole('button',{name:bn?'নমুনা পেমেন্ট নিশ্চিত করুন':'Confirm sample payment'}).click();
    await expect(gift.getByTestId('gift-tax-payment-result')).toBeVisible();
    await expect(gift.locator('.gift-tax-result-workspace .unified-taxpayer-workspace__rail')).toHaveCount(0);
    const bodyOverflow=await gift.locator('.taxpay-modal__body').evaluate(el=>el.scrollWidth-el.clientWidth);
    expect(bodyOverflow).toBeLessThanOrEqual(2);
    await expect(gift.getByTestId('gift-tax-payment-result'))
      .toContainText(bn?'পেমেন্ট রেকর্ড সংরক্ষিত':'Payment record saved');
    if(signedIn){
      expect(calls).toHaveLength(1);
      expect(fixture?.readbacks()).toBeGreaterThanOrEqual(2);
      expect(calls[0]).toMatchObject({sessionId:GIFT_SESSION,origin:'TAXPAY_UI',details:{payerId:'user1',sampleOnly:true}});
      // The declared UI role is independent of the established payer identity.
      const details=calls[0].details;
      expect(details.taxpayerTin).toBe('111111111111');
      expect(details.receiptSnapshot.payerTin).toBe(details.payerTin);
      expect(details.payerMode).toBe(details.payerTin===details.taxpayerTin?'SELF':'OTHER');
      expect(calls[0].details.giftDetails).not.toHaveProperty('declaredRole');
      expect(calls[0].details.giftDetails).not.toHaveProperty('relationshipClaim');
      expect(calls[0]).toMatchObject({service:'GIFT_TAX',amountMinor:27200000,details:{challanRemarks:'Test gift remarks',giftDetails:{donor:{tin:'111111111111'},donee:{tin:'222222222222',relationship:'father'},giftAmountMinor:250000000,estimatedTaxMinor:27200000}}});
      expect(calls[0].details.receiptSnapshot.paymentCategory).toBe('GIFT_TAX');
      expect(calls[0].details.assessmentYear).toBe('2025-26');
      expect(calls[0].details.receiptSnapshot.assessmentYear).toBe('2025-26');
      await expect(gift.getByTestId('gift-tax-payment-result')).toContainText(calls[0].details.receiptReference);
    }
    await expect(gift.getByTestId('gift-tax-settled-documents')).toHaveCount(0);
    await expect(gift.getByRole('link',{name:/Download challan|চালান ডাউনলোড/})).toHaveCount(0);
    await gift.getByRole('button',{name:bn?'নমুনা সনদ দেখুন':'View sample certificate'}).click();
    const sampleDocument=gift.getByTestId('gift-tax-sample-certificate');
    await expect(sampleDocument).toContainText(bn?'সরকারি সনদ নয়':'NOT AN OFFICIAL CERTIFICATE');
    await expect(sampleDocument).toContainText('SIM-GIFT-');
    await expect(sampleDocument.getByTestId('universal-certificate-header')).toBeVisible();
    await expect(sampleDocument.getByTestId('universal-certificate-footer')).toBeVisible();
    await expect(sampleDocument.getByTestId('gift-tax-sample-breakdown')).toBeVisible();
    await expect(sampleDocument.getByTestId('certificate-verification')).toHaveCount(0);
    await expect(sampleDocument.getByTestId('universal-certificate-header').locator('img')).toHaveCount(2);
    await expect(sampleDocument).toContainText(previewMoney(272000));
    const [positiveDownload]=await Promise.all([page.waitForEvent('download'),gift.locator('.taxpay-modal__footer').getByRole('button',{name:bn?'নমুনা ডাউনলোড':'Download sample'}).click()]);
    expect(positiveDownload.suggestedFilename()).toBe('Sohojkor-GIFT_TAX_SAMPLE_ONLY.pdf');
    const positivePaper=await readFile((await positiveDownload.path())!);
    expect(positivePaper.subarray(0,5).toString()).toBe('%PDF-');
    expect(positivePaper.toString('latin1')).toContain('/Title (SIMULATION ONLY - NOT AN OFFICIAL CERTIFICATE)');
    expect(positivePaper.toString('latin1')).toMatch(/\/MediaBox \[0 0 595\.\d+ 841\.\d+\]/);
    expect(positivePaper.toString('latin1')).toContain('/Subtype /Image');
    expect(positivePaper.toString('latin1')).toMatch(/\/Count 1\b/);
    expect(positivePaper.length).toBeGreaterThan(10000);
    await positiveDownload.saveAs(test.info().outputPath('gift-tax-positive-sample.pdf'));
    await assertGiftSamplePrint(page,sampleDocument,bn,true);
    await expect(gift.locator('.gift-tax-workspace .gift-tax-aside')).toBeHidden();
    const paperRect=await gift.getByTestId('gift-tax-result-workspace').boundingBox();
    const receiptDialogRect=await gift.boundingBox();
    expect(paperRect&&receiptDialogRect).toBeTruthy();
    expect(paperRect!.width).toBeGreaterThan(receiptDialogRect!.width-95);
    await expect(sampleDocument).toContainText('Test gift remarks');
    await expect(sampleDocument).toContainText(bn?'বাবা':'Father');
    await expect(sampleDocument.getByTestId('gift-tax-sample-disclosure')).toBeVisible();
    await gift.getByRole('button',{name:bn?'পেমেন্টের ফলে ফিরুন':'Back to payment result'}).click();
    await expect(gift.getByRole('button',{name:bn?'নমুনা চালানের বিবরণ':'Sample Challan Details'})).toHaveCount(0);
    // The approved walk-in result has independent lifecycle, receipt and benefits cards.
    await expect(gift.getByTestId('gift-tax-result-shell').locator('.payment-flow-embedded__confirmation-layout > .payment-lifecycle')).toBeVisible();
    const benefits=gift.getByTestId('walkin-result-benefits');
    await expect(gift.locator('.taxpay-modal__footer').getByTestId('gift-tax-sample-certificate-action')).toBeVisible();
  await expect(gift.getByTestId('walkin-challan-action')).toHaveCount(0);
    if(!signedIn){
      await expect(benefits).toBeVisible();
      await benefits.getByRole('button',{name:bn?'লগইন ছাড়াই চালিয়ে যান':'Continue without login'}).click();
    }
    await expect(benefits).toHaveCount(0);
    await gift.getByRole('button',{name:bn?'চূড়ান্ত পর্যালোচনায় ফিরুন':'Back to Final Preview'}).click();
    await expect(review).toContainText('Test gift remarks');
    await gift.getByRole('button',{name:bn?'দানের তথ্য সম্পাদনা':'Edit gift information'}).click();
    await expect(gift.locator('#gift-tax-amount')).toHaveValue('2500000');
    await expect(gift.locator('#gift-tax-remarks')).toHaveCount(0);
    // R02: a declared family tag alone does not grant official exemption.
    const exemption=gift.getByTestId('gift-exemption-summary');
    const estimate=gift.getByTestId('gift-tax-estimate');
    await expect(gift.getByTestId('gift-tax-claim-exemption')).toHaveCount(0);
    await expect(estimate).toContainText(bn?'২,৭২,০০০':'2,72,000');
    await gift.getByRole('button',{name:bn?'আগের দানকর স্ক্রিনে ফিরুন':'Back to previous Gift Tax screen'}).click();
    await donee.getByRole('button',{name:bn?'গ্রহীতা সম্পাদনা করুন':'Edit donee'}).click();
    await donee.getByTestId('gift-tax-claim-exemption').check();
    await donee.getByRole('button',{name:bn?'পরিবর্তন সংরক্ষণ করুন':'Save changes'}).click();
    await next.click();
    await expect(exemption).toContainText(bn?'০%':'0%');
    await expect(estimate).toHaveText(bn?'৳ ০.০০':'৳ 0.00');
    await gift.getByRole('button',{name:bn?'চূড়ান্ত পর্যালোচনায় এগিয়ে যান':'Continue to Final Preview'}).click();
    await expect(gift.getByTestId('gift-exemption-preview')).toContainText(bn?'০%':'0%');
    await expect(gift.getByTestId('gift-claim-preview')).toHaveText(bn?'শুধু নমুনার জন্য নিশ্চিত':'Confirmed for sample only');
    await expect(gift.getByTestId('gift-role-preview')).toHaveCount(0);
    await expect(review.getByTestId('gift-preview-rates')).toHaveText(bn?'০%':'0%');
    await expect(review.getByTestId('gift-preview-exempt')).toHaveText(previewMoney(2500000));
    await expect(review.getByTestId('gift-preview-taxable')).toHaveText(previewMoney(0));
    await expect(review.getByTestId('gift-preview-payable')).toHaveText(previewMoney(0));
    await expect(review.getByRole('heading',{name:bn?'সহায়তাকারীর তথ্য':'Facilitator Details'})).toHaveCount(0);
    await gift.getByRole('button',{name:bn?'নমুনা সনদ তৈরি করুন':'Generate Sample Certificate'}).click();
    await expect(sampleDocument).toBeVisible();
    await expect(sampleDocument).toContainText(bn?'সরকারি সনদ নয়':'NOT AN OFFICIAL CERTIFICATE');
    await expect(sampleDocument).toContainText(previewMoney(0));
    await expect(sampleDocument).not.toContainText('SIM-GIFT-');
    await assertGiftSamplePdf(page,sampleDocument,bn,test.info().outputPath('gift-tax-zero-sample.pdf'));
    await assertGiftSamplePrint(page,sampleDocument,bn,false);
  await expect(sampleDocument.getByTestId('universal-certificate-header')).toBeVisible();
  await expect(sampleDocument.getByTestId('gift-tax-sample-breakdown')).toBeVisible();
  await expect(sampleDocument.getByTestId('universal-certificate-footer')).toContainText(bn?'এই নমুনার জন্য কোনো সরকারি যাচাইকরণ কিউআর কোড ইস্যু করা হয় না।':'No official verification QR is issued');
  await expect(sampleDocument.getByTestId('certificate-verification')).toHaveCount(0);
    await expect(gift.getByTestId('gift-tax-settled-documents')).toHaveCount(0);
    await gift.getByRole('button',{name:bn?'পেমেন্টের ফলে ফিরুন':'Back to payment result'}).click();
    await expect(gift.getByTestId('gift-tax-payment-result')).toContainText(bn?'কোনো দানকর পরিশোধযোগ্য নয়':'No gift tax payable');
    await expect(gift.getByTestId('walkin-challan-action')).toHaveCount(0);
    if(signedIn){
      expect(calls).toHaveLength(1);
      expect(fixture?.readbacks()).toBeGreaterThanOrEqual(2);
    }
    await gift.getByRole('button',{name:bn?'চূড়ান্ত পর্যালোচনায় ফিরুন':'Back to Final Preview'}).click();
    await gift.getByRole('button',{name:bn?'দাতা / গ্রহীতা':'Donor / Donee',exact:true}).click();
    await donee.getByRole('button',{name:bn?'গ্রহীতা সম্পাদনা করুন':'Edit donee'}).click();
    await donee.locator('#gift-donee-relationship').click();
    await page.getByRole('option',{name:bn?'ভাইবোন':'Siblings',exact:true}).click();
    const controls=donee.getByTestId('gift-tax-role-exemption');
    const confirm=controls.getByTestId('gift-tax-claim-exemption');
    await expect(controls).toContainText(bn?'আপন ভাই বা বোন':'full sibling');
    await donee.getByRole('button',{name:bn?'পরিবর্তন সংরক্ষণ করুন':'Save changes'}).click();
    await next.click();
    await expect(exemption).toContainText(bn?'আপন ভাই বা বোন':'Full brother or sister declaration required');
    await expect(estimate).toContainText(bn?'২,৭২,০০০':'2,72,000');
    await gift.getByRole('button',{name:bn?'আগের দানকর স্ক্রিনে ফিরুন':'Back to previous Gift Tax screen'}).click();
    await donee.getByRole('button',{name:bn?'গ্রহীতা সম্পাদনা করুন':'Edit donee'}).click();
    await confirm.check();
    await donee.getByRole('button',{name:bn?'পরিবর্তন সংরক্ষণ করুন':'Save changes'}).click();
    await next.click();
    await expect(exemption).toContainText(bn?'০%':'0%');
    await gift.getByRole('button',{name:bn?'আগের দানকর স্ক্রিনে ফিরুন':'Back to previous Gift Tax screen'}).click();
    await donee.getByRole('button',{name:bn?'গ্রহীতা সম্পাদনা করুন':'Edit donee'}).click();
    await donee.locator('#gift-donee-relationship').click();
    await page.getByRole('option',{name:bn?'বন্ধু':'Friends',exact:true}).click();
    await expect(confirm).not.toBeChecked();
    await confirm.check();
    await expect(controls.getByTestId('gift-relationship-confirm-entry')).toHaveCount(0);
    await donee.getByRole('button',{name:bn?'পরিবর্তন সংরক্ষণ করুন':'Save changes'}).click();
    await next.click();
    await expect(gift.getByTestId('gift-claim-summary')).toContainText(bn?'প্রযোজ্য হয়নি':'not applied');
    await expect(exemption).toContainText(bn?'অব্যাহতি প্রতিষ্ঠিত নয়':'exemption not established');
    await expect(estimate).toContainText(bn?'২,৭২,০০০':'2,72,000');
    await expect(gift.locator('#gift-tax-remarks')).toHaveCount(0);
  });
}

test('Gift Tax relationship popup escapes modal, flips above footer, and preserves keyboard selection',async({page})=>{
  await page.setViewportSize({width:1280,height:780});
  await page.goto('/?action=landing&lang=en');
  await page.getByTestId('home2-root').getByRole('button',{name:'Other Tax'}).click();
  await page.locator('.taxpay-modal[data-public-service="login"]').getByRole('button',{name:'Walk-in Payment'}).click();
  await page.getByTestId('other-tax-chooser').getByRole('button',{name:/Gift Tax/i}).click();
  const gift=page.getByRole('dialog',{name:'Gift Tax'});
  const donor=gift.getByTestId('gift-donor-section');
  await donor.locator('#gift-donor-tin').fill('111111111111');
  await donor.getByRole('button',{name:/Search Donor/i}).click();
  await donor.getByRole('button',{name:'Add Donor'}).click();
  const donee=gift.getByTestId('gift-donee-section');
  await donee.locator('#gift-donee-tin').fill('222222222222');
  await donee.getByRole('button',{name:/Search Donee/i}).click();
  await donee.locator('#gift-donee-relationship').click();
  const popup=page.locator('[data-searchable-popup-id="gift-donee-relationship"]');
  await expect(popup).toBeVisible();
  expect(await popup.evaluate(el=>el.parentElement===document.body)).toBe(true);
  const box=await popup.boundingBox();
  expect(box!.y).toBeGreaterThanOrEqual(0);
  expect(box!.y+box!.height).toBeLessThanOrEqual(780);
  await popup.getByRole('combobox',{name:'Search relationships'}).fill('Siblings');
  await popup.getByRole('combobox',{name:'Search relationships'}).press('Enter');
  await expect(donee.locator('#gift-donee-relationship')).toHaveAttribute('data-value','friends_family:siblings');
  await expect(donee.getByRole('button',{name:'Add Donee'})).toBeEnabled();
});


test('Gift Tax bank branch simulation completes with the approved result, then zero-tax recovery',async({page})=>{
  await page.setViewportSize({width:1280,height:850});
  await page.goto('/?action=landing&lang=en');
  await page.getByTestId('home2-root')
    .getByRole('button',{name:'Other Tax'}).click();
  await page.locator('.taxpay-modal[data-public-service="login"]')
    .getByRole('button',{name:'Walk-in Payment'}).click();
  await page.getByTestId('other-tax-chooser').getByRole('button',{name:/Gift Tax/i}).click();
  const gift=page.getByRole('dialog',{name:'Gift Tax'});
  const disconnectedStore=()=>page.evaluate(()=>{
    const raw=localStorage.getItem('sohojkor.disconnected-demo-repository.v1');
    return raw?JSON.parse(raw) as {transactions:Array<{service:string;status:string;simulationOnly:boolean;totalMinor:number;
      payer:{kind:string;id:string};allocations:Array<{recipient:string|null;assessmentYear:string;amountMinor:number;
        zone:string|null;circle:string|null;range:string|null}>}>}:{transactions:[]};
  });
  const donor=gift.getByTestId('gift-donor-section');
  await donor.locator('#gift-donor-tin').fill('111111111111');
  await donor.getByRole('button',{name:/Search Donor/i}).click();
  await donor.getByRole('button',{name:'Add Donor'}).click();
  const donee=gift.getByTestId('gift-donee-section');
  await donee.locator('#gift-donee-tin').fill('222222222222');
  await donee.getByRole('button',{name:/Search Donee/i}).click();
  await donee.locator('#gift-donee-relationship').click();
  await page.getByRole('option',{name:'Father'}).click();
  await donee.getByRole('button',{name:'Add Donee'}).click();
  await gift.getByRole('button',{name:'Continue to Gift & Tax Information'}).click();
  await gift.locator('#gift-tax-amount').fill('2500000');
  await gift.locator('#gift-tax-date').fill('2025-01-15');
  await gift.getByRole('button',{name:'Continue to Payer Details'}).click();
  await expect(gift.locator('#gift-review-payer-name')).toHaveValue('User 1');
  await expect(gift.locator('#gift-review-payer-name')).toHaveAttribute('readonly','');
  await gift.locator('#gift-review-phone').fill('01712345678');
  await gift.locator('#gift-tax-final-remarks').fill('Bank simulation reference sample only');
  await gift.getByRole('button',{name:'Continue to Final Preview'}).click();
  await gift.getByRole('button',{name:'Make Payment'}).click();
  await gift.getByRole('button',{name:'Pay at a bank branch'}).click();
  await gift.locator('.payment-review__ack input[type=checkbox]').check();
  const writes:string[]=[];
  page.on('request',request=>{
    if(request.method()==='GET')return;
    try {const url=new URL(request.url());
      if(url.hostname.endsWith('.supabase.co')&&/payment|gift|challan|credit|ledger/i.test(url.pathname)) {
        writes.push(request.method()+' '+url.pathname);
      }
    }catch{/* ignore non-URL requests */}
  });
  await gift.getByRole('button',{name:'Confirm sample payment'}).click();
  const result=gift.getByTestId('gift-tax-payment-result');
  await expect(result.getByRole('heading',{name:'Bank payment slip ready'})).toBeVisible();
  await expect(result).toContainText('This is not tax paid yet');
  const ref=await result.locator('.payment-lifecycle__reference-value').innerText();
  expect(ref).toMatch(/^SIM-GIFT-/);
  const pending=(await disconnectedStore()).transactions.filter(tx=>tx.service==='GIFT_TAX');
  expect(pending).toHaveLength(1);
  expect(pending[0]).toMatchObject({status:'INITIATED',simulationOnly:true,totalMinor:27200000,payer:{kind:'guest'},
    allocations:[{recipient:'user1',assessmentYear:'2025-26',amountMinor:27200000,zone:'Taxes Zone 1',circle:'circle-1',range:'Range-1'}]});
  await gift.locator('.taxpay-modal__footer').getByRole('button',{name:'Continue sample bank payment'}).click();
  await expect(result.getByRole('heading',{name:'Payment record saved'})).toBeVisible();
  await expect(result.locator('.payment-lifecycle__reference-value')).toHaveText(ref);
  expect((await disconnectedStore()).transactions.filter(tx=>tx.service==='GIFT_TAX')).toMatchObject([{status:'COMPLETED'}]);
  await expect(gift.locator('.taxpay-modal__footer').getByTestId('gift-tax-sample-certificate-action')).toBeVisible();
  await expect(gift.getByTestId('walkin-challan-action')).toHaveCount(0);
  await gift.getByRole('button',{name:'View sample certificate'}).click();
  await expect(gift.getByTestId('gift-tax-sample-disclosure')).toContainText('NOT AN OFFICIAL CERTIFICATE');
  await gift.getByRole('button',{name:'Back to payment result'}).click();
  expect(writes, 'Sample bank settlement must not write money or credit to SQL').toEqual([]);
  await gift.getByRole('button',{name:'Back to Final Preview'}).click();
  await gift.getByRole('button',{name:'Edit gift information'}).click();
  await gift.locator('#gift-tax-amount').fill('1');
  await gift.getByRole('button',{name:'Continue to Final Preview'}).click();
  await gift.getByRole('button',{name:'Generate Sample Certificate'}).click();
  expect((await disconnectedStore()).transactions.filter(tx=>tx.service==='GIFT_TAX')).toHaveLength(1);
  const sampleDocument=gift.getByTestId('gift-tax-sample-certificate');
  await expect(sampleDocument).toContainText('NOT AN OFFICIAL CERTIFICATE');
  await expect(sampleDocument).not.toContainText('Bank simulation reference sample only');
  await expect(sampleDocument).not.toContainText('SIM-GIFT-');
  await expect(gift.getByTestId('walkin-challan-action')).toHaveCount(0);
  const [download]=await Promise.all([page.waitForEvent('download'),gift.locator('.taxpay-modal__footer').getByRole('button',{name:'Download sample'}).click()]);
  expect(download.suggestedFilename()).toBe('Sohojkor-GIFT_TAX_SAMPLE_ONLY.pdf');
  const downloaded=await readFile((await download.path())!);
  expect(downloaded.subarray(0,5).toString()).toBe('%PDF-');
  expect(downloaded.toString('latin1')).toContain('/Title (SIMULATION ONLY - NOT AN OFFICIAL CERTIFICATE)');
  expect(downloaded.toString('latin1')).toMatch(/\/MediaBox \[0 0 595\.\d+ 841\.\d+\]/);
  expect(downloaded.toString('latin1')).toContain('/Subtype /Image');
  expect(downloaded.toString('latin1')).toMatch(/\/Count 1\b/);
  expect(downloaded.length).toBeGreaterThan(10000);
  await download.saveAs(test.info().outputPath('gift-tax-zero-sample.pdf'));
  // Intercept the browser print dialog in the isolated document frame; verify
  // exactly the same marked paper is passed to print without surrounding UI.
  await page.evaluate(()=>{
    const root=window as Window & {giftSamplePrintText?:string};
    const nativeAppend=document.body.appendChild.bind(document.body);
    document.body.appendChild=function<T extends Node>(node:T):T{
      if(node instanceof HTMLIFrameElement&&node.id==='gift-tax-sample-print-frame'){
        const handler=node.onload;
        node.onload=function(ev){
          if(node.contentWindow){
            const frameWindow=node.contentWindow;
            frameWindow.print=()=>{
              root.giftSamplePrintText=frameWindow.document.body.innerText;
              frameWindow.dispatchEvent(new Event('afterprint'));
            };
          }
          handler?.call(node,ev);
        };
      }
      return nativeAppend(node);
    };
  });
  await expect(sampleDocument.getByRole('button',{name:'Print sample'})).toHaveCount(0);
  await gift.locator('.taxpay-modal__footer').getByRole('button',{name:'Print sample'}).click();
  await expect.poll(()=>page.evaluate(()=>(window as Window & {giftSamplePrintText?:string}).giftSamplePrintText??'')).toContain('NOT AN OFFICIAL CERTIFICATE');
  const printed=await page.evaluate(()=>(window as Window & {giftSamplePrintText?:string}).giftSamplePrintText??'');
  expect(printed).toContain('no payment initiated');
  expect(printed).not.toContain('Bank simulation reference sample only');
  await expect(page.locator('#gift-tax-sample-print-frame')).toHaveCount(0);
  expect(writes).toEqual([]);
});


/** GT-01/02/09/10: the existing isolated HTTP fixture only. No hosted
 * payment requests, no production identity or official issuance. The paired
 * disposable SQL test independently verifies distinct facilitator ownership. */
for(const language of ['en','bn'] as const) for(const role of ['donor','facilitator'] as const) for(const verifiedContact of [false,true]){
 test('Gift Tax signed in '+role+' distinct identity, zero and positive result '+language+(verifiedContact?' with verified contacts':''),async({page},info)=>{
  test.setTimeout(90_000);
  const bn=language==='bn',t=(en:string,bd:string)=>bn?bd:en;
  const desktop=info.project.name.startsWith('desktop');
  await page.setViewportSize(desktop?{width:1600,height:900}:{width:info.project.name==='mobile-320'?320:375,height:812});
  const fixture=await mockGiftSql(page,language,verifiedContact);
  await page.goto('/?action=taxpayer_login&lang='+language);
  const login=page.getByRole('dialog');
  await login.locator('#taxpayer-login-user-id').fill(testLoginTin('user1'));
  await login.locator('#taxpayer-login-password').fill('user1');
  await login.getByTestId('taxpayer-login-submit').click();
  await expect(page).toHaveURL(/action=taxpayer_home/);
  expect(fixture.loggedIn()).toBe(true);
  const openGift=async()=>{
   if(desktop){
    const rail=page.getByRole('complementary',{name:t('Taxpayer desktop navigation','করদাতা ডেস্কটপ নেভিগেশন')});
    await rail.getByRole('button',{name:t('Activity','লেনদেন'),exact:true}).click();
    await rail.getByRole('button',{name:t('Pay Tax menu','কর পরিশোধের মেনু')}).click();
   }else await page.getByRole('button',{name:t('Pay — select payment type','কর পরিশোধ')}).click();
   await page.getByRole('menuitem',{name:t('Gift tax','দানকর'),exact:true}).click();
  };
  await openGift();
  const gift=page.getByRole('dialog',{name:t('Gift Tax','দানকর')});
  const donor=gift.getByTestId('gift-donor-section'),donee=gift.getByTestId('gift-donee-section');
  const next=gift.getByRole('button',{name:t('Continue to Gift & Tax Information','দান ও করের তথ্যে এগিয়ে যান')});
  const add=donee.getByRole('button',{name:t('Add Donee','গ্রহীতা যোগ করুন')});
  const selectRelationship=async()=>{
   await donee.locator('#gift-donee-relationship').click();
   await page.getByRole('option',{name:t('Father','বাবা'),exact:true}).click();
  };
  const selectDistinctDonor=async()=>{
   await donor.getByRole('button',{name:t('Edit donor','দাতা সম্পাদনা করুন')}).click();
   await donor.locator('#gift-donor-tin').fill('333333333333');
   await donor.getByRole('button',{name:bn?/খুঁজুন:/:/Search Donor/i}).click();
   await donor.getByRole('button',{name:t('Save changes','পরিবর্তন সংরক্ষণ করুন')}).click();
  };
  const lookupDonee=async(tin:string)=>{
   await donee.locator('#gift-donee-tin').fill(tin);
   await donee.getByRole('button',{name:bn?/খুঁজুন:/:/Search Donee/i}).click();
   await selectRelationship();
  };
  await expect(gift.getByTestId('gift-tax-declared-role')).toHaveCount(0);
  if(role==='facilitator')await selectDistinctDonor();
  else await expect(donor.getByTestId('gift-confirmed-donor')).toContainText('111*********');
  await lookupDonee('222222222222');
  const claim=donee.getByTestId('gift-tax-claim-exemption');
  await expect(claim).not.toBeChecked();
  await claim.check();
  await add.click();
  await next.click();
  const donorTin=role==='donor'?'111111111111':'333333333333';
  await gift.locator('#gift-tax-date').fill('2025-01-15');await gift.locator('#gift-tax-amount').fill('2500000');
  await expect(gift.getByTestId('gift-tax-claim-exemption')).toHaveCount(0);
  await gift.getByRole('button',{name:t('Continue to Final Preview','চূড়ান্ত পর্যালোচনায় এগিয়ে যান')}).click();
  const review=gift.getByTestId('gift-tax-review'),payer=gift.getByTestId('gift-tax-payer-stage');
  const money=(n:number)=>'৳ '+new Intl.NumberFormat(bn?'bn-BD':'en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}).format(n);
  await expect(review).toBeVisible();await expect(payer).toHaveCount(0);
  await expect(review.getByTestId('unified-v3-gift-payment-details')).toHaveAccessibleName(t('Payment details','পেমেন্টের বিবরণ'));
  await expect(review.getByTestId('gift-preview-donor')).toContainText(donorTin.slice(0,3)+'*********');
  await expect(review.getByTestId('gift-preview-donee')).toContainText('222*********');
  await expect(review.getByTestId('gift-role-preview')).toHaveCount(0);
  await expect(review.getByTestId('gift-preview-payable')).toHaveText(money(0));
  await gift.getByRole('button',{name:t('Generate Sample Certificate','নমুনা সনদ তৈরি করুন')}).click();
  const sample=gift.getByTestId('gift-tax-sample-certificate');
  const download=async(kind:string)=>{
   await expect(sample.getByTestId('gift-tax-sample-disclosure')).toContainText(t('NOT AN OFFICIAL CERTIFICATE','সরকারি সনদ নয়'));
   const [file]=await Promise.all([page.waitForEvent('download'),gift.locator('.taxpay-modal__footer').getByRole('button',{name:t('Download sample','নমুনা ডাউনলোড')}).click()]);
   expect(file.suggestedFilename()).toBe('Sohojkor-GIFT_TAX_SAMPLE_ONLY.pdf');
   const bytes=await readFile((await file.path())!);
   expect(bytes.subarray(0,5).toString()).toBe('%PDF-');
   expect(bytes.toString('latin1')).toContain('/Title (SIMULATION ONLY - NOT AN OFFICIAL CERTIFICATE)');
   expect(bytes.toString('latin1')).toMatch(/\/Count 1\b/);
   await file.saveAs(info.outputPath('gift-tax-'+kind+'-sample.pdf'));
   await assertGiftSamplePrint(page,sample,bn,kind==='positive');
  };
  await expect(sample).not.toContainText('SIM-GIFT-');expect(fixture.calls).toHaveLength(0);
  await download('zero');
  await gift.getByRole('button',{name:t('Back to payment result','পেমেন্টের ফলে ফিরুন')}).click();
  await expect(gift.getByTestId('gift-tax-payment-result')).toContainText(t('No gift tax payable','কোনো দানকর পরিশোধযোগ্য নয়'));
  await gift.getByRole('button',{name:t('Back to Final Preview','চূড়ান্ত পর্যালোচনায় ফিরুন')}).click();
  await gift.getByRole('button',{name:t('Donor / Donee','দাতা / গ্রহীতা'),exact:true}).click();
  await expect(donee.getByTestId('gift-withdraw-exemption')).toHaveCount(0);
  await donee.getByRole('button',{name:t('Edit donee','গ্রহীতা সম্পাদনা করুন')}).click();
  await donee.getByTestId('gift-tax-claim-exemption').uncheck();
  await donee.getByRole('button',{name:t('Save changes','পরিবর্তন সংরক্ষণ করুন')}).click();
  await next.click();
  await gift.locator('.taxpay-modal__footer .tax-service-choice__continue').click();
  await expect(payer).toBeVisible();
  const payerRoles=payer.getByTestId('gift-tax-declared-role');
  await expect(payerRoles.getByRole('radio',{name:t('Donor','দাতা'),exact:true})).toBeChecked();
  if(role==='facilitator'){
   await expect(payer.getByTestId('gift-tax-donor-role-mismatch')).toBeVisible();
   await expect(payer.locator('#gift-review-payer-name')).toHaveValue(bn?'ইউজার 3':'User 3');
   await expect(payer.locator('#gift-review-payer-name')).toHaveAttribute('readonly','');
   await expect(payer.locator('#gift-review-payer-tin')).toHaveValue('333333333333');
   await expect(payer.locator('#gift-review-payer-tin')).toHaveAttribute('readonly','');
   await payerRoles.getByRole('radio',{name:t('Facilitator','সহায়তাকারী'),exact:true}).check();
   await expect(payer.getByTestId('gift-tax-donor-role-mismatch')).toHaveCount(0);
   if(verifiedContact){
    await expect(payer.getByTestId('signed-in-facilitator-details')).toBeVisible();
    await expect(payer.getByTestId('signed-in-facilitator-details')).toContainText('111*********');
    await expect(payer.getByTestId('signed-in-facilitator-details')).toContainText('01712345678');
    await expect(payer.getByTestId('signed-in-facilitator-details')).toContainText('owner@example.test');
    await expect(payer.getByTestId('gift-facilitator-binding-notice')).toHaveCount(0);
   }else{
    const bindingNotice=payer.getByTestId('gift-facilitator-binding-notice');
    await expect(bindingNotice).toBeVisible();
    await expect(bindingNotice).toHaveAttribute('role','alert');
    await expect(payer.getByTestId('gift-facilitator-unavailable-guard')).toBeVisible();
    await expect(payer.locator('#gift-review-payer-name')).toHaveCount(0);
    await expect(payer.locator('#gift-review-payer-tin')).toHaveCount(0);
    await expect(payer.locator('#gift-review-phone')).toHaveCount(0);
    await expect(payer.locator('#gift-review-email')).toHaveCount(0);
    await expect(gift.getByRole('button',{name:t('Continue to Final Preview','চূড়ান্ত পর্যালোচনায় এগিয়ে যান')})).toBeDisabled();
   }
   await payerRoles.getByRole('radio',{name:t('Donor','দাতা'),exact:true}).check();
   await expect(payer.getByTestId('gift-tax-donor-role-mismatch')).toBeVisible();
   await expect(payer.locator('#gift-review-payer-name')).toHaveValue(bn?'ইউজার 3':'User 3');
   await expect(payer.locator('#gift-review-payer-tin')).toHaveValue('333333333333');
   await payerRoles.getByRole('radio',{name:t('Facilitator','সহায়তাকারী'),exact:true}).check();
   if(!verifiedContact){
    await expect(payer.getByTestId('gift-facilitator-binding-notice')).toBeVisible();
    await expect(payer.locator('#gift-review-payer-name')).toHaveCount(0);
    await payer.getByTestId('gift-facilitator-binding-notice').getByRole('button',{name:t('Change donor in Step 1','ধাপ ১-এ দাতা পরিবর্তন করুন')}).click();
    await expect(donor).toBeVisible();
    expect(fixture.calls).toHaveLength(0);
    return;
   }
  }else{
   await expect(payer.getByTestId('gift-tax-donor-role-mismatch')).toHaveCount(0);
   await expect(payer.locator('#gift-review-payer-tin')).toHaveValue('111111111111');
   await expect(payer.locator('#gift-review-payer-tin')).toHaveAttribute('readonly','');
   await expect(payer.locator('#gift-review-payer-name')).toHaveValue(bn?DEMO_USERS.user1.nameBn:DEMO_USERS.user1.nameEn);
   await expect(payer.locator('#gift-review-payer-name')).toHaveAttribute('readonly','');
  }
  await expect(payer.getByRole('heading',{name:role==='donor'?t('Payer Details','পরিশোধকারীর তথ্য'):t('Facilitator Details','সহায়তাকারীর তথ্য')})).toBeVisible();
  if(verifiedContact){
   if(role==='donor'){
    await expect(payer.locator('#gift-review-phone')).toHaveValue('01712345678');
    await expect(payer.locator('#gift-review-phone')).toHaveAttribute('readonly','');
    await expect(payer.locator('#gift-review-email')).toHaveValue('owner@example.test');
    await expect(payer.locator('#gift-review-email')).toHaveAttribute('readonly','');
   }
  }else{
   await expect(payer.locator('#gift-review-phone')).toBeEditable();
   await expect(payer.locator('#gift-review-email')).toBeEditable();
   await payer.locator('#gift-review-phone').fill('01712345678');
   if(role==='donor')await payer.locator('#gift-review-email').fill('');
  }
  await expect(payer.getByRole('heading',{name:t('Payment remarks / Invoice reference','পেমেন্টের মন্তব্য / ইনভয়েস রেফারেন্স')})).toBeVisible();
  await payer.locator('#gift-tax-final-remarks').fill('Distinct local Gift Tax acceptance');
  await gift.getByRole('button',{name:t('Continue to Final Preview','চূড়ান্ত পর্যালোচনায় এগিয়ে যান')}).click();
  await expect(review.getByTestId('gift-preview-payable')).toHaveText(money(272000));
  await expect(review.getByTestId('gift-role-preview')).toHaveText(role==='donor'?t('Donor','দাতা'):t('Facilitator','সহায়তাকারী'));
  await expect(review.locator('[aria-labelledby="gift-approved-payer-title"]').getByText('Distinct local Gift Tax acceptance',{exact:true})).toBeVisible();
  await expect(review.getByTestId('gift-preview-donor')).toContainText(donorTin.slice(0,3)+'*********');
  await expect(review.getByTestId('gift-preview-donee')).toContainText('222*********');
  await expect(review.getByTestId('gift-preview-relationship')).toContainText(t('Father','বাবা'));
  await expect(review.getByTestId('gift-preview-gift-amount')).toHaveText(money(2500000));
  if(role==='facilitator'){
   await expect(review.getByRole('heading',{name:t('Facilitator Information','সহায়তাকারীর তথ্য')})).toBeVisible();
   await expect(review.locator('[aria-labelledby="gift-approved-payer-title"]')).toContainText(verifiedContact?(bn?DEMO_USERS.user1.nameBn:DEMO_USERS.user1.nameEn):'Sample Facilitator');
   await expect(review.locator('[aria-labelledby="gift-approved-payer-title"]')).toContainText('01712345678');
   await expect(review.locator('[aria-labelledby="gift-approved-payer-title"]')).toContainText(verifiedContact?'owner@example.test':'facilitator@example.test');
   await expect(review.locator('[aria-labelledby="gift-approved-payer-title"]')).toContainText(t('Facilitator mobile number','সহায়তাকারীর মোবাইল নম্বর'));
   await expect(review.locator('[aria-labelledby="gift-approved-payer-title"]')).not.toContainText(bn?'পরিশোধকারীর নাম':'Payer Name');
  }else{
   await expect(review.getByRole('heading',{name:t('Facilitator Information','সহায়তাকারীর তথ্য')})).toHaveCount(0);
   await expect(review.getByRole('heading',{name:t('Payer Information','পরিশোধকারীর তথ্য')})).toBeVisible();
  }
  const selectedDonorFixture=demoTaxpayerFixtureForTin(donorTin);
  expect(selectedDonorFixture,'The selected demo donor must resolve through the approved fixture catalogue').not.toBeNull();
  if(role==='donor'&&verifiedContact){
   // The exact matching registration row is authoritative even when its
   // jurisdiction fields are blank; do not backfill them from the fixture.
   const unavailable=t('Not available in selected demo profile','নির্বাচিত ডেমো প্রোফাইলে নেই');
   await expect(review.getByTestId('gift-preview-zone')).toHaveText(unavailable);
   await expect(review.getByTestId('gift-preview-circle')).toHaveText(unavailable);
  }else{
   await expect(review.getByTestId('gift-preview-zone')).toHaveText(selectedDonorFixture!.jurisdiction.taxZone);
   await expect(review.getByTestId('gift-preview-circle')).toHaveText(selectedDonorFixture!.jurisdiction.taxCircle);
  }
  await expect(review.getByTestId('gift-preview-assessment-year')).toHaveText('2025-26');
  await gift.getByRole('button',{name:t('Make payment','পেমেন্ট করুন'),exact:true}).click();
  await gift.getByRole('button',{name:t('Pay online','অনলাইনে পরিশোধ')}).click();
  await gift.getByRole('button',{name:t('Mobile banking','মোবাইল ব্যাংকিং')}).click();
  await gift.getByRole('radio',{name:'bKash'}).check();
  await gift.locator('.payment-review__ack input[type=checkbox]').check();
  await gift.getByRole('button',{name:t('Confirm sample payment','নমুনা পেমেন্ট নিশ্চিত করুন')}).click();
  if(verifiedContact){
   // Source persisted, but Office acknowledgement is pending. Exercise actual
   // reload/reopen recovery with the same capability and immutable request.
   await expect(gift.getByTestId('gift-tax-payment-result')).toContainText(t('Payment synchronization pending','পেমেন্ট সিঙ্ক অপেক্ষমাণ'));
   expect(fixture.calls).toHaveLength(1);
   await expect(gift.getByTestId('gift-tax-sample-certificate-action')).toHaveCount(0);
   await page.reload({waitUntil:'domcontentloaded'});
   if(!(await gift.isVisible()))await openGift();
   await expect(gift.getByTestId('gift-tax-payment-result')).toContainText(t('Payment synchronization pending','পেমেন্ট সিঙ্ক অপেক্ষমাণ'));
   expect(fixture.calls).toHaveLength(1);
   await gift.getByRole('button',{name:t('Check status','অবস্থা দেখুন')}).click();
   expect(fixture.calls).toHaveLength(2);
   expect(fixture.calls[1]).toEqual(fixture.calls[0]);
  }
  await expect(gift.getByTestId('gift-tax-payment-result')).toContainText(t('Payment record saved','পেমেন্ট রেকর্ড সংরক্ষিত'));
  expect(fixture.calls).toHaveLength(verifiedContact?2:1);expect(fixture.readbacks()).toBeGreaterThanOrEqual(2);
  expect(fixture.calls[0]).toMatchObject({sessionId:GIFT_SESSION,service:'GIFT_TAX',amountMinor:27200000,details:{
   payerId:'user1',payerTin:'111111111111',taxpayerTin:donorTin,payerMode:role==='donor'?'SELF':'OTHER',assessmentYear:'2025-26',
   giftDetails:{donor:{tin:donorTin},donee:{tin:'222222222222'}},
   lines:[{beneficiary:role==='donor'?'user1':'SAVED_TIN:'+donorTin,category:'GIFT_TAX',amountMinor:27200000}],
   receiptSnapshot:{payerTin:'111111111111',taxpayerTin:donorTin,receiptMobile:'01712345678',receiptEmail:verifiedContact?'owner@example.test':role==='facilitator'?'facilitator@example.test':'',taxCreditStatus:'NOT_APPLICABLE',isSimulatedDemo:true}
  }});
  await gift.getByRole('button',{name:t('View sample certificate','নমুনা সনদ দেখুন')}).click();
  await expect(sample).toContainText('SIM-GIFT-');await expect(gift.getByTestId('gift-tax-settled-documents')).toHaveCount(0);
  await download('positive');
 });
}


// Connected guest acceptance uses the same exact isolated fixture as the
// signed-in suite. Actual SQL authorization is independently exercised in Phase02.
for(const language of ['en','bn'] as const)for(const role of ['donor','facilitator'] as const)for(const method of ['BKASH','BANK_BRANCH'] as const){
 test('Gift Tax connected guest '+role+' '+method+' '+language,async({page})=>{
  test.setTimeout(90_000);
  const bn=language==='bn',t=(en:string,bd:string)=>bn?bd:en;
  const fixture=await mockGiftSql(page,language,true,true);
  const gift=page.getByRole('dialog',{name:t('Gift Tax','দানকর')});
  const openGift=async()=>{
   await page.getByTestId('home2-root').getByRole('button',{name:t('Other Tax','অন্যান্য কর')}).click();
   await page.locator('.taxpay-modal[data-public-service="login"]').getByRole('button',{name:t('Walk-in Payment','ওয়াক-ইন পেমেন্ট')}).click();
   await page.getByTestId('other-tax-chooser').getByRole('button',{name:/Gift tax|দানকর/i}).click();
  };
  await page.goto('/?action=home-2&lang='+language);await openGift();
  const donor=gift.getByTestId('gift-donor-section'),donee=gift.getByTestId('gift-donee-section');
  await expect(gift.getByTestId('gift-tax-declared-role')).toHaveCount(0);
  await donor.locator('#gift-donor-tin').fill('111111111111');
  await donor.getByRole('button',{name:bn?/খুঁজুন:/:/Search Donor/i}).click();
  await donor.getByRole('button',{name:t('Add Donor','দাতা যোগ করুন')}).click();
  await donee.locator('#gift-donee-tin').fill('222222222222');
  await donee.getByRole('button',{name:bn?/খুঁজুন:/:/Search Donee/i}).click();
  await donee.locator('#gift-donee-relationship').click();
  await page.getByRole('option',{name:t('Father','বাবা'),exact:true}).click();
  await donee.getByRole('button',{name:t('Add Donee','গ্রহীতা যোগ করুন')}).click();
  await gift.getByRole('button',{name:t('Continue to Gift & Tax Information','দান ও করের তথ্যে এগিয়ে যান')}).click();
  await gift.locator('#gift-tax-amount').fill('1');await gift.locator('#gift-tax-date').fill('2025-01-15');
  await gift.getByRole('button',{name:t('Continue to Final Preview','চূড়ান্ত পর্যালোচনায় এগিয়ে যান')}).click();
  await gift.getByRole('button',{name:t('Generate Sample Certificate','নমুনা সনদ তৈরি করুন')}).click();
  const sample=gift.getByTestId('gift-tax-sample-certificate');
  await expect(sample).not.toContainText('SIM-GIFT-');expect(fixture.calls).toHaveLength(0);
  await gift.getByRole('button',{name:t('Back to payment result','পেমেন্টের ফলে ফিরুন')}).click();
  await gift.getByRole('button',{name:t('Back to Final Preview','চূড়ান্ত পর্যালোচনায় ফিরুন')}).click();
  await gift.getByRole('button',{name:t('Edit gift information','দানের তথ্য সম্পাদনা')}).click();
  await gift.locator('#gift-tax-amount').fill('2500000');
  await gift.locator('.taxpay-modal__footer .tax-service-choice__continue').click();
  const payer=gift.getByTestId('gift-tax-payer-stage');
  await expect(payer).toBeVisible();
  if(role==='facilitator'){
   await payer.getByTestId('gift-tax-declared-role').getByRole('radio',{name:t('Facilitator','সহায়তাকারী'),exact:true}).check();
   await expect(payer.locator('#gift-review-payer-name')).toBeEditable();
   await payer.locator('#gift-review-payer-name').fill('Sample Facilitator');
   await payer.locator('#gift-review-payer-tin').fill('333333333333');
  }else{
   await expect(payer.locator('#gift-review-payer-name')).toHaveValue(t('User 1','ইউজার 1'));
   await expect(payer.locator('#gift-review-payer-name')).toHaveAttribute('readonly','');
   await expect(payer.locator('#gift-review-payer-tin')).toHaveValue('111111111111');
   await expect(payer.locator('#gift-review-payer-tin')).toHaveAttribute('readonly','');
  }
  await payer.locator('#gift-review-phone').fill('01712345678');
  await payer.locator('#gift-tax-final-remarks').fill('Guest Gift Tax isolated acceptance');
  await gift.getByRole('button',{name:t('Continue to Final Preview','চূড়ান্ত পর্যালোচনায় এগিয়ে যান')}).click();
  await gift.getByRole('button',{name:t('Make payment','পেমেন্ট করুন'),exact:true}).click();
  if(method==='BKASH'){
   await gift.getByRole('button',{name:t('Pay online','অনলাইনে পরিশোধ')}).click();
   await gift.getByRole('button',{name:t('Mobile banking','মোবাইল ব্যাংকিং')}).click();
   await gift.getByRole('radio',{name:'bKash'}).check();
  }else await gift.getByRole('button',{name:t('Pay at a bank branch','ব্যাংক শাখায় পরিশোধ')}).click();
  await gift.locator('.payment-review__ack input[type=checkbox]').check();
  await gift.getByRole('button',{name:t('Confirm sample payment','নমুনা পেমেন্ট নিশ্চিত করুন')}).click();
  const result=gift.getByTestId('gift-tax-payment-result');
  const reopen=async()=>{await page.reload({waitUntil:'domcontentloaded'});if(!(await gift.isVisible()))await openGift();};
  if(method==='BANK_BRANCH'){
   await expect(result).toContainText(t('Bank payment slip ready','ব্যাংকের জন্য পরিশোধ-স্লিপ প্রস্তুত'));
   expect(fixture.calls).toHaveLength(0);await reopen();
   await expect(result).toContainText(t('Bank payment slip ready','ব্যাংকের জন্য পরিশোধ-স্লিপ প্রস্তুত'));
   expect(fixture.calls).toHaveLength(0);
   await gift.locator('.taxpay-modal__footer').getByRole('button',{name:t('Continue sample bank payment','নমুনা ব্যাংক পেমেন্ট এগিয়ে নিন')}).click();
  }
  await expect(result).toContainText(t('Payment synchronization pending','পেমেন্ট সিঙ্ক অপেক্ষমাণ'));
  expect(fixture.calls).toHaveLength(1);
  await expect(gift.getByTestId('gift-tax-sample-certificate-action')).toHaveCount(0);
  await reopen();await expect(result).toContainText(t('Payment synchronization pending','পেমেন্ট সিঙ্ক অপেক্ষমাণ'));
  expect(fixture.calls).toHaveLength(1);
  await gift.locator('.taxpay-modal__footer').getByRole('button',{name:t('Check status','অবস্থা দেখুন')}).click();
  await expect(result).toContainText(t('Payment record saved','পেমেন্ট রেকর্ড সংরক্ষিত'));
  expect(fixture.calls).toHaveLength(2);expect(fixture.calls[1]).toEqual(fixture.calls[0]);
  const payload=fixture.calls[0];
  expect(payload).toMatchObject({service:'GIFT_TAX',amountMinor:27200000,details:{
   sampleOnly:true,payerMode:role==='donor'?'SELF':'OTHER',taxpayerTin:'111111111111',
   payerTin:role==='donor'?'111111111111':'333333333333',paymentMethod:method,receiptSnapshot:{isSimulatedDemo:true,taxCreditStatus:'NOT_APPLICABLE'}
  }});
  expect(payload.details).not.toHaveProperty('payerId');
  expect(payload.details.lines).toEqual(payload.details.receiptSnapshot.items);
  await reopen();await expect(result).toContainText(t('Payment record saved','পেমেন্ট রেকর্ড সংরক্ষিত'));
  expect(fixture.calls).toHaveLength(3);expect(fixture.calls[2]).toEqual(payload);
  await expect(result.locator('.payment-lifecycle__reference-value')).toHaveText(payload.details.receiptReference);
  await gift.getByRole('button',{name:t('View sample certificate','নমুনা সনদ দেখুন')}).click();
  await expect(sample).toContainText(payload.details.receiptReference);
  await expect(sample.getByTestId('gift-tax-sample-disclosure')).toContainText(t('NOT AN OFFICIAL CERTIFICATE','সরকারি সনদ নয়'));
 });
}
