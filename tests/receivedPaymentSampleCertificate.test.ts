import assert from 'node:assert/strict';
import test from 'node:test';
import {groupReceivedPaymentNotificationCards} from '../src/services/receivedPaymentNotificationCards';
import {assertReceivedPaymentSampleCertificateScope,buildReceivedPaymentSampleCertificate} from '../src/services/receivedPaymentSampleCertificate';
import {isValidLocalSampleCertificateModel} from '../src/services/paymentCertificateModel';
import type {StoredReceivedPaymentNotice} from '../src/services/demoReceivedPaymentNotices';

const paymentId='00000000-0000-4000-8000-000000005511';
const notice=(index:number,extra:Partial<StoredReceivedPaymentNotice>={}):StoredReceivedPaymentNotice=>({
 eventId:paymentId+':allocation:'+index,paymentId,allocationId:'allocation-'+index,
 recipientTin:'2'.repeat(13),serviceCode:'GIFT_TAX',headId:'GIFT',assessmentYear:'2026-27',
 amountMinor:12345,receiptReference:'SAMPLE-5511',createdAt:'2026-11-25T10:30:00Z',
 isRead:false,acknowledgedAt:null,payerName:'Recorded payer',paymentStatus:'SIMULATED_SUCCESS',...extra
});

test('recipient sample certificate uses every scoped allocation and marks the shared-renderer model as a sample',()=>{
 const rows=[notice(1),notice(2,{serviceCode:'ADVANCE_TAX',headId:'121',assessmentYear:'2025-26',amountMinor:5000})];
 const [card]=groupReceivedPaymentNotificationCards(rows);
 const result=buildReceivedPaymentSampleCertificate('user2',card);
 assert.ok(result);
 assert.equal(result.model.localPreview,true);
 assert.equal(result.model.totalMinor,17345);
 assert.equal(result.model.lines.length,2);
 assert.deepEqual(result.model.lines.map(line=>line.amountMinor),[12345,5000]);
 assert.deepEqual(result.model.assessmentYears,['2025-26','2026-27']);
 assert.equal(result.model.lines[0].recipientTin,'2'.repeat(13));
 assert.equal(result.receipt.isSimulatedDemo,true);
 assert.equal(isValidLocalSampleCertificateModel(result.model),true);
 assert.doesNotThrow(()=>assertReceivedPaymentSampleCertificateScope('user2',card,result));
});

test('sample certificate rejects initiated, invalid amount, mismatched recipient and mismatched parent evidence',()=>{
 const initiated=groupReceivedPaymentNotificationCards([notice(1,{paymentStatus:'SIMULATED_INITIATED'})])[0];
 assert.equal(buildReceivedPaymentSampleCertificate('user2',initiated),null);
 assert.throws(()=>groupReceivedPaymentNotificationCards([notice(1,{amountMinor:0 as never})]),/Invalid recipient allocation/);
 const [otherRecipient]=groupReceivedPaymentNotificationCards([notice(1,{recipientTin:'3'.repeat(13)})]);
 assert.equal(buildReceivedPaymentSampleCertificate('user2',otherRecipient),null);
 const [card]=groupReceivedPaymentNotificationCards([notice(1)]);
 const result=buildReceivedPaymentSampleCertificate('user2',card);
 assert.ok(result);
 assert.throws(()=>assertReceivedPaymentSampleCertificateScope('user3',card,result),/does not match/);
});
