import type {StoredReceivedPaymentNotice} from './demoReceivedPaymentNotices';

export type PopupNoticeRow=StoredReceivedPaymentNotice & {isDismissed?:boolean;dismissedAt?:string|null};

export type ReceivedPaymentCard = Readonly<{
  paymentId:string;
  rows:readonly PopupNoticeRow[];
  unreadEventIds:readonly string[];
  amountMinor:bigint;
  payerName:string|null;
  serviceCodes:readonly (string|null)[];
  assessmentYears:readonly string[];
  createdAt:string;
  completed:boolean;
}>;

/** Preview notification popups are for completed simulated payments only.
 * Keep this predicate at the preview feed boundary so authenticated notice
 * behavior and the independently accessible register remain unchanged. */
export function completedPreviewPaymentNotices(input:readonly PopupNoticeRow[]):PopupNoticeRow[]{
  return input.filter(row=>row.paymentStatus==='SIMULATED_SUCCESS');
}

/** Input must be the entire server-authorized recipient list, including read rows.
 * An unread allocation triggers the card; previously read allocations belonging to
 * that same transaction still count. Do not use payer totals or a TIN supplied by
 * the browser to derive entitlement. Conflicting evidence fails closed. */
export function groupReceivedPaymentNotificationCards(input:readonly PopupNoticeRow[]):ReceivedPaymentCard[]{
  const byPayment=new Map<string,Map<string,PopupNoticeRow>>();
  const byEvent=new Map<string,string>();
  for(const row of input){
    if(!row.paymentId||!row.eventId||!Number.isSafeInteger(row.amountMinor)||row.amountMinor<=0||
       !Number.isFinite(Date.parse(row.createdAt)))throw Error('Invalid recipient allocation');
    const key=JSON.stringify([row.paymentId,row.allocationId??row.eventId]);
    const previousKey=byEvent.get(row.eventId);
    if(previousKey&&previousKey!==key)throw Error('Conflicting recipient event');
    byEvent.set(row.eventId,key);
    const allocations=byPayment.get(row.paymentId)??new Map<string,PopupNoticeRow>();
    byPayment.set(row.paymentId,allocations);
    const previous=allocations.get(key);
    if(previous){
      if(previous.eventId!==row.eventId||previous.amountMinor!==row.amountMinor||
         previous.assessmentYear!==row.assessmentYear||previous.serviceCode!==row.serviceCode||
         previous.headId!==row.headId||previous.paymentStatus!==row.paymentStatus||
         previous.payerName!==row.payerName||previous.recipientTin!==row.recipientTin||
         previous.createdAt!==row.createdAt||previous.receiptReference!==row.receiptReference||
         previous.isRead!==row.isRead||previous.acknowledgedAt!==row.acknowledgedAt||
         previous.isDismissed!==row.isDismissed||previous.dismissedAt!==row.dismissedAt)
        throw Error('Conflicting recipient allocation');
      continue;
    }
    allocations.set(key,row);
  }
  const cards:ReceivedPaymentCard[]=[];
  for(const [paymentId,allocations] of byPayment){
    const rows=[...allocations.values()];
    // Legacy clients use read state. Independent-state clients use dismissal only.
    const unreadEventIds=rows.filter(row=>!(row.isDismissed??row.isRead)).map(row=>row.eventId);
    if(!unreadEventIds.length)continue;
    const names=[...new Set(rows.map(row=>row.payerName?.trim()).filter((name):name is string=>Boolean(name)))];
    if(names.length>1)throw Error('Conflicting facilitator identity');
    cards.push({paymentId,rows,unreadEventIds,
      amountMinor:rows.reduce((sum,row)=>sum+BigInt(row.amountMinor),0n),
      payerName:names[0]??null,serviceCodes:[...new Set(rows.map(row=>row.serviceCode))],
      assessmentYears:[...new Set(rows.map(row=>row.assessmentYear))].sort(),
      createdAt:rows.reduce((latest,row)=>Date.parse(row.createdAt)>Date.parse(latest)?row.createdAt:latest,rows[0].createdAt),
      completed:rows.every(row=>row.paymentStatus==='SIMULATED_SUCCESS')});
  }
  return cards.sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)||a.paymentId.localeCompare(b.paymentId));
}

/** Limit acknowledgement to events actually shown in this modal instance and
 * still present in the current owner-scoped unread feed. A polling refresh can
 * add new events while the list is hidden behind a certificate or case picker. */
export function visibleUnreadAcknowledgements(cards:readonly ReceivedPaymentCard[],shown:readonly string[]):string[]{
  const visible=new Set(shown);
  return [...new Set(cards.flatMap(card=>card.unreadEventIds).filter(id=>visible.has(id)))];
}
