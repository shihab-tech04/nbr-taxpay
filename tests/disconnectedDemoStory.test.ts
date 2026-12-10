import test from 'node:test';
import assert from 'node:assert/strict';
import {DEMO_USERS} from '../src/data/demoUsers';
import {findProfileReceiptByReference,findSessionReceiptByReference,persistSimulatedPayment,type StoryPaymentInput} from '../src/services/simulatedPaymentStory';
import {listReceivedPaymentNotices} from '../src/services/demoReceivedPaymentNotices';
import {getConfirmedReceipt} from '../src/services/confirmedPaymentCertificate';
import {paymentStatusLabel} from '../src/services/paymentStatusDisplay';
import {queueReceivedPaymentCaseIntent,readReceivedPaymentCaseIntent} from '../src/services/receivedPaymentCaseIntent';
import {markCorrectionNoticeRead,listPreviewCorrections,submitPreviewCorrection,submitPreviewReceivedPaymentReport} from '../src/services/previewCorrections';
import {disconnectedRepository} from '../src/services/disconnectedDemoStory';
import {matchesDisconnectedDemoTravelTaxReceipt} from '../src/services/travelTaxReceiptReadback';
import type {ChallanReceipt} from '../src/types/tax';
import type {GiftTaxPaymentInput} from '../src/services/giftTaxPaymentGateway';
import {giftTaxStoryInput} from '../src/services/giftTaxSimulationPersistence';
import {giftTaxSampleDocumentKind} from '../src/services/giftTaxSampleReceipt';

function memoryStorage(){
  const rows=new Map<string,string>();
  return {getItem:(key:string)=>rows.get(key)??null,setItem:(key:string,value:string)=>{rows.set(key,value);},
    removeItem:(key:string)=>{rows.delete(key);},values:()=>[...rows.values()]};
}
function setPreviewSession(storage:ReturnType<typeof memoryStorage>,profileId:'user1'|'user2',paymentSessionId:string){
  storage.setItem('taxpay-taxpayer-preview-user',profileId);
  storage.setItem('korbritto.demo-profile-session.v1',JSON.stringify({profileId,
    capability:'A'.repeat(43),paymentSessionId,language:'en',selectedListId:null}));
}

test('explicit offline payment stays local and supports exact recipient correction/report recovery',async()=>{
  const oldDisabled=process.env.VITE_SUPABASE_DISABLED,oldFetch=globalThis.fetch;
  const oldWindow=Object.getOwnPropertyDescriptor(globalThis,'window');
  const oldSession=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
  const sessionStorage=memoryStorage(),localStorage=memoryStorage(),events:Event[]=[];
  const calls:string[]=[];
  process.env.VITE_SUPABASE_DISABLED='true';
  Object.defineProperty(globalThis,'window',{configurable:true,value:{sessionStorage,localStorage,
    dispatchEvent:(event:Event)=>{events.push(event);return true;}}});
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:sessionStorage});
  const paymentSessionId='00000000-0000-4000-8000-000000000101';
  setPreviewSession(sessionStorage,'user1',paymentSessionId);
  globalThis.fetch=(async(input:RequestInfo|URL)=>{calls.push(String(input));throw Error('offline demo must not call fetch');}) as typeof fetch;
  const input:StoryPaymentInput={idempotencyKey:'offline-story-1',sessionId:paymentSessionId,service:'ADVANCE_TAX',amountMinor:12345,
    details:{receiptReference:'SIM-OFFLINE-1',payerName:'PRIVATE PAYER NAME',payerTin:'9876543210987',
      payerMobile:'01712345678',receiptEmail:'private.person@example.invalid',
      payerMode:'OTHER',assessmentYear:'2026-27',taxpayerTin:DEMO_USERS.user2.tin,taxpayerName:'PRIVATE RECIPIENT NAME',
      paymentMethod:'SIMULATED',
      lines:[{beneficiary:'user2',category:'ADVANCE_TAX',assessmentYear:'2026-27',amountMinor:12345,
        headId:11,economicCode:'1-1141-0015-0201',headNameEn:'Advance Tax - 1st Quarter Installment (Section 154)',headNameBn:'অগ্রিম কর - ১ম কিস্তি (ধারা ১৫৪)',totalAmount:123.45,note:'PRIVATE NOTE 01712345678'}],
      allocations:[{taxpayerTin:DEMO_USERS.user2.tin,taxpayerName:DEMO_USERS.user2.nameEn,
        assessmentYear:'2026-27',amountMinor:12345,headId:11,economicCode:'1-1141-0015-0201'}],
      receiptSnapshot:{id:'SIM-OFFLINE-1',challanNo:'SIM-OFFLINE-1',tokenNumber:'SIM-TOKEN-OFFLINE',
        paymentCategory:'ADVANCE_TAX',assessmentYear:'2026-27',payerName:'PRIVATE PAYER NAME',
        payerTin:'9876543210987',taxpayerName:'PRIVATE RECIPIENT NAME',taxpayerTin:DEMO_USERS.user2.tin,
        receiptMobile:'01712345678',receiptEmail:'private.person@example.invalid',noticeReference:'PRIVATE NOTICE',
        isRepresentativePayment:true,taxZone:'Taxes Zone 2',taxCircle:'Circle 2',isWithholding:false,
        items:[{headId:11,economicCode:'1-1141-0015-0201',headNameEn:'Advance Tax - 1st Quarter Installment (Section 154)',headNameBn:'অগ্রিম কর - ১ম কিস্তি (ধারা ১৫৪)',
          taxAmount:123.45,penaltyAmount:0,surchargeAmount:0,interestAmount:0,totalAmount:123.45,note:'PRIVATE NOTE'}],
        totalAmount:123.45,paymentMethod:'SIMULATED',gatewayTransactionId:'SIM-TXN-OFFLINE',
        treasuryStatus:'INITIATED',taxCreditStatus:'NOT_APPLICABLE',createdAt:'2026-12-02T00:00:00Z',isSimulatedDemo:true}}};
  try{
    const ack=await persistSimulatedPayment(input);
    assert.equal(ack.success,true);assert.equal(ack.status,'SIMULATED_SUCCESS');
    assert.equal(ack.mirrored,false);assert.equal(ack.officeSyncStatus,'DISABLED');assert.equal(ack.simulationOnly,true);
    const [payerPayment]=disconnectedRepository().payerHistory();
    assert.equal(payerPayment.id,ack.id);assert.equal(payerPayment.status,'COMPLETED');
    assert.equal(payerPayment.allocations[0]?.recipient,'user2');
    assert.equal(payerPayment.allocations[0]?.circle,null,'on-behalf recipient cannot inherit parent Circle');
    assert.equal(payerPayment.allocations[0]?.zone,null,'on-behalf recipient cannot inherit parent Zone');
    assert.equal(payerPayment.allocations[0]?.range,null,'unknown Range must remain unknown');
    const stored=localStorage.values().join('\n');
    for(const value of ['PRIVATE PAYER NAME','PRIVATE RECIPIENT NAME','9876543210987','01712345678',
      'private.person@example.invalid','PRIVATE NOTICE','PRIVATE NOTE'])
      assert.equal(stored.includes(value),false,'offline repository must not retain '+value);
    assert.ok(stored.includes(DEMO_USERS.user1.nameEn));
    assert.ok(stored.includes(DEMO_USERS.user2.tin));

    sessionStorage.setItem('taxpay-taxpayer-preview-user','user2');
    const notices=await listReceivedPaymentNotices('user2');
    assert.equal(notices.length,1);assert.equal(notices[0]?.amountMinor,12345);
    assert.equal(notices[0]?.allocationId,'allocation:1');
    assert.equal(notices[0]?.paymentStatus,'SIMULATED_SUCCESS');
    queueReceivedPaymentCaseIntent(notices[0]!,'CORRECTION_REVIEW');
    const intent=readReceivedPaymentCaseIntent();assert.equal(intent?.eventId,notices[0]?.eventId);
    const correction=await submitPreviewCorrection({paymentId:ack.id,requestKey:'offline-correction-1',
      allocationIndex:0,allocationId:'allocation:1',proposedAY:'2027-28',proposedCircle:'Circle 99',
      proposedHeadCode:'65',reason:'The assessment year and circle need correction.'});
    assert.equal(correction.localOnly,true);assert.equal(correction.caseKind,'CORRECTION_REVIEW');
    assert.equal(correction.recipientEventId,notices[0]?.eventId);
    assert.equal(correction.proposedAY,'2027-28');
    assert.equal((await listPreviewCorrections()).length,1);
    await markCorrectionNoticeRead('local-case:'+correction.id);
    assert.equal(disconnectedRepository().cases()[0]?.isRead,true);

    const report=await submitPreviewReceivedPaymentReport({caseKind:'UNSOLICITED_PAYMENT_REPORT',
      eventId:notices[0]!.eventId,requestKey:'offline-report-1',reason:'I do not recognize this payment.'});
    assert.equal(report.localOnly,true);assert.equal(report.caseKind,'UNSOLICITED_PAYMENT_REPORT');
    assert.equal((await listPreviewCorrections()).length,2);

    const receipt=await getConfirmedReceipt(ack.id);
    assert.equal(receipt.isSimulatedDemo,true);assert.equal(receipt.totalAmount,123.45);
    assert.equal(receipt.challanNo,'SIM-OFFLINE-1');
    assert.equal(paymentStatusLabel(receipt.treasuryStatus,'en',true),'Payment record saved');
    assert.equal(receipt.payerTin,'');
    assert.equal(receipt.receiptMobile,undefined);
    assert.equal(receipt.paymentRemarks,undefined);
    assert.equal(receipt.allocationItems?.length,1);
    assert.equal(receipt.allocationItems?.[0].taxpayerTin,DEMO_USERS.user2.tin);
    assert.equal(receipt.items.length,1);
    assert.equal(receipt.items[0].headId,11);
    assert.equal(receipt.items[0].economicCode,'1-1141-0015-0201');
    // The recipient was selected above; restore the paying profile before testing its private receipt lookup.
    sessionStorage.setItem('taxpay-taxpayer-preview-user','user1');
    const profileMatch=await findProfileReceiptByReference('SIM-OFFLINE-1','01712345678');
    assert.equal(profileMatch.checked,true);assert.equal(profileMatch.receipt?.challanNo,'SIM-OFFLINE-1');
    const wrongProfileMobile=await findProfileReceiptByReference('SIM-OFFLINE-1','01700000000');
    assert.equal(wrongProfileMobile.checked,true);assert.equal(wrongProfileMobile.receipt,null);
    assert.deepEqual(calls,[]);
    assert.ok(events.some(event=>event.type==='taxpay:story-payments-recovered'));
    await assert.rejects(()=>persistSimulatedPayment({...input,idempotencyKey:'offline-unknown-tin',
      details:{...input.details,receiptReference:'SIM-UNKNOWN-TIN',
        allocations:[{taxpayerTin:'9876543210987',assessmentYear:'2026-27',amountMinor:12345,headId:1}]}}),
      /listed fictional taxpayer/);
    sessionStorage.setItem('taxpay-taxpayer-preview-user','user1');
    assert.equal(disconnectedRepository().payerHistory().length,1);
  }finally{
    globalThis.fetch=oldFetch;
    if(oldDisabled===undefined)delete process.env.VITE_SUPABASE_DISABLED;else process.env.VITE_SUPABASE_DISABLED=oldDisabled;
    if(oldWindow)Object.defineProperty(globalThis,'window',oldWindow);else Reflect.deleteProperty(globalThis,'window');
    if(oldSession)Object.defineProperty(globalThis,'sessionStorage',oldSession);else Reflect.deleteProperty(globalThis,'sessionStorage');
  }
});



test('disconnected guest receipt recovery is bound to the same browser session and mobile proof',async()=>{
  const oldDisabled=process.env.VITE_SUPABASE_DISABLED,oldFetch=globalThis.fetch;
  const oldWindow=Object.getOwnPropertyDescriptor(globalThis,'window');
  const oldSession=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
  const sessionStorage=memoryStorage(),localStorage=memoryStorage(),calls:string[]=[];
  const sessionId='00000000-0000-4000-8000-000000000104';
  process.env.VITE_SUPABASE_DISABLED='true';
  Object.defineProperty(globalThis,'window',{configurable:true,value:{sessionStorage,localStorage,dispatchEvent:()=>true}});
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:sessionStorage});
  sessionStorage.setItem('taxpay-guest-simulation-session',sessionId);
  globalThis.fetch=(async(input:RequestInfo|URL)=>{calls.push(String(input));throw Error('offline demo must not call fetch');}) as typeof fetch;
  const input:StoryPaymentInput={idempotencyKey:'offline-guest-story-1',sessionId,service:'ADVANCE_TAX',amountMinor:2500,
    details:{receiptReference:'SIM-GUEST-1',payerMode:'SELF',assessmentYear:'2026-27',taxpayerTin:DEMO_USERS.user2.tin,
      lines:[{beneficiary:'user2',category:'ADVANCE_TAX',assessmentYear:'2026-27',amountMinor:2500,
        headId:1,economicCode:'64',headNameEn:'Advance Tax',headNameBn:'অগ্রিম কর',totalAmount:25}],
      allocations:[{taxpayerTin:DEMO_USERS.user2.tin,taxpayerName:DEMO_USERS.user2.nameEn,
        assessmentYear:'2026-27',amountMinor:2500,headId:1,economicCode:'64'}],
      receiptSnapshot:{challanNo:'SIM-GUEST-1',tokenNumber:'SIM-TOKEN-GUEST-1',paymentCategory:'ADVANCE_TAX',
        assessmentYear:'2026-27',payerName:'Guest payer',payerTin:'',taxpayerName:DEMO_USERS.user2.nameEn,
        taxpayerTin:DEMO_USERS.user2.tin,receiptMobile:'01712345678',items:[{headId:1,economicCode:'64',
          headNameEn:'Advance Tax',headNameBn:'অগ্রিম কর',taxAmount:25,penaltyAmount:0,surchargeAmount:0,
          interestAmount:0,totalAmount:25}],totalAmount:25,paymentMethod:'BKASH',
        gatewayTransactionId:'SIM-TXN-GUEST-1',treasuryStatus:'INITIATED',taxCreditStatus:'NOT_APPLICABLE',
        createdAt:'2026-12-02T00:00:00Z',isSimulatedDemo:true}}};
  try{
    const ack=await persistSimulatedPayment(input);
    const found=await findSessionReceiptByReference('SIM-GUEST-1','01712345678');
    assert.equal(found?.paymentTransactionId,ack.id);assert.equal(found?.challanNo,'SIM-GUEST-1');
    assert.equal(await findSessionReceiptByReference('SIM-GUEST-1','01700000000'),null);
    assert.deepEqual(calls,[]);
  }finally{
    globalThis.fetch=oldFetch;
    if(oldDisabled===undefined)delete process.env.VITE_SUPABASE_DISABLED;else process.env.VITE_SUPABASE_DISABLED=oldDisabled;
    if(oldWindow)Object.defineProperty(globalThis,'window',oldWindow);else Reflect.deleteProperty(globalThis,'window');
    if(oldSession)Object.defineProperty(globalThis,'sessionStorage',oldSession);else Reflect.deleteProperty(globalThis,'sessionStorage');
  }
});

test('disconnected Travel Tax stores an anonymized certificate projection with the same amounts and route',async()=>{
  const oldDisabled=process.env.VITE_SUPABASE_DISABLED,oldFetch=globalThis.fetch;
  const oldWindow=Object.getOwnPropertyDescriptor(globalThis,'window');
  const oldSession=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
  const sessionStorage=memoryStorage(),localStorage=memoryStorage();
  process.env.VITE_SUPABASE_DISABLED='true';
  Object.defineProperty(globalThis,'window',{configurable:true,value:{sessionStorage,localStorage,dispatchEvent:()=>true}});
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:sessionStorage});
  globalThis.fetch=(async()=>{throw Error('offline demo must not call fetch');}) as typeof fetch;
  const travelSessionId='00000000-0000-4000-8000-000000000102';
  setPreviewSession(sessionStorage,'user1',travelSessionId);
  const syntheticKey='f0e1d2c3-b4a5-46d7-8e9f-abcdeffedcba';
  const expected:ChallanReceipt={id:'preview-travel',challanNo:'SIM-'+syntheticKey,
    tokenNumber:'SIM-TOKEN-'+syntheticKey,
    paymentCategory:'TRAVEL_TAX',assessmentYear:'2026-27',payerName:'PRIVATE PASSENGER',
    payerTin:'',receiptMobile:'01712345678',receiptEmail:'private.person@example.invalid',
    isRepresentativePayment:false,taxZone:'',taxCircle:'',isWithholding:false,
    items:[{headId:155,economicCode:'1144102',headNameEn:'Travel Tax — PRIVATE PASSENGER',
      taxAmount:1500,penaltyAmount:0,surchargeAmount:0,interestAmount:0,totalAmount:1500,
      note:'passport AB1234567'}],totalAmount:1500,paymentMethod:'NAGAD',
    gatewayTransactionId:'SIM-TXN-'+syntheticKey,treasuryStatus:'GATEWAY_SUCCESS',taxCreditStatus:'NOT_APPLICABLE',
    createdAt:'2026-12-02T00:00:00Z',completedAt:'2026-12-02T00:00:00Z',isSimulatedDemo:true,
    travelDetails:{mode:'LAND',departurePort:'Benapole',destination:'India',travelDate:'2026-12-20',
      economicCode:'1144102',passengers:[{name:'PRIVATE PASSENGER',passportMasked:'AB1234567',
        nationality:'BD',country:'Bangladesh',ageBand:'ADULT',age:32,amount:1500}]}};
  try{
    const ack=await persistSimulatedPayment({idempotencyKey:syntheticKey,sessionId:travelSessionId,
      service:'TRAVEL_TAX',amountMinor:150000,details:{receiptReference:expected.tokenNumber,
        payerName:expected.payerName,receiptMobile:expected.receiptMobile,paymentMethod:'NAGAD',
        assessmentYear:expected.assessmentYear,lines:expected.items,receiptSnapshot:expected}});
    const recorded=await getConfirmedReceipt(ack.id);
    assert.equal(recorded.totalAmount,1500);
    assert.equal(recorded.travelDetails?.destination,'India');
    assert.equal(recorded.travelDetails?.passengers[0]?.name,'Passenger 1');
    assert.equal(recorded.travelDetails?.passengers[0]?.passportMasked,'••••DEMO');
    assert.equal(matchesDisconnectedDemoTravelTaxReceipt(expected,recorded,ack.id),true,
      JSON.stringify({recorded,expected}));
    const stored=localStorage.values().join('\n');
    for(const value of ['PRIVATE PASSENGER','AB1234567','01712345678','private.person@example.invalid'])
      assert.equal(stored.includes(value),false,'offline repository must not retain '+value);
    assert.equal(stored.includes('India'),true);
  }finally{
    globalThis.fetch=oldFetch;
    if(oldDisabled===undefined)delete process.env.VITE_SUPABASE_DISABLED;else process.env.VITE_SUPABASE_DISABLED=oldDisabled;
    if(oldWindow)Object.defineProperty(globalThis,'window',oldWindow);else Reflect.deleteProperty(globalThis,'window');
    if(oldSession)Object.defineProperty(globalThis,'sessionStorage',oldSession);else Reflect.deleteProperty(globalThis,'sessionStorage');
  }
});

test('disconnected Gift Tax persists only fixture identities and retains the sample certificate facts',async()=>{
  const oldDisabled=process.env.VITE_SUPABASE_DISABLED,oldFetch=globalThis.fetch;
  const oldWindow=Object.getOwnPropertyDescriptor(globalThis,'window');
  const oldSession=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
  const sessionStorage=memoryStorage(),localStorage=memoryStorage();
  process.env.VITE_SUPABASE_DISABLED='true';
  Object.defineProperty(globalThis,'window',{configurable:true,value:{sessionStorage,localStorage,dispatchEvent:()=>true}});
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:sessionStorage});
  globalThis.fetch=(async()=>{throw Error('offline demo must not call fetch');}) as typeof fetch;
  const idempotencyKey='00000000-0000-4000-8000-000000000101';
  const sessionId='00000000-0000-4000-8000-000000000103';
  setPreviewSession(sessionStorage,'user1',sessionId);
  const input:GiftTaxPaymentInput={donor:{tin:'111111111111',name:'PRIVATE DONOR'},
    donee:{tin:'222222222222',name:'PRIVATE DONEE',tag:'others',relationship:null,otherLabel:'PRIVATE LABEL'},
    giftAmountMinor:250000000,estimatedTaxMinor:27200000,description:'PRIVATE GIFT DESCRIPTION',
    giftDate:'2025-01-15',remarks:'Sample remarks',idempotencyKey,
    payer:{name:'PRIVATE PAYER',tin:'9876543210987',phone:'01712345678',
      email:'private.person@example.invalid',noticeReference:'PRIVATE NOTICE'}};
  try{
    const story=giftTaxStoryInput(input,'BKASH',sessionId,null);
    const ack=await persistSimulatedPayment(story);
    const receipt=await getConfirmedReceipt(ack.id);
    assert.equal(receipt.paymentCategory,'GIFT_TAX');
    assert.equal(receipt.taxpayerTin,input.donor.tin);
    assert.equal(receipt.giftDetails?.donor.name,DEMO_USERS.user1.nameEn);
    assert.equal(receipt.giftDetails?.donee.tin,input.donee.tin);
    assert.equal(receipt.giftDetails?.donee.name,DEMO_USERS.user2.nameEn);
    assert.equal(giftTaxSampleDocumentKind(input,{kind:'SIMULATED_SUCCESS',reference:'SIM-GIFT-'+idempotencyKey,
      method:'BKASH',createdAt:receipt.completedAt??''},receipt),'payment-review');
    const stored=localStorage.values().join('\n');
    for(const value of ['PRIVATE DONOR','PRIVATE DONEE','PRIVATE PAYER','9876543210987',
      '01712345678','private.person@example.invalid','PRIVATE NOTICE','PRIVATE LABEL','PRIVATE GIFT DESCRIPTION'])
      assert.equal(stored.includes(value),false,'offline repository must not retain '+value);
  }finally{
    globalThis.fetch=oldFetch;
    if(oldDisabled===undefined)delete process.env.VITE_SUPABASE_DISABLED;else process.env.VITE_SUPABASE_DISABLED=oldDisabled;
    if(oldWindow)Object.defineProperty(globalThis,'window',oldWindow);else Reflect.deleteProperty(globalThis,'window');
    if(oldSession)Object.defineProperty(globalThis,'sessionStorage',oldSession);else Reflect.deleteProperty(globalThis,'sessionStorage');
  }
});
