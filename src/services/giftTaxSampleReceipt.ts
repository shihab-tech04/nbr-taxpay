import type {ChallanReceipt} from '../types/tax';
import type {GiftTaxPaymentInput,GiftTaxPaymentOutcome} from './giftTaxPaymentGateway';
import {giftTaxAssessmentYear} from './giftTaxDate';

/** Browser-local sample only. Never substitute a local receipt for SQL evidence. */
export function resolveGiftTaxReceipt(input:GiftTaxPaymentInput,
  outcome:GiftTaxPaymentOutcome,signedIn:boolean):ChallanReceipt|null {
  if(outcome.kind!=='SIMULATED_SUCCESS')return null;
  if(outcome.receipt)return outcome.receipt;
  if(signedIn)return null;
  const {donor,donee,giftAmountMinor,estimatedTaxMinor,giftDate,description,remarks}=input;
  const assessmentYear=giftTaxAssessmentYear(giftDate);
  if(assessmentYear===null)return null;
  const amount=estimatedTaxMinor/100;
  return {
    id:outcome.reference,challanNo:outcome.reference,tokenNumber:'SIMULATION',
    paymentCategory:'GIFT_TAX',assessmentYear,
    payerName:input.payer?.name??'',payerTin:input.payer?.tin??'',
    taxpayerName:donor.name,taxpayerTin:donor.tin,
    receiptMobile:input.payer?.phone,receiptEmail:input.payer?.email,
    noticeReference:input.payer?.noticeReference,paymentRemarks:remarks,
    giftDetails:{donor:{...donor},donee:{...donee},giftAmountMinor,estimatedTaxMinor,giftDate,description,remarks},
    isRepresentativePayment:false,taxZone:'—',taxCircle:'—',isWithholding:false,
    items:[{headId:0,economicCode:'SIM-GIFT',headNameEn:'Gift Tax',taxAmount:amount,
      penaltyAmount:0,surchargeAmount:0,interestAmount:0,totalAmount:amount}],
    totalAmount:amount,paymentMethod:outcome.method,gatewayTransactionId:outcome.reference,
    treasuryStatus:'INITIATED',taxCreditStatus:'NOT_APPLICABLE',
    createdAt:outcome.createdAt,isSimulatedDemo:true,
  };
}

/** Only the existing sample outcomes may open a non-official demonstration summary.
 * No official certificate model, financial settlement, government identifier or credit is produced.
 * A signed-in positive result must already have passed receipt readback in the existing adapter. */
export function giftTaxSampleDocumentKind(input:GiftTaxPaymentInput,
  outcome:GiftTaxPaymentOutcome,receipt:ChallanReceipt|null):'zero-review'|'payment-review'|null {
  if(!/^\d{12}$/.test(input.donor.tin)||!/^\d{12}$/.test(input.donee.tin)||
    input.donor.tin===input.donee.tin||!giftTaxAssessmentYear(input.giftDate)||
    !Number.isSafeInteger(input.giftAmountMinor)||input.giftAmountMinor<=0||
    !Number.isSafeInteger(input.estimatedTaxMinor)||input.estimatedTaxMinor<0)return null;
  if(outcome.kind==='SIMULATED_NO_TAX'&&input.estimatedTaxMinor===0)return 'zero-review';
  if(outcome.kind!=='SIMULATED_SUCCESS'||input.estimatedTaxMinor<=0||!receipt||
    receipt.isSimulatedDemo!==true||receipt.paymentCategory!=='GIFT_TAX'||
    receipt.challanNo!=='SIM-GIFT-'+input.idempotencyKey||receipt.challanNo!==outcome.reference||
    receipt.taxpayerTin!==input.donor.tin||receipt.giftDetails?.donee.tin!==input.donee.tin||
    receipt.giftDetails?.giftAmountMinor!==input.giftAmountMinor||
    receipt.giftDetails?.giftDate!==input.giftDate||
    receipt.giftDetails?.estimatedTaxMinor!==input.estimatedTaxMinor||
    Math.round(receipt.totalAmount*100)!==input.estimatedTaxMinor)return null;
  return 'payment-review';
}
