import {matchesReceivedPaymentRegisterStatus,receivedPaymentRegisterStatusOptions,type ReceivedPaymentRegisterStatusFilter} from '../../services/receivedPaymentRegisterStatus';
import {disconnectedRecipientMode,readDisconnectedRecipientNotices,setDisconnectedRecipientNoticeState,listDisconnectedRecipientCases} from '../../services/disconnectedRecipientNotices';
import {TaxPayTransactionGrid,TransactionSummaryCell,TransactionPartyCell} from '../ui/TaxPayTransactionGrid';
import {tableStatusBadgeClass} from '../../services/tableStatusGroup';
import {usePaymentAccountProfile} from '../../services/paymentAccountProfile';
import {useContext,useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {Download} from 'lucide-react';
import {buildReceivedPaymentRegisterCsv} from '../../services/accountBeneficiaryHistoryCsv';
import {TaxPayTableState,TaxPayOfficeRegisterToolbar,TaxPayOfficeRegisterFilters,TaxPayActiveFilterChips,TaxPayTablePagination} from '../ui/TaxPayDataTable';
import {receivedPaymentNoticePresentation,receivedPaymentHeadLabel,receivedPaymentAccountLabel} from '../../services/receivedPaymentNoticePresentation';
import {formatUiDateTime} from '../../utils/timeFormat';
import {projectRecipientPaymentActivity,formatRecipientCompletedMinor} from '../../services/recipientPaymentActivity';
import {TaxPayModal,TaxPayModalFooterTarget} from '../ui/TaxPayModal';
import {ReceivedPaymentNoticeDetails} from './ReceivedPaymentNoticeDetails';
import {usePreviewCorrectionRegister,previewCorrectionStatus} from '../../services/previewCorrections';
import {useTaxState} from '../../services/taxState';
import {useAccountIdentity} from '../../services/accountIdentity';
import {queueReceivedPaymentCaseIntent,shouldOpenReceivedPaymentCaseDirectly} from '../../services/receivedPaymentCaseIntent';
import {listAccountReceivedPayments,acknowledgeAccountReceivedPayment} from '../../services/accountReceivedPaymentNotices';
import {resolveReceivedNoticeRegisterScope} from '../../services/receivedNoticeRegisterScope';
import {listReceivedNoticeState,changeReceivedNoticeState} from '../../services/receivedPaymentNoticeState';
import type {CorrectionCaseKind} from '../../services/correctionInquiryValidation';
import {
  acknowledgeReceivedPaymentNotice,listReceivedPaymentNotices,filterStoredReceivedPaymentNotices,
  type StoredReceivedPaymentNotice,
} from '../../services/demoReceivedPaymentNotices';

import {ReceiptView,ReceivedRegisterActionRow,type ReceivedRegisterActionsConfig} from '../common/ReceiptView';
import {loadAuthenticatedRecipientCertificate,loadPreviewRecipientCertificate} from '../../services/receivedPaymentCertificates';
import {buildReceivedPaymentSampleCertificate,type ReceivedPaymentSampleCertificate} from '../../services/receivedPaymentSampleCertificate';
import type {ReceivedPaymentCard} from '../../services/receivedPaymentNotificationCards';
import type {ChallanReceipt} from '../../types/tax';

function RecipientRegisterCertificate({row,mode,ownerId,local,language,registerActions}:{row:StoredReceivedPaymentNotice;mode:'auth'|'preview';ownerId:string;local:boolean;language:'en'|'bn';registerActions:ReceivedRegisterActionsConfig}){
  const [result,setResult]=useState<ChallanReceipt|ReceivedPaymentSampleCertificate|null>(null);
  const [phase,setPhase]=useState<'loading'|'ready'|'error'>('loading');
  const [retry,setRetry]=useState(0);
  const footerTarget=useContext(TaxPayModalFooterTarget);
  const bn=language==='bn';
  const card:ReceivedPaymentCard={paymentId:row.paymentId,rows:[row],unreadEventIds:[],amountMinor:BigInt(row.amountMinor),
    payerName:row.payerName??null,serviceCodes:[row.serviceCode],assessmentYears:[row.assessmentYear],
    createdAt:row.createdAt,completed:row.paymentStatus==='SIMULATED_SUCCESS'};
  useEffect(()=>{
    let active=true;setPhase('loading');setResult(null);
    const load=async()=>local||(mode==='preview'&&row.serviceCode==='GIFT_TAX')?buildReceivedPaymentSampleCertificate(ownerId,card):
      mode==='auth'?loadAuthenticatedRecipientCertificate(ownerId,card,row.eventId):loadPreviewRecipientCertificate(ownerId,card,row.eventId);
    void load().then(value=>{if(active){setResult(value);setPhase('ready');}}).catch(()=>{if(active)setPhase('error');});
    return()=>{active=false;};
  },[row.eventId,row.paymentId,row.amountMinor,row.headId,row.assessmentYear,row.paymentStatus,row.receiptReference,mode,ownerId,local,retry]);
  const fallbackFooter=footerTarget?createPortal(<ReceivedRegisterActionRow actions={registerActions} language={language}/>,footerTarget):null;
  if(phase==='loading')return <><p role="status">{bn?'সনদ যাচাই করা হচ্ছে…':'Verifying certificate…'}</p>{fallbackFooter}</>;
  if(phase==='error')return <><ReceivedPaymentNoticeDetails notice={row} language={language}/><div role="alert"><p>{bn?'সনদ যাচাই করা যায়নি।':'Could not verify the certificate.'}</p><button type="button" className="min-h-11 rounded-lg border border-taxpay-border px-3" onClick={()=>setRetry(v=>v+1)}>{bn?'আবার চেষ্টা করুন':'Retry'}</button></div>{fallbackFooter}</>;
  if(!result)return <><p role="status">{bn?'এই রেকর্ডের সনদ পাওয়া যায়নি।':'A certificate is not available for this record.'}</p><ReceivedPaymentNoticeDetails notice={row} language={language}/>{fallbackFooter}</>;
  const sample='receipt' in result&&'model' in result;
  return <ReceiptView receipt={sample?result.receipt:result} certificate embedded accountRecordView certificateModelOverride={sample?result.model:undefined} receivedRegisterActions={registerActions}/>;
}

type Snapshot={owner:string|null;status:'loading'|'ready'|'error';rows:StoredReceivedPaymentNotice[]};
const independent=import.meta.env.VITE_RECEIVED_NOTICE_STATE_ENABLED==='true';
function readRegister(mode:'auth'|'preview',ownerId:string):Promise<StoredReceivedPaymentNotice[]>{
  if(mode==='preview'&&disconnectedRecipientMode())return Promise.resolve(readDisconnectedRecipientNotices(ownerId));
  if(independent)return listReceivedNoticeState(mode,ownerId);
  return mode==='auth'?listAccountReceivedPayments(ownerId):listReceivedPaymentNotices(ownerId);
}

/** Only the server-issued preview capability determines whose payment allocation
 * appears here. Never include payer's private head/lines or a payment-success claim.
 * Read receipts stay accessible after the first-login popup is acknowledged.
 */
export function ReceivedPaymentNoticeRegister({profileId,authOwnerUid,language,context='notifications',assessmentYear}:{
  profileId?:string;authOwnerUid?:string;language:'en'|'bn';context?:'notifications'|'activity'|'dashboard';assessmentYear?:string;
}){
  const {navigate,previewAccount}=useTaxState();
  const {user:authenticatedUser}=useAccountIdentity();
  const profile=usePaymentAccountProfile(authenticatedUser?.id??null,previewAccount);
  const boundProfile=profile.status==='ready'?profile.profile:null;
  const scope=resolveReceivedNoticeRegisterScope({
    profileId,authOwnerUid,authenticatedUid:authenticatedUser?.id??null,
    realFeedEnabled:import.meta.env.VITE_ACCOUNT_RECEIVED_NOTICES_ENABLED==='true',
    previewFeedEnabled:disconnectedRecipientMode()||import.meta.env.VITE_RECIPIENT_NOTICE_FEED_ENABLED==='true',
  });
  const enabled=scope!==null;
  const owner=scope?.ownerKey??'';
  const mode=scope?.mode??null;
  const ownerId=mode==='auth'?authOwnerUid:profileId;
  const local=mode==='preview'&&disconnectedRecipientMode();
  const independentState=local||independent;
  const ownerRef=useRef(owner);ownerRef.current=owner;
  const reports=usePreviewCorrectionRegister(!local&&mode==='preview'&&enabled?profileId??null:null,!local&&mode==='preview'&&enabled);
  const [localCases,setLocalCases]=useState<ReturnType<typeof listDisconnectedRecipientCases>>([]);
  const [state,setState]=useState<Snapshot>({owner:null,status:'loading',rows:[]});
  const [revision,setRevision]=useState(0);
  const [busy,setBusy]=useState<string|null>(null);
  const [ackError,setAckError]=useState('');
  const [exportError,setExportError]=useState('');
  const [search,setSearch]=useState('');
  const [detail,setDetail]=useState<{owner:string;eventId:string}|null>(null);
  const [readFilter,setReadFilter]=useState<'all'|'read'|'unread'>('all');
  const [statusFilter,setStatusFilter]=useState<ReceivedPaymentRegisterStatusFilter>('all');
  const [dateFrom,setDateFrom]=useState('');
  const [dateTo,setDateTo]=useState('');
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [page,setPage]=useState(1);
  const [perPage,setPerPage]=useState(10);
  const busyRef=useRef<string|null>(null);
  // Older in-flight polls must not overwrite newer reads or a confirmed ACK.
  const loadRevisionRef=useRef(0);
  const bn=language==='bn';
  const tr=(en:string,bengali:string)=>bn?bengali:en;
  useEffect(()=>{
    if(!enabled||!mode||!ownerId)return;
    let active=true;
    setState({owner,status:'loading',rows:[]});setLocalCases([]);
    setAckError('');setExportError('');setBusy(null);busyRef.current=null;
    setSearch('');setReadFilter('all');setStatusFilter('all');setDateFrom('');setDateTo('');setDetail(null);setFiltersOpen(false);setPage(1);setPerPage(10);
    const load=async()=>{
      if(busyRef.current)return;
      const requestRevision=++loadRevisionRef.current;
      try{
        const rows=await readRegister(mode,ownerId);
        const cases=local?listDisconnectedRecipientCases(ownerId):[];
        if(active&&ownerRef.current===owner&&requestRevision===loadRevisionRef.current)setLocalCases(cases);
        if(active&&ownerRef.current===owner&&requestRevision===loadRevisionRef.current&&busyRef.current===null)
          setState({owner,status:'ready',rows});
      }catch{
        if(active&&ownerRef.current===owner&&requestRevision===loadRevisionRef.current&&busyRef.current===null)
          setState(previous=>previous.owner===owner&&previous.status==='ready'
            ?previous:{owner,status:'error',rows:[]});
      }
    };
    void load();
    const refresh=()=>void load();
    window.addEventListener('online',refresh);
    window.addEventListener('focus',refresh);
    window.addEventListener('taxpay:received-notices-changed',refresh);
    window.addEventListener('taxpay:story-payments-recovered',refresh);
    const timer=window.setInterval(refresh,7000);
    return()=>{
      active=false;loadRevisionRef.current++;window.clearInterval(timer);
      window.removeEventListener('online',refresh);
      window.removeEventListener('focus',refresh);
      window.removeEventListener('taxpay:received-notices-changed',refresh);
      window.removeEventListener('taxpay:story-payments-recovered',refresh);
    };
  },[ownerId,owner,mode,revision,enabled,local]);

  const openCase=(notice:StoredReceivedPaymentNotice,caseKind:CorrectionCaseKind)=>{
    if(state.owner!==owner||!enabled)return;
    try{
      queueReceivedPaymentCaseIntent(notice,caseKind);
      if(shouldOpenReceivedPaymentCaseDirectly(caseKind,Boolean(authenticatedUser),local))navigate('corrections');
      else navigate('secure_workspace',{returnTo:'corrections'});
    }catch{
      setAckError(tr('Could not prepare the request. Please retry.',
        'অনুরোধের তথ্য প্রস্তুত করা যায়নি। আবার চেষ্টা করুন।'));
    }
  };

  const acknowledge=async(notice:StoredReceivedPaymentNotice,read=true)=>{
    if(busyRef.current||notice.isRead===read||state.owner!==owner||ownerRef.current!==owner||!enabled||!mode||!ownerId||(!independentState&&!read))return;
    busyRef.current=notice.eventId;setBusy(notice.eventId);setAckError('');
    // Invalidate every poll begun before the read-state change was requested.
    const requestRevision=++loadRevisionRef.current;
    const stillActive=()=>ownerRef.current===owner&&requestRevision===loadRevisionRef.current;
    try{
      if(local)setDisconnectedRecipientNoticeState(ownerId,notice.eventId,{isRead:read});
      else if(independent)await changeReceivedNoticeState(mode,ownerId,read?'mark-read':'mark-unread',notice.eventId);
      else if(mode==='auth')await acknowledgeAccountReceivedPayment(ownerId,notice.eventId);
      else await acknowledgeReceivedPaymentNotice(ownerId,notice.eventId);
      if(!stillActive())return;
      const rows=await readRegister(mode,ownerId);
      const confirmed=rows.find(row=>row.eventId===notice.eventId);
      if(!confirmed||confirmed.isRead!==read||(read?!confirmed.acknowledgedAt:confirmed.acknowledgedAt!==null))
        throw Error('Read state has not been verified');
      if(stillActive())
        setState(previous=>previous.owner===owner?{owner,status:'ready',rows}:previous);
    }catch{
      if(stillActive())
        setAckError(tr('Read state could not be verified. Retry.',
          'পঠিত অবস্থা নিশ্চিত করা যায়নি। আবার চেষ্টা করুন।'));
    }finally{
      if(stillActive()&&busyRef.current===notice.eventId){busyRef.current=null;setBusy(null);}
    }
  };
  if(!enabled)return context==='activity'?<section className="taxpayer-records-panel taxpay-office-register-frame rounded-xl border border-taxpay-border bg-white" data-testid="recipient-activity-payments" aria-label={tr('Received payments','প্রাপ্ত পেমেন্ট')}>
    <TaxPayOfficeRegisterToolbar language={language} title={tr('Payments made on your behalf','আপনার পক্ষ থেকে করা পেমেন্ট')} count={0} total={0} countLabel={tr('Allocations','বরাদ্দ')}/>
    <TaxPayTableState>{tr('Received payment records are unavailable for this account.','এই অ্যাকাউন্টের প্রাপ্ত পেমেন্টের রেকর্ড পাওয়া যাচ্ছে না।')}</TaxPayTableState>
    <TaxPayTablePagination language={language} page={1} perPage={perPage} total={0} onPageChange={()=>{}} alwaysShow pageSizes={[10,25,50]}
      rowsPerPageLabel={tr('Rows per page','প্রতি পৃষ্ঠায় রেকর্ড')}
      labels={{previous:tr('Previous','আগের'),next:tr('Next','পরের'),showing:tr('Showing','দেখানো হচ্ছে'),of:tr('of','এর মধ্যে'),records:tr('records','রেকর্ড'),page:tr('Page','পৃষ্ঠা')}}/>
  </section>:null;
  const current=state.owner===owner?state:{owner,status:'loading' as const,rows:[]};
  const notifications=context==='notifications';
  const projection=notifications?null:projectRecipientPaymentActivity(current.rows,assessmentYear);
  const rows=projection?.rows??current.rows;
  const reportFor=(row:StoredReceivedPaymentNotice)=>(local||reports.phase==='ready')?(local?localCases:reports.rows).find(r=>r.caseKind==='UNSOLICITED_PAYMENT_REPORT'&&r.recipientEventId===row.eventId&&r.paymentId===row.paymentId&&r.allocationId===row.allocationId):undefined;
  const correctionFor=(row:StoredReceivedPaymentNotice)=>(local||reports.phase==='ready')?(local?localCases:reports.rows).find(r=>r.caseKind==='CORRECTION_REVIEW'&&r.recipientEventId===row.eventId&&r.paymentId===row.paymentId&&r.allocationId===row.allocationId&&!['APPROVED','REJECTED','APPROVER_CLOSED'].includes(r.reviewState??'')):undefined;
  // Completion describes the stored record, not an official Treasury settlement.
  const displayStatus=(row:StoredReceivedPaymentNotice)=>row.paymentStatus==='SIMULATED_SUCCESS'?tr('Completed','সম্পন্ন'):row.paymentStatus==='SIMULATED_INITIATED'?tr('Initiated','শুরু হয়েছে'):receivedPaymentNoticePresentation(row,language).status;
  const reportStatus=(row:StoredReceivedPaymentNotice)=>{
    const report=reportFor(row);
    return report?<p className="text-sm text-taxpay-muted" data-testid="recipient-report-status">{tr('Report status','রিপোর্টের অবস্থা')}: {local?tr('Submitted locally','স্থানীয়ভাবে জমা হয়েছে'):previewCorrectionStatus(report,language)} · {report.id}</p>:null;
  };
  const selected=detail?.owner===owner?rows.find(row=>row.eventId===detail.eventId):undefined;
  const heading=context==='notifications'?tr('Received payment notices','প্রাপ্ত পেমেন্টের বিজ্ঞপ্তি'):tr('Payments made on your behalf','আপনার পক্ষ থেকে করা পেমেন্ট');
  const filtered=filterStoredReceivedPaymentNotices(rows,{
    query:search,readStatus:notifications?readFilter:'all',dateFrom,dateTo,displayLanguage:language,includePaymentHead:!notifications
  }).filter(row=>notifications||matchesReceivedPaymentRegisterStatus(row,statusFilter));
  const invalidDates=Boolean(dateFrom&&dateTo&&dateFrom>dateTo);
  const currentPage=Math.max(1,Math.min(page,Math.ceil(filtered.length/perPage)));
  const pageRows=filtered.slice((currentPage-1)*perPage,currentPage*perPage);
  const clearFilters=()=>{setSearch('');setReadFilter('all');setStatusFilter('all');setDateFrom('');setDateTo('');setPage(1);};
  const paymentStatuses=receivedPaymentRegisterStatusOptions(language);
  const activeFilters=[
    ...(search.trim()?[{key:'search',label:search.trim(),onRemove:()=>{setSearch('');setPage(1);}}]:[]),
    ...(notifications&&readFilter!=='all'?[{key:'read',label:readFilter==='read'?tr('Read','পঠিত'):tr('Unread','অপঠিত'),onRemove:()=>{setReadFilter('all');setPage(1);}}]:[]),
    ...(!notifications&&statusFilter!=='all'?[{key:'payment-status',label:paymentStatuses.find(option=>option.value===statusFilter)?.label??statusFilter,onRemove:()=>{setStatusFilter('all');setPage(1);}}]:[]),
    ...(dateFrom?[{key:'from',label:tr('From','শুরু')+': '+dateFrom,onRemove:()=>{setDateFrom('');setPage(1);}}]:[]),
    ...(dateTo?[{key:'to',label:tr('To','শেষ')+': '+dateTo,onRemove:()=>{setDateTo('');setPage(1);}}]:[]),
  ];
  const exportHistory=()=>{
    setExportError('');
    if(context!=='activity'||state.owner!==owner||current.status!=='ready'||!filtered.length)return;
    try{
      const csv=buildReceivedPaymentRegisterCsv(filtered,language);
      const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
      const link=document.createElement('a');link.href=url;link.download='Sohojkor_received_payments.csv';
      document.body.appendChild(link);link.click();link.remove();
      window.setTimeout(()=>URL.revokeObjectURL(url),0);
    }catch{setExportError(tr('Export could not be prepared. Try again.','রপ্তানি তৈরি করা যায়নি। আবার চেষ্টা করুন।'));}
  };
  const registerActions:ReceivedRegisterActionsConfig|null=selected?{
    readToggle:(independentState||!selected.isRead)?{
      label:busy===selected.eventId?tr('Confirming…','নিশ্চিত করা হচ্ছে…'):selected.isRead?tr('Mark as unread','অপঠিত করুন'):tr('Mark as read','পঠিত করুন'),
      isRead:selected.isRead,
      disabled:busy!==null,
      onToggle:()=>void acknowledge(selected,!selected.isRead),
    }:undefined,
    disabled:busy!==null,
    onReport:()=>{setDetail(null);openCase(selected,'UNSOLICITED_PAYMENT_REPORT');},
    onCorrection:()=>{setDetail(null);openCase(selected,'CORRECTION_REVIEW');},
  }:null;
  const loadSelectedCertificate=Boolean(selected&&selected.paymentStatus!=='SIMULATED_INITIATED'&&mode&&ownerId);
  return <section className="taxpayer-records-panel taxpay-office-register-frame rounded-xl border border-taxpay-border bg-white"
    data-testid={context==='notifications'?'received-payment-notice-register':context==='dashboard'?'recipient-dashboard-payments':'recipient-activity-payments'}
    aria-label={heading}>
    <TaxPayOfficeRegisterToolbar language={language} title={heading}
      description={notifications?tr('Saved recipient allocations, including notices already read. These are payment records, not Treasury settlement or tax credit.',
        'ইতিমধ্যে পঠিত বিজ্ঞপ্তিসহ সংরক্ষিত প্রাপকের বরাদ্দ। এগুলো পেমেন্টের রেকর্ড, ট্রেজারি নিষ্পত্তি বা কর ক্রেডিট নয়।'):tr('Payment records for amounts paid on your behalf. A recorded payment does not confirm Treasury settlement or tax credit.',
        'আপনার পক্ষ থেকে পরিশোধ করা অর্থের পেমেন্ট রেকর্ড। পেমেন্ট রেকর্ড থাকলেই ট্রেজারি নিষ্পত্তি বা কর ক্রেডিট নিশ্চিত হয় না।')}
      count={filtered.length} total={rows.length} countLabel={context==='notifications'?tr('Notices','বিজ্ঞপ্তি'):tr('Allocations','বরাদ্দ')}
      searchValue={search} onSearchChange={value=>{setSearch(value);setPage(1);}}
      searchLabel={notifications?tr('Find a received notice','প্রাপ্ত বিজ্ঞপ্তি খুঁজুন'):tr('Find a received payment','প্রাপ্ত পেমেন্ট খুঁজুন')}
      searchPlaceholder={notifications?tr('Reference, payer, tax type or year','রেফারেন্স, পেমেন্টকারী, করের ধরন বা করবর্ষ'):tr('Reference, facilitator, tax type or year','রেফারেন্স, সহায়তাকারী, করের ধরন বা করবর্ষ')}
      filtersOpen={filtersOpen} onToggleFilters={()=>setFiltersOpen(value=>!value)} filterLabel={tr('Filter','ফিল্টার')}
      actions={context==='activity'?<button type="button" data-testid="received-payment-export" disabled={current.status!=='ready'||!filtered.length} onClick={exportHistory}
        aria-label={tr('Export filtered received payments as CSV','ফিল্টার করা প্রাপ্ত পেমেন্ট CSV হিসেবে নিন')}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-taxpay-border bg-white px-3 text-sm font-semibold text-taxpay-primary hover:bg-taxpay-light disabled:cursor-not-allowed disabled:opacity-50">
        <Download size={16} aria-hidden="true"/>{tr('Export CSV','CSV রপ্তানি')}</button>:undefined}/>
    {exportError&&<p role="alert" className="mt-2 text-sm text-taxpay-error">{exportError}</p>}
    {projection&&projection.inconsistentAllocationCount>0&&<p role="alert" className="mt-2 text-sm text-taxpay-error">{tr('Some allocation records conflict. Completed totals exclude them.','কিছু বরাদ্দের রেকর্ডে অমিল রয়েছে। সম্পন্ন মোট পরিমাণে সেগুলো বাদ দেওয়া হয়েছে।')}</p>}
    {projection&&current.status==='ready'&&<div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1" data-testid="recipient-completed-summary">
      <p className="text-sm text-taxpay-muted">{tr('Completed payments received','প্রাপ্ত সম্পন্ন পেমেন্ট')}: <strong className="text-taxpay-text tabular-nums">{projection.completedPaymentCount.toLocaleString(bn?'bn-BD':'en-BD')}</strong></p>
      <p className="text-sm text-taxpay-muted">{tr('Completed allocation total','সম্পন্ন বরাদ্দের মোট পরিমাণ')}: <strong className="text-taxpay-text tabular-nums">{formatRecipientCompletedMinor(projection.completedMinor,language)}</strong></p>
    </div>}
    <TaxPayOfficeRegisterFilters open={filtersOpen} className="taxpayer-transaction-filters taxpay-record-page-filters"
      testId="received-payment-filters" ariaLabel={tr('Received payment filters','প্রাপ্ত পেমেন্টের ফিল্টার')}>
      {notifications?<label className="taxpayer-transaction-filter">
        <span>{tr('Read status','পঠিত অবস্থা')}</span>
        <select value={readFilter} onChange={e=>{setReadFilter(e.target.value as 'all'|'read'|'unread');setPage(1);}}
          className="min-h-11 w-full rounded-lg border border-taxpay-border bg-white px-3 text-sm">
          <option value="all">{tr('All notices','সব বিজ্ঞপ্তি')}</option>
          <option value="unread">{tr('Unread','অপঠিত')}</option>
          <option value="read">{tr('Read','পঠিত')}</option>
        </select>
      </label>: <label className="taxpayer-transaction-filter">
        <span>{tr('Payment status','পেমেন্টের অবস্থা')}</span>
        <select value={statusFilter} onChange={e=>{setStatusFilter(e.target.value as ReceivedPaymentRegisterStatusFilter);setPage(1);}}
          className="min-h-11 w-full rounded-lg border border-taxpay-border bg-white px-3 text-sm">
          <option value="all">{tr('All statuses','সব অবস্থা')}</option>
          {paymentStatuses.map(option=><option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>}
      <label className="taxpayer-transaction-filter">
        <span>{tr('From date','শুরুর তারিখ')}</span>
        <input type="date" value={dateFrom} onChange={e=>{setDateFrom(e.target.value);setPage(1);}}
          className="min-h-11 w-full rounded-lg border border-taxpay-border bg-white px-3 text-sm"/>
      </label>
      <label className="taxpayer-transaction-filter">
        <span>{tr('To date','শেষ তারিখ')}</span>
        <input type="date" value={dateTo} onChange={e=>{setDateTo(e.target.value);setPage(1);}}
          className="min-h-11 w-full rounded-lg border border-taxpay-border bg-white px-3 text-sm"/>
      </label>
    </TaxPayOfficeRegisterFilters>
    <TaxPayActiveFilterChips language={language} filters={activeFilters} onClear={clearFilters} clearLabel={tr('Clear filters','ফিল্টার মুছুন')}/>
    {invalidDates&&<p role="alert" className="mt-2 text-sm text-taxpay-error">
      {tr('End date must be on or after start date.','শেষের তারিখ শুরুর তারিখের আগে হতে পারে না।')}
    </p>}
    {ackError&&<p role="alert" className="mt-2 text-sm text-taxpay-error">{ackError}</p>}
    {current.status==='loading'
      ?<TaxPayTableState>
        {notifications?tr('Loading received notices…','প্রাপ্ত বিজ্ঞপ্তি লোড হচ্ছে…'):tr('Loading received payments…','প্রাপ্ত পেমেন্ট লোড হচ্ছে…')}
      </TaxPayTableState>
      :current.status==='error'
        ?<TaxPayTableState tone="error"
          title={notifications?tr('Could not verify received notices.','প্রাপ্ত বিজ্ঞপ্তি যাচাই করা যায়নি।'):tr('Could not verify received payments.','প্রাপ্ত পেমেন্ট যাচাই করা যায়নি।')}
          action={<button type="button" className="min-h-11 rounded-lg border border-taxpay-border bg-white px-4 text-sm font-semibold text-taxpay-primary hover:bg-taxpay-light"
            onClick={()=>{setRevision(v=>v+1);window.dispatchEvent(new Event('taxpay:received-notices-changed'));}}>{tr('Retry','আবার চেষ্টা করুন')}</button>}/>
        :rows.length===0
          ?<TaxPayTableState>{tr('No received payments recorded.','এখনো প্রাপ্ত পেমেন্ট নেই।')}</TaxPayTableState>
          :filtered.length===0
            ?<TaxPayTableState>{notifications?tr('No received notices match these filters.','এই ফিল্টারে কোনো প্রাপ্ত বিজ্ঞপ্তি নেই।'):tr('No received payments match these filters.','এই ফিল্টারে কোনো প্রাপ্ত পেমেন্ট নেই।')}</TaxPayTableState>
          :<TaxPayTransactionGrid language={language} rows={pageRows} getRowKey={row=>row.eventId}
            ariaLabel={tr('Received payment register','প্রাপ্ত পেমেন্টের তালিকা')}
            testId="received-payment-notice-table" mobileTestId="received-payment-notice-cards"
            onViewRow={row=>{setDetail({owner,eventId:row.eventId});if(!row.isRead)void acknowledge(row);}}
            getRowClassName={row=>row.isRead?'hover:bg-taxpay-light':'taxpay-transaction-unread hover:bg-taxpay-light'}
            cells={{
              head:row=><div data-testid="recipient-payment-head"><TransactionSummaryCell language={language} values={[receivedPaymentHeadLabel(row,language)]} secondary={receivedPaymentNoticePresentation(row,language).category} reference={row.receiptReference??row.paymentId}/></div>,
              date:row=><div className="space-y-1"><time dateTime={row.createdAt}>{formatUiDateTime(row.createdAt,language,{timeZone:'Asia/Dhaka'})}</time><p className="text-sm text-taxpay-muted">{row.assessmentYear}</p></div>,
              by:row=><TransactionPartyCell language={language} parties={row.payerName?[{name:row.payerName}]:[]}/>,
              for:row=><TransactionPartyCell language={language} parties={[{name:boundProfile&&row.recipientTin===boundProfile.tin?(bn?boundProfile.nameBn:boundProfile.nameEn):receivedPaymentAccountLabel(language),tin:row.recipientTin}]}/>,
              status:row=><div className="space-y-1" data-testid="recipient-register-status-actions"><span className={tableStatusBadgeClass(correctionFor(row)?'PENDING':row.paymentStatus)} data-testid="recipient-register-payment-status">{correctionFor(row)?tr('Requested for correction','সংশোধনের অনুরোধ করা হয়েছে'):displayStatus(row)}</span>{correctionFor(row)&&<p className="text-sm text-taxpay-muted">{displayStatus(row)}</p>}{reportStatus(row)}</div>,
              amount:row=><p className="font-semibold tabular-nums whitespace-nowrap">{receivedPaymentNoticePresentation(row,language).amount}</p>
            }}/>}

    <TaxPayTablePagination language={language} page={current.status==='ready'?currentPage:1} perPage={perPage} total={current.status==='ready'?filtered.length:0}
      onPageChange={setPage} alwaysShow pageSizes={[10,25,50]} onPerPageChange={size=>{setPerPage(size);setPage(1);}}
      rowsPerPageLabel={tr('Rows per page','প্রতি পৃষ্ঠায় রেকর্ড')}
      labels={{previous:tr('Previous','আগের'),next:tr('Next','পরের'),showing:tr('Showing','দেখানো হচ্ছে'),of:tr('of','এর মধ্যে'),records:tr('records','রেকর্ড'),page:tr('Page','পৃষ্ঠা')}}/>
    {selected&&registerActions&&<TaxPayModal title={tr('Payment details','পেমেন্টের বিস্তারিত')} onClose={()=>setDetail(null)}
      closeIconLabel={tr('Close modal','বন্ধ করুন')}
      footer={loadSelectedCertificate?<span className="sr-only"/>:<ReceivedRegisterActionRow actions={registerActions} language={language}/>}>
      {loadSelectedCertificate&&mode&&ownerId?<RecipientRegisterCertificate key={owner+':'+selected.eventId} row={selected} mode={mode} ownerId={ownerId} local={local} language={language} registerActions={registerActions}/>:<ReceivedPaymentNoticeDetails notice={selected} language={language}/>}
      <p className="mt-3 text-sm">{tr('Payment head','পেমেন্ট খাত')}: {receivedPaymentHeadLabel(selected,language)}</p>{reportStatus(selected)}{ackError&&<p role="alert" className="text-sm text-taxpay-error">{ackError}</p>}
    </TaxPayModal>}
  </section>;
}
