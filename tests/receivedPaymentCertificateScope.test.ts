import assert from 'node:assert/strict';
import test from 'node:test';
import {assertRecipientCertificateScope} from '../src/services/receivedPaymentCertificateScope';
import {groupReceivedPaymentNotificationCards} from '../src/services/receivedPaymentNotificationCards';
import type {StoredReceivedPaymentNotice} from '../src/services/demoReceivedPaymentNotices';
import type {ChallanReceipt,ReceiptAllocationItem} from '../src/types/tax';

const paymentId='99999999-9999-4999-8999-999999999999';
const tin='111111111111';
const row=(i:number):StoredReceivedPaymentNotice=>({
 eventId:paymentId+':allocation:'+i,paymentId,allocationId:'a'+i,recipientTin:tin,
 serviceCode:'ADVANCE_TAX',headId:'1',assessmentYear:'2026-27',amountMinor:10000,
 receiptReference:'REF-123456',createdAt:'2026-12-01T06:00:00Z',isRead:false,
 acknowledgedAt:null,payerName:'Facilitator',paymentStatus:'SIMULATED_SUCCESS'
});
const card=groupReceivedPaymentNotificationCards([row(1),row(2)])[0];
const allocation=(i:number):ReceiptAllocationItem=>({
 allocationId:'a'+i,taxpayerName:'Recipient',taxpayerTin:tin,paymentServiceEn:'Advance Tax',
 paymentServiceBn:'অগ্রিম কর',assessmentYear:'2026-27',amountMinor:10000,economicCode:'111'
});
const receipt:ChallanReceipt={
 id:paymentId,paymentTransactionId:paymentId,challanNo:'REF-123456',tokenNumber:'—',
 paymentCategory:'ADVANCE_TAX',assessmentYear:'2026-27',payerName:'Facilitator',payerTin:'',
 isRepresentativePayment:true,taxZone:'',taxCircle:'',isWithholding:false,items:[],
 allocationItems:[allocation(1),allocation(2)],totalAmount:200,paymentMethod:'SIMULATED',
 gatewayTransactionId:paymentId,treasuryStatus:'GATEWAY_SUCCESS',taxCreditStatus:'PENDING_RECONCILIATION',
 createdAt:'2026-12-01T06:00:00Z',completedAt:'2026-12-01T06:00:00Z',isSimulatedDemo:true
};
test('exact recipient allocation identities and minor units are accepted',()=>{
 assert.doesNotThrow(()=>assertRecipientCertificateScope(card,receipt));
});
test('equal payer-wide or unrelated allocation totals cannot unlock certificate',()=>{
 assert.throws(()=>assertRecipientCertificateScope(card,{...receipt,allocationItems:[allocation(1),{...allocation(2),allocationId:'other'}]}));
 assert.throws(()=>assertRecipientCertificateScope(card,{...receipt,allocationItems:[allocation(1),allocation(1)]}));
 assert.throws(()=>assertRecipientCertificateScope(card,{...receipt,allocationItems:[allocation(1),{...allocation(2),taxpayerTin:'222222222222'}]}));
 assert.throws(()=>assertRecipientCertificateScope(card,{...receipt,allocationItems:[allocation(1),{...allocation(2),assessmentYear:'2025-26'}]}));
 assert.throws(()=>assertRecipientCertificateScope(card,{...receipt,allocationItems:[{...allocation(1),amountMinor:9000},{...allocation(2),amountMinor:11000}]}));
});
test('missing stable scope, incomplete parent and private payer fields fail closed',()=>{
 assert.throws(()=>assertRecipientCertificateScope({...card,completed:false,rows:[{...card.rows[0],paymentStatus:'SIMULATED_INITIATED'},card.rows[1]]},receipt));
 assert.doesNotThrow(()=>assertRecipientCertificateScope({...card,completed:false,rows:card.rows.map(row=>({...row,paymentStatus:undefined}))},receipt));
 assert.throws(()=>assertRecipientCertificateScope(card,{...receipt,allocationItems:undefined}));
 assert.throws(()=>assertRecipientCertificateScope(card,{...receipt,receiptEmail:'private@example.test'}));
 assert.throws(()=>assertRecipientCertificateScope(card,{...receipt,receiptMobile:'01234567890'}));
 assert.throws(()=>assertRecipientCertificateScope(card,{...receipt,paymentRemarks:'unscoped payer note'}));
 assert.throws(()=>assertRecipientCertificateScope(card,{...receipt,payerName:'Different facilitator'}));
 assert.throws(()=>assertRecipientCertificateScope(card,{...receipt,treasuryStatus:'TREASURY_SCROLLED'}));
 assert.throws(()=>assertRecipientCertificateScope(card,{...receipt,items:[{headId:99,economicCode:'111',headNameEn:'Advance Tax',taxAmount:100,penaltyAmount:0,surchargeAmount:0,interestAmount:0,totalAmount:100}]}));
});

test('known notice references must match the displayed challan',()=>{
 assert.throws(()=>assertRecipientCertificateScope(card,{...receipt,challanNo:'REF-WRONG'}));
 assert.throws(()=>assertRecipientCertificateScope(card,{...receipt,challanNo:''}));
 assert.throws(()=>assertRecipientCertificateScope({...card,rows:[card.rows[0],{...card.rows[1],receiptReference:'REF-WRONG'}]},receipt));
 assert.doesNotThrow(()=>assertRecipientCertificateScope({...card,rows:card.rows.map(row=>({...row,receiptReference:null}))},receipt));
});

test('single saved-TIN Return requires exact recipient, legacy event and verified head',()=>{
 const item={headId:125,economicCode:'111',headNameEn:'Tax with Return',taxAmount:100,penaltyAmount:0,surchargeAmount:0,interestAmount:0,totalAmount:100};
 const saved={...row(1),eventId:paymentId+':legacy:1',allocationId:null,serviceCode:'TAX_WITH_RETURN',headId:'125'};
 const legacy=groupReceivedPaymentNotificationCards([saved])[0];
 const doc:ChallanReceipt={...receipt,paymentCategory:'TAX_WITH_RETURN',allocationItems:undefined,
   taxpayerTin:tin,taxpayerName:'Recipient',totalAmount:100,items:[item]};
 assert.doesNotThrow(()=>assertRecipientCertificateScope(legacy,doc));
 for(const bad of [{...doc,taxpayerTin:'222222222222'},{...doc,challanNo:'WRONG'},{...doc,payerTin:tin},
   {...doc,items:[{...item,headId:121}]},{...doc,items:[{...item,taxAmount:90}]},
   {...doc,paymentRemarks:'Private'},{...doc,allocationItems:[]}])
   assert.throws(()=>assertRecipientCertificateScope(legacy,bad));
 assert.throws(()=>assertRecipientCertificateScope({...legacy,rows:[{...saved,recipientTin:null}]},doc));
 assert.throws(()=>assertRecipientCertificateScope({...legacy,rows:[{...saved,eventId:paymentId+':legacy:2'}]},doc));
});

test('Auth-only masked Return notice accepts server scoped TIN; preview stays fail closed',()=>{
 const saved={...row(1),eventId:paymentId+':legacy:1',allocationId:null,serviceCode:'TAX_WITH_RETURN',headId:'125',recipientTin:null};
 const legacy=groupReceivedPaymentNotificationCards([saved])[0];
 const doc:ChallanReceipt={...receipt,paymentCategory:'TAX_WITH_RETURN',allocationItems:undefined,taxpayerTin:tin,
   taxpayerName:'Recipient',totalAmount:100,items:[{headId:125,economicCode:'111',headNameEn:'Tax with Return',
     taxAmount:100,penaltyAmount:0,surchargeAmount:0,interestAmount:0,totalAmount:100}]};
 assert.doesNotThrow(()=>assertRecipientCertificateScope(legacy,doc,true));
 assert.throws(()=>assertRecipientCertificateScope(legacy,doc));
 assert.throws(()=>assertRecipientCertificateScope(legacy,{...doc,taxpayerTin:''},true));
 assert.throws(()=>assertRecipientCertificateScope({...legacy,rows:[{...saved,recipientTin:'222222222222'}]},doc,true));
});
