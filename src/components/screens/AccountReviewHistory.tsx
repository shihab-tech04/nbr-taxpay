import {TaxPayTransactionGrid,TransactionSummaryCell,TransactionPartyCell} from '../ui/TaxPayTransactionGrid';
import {TaxPayModal} from '../ui/TaxPayModal';
import {recordedActivityCategoryLabel} from '../../services/activityRecordedCategory';
import React, {useEffect,useState} from 'react';
import {supabase} from '../../services/supabaseClient';
import {useTaxState} from '../../services/taxState';
import {TaxpayerActivityTabs,TaxpayerPageHeading,TaxpayerPageShell} from '../layout/TaxpayerPageStructure';
import {formattedReviewAmount,safeReviewStatus} from '../../services/accountReviewHistory';
import {AccountBeneficiaryHistory} from './AccountBeneficiaryHistory';
import {TaxPayTableState,TaxPayOfficeRegisterToolbar,TaxPayOfficeRegisterFilters,TaxPayOfficeRegisterFooter,TaxPayActiveFilterChips} from '../ui/TaxPayDataTable';
import {formatUiDateOnly} from '../../utils/timeFormat';
import {
  assessmentYearsMatch,
  categoryMatchesDrilldownService,
  normalizeDrilldownService,
  normalizeDrilldownYear,
  serviceDrilldownLabel,
  type DrilldownServiceFilter,
} from '../../utils/dashboardHistoryDrilldown';

type Row={
  id:string;owner_uid:string;category:string;assessment_year:string;
  amount_minor:string|number;request_status:string;financial_receipt_status:string;
  tax_credit_status:string;submitted_at:string;
};
type Snapshot={uid:string|null;status:'loading'|'ready'|'error';rows:Row[]};
const statuses={
  SUBMITTED_FOR_REVIEW:{en:'Submitted for review',bn:'পর্যালোচনার জন্য জমা'},
  OFFICER_ACKNOWLEDGED:{en:'Officer acknowledged',bn:'কর্মকর্তা গ্রহণ করেছেন'},
  INFO_REQUESTED:{en:'More information requested',bn:'অতিরিক্ত তথ্য চাওয়া হয়েছে'},
  CLOSED:{en:'Review closed',bn:'পর্যালোচনা বন্ধ'},
  UNVERIFIED:{en:'Status unavailable',bn:'অবস্থা পাওয়া যায়নি'}
} as const;
export const AccountReviewHistory:React.FC<{ownerUid:string;language:'en'|'bn';activityTabs?:boolean}>=
({ownerUid,language,activityTabs=false})=>{
  const {navigate,routeParams}=useTaxState();
  const [snapshot,setSnapshot]=useState<Snapshot>({uid:null,status:'loading',rows:[]});
  const [retry,setRetry]=useState(0);
  const [search,setSearch]=useState('');
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [selectedYear,setSelectedYear]=useState('all');
  const [selectedService,setSelectedService]=useState<DrilldownServiceFilter>('all');
  const [fromDashboardDrilldown,setFromDashboardDrilldown]=useState(false);
  const [page,setPage]=useState(1);
  const [viewedRequest,setViewedRequest]=useState<{owner:string;id:string}|null>(null);
  useEffect(()=>{
    const drillYear=normalizeDrilldownYear(routeParams?.dashboardYear);
    const drillService=normalizeDrilldownService(routeParams?.dashboardService);
    const hasDrilldown=Boolean(drillYear)||drillService!=='all'||Boolean(routeParams?.dashboardTagFilter)||Boolean(routeParams?.dashboardRecipientTin);
    if(!hasDrilldown)return;
    setFromDashboardDrilldown(true);
    if(drillYear)setSelectedYear(drillYear);
    if(drillService!=='all'){setSelectedService(drillService);setFiltersOpen(true);}
    setPage(1);
  },[routeParams?.dashboardYear,routeParams?.dashboardService,routeParams?.dashboardTagFilter,routeParams?.dashboardRecipientTin]);
  const bn=language==='bn';
  const tr=(en:string,other:string)=>bn?other:en;
  useEffect(()=>{
    let active=true;
    setSnapshot({uid:ownerUid,status:'loading',rows:[]});
    const run=async()=>{
      if(!supabase)throw Error('Account backend is unavailable');
      const {data:before,error:firstError}=await supabase.auth.getUser();
      if(firstError||before.user?.id!==ownerUid)throw Error('Account identity changed');
      const {data,error}=await supabase.from('taxpay_payment_requests')
        .select('id,owner_uid,category,assessment_year,amount_minor,request_status,financial_receipt_status,tax_credit_status,submitted_at')
        .eq('owner_uid',ownerUid).order('submitted_at',{ascending:false}).limit(50);
      if(error)throw error;
      const {data:after,error:secondError}=await supabase.auth.getUser();
      if(secondError||after.user?.id!==ownerUid)throw Error('Account identity changed');
      const records=(data??[]) as Row[];
      if(records.some(row=>row.owner_uid!==ownerUid||typeof row.id!=='string'||!row.id||
        !Number.isFinite(Date.parse(row.submitted_at))))throw Error('Invalid owned request record');
      // Reject malformed money instead of showing a fake zero or rounded amount.
      records.forEach(row=>formattedReviewAmount(row.amount_minor,language));
      if(active)setSnapshot({uid:ownerUid,status:'ready',rows:records});
    };
    void run().catch(()=>{if(active)setSnapshot({uid:ownerUid,status:'error',rows:[]})});
    return()=>{active=false;};
  },[ownerUid,retry]);
  const state=snapshot.uid===ownerUid?snapshot:{uid:ownerUid,status:'loading' as const,rows:[]};
  const viewed=viewedRequest?.owner===ownerUid?state.rows.find(row=>row.id===viewedRequest.id):undefined;
  const needle=search.trim().toLocaleLowerCase();
  const years=[...new Set(state.rows.map(row=>row.assessment_year))].filter(Boolean).sort((a,b)=>b.localeCompare(a));
  const visible=state.rows.filter(row=>
    (selectedYear==='all'||assessmentYearsMatch(row.assessment_year,selectedYear)||row.assessment_year===selectedYear)&&
    categoryMatchesDrilldownService(row.category,selectedService)&&
    (!needle||[row.id,row.category,row.assessment_year,row.request_status].some(value=>value.toLocaleLowerCase().includes(needle))));
  const perPage=10;
  const currentPage=Math.min(page,Math.max(1,Math.ceil(visible.length/perPage)));
  const pagedVisible=visible.slice((currentPage-1)*perPage,currentPage*perPage);
  const clearFilters=()=>{setSearch('');setSelectedYear('all');setSelectedService('all');setPage(1);};
  const formatDate=(raw:string)=>formatUiDateOnly(raw,language);

  return <TaxpayerPageShell className="mx-auto max-w-7xl space-y-4 pb-12" lang={language}>
    <TaxpayerPageHeading title={tr('My submitted requests','আমার জমা দেওয়া অনুরোধ')}
      description={tr('Account-owned, non-financial payment review activity. No TIN binding required.',
        'অ্যাকাউন্টভিত্তিক অ-আর্থিক পরিশোধ পর্যালোচনা। টিআইএন সংযোগের প্রয়োজন নেই।')} />
    {activityTabs && <TaxpayerActivityTabs />}
    <AccountBeneficiaryHistory ownerUid={ownerUid} language={language}/>
    <section className="taxpayer-records-panel taxpay-office-register-frame rounded-xl border border-taxpay-border bg-white" aria-label={tr('Submitted request history','জমা দেওয়া অনুরোধের ইতিহাস')} data-testid="account-owner-review-history">
      <TaxPayOfficeRegisterToolbar language={language} title={tr('Submitted request history','জমা দেওয়া অনুরোধের ইতিহাস')}
        description={tr('These are review requests, not payments or government receipts. No Treasury settlement, liability, credit, or tax balance is implied.',
          'এগুলো পর্যালোচনার অনুরোধ, অর্থ পরিশোধ বা সরকারি রসিদ নয়। ট্রেজারি নিষ্পত্তি, দায়, ক্রেডিট বা করের ব্যালেন্স বোঝায় না।')}
        count={state.status==='ready'?visible.length:0} total={state.status==='ready'?state.rows.length:0} countLabel={tr('records','রেকর্ড')}
        searchValue={search} onSearchChange={state.status==='ready'&&state.rows.length>0?setSearch:undefined}
        searchLabel={tr('Search requests','অনুরোধ খুঁজুন')}
        searchPlaceholder={tr('Reference, service or status','রেফারেন্স, সেবা বা অবস্থা')}
        filtersOpen={filtersOpen} onToggleFilters={state.status==='ready'&&state.rows.length>0?()=>setFiltersOpen(open=>!open):undefined}
        filterLabel={tr('Filter','ফিল্টার')}/>
      {state.status==='loading'&&<TaxPayTableState>
        {tr('Loading my requests…','আমার অনুরোধ লোড হচ্ছে…')}
      </TaxPayTableState>}
      {state.status==='error'&&<TaxPayTableState tone="error"
        title={tr('Unable to verify my request history.', 'আমার অনুরোধের ইতিহাস যাচাই করা যাচ্ছে না।')}
        action={<button type="button" onClick={()=>setRetry(v=>v+1)} className="min-h-11 rounded-lg border border-taxpay-border bg-white px-4 text-sm font-semibold text-taxpay-primary hover:bg-taxpay-light">
          {tr('Try again','আবার চেষ্টা করুন')}</button>}/>}
      {state.status==='ready'&&state.rows.length===0&&<TaxPayTableState>
        {tr('No review requests have been submitted from this account.', 'এই অ্যাকাউন্ট থেকে কোনো পর্যালোচনা অনুরোধ জমা দেওয়া হয়নি।')}
      </TaxPayTableState>}
      {state.status==='ready'&&state.rows.length>0&&<>
        <TaxPayOfficeRegisterFilters open={filtersOpen}>
          <label className="taxpayer-transaction-filter">
            <span>{tr('Assessment year','করবর্ষ')}</span>
            <select value={selectedYear} onChange={event=>{setSelectedYear(event.target.value);setPage(1);}}
              aria-label={tr('Filter requests by year','করবর্ষ অনুযায়ী অনুরোধ ফিল্টার করুন')}
              className="min-h-11 w-full min-w-0 rounded-lg border border-taxpay-border bg-white px-3 text-base">
              <option value="all">{tr('All years','সব করবর্ষ')}</option>
              {years.map(year=><option key={year} value={year}>{year}</option>)}
            </select>
          </label>
          <label className="taxpayer-transaction-filter">
            <span>{tr('Payment service','পেমেন্ট সেবা')}</span>
            <select value={selectedService} onChange={event=>{setSelectedService(event.target.value as DrilldownServiceFilter);setPage(1);}}
              aria-label={tr('Filter requests by payment service','পেমেন্ট সেবা অনুযায়ী অনুরোধ ফিল্টার করুন')}
              className="min-h-11 w-full min-w-0 rounded-lg border border-taxpay-border bg-white px-3 text-base">
              <option value="all">{tr('All services','সব সেবা')}</option>
              {(['income','tds','ait','travel','other'] as const).map(service=>
                <option key={service} value={service}>{serviceDrilldownLabel(service,language)}</option>)}
            </select>
          </label>
          {(search||selectedYear!=='all'||selectedService!=='all')&&<button type="button"
            className="min-h-11 rounded-lg border border-taxpay-border px-3 font-semibold text-taxpay-primary"
            onClick={clearFilters}>{tr('Clear filters','ফিল্টার মুছুন')}</button>}
        </TaxPayOfficeRegisterFilters>
        <TaxPayActiveFilterChips language={language} clearLabel={tr('Clear all','সব ফিল্টার মুছুন')}
          onClear={clearFilters}
          filters={[
            ...(search.trim()?[{key:'search',label:tr('Search: ','অনুসন্ধান: ')+search.trim(),onRemove:()=>{setSearch('');setPage(1);}}]:[]),
            ...(selectedYear!=='all'?[{key:'year',label:selectedYear,onRemove:()=>{setSelectedYear('all');setPage(1);}}]:[]),
            ...(selectedService!=='all'?[{key:'service',label:serviceDrilldownLabel(selectedService,language),onRemove:()=>{setSelectedService('all');setPage(1);}}]:[])
          ]}/>
        {fromDashboardDrilldown&&<div className="flex flex-wrap gap-2 px-4 pt-3">
          <button type="button" onClick={()=>navigate('taxpayer_home')}
            className="min-h-11 rounded-lg border border-taxpay-border bg-white px-3 text-sm font-semibold text-taxpay-primary">
            {tr('← Back to overview','← সারসংক্ষেপে ফিরুন')}
          </button>
        </div>}
        {visible.length===0?<TaxPayTableState>{tr('No submitted requests match those filters.','এই ফিল্টারে কোনো অনুরোধ মেলেনি।')}</TaxPayTableState>:
          <TaxPayTransactionGrid language={language} rows={pagedVisible} getRowKey={row=>row.id}
            ariaLabel={tr('Submitted request register','জমা দেওয়া অনুরোধের তালিকা')}
            testId="account-owner-review-table" mobileTestId="account-owner-review-mobile-cards"
            onViewRow={row=>setViewedRequest({owner:ownerUid,id:row.id})}
            pagination={{page:currentPage,perPage,total:visible.length,onPageChange:setPage,alwaysShow:true,
              labels:bn?{previous:'আগের পৃষ্ঠা',next:'পরের পৃষ্ঠা',showing:'দেখানো হচ্ছে',of:'মোট',records:'রেকর্ড',page:'পৃষ্ঠা'}:undefined}}
            cells={{
              head:row=><TransactionSummaryCell language={language} values={[recordedActivityCategoryLabel(row.category,language)]} reference={row.id}/>,
              date:row=><div className="space-y-1"><time dateTime={row.submitted_at}>{formatDate(row.submitted_at)}</time><p className="text-sm text-taxpay-muted">{row.assessment_year}</p></div>,
              by:()=> <TransactionPartyCell language={language} parties={[]}/>,
              for:()=> <TransactionPartyCell language={language} parties={[]}/>,
              status:row=><div className="space-y-1"><p className="font-semibold">{statuses[safeReviewStatus(row.request_status)][language]}</p><p className="text-sm text-taxpay-muted">{tr('Financial status: Not verified','আর্থিক অবস্থা: যাচাই হয়নি')}</p></div>,
              amount:row=><div><p className="font-semibold tabular-nums">{formattedReviewAmount(row.amount_minor,language)}</p><p className="text-sm text-taxpay-muted">{tr('Requested — not paid','অনুরোধ — পরিশোধ নয়')}</p></div>
            }}/>}
        {viewed&&<TaxPayModal title={tr('Payment request details','পেমেন্ট অনুরোধের বিস্তারিত')} onClose={()=>setViewedRequest(null)} hideFooter>
          <dl className="grid gap-3 sm:grid-cols-2">{[
            [tr('Reference','রেফারেন্স'),viewed.id],
            [tr('Payment head','পেমেন্ট খাত'),recordedActivityCategoryLabel(viewed.category,language)],
            [tr('Assessment year','করবর্ষ'),viewed.assessment_year],
            [tr('Submitted','জমা'),formatDate(viewed.submitted_at)],
            [tr('Review status','পর্যালোচনার অবস্থা'),statuses[safeReviewStatus(viewed.request_status)][language]],
            [tr('Requested amount (not paid)','অনুরোধের পরিমাণ (পরিশোধ নয়)'),formattedReviewAmount(viewed.amount_minor,language)],
            [tr('Financial status','আর্থিক অবস্থা'),tr('Not verified','যাচাই হয়নি')],
            [tr('Tax credit','কর ক্রেডিট'),tr('Not verified','যাচাই হয়নি')]
          ].map(([label,value])=><div key={label} className="min-w-0 break-words"><dt className="text-sm text-taxpay-muted">{label}</dt><dd className="mt-1 font-medium">{value}</dd></div>)}</dl>
        </TaxPayModal>}
      </>}
      {(state.status!=='ready'||state.rows.length===0||visible.length===0)&&<TaxPayOfficeRegisterFooter
        shown={state.status==='ready'?visible.length:0}
        total={state.status==='ready'?state.rows.length:0}
        labels={{showing:tr('Showing','দেখানো হচ্ছে'),of:tr('of','মোট'),records:tr('records','রেকর্ড')}}/>}
    </section>
    <div className="flex flex-wrap gap-2">
      <button type="button" onClick={()=>navigate('secure_workspace')} className="min-h-11 rounded-lg border border-taxpay-border bg-white px-3 text-sm font-medium text-taxpay-primary hover:bg-taxpay-light">
        {tr('Saved drafts & review workspace','সংরক্ষিত খসড়া ও পর্যালোচনা')}</button>
      <button type="button" onClick={()=>navigate('corrections')} className="min-h-11 rounded-lg border border-taxpay-border bg-white px-3 text-sm font-medium text-taxpay-primary hover:bg-taxpay-light">
        {tr('Correction inquiries','সংশোধনের অনুসন্ধান')}</button>
    </div>
  </TaxpayerPageShell>;
};
