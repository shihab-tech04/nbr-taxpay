import React, {useEffect,useMemo,useState} from 'react';
import {FileText} from 'lucide-react';
import {useTaxState} from '../../services/taxState';
import {useAccountIdentity} from '../../services/accountIdentity';
import {loadAccountTaxJourney,type AccountJourneyItem} from '../../services/accountTaxJourney';
import {formattedReviewAmount} from '../../services/accountReviewHistory';
import {TaxpayerActivityTabs,TaxpayerPageHeading,TaxpayerPageShell} from '../layout/TaxpayerPageStructure';
import {AccountSqlPaymentJourney} from './AccountSqlPaymentJourney';
import {
  getDemoStoryPaymentHistory,simulationCategoryLabels,
  type SimulationTransaction,type SimulationUser
} from '../../services/simulatedPaymentsApi';
import {createPaymentHistoryRefresh} from '../../services/paymentHistoryRefresh';
import {activePreviewSession} from '../../services/previewAccountSession';
import {assertPreviewDashboardOwnerScope} from '../../services/previewDashboardProjection';
import {transactionBeneficiaryFallback} from '../../services/transactionTableSummary';
import {PaymentLifecycleDetails,type PaymentLifecycleRecord} from './EventBasedTaxLedger';
import {TaxPayModal} from '../ui/TaxPayModal';
import {
  TaxPayActiveFilterChips,
  TaxPayAssessmentYearFilter,
  TaxPayOfficeRegisterFilters,
  TaxPayOfficeRegisterToolbar,
  TaxPayTableState,
} from '../ui/TaxPayDataTable';
import {formatUiDateOnly,formatUiDateTime} from '../../utils/timeFormat';
import {UiButton} from '../ui/Controls';
import {countActiveTableFilters, downloadTableCsv} from '../../utils/unifiedTableHelpers';

type LoadState={uid:string|null;phase:'loading'|'ready'|'error';events:AccountJourneyItem[]};

type PreviewJourneyEntry = {
  key: string;
  transactionId: string;
  reference: string;
  occurredAt: string;
  assessmentYear: string;
  beneficiaryLabel: string;
  paymentHead: string;
  amountMinor: number;
  role: 'payer' | 'recipient';
  payer: SimulationUser;
  state: string;
  record: PaymentLifecycleRecord;
};

type PreviewJourneyState = {
  owner: SimulationUser | null;
  sessionKey: string;
  phase: 'loading' | 'ready' | 'error';
  payerRows: SimulationTransaction[];
  beneficiaryRows: SimulationTransaction[];
};

function PreviewSqlPaymentJourney({profileId,language}:{profileId:SimulationUser;language:'en'|'bn'}) {
  const bn=language==='bn';
  const tr=(en:string,bengali:string)=>bn?bengali:en;
  const session=activePreviewSession();
  const sessionKey=session&&session.profileId===profileId?`${session.capability}:${session.paymentSessionId}`:profileId;
  const [retryNonce,setRetryNonce]=useState(0);
  const [search,setSearch]=useState('');
  const [assessmentYear,setAssessmentYear]=useState('all');
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [selected,setSelected]=useState<PaymentLifecycleRecord|null>(null);
  const [snapshot,setSnapshot]=useState<PreviewJourneyState>({
    owner:null,sessionKey:'',phase:'loading',payerRows:[],beneficiaryRows:[]
  });

  useEffect(()=>{
    setSnapshot({owner:profileId,sessionKey,phase:'loading',payerRows:[],beneficiaryRows:[]});
    setSelected(null);
    const queue=createPaymentHistoryRefresh(
      async()=>{
        const [payerRows,beneficiaryRows]=await Promise.all([
          getDemoStoryPaymentHistory(profileId,'payer'),
          getDemoStoryPaymentHistory(profileId,'beneficiary'),
        ]);
        assertPreviewDashboardOwnerScope(profileId,payerRows,beneficiaryRows);
        return {payerRows,beneficiaryRows};
      },
      ({payerRows,beneficiaryRows})=>setSnapshot({
        owner:profileId,sessionKey,phase:'ready',payerRows,beneficiaryRows
      }),
      ()=>setSnapshot({owner:profileId,sessionKey,phase:'error',payerRows:[],beneficiaryRows:[]})
    );
    const onRecovered=()=>queue.refresh();
    window.addEventListener('taxpay:story-payments-recovered',onRecovered);
    window.addEventListener('taxpay:received-notices-changed',onRecovered);
    window.addEventListener('taxpay:preview-corrections-changed',onRecovered);
    window.addEventListener('taxpay:correction-notices-changed',onRecovered);
    window.addEventListener('focus',queue.poll);
    window.addEventListener('online',queue.poll);
    queue.refresh();
    const timer=window.setInterval(queue.poll,7000);
    return()=>{
      queue.dispose();
      window.removeEventListener('taxpay:story-payments-recovered',onRecovered);
      window.removeEventListener('taxpay:received-notices-changed',onRecovered);
      window.removeEventListener('taxpay:preview-corrections-changed',onRecovered);
      window.removeEventListener('taxpay:correction-notices-changed',onRecovered);
      window.removeEventListener('focus',queue.poll);
      window.removeEventListener('online',queue.poll);
      window.clearInterval(timer);
    };
  },[profileId,sessionKey,retryNonce]);

  const visibleState=snapshot.owner===profileId&&snapshot.sessionKey===sessionKey
    ?snapshot
    :{owner:profileId,sessionKey,phase:'loading' as const,payerRows:[],beneficiaryRows:[]};

  const entries=useMemo<PreviewJourneyEntry[]>(()=>{
    if(visibleState.phase!=='ready')return [];
    const seenTx=new Set<string>();
    const list:PreviewJourneyEntry[]=[];
    const buildRecord=(tx:SimulationTransaction,role:'payer'|'recipient',allocations:SimulationTransaction['allocations']):PaymentLifecycleRecord=>{
      const scopedMinor=allocations.reduce((sum,a)=>sum+a.amountMinor,0);
      return {
        reference:tx.id,
        transactionId:tx.transactionId,
        payerName:tx.payer,
        taxpayerName:role==='recipient'?profileId:allocations.length===1?transactionBeneficiaryFallback(allocations[0].beneficiary,language):undefined,
        assessmentYear:[...new Set(allocations.map(a=>a.assessmentYear))].join(', '),
        paymentType:[...new Set(allocations.map(a=>simulationCategoryLabels[a.category]?.[language]||a.category))].join(', '),
        amountMinor:role==='recipient'?scopedMinor:tx.totalMinor,
        createdAt:tx.createdAt,
        status:tx.state==='SIMULATED'?tr('Recorded','নথিভুক্ত'):tx.state,
        financialReceiptStatus:tr('Not verified','যাচাই হয়নি'),
        taxCreditStatus:tr('Not verified','যাচাই হয়নি'),
        source:tr('Sohojkor payment event','সহজকর পেমেন্ট ইভেন্ট'),
        events:tx.events.map(e=>({id:String(e.id),title:e.action.replaceAll('_',' '),occurredAt:e.occurredAt,source:'Sohojkor SQL',note:e.note})),
        allocations:allocations.map(a=>({
          id:a.id,
          title:transactionBeneficiaryFallback(a.beneficiary,language)+' · '+(simulationCategoryLabels[a.category]?.[language]||a.category),
          assessmentYear:a.assessmentYear,
          amountMinor:a.amountMinor
        }))
      };
    };

    for(const tx of visibleState.payerRows){
      if(tx.payer!==profileId||seenTx.has(tx.transactionId))continue;
      seenTx.add(tx.transactionId);
      const record=buildRecord(tx,'payer',tx.allocations);
      tx.allocations.forEach((line,index)=>{
        list.push({
          key:`payer:${tx.transactionId}:${line.id}:${index}`,
          transactionId:tx.transactionId,
          reference:tx.id,
          occurredAt:tx.createdAt,
          assessmentYear:line.assessmentYear,
          beneficiaryLabel:transactionBeneficiaryFallback(line.beneficiary,language),
          paymentHead:simulationCategoryLabels[line.category]?.[language]||line.category,
          amountMinor:line.amountMinor,
          role:'payer',
          payer:tx.payer,
          state:tx.state,
          record
        });
      });
    }

    for(const tx of visibleState.beneficiaryRows){
      if(tx.payer===profileId||seenTx.has(tx.transactionId))continue;
      seenTx.add(tx.transactionId);
      const ownAllocations=tx.allocations.filter(a=>a.beneficiary===profileId);
      if(!ownAllocations.length)continue;
      const record=buildRecord(tx,'recipient',ownAllocations);
      ownAllocations.forEach((line,index)=>{
        list.push({
          key:`recipient:${tx.transactionId}:${line.id}:${index}`,
          transactionId:tx.transactionId,
          reference:tx.id,
          occurredAt:tx.createdAt,
          assessmentYear:line.assessmentYear,
          beneficiaryLabel:transactionBeneficiaryFallback(line.beneficiary,language),
          paymentHead:simulationCategoryLabels[line.category]?.[language]||line.category,
          amountMinor:line.amountMinor,
          role:'recipient',
          payer:tx.payer,
          state:tx.state,
          record
        });
      });
    }
    return list.sort((a,b)=>Date.parse(b.occurredAt)-Date.parse(a.occurredAt)||a.key.localeCompare(b.key));
  },[visibleState,profileId,language]);

  const years=useMemo(()=>[...new Set(entries.map(e=>e.assessmentYear))].sort((a,b)=>b.localeCompare(a)),[entries]);
  const selectedYear=assessmentYear==='all'||years.includes(assessmentYear)?assessmentYear:'all';
  const displayed=useMemo(()=>{
    const needle=search.trim().toLowerCase();
    return entries.filter(e=>{
      if(selectedYear!=='all'&&e.assessmentYear!==selectedYear)return false;
      if(!needle)return true;
      return `${e.beneficiaryLabel} ${e.paymentHead} ${e.assessmentYear} ${e.reference} ${e.payer}`.toLowerCase().includes(needle);
    });
  },[entries,selectedYear,search]);
  const grouped=useMemo(()=>{
    const map=new Map<string,PreviewJourneyEntry[]>();
    for(const entry of displayed){
      const cal=new Date(entry.occurredAt).getUTCFullYear().toString();
      map.set(cal,[...(map.get(cal)??[]),entry]);
    }
    return [...map.entries()];
  },[displayed]);

  const formatDate=(date:string)=>formatUiDateOnly(date,language,{timeZone:'Asia/Dhaka'});
  const money=(minor:number)=>'৳ '+new Intl.NumberFormat(bn?'bn-BD':'en-BD',
    {minimumFractionDigits:2,maximumFractionDigits:2}).format(minor/100);
  const stateLabel=(s:string)=>s==='SIMULATED'?tr('Recorded','নথিভুক্ত'):s.replaceAll('_',' ').toLowerCase();

  const exportPreviewJourneyCsv=()=>{
    const headers=[
      tr('Date','তারিখ'),
      tr('Beneficiary','উপকারভোগী'),
      tr('Payment head','কর খাত'),
      tr('Assessment year','করবর্ষ'),
      tr('Reference','রেফারেন্স'),
      tr('Status','অবস্থা'),
      tr('Amount (BDT)','পরিমাণ (টাকা)'),
    ];
    const rows=displayed.map(entry=>[
      formatDate(entry.occurredAt),
      entry.beneficiaryLabel,
      entry.paymentHead,
      entry.assessmentYear,
      entry.reference,
      stateLabel(entry.state),
      (entry.amountMinor/100).toFixed(2),
    ]);
    downloadTableCsv('recorded-payment-journey.csv',headers,rows);
  };

  return <section className="taxpay-office-register-frame"
    data-testid="preview-sql-tax-journey" data-account-id={profileId} aria-labelledby="preview-sql-tax-journey-heading">
    <TaxPayOfficeRegisterToolbar
      id="preview-sql-tax-journey-heading"
      language={language}
      title={tr('Recorded payment journey','নথিভুক্ত পেমেন্টের ঘটনাক্রম')}
      description={tr('Chronological payment records initiated by or allocated to this profile.','এই প্রোফাইল থেকে শুরু করা বা এই প্রোফাইলে বরাদ্দকৃত পেমেন্টের ঘটনাক্রম।')}
      count={visibleState.phase==='ready'?displayed.length:0}
      total={visibleState.phase==='ready'?entries.length:0}
      countLabel={tr('records','রেকর্ড')}
      searchValue={search}
      onSearchChange={setSearch}
      searchLabel={tr('Search recorded payment journey','নথিভুক্ত পেমেন্টের ঘটনাক্রম খুঁজুন')}
      searchPlaceholder={tr('Search beneficiary, head, reference…','উপকারভোগী, খাত বা রেফারেন্স খুঁজুন…')}
      filtersOpen={filtersOpen}
      onToggleFilters={()=>setFiltersOpen(open=>!open)}
      filterLabel={tr('Filter','ফিল্টার')}
      activeFilterCount={countActiveTableFilters([selectedYear])}
      onDownload={exportPreviewJourneyCsv}
      downloadLabel={tr('Download payment journey CSV','পেমেন্ট ঘটনাক্রম CSV ডাউনলোড')}
      downloadDisabled={visibleState.phase!=='ready'||displayed.length===0}
    />
    <TaxPayOfficeRegisterFilters open={filtersOpen}>
      <TaxPayAssessmentYearFilter
        language={language}
        value={selectedYear}
        options={years}
        onChange={setAssessmentYear}
        ariaLabel={tr('Payment journey assessment year','পেমেন্টের করবর্ষ')}
      />
    </TaxPayOfficeRegisterFilters>
    <TaxPayActiveFilterChips
      language={language}
      clearLabel={tr('Clear all','সব মুছুন')}
      onClear={()=>{setSearch('');setAssessmentYear('all');}}
      filters={[
        ...(search.trim()?[{key:'search',label:tr('Search: ','অনুসন্ধান: ')+search.trim(),onRemove:()=>setSearch('')}]:[]),
        ...(selectedYear!=='all'?[{key:'year',label:tr('Assessment year: ','করবর্ষ: ')+selectedYear,onRemove:()=>setAssessmentYear('all')}]:[]),
      ]}
    />
    <div className="rounded-xl border border-taxpay-border bg-white p-4 sm:p-6">
    <p className="text-sm text-taxpay-muted" role="note">
      {tr('Recorded payment events only. A saved record does not establish Treasury settlement or verified tax credit.',
        'শুধু নথিভুক্ত পেমেন্টের ঘটনা। সংরক্ষিত রেকর্ড ট্রেজারি নিষ্পত্তি বা যাচাইকৃত কর ক্রেডিট নিশ্চিত করে না।')}
    </p>
    {visibleState.phase==='loading'&&<TaxPayTableState>
      {tr('Loading recorded payments…','নথিভুক্ত পেমেন্ট লোড হচ্ছে…')}
    </TaxPayTableState>}
    {visibleState.phase==='error'&&<TaxPayTableState tone="error"
      title={tr('Saved payment records could not be verified.','সংরক্ষিত পেমেন্টের তথ্য যাচাই করা যায়নি।')}
      action={<UiButton type="button" variant="outline" data-testid="journey-retry-button"
        className="text-sm"
        onClick={()=>setRetryNonce(n=>n+1)}>{tr('Retry','আবার চেষ্টা করুন')}</UiButton>}/>}
    {visibleState.phase==='ready'&&displayed.length===0&&<TaxPayTableState>
      {tr('No recorded payments for this selection.','এই নির্বাচনে কোনো নথিভুক্ত পেমেন্ট নেই।')}
    </TaxPayTableState>}
    {visibleState.phase==='ready'&&grouped.length>0&&<div className="mt-5 space-y-6">
      {grouped.map(([calendarYear,items])=><section key={calendarYear} aria-label={calendarYear}>
        <h3 className="mb-3 text-base font-semibold text-taxpay-text">{calendarYear}</h3>
        <ol aria-label={tr('Recorded payment events','নথিভুক্ত পেমেন্টের ঘটনা')} className="space-y-0">
          {items.map(entry=><li key={entry.key} data-journey-role={entry.role}
            className="grid grid-cols-[56px_minmax(0,1fr)] gap-2 sm:grid-cols-[135px_minmax(0,1fr)] sm:gap-3">
            <time dateTime={entry.occurredAt} className="break-words pt-1 text-right text-sm text-taxpay-muted">
              {formatDate(entry.occurredAt)}
            </time>
            <div className="relative min-w-0 border-l-2 border-taxpay-border pb-5 pl-3 sm:pl-5">
              <span aria-hidden="true" className="absolute -left-[6px] top-1.5 h-2.5 w-2.5 rounded-full bg-taxpay-primary"/>
              <article className="min-w-0 rounded-lg border border-taxpay-border bg-taxpay-surface-subtle p-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h4 className="break-words text-sm font-semibold text-taxpay-text">
                      {entry.beneficiaryLabel} · {money(entry.amountMinor)}
                    </h4>
                    <p className="mt-1 break-words text-sm text-taxpay-muted">
                      {entry.paymentHead} · {tr('Assessment Year','করবর্ষ')} {entry.assessmentYear}
                    </p>
                  </div>
                  <span className="rounded-md border border-taxpay-border bg-white px-2 py-1 text-sm text-taxpay-primary">
                    {stateLabel(entry.state)}
                  </span>
                </div>
                <p className="mt-1 text-sm text-taxpay-muted">
                  {entry.role==='recipient'
                    ?tr(`Allocated by ${entry.payer}`,`${entry.payer} কর্তৃক বরাদ্দ`)
                    :tr('Paid by this profile','এই প্রোফাইল থেকে পরিশোধিত')}
                </p>
                <p className="mt-1 break-all text-sm text-taxpay-muted">
                  {tr('Reference','রেফারেন্স')}: {entry.reference}
                </p>
                <UiButton type="button" variant="outline"
                  className="mt-3 px-3 text-sm"
                  onClick={()=>setSelected(entry.record)}>
                  <FileText size={16} aria-hidden="true"/>{tr('View payment details','পেমেন্টের বিবরণ দেখুন')}
                </UiButton>
              </article>
            </div>
          </li>)}
        </ol>
      </section>)}
    </div>}
    </div>
    {selected&&<TaxPayModal title={tr('Payment details','পেমেন্টের বিবরণ')}
      onClose={()=>setSelected(null)} closeIconLabel={tr('Close modal','বন্ধ করুন')} hideFooter className="taxpayer-transaction-detail">
      <PaymentLifecycleDetails record={selected} language={language}/>
    </TaxPayModal>}
  </section>;
}

/** Real accounts show only recorded owner-owned review events. A request never
 * implies a Treasury receipt, tax credit or officially posted liability. */
export const TaxJourney:React.FC<{activityTabs?:boolean}>=({activityTabs=false})=>{
  const {language,previewAccount}=useTaxState();
  const {user,loading:checkingIdentity}=useAccountIdentity();
  const bn=language==='bn';
  const tr=(en:string,bengali:string)=>bn?bengali:en;
  const ownerUid=user?.id??null;
  const [revision,setRevision]=useState(0);
  const [snapshot,setSnapshot]=useState<LoadState>({uid:null,phase:'loading',events:[]});
  const [timelineSearch,setTimelineSearch]=useState('');
  const [year,setYear]=useState('all');
  const [timelineFiltersOpen,setTimelineFiltersOpen]=useState(false);

  useEffect(()=>{
    if(checkingIdentity||!ownerUid)return;
    let active=true;
    setSnapshot({uid:ownerUid,phase:'loading',events:[]});
    loadAccountTaxJourney(ownerUid).then(events=>{
      if(active)setSnapshot({uid:ownerUid,phase:'ready',events});
    }).catch(()=>{
      if(active)setSnapshot({uid:ownerUid,phase:'error',events:[]});
    });
    return()=>{active=false;};
  },[checkingIdentity,ownerUid,revision]);
  useEffect(()=>{
    if(!ownerUid)return;
    const onRefresh=()=>setRevision(value=>value+1);
    window.addEventListener('taxpay:story-payments-recovered',onRefresh);
    window.addEventListener('taxpay:received-notices-changed',onRefresh);
    return()=>{
      window.removeEventListener('taxpay:story-payments-recovered',onRefresh);
      window.removeEventListener('taxpay:received-notices-changed',onRefresh);
    };
  },[ownerUid]);
  const state=ownerUid&&snapshot.uid===ownerUid?snapshot:{uid:ownerUid,phase:'loading' as const,events:[]};
  const years=useMemo(()=>[...new Set(state.events.map(item=>item.assessmentYear))].sort((a,b)=>b.localeCompare(a)),[state.events]);
  const selectedYear=year==='all'||years.includes(year)?year:'all';
  const visible=useMemo(()=>{
    const needle=timelineSearch.trim().toLowerCase();
    return state.events.filter(item=>{
      if(selectedYear!=='all'&&item.assessmentYear!==selectedYear)return false;
      if(!needle)return true;
      return `${item.reference} ${item.assessmentYear} ${item.category} ${item.label} ${item.status}`.toLowerCase().includes(needle);
    });
  },[state.events,selectedYear,timelineSearch]);
  const date=(at:string)=>formatUiDateTime(at,language);
  const status=(code:string)=>{
    const labels:Record<string,[string,string]>={
      SUBMITTED_FOR_REVIEW:['Submitted for review','পর্যালোচনার জন্য জমা'],
      OFFICER_ACKNOWLEDGED:['Officer acknowledged','কর্মকর্তা গ্রহণ করেছেন'],
      INFO_REQUESTED:['Information requested','তথ্য চাওয়া হয়েছে'],
      CLOSED:['Review closed','পর্যালোচনা বন্ধ'],
      UNVERIFIED:['Status unavailable','অবস্থা পাওয়া যায়নি'],
    };
    return tr(...(labels[code]??labels.UNVERIFIED));
  };
  const exportTimelineCsv=()=>{
    const headers=[
      tr('Date','তারিখ'),
      tr('Assessment year','করবর্ষ'),
      tr('Reference','রেফারেন্স'),
      tr('Type','ধরন'),
      tr('Recorded event','নথিভুক্ত ঘটনা'),
      tr('Status','অবস্থা'),
      tr('Requested amount (BDT)','অনুরোধের পরিমাণ (টাকা)'),
    ];
    const rows=visible.map(item=>[
      date(item.at),
      item.assessmentYear,
      item.reference,
      item.category.replaceAll('_',' '),
      item.label,
      status(item.status),
      item.amountMinor===null?'':(Number(item.amountMinor)/100).toFixed(2),
    ]);
    downloadTableCsv('account-timeline.csv',headers,rows);
  };
  return <TaxpayerPageShell data-taxpay-register-page="true" className="mx-auto max-w-7xl space-y-4 pb-12">
    <TaxpayerPageHeading id="taxpay-journey-title" title={tr('My tax journey','আমার কর কার্যক্রম')}
      description={tr('Recorded account activity.','অ্যাকাউন্টের নথিভুক্ত কার্যক্রম।')}/>
    {activityTabs&&<TaxpayerActivityTabs />}
    {!ownerUid&&previewAccount&&<PreviewSqlPaymentJourney profileId={previewAccount.id} language={language}/>}
    {ownerUid&&<AccountSqlPaymentJourney ownerUid={ownerUid} language={language}/>}
    {ownerUid&&<section className="taxpay-office-register-frame" aria-labelledby="account-journey-events-title"
      data-testid="account-tax-journey">
      <TaxPayOfficeRegisterToolbar
        id="account-journey-events-title"
        language={language}
        title={tr('Account timeline','অ্যাকাউন্টের ঘটনাক্রম')}
        description={tr('Submitted review requests and recorded status events, oldest first.','জমা দেওয়া পর্যালোচনা অনুরোধ ও নথিভুক্ত অবস্থার পরিবর্তন, পুরোনো থেকে নতুন।')}
        count={state.phase==='ready'?visible.length:0}
        total={state.phase==='ready'?state.events.length:0}
        countLabel={tr('records','রেকর্ড')}
        searchValue={timelineSearch}
        onSearchChange={setTimelineSearch}
        searchLabel={tr('Search account timeline','অ্যাকাউন্টের ঘটনাক্রম খুঁজুন')}
        searchPlaceholder={tr('Search reference, event, status…','রেফারেন্স, ঘটনা বা অবস্থা খুঁজুন…')}
        filtersOpen={timelineFiltersOpen}
        onToggleFilters={()=>setTimelineFiltersOpen(open=>!open)}
        filterLabel={tr('Filter','ফিল্টার')}
        activeFilterCount={countActiveTableFilters([selectedYear])}
        onDownload={exportTimelineCsv}
        downloadLabel={tr('Download account timeline CSV','অ্যাকাউন্ট ঘটনাক্রম CSV ডাউনলোড')}
        downloadDisabled={state.phase!=='ready'||visible.length===0}
      />
      <TaxPayOfficeRegisterFilters open={timelineFiltersOpen}>
        <TaxPayAssessmentYearFilter
          language={language}
          value={selectedYear}
          options={years}
          onChange={setYear}
          ariaLabel={tr('Journey assessment year','যাত্রার করবর্ষ')}
        />
      </TaxPayOfficeRegisterFilters>
      <TaxPayActiveFilterChips
        language={language}
        clearLabel={tr('Clear all','সব মুছুন')}
        onClear={()=>{setTimelineSearch('');setYear('all');}}
        filters={[
          ...(timelineSearch.trim()?[{key:'search',label:tr('Search: ','অনুসন্ধান: ')+timelineSearch.trim(),onRemove:()=>setTimelineSearch('')}]:[]),
          ...(selectedYear!=='all'?[{key:'year',label:tr('Assessment year: ','করবর্ষ: ')+selectedYear,onRemove:()=>setYear('all')}]:[]),
        ]}
      />
      <div className="rounded-xl border border-taxpay-border bg-white p-4 sm:p-6">
      <p className="text-sm text-taxpay-muted" role="note">
        {tr('These are application review events, not government payment confirmations. Treasury settlement, ledger posting and tax credit are not inferred.',
          'এগুলো অ্যাপের পর্যালোচনার ঘটনা, সরকারি পেমেন্ট নিশ্চিতকরণ নয়। ট্রেজারি নিষ্পত্তি, লেজার পোস্টিং বা কর ক্রেডিট অনুমান করা হয় না।')}
      </p>
      {state.phase==='loading'&&<TaxPayTableState>{tr('Loading account events…','অ্যাকাউন্টের ঘটনা লোড হচ্ছে…')}</TaxPayTableState>}
      {state.phase==='error'&&<TaxPayTableState tone="error"
        title={tr('Your account timeline could not be verified.','আপনার অ্যাকাউন্টের ঘটনাক্রম যাচাই করা যায়নি।')}
        action={<UiButton type="button" variant="outline" className="text-sm"
          onClick={()=>setRevision(x=>x+1)}>{tr('Try again','আবার চেষ্টা করুন')}</UiButton>}/>}
      {state.phase==='ready'&&visible.length===0&&<TaxPayTableState>
        {tr('No recorded review activity for this selection.','এই নির্বাচনের জন্য কোনো নথিভুক্ত পর্যালোচনা কার্যক্রম নেই।')}
      </TaxPayTableState>}
      {state.phase==='ready'&&visible.length>0&&<ol className="mt-5 space-y-0" aria-label={tr('Chronological account review events','অ্যাকাউন্টের পর্যালোচনা ঘটনাক্রম')}>
        {visible.map(item=><li key={item.key} className="relative border-l-2 border-taxpay-border pb-5 pl-5 last:pb-0">
          <span className="absolute -left-[6px] top-1 h-2.5 w-2.5 rounded-full border-2 border-taxpay-primary bg-white" aria-hidden="true"/>
          <article className="min-w-0 rounded-lg border border-taxpay-border bg-taxpay-surface-subtle p-3 sm:p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0"><p className="text-sm text-taxpay-muted"><time dateTime={item.at}>{date(item.at)}</time> · {item.assessmentYear}</p>
                <h3 className="mt-1 break-words text-sm font-semibold text-taxpay-text">{item.source==='request'
                  ?tr('Review request submitted','পর্যালোচনা অনুরোধ জমা দেওয়া হয়েছে')
                  :tr('Review status event','পর্যালোচনা অবস্থার ঘটনা')}</h3>
              </div>
              <span className="rounded-lg border border-taxpay-border bg-white px-2 py-1 text-sm font-semibold text-taxpay-primary">{status(item.status)}</span>
            </div>
            <p className="mt-2 break-all text-sm text-taxpay-muted">{tr('Request reference','অনুরোধের রেফারেন্স')}: {item.reference}</p>
            <p className="mt-2 text-sm font-semibold tabular-nums text-taxpay-text">
              {tr('Requested amount (not paid)','অনুরোধের পরিমাণ (পরিশোধ নয়)')}: {formattedReviewAmount(item.amountMinor,language)}
            </p>
            <details className="mt-3 text-sm">
              <summary className="min-h-10 cursor-pointer font-semibold text-taxpay-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-taxpay-primary">
                {tr('View event details','ঘটনার বিবরণ দেখুন')}
              </summary>
              <dl className="mt-2 grid gap-2 text-taxpay-text sm:grid-cols-2">
                <div><dt className="text-taxpay-muted">{tr('Type','ধরন')}</dt><dd className="break-words">{item.category.replaceAll('_',' ')}</dd></div>
                <div><dt className="text-taxpay-muted">{tr('Recorded event','নথিভুক্ত ঘটনা')}</dt><dd className="break-words">{item.label.replaceAll('_',' ')}</dd></div>
              </dl>
            </details>
          </article>
        </li>)}
      </ol>}
      </div>
    </section>}
  </TaxpayerPageShell>;
};
