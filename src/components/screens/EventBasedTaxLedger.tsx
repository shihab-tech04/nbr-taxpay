import {ledgerDisplayParties,maskTransactionTin} from '../../services/transactionTableSummary';
import {tableStatusBadgeClass} from '../../services/tableStatusGroup';
import {TaxPayTransactionGrid,TransactionPartyCell,TransactionSummaryCell} from '../ui/TaxPayTransactionGrid';
import {TaxPayTablePanel,TaxPayTableControls,TaxPayTableFilterToggle,TaxPayActiveFilterChips,TaxPayOfficeRegisterToolbar,TaxPayOfficeRegisterFilters,TaxPayOfficeRegisterFooter,TaxPayTablePagination} from '../ui/TaxPayDataTable';
import React, {useEffect, useMemo, useState} from 'react';
import {ArrowRight, Clock3, FileText} from 'lucide-react';
import {TaxPayModal} from '../ui/TaxPayModal';
import {PaymentHeadLawInfo} from '../ui/PaymentHeadLawInfo';
import type {Language} from '../../types/tax';
import {EXTERNAL_LEDGER_SOURCES} from '../../services/externalLedgerRecords';
import {formatSourceHeadSection} from '../../data/v11SourceHeads';

/** Read-only event projection. Monetary effects exist only when the source explicitly
 * supplies a tax-account posting; a payment attempt or receipt is not a credit. */
export type TaxAccountEvent = {
  id:string;
  occurredAt:string;
  code:string;
  title:string;
  assessmentYear:string;
  component:string;
  /** Optional authoritative tax type; absent source data must remain unavailable. */
  taxType?:string;
  /** Explicitly fictional scenario journal; never an official posting. */
  simulationOnly?:true;
  amountMinor:number|null;
  effectMinor:number|null;
  balanceAfterMinor:number|null;
  actor:string;
  source:string;
  /** Original provider identity and section; never inferred from category or channel. */
  sourceCode?:string;
  payerName?:string;
  payerTin?:string|null;
  taxpayerName?:string;
  taxpayerTin?:string|null;
  dhara?:string;
  creditEvidenceStatus?:'RECORDED_ONLY'|'OFFICIAL_POSTING';
  taxEventId?:string;
  paymentId?:string;
  challanNo?:string;
  reference?:string;
  status?:string;
  reason?:string;
  linkedReferences?:string[];
};
export type PaymentHistoryMilestone = {
  id:string; title:string; occurredAt:string; actor?:string; source?:string; note?:string;
};
export type PaymentLifecycleRecord = {
  reference:string;
  taxEventId?:string;
  transactionId?:string;
  challanNo?:string;
  payerName?:string;
  payerTin?:string;
  taxpayerName?:string;
  taxpayerTin?:string;
  assessmentYear?:string;
  incomeYear?:string;
  paymentType?:string;
  taxZone?:string;
  taxCircle?:string;
  channel?:string;
  amountMinor:number;
  createdAt:string;
  status:string;
  financialReceiptStatus?:string;
  taxCreditStatus?:string;
  liabilitySettled?:string;
  remainingBalance?:string;
  source?:string;
  events:PaymentHistoryMilestone[];
  allocations?:{id:string; title:string; assessmentYear:string; amountMinor:number}[];
};
const filters = [
  ['all','All'], ['liabilities','Liabilities'], ['credits','Credits'],
  ['payments','Payment lifecycle'], ['corrections','Corrections'], ['refunds','Refunds']
] as const;
const financialFilters = [
  ['all','All','সব'], ['liabilities','Liabilities','দায়'], ['credits','Credits','ক্রেডিট'],
  ['confirmedPayments','Payments','পরিশোধ'], ['refunds','Refunds','ফেরত'],
  ['adjustments','Adjustments','সমন্বয়'], ['corrections','Corrections','সংশোধন'],
  ['penalties','Penalties','জরিমানা'], ['reversals','Reversals','প্রত্যাবর্তন'],
  ['payments','Payment lifecycle','পেমেন্টের ধাপ']
] as const;
type LedgerFilter=typeof financialFilters[number][0];
function matchesFinancialFilter(event:TaxAccountEvent,filter:LedgerFilter){
  const code=event.code.toUpperCase();
  if(filter==='all'||filter==='payments')return true;
  if(filter==='confirmedPayments')return /(?:^|_)(PAYMENT|PAID|SETTLEMENT)(?:_|$)/.test(code)&&event.effectMinor!==null&&event.effectMinor<0&&!/REFUND|REVERS|ADJUST|CORRECTION/.test(code);
  if(filter==='refunds')return /REFUND/.test(code);
  if(filter==='adjustments')return /ADJUST/.test(code);
  if(filter==='corrections')return /CORRECTION/.test(code);
  if(filter==='penalties')return /PENALTY/.test(code);
  if(filter==='reversals')return /REVERS/.test(code);
  return ledgerEventClass(code)===filter;
}
export function ledgerEventClass(code:string): typeof filters[number][0] {
  if(/LIABILITY|DEMAND|INTEREST|PENALTY/i.test(code))return 'liabilities';
  if(/REFUND/i.test(code))return 'refunds';
  if(/CORRECTION|ADJUST|DISPUT|REVERSE/i.test(code))return 'corrections';
  if(/CREDIT|WITHHOLD|TDS|AIT|ADVANCE_TAX_PAID/i.test(code))return 'credits';
  return 'payments';
}
const money=(minor:number,language:Language)=>'৳ '+new Intl.NumberFormat(language==='bn'?'bn-BD':'en-BD',{
  minimumFractionDigits:minor%100===0?0:2,maximumFractionDigits:2
}).format(minor/100);
const dateTime=(value:string,language:Language)=>{
  const d=new Date(value);
  return Number.isFinite(d.getTime())
    ? new Intl.DateTimeFormat(language==='bn'?'bn-BD':'en-GB',{dateStyle:'medium',timeStyle:'short'}).format(d)
    : '—';
};
const LedgerDateTime=({value,language}:{value:string;language:Language})=>{
  const date=new Date(value);
  if(!Number.isFinite(date.getTime()))return <>—</>;
  const locale=language==='bn'?'bn-BD':'en-GB';
  return <><span className="block">{new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeZone:'Asia/Dhaka'}).format(date)}</span>
    <span className="block text-taxpay-muted">{new Intl.DateTimeFormat(locale,{timeStyle:'short',timeZone:'Asia/Dhaka'}).format(date)}</span></>;
};
const pair=(en:string,bn:string,language:Language)=>language==='bn'?bn:en;
const unavailable=(language:Language)=>pair('Not available','পাওয়া যায়নি',language);
const Field=({title,value}:{title:string;value:React.ReactNode})=><div className="min-w-0">
  <dt className="text-sm text-taxpay-muted">{title}</dt>
  <dd className="mt-1 break-words text-sm font-medium text-taxpay-text">{value||'—'}</dd>
</div>;
const FactGrid=({children}:{children:React.ReactNode})=><dl className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{children}</dl>;
const LedgerSection=({section,language}:{section:string;language:Language})=><span className="inline-flex max-w-full items-start gap-1"><span className="min-w-0 break-words">{formatSourceHeadSection(section,'source-section')}</span><PaymentHeadLawInfo ledgerSection={section} language={language}/></span>;

export function PaymentLifecycleDetails({record,language}:{record:PaymentLifecycleRecord;language:Language}){
  const t=(en:string,bn:string)=>pair(en,bn,language);
  const stateText=(value?:string)=>{
    if(!value)return t('Not verified','যাচাই হয়নি');
    const known:Record<string,[string,string]>={
      'Not verified':['Not verified','যাচাই হয়নি'],
      'SIMULATED':['Recorded','রেকর্ড হয়েছে'],
      'SIMULATED_SUCCESS':['Payment record saved','পেমেন্ট রেকর্ড সংরক্ষিত'],
      'POSTED':['Recorded','রেকর্ড হয়েছে'],
      'PENDING':['Pending','অপেক্ষমাণ'],
      'FAILED':['Failed','ব্যর্থ'],
      'REVERSED':['Reversed','প্রত্যাবর্তিত'],
      'DISPUTED':['Disputed','বিরোধপূর্ণ']
    };
    return known[value]?t(...known[value]):value;
  };
  return <div className="space-y-4 text-taxpay-text" data-testid="payment-lifecycle-details">
    <section className="rounded-xl border border-taxpay-border bg-white p-4">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div><p className="text-sm text-taxpay-muted">{t('Payment record','পেমেন্ট রেকর্ড')}</p>
          <h2 className="mt-1 break-all text-base font-semibold">{record.reference}</h2></div>
        <strong className="text-xl tabular-nums">{money(record.amountMinor,language)}</strong>
      </div>
      <h3 className="mb-3 text-sm font-semibold">{t('Payment identity','পেমেন্ট পরিচিতি')}</h3>
      <FactGrid>
        <Field title={t('Tax event ID','কর ঘটনার আইডি')} value={record.taxEventId||unavailable(language)}/>
        <Field title={t('Payment transaction ID','পেমেন্ট লেনদেন আইডি')} value={record.transactionId||unavailable(language)}/>
        <Field title={t('Challan / receipt no.','চালান / রসিদ নম্বর')} value={record.challanNo||unavailable(language)}/>
      </FactGrid>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg bg-slate-50 p-3"><p className="text-sm text-taxpay-muted">{t('Financial receipt status','আর্থিক রসিদের অবস্থা')}</p><p className="mt-1 text-sm font-semibold">{stateText(record.financialReceiptStatus)}</p></div>
        <div className="rounded-lg bg-slate-50 p-3"><p className="text-sm text-taxpay-muted">{t('Tax-credit status','কর ক্রেডিটের অবস্থা')}</p><p className="mt-1 text-sm font-semibold">{stateText(record.taxCreditStatus)}</p></div>
      </div>
    </section>
    <section className="rounded-xl border border-taxpay-border bg-white p-4">
      <h3 className="mb-3 text-sm font-semibold">{t('Payer & taxpayer','পরিশোধকারী ও করদাতা')}</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-taxpay-border p-3"><p className="text-sm text-taxpay-muted">{t('Payer','পরিশোধকারী')}</p><p className="mt-1 font-semibold">{record.payerName||unavailable(language)}</p><p className="break-all text-sm text-taxpay-muted">{t('TIN','টিআইএন')}: {record.payerTin||'—'}</p></div>
        <div className="rounded-lg border border-taxpay-border p-3"><p className="text-sm text-taxpay-muted">{t('Taxpayer','করদাতা')}</p><p className="mt-1 font-semibold">{record.taxpayerName||unavailable(language)}</p><p className="break-all text-sm text-taxpay-muted">{t('TIN','টিআইএন')}: {record.taxpayerTin||'—'}</p></div>
      </div>
      <FactGrid>
        <Field title={t('Assessment year','করবর্ষ')} value={record.assessmentYear}/>
        <Field title={t('Income year','আয়বর্ষ')} value={record.incomeYear||unavailable(language)}/>
        <Field title={t('Payment type','পেমেন্টের ধরন')} value={record.paymentType}/>
        <Field title={t('Tax zone','কর অঞ্চল')} value={record.taxZone||unavailable(language)}/>
        <Field title={t('Tax circle','কর সার্কেল')} value={record.taxCircle||unavailable(language)}/>
        <Field title={t('Payment channel','পেমেন্ট মাধ্যম')} value={record.channel||unavailable(language)}/>
        <Field title={t('Date','তারিখ')} value={dateTime(record.createdAt,language)}/>
        <Field title={t('Current status','বর্তমান অবস্থা')} value={stateText(record.status)}/>
      </FactGrid>
    </section>
    {Boolean(record.allocations?.length)&&<section className="rounded-xl border border-taxpay-border bg-white p-4">
      <h3 className="mb-2 text-sm font-semibold">{t('Taxpayer allocations','করদাতা অনুযায়ী বরাদ্দ')}</h3>
      <ul className="divide-y divide-taxpay-border">{record.allocations!.map(a=><li key={a.id} className="flex flex-wrap justify-between gap-2 py-2 text-sm">
        <span>{a.title} · {a.assessmentYear}</span><strong className="tabular-nums">{money(a.amountMinor,language)}</strong>
      </li>)}</ul>
    </section>}
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="rounded-xl border border-taxpay-border bg-white p-4">
        <h3 className="mb-3 text-sm font-semibold">{t('Payment lifecycle','পেমেন্টের ধাপসমূহ')}</h3>
        <ol className="space-y-3">{record.events.length?record.events.map(e=><li key={e.id} className="border-l-2 border-taxpay-primary py-1 pl-3 text-sm">
          <p className="font-semibold">{e.title}</p><p className="text-sm text-taxpay-muted">{dateTime(e.occurredAt,language)}</p>
          {e.note&&<p className="mt-1 whitespace-pre-wrap break-words text-sm text-taxpay-muted">{e.note}</p>}
        </li>):<li className="text-sm text-taxpay-muted">{t('No lifecycle events recorded.','কোনো পেমেন্ট ধাপ পাওয়া যায়নি।')}</li>}</ol>
      </section>
      <section className="rounded-xl border border-taxpay-border bg-white p-4">
        <h3 className="mb-3 text-sm font-semibold">{t('Activity history','কার্যক্রমের ইতিহাস')}</h3>
        {record.events.length?<ol className="space-y-3">{record.events.map(e=><li key={e.id} className="text-sm">
          <p className="font-medium">{e.title}</p>
          <p className="text-sm text-taxpay-muted">{e.actor||t('Actor unavailable','কার্যকারী অনুপস্থিত')} · {e.source||record.source||t('Source unavailable','উৎস পাওয়া যায়নি')}</p>
          <p className="text-sm text-taxpay-muted">{dateTime(e.occurredAt,language)}</p>
        </li>)}</ol>:<p className="text-sm text-taxpay-muted">{t('No recorded history.','কোনো ইতিহাস নেই।')}</p>}
      </section>
    </div>
    <section className="rounded-xl border border-taxpay-border bg-white p-4">
      <h3 className="mb-3 text-sm font-semibold">{t('Tax treatment','কর সমন্বয়')}</h3>
      <FactGrid>
        <Field title={t('Liability settled','নিষ্পত্তিকৃত করদায়')} value={stateText(record.liabilitySettled)}/>
        <Field title={t('Tax credit','কর ক্রেডিট')} value={stateText(record.taxCreditStatus)}/>
        <Field title={t('Remaining balance','অবশিষ্ট ব্যালেন্স')} value={stateText(record.remainingBalance)}/>
      </FactGrid>
      <h3 className="mb-2 mt-4 text-sm font-semibold">{t('Where this payment counts','এই পেমেন্ট কোথায় গণনা হয়')}</h3>
      <p className="text-sm text-taxpay-muted">{t('A saved payment record is separate from Treasury settlement and tax-ledger credit. Credit is shown only when verified source events establish it.',
        'সংরক্ষিত পেমেন্ট, ট্রেজারি নিষ্পত্তি ও কর লেজারের ক্রেডিট পৃথক। যাচাইকৃত উৎসে নিশ্চিত হলেই ক্রেডিট দেখানো হয়।')}</p>
    </section>
  </div>;
}

export function EventBasedTaxLedger({events,language,year,onYearChange,financialBalanceVerified=false,showRecordedScenarioBalance=false,onOpenPayment,showExternalSources=false,financialPresentation=false,simulationPresentation=false}:{
  events:readonly TaxAccountEvent[];language:Language;year?:string;
  onYearChange?:(year:string)=>void;financialBalanceVerified?:boolean;showRecordedScenarioBalance?:boolean;onOpenPayment?:(paymentId:string)=>void;
  showExternalSources?:boolean;
  financialPresentation?:boolean;
  simulationPresentation?:boolean;
}){
  const t=(en:string,bn:string)=>pair(en,bn,language);
  const [selectedYear,setSelectedYear]=useState('all');
  const [type,setType]=useState<LedgerFilter>('all');
  const [ledgerFiltersExpanded,setLedgerFiltersExpanded]=useState(false);
  const [ledgerSearch,setLedgerSearch]=useState('');
  const [sourceFilter,setSourceFilter]=useState('all');
  const [taxTypeFilter,setTaxTypeFilter]=useState('all');
  const [headFilter,setHeadFilter]=useState('all');
  const [fromDate,setFromDate]=useState('');
  const [toDate,setToDate]=useState('');
  const [ledgerPage,setLedgerPage]=useState(1);
  const [ledgerPerPage,setLedgerPerPage]=useState(10); // preserve existing default
  const pageSizes=[10,20,50];
  const taxTypes=[...new Set(events.map(e=>e.taxType).filter((v):v is string=>Boolean(v)))].sort();
  const taxHeads=[...new Set(events.map(e=>e.component).filter(Boolean))].sort();
  const [selected,setSelected]=useState<TaxAccountEvent|null>(null);
  const allYears=useMemo(()=>[...new Set(events.map(e=>e.assessmentYear))].filter(Boolean).sort().reverse(),[events]);
  const currentYear=year??selectedYear;
  // The existing projection grants a monetary effect only for explicit postings.
  // Recorded-only evidence and attempts stay accessible through the lifecycle tab.
  const financialRows=useMemo(()=>events.filter(e=>
    e.effectMinor!==null&&Number.isSafeInteger(e.effectMinor)&&e.creditEvidenceStatus!=='RECORDED_ONLY'
    &&(simulationPresentation?e.simulationOnly===true&&!e.creditEvidenceStatus&&e.status==='SCENARIO_POSTED':!e.simulationOnly&&(e.creditEvidenceStatus==='OFFICIAL_POSTING'||(financialBalanceVerified&&/^(CONFIRMED|POSTED)$/i.test(e.status??''))))
    &&!/^(PENDING|FAILED|CANCELLED|CANCELED|SIMULATED|SIMULATED_SUCCESS)$/i.test(e.status??'')
  ),[events,financialBalanceVerified,simulationPresentation]);
  const financialIds=useMemo(()=>new Set(financialRows.map(e=>e.id)),[financialRows]);
  const displayedEvents=useMemo(()=>financialPresentation
    ? type==='payments'?events.filter(e=>!financialIds.has(e.id)):financialRows
    : events,[financialPresentation,type,events,financialRows,financialIds]);
  const visible=useMemo(()=>displayedEvents.filter(e=>(currentYear==='all'||e.assessmentYear===currentYear)
    &&(financialPresentation?matchesFinancialFilter(e,type):type==='all'||ledgerEventClass(e.code)===type)
    &&(sourceFilter==='all'||(sourceFilter==='SOHOJKOR'?!e.sourceCode:e.sourceCode===sourceFilter))
    &&(!financialPresentation||((taxTypeFilter==='all'||e.taxType===taxTypeFilter)
      &&(headFilter==='all'||e.component===headFilter)
      &&(!fromDate||Date.parse(e.occurredAt)>=new Date(fromDate+'T00:00:00').getTime())
      &&(!toDate||Date.parse(e.occurredAt)<new Date(toDate+'T00:00:00').setDate(new Date(toDate+'T00:00:00').getDate()+1))))
    &&(!ledgerSearch.trim()||(e.title+' '+e.reference+' '+e.taxEventId+' '+e.id+' '+e.component+' '+e.source+' '+(e.dhara||'')+' '+(e.challanNo||''))
      .toLocaleLowerCase().includes(ledgerSearch.trim().toLocaleLowerCase())))
    .sort((a,b)=>(Date.parse(b.occurredAt)-Date.parse(a.occurredAt))||b.id.localeCompare(a.id)),[displayedEvents,currentYear,type,ledgerSearch,sourceFilter,financialPresentation,taxTypeFilter,headFilter,fromDate,toDate]);
  useEffect(()=>setLedgerPage(1),[currentYear,type,ledgerSearch,sourceFilter,taxTypeFilter,headFilter,fromDate,toDate,ledgerPerPage]);
  const currentLedgerPage=Math.min(ledgerPage,Math.max(1,Math.ceil(visible.length/ledgerPerPage)));
  const pageRows=visible.slice((currentLedgerPage-1)*ledgerPerPage,currentLedgerPage*ledgerPerPage);
  const canShowBalance=financialBalanceVerified||showRecordedScenarioBalance||simulationPresentation;
  const balance=canShowBalance&&(!financialPresentation||simulationPresentation)&&currentYear!=='all'
    ? events.filter(e=>e.assessmentYear===currentYear&&e.balanceAfterMinor!==null&&(!simulationPresentation||financialIds.has(e.id)))
      .sort((a,b)=>b.occurredAt.localeCompare(a.occurredAt)||b.id.localeCompare(a.id))[0]?.balanceAfterMinor??null
    : null;
  const availableFilters=financialPresentation?financialFilters.map(([key,en,bn])=>({key,label:t(en,bn)})):filters.map(([key,en])=>({key,label:language==='bn'?({all:'সব',liabilities:'দায়',credits:'ক্রেডিট',payments:'পেমেন্টের ধাপ',corrections:'সংশোধন',refunds:'ফেরত'} as Record<string,string>)[key]:en}));
  return <section className="space-y-4" data-testid="event-tax-ledger">
    {simulationPresentation&&<p role="note" data-testid="simulation-ledger-notice" className="rounded-lg border border-taxpay-border bg-taxpay-light p-3 text-sm font-semibold">{t('Simulation only — fictional User1 scenario postings and balances. Not official NBR liabilities, credits, challans or account transactions.','শুধু সিমুলেশন — কাল্পনিক User1-এর পোস্টিং ও ব্যালেন্স। সরকারি এনবিআর দায়, ক্রেডিট, চালান বা অ্যাকাউন্ট লেনদেন নয়।')}</p>}
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><p className="text-sm text-taxpay-muted">{simulationPresentation?t('Simulated ledger activity','সিমুলেশন লেজার কার্যক্রম'):t('Recorded ledger activity','নথিভুক্ত লেজার কার্যক্রম')}</p>
        <p className="mt-1 text-sm text-taxpay-muted">{t('A payment record alone does not confirm a tax credit.','শুধু পেমেন্ট রেকর্ড থাকলেই কর ক্রেডিট নিশ্চিত হয় না।')}</p></div>
      <div className="rounded-xl border border-taxpay-border bg-white p-3 text-right">
        <p className="text-sm text-taxpay-muted">{simulationPresentation?t('Simulated balance for selected year','নির্বাচিত করবর্ষের সিমুলেশন ব্যালেন্স'):showRecordedScenarioBalance?t('Calculated balance for selected year','নির্বাচিত করবর্ষের হিসাবকৃত ব্যালেন্স'):t('Balance after eligible entries','যোগ্য এন্ট্রির পর ব্যালেন্স')}</p>
        <p className="mt-1 text-xl font-semibold tabular-nums">{balance===null?t('Not verified','যাচাই হয়নি'):money(balance,language)}</p>
        <p className="text-sm text-taxpay-muted">{visible.length} {t('events','ঘটনা')}</p>
      </div>
    </div>
    <div className="taxpay-office-register-frame">
    <TaxPayOfficeRegisterToolbar language={language} title={t('Tax event register','কর ঘটনার তালিকা')}
      count={visible.length} total={displayedEvents.length} countLabel={t('records','রেকর্ড')}
      searchValue={ledgerSearch} onSearchChange={setLedgerSearch}
      searchLabel={t('Search ledger events','লেজারের ঘটনা খুঁজুন')}
      searchPlaceholder={t('Event or reference','ঘটনা বা রেফারেন্স')}
      filterLabel={t('Filter','ফিল্টার')} filtersOpen={ledgerFiltersExpanded}
      onToggleFilters={()=>setLedgerFiltersExpanded(open=>!open)}/>
    <TaxPayTableControls className="taxpay-table-toolbar taxpay-table-filters">
      <nav className="taxpay-table-tabs flex max-w-full gap-2 overflow-x-auto" aria-label={t('Event categories','ঘটনার শ্রেণি')}>
        {availableFilters.map(({key,label})=><button type="button" key={key} aria-pressed={type===key} onClick={()=>setType(key)}
          className={'min-h-10 shrink-0 rounded-full border px-3 text-sm font-medium '+(type===key?'border-taxpay-primary bg-taxpay-primary text-white':'border-taxpay-border bg-white text-taxpay-text')}>
          {label}
        </button>)}
      </nav>
    </TaxPayTableControls>
    <TaxPayOfficeRegisterFilters open={ledgerFiltersExpanded}>
      <label className="flex items-center gap-2 text-sm text-taxpay-muted">
        {t('Assessment year','করবর্ষ')}
        <select aria-label={t('Filter ledger by year','করবর্ষ অনুযায়ী লেজার')}
          value={currentYear} onChange={e=>onYearChange?onYearChange(e.target.value):setSelectedYear(e.target.value)}
          className="min-h-10 rounded-lg border border-taxpay-border bg-white px-3 text-sm text-taxpay-text">
          <option value="all">{t('All years','সব করবর্ষ')}</option>
          {allYears.map(y=><option key={y} value={y}>{y}</option>)}
        </select>
      </label>
      {showExternalSources&&<label className="flex items-center gap-2 text-sm text-taxpay-muted">
        {t('Payment source','পেমেন্টের উৎস')}
        <select aria-label={t('Filter ledger by payment source','পেমেন্টের উৎস অনুযায়ী লেজার')}
          value={sourceFilter} onChange={e=>setSourceFilter(e.target.value)}
          className="min-h-10 rounded-lg border border-taxpay-border bg-white px-3 text-sm text-taxpay-text">
          <option value="all">{t('All sources','সব উৎস')}</option>
          <option value="SOHOJKOR">Sohojkor</option>
          {Object.entries(EXTERNAL_LEDGER_SOURCES).map(([code,label])=><option key={code} value={code}>{label}</option>)}
        </select>
      </label>}
      {financialPresentation&&<>
        {[[t('Tax type','করের ধরন'),taxTypeFilter,setTaxTypeFilter,taxTypes],[t('Tax head','কর খাত'),headFilter,setHeadFilter,taxHeads]].map(([label,value,setValue,options])=>{
          const change=setValue as (value:string)=>void;
          return <label key={label as string} className="flex items-center gap-2 text-sm text-taxpay-muted">{label as string}
            <select aria-label={label as string} value={value as string} onChange={e=>change(e.target.value)} className="min-h-10 min-w-0 rounded-lg border border-taxpay-border bg-white px-3 text-sm text-taxpay-text">
              <option value="all">{t('All','সব')}</option>
              {(options as string[]).map(option=><option key={option} value={option}>{option}</option>)}
            </select></label>;
        })}
        <label className="flex items-center gap-2 text-sm text-taxpay-muted">{t('From date','শুরুর তারিখ')}
          <input type="date" aria-label={t('From date','শুরুর তারিখ')} value={fromDate} max={toDate||undefined} onChange={e=>setFromDate(e.target.value)} className="min-h-10 min-w-0 rounded-lg border border-taxpay-border bg-white px-3 text-sm text-taxpay-text"/></label>
        <label className="flex items-center gap-2 text-sm text-taxpay-muted">{t('To date','শেষ তারিখ')}
          <input type="date" aria-label={t('To date','শেষ তারিখ')} value={toDate} min={fromDate||undefined} onChange={e=>setToDate(e.target.value)} className="min-h-10 min-w-0 rounded-lg border border-taxpay-border bg-white px-3 text-sm text-taxpay-text"/></label>
      </>}
    </TaxPayOfficeRegisterFilters>
    <TaxPayActiveFilterChips language={language} clearLabel={t('Clear all','সব ফিল্টার মুছুন')}
      onClear={()=>{setType('all');setSourceFilter('all');setLedgerSearch('');setTaxTypeFilter('all');setHeadFilter('all');setFromDate('');setToDate('');onYearChange?onYearChange('all'):setSelectedYear('all');}}
      filters={[
        ...(ledgerSearch.trim()?[{key:'search',label:t('Search: ','অনুসন্ধান: ')+ledgerSearch.trim(),onRemove:()=>setLedgerSearch('')}]:[]),
        ...(type!=='all'?[{key:'type',label:availableFilters.find(item=>item.key===type)?.label??type,onRemove:()=>setType('all')}]:[]),
        ...(currentYear!=='all'?[{key:'year',label:currentYear,onRemove:()=>onYearChange?onYearChange('all'):setSelectedYear('all')}]:[]),
        ...(financialPresentation&&taxTypeFilter!=='all'?[{key:'tax-type',label:taxTypeFilter,onRemove:()=>setTaxTypeFilter('all')}]:[]),
        ...(financialPresentation&&headFilter!=='all'?[{key:'tax-head',label:headFilter,onRemove:()=>setHeadFilter('all')}]:[]),
        ...(financialPresentation&&fromDate?[{key:'from-date',label:t('From: ','শুরু: ')+fromDate,onRemove:()=>setFromDate('')}]:[]),
        ...(financialPresentation&&toDate?[{key:'to-date',label:t('To: ','শেষ: ')+toDate,onRemove:()=>setToDate('')}]:[]),
        ...(showExternalSources&&sourceFilter!=='all'?[{key:'source',label:sourceFilter==='SOHOJKOR'?'Sohojkor':EXTERNAL_LEDGER_SOURCES[sourceFilter as keyof typeof EXTERNAL_LEDGER_SOURCES],onRemove:()=>setSourceFilter('all')}]:[])
      ]}/>
    <TaxPayTablePanel className="taxpay-ledger-records">
    {visible.length===0&&<p role="status" className="taxpay-table-state p-6 text-sm text-taxpay-muted">{financialPresentation&&type!=='payments'?t('No confirmed financial postings match the selected filters. Recorded payment activity remains available in Payment lifecycle.','নির্বাচিত ফিল্টারে নিশ্চিত আর্থিক পোস্টিং নেই। পেমেন্টের ধাপসমূহে নথিভুক্ত কার্যক্রম দেখা যাবে।'):t('No recorded events match the selected filters.','নির্বাচিত ফিল্টারে কোনো ঘটনা পাওয়া যায়নি।')}</p>}
    {visible.length>0&&<TaxPayTransactionGrid language={language} rows={financialPresentation&&type!=='payments'?pageRows:visible} getRowKey={e=>e.id}
      testId={financialPresentation&&type!=='payments'?'financial-ledger-table':'event-ledger-table'} ariaLabel={financialPresentation&&type!=='payments'?t('Financial tax ledger','আর্থিক কর লেজার'):t('Tax event ledger','কর ঘটনার লেজার')}
      onViewRow={setSelected} cells={{
        head:e=><div className="space-y-1"><TransactionSummaryCell language={language} values={[e.component||e.title]} secondary={[e.taxType,e.dhara?formatSourceHeadSection(e.dhara,'source-section'):''].filter(Boolean).join(' · ')}/><p className="text-sm text-taxpay-muted">{e.title}</p><p className="text-sm text-taxpay-muted break-all">{e.reference}</p></div>,
        date:e=><div className="space-y-1"><LedgerDateTime value={e.occurredAt} language={language}/><p className="text-sm text-taxpay-muted">{e.assessmentYear||unavailable(language)}</p></div>,
        by:e=><TransactionPartyCell language={language} parties={ledgerDisplayParties(e,language).by}/>,
        for:e=><TransactionPartyCell language={language} parties={ledgerDisplayParties(e,language).for}/>,
        status:e=><div className="space-y-1">{e.status?<span className={tableStatusBadgeClass(e.status)}>{simulationPresentation&&e.status==='SCENARIO_POSTED'?t('Simulated posting','সিমুলেশন পোস্টিং'):e.status}</span>:<p className="text-taxpay-muted">{unavailable(language)}</p>}{e.creditEvidenceStatus&&<p className="text-sm text-taxpay-muted">{e.creditEvidenceStatus==='OFFICIAL_POSTING'?t('Separate official posting','স্বতন্ত্র সরকারি পোস্টিং'):t('Credit not verified','ক্রেডিট যাচাই হয়নি')}</p>}</div>,
        amount:e=><div className="space-y-1"><p className="font-semibold tabular-nums">{e.effectMinor!==null?money(Math.abs(e.effectMinor),language):e.amountMinor!==null?money(e.amountMinor,language):'—'}</p>{e.effectMinor!==null&&e.effectMinor!==0&&<p className="text-sm text-taxpay-muted">{e.effectMinor>0?t('Debit','ডেবিট'):t('Credit','ক্রেডিট')}</p>}</div>
      }}/>}
    </TaxPayTablePanel>
    {financialPresentation&&type!=='payments'?<>
      <TaxPayTablePagination language={language} page={currentLedgerPage} perPage={ledgerPerPage} total={visible.length} onPageChange={setLedgerPage}
        alwaysShow pageSizes={pageSizes} rowsPerPageLabel={t('Rows per page','প্রতি পৃষ্ঠায় সারি')}
        onPerPageChange={size=>{setLedgerPerPage(size);setLedgerPage(1);}}
        labels={{previous:t('Previous','আগের'),next:t('Next','পরের'),showing:t('Showing','দেখানো হচ্ছে'),of:t('of','মোট'),records:t('records','রেকর্ড'),page:t('Page','পৃষ্ঠা')}}/>
    </>:<TaxPayOfficeRegisterFooter shown={visible.length} total={displayedEvents.length}
      labels={{showing:t('Showing','দেখানো হচ্ছে'),of:t('of','মোট'),records:t('records','রেকর্ড')}}/>}
    </div>
    {selected&&<TaxPayModal title={selected.title} onClose={()=>setSelected(null)} closeIconLabel={t('Close modal','বন্ধ করুন')} hideFooter className="taxpayer-transaction-detail">
      <section className="space-y-4 p-1" data-testid="tax-event-details">
        {(selected.simulationOnly&&simulationPresentation||showRecordedScenarioBalance)&&<p role="note" className="rounded-lg border border-taxpay-border bg-taxpay-light p-3 text-sm font-semibold">{t('Simulation only — no official financial effect.','শুধু সিমুলেশন — কোনো সরকারি আর্থিক প্রভাব নেই।')}</p>}
        <div className="flex items-center gap-2 text-sm text-taxpay-muted"><Clock3 size={16}/>{dateTime(selected.occurredAt,language)}</div>
        <p className="rounded-lg border border-taxpay-border bg-taxpay-light p-3 text-sm">{t('Ledger events retain their recorded source; corrections must be added as linked events.','লেজারের মূল ঘটনাটি অপরিবর্তিত থাকে; সংশোধন নতুন সংযুক্ত ঘটনা হিসেবে যোগ হয়।')}</p>
        <FactGrid>
          <Field title={t('Ledger entry ID','লেজার এন্ট্রি আইডি')} value={selected.id}/>
          <Field title={t('Tax event ID','কর ঘটনার আইডি')} value={selected.taxEventId||unavailable(language)}/>
          <Field title={t('Timestamp','সময়')} value={dateTime(selected.occurredAt,language)}/>
          <Field title={t('Effect on balance','ব্যালেন্সের প্রভাব')} value={selected.effectMinor===null?t('None confirmed','নিশ্চিত নয়'):money(selected.effectMinor,language)}/>
          <Field title={t('Debit (৳)','ডেবিট (৳)')} value={selected.effectMinor!==null&&selected.effectMinor>0?money(selected.effectMinor,language):'—'}/>
          <Field title={t('Credit (৳)','ক্রেডিট (৳)')} value={selected.effectMinor!==null&&selected.effectMinor<0?money(-selected.effectMinor,language):'—'}/>
          <Field title={t('Running balance (৳)','চলতি ব্যালেন্স (৳)')} value={canShowBalance&&selected.balanceAfterMinor!==null?money(selected.balanceAfterMinor,language):unavailable(language)}/>
          <Field title={t('Recorded payer','নথিভুক্ত পরিশোধকারী')} value={[selected.payerName,maskTransactionTin(selected.payerTin)].filter(Boolean).join(' · ')||unavailable(language)}/>
          <Field title={t('Recorded taxpayer','নথিভুক্ত করদাতা')} value={[selected.taxpayerName,maskTransactionTin(selected.taxpayerTin)].filter(Boolean).join(' · ')||unavailable(language)}/>
          <Field title={t('Actor','কার্যকারী')} value={selected.actor}/>
          <Field title={t('Source system','উৎস সিস্টেম')} value={selected.source}/>
          {(selected.sourceCode||selected.dhara)&&<Field title={t('Dhara / section','ধারা')} value={selected.dhara?<LedgerSection section={selected.dhara} language={language}/>:t('Not supplied','উৎসে নেই')}/>}
          {selected.creditEvidenceStatus&&<Field title={t('Tax credit evidence','কর ক্রেডিটের প্রমাণ')} value={selected.creditEvidenceStatus==='OFFICIAL_POSTING'?t('Separate official posting','স্বতন্ত্র সরকারি পোস্টিং'):t('Not verified by this record','এই রেকর্ডে যাচাই হয়নি')}/>}
          <Field title={t('Year · component','বর্ষ · খাত')} value={selected.assessmentYear+' · '+selected.component}/>
          <Field title={t('Amount','পরিমাণ')} value={selected.amountMinor===null?'—':money(selected.amountMinor,language)}/>
          <Field title={t('Payment transaction','পেমেন্ট লেনদেন')} value={selected.paymentId||unavailable(language)}/>
          <Field title={t('Challan','চালান')} value={selected.challanNo||unavailable(language)}/>
          <Field title={t('Reference','রেফারেন্স')} value={selected.reference||'—'}/>
          <Field title={t('Status','অবস্থা')} value={simulationPresentation&&selected.status==='SCENARIO_POSTED'?t('Simulated posting','সিমুলেশন পোস্টিং'):selected.status||'—'}/>
        </FactGrid>
        {selected.reason&&<p className="whitespace-pre-wrap break-words text-sm text-taxpay-muted">{selected.reason}</p>}
        {selected.linkedReferences?.length?<div className="text-sm"><h3 className="mb-1 font-semibold">{t('Related references','সংযুক্ত রেফারেন্স')}</h3>
          <p className="break-all text-taxpay-muted">{selected.linkedReferences.join(' · ')}</p></div>:null}
        {onOpenPayment&&selected.paymentId&&<button type="button" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-taxpay-primary px-4 text-sm font-semibold text-white"
          onClick={()=>{const id=selected.paymentId!;setSelected(null);onOpenPayment(id);}}>
          <FileText size={16}/>{t('Open payment','পেমেন্ট দেখুন')}<ArrowRight size={15}/></button>}
      </section>
    </TaxPayModal>}
  </section>;
}
