import type {ChallanReceipt} from '../types/tax';
import type {ReceivedPaymentCard} from './receivedPaymentNotificationCards';

/** The recipient endpoint must return only its scoped certificate projection.
 * This check does not establish authorization: it detects a mismatched response
 * before the document renderer or download can consume it. The original parent
 * ID and total alone are insufficient (two different recipients may owe equal
 * amounts). Never infer a missing allocation from the amount or payer name. */
export function assertRecipientCertificateScope(card:ReceivedPaymentCard,receipt:ChallanReceipt):void{
  const fail=():never=>{throw Error('Recipient certificate scope could not be verified');};
  const minor=Math.round(receipt.totalAmount*100);
  if(card.rows.some(row=>row.paymentStatus==='SIMULATED_INITIATED')||receipt.paymentTransactionId!==card.paymentId||!Number.isSafeInteger(minor)||
     BigInt(minor)!==card.amountMinor||receipt.isSimulatedDemo!==true||!receipt.completedAt||
     receipt.treasuryStatus!=='GATEWAY_SUCCESS'||!receipt.allocationItems?.length||
     receipt.allocationItems.length!==card.rows.length)fail();
  // The certificate must carry the reference of the exact recipient notice.
  // Missing historical references are not inferred from amounts or names.
  if(!receipt.challanNo?.trim()||card.rows.some(row=>
     row.receiptReference!==null&&row.receiptReference!==receipt.challanNo))fail();
  if(receipt.receiptEmail||receipt.receiptMobile||receipt.reusableAccountingLines?.length||
     receipt.travelDetails||receipt.giftDetails||receipt.paymentRemarks)fail();
  if(card.payerName&&receipt.payerName.trim()!==card.payerName)fail();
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
