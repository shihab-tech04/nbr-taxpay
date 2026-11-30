/** Store structured UI input in the existing single reason field. Never change the
 * report RPC contract, and never infer a category for previously saved reports. */
export const REPORT_REASONS = [
 {value:'I do not recognize this payment.',bn:'আমি এই পেমেন্টটি শনাক্ত করতে পারছি না।'},
 {value:'I did not authorize this payment.',bn:'আমি এই পেমেন্টের অনুমোদন দিইনি।'},
 {value:'The payment details are incorrect.',bn:'পেমেন্টের তথ্য সঠিক নয়।'},
 {value:'Other reason.',bn:'অন্যান্য কারণ।'},
] as const;
export const REPORT_DETAILS_MAX=500;
export function buildReportReason(selection:string,details:string):string|null{
 if(!REPORT_REASONS.some(option=>option.value===selection)||details.length>REPORT_DETAILS_MAX)return null;
 const extra=details.trim();
 const reason=selection+(extra?'\n'+extra:'');
 return reason.length>=10&&reason.length<=1000?reason:null;
}
