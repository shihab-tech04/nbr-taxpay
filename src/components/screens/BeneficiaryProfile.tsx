import React,{useEffect,useMemo,useState} from 'react';
import {ArrowLeft,CalendarDays,CreditCard,FileText,RefreshCw} from 'lucide-react';
import type {SimulationUser} from '../../contracts/paymentSimulationContract';
import type {Beneficiary} from '../../services/beneficiaries';
import {beneficiaryNameForDisplay} from '../../services/beneficiaryNames';
import {beneficiaryFinalTagLabel} from '../../services/beneficiaryTags';
import {loadBeneficiaryProfilePayments,countsTowardBeneficiaryPaidTotal,type BeneficiaryProfilePayment} from '../../services/beneficiaryProfileHistory';
import {formatCurrency,formatNumber} from '../../services/numberFormat';
import {paymentDateInRange} from '../../services/paymentDateFilter';
import {UiButton, UiInput, UiSelect} from '../ui/Controls';
import {TaxpayerPageHeading,TaxpayerPageShell} from '../layout/TaxpayerPageStructure';
import {TaxPayActiveFilterChips,TaxPayAssessmentYearFilter,TaxPayOfficeRegisterFilters,TaxPayOfficeRegisterFooter,TaxPayOfficeRegisterToolbar} from '../ui/TaxPayDataTable';
import {TaxPayModal} from '../ui/TaxPayModal';
import {ReceiptView} from '../common/ReceiptView';
import {useTaxState} from '../../services/taxState';
import {reuseRecordedPayment} from '../../services/paymentReuse';
import {activePreviewSession} from '../../services/previewAccountSession';
import {formatUiDateOnly} from '../../utils/timeFormat';
import {countActiveTableFilters,downloadTableCsv} from '../../utils/unifiedTableHelpers';

type Props={
  person:Beneficiary;ownerUid:string|null;previewId:SimulationUser|null;
  language:'en'|'bn';onBack:()=>void;onMakePayment:()=>void;backToActivity?:boolean;
};
const paymentStatus=(status:BeneficiaryProfilePayment['status'],bn:boolean)=>
  status==='SIMULATED_SUCCESS'||status==='SIMULATED'
    ?(bn?'নথিভুক্ত':'Recorded')
    :status==='PENDING'?(bn?'অপেক্ষমাণ':'Pending')
    :status==='FAILED'?(bn?'ব্যর্থ':'Failed'):(bn?'বাতিল / ফেরত':'Reversed');

export const BeneficiaryProfile:React.FC<Props>=({person,ownerUid,previewId,language,onBack,onMakePayment,backToActivity=false})=>{
  const {navigate,startPaymentReuse}=useTaxState();
  const bn=language==='bn';
  const tr=(en:string,bengali:string)=>bn?bengali:en;
  const [snapshot,setSnapshot]=useState<{identity:string;state:'loading'|'ready'|'error';rows:BeneficiaryProfilePayment[]}>({
    identity:'',state:'loading',rows:[]
  });
  const [revision,setRevision]=useState(0);
  const [search,setSearch]=useState('');
  const [year,setYear]=useState('all');
  const [head,setHead]=useState('all');
  const [status,setStatus]=useState('all');
  const [dateFrom,setDateFrom]=useState('');
  const [dateTo,setDateTo]=useState('');
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [selection,setSelection]=useState<{identity:string;payment:BeneficiaryProfilePayment}|null>(null);
  const identity=(ownerUid??previewId??'')+':'+person.id+':'+person.tin;
  // An open receipt must never outlive the precise owner + saved beneficiary.
  // Check before render, not only when a subsequent effect clears old state.
  const selected=selection?.identity===identity?selection.payment:null;
  const verifiedOwner=ownerUid??(previewId&&activePreviewSession()?.profileId===previewId?previewId:null);
  useEffect(()=>{
    let active=true;
    setSnapshot({identity,state:'loading',rows:[]});setSelection(null);
    void loadBeneficiaryProfilePayments(person.tin,ownerUid,previewId,language).then(rows=>{
      if(active)setSnapshot({identity,state:'ready',rows});
    }).catch(()=>{
      if(active)setSnapshot({identity,state:'error',rows:[]});
    });
    const onRefresh=()=>{if(active)setRevision(value=>value+1);};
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
  },[identity,ownerUid,previewId,language,revision]);
  const state=snapshot.identity===identity?snapshot:{identity,state:'loading' as const,rows:[]};
  const selectedReuse=useMemo(()=>{
    if(!selected?.receipt||!verifiedOwner)return null;
    const linked=selected.batchId?state.rows.filter(row=>row.batchId===selected.batchId):[selected];
    const originals=[...new Map(linked.filter(row=>row.receipt).map(row=>[row.paymentId,row.receipt!])).values()];
    try{return reuseRecordedPayment(originals,verifiedOwner,null,
      selected.batchId??selected.paymentId);}catch{return null;}
  },[selected,verifiedOwner,state.rows]);
  const paidRows=useMemo(()=>state.rows.filter(countsTowardBeneficiaryPaidTotal),[state.rows]);
  const years=useMemo(()=>Array.from(new Set(state.rows.map(row=>row.assessmentYear))).sort().reverse(),[state.rows]);
  const heads=useMemo(()=>Array.from(new Set(state.rows.map(row=>row.paymentHead))).sort(),[state.rows]);
  const invalidDateRange=Boolean(dateFrom&&dateTo&&dateFrom>dateTo);
  const filtered=useMemo(()=>state.rows.filter(row=>
    !invalidDateRange&&paymentDateInRange(row.createdAt,dateFrom,dateTo)&&
    (year==='all'||row.assessmentYear===year)&&
    (head==='all'||row.paymentHead===head)&&
    (status==='all'||(status==='recorded'?countsTowardBeneficiaryPaidTotal(row):row.status===status))&&
    (!search.trim()||[row.reference,row.paymentId,row.transactionId,row.assessmentYear,row.paymentHead].some(
      value=>value.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase())))
  ),[state.rows,search,year,head,status,dateFrom,dateTo,invalidDateRange]);
  const totalMinor=paidRows.reduce((total,row)=>total+BigInt(row.amountMinor),0n);
  const totalMoney=totalMinor<=BigInt(Number.MAX_SAFE_INTEGER)
    ?formatCurrency(Number(totalMinor)/100,language):tr('Amount unavailable','পরিমাণ পাওয়া যায়নি');
  const uniqueTransactions=new Set(paidRows.map(row=>row.transactionId)).size;
  const paidYears=new Set(paidRows.map(row=>row.assessmentYear)).size;
  const paidHeads=new Set(paidRows.map(row=>row.paymentHead)).size;
  const name=beneficiaryNameForDisplay(person.display_name,tr('Name not provided','নাম দেওয়া হয়নি'));
  const tag=beneficiaryFinalTagLabel(person.tag,person.relationship,language,person.other_label);
  const date=(value:string)=>Number.isFinite(Date.parse(value))?formatUiDateOnly(value,language,{day:'2-digit'}):'—';
  // A timeline is ordered by the date the payer actually made the payment.
  // Assessment years remain separate allocation metadata and filter values.
  const calendarYear=(value:string)=>Number.isFinite(Date.parse(value))?
    String(new Date(value).getUTCFullYear()):tr('Date unknown','তারিখ অজানা');
  const groups=[...new Set(filtered.map(row=>calendarYear(row.createdAt)))];
  const clearAllFilters=()=>{setSearch('');setYear('all');setHead('all');setStatus('all');setDateFrom('');setDateTo('');};
  const activeFilterChips=[
    ...(search.trim()?[{key:'search',label:tr('Search: ','অনুসন্ধান: ')+search.trim(),onRemove:()=>setSearch('')}]:[]),
    ...(year!=='all'?[{key:'year',label:tr('Assessment year: ','করবর্ষ: ')+year,onRemove:()=>setYear('all')}]:[]),
    ...(head!=='all'?[{key:'head',label:tr('Tax head: ','করের খাত: ')+head,onRemove:()=>setHead('all')}]:[]),
    ...(status!=='all'?[{key:'status',label:tr('Status: ','অবস্থা: ')+(status==='recorded'?tr('Recorded','নথিভুক্ত'):paymentStatus(status as BeneficiaryProfilePayment['status'],bn)),onRemove:()=>setStatus('all')}]:[]),
    ...(dateFrom?[{key:'from',label:tr('From: ','শুরু: ')+dateFrom,onRemove:()=>setDateFrom('')}]:[]),
    ...(dateTo?[{key:'to',label:tr('To: ','শেষ: ')+dateTo,onRemove:()=>setDateTo('')}]:[])
  ];
  return <TaxpayerPageShell as="section" lang={language} aria-labelledby="beneficiary-profile-title" data-testid="beneficiary-profile">
    <div>
      <UiButton type="button" variant="quiet" className="gap-2" onClick={onBack}>
        <ArrowLeft size={17} aria-hidden="true"/>{backToActivity
          ?tr('Back to activity','লেনদেনের তালিকায় ফিরুন')
          :tr('Back to beneficiaries','উপকারভোগীর তালিকায় ফিরুন')}
      </UiButton>
    </div>
    <TaxpayerPageHeading
      id="beneficiary-profile-title"
      title={name}
      description={[tr('Beneficiary profile','উপকারভোগীর প্রোফাইল'),tag,person.tin].filter(Boolean).join(' · ')}
      actions={<UiButton type="button" variant="primary" className="gap-2" onClick={onMakePayment}>
        <CreditCard size={17} aria-hidden="true"/>{tr('Make payment','পেমেন্ট করুন')}
      </UiButton>}
    />
    <p className="rounded-xl border border-taxpay-border bg-white px-4 py-3 text-sm text-taxpay-muted">
      {tr('Only payments made by your account for this saved TIN are shown. Amounts reflect recorded TaxPay simulations, not verified government tax credits.',
      'এই সংরক্ষিত টিআইএনের জন্য আপনার অ্যাকাউন্ট থেকে করা পেমেন্ট দেখানো হয়েছে। পরিমাণগুলো করবৃত্তের নথিভুক্ত সিমুলেশন, সরকারি কর জমার প্রমাণ নয়।')}
    </p>
    {state.state==='loading'&&<p role="status" className="rounded-xl border border-taxpay-border bg-white p-5 text-sm text-taxpay-muted">
      {tr('Loading beneficiary payment history…','উপকারভোগীর পেমেন্ট ইতিহাস লোড হচ্ছে…')}</p>}
    {state.state==='error'&&<div role="alert" className="rounded-xl border border-taxpay-border bg-white p-5">
      <p className="text-sm text-taxpay-error">{tr('This beneficiary’s payment history could not be verified. No partial totals are shown.',
      'এই উপকারভোগীর পেমেন্ট ইতিহাস যাচাই করা যায়নি। অসম্পূর্ণ মোট দেখানো হচ্ছে না।')}</p>
      <UiButton type="button" variant="outline" className="mt-3 gap-2" onClick={()=>setRevision(value=>value+1)}>
        <RefreshCw size={16} aria-hidden="true"/>{tr('Try again','আবার চেষ্টা করুন')}</UiButton>
    </div>}
    {state.state==='ready'&&<>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label={tr('Payment overview','পেমেন্টের সারসংক্ষেপ')}>
        {[
          {label:tr('Total recorded','মোট নথিভুক্ত'),value:totalMoney},
          {label:tr('Transactions','লেনদেন'),value:formatNumber(uniqueTransactions,language)},
          {label:tr('Assessment years','করবর্ষ'),value:formatNumber(paidYears,language)},
          {label:tr('Tax heads','করের খাত'),value:formatNumber(paidHeads,language)}
        ].map(item=><div key={item.label} className="rounded-xl border border-taxpay-border bg-white p-4">
          <p className="text-sm text-taxpay-muted">{item.label}</p>
          <p className="mt-2 break-words text-xl font-semibold tabular-nums text-taxpay-text">{item.value}</p>
        </div>)}
      </div>
      <section aria-label={tr('Beneficiary payment timeline','উপকারভোগীর পেমেন্ট সময়রেখা')}
        className="taxpay-office-register-frame rounded-xl border border-taxpay-border bg-white">
        <TaxPayOfficeRegisterToolbar
          language={language}
          title={tr('Payment timeline','পেমেন্টের সময়রেখা')}
          count={filtered.length}
          total={state.rows.length}
          countLabel={tr('entries · newest first','রেকর্ড · সর্বশেষ আগে')}
          searchValue={search}
          searchLabel={tr('Search','অনুসন্ধান')}
          searchPlaceholder={tr('Head or reference','খাত বা রেফারেন্স')}
          onSearchChange={setSearch}
          filtersOpen={filtersOpen}
          onToggleFilters={()=>setFiltersOpen(value=>!value)}
          filterLabel={tr('Filter','ফিল্টার')}
          activeFilterCount={countActiveTableFilters([year,head,status,dateFrom,dateTo])}
          onDownload={()=>downloadTableCsv(
            'Sohojkor_beneficiary_timeline.csv',
            [tr('Reference','রেফারেন্স'),tr('Tax head','করের খাত'),tr('Assessment year','করবর্ষ'),tr('Date','তারিখ'),tr('Status','অবস্থা'),tr('Amount (৳)','পরিমাণ (৳)')],
            filtered.map(row=>[row.reference,row.paymentHead,row.assessmentYear,date(row.createdAt),paymentStatus(row.status,bn),formatCurrency(row.amountMinor/100,language)]),
          )}
          downloadLabel={tr('Download beneficiary timeline CSV','উপকারভোগীর সময়রেখা CSV ডাউনলোড')}
          downloadDisabled={filtered.length===0}
        />
        <TaxPayOfficeRegisterFilters open={filtersOpen} className="taxpay-record-page-filters">
          <TaxPayAssessmentYearFilter
            language={language}
            value={year}
            options={years}
            onChange={setYear}
          />
          <label className="taxpayer-transaction-filter">
            <span>{tr('Tax head','করের খাত')}</span>
            <UiSelect value={head} onChange={e=>setHead(e.target.value)}>
              <option value="all">{tr('All tax heads','সব করের খাত')}</option>
              {heads.map(item=><option key={item} value={item}>{item}</option>)}
            </UiSelect>
          </label>
          <label className="taxpayer-transaction-filter">
            <span>{tr('Status','অবস্থা')}</span>
            <UiSelect value={status} onChange={e=>setStatus(e.target.value)}>
              <option value="all">{tr('All statuses','সব অবস্থা')}</option>
              <option value="recorded">{tr('Recorded','নথিভুক্ত')}</option>
              <option value="PENDING">{tr('Pending','অপেক্ষমাণ')}</option>
              <option value="FAILED">{tr('Failed','ব্যর্থ')}</option>
              <option value="REVERSED">{tr('Reversed','বাতিল / ফেরত')}</option>
            </UiSelect>
          </label>
          <label className="taxpayer-transaction-filter">
            <span>{tr('From date','শুরুর তারিখ')}</span>
            <UiInput type="date" value={dateFrom} max={dateTo||undefined}
              aria-label={tr('Filter history from date','শুরুর তারিখ থেকে ইতিহাস ফিল্টার করুন')}
              onChange={e=>setDateFrom(e.target.value)}/>
          </label>
          <label className="taxpayer-transaction-filter">
            <span>{tr('To date','শেষ তারিখ')}</span>
            <UiInput type="date" value={dateTo} min={dateFrom||undefined}
              aria-label={tr('Filter history to date','শেষ তারিখ পর্যন্ত ইতিহাস ফিল্টার করুন')}
              onChange={e=>setDateTo(e.target.value)}/>
          </label>
        </TaxPayOfficeRegisterFilters>
        <TaxPayActiveFilterChips
          language={language}
          clearLabel={tr('Clear filters','ফিল্টার মুছুন')}
          onClear={clearAllFilters}
          filters={activeFilterChips}
        />
        <div className="p-4 sm:p-5">
          {invalidDateRange&&<p className="mb-3 text-sm text-taxpay-error" role="alert">
            {tr('From date must be on or before the to date.','শুরুর তারিখ শেষ তারিখের পরে হতে পারবে না।')}
          </p>}
          {state.rows.length===0&&<p data-testid="beneficiary-profile-empty" className="rounded-lg border border-dashed border-taxpay-border p-5 text-sm text-taxpay-muted">
            {tr('No payment history yet for this beneficiary from your account.','আপনার অ্যাকাউন্ট থেকে এই উপকারভোগীর জন্য এখনো কোনো পেমেন্টের ইতিহাস নেই।')}
          </p>}
          {state.rows.length>0&&filtered.length===0&&<div className="rounded-lg border border-taxpay-border p-5 text-sm text-taxpay-muted">
            {tr('No payments match these filters.','এই ফিল্টারে কোনো পেমেন্ট নেই।')}
            {activeFilterChips.length===0&&<UiButton type="button" variant="quiet" onClick={clearAllFilters}>
              {tr('Clear filters','ফিল্টার মুছুন')}</UiButton>}
          </div>}
          {groups.map(item=>{
            const entries=filtered.filter(row=>calendarYear(row.createdAt)===item);
            // Match the top summary's exact minor-unit arithmetic. Summing as
            // Number can silently round large multi-allocation year totals.
            const yearTotal=entries.filter(countsTowardBeneficiaryPaidTotal)
              .reduce((sum,row)=>sum+BigInt(row.amountMinor),0n);
            const yearTotalDisplay=yearTotal<=BigInt(Number.MAX_SAFE_INTEGER)
              ?formatCurrency(Number(yearTotal)/100,language):tr('Amount unavailable','পরিমাণ পাওয়া যায়নি');
            return <div key={item} className="mt-5 first:mt-0">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-taxpay-border pb-2">
                <h3 className="font-semibold text-taxpay-text">{item} · {tr('Payment date','পেমেন্টের তারিখ')}</h3>
                <span className="text-sm tabular-nums text-taxpay-muted">
                  {tr('Recorded','নথিভুক্ত')}: {yearTotalDisplay}
                </span>
              </div>
              <ol className="relative ms-2 mt-4 space-y-3 border-s-2 border-taxpay-primary/30 ps-5"
                data-testid="beneficiary-chronological-timeline">
                {entries.map(row=><li key={row.key} className="relative rounded-lg border border-taxpay-border p-3 sm:p-4">
                  <span aria-hidden="true" className="absolute -start-[29px] top-4 h-3 w-3 rounded-full border-2 border-white bg-taxpay-primary"/>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-taxpay-text">{row.paymentHead}</p>
                      <p className="mt-1 flex items-center gap-1 text-sm text-taxpay-muted">
                        <CalendarDays size={14} aria-hidden="true"/><time dateTime={row.createdAt}>{date(row.createdAt)}</time> · {paymentStatus(row.status,bn)}
                      </p>
                      <p className="mt-1 text-sm text-taxpay-muted">{tr('Assessment year','করবর্ষ')}: {row.assessmentYear}</p>
                      <p className="mt-1 break-all text-sm text-taxpay-muted">
                        {tr('Reference','রেফারেন্স')}: {row.reference}
                      </p>
                    </div>
                    <span className="font-semibold tabular-nums text-taxpay-text">{formatCurrency(row.amountMinor/100,language)}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <UiButton type="button" variant="outline" className="gap-2"
                      onClick={()=>setSelection({identity,payment:row})}><FileText size={16} aria-hidden="true"/>
                      {row.receipt?tr('View original record','মূল রেকর্ড দেখুন'):tr('View details','বিস্তারিত দেখুন')}
                    </UiButton>
                  </div>
                </li>)}
              </ol>
            </div>;
          })}
        </div>
        <TaxPayOfficeRegisterFooter shown={filtered.length} total={state.rows.length}
          labels={{showing:tr('Showing','দেখানো হচ্ছে'),of:tr('of','মোট'),records:tr('entries','রেকর্ড')}}/>
      </section>
    </>}
    {selected&&<TaxPayModal title={tr('Payment details','পেমেন্টের বিবরণ')} service="status"
      className="receipt-modal" onClose={()=>setSelection(null)} footer={<></>}>
      {selected.receipt?<>
        {selected.batchId&&<p className="mb-3 text-sm text-taxpay-muted">
          {tr('This allocation belongs to an original combined transaction. It is not a separate payment.',
          'এই বরাদ্দটি মূল সমন্বিত লেনদেনের অংশ; এটি আলাদা পেমেন্ট নয়।')} {selected.batchId}
        </p>}
        <ReceiptView receipt={selected.receipt} embedded transactionActions={Boolean(verifiedOwner)}
          onPayAgain={selectedReuse?()=>{setSelection(null);startPaymentReuse(selectedReuse);}:undefined}
          onApplyForCorrection={verifiedOwner?()=>{const reference=selected.receipt!.challanNo;
            setSelection(null);navigate('corrections',{originalReference:reference,
              applyForCorrection:Boolean(previewId)});}:undefined}/>
      </>:<div className="space-y-3 text-sm text-taxpay-text">
        <p>{tr('This is recorded simulator activity, not an official payment receipt.',
          'এটি সিমুলেটরে নথিভুক্ত কার্যক্রম, সরকারি পেমেন্ট রসিদ নয়।')}</p>
        <p>{tr('Head','খাত')}: {selected.paymentHead}</p>
        <p>{tr('Assessment year','করবর্ষ')}: {selected.assessmentYear}</p>
        <p>{tr('Status','অবস্থা')}: {paymentStatus(selected.status,bn)}</p>
        <p className="break-all">{tr('Reference','রেফারেন্স')}: {selected.reference}</p>
        <p>{tr('Amount','পরিমাণ')}: {formatCurrency(selected.amountMinor/100,language)}</p>
      </div>}
    </TaxPayModal>}
  </TaxpayerPageShell>;
};
