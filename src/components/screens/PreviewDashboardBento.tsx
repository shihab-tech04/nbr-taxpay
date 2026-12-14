import React, {useEffect, useMemo, useRef, useState} from 'react';
import {ArrowRight, FileCheck2, RefreshCcw} from 'lucide-react';
import {ASSESSMENT_YEARS} from '../../data/mockData';
import {getDemoStoryPaymentHistory,simulationCategoryLabels} from '../../services/simulatedPaymentsApi';
import {createPaymentHistoryRefresh} from '../../services/paymentHistoryRefresh';
import {activePreviewSession} from '../../services/previewAccountSession';
import {assertPreviewDashboardOwnerScope, normalizeDashboardYear, projectPreviewDashboard, type PreviewDashboardRow} from '../../services/previewDashboardProjection';
import type {SimulationTransaction, SimulationUser} from '../../contracts/paymentSimulationContract';
import {loadBeneficiaries, type Beneficiary} from '../../services/beneficiaries';
import {sampleTinForUserNumber} from '../../data/sampleTinSuggestions';
import {maskTinForDisplay} from '../../services/tinDisplay';
import {taxpayerGreeting} from '../../services/taxpayerGreeting';
import {TaxpayerPageHeading, TaxpayerPageShell} from '../layout/TaxpayerPageStructure';
import {DashboardPaymentDrafts} from './DashboardPaymentDrafts';
import {usePreviewCorrectionRegister,previewCorrectionStatus} from '../../services/previewCorrections';
import {DemoServiceRecordsPanel} from './DemoServiceRecordsPanel';
import {BentoPaymentAnalytics} from './BentoPaymentAnalytics';
import {buildHeroServiceSlices, DashboardEmptyState, DashboardJourneySectionShell, SharedTaxpayerOverview, type SharedDashboardServiceSlice} from './DashboardSharedComposition';
import {formatDashboardChartMoney, serviceForCategory, type DashboardChartRecord} from './dashboardBentoAnalytics';
import {PaymentLifecycleDetails, type PaymentLifecycleRecord} from './EventBasedTaxLedger';
import {TaxPayModal} from '../ui/TaxPayModal';
import {UiButton,UiSelect} from '../ui/Controls';
import {ReceiptView} from '../common/ReceiptView';
import {useTaxState} from '../../services/taxState';
import {getDetailedStorySessionPayments} from '../../services/story1AccountPaymentHistory';
import {makeConfirmedReceipt} from '../../services/confirmedPaymentCertificate';
import {reuseRecordedPayment, type PaymentReuse} from '../../services/paymentReuse';
import {transactionBeneficiaryFallback} from '../../services/transactionTableSummary';
import {recordedActivityCategoryLabel} from '../../services/activityRecordedCategory';
import type {ChallanReceipt, PaymentCategory} from '../../types/tax';
import {DEMO_USERS, type DemoUserId} from '../../data/demoUsers';
import type {PaymentFormDraft} from '../../services/accountPaymentFormDrafts';
import {formatUiDateOnly} from '../../utils/timeFormat';
import '../../styles/taxpay-dashboard-bento.css';

type LoadState = {
  owner:SimulationUser|null;
  sessionKey:string;
  phase:'loading'|'ready'|'error';
  payerTransactions:SimulationTransaction[];
  beneficiaryTransactions:SimulationTransaction[];
  people:Beneficiary[];
};
type JourneyModalState = {
  row:PreviewDashboardRow;
  record:PaymentLifecycleRecord;
  receipts:ChallanReceipt[];
  reuse:PaymentReuse|null;
  checkingSnapshot:boolean;
};
type Props = {
  profileId:SimulationUser;
  demoUserId:DemoUserId;
  name:string;
  language:'en'|'bn';
  onNavigate:(route:'history'|'corrections'|'beneficiaries',params?:Record<string,unknown>)=>void;
  onPay:()=>void;
  onResumePaymentDraft?:(draft:PaymentFormDraft)=>void;
};
const panel='min-w-0 rounded-2xl border border-taxpay-border bg-white p-4 sm:p-5';
const money=(minor:bigint,language:'en'|'bn')=>{
  const locale=language==='bn'?'bn-BD':'en-BD';
  const major=new Intl.NumberFormat(locale).format(minor/100n);
  const fraction=minor%100n;
  return '৳'+major+(fraction?'.'+String(fraction).padStart(2,'0'):'');
};

/** Same recipient-first overview structure as user1, with capability-scoped
 * scenario records instead of user1's fixture. A failed read never becomes zero
 * or falls back to somebody else's preview payments. */
export const PreviewDashboardBento:React.FC<Props>=({profileId,demoUserId,name,language,onNavigate,onPay,onResumePaymentDraft})=>{
  const {startPaymentReuse,navigate}=useTaxState();
  const bn=language==='bn';
  const tr=(en:string,local:string)=>bn?local:en;
  const [year,setYear]=useState('2026-2027');
  const [tab,setTab]=useState<'drafts'|'requests'>('drafts');
  const [draftCount,setDraftCount]=useState<number|null>(null);
  const [retryNonce,setRetryNonce]=useState(0);
  const [selectedJourney,setSelectedJourney]=useState<JourneyModalState|null>(null);
  const journeyLookupSeq=useRef(0);
  const session=activePreviewSession();
  const sessionKey=session&&session.profileId===profileId?`${session.capability}:${session.paymentSessionId}`:profileId;
  const correctionRegister=usePreviewCorrectionRegister(profileId);
  const correctionCount=correctionRegister.count;
  const [snapshot,setSnapshot]=useState<LoadState>({
    owner:null,sessionKey:'',phase:'loading',payerTransactions:[],beneficiaryTransactions:[],people:[]
  });
  const [isRefreshing,setIsRefreshing]=useState(false);
  // Preserve the existing cross-browser Continue Draft journey: once saved drafts
  // load, show their cards without requiring a hidden tab to be opened first.
  useEffect(()=>{
    if(draftCount!==null&&draftCount>0)setTab('drafts');
  },[draftCount]);
  useEffect(()=>{
    setSnapshot({owner:profileId,sessionKey,phase:'loading',payerTransactions:[],beneficiaryTransactions:[],people:[]});
    setDraftCount(null);
    setSelectedJourney(null);
    journeyLookupSeq.current+=1;
    // Use the same serialized, owner-scoped refresh as Activity. A confirmed
    // payment can finish in a modal while this dashboard remains mounted.
    // Read both payer and beneficiary scoped feeds so a taxpayer's own
    // payments AND allocations paid on their behalf reconcile without
    // double-counting or conflating facilitator totals with recipient credits.
    setIsRefreshing(false);
    const queue=createPaymentHistoryRefresh(
      async()=>{
        const [payerTransactions,beneficiaryTransactions,result]=await Promise.all([
          getDemoStoryPaymentHistory(profileId,'payer'),
          getDemoStoryPaymentHistory(profileId,'beneficiary'),
          loadBeneficiaries(null).catch(()=>({people:[] as Beneficiary[]}))
        ]);
        assertPreviewDashboardOwnerScope(profileId,payerTransactions,beneficiaryTransactions);
        return {payerTransactions,beneficiaryTransactions,people:result.people};
      },
      ({payerTransactions,beneficiaryTransactions,people})=>{
        setIsRefreshing(false);
        setSnapshot({
          owner:profileId,sessionKey,phase:'ready',payerTransactions,beneficiaryTransactions,people
        });
      },
      ()=>{
        setIsRefreshing(false);
        setSnapshot({
          owner:profileId,sessionKey,phase:'error',payerTransactions:[],beneficiaryTransactions:[],people:[]
        });
      }
    );
    const onRecovered=()=>{
      setIsRefreshing(true);
      queue.refresh();
    };
    window.addEventListener('taxpay:story-payments-recovered',onRecovered);
    window.addEventListener('taxpay:received-notices-changed',onRecovered);
    window.addEventListener('taxpay:beneficiaries-changed',onRecovered);
    window.addEventListener('taxpay:preview-corrections-changed',onRecovered);
    window.addEventListener('taxpay:correction-notices-changed',onRecovered);
    window.addEventListener('focus',queue.poll);
    window.addEventListener('online',queue.poll);
    queue.refresh();
    // Match Activity's fallback for delayed SQL indexing or cross-tab payments.
    const timer=window.setInterval(queue.poll,7000);
    return()=>{
      queue.dispose();
      window.removeEventListener('taxpay:story-payments-recovered',onRecovered);
      window.removeEventListener('taxpay:received-notices-changed',onRecovered);
      window.removeEventListener('taxpay:beneficiaries-changed',onRecovered);
      window.removeEventListener('taxpay:preview-corrections-changed',onRecovered);
      window.removeEventListener('taxpay:correction-notices-changed',onRecovered);
      window.removeEventListener('focus',queue.poll);
      window.removeEventListener('online',queue.poll);
      window.clearInterval(timer);
    };
  },[profileId,sessionKey,retryNonce]);
  const visible=snapshot.owner===profileId&&snapshot.sessionKey===sessionKey
    ?snapshot
    :{owner:profileId,sessionKey,phase:'loading' as const,payerTransactions:[],beneficiaryTransactions:[],people:[]};
  const valid=visible.phase==='ready';
  const ownerTin=sampleTinForUserNumber(Number(profileId.slice(4)))??'';
  const projection=useMemo(()=>projectPreviewDashboard(
    profileId,
    year,
    valid?visible.payerTransactions:[],
    valid?visible.beneficiaryTransactions:[],
    ASSESSMENT_YEARS
  ),[profileId,year,valid,visible.payerTransactions,visible.beneficiaryTransactions]);
  const {years,payerRows,receivedRows,journeyRows,receivedTotal,overviewTotal,overviewMode,completedCount}=projection;
  const heroServices=useMemo<SharedDashboardServiceSlice[]>(()=>{
    if(!valid||overviewTotal<=0n)return [];
    const sourceRows=overviewMode==='recipient'?receivedRows:payerRows;
    const byCat=new Map<PaymentCategory,bigint>();
    for(const row of sourceRows){
      for(const alloc of row.allocations){
        byCat.set(alloc.category,(byCat.get(alloc.category)??0n)+BigInt(alloc.amountMinor));
      }
    }
    return buildHeroServiceSlices(
      [...byCat.entries()].map(([category,amountMinor])=>({
        key:category,
        label:(simulationCategoryLabels as Partial<Record<PaymentCategory,{en:string;bn:string}>>)[category]?.[language]??recordedActivityCategoryLabel(category,language),
        amountMinor,
      })),
      language,
      formatDashboardChartMoney,
    );
  },[valid,overviewTotal,overviewMode,receivedRows,payerRows,language]);
  const resolveRecipientMeta=(beneficiary:string)=>{
    const userMatch=/^user(\d+)$/.exec(beneficiary);
    const savedMatch=/^SAVED_TIN:([0-9]{12,13})$/.exec(beneficiary);
    const aliasTin=userMatch?sampleTinForUserNumber(Number(userMatch[1]))??undefined:savedMatch?.[1];
    const demoTin=userMatch&&Object.hasOwn(DEMO_USERS,beneficiary)?DEMO_USERS[beneficiary as DemoUserId].tin:undefined;
    const tin=aliasTin??demoTin;
    const saved=visible.people.find(p=>(aliasTin&&p.tin===aliasTin)||(demoTin&&p.tin===demoTin));
    if(saved?.display_name?.trim())return {tin:saved.tin,label:saved.display_name.trim()};
    if(beneficiary===profileId)return {tin,label:name||profileId};
    if(savedMatch&&tin)return {tin,label:(language==='bn'?'করদাতার টিআইএন ':'Taxpayer TIN ')+maskTinForDisplay(tin)};
    if(userMatch)return {tin,label:(language==='bn'?'করদাতা অ্যাকাউন্ট ':'Taxpayer Account ')+userMatch[1]};
    return {tin,label:''};
  };
  const dashboardChartRecords=useMemo<DashboardChartRecord[]>(()=>{
    if(!valid)return [];
    const records:DashboardChartRecord[]=[];
    for(const tx of visible.payerTransactions){
      if(tx.payer!==profileId||tx.state!=='SIMULATED'||!tx.allocations.length)continue;
      const byCategory=new Map<string,typeof tx.allocations>();
      for(const alloc of tx.allocations){
        if(!Number.isSafeInteger(alloc.amountMinor)||alloc.amountMinor<=0)continue;
        byCategory.set(alloc.category,[...(byCategory.get(alloc.category)??[]),alloc]);
      }
      const receipts:ChallanReceipt[]=[];
      let groupMinor=0;
      for(const [category,allocs] of byCategory.entries()){
        const cat=category as PaymentCategory;
        const catMinor=allocs.reduce((sum,a)=>sum+a.amountMinor,0);
        groupMinor+=catMinor;
        receipts.push({
          id:tx.id,
          paymentTransactionId:`${tx.transactionId}::${category}`,
          challanNo:tx.id,
          tokenNumber:'—',
          paymentCategory:cat,
          assessmentYear:[...new Set(allocs.map(a=>a.assessmentYear))].join(', '),
          payerName:name||profileId,
          payerTin:ownerTin,
          taxpayerTin:ownerTin,
          taxZone:'',
          taxCircle:'',
          isRepresentativePayment:allocs.some(a=>a.beneficiary!==profileId),
          isWithholding:cat==='SOURCE_TAX_DEPOSIT',
          items:[],
          allocationItems:allocs.map(a=>{
            const meta=resolveRecipientMeta(a.beneficiary);
            return {
              taxpayerName:meta.label,
              ...(meta.tin?{taxpayerTin:meta.tin}:{}),
              paymentServiceEn:simulationCategoryLabels[a.category]?.en??a.category,
              paymentServiceBn:simulationCategoryLabels[a.category]?.bn??a.category,
              assessmentYear:a.assessmentYear,
              amountMinor:a.amountMinor,
            };
          }),
          totalAmount:catMinor/100,
          paymentMethod:'SIMULATED',
          gatewayTransactionId:tx.transactionId,
          treasuryStatus:'INITIATED',
          taxCreditStatus:'PENDING_RECONCILIATION',
          createdAt:tx.createdAt,
          isSimulatedDemo:true,
        });
      }
      if(!receipts.length)continue;
      const txYears=[...new Set(tx.allocations.map(a=>normalizeDashboardYear(a.assessmentYear)).filter(Boolean))];
      records.push({
        id:tx.transactionId,
        year:txYears[0]||year,
        kind:serviceForCategory((byCategory.keys().next().value??'OTHER_TAX_PAYMENT') as PaymentCategory),
        amount:groupMinor/100,
        state:'POSTED',
        sql:{receipts},
      });
    }
    return records;
  },[valid,visible.payerTransactions,visible.people,profileId,name,ownerTin,year,language]);
  const openJourneyDetail=(row:PreviewDashboardRow)=>{
    const tx=(valid?[...visible.payerTransactions,...visible.beneficiaryTransactions]:[])
      .find(item=>item.transactionId===row.id);
    const scopedAllocations=row.role==='recipient'
      ?row.allocations
      :(tx?.allocations.length?tx.allocations:row.allocations);
    const record:PaymentLifecycleRecord={
      reference:tx?.id??row.id,
      transactionId:row.id,
      payerName:row.payer,
      taxpayerName:row.role==='recipient'
        ?profileId
        :scopedAllocations.length===1?transactionBeneficiaryFallback(scopedAllocations[0].beneficiary,language):undefined,
      assessmentYear:[...new Set(scopedAllocations.map(a=>a.assessmentYear))].join(', '),
      paymentType:[...new Set(scopedAllocations.map(a=>simulationCategoryLabels[a.category]?.[language]||a.category))].join(', '),
      amountMinor:Number(row.amountMinor),
      createdAt:row.date,
      status:tr('Recorded','নথিভুক্ত'),
      financialReceiptStatus:tr('Not verified','যাচাই হয়নি'),
      taxCreditStatus:tr('Not verified','যাচাই হয়নি'),
      source:tr('Sohojkor payment event','সহজকর পেমেন্ট ইভেন্ট'),
      events:(tx?.events??[]).map(e=>({
        id:String(e.id),
        title:e.action.replaceAll('_',' '),
        occurredAt:e.occurredAt,
        source:'Sohojkor SQL',
        note:e.note,
      })),
      allocations:scopedAllocations.map(a=>({
        id:a.id,
        title:transactionBeneficiaryFallback(a.beneficiary,language)+' · '+(simulationCategoryLabels[a.category]?.[language]||a.category),
        assessmentYear:a.assessmentYear,
        amountMinor:a.amountMinor,
      })),
    };
    const seq=++journeyLookupSeq.current;
    const isPayer=row.role==='payer';
    setSelectedJourney({row,record,receipts:[],reuse:null,checkingSnapshot:isPayer});
    if(!isPayer)return;
    void getDetailedStorySessionPayments().then(payments=>{
      if(journeyLookupSeq.current!==seq)return;
      const direct=payments.find(p=>p.id===row.id);
      const receipts:ChallanReceipt[]=[];
      if(direct){
        try{receipts.push(makeConfirmedReceipt(direct));}catch{/* Keep record lifecycle view when snapshot cannot be certified. */}
      }
      const batchId=receipts[0]?.batchId;
      const batchReceipts=batchId
        ?payments.flatMap(p=>{
          try{const r=makeConfirmedReceipt(p);return r.batchId===batchId?[r]:[];}catch{return [];}
        })
        :receipts;
      let reuse:PaymentReuse|null=null;
      try{
        const matchingItems=payments.filter(p=>batchId?batchReceipts.some(r=>r.paymentTransactionId===p.id):p.id===row.id);
        const sourceSnapshotsVerified=matchingItems.length>0&&matchingItems.every(p=>{
          const snap=p.details.receiptSnapshot;
          return Boolean(snap)&&typeof snap==='object'&&!Array.isArray(snap)&&
            (snap as Record<string,unknown>).paymentCategory===p.service&&
            Array.isArray((snap as Record<string,unknown>).items)&&
            typeof (snap as Record<string,unknown>).totalAmount==='number'&&
            Math.round(((snap as Record<string,unknown>).totalAmount as number)*100)===p.amountMinor;
        });
        if(sourceSnapshotsVerified&&batchReceipts.length===matchingItems.length){
          reuse=reuseRecordedPayment(batchReceipts,profileId,ownerTin||null,batchId??row.id);
        }
      }catch{reuse=null;}
      setSelectedJourney(curr=>curr&&curr.row.id===row.id?{...curr,receipts:batchReceipts,reuse,checkingSnapshot:false}:curr);
    }).catch(()=>{
      if(journeyLookupSeq.current!==seq)return;
      setSelectedJourney(curr=>curr&&curr.row.id===row.id?{...curr,checkingSnapshot:false}:curr);
    });
  };
  const formatDate=(value:string)=>formatUiDateOnly(value,language,{timeZone:'UTC'});
  const greeting=taxpayerGreeting(language,new Date().getHours(),name,true);
  const noPayments=valid&&journeyRows.length===0;
  const readMessage=visible.phase==='error'
    ?tr('Payment records could not be loaded. Try again from payment history.','পেমেন্ট রেকর্ড লোড হয়নি। পেমেন্ট ইতিহাস থেকে আবার চেষ্টা করুন।')
    :visible.phase==='loading'
      ?tr('Loading your recorded payment activity…','আপনার পেমেন্ট কার্যক্রম লোড হচ্ছে…')
      :tr('No payments have been recorded for this assessment year.','এই করবর্ষে কোনো পেমেন্ট রেকর্ড নেই।');
  return <TaxpayerPageShell className={'taxpayer-workspace mx-auto max-w-7xl space-y-4 pb-12 '+(bn?'font-bengali':'')}
    data-testid="dashboard-unified-preview" data-account-id={profileId} data-dashboard-view="true">
    <section aria-label={tr('Welcome','স্বাগতম')} className="space-y-1 px-1">
      <p className="text-sm text-taxpay-muted">{greeting.salutation}</p>
      <p className="text-lg font-semibold text-taxpay-text">{greeting.welcome}</p>
      <p className="text-sm text-taxpay-muted">{tr('User ID: ','ইউজার আইডি: ')}{profileId}</p>
    </section>

    <SharedTaxpayerOverview
      headerSlot={<TaxpayerPageHeading title={tr('Your tax overview','আপনার করের সারসংক্ষেপ')}
        description={tr('Payments, recipients and follow-ups for your assessment year.','আপনার করবর্ষের পেমেন্ট, প্রাপক ও পরবর্তী করণীয়।')}
        className="taxpayer-dashboard-header taxpayer-dashboard-header--overview"
        actions={<label className="taxpay-unified-year">{tr('Assessment year','করবর্ষ')}
          <UiSelect aria-label={tr('Assessment year','করবর্ষ')} className="!w-auto text-sm" value={year}
            onChange={e=>setYear(e.target.value)}>
            {years.map(value=><option value={value} key={value}>{value}</option>)}
          </UiSelect>
        </label>}/>}
      gridTestId="taxpayer-overview-bento"
      gridAttributes={{
        'data-drafts-empty':draftCount===0?'true':'false',
        'data-dashboard-empty':valid&&overviewTotal===0n?'true':'false',
      }}
      summaryPanelClassName={panel}
      heroAriaLabel={tr('Payment and request summary','পেমেন্ট ও আবেদনের সারসংক্ষেপ')}
      heroEyebrow={<><FileCheck2 size={17} aria-hidden="true"/>{overviewMode==='recipient'?tr('Received allocation','প্রাপ্ত বরাদ্দ'):tr('Payment activity','পেমেন্ট কার্যক্রম')} · {year}</>}
      heroHeading={tr('Payments at a glance','এক নজরে আপনার পেমেন্ট')}
      sourceIndicator={overviewMode==='recipient'
        ?tr('Allocation paid on your behalf — not a confirmed tax credit','আপনার পক্ষে পরিশোধিত বরাদ্দ — নিশ্চিত কর ক্রেডিট নয়')
        :tr('Application payment activity — not confirmed tax credits','অ্যাপের পেমেন্ট কার্যক্রম — নিশ্চিত কর ক্রেডিট নয়')}
      heroTotal={valid?money(overviewTotal,language):'—'}
      heroStatusRole={visible.phase==='error'?'alert':'status'}
      heroStatusText={journeyRows.length
        ?(overviewMode==='recipient'
          ?tr('Latest allocation paid on your behalf','আপনার পক্ষে সর্বশেষ বরাদ্দ')+': '+money(receivedRows[0].amountMinor,language)+' · '+formatDate(receivedRows[0].date)
          :tr('Latest payment activity','সর্বশেষ পেমেন্ট')+': '+money(payerRows[0].amountMinor,language)+' · '+formatDate(payerRows[0].date))
        :readMessage}
      heroReceivedSummary={valid&&receivedRows.length>0?<p data-testid="dashboard-received-total" className="mt-1 text-sm tabular-nums opacity-95">
        {tr('Paid on your behalf','আপনার পক্ষে পরিশোধিত')}: {money(receivedTotal,language)} ({receivedRows.length})
      </p>:undefined}
      heroTotalMinorForChart={valid?overviewTotal:0n}
      heroServices={heroServices}
      heroChartAriaLabel={tr('Largest payment service share','সর্বোচ্চ সেবার অংশ')}
      heroChartLegendAriaLabel={tr('Payment service amounts','পেমেন্টের ধরন অনুযায়ী পরিমাণ')}
      heroLargestShareLabel={tr('Largest share','সর্বোচ্চ অংশ')}
      heroAction={<UiButton type="button" variant="outline" className="taxpay-overview-feature__action"
        onClick={journeyRows.length||!valid?()=>onNavigate('history',{dashboardYear:year}):onPay}>
        {journeyRows.length||!valid?tr('View payment history','পেমেন্ট ইতিহাস দেখুন'):tr('Make your first payment','প্রথম পেমেন্ট করুন')}
        <ArrowRight size={16} aria-hidden="true"/>
      </UiButton>}
      heroRetryAction={visible.phase==='error'?<UiButton type="button" variant="outline" data-testid="dashboard-retry-button"
        className="taxpay-overview-feature__action"
        onClick={()=>setRetryNonce(n=>n+1)}>
        <RefreshCcw size={16} aria-hidden="true"/>{tr('Retry','আবার চেষ্টা করুন')}
      </UiButton>:undefined}
      metricsAriaLabel={tr('Payment and request summary','পেমেন্ট ও আবেদনের সারসংক্ষেপ')}
      metrics={[
        {
          key:'completed',
          label:tr('Completed payments','সম্পন্ন পেমেন্ট'),
          value:valid?completedCount:'—',
          sublabel:noPayments?tr('No activity','কার্যক্রম নেই'):undefined,
          onClick:()=>onNavigate('history',{dashboardYear:year}),
        },
        {
          key:'drafts',
          label:tr('Saved drafts','সংরক্ষিত খসড়া'),
          value:draftCount===null?'—':draftCount,
          sublabel:draftCount===0?tr('No drafts','কোনো খসড়া নেই'):undefined,
          onClick:()=>setTab('drafts'),
        },
        {
          key:'requests',
          label:tr('Correction requests','সংশোধনের আবেদন'),
          value:correctionCount??'—',
          sublabel:tr('View requests','আবেদন দেখুন'),
          onClick:()=>setTab('requests'),
        },
      ]}
      followups={{
        containerAriaLabel:tr('Follow-ups','পরবর্তী করণীয়'),
        title:tr('Follow-ups','পরবর্তী করণীয়'),
        tabGroupAriaLabel:tr('Follow-up type','পরবর্তী করণীয়ের ধরন'),
        activeTab:tab,
        onSelectTab:setTab,
        draftsLabel:tr('Drafts','খসড়া'),
        draftsCount:draftCount===null?'—':draftCount,
        draftsControlsId:'taxpayer-dashboard-draft-section',
        requestsLabel:tr('Requests','আবেদন'),
        requestsCount:correctionCount??'—',
        requestsControlsId:'dashboard-correction-requests',
        children:<>
          <div hidden={tab!=='drafts'} className="taxpay-bento-drafts" id="taxpayer-dashboard-draft-section" tabIndex={-1}>
            {onResumePaymentDraft&&<DashboardPaymentDrafts language={language} onResume={onResumePaymentDraft}
              onCountChange={setDraftCount} onStartPayment={onPay}/>}
            {!onResumePaymentDraft&&<DashboardEmptyState icon="draft" title={tr('No saved payment drafts','কোনো সংরক্ষিত খসড়া নেই')}
              detail={tr('Start a payment and save it to continue later.','পেমেন্ট শুরু করে পরে চালিয়ে যাওয়ার জন্য সংরক্ষণ করুন।')}/>}
          </div>
          <section id="dashboard-correction-requests" tabIndex={-1} hidden={tab!=='requests'} className={panel+' taxpay-bento-corrections'} aria-labelledby="dashboard-correction-requests-title">
            <div className="taxpay-unified-followups__empty">
              <p className="text-sm text-taxpay-muted">{tr('Correction requests from all assessment years.','সব করবর্ষের সংশোধনের আবেদন।')}</p>
              {correctionRegister.phase==='loading'?<p role="status" className="text-sm text-taxpay-muted">{tr('Loading correction requests…','আবেদন লোড হচ্ছে…')}</p>
                :correctionRegister.phase==='error'?<div role="alert" className="space-y-2 text-sm"><p>{tr('Correction request history unavailable.','আবেদনের ইতিহাস পাওয়া যাচ্ছে না।')}</p><UiButton type="button" variant="quiet" className="taxpay-unified-text-link !min-h-0 !p-0 text-sm" onClick={correctionRegister.retry}>{tr('Retry','আবার চেষ্টা করুন')}</UiButton></div>
                :correctionRegister.rows.length?<ul data-testid="dashboard-recorded-corrections" className="w-full space-y-2">{correctionRegister.rows.slice(0,3).map(request=><li key={request.id} className="rounded-lg border border-taxpay-border p-3 min-w-0"><p className="break-all text-sm font-semibold">{request.originalReference}</p><p className="text-sm">{previewCorrectionStatus(request,language)} · {request.currentAY} → {request.proposedAY}</p><p className="break-words text-sm">{request.reason}</p></li>)}</ul>
                :<DashboardEmptyState icon="request" title={tr('No correction requests yet','এখনো কোনো সংশোধনের আবেদন নেই')}
                  detail={tr('Open your requests to review their current status.','আবেদনগুলোর বর্তমান অবস্থা দেখতে আবেদন বিভাগে যান।')}/>}
              <UiButton type="button" variant="quiet" className="taxpay-unified-text-link !min-h-0 !p-0 text-sm" onClick={()=>onNavigate('corrections')}>
                {tr('View requests','আবেদন দেখুন')} <ArrowRight size={15} aria-hidden="true"/>
              </UiButton>
            </div>
          </section>
        </>,
      }}
      analyticsSlot={<BentoPaymentAnalytics
        records={dashboardChartRecords}
        people={visible.people.map(p=>({tin:p.tin,tag:p.tag,relationship:p.relationship,display_name:p.display_name}))}
        year={year}
        ownerTin={ownerTin}
        language={language}
        loadState={visible.phase}
        isRefreshing={isRefreshing}
        hasReceivedOnly={valid&&payerRows.length===0&&receivedRows.length>0}
        sourceLoadError={visible.phase==='error'}
        allowExamples={false}
        previewOnlyExamples={false}
        onRetry={()=>setRetryNonce(n=>n+1)}
        onManageBeneficiaries={()=>onNavigate('beneficiaries')}
        onOpenBeneficiary={tin=>navigate('beneficiaries',{openBeneficiaryTin:tin,returnTo:'taxpayer_home'})}
        onOpenHistory={(tag,service,recipientTin)=>navigate('history',{
          ...(tag?{dashboardTagFilter:tag}:{}),
          ...(service&&service!=='all'?{dashboardService:service}:{}),
          ...(recipientTin?{dashboardRecipientTin:recipientTin}:{}),
          dashboardYear:year,
        })}
      />}
      journeySlot={<DashboardJourneySectionShell
        panelClassName={panel}
        wrapperClassName="taxpay-bento-recent"
        titleId="taxpayer-recent-activity-title"
        title={tr('My tax journey','আমার কর যাত্রা')}
        headerAction={journeyRows.length>0?<UiButton type="button" variant="quiet" className="taxpay-unified-text-link !min-h-0 !p-0 text-sm" onClick={()=>onNavigate('history',{dashboardYear:year})}>
          {tr('View all activity','সব কার্যক্রম দেখুন')} <ArrowRight size={15} aria-hidden="true"/>
        </UiButton>:undefined}>
        {journeyRows.length?<ol className="taxpay-unified-timeline">
          {journeyRows.slice(0,5).map(row=><li key={row.id} data-journey-role={row.role}>
            <div><strong>{row.role==='recipient'?tr('Paid on your behalf','আপনার পক্ষে পরিশোধিত'):tr('Recorded payment','নথিভুক্ত পেমেন্ট')}</strong>
              <p>{formatDate(row.date)}</p></div>
            <strong className="tabular-nums">{money(row.amountMinor,language)}</strong>
            <UiButton type="button" variant="quiet" className="taxpay-unified-text-link !min-h-0 !p-0 text-sm" onClick={()=>openJourneyDetail(row)}>
              {tr('Details','বিস্তারিত')}
            </UiButton>
          </li>)}
        </ol>:<DashboardEmptyState icon="journey"
          title={valid?tr('Your tax journey is empty','আপনার কর যাত্রা ফাঁকা')
            :visible.phase==='loading'?tr('Loading your tax journey…','আপনার কর যাত্রা লোড হচ্ছে…')
            :tr('Payment activity unavailable','পেমেন্ট কার্যক্রম পাওয়া যায়নি')}
          detail={valid?tr('Completed payments will appear here in chronological order.','সম্পন্ন পেমেন্টগুলো এখানে তারিখ অনুযায়ী দেখা যাবে।'):readMessage}/>}
      </DashboardJourneySectionShell>}
      afterGridSlot={<section className="taxpay-unified-source-records" aria-label={tr('Account service records','অ্যাকাউন্ট সেবার রেকর্ড')}>
        <DemoServiceRecordsPanel userId={demoUserId} language={language}/>
      </section>}
    />
    {selectedJourney&&<TaxPayModal
      title={tr('Payment details','পেমেন্টের বিবরণ')}
      onClose={()=>{journeyLookupSeq.current+=1;setSelectedJourney(null);}}
      closeIconLabel={tr('Close modal','বন্ধ করুন')}
      hideFooter
      className="taxpayer-transaction-detail">
      {selectedJourney.receipts.length>0
        ?<div className="space-y-4">
          {selectedJourney.receipts.map((receipt,index)=><ReceiptView
            key={receipt.paymentTransactionId}
            receipt={receipt}
            embedded
            accountRecordView
            suppressFooterActions={index>0}
            payAgainTestId="recorded-pay-again-detail"
            transactionActions={index===0}
            onPayAgain={index===0&&selectedJourney.reuse?()=>{const reuse=selectedJourney.reuse;journeyLookupSeq.current+=1;setSelectedJourney(null);if(reuse)startPaymentReuse(reuse);}:undefined}
            onApplyForCorrection={index===0?()=>{const reference=receipt.challanNo;journeyLookupSeq.current+=1;setSelectedJourney(null);navigate('corrections',{originalReference:reference});}:undefined}
          />)}
        </div>
        :<div className="space-y-4">
          <PaymentLifecycleDetails record={selectedJourney.record} language={language}/>
          {selectedJourney.row.role==='payer'&&!selectedJourney.checkingSnapshot&&<p role="status" className="text-sm text-taxpay-muted">
            {tr('Original receipt snapshot unavailable for Pay Again; review full records in Activity.','আগের রসিদ স্ন্যাপশট পাওয়া যায়নি; সম্পূর্ণ তথ্য কার্যক্রমে দেখুন।')}
          </p>}
          <div className="flex flex-wrap justify-end gap-2">
            <UiButton type="button" variant="outline" className="text-sm"
              onClick={()=>{const reference=selectedJourney.record.reference;journeyLookupSeq.current+=1;setSelectedJourney(null);navigate('corrections',{originalReference:reference});}}>
              {tr('Request correction','সংশোধনের আবেদন')}
            </UiButton>
            <UiButton type="button" variant="outline" className="text-sm"
              onClick={()=>{journeyLookupSeq.current+=1;setSelectedJourney(null);onNavigate('history');}}>
              {tr('View all activity','সব কার্যক্রম দেখুন')}
            </UiButton>
          </div>
        </div>}
    </TaxPayModal>}
  </TaxpayerPageShell>;
};

