import {TaxPayTransactionGrid,TransactionSummaryCell,TransactionPartyCell,TransactionDateAyCell} from '../ui/TaxPayTransactionGrid';
import {PaymentStatusBadge} from '../ui/PaymentStatusBadge';
import {CorrectionRequestDetailsModal} from '../ui/CorrectionRequestDetailsModal';
import React, {useEffect,useState} from 'react';
import {supabase} from '../../services/supabaseClient';
import {claimPendingOfficeCorrections} from '../../services/officeCorrectionClaim';
import {getStorySessionId} from '../../services/simulatedPaymentStory';
import {sameAuthenticatedOwner} from '../../services/secureWorkspacePolicy';
import {validateCorrectionInquiry, type ProposedAttributionField, type CorrectionCaseKind} from '../../services/correctionInquiryValidation';
import {readReceivedPaymentCaseIntent,clearReceivedPaymentCaseIntent,receivedAllocationForReference} from '../../services/receivedPaymentCaseIntent';
import {
  buildPaymentStatusHistory,
  canonicalPaymentStatusLabel,
  formatReadableAssessmentYear,
  formatReadablePaymentHead,
  isPendingCanonicalStatus,
  isReportCaseKind,
  resolveCaseLifecycleStatus,
  type CorrectionFieldDiff,
} from '../../services/paymentStatusLifecycle';
import {UiButton,UiInput,UiTextarea,UiSelect} from '../ui/Controls';
import {TaxpayerPageHeading,TaxpayerPageShell} from '../layout/TaxpayerPageStructure';
import {TaxPayActiveFilterChips,TaxPayOfficeRegisterFilters,TaxPayOfficeRegisterFooter,TaxPayOfficeRegisterToolbar,TaxPayTableState} from '../ui/TaxPayDataTable';
import {useTaxState} from '../../services/taxState';
import {formatUiDateTime} from '../../utils/timeFormat';
import {countActiveTableFilters,downloadTableCsv} from '../../utils/unifiedTableHelpers';

type Row=Readonly<{
 inquiry_id:string; original_reference:string; case_kind:CorrectionCaseKind; evidence_state:string; created_at:string;
 reason:string; requested_outcome:string; evidence_note?:string|null; change_kind:ProposedAttributionField|null; old_value:string|null; new_value:string|null;
 office_review_state:string|null; office_review_revision:number|null; office_review_updated_at:string|null;
 origin_system?:'TAXPAY_SQL'|'OFFICE_SQL';
}>;

type CorrectionHistoryEvent=Readonly<{
 inquiry_id:string;event_id:string;event_kind:string;revision:number;action_code:string;
 actor_role:string;source_system:string;previous_state:string|null;next_state:string|null;
 reason:string;occurred_at:string;
}>;

type Props={readonly authenticatedUserId:string;readonly language:'en'|'bn';readonly dashboard?:boolean;
 readonly embedded?:boolean;readonly prefilledOriginalReference?:string;readonly lockOriginalReference?:boolean;
 readonly targetAllocationId?:string};
const t={
 en:{
 title:'Request a review of an original reference',
 intro:'Private, unverified inquiry only. This does not open a financial correction case or change a payment, challan, withholding credit or ledger.',
 ref:'Original payment reference (must match your linked payment history)',
  caseType:'Request type',caseCorrection:'Correction review',caseUnsolicited:'Report an unsolicited payment',reportReason:'Why was this payment unsolicited?',
 reason:'Reason for requesting a correction review',
 outcome:'What outcome are you requesting?',evidenceNote:'Supporting evidence or document details (optional, not verified)',
 select:'Proposed attribution field (optional)', none:'No attribution change', old:'Original value (user supplied)', newValue:'Requested value (unverified)',
 submit:'Save evidence-pending inquiry',
 saved:'Inquiry saved. Claimant and receipt ownership remain unverified; no financial correction was performed.',
 savedHistoryFail:'Inquiry saved, but its private history could not be refreshed. Retry to confirm its status.',
 fail:'Unable to save or load inquiry. No financial record changed.',
 auth:'Your authenticated session does not match the requester.',
 history:'My review inquiries',
 empty:'No correction inquiries for this account.',
 state:'Pending evidence — not an approved correction', focusedCase:'Opened the correction case linked from this notification.',
 focusedCaseUnavailable:'This correction case is not available to the logged-in account.',
 officeReview:'Office review status',
 officeReviewUpdated:'Last updated by Office',officeReviewRevision:'Review revision',
 officeReviewStates:{PENDING_OFFICER:'Waiting for Office review',MAKER_ACKNOWLEDGED:'Maker acknowledged',REVIEWER_VERIFIED:'Reviewer verified',APPROVER_CLOSED:'Review closed — no financial record changed',APPROVED:'Review approved — no financial record changed',REJECTED:'Review rejected — no financial record changed'},
 statusUnavailable:'Status unavailable',details:'Request details',reasonLabel:'Reason provided',outcomeLabel:'Requested outcome',
 changeLabel:'Unverified attribution proposal',oldValueLabel:'Previous value (unverified)',newValueLabel:'Requested value (unverified)',
 changeKinds:{ASSESSMENT_YEAR:'Assessment year',CIRCLE:'Circle',PAYMENT_HEAD:'Payment head',ATTRIBUTION:'Payment attribution'},
 loading:'Loading private inquiries…',retry:'Retry loading inquiries',historyRefreshed:'Private inquiry history refreshed.',reviewHistory:'Correction history',reviewHistoryUnavailable:'Correction history is unavailable. Retry to refresh this request.',reviewHistoryEmpty:'No recorded review events are available for this request.',historyActor:'Actor',historySource:'Source',historyRevision:'Revision',historyState:'Status',historyReason:'Office decision reason',historyActions:{SUBMITTED:'Inquiry submitted',OFFICE_INITIATED:'Office initiated correction review',MAKER_ACKNOWLEDGE:'Maker acknowledged',REVIEWER_VERIFY:'Reviewer verified',APPROVER_CLOSE:'Approver closed',APPROVE:'Review approved',REJECT:'Review rejected'},historyActors:{TAXPAYER:'You',MAKER:'Office Maker',REVIEWER:'Office Reviewer',APPROVER:'Office Approver',SUPER_ADMIN:'Office Super Admin'},historySources:{TAXPAY_SQL:'TaxPay SQL',OFFICE_SQL:'Office SQL'},notLinked:'No payment in your linked account matches this reference. Check it or use the account that owns the payment.'
 },
 bn:{
 title:'মূল রেফারেন্স পর্যালোচনার অনুরোধ',
 intro:'শুধু ব্যক্তিগত যাচাইবিহীন অনুসন্ধান। এটি আর্থিক সংশোধনী মামলা নয়; অর্থ পরিশোধ, চালান বা লেজার ক্রেডিট পরিবর্তন করে না।',
 ref:'মূল পরিশোধ রেফারেন্স (আপনার সংযুক্ত পেমেন্ট ইতিহাসের সঙ্গে মিলতে হবে)',
  caseType:'অনুরোধের ধরন',caseCorrection:'সংশোধন পর্যালোচনা',caseUnsolicited:'অনুরোধ ছাড়াই হওয়া পরিশোধের প্রতিবেদন',reportReason:'কেন এই পরিশোধটি অনাকাঙ্ক্ষিত?',
 reason:'সংশোধন পর্যালোচনার কারণ',
 outcome:'কী ফলাফল চান?',evidenceNote:'সহায়ক প্রমাণ বা নথির বিবরণ (ঐচ্ছিক, যাচাই করা হয়নি)',
 select:'পরিবর্তনের ক্ষেত্র (ঐচ্ছিক)', none:'পরিশোধের তথ্য পরিবর্তনের অনুরোধ নেই',old:'পূর্বের তথ্য (নিজের দেওয়া)', newValue:'প্রস্তাবিত তথ্য (যাচাই হয়নি)',
 submit:'প্রমাণের অপেক্ষায় থাকা অনুসন্ধান সংরক্ষণ করুন',
 saved:'অনুসন্ধান সংরক্ষিত। দাবিদার ও রসিদের মালিকানা যাচাই হয়নি; কোনো আর্থিক সংশোধন হয়নি।',
 savedHistoryFail:'অনুসন্ধান সংরক্ষিত হয়েছে, কিন্তু ব্যক্তিগত ইতিহাস নতুন করে লোড করা যায়নি। অবস্থা নিশ্চিত করতে আবার চেষ্টা করুন।',
 fail:'অনুসন্ধান সংরক্ষণ বা লোড সম্ভব নয়। আর্থিক তথ্য বদলায়নি।',
 auth:'লগইন করা অ্যাকাউন্ট ও আবেদনকারী মিলতে হবে।',
 history:'আমার পর্যালোচনার অনুসন্ধান',
 empty:'এই অ্যাকাউন্টে কোনো অনুসন্ধান নেই।',
 state:'প্রমাণের অপেক্ষায় — অনুমোদিত সংশোধন নয়', focusedCase:'এই বিজ্ঞপ্তির সঙ্গে যুক্ত সংশোধন মামলাটি খোলা হয়েছে।',
 focusedCaseUnavailable:'এই সংশোধন মামলা লগইন করা অ্যাকাউন্টে পাওয়া যায়নি।',
 officeReview:'অফিস পর্যালোচনার অবস্থা',
 officeReviewUpdated:'অফিসের সর্বশেষ হালনাগাদ',officeReviewRevision:'পর্যালোচনা সংস্করণ',
 officeReviewStates:{PENDING_OFFICER:'অফিস পর্যালোচনার অপেক্ষায়',MAKER_ACKNOWLEDGED:'মেকার গ্রহণ করেছেন',REVIEWER_VERIFIED:'রিভিউয়ার যাচাই করেছেন',APPROVER_CLOSED:'পর্যালোচনা বন্ধ — আর্থিক রেকর্ড বদলায়নি',APPROVED:'পর্যালোচনা অনুমোদিত — আর্থিক রেকর্ড বদলায়নি',REJECTED:'পর্যালোচনা প্রত্যাখ্যাত — আর্থিক রেকর্ড বদলায়নি'},
 statusUnavailable:'অবস্থা অনুপলব্ধ',details:'অনুরোধের বিবরণ',reasonLabel:'প্রদত্ত কারণ',outcomeLabel:'অনুরোধের ফলাফল',
 changeLabel:'যাচাই না হওয়া পরিচিতি প্রস্তাব',oldValueLabel:'পূর্বের মান (যাচাই হয়নি)',newValueLabel:'অনুরোধের মান (যাচাই হয়নি)',
 changeKinds:{ASSESSMENT_YEAR:'করবর্ষ',CIRCLE:'কর সার্কেল',PAYMENT_HEAD:'কর খাত',ATTRIBUTION:'পরিশোধের পরিচিতি'},
 loading:'ব্যক্তিগত অনুসন্ধান লোড হচ্ছে…',retry:'অনুসন্ধান আবার লোড করুন',historyRefreshed:'ব্যক্তিগত অনুসন্ধানের ইতিহাস হালনাগাদ হয়েছে।',reviewHistory:'সংশোধনের ইতিহাস',reviewHistoryUnavailable:'সংশোধনের ইতিহাস পাওয়া যাচ্ছে না। এই অনুরোধের তথ্য আবার হালনাগাদ করুন।',reviewHistoryEmpty:'এই অনুরোধের কোনো পর্যালোচনা ঘটনা নেই।',historyActor:'কর্তা',historySource:'উৎস',historyRevision:'সংস্করণ',historyState:'অবস্থা',historyReason:'অফিসের সিদ্ধান্তের কারণ',historyActions:{SUBMITTED:'অনুসন্ধান জমা হয়েছে',OFFICE_INITIATED:'অফিস থেকে সংশোধন পর্যালোচনা শুরু হয়েছে',MAKER_ACKNOWLEDGE:'মেকার গ্রহণ করেছেন',REVIEWER_VERIFY:'রিভিউয়ার যাচাই করেছেন',APPROVER_CLOSE:'অ্যাপ্রুভার বন্ধ করেছেন',APPROVE:'পর্যালোচনা অনুমোদিত',REJECT:'পর্যালোচনা প্রত্যাখ্যাত'},historyActors:{TAXPAYER:'আপনি',MAKER:'অফিস মেকার',REVIEWER:'অফিস রিভিউয়ার',APPROVER:'অফিস অ্যাপ্রুভার',SUPER_ADMIN:'অফিস সুপার অ্যাডমিন'},historySources:{TAXPAY_SQL:'TaxPay SQL',OFFICE_SQL:'Office SQL'},notLinked:'আপনার সংযুক্ত অ্যাকাউন্টে এই রেফারেন্সের কোনো পরিশোধ পাওয়া যায়নি। রেফারেন্স যাচাই করুন অথবা যে অ্যাকাউন্টে পেমেন্টটি রয়েছে সেটিতে লগইন করুন।'
 }
} as const;

export const CorrectionInquiries:React.FC<Props>=({authenticatedUserId,language,dashboard=false,embedded=false,
 prefilledOriginalReference,lockOriginalReference=false,targetAllocationId})=>{
 const labels=t[language];
 const {routeParams}=useTaxState();
 // Navigation from a payment row is a form hint, never proof of tax ownership.
 const routeOriginalReference=typeof routeParams?.originalReference==='string'
  ?routeParams.originalReference.slice(0,80):null;
 const candidateInquiryId=routeParams?.inquiryId;
 const selectedInquiryId=typeof candidateInquiryId==='string'&&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(candidateInquiryId)
   ?candidateInquiryId:null;
 // The notice selection is an untrusted form hint, never taxpayer ownership.
 // SQL independently matches the signed-in UID to the original allocation.
 const [receivedIntent,setReceivedIntent]=useState(()=>readReceivedPaymentCaseIntent());
 const [caseKind,setCaseKind]=useState<CorrectionCaseKind>(embedded?'CORRECTION_REVIEW':receivedIntent?.caseKind??'CORRECTION_REVIEW');
 const [originalReference,setOriginalReference]=useState(prefilledOriginalReference?.slice(0,80)??receivedIntent?.originalReference??routeOriginalReference??'');
 useEffect(()=>{
  if(prefilledOriginalReference!==undefined){setOriginalReference(prefilledOriginalReference.slice(0,80));return;}
  if(routeOriginalReference&&!receivedIntent)setOriginalReference(routeOriginalReference);
 },[prefilledOriginalReference,routeOriginalReference,receivedIntent]);
 const [reason,setReason]=useState('');
 const [evidenceNote,setEvidenceNote]=useState('');
 const [desiredOutcome,setDesiredOutcome]=useState('');
 const [changeKind,setChangeKind]=useState<ProposedAttributionField|''>('');
 const [previousValue,setPreviousValue]=useState('');
 const [proposedValue,setProposedValue]=useState('');
 const [loading,setLoading]=useState(true);
 const [loadError,setLoadError]=useState(false);
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState('');
 const [rows,setRows]=useState<readonly Row[]>([]);
 const [viewedInquiry,setViewedInquiry]=useState<{owner:string;id:string}|null>(null);
 const viewed=viewedInquiry?.owner===authenticatedUserId?rows.find(row=>row.inquiry_id===viewedInquiry.id):undefined;
 const [reviewHistory,setReviewHistory]=useState<readonly CorrectionHistoryEvent[]>([]);
 const [reviewHistoryError,setReviewHistoryError]=useState(false);
 const [historySearch,setHistorySearch]=useState('');
 const [filtersOpen,setFiltersOpen]=useState(false);
 const [caseKindFilter,setCaseKindFilter]=useState<'all'|CorrectionCaseKind>('all');
 const [statusFilter,setStatusFilter]=useState('all');
 const load=async(isActive:()=>boolean):Promise<boolean>=>{
  if(!supabase) throw new Error(labels.fail);
  const {data:who,error:idError}=await supabase.auth.getUser();
  if(idError||!sameAuthenticatedOwner(who.user?.id,authenticatedUserId))throw new Error(labels.auth);
  // Office-initiated cases are claimed only by an authenticated owner
  // passing the SQL ownership guard. Earlier schemas may lack this RPC.
  await claimPendingOfficeCorrections(supabase);
  // F-094 category and Office review state coexist across ordered migrations.
  // Missing columns alone may fall back; access/ownership errors must fail.
  const base='inquiry_id,original_reference,evidence_state,created_at,reason,requested_outcome,change_kind,old_value,new_value';
  const office=',office_review_state,office_review_revision,office_review_updated_at';
  const projections=[`${base},evidence_note,case_kind,origin_system${office}`,`${base},evidence_note,case_kind${office}`,`${base},case_kind${office}`,`${base}${office}`,`${base},case_kind`,base] as const;
  const readRows=async(focusId?:string):Promise<Row[]>=>{
   for(const projection of projections){
    const query=supabase!.from('taxpay_correction_inquiries').select(projection).eq('requester_uid',authenticatedUserId);
    const result=focusId?await query.eq('inquiry_id',focusId).maybeSingle():
     await query.order('created_at',{ascending:false}).limit(50);
    if(!result.error){
     const raw=focusId?(result.data?[result.data]:[]):result.data??[];
     return (raw as unknown as Partial<Row>[]).map(row=>({
      ...row,case_kind:row.case_kind??'CORRECTION_REVIEW',
      evidence_note:row.evidence_note??null,origin_system:row.origin_system??'TAXPAY_SQL',
      office_review_state:row.office_review_state??null,
      office_review_revision:row.office_review_revision??null,
      office_review_updated_at:row.office_review_updated_at??null,
     })) as Row[];
    }
    if(!['42703','PGRST204'].includes(result.error.code??'')||
      !/evidence_note|origin_system|case_kind|office_review_state|office_review_revision|office_review_updated_at/i.test(result.error.message??''))throw result.error;
   }
   throw new Error(labels.fail);
  };
  let ownedRows=await readRows();

  if(selectedInquiryId&&!ownedRows.some(row=>row.inquiry_id===selectedInquiryId)){
   const focusRows=await readRows(selectedInquiryId);
   if(focusRows.length)ownedRows=[...focusRows,...ownedRows];
  }
  const {data:stillSignedIn,error:stillSignedInError}=await supabase.auth.getUser();
  if(stillSignedInError||!sameAuthenticatedOwner(stillSignedIn.user?.id,authenticatedUserId))throw new Error(labels.auth);
  if(!isActive())return false;
  setRows(ownedRows);
  if(ownedRows.length===0){
   setReviewHistory([]);
   setReviewHistoryError(false);
   return true;
  }
  const {data:events,error:eventsError}=await supabase.rpc('taxpay_correction_my_history',{p_limit:50});
  if(!isActive())return false;
  if(eventsError){
   setReviewHistory([]);
   setReviewHistoryError(true);
   return false;
  }
  setReviewHistory((events??[]) as CorrectionHistoryEvent[]);
  setReviewHistoryError(false);
  return true;
 };
 useEffect(()=>{
  let active=true;setRows([]);setReviewHistory([]);setReviewHistoryError(false);setLoading(true);setLoadError(false);
  const refresh=()=>load(()=>active).catch(()=>{if(active){setMessage(labels.fail);setLoadError(true)}})
   .finally(()=>{if(active)setLoading(false)});
  void refresh();
  const timer=window.setInterval(()=>void refresh(),15000);
  return ()=>{active=false;window.clearInterval(timer);};
 },[authenticatedUserId,selectedInquiryId]);
 const retryLoad=async()=>{
  if(loading)return;
  setLoading(true);setLoadError(false);setMessage('');
  try{const historyLoaded=await load(()=>true);setLoadError(false);setMessage(historyLoaded?labels.historyRefreshed:labels.reviewHistoryUnavailable)}
  catch{setLoadError(true);setMessage(labels.fail)}
  finally{setLoading(false)}
 };
 const submit=async(e:React.FormEvent)=>{
  e.preventDefault();if(!supabase||busy)return;
  const change=changeKind?{field:changeKind,previousValue,proposedValue}:null;
  const checked=validateCorrectionInquiry({caseKind,originalReference,reason,desiredOutcome,change,evidenceNote});
  if(checked.error){setMessage(checked.error);return;}
  setBusy(true);setMessage('');
  let persisted=false;
  try{
   const {data:who,error:idError}=await supabase.auth.getUser();
   if(idError||!sameAuthenticatedOwner(who.user?.id,authenticatedUserId)){setMessage(labels.auth);return;}
   // A beneficiary's received allocation is not the payer's browser session.
   // Skip payer-only history claims for an exact notice allocation and allow
   // the existing SQL trigger to verify the recipient's Auth-owned TIN link.
   // For ordinary correction inquiries, retain the legacy payer claim flow.
   const recipientAllocation=targetAllocationId?.trim()||receivedAllocationForReference(receivedIntent,originalReference);
   if(!recipientAllocation){
     const {error:sessionClaimError}=await supabase.rpc('taxpay_claim_story1_session',{p_session_id:getStorySessionId()});
     if(sessionClaimError){setMessage(labels.fail);return;}
     const {error:walkinClaimError}=await supabase.rpc('taxpay_claim_walkin_payer_payments');
     if(walkinClaimError){setMessage(labels.fail);return;}
   }
   const {error}=await supabase.from('taxpay_correction_inquiries').insert({
     requester_uid:authenticatedUserId,
     original_reference:originalReference.trim(),
     // Bind to the exact notified allocation where applicable, but only when
     // the form still matches the original handoff. The SQL trigger is authoritative.
     ...(recipientAllocation?{target_allocation_id:recipientAllocation}:{}),
      ...(caseKind==='UNSOLICITED_PAYMENT_REPORT'?{case_kind:caseKind}:{}),
     reason:reason.trim(),
     requested_outcome:desiredOutcome.trim(),
     ...(evidenceNote.trim()?{evidence_note:evidenceNote.trim()}:{}),
     ...(change ? {change_kind:change.field,old_value:change.previousValue.trim(),new_value:change.proposedValue.trim()}: {})
   });
   if(error){
    const detail=typeof error.message==='string'?error.message:'';
    setMessage(detail.includes('CORRECTION_ORIGINAL_PAYMENT_NOT_LINKED')?labels.notLinked:labels.fail);
    return;
   }
   persisted=true;
   if(!embedded){clearReceivedPaymentCaseIntent();setReceivedIntent(null);}
   setCaseKind('CORRECTION_REVIEW');setOriginalReference(prefilledOriginalReference?.slice(0,80)??'');
   setReason('');setEvidenceNote('');setDesiredOutcome('');setChangeKind('');setPreviousValue('');setProposedValue('');
   try{const historyLoaded=await load(()=>true);setLoadError(false);if(!historyLoaded){setMessage(labels.savedHistoryFail);return;}}
   catch{setLoadError(true);setMessage(labels.savedHistoryFail);return;}
   setMessage(labels.saved);
  }catch{if(persisted){setLoadError(true);setMessage(labels.savedHistoryFail)}else setMessage(labels.fail)}finally{setBusy(false);}
 };
 const resolveRowStatus=(r:Row)=>resolveCaseLifecycleStatus({
  caseKind:r.case_kind,
  officeSyncState:'ACKNOWLEDGED',
  reviewState:r.office_review_state??'PENDING_OFFICER',
 });
 const needle=historySearch.trim().toLocaleLowerCase();
 const matchingRows=rows.filter(r=>{
  if(selectedInquiryId&&r.inquiry_id!==selectedInquiryId)return false;
  if(caseKindFilter!=='all'&&r.case_kind!==caseKindFilter)return false;
  const rowStatus=resolveRowStatus(r);
  if(statusFilter!=='all'&&rowStatus!==statusFilter)return false;
  return !needle || [r.original_reference,r.reason,r.requested_outcome,r.evidence_note??'',r.evidence_state,
   r.office_review_state??'',canonicalPaymentStatusLabel(rowStatus,language)].some(value=>value.toLocaleLowerCase().includes(needle));
 });
 const availableStatuses=[...new Set(rows.map(resolveRowStatus))];
 const focusedCaseExists=selectedInquiryId!==null&&rows.some(row=>row.inquiry_id===selectedInquiryId);
  const reasonCount=Array.from(reason).length;
  const form=<form onSubmit={submit} className="taxpay-correction-form space-y-5">
   <fieldset className="taxpay-correction-group space-y-3">
    <legend className="taxpay-correction-group__legend">{language==='bn'?'পরিশোধের বিবরণ':'Payment details'}</legend>
    {!embedded&&<label className="block text-sm font-semibold text-taxpay-text">{labels.caseType}
     <UiSelect value={caseKind} onChange={e=>setCaseKind(e.target.value as CorrectionCaseKind)} className="mt-2" data-testid="correction-case-type">
      <option value="CORRECTION_REVIEW">{labels.caseCorrection}</option>
      <option value="UNSOLICITED_PAYMENT_REPORT">{labels.caseUnsolicited}</option>
     </UiSelect>
    </label>}
    <label className="block text-sm font-semibold text-slate-800">{labels.ref}
     <UiInput required minLength={6} maxLength={80} value={originalReference}
      onChange={e=>{if(!lockOriginalReference)setOriginalReference(e.target.value);}}
      readOnly={lockOriginalReference} aria-readonly={lockOriginalReference||undefined}
      data-testid="correction-original-reference"
      className="mt-2" placeholder={language==='bn'?'যেমন TPAY-REF-123456':'e.g. TPAY-REF-123456'} autoComplete="off"/>
    </label>
   </fieldset>
   <fieldset className="taxpay-correction-group space-y-3">
    <legend className="taxpay-correction-group__legend">{language==='bn'?'প্রস্তাবিত সংশোধন':'Requested changes'}</legend>
    <label className="block text-sm font-semibold text-slate-800">{labels.select}
     <UiSelect value={changeKind} onChange={e=>{setChangeKind(e.target.value as ProposedAttributionField|'');setPreviousValue('');setProposedValue('');}} className="mt-2">
      <option value="">{labels.none}</option>
      <option value="ASSESSMENT_YEAR">{language==='bn'?'করবর্ষ':'Assessment year'}</option>
      <option value="CIRCLE">{language==='bn'?'কর সার্কেল':'Circle'}</option>
      <option value="PAYMENT_HEAD">{language==='bn'?'কর খাত':'Payment head'}</option>
      <option value="ATTRIBUTION">{language==='bn'?'পরিশোধের পরিচিতি':'Payment attribution'}</option>
     </UiSelect>
    </label>
    {changeKind&&<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
     <label className="block text-sm font-semibold text-slate-800">{labels.old}
      <UiInput required maxLength={120} value={previousValue} onChange={e=>setPreviousValue(e.target.value)} className="mt-2"/>
     </label>
     <label className="block text-sm font-semibold text-slate-800">{labels.newValue}
      <UiInput required maxLength={120} value={proposedValue} onChange={e=>setProposedValue(e.target.value)} className="mt-2"/>
     </label>
    </div>}
   </fieldset>
   <fieldset className="taxpay-correction-group space-y-3">
    <legend className="taxpay-correction-group__legend">{language==='bn'?'কারণ ও সমর্থনকারী প্রমাণ':'Reason and supporting evidence'}</legend>
    <div>
     <div className="flex flex-wrap items-baseline justify-between gap-2">
      <label htmlFor="auth-correction-reason" className="block text-sm font-semibold text-slate-800">{caseKind==='UNSOLICITED_PAYMENT_REPORT'?labels.reportReason:labels.reason}</label>
      <span className="text-sm text-taxpay-muted tabular-nums">
       {language==='bn'?`${reasonCount.toLocaleString('bn-BD')}/১,০০০ অক্ষর`:`${reasonCount}/1,000 characters`}
      </span>
     </div>
     <UiTextarea id="auth-correction-reason" required minLength={10} maxLength={1000} rows={3} value={reason} onChange={e=>setReason(e.target.value)} className="mt-2"/>
    </div>
    <label className="block text-sm font-semibold text-slate-800">{labels.outcome}
     <UiTextarea required minLength={10} maxLength={600} rows={3} value={desiredOutcome} onChange={e=>setDesiredOutcome(e.target.value)} className="mt-2"/>
    </label>
    <label className="block text-sm font-semibold text-slate-800">{labels.evidenceNote}
     <UiTextarea maxLength={4000} rows={3} value={evidenceNote}
      onChange={e=>setEvidenceNote(e.target.value)} className="mt-2"
      data-testid="correction-supporting-evidence"/>
    </label>
   </fieldset>
   <UiButton type="submit" disabled={busy}>{labels.submit}</UiButton>
  </form>;
  const historySection=!embedded&&<section aria-labelledby="inquiry-history-title"
   className="taxpay-office-register-frame rounded-xl border border-taxpay-border bg-white"
   data-testid="authenticated-correction-register">
   <TaxPayOfficeRegisterToolbar
    id="inquiry-history-title"
    language={language}
    title={labels.history}
    count={matchingRows.length}
    total={rows.length}
    countLabel={language==='bn'?'অনুসন্ধান':'Inquiries'}
    searchValue={historySearch}
    searchLabel={language==='bn'?'অনুসন্ধান খুঁজুন':'Search review inquiries'}
    searchPlaceholder={language==='bn'?'রেফারেন্স বা কারণ খুঁজুন':'Find reference, reason or status'}
    onSearchChange={!loading&&!loadError&&rows.length>0?setHistorySearch:undefined}
    filtersOpen={filtersOpen}
    onToggleFilters={!loading&&!loadError&&rows.length>0?()=>setFiltersOpen(open=>!open):undefined}
    filterLabel={language==='bn'?'ফিল্টার':'Filter'}
    activeFilterCount={countActiveTableFilters([caseKindFilter,statusFilter])}
    onDownload={()=>downloadTableCsv(
      'Sohojkor_correction_inquiries.csv',
      [language==='bn'?'মামলা আইডি':'Case ID',language==='bn'?'মূল রেফারেন্স':'Original reference',labels.caseType,language==='bn'?'অবস্থা':'Status',language==='bn'?'জমা দেওয়ার সময়':'Submitted'],
      matchingRows.map(r=>[
        r.inquiry_id,
        r.original_reference,
        r.case_kind==='UNSOLICITED_PAYMENT_REPORT'?labels.caseUnsolicited:labels.caseCorrection,
        canonicalPaymentStatusLabel(resolveRowStatus(r),language),
        formatUiDateTime(r.created_at,language,{timeZone:'Asia/Dhaka',fallback:labels.statusUnavailable}),
      ]),
    )}
    downloadLabel={language==='bn'?'অনুসন্ধান তালিকা CSV ডাউনলোড':'Download review inquiries CSV'}
    downloadDisabled={loading||loadError||matchingRows.length===0}
   />
   <TaxPayOfficeRegisterFilters open={filtersOpen}>
    <label className="taxpayer-transaction-filter">
     <span>{labels.caseType}</span>
     <UiSelect value={caseKindFilter} onChange={e=>setCaseKindFilter(e.target.value as 'all'|CorrectionCaseKind)}
      aria-label={language==='bn'?'ধরন অনুযায়ী ফিল্টার':'Filter by request type'}>
      <option value="all">{language==='bn'?'সব ধরন':'All request types'}</option>
      <option value="CORRECTION_REVIEW">{labels.caseCorrection}</option>
      <option value="UNSOLICITED_PAYMENT_REPORT">{labels.caseUnsolicited}</option>
     </UiSelect>
    </label>
    <label className="taxpayer-transaction-filter">
     <span>{language==='bn'?'অবস্থা':'Status'}</span>
     <UiSelect value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}
      aria-label={language==='bn'?'অবস্থা অনুযায়ী ফিল্টার':'Filter by status'}>
      <option value="all">{language==='bn'?'সব অবস্থা':'All statuses'}</option>
      {availableStatuses.map(status=><option key={status} value={status}>{canonicalPaymentStatusLabel(status,language)}</option>)}
     </UiSelect>
    </label>
   </TaxPayOfficeRegisterFilters>
   <TaxPayActiveFilterChips
    language={language}
    clearLabel={language==='bn'?'ফিল্টার মুছুন':'Clear filters'}
    onClear={()=>{setHistorySearch('');setCaseKindFilter('all');setStatusFilter('all');}}
    filters={[
      ...(historySearch.trim()?[{key:'search',label:(language==='bn'?'অনুসন্ধান: ':'Search: ')+historySearch.trim(),onRemove:()=>setHistorySearch('')}]:[]),
      ...(caseKindFilter!=='all'?[{key:'kind',label:caseKindFilter==='UNSOLICITED_PAYMENT_REPORT'?labels.caseUnsolicited:labels.caseCorrection,onRemove:()=>setCaseKindFilter('all')}]:[]),
      ...(statusFilter!=='all'?[{key:'status',label:canonicalPaymentStatusLabel(statusFilter as ReturnType<typeof resolveRowStatus>,language),onRemove:()=>setStatusFilter('all')}]:[]),
    ]}
   />
   {selectedInquiryId&&<p role={focusedCaseExists?'status':'alert'} data-testid="notification-focused-correction-case" className="px-4 pt-3 text-sm text-taxpay-text">
    {focusedCaseExists?labels.focusedCase:!loading?labels.focusedCaseUnavailable:labels.loading}</p>}
   {loading?<TaxPayTableState>{labels.loading}</TaxPayTableState>:
    loadError?<TaxPayTableState tone="error" title={labels.fail}
      action={<UiButton type="button" variant="outline" onClick={retryLoad}>{labels.retry}</UiButton>}/>:
    rows.length===0?<TaxPayTableState>{labels.empty}</TaxPayTableState>:
    matchingRows.length===0?<TaxPayTableState>{language==='bn'?'কোনো মিল পাওয়া যায়নি।':'No review inquiries match this search.'}</TaxPayTableState>:
      <TaxPayTransactionGrid language={language} rows={matchingRows} getRowKey={r=>r.inquiry_id}
        ariaLabel={labels.history} testId="authenticated-correction-inquiry-table" mobileTestId="authenticated-correction-inquiry-cards"
        onViewRow={r=>setViewedInquiry({owner:authenticatedUserId,id:r.inquiry_id})}
        cells={{
          head:r=><TransactionSummaryCell language={language} values={[r.case_kind==='UNSOLICITED_PAYMENT_REPORT'?labels.caseUnsolicited:labels.caseCorrection]} reference={r.original_reference}/>,
          date:r=><TransactionDateAyCell assessmentYear={r.change_kind==='ASSESSMENT_YEAR'&&r.old_value?formatReadableAssessmentYear(r.old_value):'—'} dateTime={<time dateTime={r.created_at}>{formatUiDateTime(r.created_at,language,{timeZone:'Asia/Dhaka',fallback:labels.statusUnavailable})}</time>}/>,
          by:()=> <TransactionPartyCell language={language} parties={[]}/>,
          for:()=> <TransactionPartyCell language={language} parties={[]}/>,
          status:r=><div className="min-w-0 space-y-1"><PaymentStatusBadge status={resolveRowStatus(r)} language={language}/>{r.evidence_state==='PENDING_EVIDENCE'&&isPendingCanonicalStatus(resolveRowStatus(r))&&<p className="text-sm text-taxpay-muted">{labels.state}</p>}</div>,
          amount:()=> <span className="text-taxpay-muted">—</span>
        }}/>}
   <TaxPayOfficeRegisterFooter shown={!loading&&!loadError?matchingRows.length:0} total={!loading&&!loadError?rows.length:0}
     labels={{showing:language==='bn'?'দেখানো হচ্ছে':'Showing',of:language==='bn'?'মোট':'of',records:language==='bn'?'অনুসন্ধান':'inquiries'}}/>
   {viewed&&((r:Row)=>{
     const rowStatus=resolveRowStatus(r);
     const rowIsReport=isReportCaseKind(r.case_kind);
     const rowEvents=reviewHistory.filter(event=>event.inquiry_id===r.inquiry_id);
     const decisionEvent=[...rowEvents].reverse().find(event=>event.event_kind==='OFFICE_DECISION');
     const diffKey:CorrectionFieldDiff['key']=r.change_kind==='ASSESSMENT_YEAR'?'assessmentYear':r.change_kind==='CIRCLE'?'circle':r.change_kind==='PAYMENT_HEAD'?'head':'attribution';
     const diffs:CorrectionFieldDiff[]=r.change_kind&&!rowIsReport?[{
       key:diffKey,
       fieldLabel:labels.changeKinds[r.change_kind],
       originalValue:r.change_kind==='PAYMENT_HEAD'&&r.old_value?formatReadablePaymentHead(r.old_value,language)
         :r.change_kind==='ASSESSMENT_YEAR'&&r.old_value?formatReadableAssessmentYear(r.old_value)
         :(r.old_value||'—'),
       requestedValue:r.change_kind==='PAYMENT_HEAD'&&r.new_value?formatReadablePaymentHead(r.new_value,language)
         :r.change_kind==='ASSESSMENT_YEAR'&&r.new_value?formatReadableAssessmentYear(r.new_value)
         :(r.new_value||'—'),
     }]:[];
     return <CorrectionRequestDetailsModal
       open={true}
       onClose={()=>setViewedInquiry(null)}
       language={language}
       isReport={rowIsReport}
       submittedAt={r.created_at}
       status={rowStatus}
       paymentReference={r.original_reference}
       caseReference={r.inquiry_id}
       diffs={diffs}
       reason={r.reason}
       decisionAt={r.office_review_updated_at??decisionEvent?.occurred_at??null}
       reviewRemarks={decisionEvent?.reason??null}
       isDecided={!isPendingCanonicalStatus(rowStatus)}
       historyEntries={buildPaymentStatusHistory({
         paymentReference:r.original_reference,
         cases:[{
           id:r.inquiry_id,
           caseKind:r.case_kind,
           officeSyncState:'ACKNOWLEDGED',
           reviewState:r.office_review_state,
           createdAt:r.created_at,
           reviewUpdatedAt:r.office_review_updated_at,
           reviewReason:decisionEvent?.reason??null,
         }],
       },language)}
       extraContent={<div className="space-y-4">
         {r.evidence_state==='PENDING_EVIDENCE'&&isPendingCanonicalStatus(rowStatus)&&<p className="text-sm text-taxpay-muted" data-testid="correction-pending-evidence-disclaimer">{labels.state}</p>}
         {(r.requested_outcome||r.evidence_note)&&<section className="space-y-1.5 rounded-xl border border-[#e2e8f0] bg-[#f8fafc]/60 px-4 py-3 text-sm break-words">
           {r.requested_outcome&&<p><span className="font-normal text-[#64748b]">{labels.outcomeLabel}: </span>{r.requested_outcome}</p>}
           {r.evidence_note&&<p className="whitespace-pre-wrap"><span className="font-normal text-[#64748b]">{labels.evidenceNote}: </span>{r.evidence_note}</p>}
         </section>}
         <div className="space-y-2 border-t border-taxpay-border pt-3" data-testid="correction-history-panel">
           <p className="text-[14px] font-semibold text-[#172033]">{labels.reviewHistory}</p>
           {reviewHistoryError?<p role="status" className="text-sm text-taxpay-warning">{labels.reviewHistoryUnavailable}</p>:
             rowEvents.length===0
               ?<p className="text-sm text-taxpay-muted">{labels.reviewHistoryEmpty}</p>
               :<ol className="space-y-2.5" data-testid="correction-history-events">
                 {rowEvents.map(event=>{
                   const actor=labels.historyActors[event.actor_role as keyof typeof labels.historyActors]??labels.statusUnavailable;
                   const source=labels.historySources[event.source_system as keyof typeof labels.historySources]??labels.statusUnavailable;
                   const action=labels.historyActions[event.action_code as keyof typeof labels.historyActions]??labels.statusUnavailable;
                   const nextState=event.next_state?labels.officeReviewStates[event.next_state as keyof typeof labels.officeReviewStates]??labels.statusUnavailable:labels.statusUnavailable;
                   const previousState=event.previous_state?labels.officeReviewStates[event.previous_state as keyof typeof labels.officeReviewStates]??labels.statusUnavailable:null;
                   return <li key={event.event_id} className="rounded-xl border border-[#e2e8f0] bg-white p-3 text-sm" data-event-id={event.event_id}>
                     <p className="font-semibold text-taxpay-text">{action}</p>
                     <time dateTime={event.occurred_at} className="block text-sm text-taxpay-muted">{formatUiDateTime(event.occurred_at,language,{timeZone:'Asia/Dhaka',fallback:event.occurred_at})}</time>
                     <p className="mt-1 text-taxpay-text">{labels.historyActor}: {actor} · {labels.historySource}: {source} · {labels.historyRevision}: {event.revision}</p>
                     {previousState&&<p className="text-taxpay-muted">{labels.historyState}: {previousState} → {nextState}</p>}
                     {!previousState&&<p className="text-taxpay-muted">{labels.historyState}: {nextState}</p>}
                     {event.event_kind==='OFFICE_DECISION'&&event.reason&&<p className="mt-1 text-taxpay-text">{labels.historyReason}: {event.reason}</p>}
                   </li>;
                 })}
               </ol>}
         </div>
       </div>}
     />;
   })(viewed)}
  </section>;
  if(!embedded&&!dashboard){
   return <TaxpayerPageShell as="section" aria-labelledby="inquiry-title">
    <TaxpayerPageHeading id="inquiry-title" title={labels.title} description={labels.intro}/>
    {receivedIntent && <p className="rounded-lg border border-taxpay-border bg-white p-3 text-sm text-taxpay-muted" role="status" data-testid="received-payment-case-handoff">
      {language==='bn'
        ?'প্রাপ্ত পেমেন্টের রেফারেন্স ও অনুরোধের ধরন পূরণ করা হয়েছে। তথ্য যাচাই করে কারণ লিখে জমা দিন। পেমেন্টের মালিকানা সার্ভার যাচাই করবে।'
        :'The received-payment reference and request type are prefilled. Check the details, add your reason and submit. The server will verify account ownership.'}
    </p>}
    <div className="rounded-2xl border border-taxpay-border bg-white p-4 sm:p-5 space-y-4">
     {form}
     {message&&<p role="status" aria-live="polite" className="rounded-lg border border-taxpay-border p-3 text-sm break-words">{message}</p>}
    </div>
    {historySection}
   </TaxpayerPageShell>;
  }
  return <section id={dashboard?'dashboard-correction-requests':undefined} tabIndex={dashboard?-1:undefined}
   className={embedded?'space-y-4':'rounded-2xl border border-taxpay-border bg-white p-4 sm:p-5 space-y-5'}
   aria-label={embedded?labels.title:undefined} aria-labelledby={embedded?undefined:'inquiry-title'}>
   {!embedded&&<header className="space-y-2">
    <h2 id="inquiry-title" className="text-xl font-semibold text-taxpay-text">{language==='bn'?'সংশোধনের আবেদন':'Correction requests'}</h2>
    <p className="text-sm leading-6 text-taxpay-muted">{language==='bn'?'আপনার নিজের অ্যাকাউন্টের আবেদন, কারণ ও পর্যালোচনার অবস্থা এখানে দেখুন।':'View your account-linked requests, reasons and current review statuses here.'}</p>
   </header>}
   {embedded&&<p className="rounded-lg border border-taxpay-border bg-white p-3 text-sm leading-6 text-taxpay-muted">{labels.intro}</p>}
   {!dashboard && form}
   {message&&<p role="status" aria-live="polite" className="rounded-lg border border-taxpay-border p-3 text-sm break-words">{message}</p>}
   {historySection}
   {dashboard && <details className="rounded-lg border border-taxpay-border p-3" data-testid="dashboard-new-correction-request">
    <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-taxpay-primary">
      {language==='bn'?'নতুন সংশোধনের আবেদন করুন':'New correction request'}
    </summary>
    <p className="mb-3 mt-2 text-sm text-taxpay-muted">{labels.intro}</p>
    {form}
   </details>}
  </section>;
};
