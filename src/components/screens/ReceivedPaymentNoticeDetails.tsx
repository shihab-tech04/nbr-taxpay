import type {ReceivedPaymentNotice} from '../../services/demoReceivedPaymentNotices';
import {receivedPaymentNoticePresentation} from '../../services/receivedPaymentNoticePresentation';
import {formatUiDateTime} from '../../utils/timeFormat';

export function ReceivedPaymentNoticeDetails({notice,language,variant='notice',showPaymentStatus=true}:{notice:Omit<ReceivedPaymentNotice,'isRead'>;language:'en'|'bn';variant?:'notice'|'report';showPaymentStatus?:boolean}){
  const bn=language==='bn';
  const details=receivedPaymentNoticePresentation(notice,language);
  const formattedDateTime=formatUiDateTime(notice.createdAt,language,{timeZone:'Asia/Dhaka'})||details.dateTime;
  if(variant==='report')return <><dl className="divide-y divide-taxpay-border rounded-lg border border-taxpay-border text-sm">
    <div className="grid grid-cols-1 gap-1 px-3 py-2 sm:grid-cols-2"><dt>{bn?'পেমেন্ট রেফারেন্স নম্বর':'Payment reference number'}</dt><dd className="break-all">{details.reference}</dd></div>
    <div className="grid grid-cols-1 gap-1 px-3 py-2 sm:grid-cols-2"><dt>{bn?'পেমেন্টের তারিখ ও সময়':'Payment date and time'}</dt><dd><time dateTime={notice.createdAt}>{formattedDateTime}</time></dd></div>
    <div className="grid grid-cols-1 gap-1 px-3 py-2 sm:grid-cols-2"><dt>{bn?'করের ধরন':'Tax type'}</dt><dd>{details.category}</dd></div>
    <div className="grid grid-cols-1 gap-1 px-3 py-2 sm:grid-cols-2"><dt>{bn?'করবর্ষ':'Assessment year'}</dt><dd>{details.year}</dd></div>
    <div className="grid grid-cols-1 gap-1 px-3 py-2 sm:grid-cols-2"><dt>{bn?'পেমেন্টের পরিমাণ':'Payment amount'}</dt><dd className="font-semibold">{details.amount}</dd></div>
    <div className="grid grid-cols-1 gap-1 px-3 py-2 sm:grid-cols-2"><dt>{bn?'যার মাধ্যমে পরিশোধ করা হয়েছে':'Facilitated by'}</dt><dd>{details.payer}</dd></div>
  </dl>{showPaymentStatus&&<p className="text-sm">{bn?'পেমেন্টের অবস্থা':'Payment status'}: {details.status}</p>}</>;
  return <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
    <div><dt>{bn?'যার মাধ্যমে পরিশোধ করা হয়েছে':'Facilitated by'}</dt><dd>{details.payer}</dd></div>
    <div><dt>{bn?'করের ধরন':'Tax type'}</dt><dd>{details.category}</dd></div>
    <div><dt>{bn?'করবর্ষ':'Assessment year'}</dt><dd>{details.year}</dd></div>
    <div><dt>{bn?'পেমেন্টের পরিমাণ':'Payment amount'}</dt><dd className="mt-1 break-words"><span data-testid="received-notice-amount" className="text-xl font-semibold tabular-nums">{details.amount}</span></dd></div>
    <div><dt>{bn?'পেমেন্ট রেফারেন্স নম্বর':'Payment reference number'}</dt><dd className="break-all">{details.reference}</dd></div>
    <div><dt>{bn?'তারিখ ও সময়':'Date and time'}</dt><dd><time dateTime={notice.createdAt}>{formattedDateTime}</time></dd></div>
    <div><dt>{bn?'পেমেন্টের অবস্থা':'Payment status'}</dt><dd><span data-testid="received-notice-status" className="mt-1 inline-flex max-w-full rounded-full border border-taxpay-border px-3 py-1 text-sm font-semibold text-taxpay-text">{details.status}</span></dd></div>
  </dl>;
}
