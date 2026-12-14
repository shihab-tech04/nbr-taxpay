import {useEffect, useMemo, useState} from 'react';
import {FileText} from 'lucide-react';
import {loadAccountSqlPaymentJourney, type AccountSqlJourneyEvent} from '../../services/accountSqlPaymentJourney';
import {TaxPayModal} from '../ui/TaxPayModal';
import {ReceiptView} from '../common/ReceiptView';
import {useTaxState} from '../../services/taxState';
import {reuseRecordedPayment} from '../../services/paymentReuse';
import {classifySourceHeadReference} from '../../data/v11SourceHeads';
import {formatUiDateOnly} from '../../utils/timeFormat';
import {UiButton} from '../ui/Controls';
import {
  TaxPayActiveFilterChips,
  TaxPayAssessmentYearFilter,
  TaxPayOfficeRegisterFilters,
  TaxPayOfficeRegisterToolbar,
  TaxPayTableState,
} from '../ui/TaxPayDataTable';
import {countActiveTableFilters, downloadTableCsv} from '../../utils/unifiedTableHelpers';

type LoadState = {uid:string|null;phase:'loading'|'ready'|'error';events:AccountSqlJourneyEvent[]};

/** One SQL transaction identity for each payment; display each persisted beneficiary
 * allocation independently, without multiplying a multi-beneficiary batch total.
 * Office Taxpayer 360 reads these same transaction IDs from mirrored SQL.
 */
export function AccountSqlPaymentJourney({ownerUid,language}:{
  ownerUid:string;language:'en'|'bn';
}) {
  const {navigate,startPaymentReuse}=useTaxState();
  const bn=language==='bn';
  const tr=(en:string,bengali:string)=>bn?bengali:en;
  const [revision,setRevision]=useState(0);
  const [snapshot,setSnapshot]=useState<LoadState>({uid:null,phase:'loading',events:[]});
  const [search,setSearch]=useState('');
  const [assessmentYear,setAssessmentYear]=useState('all');
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [selected,setSelected]=useState<AccountSqlJourneyEvent|null>(null);
  useEffect(()=>{
    let active=true;
    setSnapshot({uid:ownerUid,phase:'loading',events:[]});
    setSelected(null);
    void loadAccountSqlPaymentJourney(ownerUid).then(events=>{
      if(active)setSnapshot({uid:ownerUid,phase:'ready',events});
    }).catch(()=>{
      if(active)setSnapshot({uid:ownerUid,phase:'error',events:[]});
    });
    const onRefresh=()=>{if(active)setRevision(n=>n+1);};
    window.addEventListener('taxpay:story-payments-recovered',onRefresh);
    window.addEventListener('taxpay:received-notices-changed',onRefresh);
    window.addEventListener('taxpay:preview-corrections-changed',onRefresh);
    window.addEventListener('taxpay:correction-notices-changed',onRefresh);
    return()=>{
      active=false;
      window.removeEventListener('taxpay:story-payments-recovered',onRefresh);
      window.removeEventListener('taxpay:received-notices-changed',onRefresh);
      window.removeEventListener('taxpay:preview-corrections-changed',onRefresh);
      window.removeEventListener('taxpay:correction-notices-changed',onRefresh);
    };
  },[ownerUid,revision]);
  const state=snapshot.uid===ownerUid?snapshot:{uid:ownerUid,phase:'loading' as const,events:[]};
  const years=useMemo(()=>[...new Set(state.events.map(entry=>entry.assessmentYear))].sort((a,b)=>b.localeCompare(a)),[state.events]);
  const year=assessmentYear==='all'||years.includes(assessmentYear)?assessmentYear:'all';
  const displayed=useMemo(()=>{
    const needle=search.trim().toLowerCase();
    return state.events.filter(entry=>{
      if(year!=='all'&&entry.assessmentYear!==year)return false;
      if(!needle)return true;
      return `${entry.beneficiaryName} ${entry.paymentHead} ${entry.assessmentYear} ${entry.paymentId} ${entry.taxpayerTin||''}`.toLowerCase().includes(needle);
    });
  },[state.events,year,search]);
  const grouped=useMemo(()=>{
    const map=new Map<string,AccountSqlJourneyEvent[]>();
    for(const entry of displayed) {
      const calendarYear=new Date(entry.occurredAt).getUTCFullYear().toString();
      map.set(calendarYear,[...(map.get(calendarYear)??[]),entry]);
    }
    return [...map.entries()];
  },[displayed]);
  const formatDate=(date:string)=>formatUiDateOnly(date,language,{timeZone:'Asia/Dhaka'});
  const selectedReuse=useMemo(()=>{
    if(!selected)return null;
    const receipts=[...new Map(state.events.filter(entry=>selected.batchId
      ?entry.batchId===selected.batchId:entry.paymentId===selected.paymentId)
      .map(entry=>[entry.paymentId,entry.receipt])).values()];
    try{return reuseRecordedPayment(receipts,ownerUid,null,selected.batchId??selected.paymentId);}
    catch{return null;}
  },[selected,ownerUid,state.events]);
  const money=(minor:number)=>'৳ '+new Intl.NumberFormat(bn?'bn-BD':'en-BD',
    {minimumFractionDigits:2,maximumFractionDigits:2}).format(minor/100);
  const exportJourneyCsv=()=>{
    const headers=[
      tr('Date','তারিখ'),
      tr('Beneficiary','উপকারভোগী'),
      tr('TIN','টিআইএন'),
      tr('Payment head','কর খাত'),
      tr('Assessment year','করবর্ষ'),
      tr('Reference','রেফারেন্স'),
      tr('Amount (BDT)','পরিমাণ (টাকা)'),
    ];
    const rows=displayed.map(entry=>[
      formatDate(entry.occurredAt),
      entry.beneficiaryName,
      entry.taxpayerTin||'',
      entry.paymentHead,
      entry.assessmentYear,
      entry.paymentId,
      (entry.amountMinor/100).toFixed(2),
    ]);
    downloadTableCsv('recorded-payment-journey.csv',headers,rows);
  };
  return <section className="taxpay-office-register-frame"
    data-testid="account-sql-tax-journey" aria-labelledby="account-sql-tax-journey-heading">
    <TaxPayOfficeRegisterToolbar
      id="account-sql-tax-journey-heading"
      language={language}
      title={tr('Recorded payment journey','নথিভুক্ত পেমেন্টের ঘটনাক্রম')}
      description={tr('Your saved payments, with individual beneficiaries and payment heads.','সংরক্ষিত পেমেন্ট, প্রতিটি উপকারভোগী ও করের খাতসহ।')}
      count={state.phase==='ready'?displayed.length:0}
      total={state.phase==='ready'?state.events.length:0}
      countLabel={tr('records','রেকর্ড')}
      searchValue={search}
      onSearchChange={setSearch}
      searchLabel={tr('Search recorded payment journey','নথিভুক্ত পেমেন্টের ঘটনাক্রম খুঁজুন')}
      searchPlaceholder={tr('Search beneficiary, head, reference…','উপকারভোগী, খাত বা রেফারেন্স খুঁজুন…')}
      filtersOpen={filtersOpen}
      onToggleFilters={()=>setFiltersOpen(open=>!open)}
      filterLabel={tr('Filter','ফিল্টার')}
      activeFilterCount={countActiveTableFilters([year])}
      onDownload={exportJourneyCsv}
      downloadLabel={tr('Download payment journey CSV','পেমেন্ট ঘটনাক্রম CSV ডাউনলোড')}
      downloadDisabled={state.phase!=='ready'||displayed.length===0}
    />
    <TaxPayOfficeRegisterFilters open={filtersOpen}>
      <TaxPayAssessmentYearFilter
        language={language}
        value={year}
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
        ...(year!=='all'?[{key:'year',label:tr('Assessment year: ','করবর্ষ: ')+year,onRemove:()=>setAssessmentYear('all')}]:[]),
      ]}
    />
    <div className="rounded-xl border border-taxpay-border bg-white p-4 sm:p-6">
    <p className="text-sm text-taxpay-muted" role="note">
      {tr('These recorded transactions also appear in Office by taxpayer TIN. A recorded payment does not establish Treasury settlement or recognized tax credit.',
        'নথিভুক্ত লেনদেনগুলো করদাতার টিআইএন অনুযায়ী অফিসেও দেখা যায়। নথিভুক্ত পেমেন্ট মানেই ট্রেজারি নিষ্পত্তি বা স্বীকৃত কর ক্রেডিট নয়।')}
    </p>
    {state.phase==='loading'&&<TaxPayTableState>
      {tr('Loading recorded payments…','নথিভুক্ত পেমেন্ট লোড হচ্ছে…')}
    </TaxPayTableState>}
    {state.phase==='error'&&<TaxPayTableState tone="error"
      title={tr('Saved payment records could not be verified.','সংরক্ষিত পেমেন্টের তথ্য যাচাই করা যায়নি।')}
      action={<UiButton type="button" variant="outline" className="px-3 text-sm"
        onClick={()=>setRevision(n=>n+1)}>{tr('Try again','আবার চেষ্টা করুন')}</UiButton>}/>}
    {state.phase==='ready'&&displayed.length===0&&<TaxPayTableState>
      {tr('No recorded payments for this selection.','এই নির্বাচনে কোনো নথিভুক্ত পেমেন্ট নেই।')}
    </TaxPayTableState>}
    {state.phase==='ready'&&grouped.length>0&&<div className="mt-5 space-y-6">
      {grouped.map(([calendarYear,entries])=><section key={calendarYear} aria-label={calendarYear}>
        <h3 className="mb-3 text-base font-semibold text-taxpay-text">{calendarYear}</h3>
        <ol aria-label={tr('Recorded payment events','নথিভুক্ত পেমেন্টের ঘটনা')} className="space-y-0">
          {entries.map(entry=><li key={entry.key}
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
                      {entry.beneficiaryName} · {money(entry.amountMinor)}
                    </h4>
                    <p className="mt-1 break-words text-sm text-taxpay-muted">
                      {entry.paymentHead} · {tr('Assessment Year','করবর্ষ')} {entry.assessmentYear}
                    </p>
                  </div>
                  <span className="rounded-md border border-taxpay-border bg-white px-2 py-1 text-sm text-taxpay-primary">
                    {tr('Recorded','নথিভুক্ত')}
                  </span>
                </div>
                <p className="mt-2 break-all text-sm text-taxpay-muted">
                  {tr('TIN','টিআইএন')}: {entry.taxpayerTin||'—'} · {tr('Reference','রেফারেন্স')}: {entry.paymentId}
                </p>
                {entry.economicCode&&(()=>{
                  const cls=classifySourceHeadReference(entry.economicCode,'economic-code');
                  return <p className="mt-1 text-sm text-taxpay-muted">
                    {cls.kind==='accounting-code'?`${tr('Economic code','অর্থনৈতিক কোড')}: ${cls.formatted}`:cls.formatted}
                  </p>;
                })()}
                <UiButton type="button" variant="outline"
                  className="mt-3 px-3 text-sm"
                  onClick={()=>setSelected(entry)}>
                  <FileText size={16} aria-hidden="true"/>{tr('View payment details','পেমেন্টের বিবরণ দেখুন')}
                </UiButton>
              </article>
            </div>
          </li>)}
        </ol>
      </section>)}
    </div>}
    </div>
    {selected&&<TaxPayModal title={tr('Payment certificate','পেমেন্ট সনদ')} service="status"
      className="receipt-modal" onClose={()=>setSelected(null)} footer={<></>}>
      <ReceiptView receipt={selected.receipt} embedded transactionActions
        onPayAgain={selectedReuse?()=>{setSelected(null);startPaymentReuse(selectedReuse);}:undefined}
        onApplyForCorrection={()=>{const reference=selected.receipt.challanNo;setSelected(null);
          navigate('corrections',{originalReference:reference});}}/>
    </TaxPayModal>}
  </section>;
}
