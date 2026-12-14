import {recordedActivityCategoryLabel} from './activityRecordedCategory';
import {formatCurrency} from './numberFormat';
import {V11_PAYMENT_OPTIONS} from '../data/v11PaymentOptions';
import {formatSourceHeadSection} from '../data/v11SourceHeads';
import {formatUiDateTime} from '../utils/timeFormat';

/** The server resolves recipients from the existing fictional-profile capability. */
export type ReceivedPaymentNotice = {
  eventId:string; paymentId:string; allocationId:string|null;
  recipientTin:string|null; serviceCode:string|null; headId:string|null;
  assessmentYear:string; amountMinor:number; receiptReference:string|null;
  createdAt:string; isRead:false;
  /** Optional during original/V2 rollout; do not invent a missing payer or state. */
  payerName?:string|null; paymentStatus?:'SIMULATED_SUCCESS'|'SIMULATED_INITIATED';
};

/** Only an explicit persisted catalogue ID can resolve a section. A service
 * code alone cannot establish a head; absent or incompatible IDs stay unknown. */
export function receivedPaymentHeadLabel(notice:Pick<ReceivedPaymentNotice,'headId'|'serviceCode'>,language:'en'|'bn'){
  const unavailable=language==='bn'?'পাওয়া যায়নি':'Not available';
  if(!notice.headId||!/^\d+$/.test(notice.headId))return unavailable;
  const head=V11_PAYMENT_OPTIONS.find(option=>String(option.id)===notice.headId);
  if(!head||!(head.category===notice.serviceCode||notice.serviceCode==='OTHER_TAX_PAYMENT'))return unavailable;
  return formatSourceHeadSection(head.economicCode, 'source-section')+' — '+(language==='bn'?head.nameBn:head.nameEn);
}
export function receivedPaymentAccountLabel(language:'en'|'bn'){
  // The server has scoped the allocation to this account, not disclosed a
  // legal taxpayer name or TIN. Never infer either from the payer.
  return language==='bn'?'আপনার অ্যাকাউন্ট':'Your account';
}

export function receivedPaymentNoticePresentation(notice:Omit<ReceivedPaymentNotice,'isRead'>,language:'en'|'bn',verified=false){
  const bn=language==='bn';
  const completed=notice.paymentStatus==='SIMULATED_SUCCESS';
  const initiated=notice.paymentStatus==='SIMULATED_INITIATED';
  return {
    title:completed?(bn?'আপনার পক্ষ থেকে একটি পেমেন্ট করা হয়েছে':'A payment has been made on your behalf.'):
      initiated?(bn?'আপনার পক্ষ থেকে একটি পেমেন্ট শুরু হয়েছে':'A payment has been initiated on your behalf'):
      verified?(bn?'প্রাপ্ত পেমেন্টের বিজ্ঞপ্তি':'Received payment notice'):(bn?'প্রাপ্ত কর পরিশোধের বিজ্ঞপ্তি':'Received tax payment notice'),
    payer:notice.payerName?.trim()||(bn?'পেমেন্টকারীর নাম পাওয়া যায়নি':'Payer name unavailable'),
    category:recordedActivityCategoryLabel(notice.serviceCode,language),
    year:notice.assessmentYear,
    amount:formatCurrency(notice.amountMinor/100,language),
    reference:notice.receiptReference??notice.paymentId,
    dateTime:formatUiDateTime(notice.createdAt,language,{timeZone:'Asia/Dhaka'}),
    status:completed?(bn?'সম্পন্ন (সিমুলেটেড)':'Completed (simulated)'):initiated?(bn?'শুরু হয়েছে (সিমুলেটেড)':'Initiated (simulated)'):(bn?'নথিভুক্ত — নিষ্পত্তি নিশ্চিত নয়':'Recorded — settlement not confirmed'),
  };
}

/** Use the same calendar day as the displayed Dhaka timestamp, not the browser clock. */
export function receivedNoticeDhakaDay(timestamp:string):string {
  const parts=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Dhaka',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(timestamp));
  const get=(type:string)=>parts.find(part=>part.type===type)?.value??'';
  return get('year')+'-'+get('month')+'-'+get('day');
}
