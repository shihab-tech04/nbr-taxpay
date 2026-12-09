import {TaxPayTransactionGrid,TransactionSummaryCell,TransactionPartyCell} from '../ui/TaxPayTransactionGrid';
import {tableStatusBadgeClass} from '../../services/tableStatusGroup';
import {formatCurrency} from '../../services/numberFormat';
import React, { useContext, useEffect, useId, useRef, useState } from 'react';
import {createPortal} from 'react-dom';
import {TaxPayModal,TaxPayModalFooterTarget} from '../ui/TaxPayModal';
import {UiButton,UiInput,UiSelect,UiTextarea} from '../ui/Controls';
import {
  Send,
  CheckCircle2,
  Search
} from 'lucide-react';
import {TaxpayerActivityTabs, TaxpayerPageHeading} from '../layout/TaxpayerPageStructure';
import { useTaxState } from '../../services/taxState';
import { ASSESSMENT_YEARS } from '../../data/mockData';
import { MASTER_PAYMENT_HEADS } from '../../data/paymentHeads';
import { V11_PAYMENT_OPTIONS } from '../../data/v11PaymentOptions';
import { formatSourceHeadSection } from '../../data/v11SourceHeads';
import { useAccountIdentity } from '../../services/accountIdentity';
import { taxpayerPreviewReceipts } from '../../services/taxpayerEvidence';
import { maskTinForDisplay } from '../../services/tinDisplay';
import {TaxPayActiveFilterChips,TaxPayOfficeRegisterFooter,TaxPayTableState} from '../ui/TaxPayDataTable';
import {formatUiDateTime} from '../../utils/timeFormat';
import type {ChallanReceipt,CorrectionRequest} from '../../types/tax';
import {listPreviewCorrections,submitPreviewCorrection,previewCorrectionStatus,type AppliedPreviewCorrection,type PreviewCorrectionRecord} from '../../services/previewCorrections';
import {activePreviewSession} from '../../services/previewAccountSession';
import {getDetailedStorySessionPayments} from '../../services/story1AccountPaymentHistory';
import {makeConfirmedReceipt} from '../../services/confirmedPaymentCertificate';
import {clearReceivedPaymentCaseIntent,readReceivedPaymentCaseIntent,type ReceivedPaymentCaseIntent} from '../../services/receivedPaymentCaseIntent';
import {disconnectedRecipientMode,listDisconnectedRecipientCases,readDisconnectedRecipientCaseReceipt,readDisconnectedRecipientCorrectionSelection,submitDisconnectedRecipientCase} from '../../services/disconnectedRecipientNotices';

type HistoricalCorrectionReference={reference:string;year:string;amount:number;title:string};
type FieldErrorMap={challan?:string;allocation?:string;proposals?:string;reason?:string};
const activeProposedHeads=MASTER_PAYMENT_HEADS.filter(head=>head.status!=='BLOCKED');
const formatCorrectionTin=(rawTin:string)=>{
  const trimmed=rawTin.trim();
  if(!trimmed)return '';
  return /^\d{10,17}$/.test(trimmed)?maskTinForDisplay(trimmed):trimmed;
};
export const CorrectionRequests: React.FC<{activityTabs?:boolean;recordedReceipts?:readonly ChallanReceipt[];historicalRecords?:readonly HistoricalCorrectionReference[];preferredReference?:string;preferredAllocationId?:string;embedded?:boolean;historyOnly?:boolean;assessmentYear?:string;onViewRequests?:()=>void;onCancel?:()=>void}> =
  ({activityTabs=false,recordedReceipts=[],historicalRecords=[],preferredReference='',preferredAllocationId='',embedded=false,historyOnly=false,assessmentYear='all',onViewRequests,onCancel}) => {
  const formId=useId();
  const footerTarget=useContext(TaxPayModalFooterTarget);
  const { corrections, receipts, taxpayerProfile, userRole, demoUser, addCorrectionRequest, language, previewAccount, routeParams } = useTaxState();
  const tr=(en:string,bn:string)=>language==='bn'?bn:en;
  const {user:authenticatedUser}=useAccountIdentity();
  const session=activePreviewSession();
  const ownerKey=previewAccount&&session?.profileId===previewAccount.id?session.capability:null;
  const disconnectedMode=disconnectedRecipientMode();
  const serverMode=Boolean(ownerKey)&&!disconnectedMode;
  const [recipientCaseIntent]=useState<ReceivedPaymentCaseIntent|null>(()=>disconnectedMode?readReceivedPaymentCaseIntent():null);
  const localCorrectionRequested=disconnectedMode&&recipientCaseIntent?.source==='local-demo'&&recipientCaseIntent.caseKind==='CORRECTION_REVIEW';
  const localCorrectionSelection=localCorrectionRequested&&recipientCaseIntent&&demoUser?.id
    ?(()=>{try{return readDisconnectedRecipientCorrectionSelection(demoUser.id,recipientCaseIntent);}catch{return null;}})()
    :null;
  const [receiptState,setReceiptState]=useState<{key:string|null;phase:'loading'|'ready'|'error';rows:ChallanReceipt[]}>({key:null,phase:'loading',rows:[]});
  const [receiptRetry,setReceiptRetry]=useState(0);
  useEffect(()=>{
    let active=true;
    setReceiptState({key:ownerKey,phase:serverMode?'loading':'ready',rows:[]});
    if(!serverMode||historyOnly){setReceiptState({key:ownerKey,phase:'ready',rows:[]});return()=>{active=false;};}
    // The existing preview capability authorizes this owner-scoped read.
    // Do not infer a receipt from route parameters or from illustrative cases.
    void getDetailedStorySessionPayments().then(payments=>{
      if(!active||activePreviewSession()?.capability!==ownerKey)return;
      const rows=payments.flatMap(payment=>{
        try{return [makeConfirmedReceipt(payment)];}catch{return [];}
      });
      setReceiptState({key:ownerKey,phase:'ready',rows});
    }).catch(()=>{if(active)setReceiptState({key:ownerKey,phase:'error',rows:[]});});
    return()=>{active=false;};
  },[ownerKey,serverMode,receiptRetry,historyOnly]);
  const receiptPhase=receiptState.key===ownerKey?receiptState.phase:'loading';
  // Server-mode receipt ownership comes from the private session API, not a
  // client-supplied e-TIN or an illustrative profile's legacy identifier.
  const regularReceipts=(serverMode
    ?(receiptState.key===ownerKey?receiptState.rows:[])
    :previewAccount?[]:[
      ...taxpayerPreviewReceipts(receipts,taxpayerProfile.tin,userRole,demoUser,Boolean(authenticatedUser)),
      ...recordedReceipts
    ].filter(r=>r.isSimulatedDemo===true && r.payerTin===taxpayerProfile.tin));
  const visibleReceipts=localCorrectionRequested
    ?localCorrectionSelection?[localCorrectionSelection.receipt]:[]
    :[...new Map([...regularReceipts].map(r=>[r.paymentTransactionId||r.challanNo,r])).values()];
  const [serverRecords,setServerRecords]=useState<PreviewCorrectionRecord[]>([]);
  const [localCaseSnapshot,setLocalCaseSnapshot]=useState<{owner:string|null;rows:PreviewCorrectionRecord[];status:'idle'|'loading'|'ready'|'error'}>({owner:null,rows:[],status:'idle'});
  const localCaseOwner=disconnectedMode?demoUser?.id??null:null;
  const localCaseSnapshotCurrent=Boolean(localCaseOwner)&&localCaseSnapshot.owner===localCaseOwner;
  const localCaseRecords=localCaseSnapshotCurrent&&localCaseSnapshot.status==='ready'?localCaseSnapshot.rows:[];
  const localHistoryLoading=Boolean(localCaseOwner)&&(!localCaseSnapshotCurrent||localCaseSnapshot.status==='loading');
  const localHistoryError=localCaseSnapshotCurrent&&localCaseSnapshot.status==='error';
  const [historyLoading,setHistoryLoading]=useState(Boolean(previewAccount));
  const [historyError,setHistoryError]=useState(false);
  const [historyRetry,setHistoryRetry]=useState(0);
  const [historyOwner,setHistoryOwner]=useState<string|null>(null);
  const [viewedCase,setViewedCase]=useState<{owner:string|null;id:string}|null>(null);
  useEffect(()=>{
    let active=true, sequence=0;
    setServerRecords([]);setHistoryOwner(serverMode?ownerKey:disconnectedMode?demoUser?.id??null:ownerKey);
    setHistoryError(Boolean(previewAccount&&!serverMode&&!disconnectedMode));setHistoryLoading(serverMode&&!embedded);
    if(!serverMode||embedded)return()=>{active=false;};
    const load=()=>{
      const attempt=++sequence;
      setHistoryLoading(true);setHistoryError(false);
      void listPreviewCorrections().then(rows=>{
        if(active&&attempt===sequence)setServerRecords(rows);
      }).catch(()=>{if(active&&attempt===sequence)setHistoryError(true);})
        .finally(()=>{if(active&&attempt===sequence)setHistoryLoading(false);});
    };
    load();
    window.addEventListener('taxpay:preview-corrections-changed',load);
    window.addEventListener('focus',load);
    const refreshVisible=()=>{if(document.visibilityState==='visible')load();};
    document.addEventListener('visibilitychange',refreshVisible);
    const timer=window.setInterval(refreshVisible,60000);
    return()=>{active=false;window.clearInterval(timer);document.removeEventListener('visibilitychange',refreshVisible);window.removeEventListener('taxpay:preview-corrections-changed',load);window.removeEventListener('focus',load);};
  },[ownerKey,serverMode,historyRetry,embedded,Boolean(previewAccount),disconnectedMode,demoUser?.id]);
  useEffect(()=>{
    if(!disconnectedMode||!demoUser?.id){setLocalCaseSnapshot({owner:null,rows:[],status:'idle'});return;}
    const owner=demoUser.id;
    let active=true;
    const load=()=>{
      setLocalCaseSnapshot({owner,rows:[],status:'loading'});
      try{const rows=listDisconnectedRecipientCases(owner);if(active)setLocalCaseSnapshot({owner,rows,status:'ready'});}
      catch{if(active)setLocalCaseSnapshot({owner,rows:[],status:'error'});}
    };
    load();
    window.addEventListener('taxpay:preview-corrections-changed',load);
    window.addEventListener('focus',load);
    const refreshVisible=()=>{if(document.visibilityState==='visible')load();};
    document.addEventListener('visibilitychange',refreshVisible);
    return()=>{active=false;window.removeEventListener('taxpay:preview-corrections-changed',load);window.removeEventListener('focus',load);document.removeEventListener('visibilitychange',refreshVisible);};
  },[disconnectedMode,demoUser?.id,historyRetry]);
  const localCorrections = corrections.filter(c=>visibleReceipts.some(r=>r.challanNo===c.challanNo && (r.payerTin===c.taxpayerTin || r.taxpayerTin===c.taxpayerTin || r.allocationItems?.some(a=>a.taxpayerTin===c.taxpayerTin))));
  const recordOwner=serverMode?ownerKey:disconnectedMode?demoUser?.id??null:ownerKey;
  type VisibleCorrection=CorrectionRequest&{simulationRecorded?:boolean;officeSyncState?:PreviewCorrectionRecord['officeSyncState'];reviewState?:PreviewCorrectionRecord['reviewState'];initiatedBy?:PreviewCorrectionRecord['initiatedBy'];requestedOutcome?:string|null;evidenceNote?:string|null;appliedCorrection?:AppliedPreviewCorrection|null};
  const visibleCorrections:VisibleCorrection[]=serverMode
    ?(historyOwner===ownerKey?serverRecords:[]).map(row=>({
      id:row.id,ticketNo:'SIM-CORR-'+row.id,challanNo:row.originalReference,taxpayerTin:taxpayerProfile.tin,
      taxpayerName:taxpayerProfile.nameEn,requestedBy:taxpayerProfile.nameEn,
      requestDate:row.createdAt,lastUpdated:row.createdAt,currentAssessmentYear:row.currentAY,
      proposedAssessmentYear:row.proposedAY,currentCircle:row.currentCircle,proposedCircle:row.proposedCircle,
      currentHeadCode:row.currentHeadCode,proposedHeadCode:row.proposedHeadCode,reason:row.reason,
      workflowStage:'MAKER_SUBMITTED' as const,simulationRecorded:true,officeSyncState:row.officeSyncState,reviewState:row.reviewState,
      approverRemarks:row.reviewReason??undefined,initiatedBy:row.initiatedBy,requestedOutcome:row.requestedOutcome,evidenceNote:row.evidenceNote,
       appliedCorrection:row.appliedCorrection??null,
      ...(row.allocationIndex!==null?{targetAllocationIndex:row.allocationIndex}:{}),
      ...(row.allocationId?{targetAllocationId:row.allocationId}:{})
    }))
    :localCorrections;
  const localRecipientCorrections:VisibleCorrection[]=(recordOwner===demoUser?.id?localCaseRecords:[])
    .filter(row=>row.caseKind==='CORRECTION_REVIEW')
    .map(row=>({
      id:row.id,ticketNo:'SIM-CORR-'+row.id,challanNo:row.originalReference,taxpayerTin:taxpayerProfile.tin,
      taxpayerName:taxpayerProfile.nameEn,requestedBy:taxpayerProfile.nameEn,
      requestDate:row.createdAt,lastUpdated:row.createdAt,currentAssessmentYear:row.currentAY,
      proposedAssessmentYear:row.proposedAY,currentCircle:row.currentCircle,proposedCircle:row.proposedCircle,
      currentHeadCode:row.currentHeadCode,proposedHeadCode:row.proposedHeadCode,reason:row.reason,
      workflowStage:'MAKER_SUBMITTED' as const,makerRemarks:'Local sample request only. No official petition or Revenue Officer workflow initiated.',
      ...(row.allocationId?{targetAllocationId:row.allocationId}:{})
    }));
  const displayedCorrections:VisibleCorrection[]=disconnectedMode
    ?[...visibleCorrections,...localRecipientCorrections]
    :visibleCorrections;

  const viewed=viewedCase?.owner===recordOwner?displayedCorrections.find(c=>c.id===viewedCase.id):undefined;
  const caseReceipt=(c:CorrectionRequest)=>{
    const local=disconnectedMode&&demoUser?.id?localCaseRecords.find(row=>row.caseKind==='CORRECTION_REVIEW'&&
      row.originalReference===c.challanNo&&row.allocationId===c.targetAllocationId):undefined;
    if(local)try{return readDisconnectedRecipientCaseReceipt(demoUser!.id,local);}catch{return undefined;}
    return visibleReceipts.find(r=>r.challanNo===c.challanNo||r.paymentTransactionId===c.challanNo);
  };
  const caseStatusLabel=(c:typeof visibleCorrections[number])=>c.simulationRecorded?previewCorrectionStatus(c,language):c.makerRemarks?.startsWith('Local sample request only')?tr('Saved locally','স্থানীয়ভাবে সংরক্ষিত'):c.workflowStage.replaceAll('_',' ');

  const routeReference=localCorrectionRequested?recipientCaseIntent!.originalReference.slice(0,80):
    typeof routeParams?.originalReference==='string'?routeParams.originalReference.slice(0,80):'';
  const contextualAllocationId=(localCorrectionSelection?.allocationId??preferredAllocationId) ||
    (typeof routeParams?.allocationId==='string'?routeParams.allocationId.trim():'');
  const [challanNo, setChallanNo] = useState(preferredReference||routeReference);
  const [referenceSearch, setReferenceSearch] = useState('');
  const visibleHistorical=serverMode&&previewAccount?.id==='user1'?historicalRecords:[];
  const selectedHistorical=visibleHistorical.find(x=>x.reference===challanNo);
  const selectedReceipt = selectedHistorical?undefined:visibleReceipts.find(r=>r.challanNo===challanNo || r.paymentTransactionId===challanNo) ??
    (!challanNo&&!preferredReference&&!routeReference?visibleReceipts[0]:undefined);
  const selectedChallanNo = selectedHistorical?.reference??selectedReceipt?.challanNo??'';
  const allocations=selectedReceipt?.allocationItems??[];
  const indexedAllocations=allocations.map((allocation,originalIndex)=>({allocation,originalIndex}));
  const contextualAllocationIndex=contextualAllocationId
    ?allocations.findIndex(a=>a.allocationId===contextualAllocationId)
    :-1;
  const [allocationIndex,setAllocationIndex]=useState(contextualAllocationIndex>=0?String(contextualAllocationIndex):'');
  const selectedIndex=allocations.length===1?0:allocationIndex===''?-1:Number(allocationIndex);
  const selectedAllocation=selectedIndex>=0?allocations[selectedIndex]:undefined;
  const requiresAllocation=allocations.length>1;
  const pendingAllocation=requiresAllocation&&!selectedAllocation;
  const unavailablePlaceholder=pendingAllocation
    ?tr('Select an allocation first','প্রথমে পরিশোধের অংশ নির্বাচন করুন')
    :tr('Not recorded','তথ্য নেই');
  const rawSourceTin=selectedHistorical||pendingAllocation
    ?''
    :selectedAllocation?.taxpayerTin?.trim()||(requiresAllocation?'':selectedReceipt?.taxpayerTin?.trim()??'');
  const displayedTin=formatCorrectionTin(rawSourceTin);
  const parentAuthoritativeAY=(()=>{
    const rawParent=selectedReceipt?.assessmentYear?.trim()??'';
    if(!rawParent||rawParent==='—'||rawParent.includes(','))return '';
    if(!requiresAllocation)return rawParent;
    const distinctAllocationYears=new Set(allocations.map(a=>a.assessmentYear?.trim()).filter((y):y is string=>Boolean(y&&y!=='—')));
    return distinctAllocationYears.size===0||(distinctAllocationYears.size===1&&distinctAllocationYears.has(rawParent))?rawParent:'';
  })();
  const rawCurrentAY=selectedHistorical?.year??
    (pendingAllocation?'':(selectedAllocation?.assessmentYear?.trim()&&selectedAllocation.assessmentYear.trim()!=='—'?selectedAllocation.assessmentYear.trim():parentAuthoritativeAY));
  const currentAY = rawCurrentAY==='—'?'':rawCurrentAY;
  const [proposedAY, setProposedAY] = useState('');
  const rawSourceCircle=selectedHistorical||pendingAllocation
    ?''
    :selectedAllocation?.taxCircle??selectedReceipt?.taxCircle??'';
  const currentCircle = rawSourceCircle.trim()==='—'?'':rawSourceCircle.trim();
  const [proposedCircle, setProposedCircle] = useState('');
  const currentHeadCode = selectedHistorical||pendingAllocation
    ?''
    :selectedAllocation?.economicCode?.trim() ||
     (selectedIndex>=0&&selectedReceipt?.reusableAccountingLines?.length===allocations.length
       ?selectedReceipt.reusableAccountingLines[selectedIndex]?.economicCode?.trim()??''
       :'') ||
     (selectedIndex>=0&&selectedReceipt?.items?.length===allocations.length
       ?selectedReceipt.items[selectedIndex]?.economicCode?.trim()??''
       :'') ||
     (!requiresAllocation&&selectedReceipt?.items?.length===1
       ?selectedReceipt.items[0]?.economicCode?.trim()??''
       :'');
  const [proposedHeadCode, setProposedHeadCode] = useState('');
  const proposedHead = proposedHeadCode || currentHeadCode;
  const effectiveAY=proposedAY||currentAY;
  const effectiveCircle=proposedCircle.trim()||currentCircle;
  const reasonMaxLength=serverMode?1000:450;
  const [busy,setBusy]=useState(false);
  const submitLock=useRef(false);
  const pendingSubmission=useRef<{fingerprint:string;key:string}|null>(null);
  const challanRef=useRef<HTMLSelectElement>(null);
  const allocationRef=useRef<HTMLSelectElement>(null);
  const proposedYearRef=useRef<HTMLSelectElement>(null);
  const reasonRef=useRef<HTMLTextAreaElement>(null);
  const [reason, setReason] = useState('');
  const [submittedTicket, setSubmittedTicket] = useState<string | null>(null);
  const [caseSearch,setCaseSearch]=useState(typeof routeParams?.correctionRequestId==='string'?routeParams.correctionRequestId:'');
  const [error, setError] = useState('');
  const [fieldErrors,setFieldErrors]=useState<FieldErrorMap>({});
  useEffect(()=>{
    const lockedIdx=contextualAllocationIndex>=0?String(contextualAllocationIndex):'';
    setAllocationIndex(lockedIdx);setProposedAY('');setProposedCircle('');setProposedHeadCode('');
    setReason('');setError('');setFieldErrors({});setSubmittedTicket(null);
  },[selectedChallanNo,ownerKey,contextualAllocationIndex]);
  const normalizeYear=(year:string)=>year.trim().replace(/^(\d{4})-(\d{2})$/,(_,start:string,end:string)=>start+'-'+start.slice(0,2)+end);

  const headNameForCode=(code:string,receipt?:ChallanReceipt):string=>{
    const clean=code.trim();
    if(!clean)return '';
    const master=MASTER_PAYMENT_HEADS.find(h=>h.economicCode===clean);
    if(master)return language==='bn'?master.nameBn:master.nameEn;
    const v11=V11_PAYMENT_OPTIONS.find(h=>h.economicCode===clean);
    if(v11)return language==='bn'?v11.nameBn:v11.nameEn;
    const line=receipt?.items?.find(i=>i.economicCode===clean);
    return line?.headNameEn??'';
  };
  const receiptDescription=(r:ChallanReceipt):string=>{
    if(r.allocationItems?.length===1){
      return language==='bn'?r.allocationItems[0].paymentServiceBn:r.allocationItems[0].paymentServiceEn;
    }
    if(r.items?.[0]?.headNameEn)return r.items[0].headNameEn;
    if(r.items?.[0]?.economicCode)return headNameForCode(r.items[0].economicCode,r)||r.items[0].economicCode;
    return tr('Tax payment','কর পরিশোধ');
  };
  const currentHeadName=headNameForCode(currentHeadCode,selectedReceipt);
  const formatAllocationText=(a:NonNullable<ChallanReceipt['allocationItems']>[number])=>{
    const serviceLabel=language==='bn'?a.paymentServiceBn:a.paymentServiceEn;
    const tin=a.taxpayerTin?formatCorrectionTin(a.taxpayerTin):'';
    const amountLabel=formatCurrency(a.amountMinor/100,language);
    return `${a.taxpayerName}${tin?` (${tin})`:''} — ${serviceLabel} — ${a.assessmentYear} — ${amountLabel}`;
  };

  const isReferenceLocked=Boolean(preferredReference)||Boolean(localCorrectionSelection)||(Boolean(routeReference)&&Boolean(selectedHistorical||selectedReceipt));
  const isAllocationLocked=Boolean(localCorrectionSelection)||(Boolean(preferredAllocationId)&&contextualAllocationIndex>=0);
  const totalReferenceCount=visibleHistorical.length+visibleReceipts.length;
  const normalizedRefNeedle=referenceSearch.trim().toLocaleLowerCase();
  const filteredHistorical=visibleHistorical.filter(r=>!normalizedRefNeedle||r.reference===selectedChallanNo||[r.reference,r.title,r.year,String(r.amount)].some(v=>v.toLocaleLowerCase().includes(normalizedRefNeedle)));
  const filteredReceipts=visibleReceipts.filter(r=>!normalizedRefNeedle||r.challanNo===selectedChallanNo||[r.challanNo,r.paymentTransactionId??'',receiptDescription(r),r.assessmentYear,String(r.totalAmount)].some(v=>v.toLocaleLowerCase().includes(normalizedRefNeedle)));

  const caseNeedle=caseSearch.trim().toLocaleLowerCase();
  const yearCases=displayedCorrections.filter(c=>assessmentYear==='all'||normalizeYear(c.currentAssessmentYear)===normalizeYear(assessmentYear));
  const filteredCases=yearCases.filter(c=>!caseNeedle || [
    c.ticketNo,c.challanNo,c.simulationRecorded?previewCorrectionStatus(c,language):c.workflowStage,c.reason,c.currentAssessmentYear,c.proposedAssessmentYear
  ].some(value=>String(value??'').toLocaleLowerCase().includes(caseNeedle)));

  const focusControl=(el:HTMLElement|null)=>{
    window.requestAnimationFrame(()=>el?.focus());
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if(submitLock.current)return;
    setSubmittedTicket(null);
    if ((!selectedReceipt&&!selectedHistorical) || !selectedChallanNo) {
      const msg=tr('Select a payment reference.','একটি পরিশোধের রেফারেন্স নির্বাচন করুন।');
      setFieldErrors({challan:msg});setError(msg);focusControl(challanRef.current);return;
    }
    if(requiresAllocation && !selectedAllocation){
      const msg=tr('Select the exact payment allocation to correct.','সংশোধনের জন্য নির্দিষ্ট পরিশোধের অংশ নির্বাচন করুন।');
      setFieldErrors({allocation:msg});setError(msg);focusControl(allocationRef.current);return;
    }
    const yearChanged=normalizeYear(currentAY)!==normalizeYear(effectiveAY);
    const circleChanged=currentCircle!==effectiveCircle;
    const headChanged=currentHeadCode!==proposedHead;
    if (!yearChanged && !circleChanged && !headChanged) {
      const msg=tr('Choose at least one different year, circle or payment head.','অন্তত একটি ভিন্ন করবর্ষ, সার্কেল বা কর খাত নির্বাচন করুন।');
      setFieldErrors({proposals:msg});setError(msg);focusControl(proposedYearRef.current);return;
    }
    if(Array.from(proposedCircle.trim()).length>120){
      const msg=tr('Proposed circle must be 120 characters or fewer.','প্রস্তাবিত সার্কেল ১২০ অক্ষরের মধ্যে হতে হবে।');
      setFieldErrors({proposals:msg});setError(msg);return;
    }
    const trimmedReason=reason.trim();
    const trimmedReasonLength=Array.from(trimmedReason).length;
    if(trimmedReasonLength<10){
      const msg=tr('Explain the correction in at least 10 characters.','সংশোধনের কারণ অন্তত ১০ অক্ষরে লিখুন।');
      setFieldErrors({reason:msg});setError(msg);focusControl(reasonRef.current);return;
    }
    if(trimmedReasonLength>reasonMaxLength){
      const msg=serverMode
        ?tr('Reason must be 1,000 characters or fewer.','সংশোধনের কারণ ১,০০০ অক্ষরের মধ্যে লিখুন।')
        :tr('Reason must be 450 characters or fewer in local mode.','স্থানীয় মোডে সংশোধনের কারণ ৪৫০ অক্ষরের মধ্যে লিখুন।');
      setFieldErrors({reason:msg});setError(msg);focusControl(reasonRef.current);return;
    }
    submitLock.current=true;setBusy(true);setError('');setFieldErrors({});
    try{
      if(previewAccount && !serverMode&&!disconnectedMode)throw Error('Session expired');
      if(serverMode){
        if(!selectedHistorical&&!selectedReceipt?.paymentTransactionId)throw Error('Payment unavailable');
        const payload={
          paymentId:selectedHistorical?null:selectedReceipt!.paymentTransactionId!,
          ...(selectedHistorical?{historicalReference:selectedHistorical.reference}:{}),
          allocationIndex:selectedAllocation?selectedIndex:null,
          allocationId:selectedAllocation?.allocationId??null,
          proposedAY,proposedCircle:proposedCircle.trim(),proposedHeadCode,reason:trimmedReason
        };
        const fingerprint=JSON.stringify([previewAccount?.id,payload]);
        if(pendingSubmission.current?.fingerprint!==fingerprint)
          pendingSubmission.current={fingerprint,key:crypto.randomUUID()};
        const saved=await submitPreviewCorrection({...payload,requestKey:pendingSubmission.current.key});
        pendingSubmission.current=null;
        setServerRecords(rows=>[saved,...rows.filter(row=>row.id!==saved.id)]);
        setHistoryError(false);setHistoryLoading(false);
        if(activePreviewSession()?.capability!==ownerKey)return;
        setSubmittedTicket('SIM-CORR-'+saved.id);setReason('');
        setProposedAY('');setProposedCircle('');setProposedHeadCode('');
        return;
      }
      if(localCorrectionRequested){
        if(!localCorrectionSelection||!recipientCaseIntent||recipientCaseIntent.source!=='local-demo'||
           !demoUser?.id||!selectedAllocation||selectedAllocation.allocationId!==localCorrectionSelection.allocationId||
           selectedReceipt?.paymentTransactionId!==localCorrectionSelection.receipt.paymentTransactionId)
          throw Error('Selected recipient allocation is unavailable');
        const saved=submitDisconnectedRecipientCase(demoUser.id,recipientCaseIntent,'RECIPIENT-CORRECTION',trimmedReason,{
          proposedAY:effectiveAY,proposedCircle:effectiveCircle,proposedHeadCode:proposedHead
        });
        const refreshed=listDisconnectedRecipientCases(demoUser.id);
        setLocalCaseSnapshot({owner:demoUser.id,rows:refreshed,status:'ready'});
        clearReceivedPaymentCaseIntent();
        setSubmittedTicket(saved.id);setReason('');
        setProposedAY('');setProposedCircle('');setProposedHeadCode('');
        return;
      }
      const sourceTin=(selectedAllocation?.taxpayerTin??(!requiresAllocation?selectedReceipt?.taxpayerTin:''))?.trim()??'';
      const sourceTaxpayerName=(selectedAllocation?.taxpayerName??(!requiresAllocation?selectedReceipt?.taxpayerName:''))?.trim()??'';
      if(!sourceTin){
        const msg=tr('The selected payment record has no recorded taxpayer e-TIN for attribution.','নির্বাচিত পরিশোধ রেকর্ডে করদাতার কোনো ই-টিআইএন নথিভুক্ত নেই।');
        setFieldErrors({challan:msg});setError(msg);focusControl(challanRef.current);return;
      }
      const ticketNo = addCorrectionRequest({
        challanNo: selectedChallanNo,
        ...(selectedAllocation?{targetAllocationIndex:selectedIndex,...(selectedAllocation.allocationId?{targetAllocationId:selectedAllocation.allocationId}:{})}:{}),
        taxpayerTin: sourceTin,
        taxpayerName: sourceTaxpayerName || tr('Not recorded','তথ্য নেই'),
        requestedBy: `${taxpayerProfile.nameEn} (Self)`,
        requestDate: new Date().toISOString().split('T')[0],
        currentAssessmentYear: currentAY,
        proposedAssessmentYear: effectiveAY,
        currentCircle,
        proposedCircle:effectiveCircle,
        currentHeadCode,
        proposedHeadCode: proposedHead,
        reason:trimmedReason,
        workflowStage: 'MAKER_SUBMITTED',
        makerRemarks: 'Local sample request only. No official petition or Revenue Officer workflow initiated.'
      });
      setSubmittedTicket(ticketNo);setReason('');
      setProposedAY('');setProposedCircle('');setProposedHeadCode('');
    }catch(err){
      setError(serverMode
        ?tr('Could not confirm the request. Your entries are preserved; retry to safely recover the same request.','আবেদন নিশ্চিত করা যায়নি। আপনার তথ্য রাখা হয়েছে; একই আবেদন পুনরুদ্ধার করতে আবার চেষ্টা করুন।')
        :localCorrectionRequested&&err instanceof Error&&err.message==='Local correction details exceed the repository limit'
          ?tr('Shorten the reason or proposed circle, then retry the local save.','কারণ বা প্রস্তাবিত সার্কেলের লেখা সংক্ষিপ্ত করে আবার স্থানীয়ভাবে সংরক্ষণ করুন।')
          :tr('Unable to save this local draft. Check your session and payment, then try again.','খসড়া সংরক্ষণ করা যায়নি। সেশন ও পরিশোধ যাচাই করে আবার চেষ্টা করুন।'));
    }finally{submitLock.current=false;setBusy(false);}
  };

  const missingRouteReference=Boolean((preferredReference||routeReference)&&!selectedReceipt&&!selectedHistorical);
  const formAvailable=!(serverMode&&receiptPhase==='loading'&&!selectedHistorical)&&
    !(serverMode&&receiptPhase==='error'&&!selectedHistorical&&!visibleHistorical.length)&&
    Boolean(visibleReceipts.length||visibleHistorical.length)&&
    !missingRouteReference;
  const proposalsDisabled=busy||pendingAllocation||!formAvailable;
  const reasonCharCount=Array.from(reason).length;
  const submitDisabled=busy||!formAvailable||pendingAllocation;
  const submitButton=<UiButton type="submit" form={formId} variant="primary" disabled={submitDisabled} className="gap-2">
    <Send size={16} aria-hidden="true"/>
    <span>{busy?tr('Submitting…','জমা হচ্ছে…'):serverMode?tr('Submit correction request','সংশোধনের আবেদন জমা দিন'):tr('Save request locally','স্থানীয়ভাবে খসড়া সংরক্ষণ করুন')}</span>
  </UiButton>;
  const saveAction=<div className="receipt-view__actions receipt-view__actions--unified">
    {embedded&&onCancel&&<UiButton type="button" variant="outline" onClick={onCancel} disabled={busy}>{tr('Cancel','বাতিল করুন')}</UiButton>}
    {submitButton}
  </div>;
  return (
    <div className={embedded||historyOnly ? 'w-full min-w-0 space-y-4' : 'max-w-4xl mx-auto space-y-6 pb-12'}>
      {!embedded && !historyOnly && <TaxpayerPageHeading title={tr('Tax payment challan correction requests','কর পরিশোধের চালান সংশোধনের আবেদন')}
        description={tr('Request a change to the assessment year, tax circle or payment head.','করবর্ষ, সার্কেল বা কর খাত সংশোধনের আবেদন করুন।')} />}
      {!embedded && activityTabs && <TaxpayerActivityTabs />}
      {!historyOnly&&<div className={embedded ? 'w-full min-w-0' : 'bg-white border border-taxpay-border rounded-xl p-6 shadow-sm'}>
        {!embedded && <h2 className="text-lg font-semibold text-taxpay-text mb-4">{tr('Request payment correction','পরিশোধ সংশোধনের আবেদন')}</h2>}
        {submittedTicket && (
          <div role="status" className="mb-4 p-3 rounded-lg border border-taxpay-border bg-taxpay-light space-y-1">
            <div className="flex items-center gap-2 font-bold text-sm text-emerald-800">
              <CheckCircle2 className="w-5 h-5 text-emerald-600" />
              <span className="break-all">{serverMode?tr('Request recorded:','আবেদন নথিভুক্ত:'):tr('Request saved locally:','স্থানীয় খসড়া সংরক্ষিত:')} {submittedTicket}</span>
            </div>
            <p className="text-sm text-emerald-700">
              {serverMode?tr('Request recorded. Check the register for Office delivery and review status. No payment amount or ledger changed.','আবেদন নথিভুক্ত। অফিসে প্রেরণ ও পর্যালোচনার অবস্থা তালিকায় দেখুন। পরিশোধের পরিমাণ বা লেজার পরিবর্তিত হয়নি।'):tr('Not submitted to NBR or an official review queue.','এনবিআর বা অফিসের পর্যালোচনায় জমা হয়নি।')}
            </p>
            {embedded&&onViewRequests&&<UiButton variant="outline" onClick={onViewRequests}>{tr('View correction requests','সংশোধনের আবেদন দেখুন')}</UiButton>}
          </div>
        )}

        {error && (
          <div id="correction-form-error" role="alert" className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
            {error}
          </div>
        )}

        {/* New Correction Form */}
        {localCorrectionRequested&&!localCorrectionSelection?<p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">{tr('The selected received payment is no longer available in this demo account. Return to Received payments and reopen it.','এই ডেমো অ্যাকাউন্টে নির্বাচিত প্রাপ্ত পেমেন্টটি আর পাওয়া যাচ্ছে না। প্রাপ্ত পেমেন্টে ফিরে গিয়ে আবার খুলুন।')}</p>
           :serverMode&&receiptPhase==='loading'&&!selectedHistorical?<p role="status" className="text-sm">{tr('Loading payment records…','পেমেন্ট রেকর্ড লোড হচ্ছে…')}</p>
           :serverMode&&receiptPhase==='error'&&!selectedHistorical&&!visibleHistorical.length?<div role="alert" className="space-y-2 text-sm"><p>{tr('Payment records could not be loaded.','পেমেন্ট রেকর্ড লোড করা যায়নি।')}</p><UiButton variant="outline" type="button" onClick={()=>setReceiptRetry(n=>n+1)}>{tr('Retry','আবার চেষ্টা করুন')}</UiButton></div>
           :missingRouteReference?<div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 space-y-2"><p>{tr('The selected payment reference is unavailable for correction in this account.','নির্বাচিত পরিশোধের রেফারেন্সটি এই অ্যাকাউন্টে সংশোধনের জন্য পাওয়া যায়নি।')}</p>{onCancel&&<UiButton type="button" variant="outline" onClick={onCancel}>{tr('Close','বন্ধ করুন')}</UiButton>}</div>
          :(visibleReceipts.length||visibleHistorical.length) ? <form id={formId} onSubmit={handleSubmit} className="taxpay-correction-form space-y-5 text-base" aria-busy={busy} data-testid="correction-request-form" noValidate>
          <fieldset className="taxpay-correction-group">
            <legend className="taxpay-correction-group__legend">{tr('Payment details','পরিশোধের বিবরণ')}</legend>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="min-w-0">
                <label htmlFor="correction-challan" className="block text-sm font-semibold text-taxpay-text mb-1">
                  {tr('Payment reference *','পরিশোধের রেফারেন্স *')}
                </label>
                {!isReferenceLocked&&totalReferenceCount>5&&(
                  <div className="mb-2">
                    <UiInput
                      type="search"
                      value={referenceSearch}
                      disabled={busy}
                      onChange={e=>setReferenceSearch(e.target.value)}
                      aria-label={tr('Filter payment references','পরিশোধের রেফারেন্স খুঁজুন')}
                      placeholder={tr('Filter by reference, service or year','রেফারেন্স, সেবা বা করবর্ষ দিয়ে খুঁজুন')}
                    />
                  </div>
                )}
                <UiSelect
                  ref={challanRef}
                  id="correction-challan"
                  value={selectedChallanNo}
                  aria-invalid={Boolean(fieldErrors.challan)}
                  aria-describedby={fieldErrors.challan?'correction-challan-error':undefined}
                  onChange={(e) => {
                    setChallanNo(e.target.value);
                    setProposedCircle('');
                    setProposedAY('');
                    setAllocationIndex('');
                    setProposedHeadCode('');
                    setFieldErrors({});
                    setError('');
                  }}
                  disabled={isReferenceLocked||busy}
                >
                  {!selectedChallanNo&&<option value="" disabled>{tr('Select a payment','পেমেন্ট নির্বাচন করুন')}</option>}
                  {filteredHistorical.map(r=><option key={r.reference} value={r.reference}>{r.reference} — {r.title} — {formatCurrency(r.amount,language)} ({r.year})</option>)}
                  {filteredReceipts.map(r => (
                    <option key={r.paymentTransactionId||r.id||r.challanNo} value={r.challanNo}>
                      {r.challanNo} — {receiptDescription(r)} — {formatCurrency(r.totalAmount,language)} ({r.assessmentYear})
                    </option>
                  ))}
                </UiSelect>
                {fieldErrors.challan&&<p id="correction-challan-error" className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.challan}</p>}
              </div>

              <div className="min-w-0">
                <label htmlFor="correction-tin" className="block text-sm font-semibold text-taxpay-text mb-1">
                  {tr('Taxpayer e-TIN','করদাতার ই-টিআইএন')}
                </label>
                <UiInput
                  id="correction-tin"
                  type="text"
                  readOnly
                  value={displayedTin}
                  placeholder={unavailablePlaceholder}
                  className="font-mono-plex"
                />
              </div>

              <div className="md:col-span-2 min-w-0">
                {requiresAllocation?(
                  <>
                    <label htmlFor="correction-allocation" className="block text-sm font-semibold text-taxpay-text mb-1">
                      {tr('Payment allocation *','পরিশোধের অংশ *')}
                    </label>
                    <UiSelect
                      ref={allocationRef}
                      id="correction-allocation"
                      value={allocationIndex}
                      disabled={busy||isAllocationLocked}
                      aria-invalid={Boolean(fieldErrors.allocation)}
                      aria-describedby={fieldErrors.allocation?'correction-allocation-error':undefined}
                      onChange={e=>{
                        setAllocationIndex(e.target.value);
                        setProposedAY('');setProposedCircle('');setProposedHeadCode('');
                        setFieldErrors(prev=>({...prev,allocation:undefined,proposals:undefined}));
                        setError('');
                      }}
                    >
                      <option value="">{tr('Select a payment allocation','পরিশোধের অংশ নির্বাচন করুন')}</option>
                      {indexedAllocations.map(({allocation:a,originalIndex})=>(
                        <option key={a.allocationId??originalIndex} value={originalIndex}>
                          {formatAllocationText(a)}
                        </option>
                      ))}
                    </UiSelect>
                    {fieldErrors.allocation&&<p id="correction-allocation-error" className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.allocation}</p>}
                  </>
                ):allocations.length===1?(
                  <>
                    <label htmlFor="correction-allocation" className="block text-sm font-semibold text-taxpay-text mb-1">
                      {tr('Payment allocation','পরিশোধের অংশ')}
                    </label>
                    <UiInput
                      id="correction-allocation"
                      type="text"
                      readOnly
                      value={formatAllocationText(allocations[0])}
                    />
                  </>
                ):(
                  <>
                    <label htmlFor="correction-allocation" className="block text-sm font-semibold text-taxpay-text mb-1">
                      {tr('Payment allocation','পরিশোধের অংশ')}
                    </label>
                    <UiInput
                      id="correction-allocation"
                      type="text"
                      readOnly
                      value=""
                      placeholder={selectedHistorical
                        ?tr('Not recorded — historical reference review only','তথ্য নেই — শুধু পুরনো রেফারেন্স পর্যালোচনা')
                        :tr('Not recorded — parent payment review only','তথ্য নেই — শুধু মূল পরিশোধ পর্যালোচনা')}
                    />
                  </>
                )}
              </div>
            </div>
          </fieldset>

          <fieldset className="taxpay-correction-group">
            <legend className="taxpay-correction-group__legend">{tr('Requested changes','প্রস্তাবিত সংশোধন')}</legend>
            <p className="text-sm text-taxpay-muted mb-3">
              {tr('Change at least one value. Leave the other fields unchanged.','অন্তত একটি তথ্য সংশোধন করুন। অন্য তথ্য অপরিবর্তিত রাখুন।')}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="min-w-0">
                <label htmlFor="correction-current-year" className="block text-sm font-semibold text-taxpay-text mb-1">
                  {tr('Current assessment year','বর্তমান করবর্ষ')}
                </label>
                <UiInput
                  id="correction-current-year"
                  type="text"
                  value={currentAY}
                  placeholder={unavailablePlaceholder}
                  readOnly
                />
              </div>

              <div className="min-w-0">
                <label htmlFor="correction-proposed-year" className="block text-sm font-semibold text-taxpay-dark mb-1">
                  {tr('Proposed assessment year','প্রস্তাবিত করবর্ষ')}
                </label>
                <UiSelect
                  ref={proposedYearRef}
                  id="correction-proposed-year"
                  value={proposedAY}
                  disabled={proposalsDisabled}
                  aria-invalid={Boolean(fieldErrors.proposals)}
                  aria-describedby={fieldErrors.proposals?'correction-proposals-error':undefined}
                  onChange={(e) => {
                    setProposedAY(e.target.value);
                    setFieldErrors(prev=>({...prev,proposals:undefined}));
                    setError('');
                  }}
                >
                  <option value="">{tr('No change','পরিবর্তন নেই')}</option>
                  {ASSESSMENT_YEARS.map(ay => (
                    <option key={ay} value={ay}>{ay}</option>
                  ))}
                </UiSelect>
              </div>

              <div className="min-w-0">
                <label htmlFor="correction-current-circle" className="block text-sm font-semibold text-taxpay-text mb-1">
                  {tr('Current circle','বর্তমান সার্কেল')}
                </label>
                <UiInput
                  id="correction-current-circle"
                  type="text"
                  value={currentCircle}
                  placeholder={unavailablePlaceholder}
                  readOnly
                />
              </div>

              <div className="min-w-0">
                <label htmlFor="correction-proposed-circle" className="block text-sm font-semibold text-taxpay-dark mb-1">
                  {tr('Proposed circle','প্রস্তাবিত সার্কেল')}
                </label>
                <UiInput
                  id="correction-proposed-circle"
                  type="text"
                  maxLength={120}
                  value={proposedCircle}
                  placeholder={tr('No change','পরিবর্তন নেই')}
                  disabled={proposalsDisabled}
                  aria-invalid={Boolean(fieldErrors.proposals)}
                  aria-describedby={fieldErrors.proposals?'correction-proposals-error':undefined}
                  onChange={(e) => {
                    setProposedCircle(e.target.value);
                    setFieldErrors(prev=>({...prev,proposals:undefined}));
                    setError('');
                  }}
                />
              </div>

              <div className="min-w-0">
                <label htmlFor="correction-current-head" className="block text-sm font-semibold text-taxpay-text mb-1">
                  {tr('Current payment head','বর্তমান কর খাত')}
                </label>
                <UiInput
                  id="correction-current-head"
                  type="text"
                  value={currentHeadCode}
                  placeholder={unavailablePlaceholder}
                  readOnly
                  className="font-mono-plex"
                  aria-describedby={currentHeadName?'correction-current-head-name':undefined}
                />
                {currentHeadName&&<p id="correction-current-head-name" className="mt-1 text-xs text-taxpay-muted break-words">{currentHeadName}</p>}
              </div>

              <div className="min-w-0">
                <label htmlFor="correction-proposed-head" className="block text-sm font-semibold text-taxpay-dark mb-1">
                  {tr('Proposed payment head','প্রস্তাবিত কর খাত')}
                </label>
                <UiSelect
                  id="correction-proposed-head"
                  value={proposedHeadCode}
                  disabled={proposalsDisabled}
                  aria-invalid={Boolean(fieldErrors.proposals)}
                  aria-describedby={[!serverMode?'correction-proposed-head-note':'',fieldErrors.proposals?'correction-proposals-error':''].filter(Boolean).join(' ')||undefined}
                  onChange={(e) => {
                    setProposedHeadCode(e.target.value);
                    setFieldErrors(prev=>({...prev,proposals:undefined}));
                    setError('');
                  }}
                >
                  <option value="">{tr('No change','পরিবর্তন নেই')}</option>
                  {activeProposedHeads.map(head => (
                    <option key={head.id} value={head.economicCode}>{formatSourceHeadSection(head.economicCode, 'economic-code')} — {language==='bn'?head.nameBn:head.nameEn}</option>
                  ))}
                </UiSelect>
                {!serverMode&&<p id="correction-proposed-head-note" className="mt-1 text-xs text-taxpay-muted">{tr('Sample catalogue options (unverified in local mode).','নমুনা কর খাতের তালিকা (স্থানীয় মোডে যাচাই হয়নি)।')}</p>}
              </div>
            </div>
            {fieldErrors.proposals&&<p id="correction-proposals-error" className="mt-2 text-xs font-medium text-rose-700">{fieldErrors.proposals}</p>}
          </fieldset>

          <fieldset className="taxpay-correction-group">
            <legend className="taxpay-correction-group__legend">{tr('Reason and supporting evidence','কারণ ও সমর্থনকারী প্রমাণ')}</legend>
            <div>
              <div className="flex flex-wrap items-baseline justify-between gap-2 mb-1">
                <label htmlFor="correction-reason" className="block text-sm font-semibold text-taxpay-text">
                  {tr('Reason for correction *','সংশোধনের কারণ *')}
                </label>
                <span className="text-xs text-taxpay-muted tabular-nums">
                  {language==='bn'
                    ?`${reasonCharCount.toLocaleString('bn-BD')}/${reasonMaxLength.toLocaleString('bn-BD')} অক্ষর`
                    :`${reasonCharCount}/${reasonMaxLength} characters`}
                </span>
              </div>
              <UiTextarea
                ref={reasonRef}
                id="correction-reason"
                rows={3}
                maxLength={reasonMaxLength}
                disabled={busy}
                placeholder={tr('Explain the error and provide any supporting evidence.','ভুলের কারণ ও সমর্থনকারী প্রমাণের বিবরণ লিখুন।')}
                value={reason}
                aria-invalid={Boolean(fieldErrors.reason)}
                aria-describedby={['correction-reason-hint',fieldErrors.reason?'correction-reason-error':''].filter(Boolean).join(' ')}
                onChange={(e) => {
                  setReason(e.target.value);
                  setFieldErrors(prev=>({...prev,reason:undefined}));
                  setError('');
                }}
              />
              <p id="correction-reason-hint" className="mt-1 text-xs text-taxpay-muted">
                {serverMode
                  ?tr('10–1,000 characters.','১০–১,০০০ অক্ষর।')
                  :tr('10–450 characters in local mode.','স্থানীয় মোডে ১০–৪৫০ অক্ষর।')}
              </p>
              {fieldErrors.reason&&<p id="correction-reason-error" className="mt-1 text-xs font-medium text-rose-700">{fieldErrors.reason}</p>}
            </div>
          </fieldset>

          {selectedHistorical&&<p role="note" className="text-sm text-taxpay-muted">{tr('Historical simulated reference: no verified receipt, circle or payment-head code is available. Office can review the request; no payment or tax credit is changed.','পুরনো সিমুলেটেড রেফারেন্স: যাচাইকৃত চালান, সার্কেল বা কর খাতের কোড নেই। অফিস আবেদন পর্যালোচনা করতে পারবে; কোনো পেমেন্ট বা কর ক্রেডিট পরিবর্তিত হবে না।')}</p>}
          <p className="text-sm text-taxpay-muted">{serverMode
            ?tr('This payment is simulated. Submitting a correction request does not change the original payment.','এটি একটি সিমুলেটেড পরিশোধ। সংশোধনের আবেদন জমা দিলে মূল পরিশোধ পরিবর্তিত হবে না।')
            :tr('Saved locally in this browser only. This does not submit a correction request to the Office.','শুধু এই ব্রাউজারে স্থানীয়ভাবে সংরক্ষিত হবে। এটি অফিসে জমা হবে না।')}</p>
          {!embedded&&<div className="flex justify-end">{saveAction}</div>}
        </form> : <p role="status" className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">{tr('No payment records are available for correction.','সংশোধনের জন্য কোনো পেমেন্ট রেকর্ড নেই।')}</p>}
      </div>}
      {embedded&&footerTarget&&formAvailable&&!historyOnly&&createPortal(saveAction,footerTarget)}

      {!embedded&&<section className="taxpayer-records-panel taxpay-office-register-frame rounded-xl border border-taxpay-border bg-white"
        data-testid="preview-correction-register" aria-label={tr('Saved correction requests','সংরক্ষিত সংশোধনের অনুরোধ')}>
        <header className="taxpay-office-register__toolbar" data-testid="taxpay-office-register-toolbar">
          <div className="taxpay-office-register__identity">
            <div>
              <h2 className="taxpay-office-register__title">{serverMode?tr('Correction requests','সংশোধনের আবেদন'):tr('Saved correction requests','সংরক্ষিত সংশোধনের অনুরোধ')}</h2>
            </div>
            <span className="taxpay-office-register__count" role="status" aria-live="polite">
              {filteredCases.length}{(!serverMode||(!historyLoading&&!historyError&&historyOwner===ownerKey))&&yearCases.length!==filteredCases.length?' / '+yearCases.length:''} {tr('Requests','অনুরোধ')}
            </span>
          </div>
          <div className="taxpay-office-register__actions">
            <label className="taxpay-office-register__search" title={tr('Search correction requests','সংশোধনের অনুরোধ খুঁজুন')}>
              <span className="taxpay-office-register__search-label">{tr('Search correction requests','সংশোধনের অনুরোধ খুঁজুন')}</span>
              <span className="taxpay-record-toolbar__search" title={tr('Search reference, reason or status','রেফারেন্স, কারণ বা অবস্থা খুঁজুন')}>
                <Search size={16} aria-hidden="true"/>
                <input type="search" value={caseSearch} onChange={event=>setCaseSearch(event.target.value)}
                  aria-label={tr('Search correction requests','সংশোধনের অনুরোধ খুঁজুন')}
                  title={tr('Search reference, reason or status','রেফারেন্স, কারণ বা অবস্থা খুঁজুন')}
                  placeholder={tr('Search reference, reason or status','রেফারেন্স, কারণ বা অবস্থা খুঁজুন')}/>
              </span>
            </label>
            {serverMode&&<UiButton variant="outline" type="button" disabled={historyLoading} onClick={()=>setHistoryRetry(n=>n+1)}>{tr('Refresh','রিফ্রেশ')}</UiButton>}
          </div>
        </header>
        <TaxPayActiveFilterChips language={language} clearLabel={tr('Clear search','অনুসন্ধান মুছুন')}
          onClear={()=>setCaseSearch('')}
          filters={caseSearch.trim()?[{key:'search',label:tr('Search: ','অনুসন্ধান: ')+caseSearch.trim(),onRemove:()=>setCaseSearch('')}]:[]}/>
        {(historyLoading||localHistoryLoading||serverMode&&historyOwner!==recordOwner)?<TaxPayTableState>{tr('Loading correction requests…','আবেদন লোড হচ্ছে…')}</TaxPayTableState>:(historyError||localHistoryError)?<div role="alert" className="taxpay-table-state space-y-2 text-sm"><p>{tr('Correction history unavailable.','আবেদনের ইতিহাস পাওয়া যাচ্ছে না।')}</p><UiButton type="button" variant="outline" onClick={()=>setHistoryRetry(n=>n+1)}>{tr('Retry','আবার চেষ্টা করুন')}</UiButton></div>:filteredCases.length===0?<TaxPayTableState>{displayedCorrections.length
          ?tr('No requests match your filters.','নির্বাচিত ফিল্টারে কোনো অনুরোধ পাওয়া যায়নি।')
          :tr('No correction requests saved yet.','এখনো কোনো সংশোধনের অনুরোধ সংরক্ষিত হয়নি।')}</TaxPayTableState>:
          <TaxPayTransactionGrid language={language} rows={filteredCases} getRowKey={c=>c.id}
            ariaLabel={tr('Correction request history','সংশোধনের অনুরোধের ইতিহাস')}
            testId="preview-correction-table" mobileTestId="preview-correction-cards" onViewRow={c=>setViewedCase({owner:recordOwner,id:c.id})}
            cells={{
              head:c=>{return <TransactionSummaryCell language={language} values={[c.currentHeadCode||tr('Correction request','সংশোধনের আবেদন')]} secondary={c.ticketNo} reference={c.challanNo}/>;},
              date:c=><div className="space-y-1"><time dateTime={c.requestDate}>{formatUiDateTime(c.requestDate,language,{fallback:tr('Not recorded','তথ্য নেই')})}</time><p className="text-sm text-taxpay-muted">{c.currentAssessmentYear}</p></div>,
              by:c=>{const receipt=caseReceipt(c);return <TransactionPartyCell language={language} parties={receipt?.payerName?[{name:receipt.payerName,tin:receipt.payerTin}]:[]}/>;},
              for:c=>{const receipt=caseReceipt(c);const allocation=receipt?.allocationItems?.find(a=>c.targetAllocationId&&a.allocationId===c.targetAllocationId)??(receipt?.allocationItems?.length===1?receipt.allocationItems[0]:undefined);return <TransactionPartyCell language={language} parties={allocation?[{name:allocation.taxpayerName,tin:allocation.taxpayerTin}]:receipt?.taxpayerName&&!receipt.allocationItems?.length?[{name:receipt.taxpayerName,tin:receipt.taxpayerTin}]:[]}/>;},
              status:c=><span className={tableStatusBadgeClass(c.reviewState??c.workflowStage)}>{caseStatusLabel(c)}</span>,
              amount:c=>{const receipt=caseReceipt(c);const allocation=receipt?.allocationItems?.find(a=>c.targetAllocationId&&a.allocationId===c.targetAllocationId);const amount=allocation?allocation.amountMinor/100:receipt&&!receipt.allocationItems?.length?receipt.totalAmount:receipt?.allocationItems?.length===1?receipt.allocationItems[0].amountMinor/100:undefined;return <p className="font-semibold tabular-nums">{amount===undefined?'—':formatCurrency(amount,language)}</p>;}
            }}/>}
        {(!serverMode||(!historyLoading&&!historyError&&historyOwner===ownerKey))&&<TaxPayOfficeRegisterFooter shown={filteredCases.length} total={yearCases.length}
          labels={{showing:tr('Showing','দেখানো হচ্ছে'),of:tr('of','মোট'),records:tr('requests','অনুরোধ')}}/>}
          {viewed&&<TaxPayModal title={tr('Correction request details','সংশোধনের অনুরোধের বিস্তারিত')} onClose={()=>setViewedCase(null)} closeIconLabel={tr('Close modal','বন্ধ করুন')} hideFooter>
            <dl className="grid gap-3 sm:grid-cols-2">{[
              [tr('Case / challan','বিষয় / চালান'),viewed.ticketNo+' · '+viewed.challanNo],
              [tr('Recorded status','নথিভুক্ত অবস্থা'),caseStatusLabel(viewed)],
              [tr('Assessment year','করবর্ষ'),viewed.currentAssessmentYear+' → '+viewed.proposedAssessmentYear],
              [tr('Circle','সার্কেল'),viewed.currentCircle+' → '+viewed.proposedCircle],
              [tr('Payment head','কর খাত'),(viewed.currentHeadCode||'—')+' → '+(viewed.proposedHeadCode||'—')],
              [tr('Reason','কারণ'),viewed.reason],
              [tr('Requested outcome','প্রত্যাশিত ফলাফল'),viewed.requestedOutcome],
              [tr('Evidence note','প্রমাণের বিবরণ'),viewed.evidenceNote],
              [tr('Review note','পর্যালোচনার মন্তব্য'),viewed.approverRemarks]
            ].filter(([,value])=>Boolean(value)).map(([label,value])=><div key={label} className="min-w-0 break-words"><dt className="text-sm text-taxpay-muted">{label}</dt><dd className="mt-1 text-sm">{value}</dd></div>)}</dl>
            {viewed.appliedCorrection&&<section data-testid="approved-correction-projection" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-4">
              <h3 className="font-semibold">{tr('Approved correction details','অনুমোদিত সংশোধনের বিবরণ')}</h3>
              <dl className="mt-3 grid gap-3 sm:grid-cols-3">
                {[
                  [tr('Assessment year','করবর্ষ'),viewed.appliedCorrection.assessmentYear||'—'],
                  [tr('Circle','সার্কেল'),viewed.appliedCorrection.circle||'—'],
                  [tr('Payment head','কর খাত'),viewed.appliedCorrection.headCode||'—']
                ].map(([label,value])=><div key={label} className="min-w-0 break-words"><dt className="text-sm text-taxpay-muted">{label}</dt><dd className="mt-1 text-sm">{value}</dd></div>)}
              </dl>
            </section>}
            {viewed.initiatedBy==='OFFICE'&&<p className="mt-3 font-semibold">{tr('Initiated by Office','অফিস থেকে শুরু হয়েছে')}</p>}
          </TaxPayModal>}
      </section>}
    </div>
  );
};
