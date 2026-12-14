import {TaxPayTransactionGrid,TransactionPartyCell,TransactionSummaryCell} from '../ui/TaxPayTransactionGrid';
import {receiptParties} from '../../services/transactionReceiptParties';
import {recordedActivityCategoryLabel} from '../../services/activityRecordedCategory';
import {PaymentStatusBadge} from '../ui/PaymentStatusBadge';
import type {ChallanReceipt} from '../../types/tax';
import {useEffect,useMemo,useState} from 'react';
import {getDetailedStorySessionPayments,type OwnedStoryPayment} from '../../services/story1AccountPaymentHistory';
import {getDemoStoryPaymentHistory} from '../../services/simulatedPaymentsApi';
import {makeConfirmedReceipt} from '../../services/confirmedPaymentCertificate';
import {reuseRecordedPayment,type PaymentReuse} from '../../services/paymentReuse';
import {useTaxState} from '../../services/taxState';
import {activePreviewSession} from '../../services/previewAccountSession';
import {getDemoUser} from '../../data/demoUsers';
import {TaxPayActiveFilterChips,TaxPayAssessmentYearFilter,TaxPayOfficeRegisterFilters,TaxPayOfficeRegisterFooter,TaxPayOfficeRegisterToolbar,TaxPayTableState} from '../ui/TaxPayDataTable';
import {UiButton,UiSelect} from '../ui/Controls';
import {collectAssessmentYearOptions,countActiveTableFilters,downloadTableCsv} from '../../utils/unifiedTableHelpers';
import {TaxPayModal} from '../ui/TaxPayModal';
import {ReceiptView} from '../common/ReceiptView';
import type {DemoUserId} from '../../data/demoUsers';
import {formatUiDateTime} from '../../utils/timeFormat';
import {maskTransactionTin} from '../../services/transactionTableSummary';
import {
  normalizeDrilldownService,
  normalizeDrilldownTin,
  normalizeDrilldownYear,
  serviceDrilldownLabel,
  transactionMatchesAllocationDrilldown,
  type DrilldownServiceFilter,
} from '../../utils/dashboardHistoryDrilldown';

function receiptFor(payment:OwnedStoryPayment):ChallanReceipt|null{
  try{return makeConfirmedReceipt(payment);}catch{return null;}
}
/** Preserve the approved Transactions register; show only old session records
 * not already in its payer table. Never rewrite their payer/beneficiary fields. */
export function RecoveredStoryHistory({profileId,language,skipDemoRegister=false,showEmpty=false,embedded=false,onReuse}:{profileId:DemoUserId;language:'en'|'bn';skipDemoRegister?:boolean;showEmpty?:boolean;embedded?:boolean;onReuse?:()=>void}) {
  const [state,setState]=useState<{id:string;status:'loading'|'ready'|'error';rows:OwnedStoryPayment[]}>({
    id:profileId,status:'loading',rows:[]});
  const [selected,setSelected]=useState<OwnedStoryPayment|null>(null);
  const [reuseError,setReuseError]=useState('');
  const {startPaymentReuse,navigate,currentRoute,routeParams}=useTaxState();
  const [search,setSearch]=useState('');
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [serviceFilter,setServiceFilter]=useState<DrilldownServiceFilter>('all');
  const [yearFilter,setYearFilter]=useState('all');
  const [recipientTinFilter,setRecipientTinFilter]=useState('');
  useEffect(()=>{
    if(currentRoute!=='history')return;
    const drillService=normalizeDrilldownService(routeParams?.dashboardService);
    const drillYear=normalizeDrilldownYear(routeParams?.dashboardYear);
    const drillTin=normalizeDrilldownTin(routeParams?.dashboardRecipientTin);
    if(drillService==='all'&&!drillYear&&!drillTin)return;
    setServiceFilter(drillService);
    setYearFilter(drillYear??'all');
    setRecipientTinFilter(drillTin);
  },[currentRoute,routeParams?.dashboardService,routeParams?.dashboardYear,routeParams?.dashboardRecipientTin]);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    const refresh=()=>setRevision(value=>value+1);
    window.addEventListener('taxpay:story-payments-recovered',refresh);
    window.addEventListener('taxpay:received-notices-changed',refresh);
    window.addEventListener('taxpay:preview-corrections-changed',refresh);
    window.addEventListener('taxpay:correction-notices-changed',refresh);
    return()=>{
      window.removeEventListener('taxpay:story-payments-recovered',refresh);
      window.removeEventListener('taxpay:received-notices-changed',refresh);
      window.removeEventListener('taxpay:preview-corrections-changed',refresh);
      window.removeEventListener('taxpay:correction-notices-changed',refresh);
    };
  },[]);
  const bn=language==='bn';
  const tr=(en:string,bengali:string)=>bn?bengali:en;
  useEffect(()=>{
    let active=true;
    setState({id:profileId,status:'loading',rows:[]});setSelected(null);
    void Promise.all([
      getDetailedStorySessionPayments(),
      // user1's approved Transactions are immutable non-SQL fixtures, so no
      // SQL register identity can duplicate a recovered UUID payment.
      skipDemoRegister ? Promise.resolve([] as Awaited<ReturnType<typeof getDemoStoryPaymentHistory>>) : getDemoStoryPaymentHistory(profileId,'payer')
    ]).then(([all,existing])=>{
      if(!active)return;
      const visible=new Set(existing.map(record=>record.transactionId));
      setState({id:profileId,status:'ready',
        rows:all.filter(payment=>!visible.has(payment.id))});
    }).catch(()=>{if(active)setState({id:profileId,status:'error',rows:[]});});
    return()=>{active=false;};
  },[profileId,revision,skipDemoRegister]);
  const current=state.id===profileId?state:{id:profileId,status:'loading' as const,rows:[]};
  const rows=useMemo(()=>current.rows,[current.rows]);
  const availableYears=useMemo(()=>{
    const years:string[]=[];
    rows.forEach(payment=>{
      const receipt=receiptFor(payment);
      if(receipt?.allocationItems?.length){
        receipt.allocationItems.forEach(item=>years.push(item.assessmentYear));
      }else if(receipt?.assessmentYear){
        years.push(receipt.assessmentYear);
      }else if(typeof payment.details.assessmentYear==='string'){
        years.push(payment.details.assessmentYear);
      }
    });
    return collectAssessmentYearOptions(years);
  },[rows]);
  const visibleRows=useMemo(()=>{
    const needle=search.trim().toLocaleLowerCase();
    return rows.filter(payment=>{
      const receipt=receiptFor(payment);
      const candidates=receipt?.allocationItems?.length
        ?receipt.allocationItems.map(item=>({
          assessmentYear:item.assessmentYear,
          category:payment.service,
          recipientTin:item.taxpayerTin,
        }))
        :[{
          assessmentYear:receipt?.assessmentYear??(typeof payment.details.assessmentYear==='string'?payment.details.assessmentYear:null),
          category:payment.service,
          recipientTin:receipt?.payerTin??null,
        }];
      const matchesFilters=serviceFilter==='all'&&yearFilter==='all'&&!recipientTinFilter
        ?true
        :transactionMatchesAllocationDrilldown(candidates,{
          year:yearFilter,
          service:serviceFilter,
          recipientTin:recipientTinFilter||undefined,
        });
      if(!matchesFilters)return false;
      if(!needle)return true;
      return [
        payment.id,
        payment.service,
        recordedActivityCategoryLabel(payment.service,language),
        receipt?.challanNo??'',
        receipt?.payerName??'',
        receipt?.payerTin??'',
        ...(receipt?.allocationItems?.flatMap(item=>[item.taxpayerName,item.taxpayerTin,item.assessmentYear,item.paymentServiceEn,item.paymentServiceBn])??[]),
      ].some(value=>String(value).toLocaleLowerCase().includes(needle));
    });
  },[rows,search,serviceFilter,yearFilter,recipientTinFilter,language]);
  // Only complete, SQL-confirmed receipts (or complete batches) may be reused.
  const reusable=useMemo(()=>{
    const results=new Map<string,PaymentReuse>();
    const receipts=rows.flatMap(payment=>{
      try{return [{id:payment.id,receipt:makeConfirmedReceipt(payment)}];}
      catch{return [];}
    });
    for(const item of receipts){
      const original=item.receipt;
      const batch=original.batchId
        ?receipts.filter(entry=>entry.receipt.batchId===original.batchId).map(entry=>entry.receipt)
        :[original];
      try{
        results.set(item.id,reuseRecordedPayment(batch,profileId,getDemoUser(profileId)?.tin??null,
          original.batchId??item.id));
      }catch{/* Incomplete allocations are not guessed. */}
    }
    return results;
  },[rows,profileId]);
  const payAgain=(payment:OwnedStoryPayment)=>{
    setReuseError('');
    if(activePreviewSession()?.profileId!==profileId){
      setReuseError(tr('Log in to the matching account before repeating a payment.',
        'আগের পেমেন্ট আবার করতে সংশ্লিষ্ট অ্যাকাউন্টে লগইন করুন।'));
      return;
    }
    const copy=reusable.get(payment.id);
    if(!copy){
      setReuseError(tr('The original record does not contain a complete repeatable payment.',
        'আগের রেকর্ডে পুনরায় পরিশোধের জন্য সম্পূর্ণ তথ্য নেই।'));
      return;
    }
    onReuse?.();
    startPaymentReuse(copy);
    setSelected(null);
  };
  const applyForCorrection=(payment:OwnedStoryPayment)=>{
    if(activePreviewSession()?.profileId!==profileId)return;
    let reference:string;
    try{reference=makeConfirmedReceipt(payment).challanNo;}catch{return;}
    setSelected(null);
    onReuse?.();
    navigate('corrections',{applyForCorrection:true,originalReference:reference});
  };
  const money=(value:number)=>'৳ '+(value/100).toLocaleString(bn?'bn-BD':'en-BD',
    {minimumFractionDigits:2,maximumFractionDigits:2});
  // No extra UI at all for a verified empty account unless Travel drill-down or showEmpty is active.
  const hasDrilldownFilter=serviceFilter!=='all'||yearFilter!=='all'||Boolean(recipientTinFilter)||Boolean(search.trim());
  const exportRecoveredCsv=()=>{
    downloadTableCsv(
      'Sohojkor_earlier_saved_payments.csv',
      [tr('Reference','রেফারেন্স'),tr('Service','সেবা'),tr('Date','তারিখ'),tr('Amount (৳)','পরিমাণ (৳)')],
      visibleRows.map(p=>[p.id,recordedActivityCategoryLabel(p.service,language),formatUiDateTime(p.createdAt,language),money(p.amountMinor)]),
    );
  };
  if(current.status==='ready'&&rows.length===0&&!showEmpty&&serviceFilter!=='travel')return null;
  if(current.status==='loading')return showEmpty
    ?<p role="status" className="p-3 text-sm text-taxpay-muted">{tr('Loading recorded payments…','সংরক্ষিত পেমেন্ট লোড হচ্ছে…')}</p>
    :null;
  const registerTitle=serviceFilter==='travel'
    ?tr('Travel tax & earlier saved payment records','ভ্রমণ কর ও আগের সংরক্ষিত পেমেন্টের রেকর্ড')
    :tr('Earlier saved payment records','আগের সংরক্ষিত পেমেন্টের রেকর্ড');
  return <section id="recovered-story-history" className="taxpay-office-register-frame mx-auto mt-4 max-w-7xl rounded-xl border border-taxpay-border bg-white"
    aria-label={tr('Earlier saved payment records','আগের সংরক্ষিত পেমেন্টের রেকর্ড')}>
    <TaxPayOfficeRegisterToolbar
      language={language}
      title={registerTitle}
      count={visibleRows.length}
      total={rows.length}
      countLabel={tr('records','রেকর্ড')}
      searchValue={search}
      onSearchChange={setSearch}
      searchLabel={tr('Search earlier saved payments','আগের সংরক্ষিত পেমেন্ট খুঁজুন')}
      searchPlaceholder={tr('Reference, beneficiary or service','রেফারেন্স, উপকারভোগী বা সেবা')}
      filtersOpen={filtersOpen}
      onToggleFilters={()=>setFiltersOpen(open=>!open)}
      filterLabel={tr('Filter','ফিল্টার')}
      activeFilterCount={countActiveTableFilters([yearFilter,serviceFilter,recipientTinFilter])}
      onDownload={exportRecoveredCsv}
      downloadLabel={tr('Download earlier saved payments CSV','আগের সংরক্ষিত পেমেন্ট CSV ডাউনলোড')}
      downloadDisabled={current.status!=='ready'||visibleRows.length===0}
    />
    <TaxPayOfficeRegisterFilters open={filtersOpen}>
      <TaxPayAssessmentYearFilter
        language={language}
        value={yearFilter}
        options={availableYears}
        onChange={setYearFilter}
      />
      <label className="taxpayer-transaction-filter">
        <span>{tr('Payment service','পেমেন্ট সেবা')}</span>
        <UiSelect value={serviceFilter} onChange={e=>setServiceFilter(e.target.value as DrilldownServiceFilter)}
          aria-label={tr('Filter earlier payments by service','সেবা অনুযায়ী আগের পেমেন্ট ফিল্টার')}>
          <option value="all">{tr('All services','সব সেবা')}</option>
          {(['income','tds','ait','travel','other'] as const).map(service=>
            <option key={service} value={service}>{serviceDrilldownLabel(service,language)}</option>)}
        </UiSelect>
      </label>
    </TaxPayOfficeRegisterFilters>
    {reuseError&&<p role="alert" className="px-4 pt-3 text-sm text-taxpay-error">{reuseError}</p>}
    <TaxPayActiveFilterChips language={language} clearLabel={tr('Clear filters','ফিল্টার মুছুন')}
      onClear={()=>{setSearch('');setServiceFilter('all');setYearFilter('all');setRecipientTinFilter('');}}
      filters={[
        ...(search.trim()?[{key:'search',label:tr('Search: ','অনুসন্ধান: ')+search.trim(),onRemove:()=>setSearch('')}]:[]),
        ...(serviceFilter!=='all'?[{key:'service',label:serviceDrilldownLabel(serviceFilter,language),onRemove:()=>setServiceFilter('all')}]:[]),
        ...(yearFilter!=='all'?[{key:'year',label:tr('Assessment year: ','করবর্ষ: ')+yearFilter,onRemove:()=>setYearFilter('all')}]:[]),
        ...(recipientTinFilter?[{key:'recipient',label:maskTransactionTin(recipientTinFilter),onRemove:()=>setRecipientTinFilter('')}]:[])
      ]}/>
    {current.status==='error'?<div role="alert" className="space-y-2 p-4">
      <p className="text-sm text-taxpay-error">{tr('Earlier payment records could not be verified.','আগের পেমেন্টের তথ্য যাচাই করা যায়নি।')}</p>
      <UiButton type="button" variant="outline" className="text-sm"
        onClick={()=>setRevision(v=>v+1)}>{tr('Retry','আবার চেষ্টা করুন')}</UiButton>
    </div>:visibleRows.length>0?<TaxPayTransactionGrid language={language} rows={visibleRows} getRowKey={p=>p.id}
      ariaLabel={tr('Earlier payments','আগের পেমেন্ট')} testId="recovered-story-payments"
      mobileTestId="recovered-story-payment-cards" onViewRow={setSelected}
      cells={{
        head:p=>{const receipt=receiptFor(p);return <TransactionSummaryCell language={language} values={[...new Set(receipt?.allocationItems?.length?receipt.allocationItems.map(a=>bn?a.paymentServiceBn:a.paymentServiceEn):receipt?.items.map(a=>a.headNameEn)||[p.service.replaceAll('_',' ')])]} secondary={recordedActivityCategoryLabel(p.service,language)}/>;},
        date:p=>{const receipt=receiptFor(p);return <div className="space-y-0.5"><TransactionSummaryCell language={language} values={[...new Set(receipt?.allocationItems?.length?receipt.allocationItems.map(a=>a.assessmentYear):receipt&&receipt.paymentCategory!=='TRAVEL_TAX'?[receipt.assessmentYear]:[])]}/><time dateTime={p.createdAt} className="block text-sm text-taxpay-muted">{formatUiDateTime(p.createdAt,language)}</time></div>;},
        by:p=>{const receipt=receiptFor(p);return <TransactionPartyCell language={language} parties={receipt?.payerName?[{name:receipt.payerName,tin:receipt.payerTin}]:[]}/>;},
        for:p=>{const receipt=receiptFor(p);return <TransactionPartyCell language={language} parties={receipt?receiptParties(receipt,language):[]}/>;},
        status:()=><PaymentStatusBadge status="RECORDED" language={language}/>,
        amount:p=><p className="font-semibold whitespace-nowrap">{money(p.amountMinor)}</p>
      }}
      />:<TaxPayTableState>{hasDrilldownFilter
        ?tr('No matching saved payment records for the selected filter.','নির্বাচিত ফিল্টারে কোনো সংরক্ষিত পেমেন্ট রেকর্ড মেলেনি।')
        :tr('No earlier saved records.','আগের কোনো রেকর্ড নেই।')}</TaxPayTableState>}
    <TaxPayOfficeRegisterFooter shown={visibleRows.length} total={rows.length}
      labels={{showing:tr('Showing','দেখানো হচ্ছে'),of:tr('of','মোট'),records:tr('records','রেকর্ড')}}/>
    {selected&&(embedded
      ?<section aria-label={tr('Selected earlier payment receipt','নির্বাচিত আগের পেমেন্টের রসিদ')}
        className="mt-4 border-t border-taxpay-border pt-3">
        <UiButton type="button" variant="outline" className="mb-3 text-sm text-taxpay-primary"
          onClick={()=>setSelected(null)}>{tr('Back to records','রেকর্ডে ফিরে যান')}</UiButton>
        <ReceiptView receipt={makeConfirmedReceipt(selected)} embedded transactionActions
          payAgainTestId="recovered-pay-again-receipt"
          onPayAgain={reusable.has(selected.id)?()=>payAgain(selected):undefined}
          onApplyForCorrection={()=>applyForCorrection(selected)}/>
      </section>
      :<TaxPayModal title={tr('Payment certificate','পেমেন্ট সনদ')}
        service="status" className="receipt-modal" onClose={()=>setSelected(null)} footer={<></>}>
        <ReceiptView receipt={makeConfirmedReceipt(selected)} embedded transactionActions
          payAgainTestId="recovered-pay-again-receipt"
          onPayAgain={reusable.has(selected.id)?()=>payAgain(selected):undefined}
          onApplyForCorrection={()=>applyForCorrection(selected)}/>
      </TaxPayModal>)}
  </section>;
}
