import type {ChallanReceipt} from '../types/tax';
import type {ReceivedPaymentCard} from './receivedPaymentNotificationCards';

/** The recipient endpoint must return only its scoped certificate projection.
 * This check does not establish authorization: it detects a mismatched response
 * before the document renderer or download can consume it. The original parent
 * ID and total alone are insufficient (two different recipients may owe equal
 * amounts). Never infer a missing allocation from the amount or payer name. */
export function assertRecipientCertificateScope(card:ReceivedPaymentCard,receipt:ChallanReceipt,authenticated=false):void{
  const fail=():never=>{throw Error('Recipient certificate scope could not be verified');};
  const minor=Math.round(receipt.totalAmount*100);
  if(card.rows.some(row=>row.paymentStatus==='SIMULATED_INITIATED')||receipt.paymentTransactionId!==card.paymentId||!Number.isSafeInteger(minor)||
     BigInt(minor)!==card.amountMinor||receipt.isSimulatedDemo!==true||!receipt.completedAt||
     receipt.treasuryStatus!=='GATEWAY_SUCCESS')fail();
  // The certificate must carry the reference of the exact recipient notice.
  // Missing historical references are not inferred from amounts or names.
  if(!receipt.challanNo?.trim()||card.rows.some(row=>
     row.receiptReference!==null&&row.receiptReference!==receipt.challanNo))fail();
  if(receipt.receiptEmail||receipt.receiptMobile||receipt.reusableAccountingLines?.length||
     receipt.travelDetails||receipt.giftDetails||receipt.paymentRemarks)fail();
  if(card.payerName&&receipt.payerName.trim()!==card.payerName)fail();
  // A verified single saved-TIN Return has no allocation ID. Require the
  // exact server-issued legacy event, recipient TIN, head, year and reference.
  if(receipt.paymentCategory==='TAX_WITH_RETURN'&&!receipt.allocationItems){
    const row=card.rows[0];const head=receipt.items[0];
    if(card.rows.length!==1||!row||row.eventId!==card.paymentId+':legacy:1'||
       row.allocationId!==null||row.serviceCode!=='TAX_WITH_RETURN'||row.headId!=='125'||
       row.paymentStatus!=='SIMULATED_SUCCESS'||!receipt.taxpayerTin||
       !/^\d{12,13}$/.test(receipt.taxpayerTin)||
       (row.recipientTin===null?!authenticated:receipt.taxpayerTin!==row.recipientTin)||
       !row.receiptReference||receipt.challanNo!==row.receiptReference||
       receipt.assessmentYear!==row.assessmentYear||receipt.payerTin||
       receipt.isRepresentativePayment!==true||receipt.isWithholding||
       receipt.taxCreditStatus!=='PENDING_RECONCILIATION'||receipt.items.length!==1||!head||
       head.headId!==125||Math.round(head.totalAmount*100)!==row.amountMinor||
       [head.taxAmount,head.penaltyAmount,head.surchargeAmount,head.interestAmount].some(a=>!Number.isFinite(a)||a<0)||
       Math.round((head.taxAmount+head.penaltyAmount+head.surchargeAmount+head.interestAmount)*100)!==row.amountMinor||
       !head.headNameEn?.trim()||!head.economicCode?.trim()||
       !receipt.taxpayerName?.trim())fail();
    return;
  }
  if(!receipt.allocationItems?.length||receipt.allocationItems.length!==card.rows.length)fail();
  const rows=new Map(card.rows.map(row=>[row.allocationId,row]));
  if(rows.has(null)||rows.size!==card.rows.length)fail();
  const seen=new Set<string>();
  for(const allocation of receipt.allocationItems??[]){
    const id=allocation.allocationId;
    const row=id?rows.get(id):undefined;
    if(!id||seen.has(id)||!row||allocation.amountMinor!==row.amountMinor||
       allocation.assessmentYear!==row.assessmentYear||
       (row.recipientTin!==null&&allocation.taxpayerTin!==row.recipientTin))fail();
    seen.add(id!);
  }
  if(seen.size!==rows.size)fail();
  // Any extra itemized data must be exactly aligned to the scoped rows;
  // a payer-wide snapshot must never pass the scoped response boundary.
  if(receipt.items.length>0&&
      (receipt.items.length!==receipt.allocationItems?.length||
       receipt.items.some((item,i)=>{
         const a=receipt.allocationItems![i];const row=rows.get(a.allocationId??null);
         return !row||String(item.headId)!==row.headId||
           Math.round(item.totalAmount*100)!==a.amountMinor||
           item.headNameEn!==a.paymentServiceEn||
           (a.economicCode!==undefined&&item.economicCode!==a.economicCode);
       })))fail();
}
