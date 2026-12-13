import React,{useEffect,useState} from 'react';
import '../../styles/taxpay-dashboard-interactive.css';
import {ArrowRight,RefreshCcw} from 'lucide-react';
import {UiButton,UiSelect} from '../ui/Controls';
import {
  DASHBOARD_TAG_KEYS,
  projectDashboardChartRecords,chooseDashboardChartSource,formatDashboardChartMoney,dashboardChartPercentage,
  resolveDashboardAnalyticsViewState,
  type DashboardAnalyticsLoadState,
  type DashboardChartRecord,type DashboardChartService,type DashboardChartTag,
  type DashboardChartSource,type DashboardRecipientProfile
} from './dashboardBentoAnalytics';

const SERVICE_LABELS:Record<DashboardChartService,{en:string;bn:string}>={
  income:{en:'Tax with Return',bn:'রিটার্নের সঙ্গে কর'},
  ait:{en:'Advance Tax',bn:'অগ্রিম কর'},
  tds:{en:'Source Tax',bn:'উৎসে কর'},
  other:{en:'Other Tax',bn:'অন্যান্য কর'},
  travel:{en:'Travel tax',bn:'ভ্রমণ কর'}
};
const TAG_LABELS:Record<DashboardChartTag,{en:string;bn:string}>={
  family:{en:'Family',bn:'পরিবার'},
  friends:{en:'Friends',bn:'বন্ধু'},
  clients:{en:'Clients',bn:'ক্লায়েন্ট'},
  others:{en:'Others',bn:'অন্যান্য'},
  own:{en:'My tax',bn:'নিজের কর'},
  unassigned:{en:'Unclassified',bn:'শ্রেণিবিহীন'}
};

export const BentoPaymentAnalytics:React.FC<{
  records:readonly DashboardChartRecord[];
  people:readonly DashboardRecipientProfile[];
  year:string;
  ownerTin:string;
  language:'en'|'bn';
  loadState?:DashboardAnalyticsLoadState;
  isRefreshing?:boolean;
  hasReceivedOnly?:boolean;
  zeroAsDash?:boolean;
  sourceLoadError?:boolean;
  allowExamples?:boolean;
  previewOnlyExamples?:boolean;
  selectedSource?:DashboardChartSource;
  onSourceChange?:(source:DashboardChartSource)=>void;
  onRetry?:()=>void;
  onManageBeneficiaries?:()=>void;
  onOpenBeneficiary?:(tin:string)=>void;
  onOpenHistory:(tag?:DashboardChartTag,service?:DashboardChartService|'all',recipientTin?:string)=>void;
}>=({records,people,year,ownerTin,language,loadState,isRefreshing=false,hasReceivedOnly=false,zeroAsDash=false,sourceLoadError,allowExamples=false,previewOnlyExamples=false,selectedSource,onSourceChange,onRetry,onManageBeneficiaries,onOpenBeneficiary,onOpenHistory})=>{
  const bn=language==='bn';
  const tr=(en:string,bengali:string)=>bn?bengali:en;
  // The signed-in overview has one trustworthy source: the account's recorded
  // allocations. Never replace missing/failed account data with fictional totals.
  const [sourceChoice,setSourceChoice]=useState<{year:string;source:DashboardChartSource}|null>(null);
  const [service,setService]=useState<DashboardChartService|'all'>('all');
  const [tag,setTag]=useState<DashboardChartTag|null>(null);
  const [beneficiaryView,setBeneficiaryView]=useState<'relationships'|'tags'|'top'>('relationships');
  const recorded=projectDashboardChartRecords(records,year,'recorded',people,ownerTin);
  const examples=(allowExamples||previewOnlyExamples)?projectDashboardChartRecords(records,year,'example',people,ownerTin):null;
  const defaultSource=previewOnlyExamples?'example':allowExamples
    ?chooseDashboardChartSource(records,year,people,ownerTin):'recorded';
  const source:DashboardChartSource=previewOnlyExamples?'example':allowExamples
    ?(selectedSource??(sourceChoice?.year===year?sourceChoice.source:defaultSource)):'recorded';
  const selectSource=(next:DashboardChartSource)=>{
    if(!allowExamples||previewOnlyExamples)return;
    if(onSourceChange)onSourceChange(next);
    else setSourceChoice({year,source:next});
    setService('all');setTag(null);
  };
  // A service/tag selection from a previous year must not silently filter a new year.
  useEffect(()=>{setService('all');setTag(null);},[year]);
  const all=source==='example'&&examples?examples:recorded;
  const filtered=projectDashboardChartRecords(records,year,source,people,ownerTin,service);
  const effectiveState=resolveDashboardAnalyticsViewState({
    loadState:source==='example'?'ready':loadState,
    sourceLoadError:source==='recorded'&&Boolean(sourceLoadError),
    hasPayerData:all.totalMinor>0n,
    hasReceivedOnly:source==='recorded'&&hasReceivedOnly
  });
  const {viewState,isUnavailable}=effectiveState;
  // Never display partial or stale payer figures while identity/history is unavailable.
  const hasData=!isUnavailable&&all.totalMinor>0n;
  const hasFilteredData=!isUnavailable&&filtered.totalMinor>0n;
  // The unassigned category contains no meaningful relationship distribution;
  // explain the missing classification rather than presenting a 100% grey chart.
  const onlyUnclassified=hasFilteredData&&
    !filtered.byTag.some(item=>item.key!=='unassigned'&&item.amountMinor>0n);
  const money=(minor:bigint)=>formatDashboardChartMoney(minor,language);
  const selectedTag=tag===null?null:filtered.byTag.find(item=>item.key===tag);
  const topBeneficiaries=hasFilteredData?filtered.byBeneficiary.filter(item=>!tag||item.tag===tag).slice(0,5):[];
  const topMax=topBeneficiaries[0]?.amountMinor??0n;
  const displayedBeneficiaryTotal=beneficiaryView==='top'&&selectedTag
    ?selectedTag.amountMinor:filtered.totalMinor;
  // Role breakdown is strictly payer-initiated: received payments have a
  // different ownership boundary and are never added to the payer denominator.
  const selfMinor=hasData?(all.byTag.find(item=>item.key==='own')?.amountMinor??0n):0n;
  const unknownRecipientMinor=hasData?all.unclassified.recipientMissingMinor:0n;
  const forOthersMinor=hasData?all.totalMinor-selfMinor-unknownRecipientMinor:0n;
  const rolePercent=(minor:bigint)=>dashboardChartPercentage(minor,all.totalMinor);
  const rankedPeople=hasFilteredData?filtered.byBeneficiary.filter(person=>person.tin!==ownerTin).slice(0,5):[];
  const rankedMax=rankedPeople[0]?.amountMinor??0n;
  const maskedTin=(tin:string)=>'••••'+tin.slice(-4);
  const filteredSelfMinor=hasFilteredData?(filtered.byTag.find(item=>item.key==='own')?.amountMinor??0n):0n;
  const filteredMissingMinor=hasFilteredData?filtered.unclassified.recipientMissingMinor:0n;
  const filteredOthersMinor=hasFilteredData?filtered.totalMinor-filteredSelfMinor-filteredMissingMinor:0n;
  const knownRecipientPct=hasFilteredData
    ?dashboardChartPercentage(filtered.totalMinor-filtered.unclassified.recipientMissingMinor,filtered.totalMinor)
    :0;
  const formattedPct=(pct:number)=>new Intl.NumberFormat(bn?'bn-BD':'en-BD',{maximumFractionDigits:2}).format(pct)+'%';
  const formatSnapshotFigure=(minor:bigint)=>isUnavailable||(zeroAsDash&&!hasFilteredData)?'—':money(minor);
  const isBusy=effectiveState.loadState==='loading'||effectiveState.loadState==='pending_identity'||isRefreshing;

  const relationshipStateNotice=():{role:'alert'|'status';text:string}|null=>{
    if(hasData)return null;
    switch(viewState){
      case 'loading':
        return {role:'status',text:tr('Loading relationships…','সম্পর্কের তথ্য লোড হচ্ছে…')};
      case 'pending_identity':
        return {role:'status',text:tr('Verifying account identity before loading payment relationships…','পেমেন্ট সম্পর্কের তথ্য লোড করার আগে অ্যাকাউন্ট যাচাই হচ্ছে…')};
      case 'error':
        return {role:'alert',text:tr('Payment relationships unavailable. Payment records could not be loaded.','পেমেন্ট সম্পর্কের তথ্য পাওয়া যায়নি। পেমেন্ট রেকর্ড লোড হয়নি।')};
      case 'recipient_only':
        return {role:'status',text:tr('No payment relationships initiated by you for this year. Payments received on your behalf are separate and are not included in payer totals.','এই করবর্ষে আপনার শুরু করা কোনো পেমেন্ট সম্পর্ক নেই। আপনার পক্ষে প্রাপ্ত পেমেন্ট পৃথক রাখা হয় এবং পরিশোধকারীর মোটে যুক্ত হয় না।')};
      default:
        return {role:'status',text:tr('No payment relationships yet. Relationships will appear after you make a payment for this assessment year.','এখনও কোনো পেমেন্ট সম্পর্ক নেই। এই করবর্ষে পেমেন্ট করার পর সম্পর্কগুলো এখানে দেখা যাবে।')};
    }
  };
  const rankedEmptyNotice=():{role:'alert'|'status';text:string}=>{
    if(hasData){
      return {role:'status',text:tr('No identifiable third-party beneficiaries in the selected records.',
        'নির্বাচিত রেকর্ডে শনাক্তযোগ্য অন্য কোনো উপকারভোগী নেই।')};
    }
    switch(viewState){
      case 'loading':
        return {role:'status',text:tr('Loading recipients…','প্রাপকের তথ্য লোড হচ্ছে…')};
      case 'pending_identity':
        return {role:'status',text:tr('Verifying account identity before loading recipients…','প্রাপকের তথ্য লোড করার আগে অ্যাকাউন্ট যাচাই হচ্ছে…')};
      case 'error':
        return {role:'alert',text:tr('Payment recipients unavailable. Payment records could not be loaded.','পেমেন্টের প্রাপকের তথ্য পাওয়া যায়নি। পেমেন্ট রেকর্ড লোড হয়নি।')};
      case 'recipient_only':
        return {role:'status',text:tr('No beneficiaries paid by you for this year. Allocations paid on your behalf appear under received payments.','এই করবর্ষে অন্য কারও জন্য আপনার কোনো পেমেন্ট নেই। আপনার পক্ষে পরিশোধিত বরাদ্দ প্রাপ্ত পেমেন্টে দেখানো হয়েছে।')};
      default:
        return {role:'status',text:source==='recorded'&&allowExamples
          ?tr('No identifiable third-party beneficiaries in the selected records.',
            'নির্বাচিত রেকর্ডে শনাক্তযোগ্য অন্য কোনো উপকারভোগী নেই।')
          :tr('No beneficiaries to show. Your highest-paid beneficiaries will appear here.',
            'দেখানোর মতো উপকারভোগী নেই। যাদের জন্য সবচেয়ে বেশি পরিশোধ করেছেন তাঁরা এখানে দেখানো হবে।')};
    }
  };
  const serviceEmptyNotice=():{role:'alert'|'status';text:string}=>{
    switch(viewState){
      case 'loading':
        return {role:'status',text:tr('Loading payment service breakdown…','পেমেন্টের ধরন অনুযায়ী বিবরণ লোড হচ্ছে…')};
      case 'pending_identity':
        return {role:'status',text:tr('Verifying account identity before loading payment services…','পেমেন্টের ধরন লোড করার আগে অ্যাকাউন্ট যাচাই হচ্ছে…')};
      case 'error':
        return {role:'alert',text:tr('Payment service breakdown unavailable. Recorded payments could not be loaded.','পেমেন্টের ধরন অনুযায়ী বিবরণ পাওয়া যায়নি। সংরক্ষিত পেমেন্ট লোড হয়নি।')};
      case 'recipient_only':
        return {role:'status',text:tr('No itemized account payments initiated by you for this year. Payments received on your behalf are kept separate from payer service totals.','এই করবর্ষে আপনার শুরু করা কোনো পৃথক পেমেন্ট বরাদ্দ নেই। আপনার পক্ষে প্রাপ্ত পেমেন্ট পরিশোধকারীর সেবার মোট থেকে পৃথক রাখা হয়।')};
      default:
        return {role:'status',text:source==='recorded'&&allowExamples
          ?tr('No itemized recorded payments for this year. Select Examples to view the sample scenario.',
            'এই করবর্ষের সংরক্ষিত পেমেন্টের পৃথক বরাদ্দ নেই। স্থানীয় নমুনা দেখতে নমুনা বাছুন।')
          :tr('No itemized account payments for this year. Your payment history may contain older records.',
            'এই করবর্ষে অ্যাকাউন্টের পৃথক পেমেন্ট বরাদ্দ নেই। পুরনো রেকর্ড পেমেন্টের ইতিহাসে থাকতে পারে।')};
    }
  };
  const roleEmptyNotice=():{role:'alert'|'status';text:string}=>{
    switch(viewState){
      case 'loading':
        return {role:'status',text:tr('Loading payer allocation breakdown…','পরিশোধকারীর বরাদ্দ বিবরণ লোড হচ্ছে…')};
      case 'pending_identity':
        return {role:'status',text:tr('Verifying account identity before loading payer allocations…','পরিশোধকারীর বরাদ্দ লোড করার আগে অ্যাকাউন্ট যাচাই হচ্ছে…')};
      case 'error':
        return {role:'alert',text:tr('Payer allocation breakdown unavailable. Recorded payments could not be loaded.','পরিশোধকারীর বরাদ্দ বিবরণ পাওয়া যায়নি। সংরক্ষিত পেমেন্ট লোড হয়নি।')};
      case 'recipient_only':
        return {role:'status',text:tr('No payer allocations initiated by you for this year. Received allocations paid on your behalf remain separate.','এই করবর্ষে আপনার শুরু করা পরিশোধকারীর কোনো বরাদ্দ নেই। আপনার পক্ষে প্রাপ্ত বরাদ্দ পৃথকভাবে দেখানো হয়েছে।')};
      default:
        return {role:'status',text:tr('No payer allocations to chart for this year.','এই করবর্ষে দেখানোর মতো পরিশোধকারীর বরাদ্দ নেই।')};
    }
  };
  const relNotice=relationshipStateNotice();
  const rankNotice=rankedEmptyNotice();
  const svcNotice=serviceEmptyNotice();
  const payerRoleNotice=roleEmptyNotice();

  return <section className="taxpay-bento-analytics" aria-labelledby="dashboard-payment-analytics-title"
    data-testid="dashboard-payment-analytics" data-chart-source={source}
    data-analytics-state={viewState}
    data-empty={!hasData&&!allowExamples&&!previewOnlyExamples?'true':undefined}
    aria-busy={isBusy||undefined}>
    <div className="taxpay-bento-analytics__header">
      <div>
        <h2 id="dashboard-payment-analytics-title">{tr('Payment recipients','পেমেন্টের প্রাপক')}</h2>
        <p>{source==='example'
          ?(previewOnlyExamples
            ?tr('Simulated Activity preview — not real payments, Treasury settlements or tax credits.',
              'কার্যক্রমের সিমুলেটেড প্রিভিউ — প্রকৃত পেমেন্ট, ট্রেজারি নিষ্পত্তি বা কর ক্রেডিট নয়।')
            :tr('Local QA scenario only — not saved account payments.',
              'শুধু স্থানীয় পরীক্ষার নমুনা — অ্যাকাউন্টে সংরক্ষিত পেমেন্ট নয়।'))
          :tr('Account-linked allocations for the selected assessment year. Not official tax credits.',
            'নির্বাচিত করবর্ষে অ্যাকাউন্টের বরাদ্দ তথ্য। সরকারি কর ক্রেডিট নয়।')}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {isRefreshing&&viewState!=='loading'&&<span role="status" className="text-sm font-medium text-taxpay-muted">
          {tr('Refreshing payment records…','পেমেন্ট রেকর্ড হালনাগাদ হচ্ছে…')}
        </span>}
        {allowExamples&&!previewOnlyExamples&&<div className="taxpay-bento-analytics__sources" role="group"
          aria-label={tr('Payment data source','পেমেন্ট তথ্যের উৎস')} data-testid="dashboard-chart-source">
          <button type="button" aria-pressed={source==='recorded'} onClick={()=>selectSource('recorded')}>
            {tr('Recorded','সংরক্ষিত')}
          </button>
          <button type="button" aria-pressed={source==='example'} onClick={()=>selectSource('example')}>
            {tr('Examples','নমুনা')}
          </button>
        </div>}
      </div>
    </div>
    {viewState==='error'&&<div role="alert" className="taxpay-bento-analytics__warning flex flex-wrap items-center justify-between gap-2">
      <span>{tr('Recorded payments could not be loaded. No sample figures are shown.',
        'সংরক্ষিত পেমেন্ট লোড হয়নি। কোনো নমুনা পরিমাণ দেখানো হচ্ছে না।')}</span>
      {onRetry&&<UiButton type="button" variant="outline" className="taxpay-bento-analytics__clear !min-h-9 !px-3 !py-1.5 text-sm" data-testid="dashboard-analytics-retry" onClick={onRetry}>
        <RefreshCcw size={15} aria-hidden="true"/>{tr('Retry','আবার চেষ্টা করুন')}
      </UiButton>}
    </div>}
    <div className="taxpay-bento-analytics__cards">
      <section className="taxpay-bento-analytics__card" data-testid="dashboard-beneficiary-breakdown"
        aria-labelledby="dashboard-beneficiary-breakdown-title">
        <div className="taxpay-bento-analytics__card-header">
          <div>
            <h3 id="dashboard-beneficiary-breakdown-title">{tr('Payment relationships','পেমেন্টের সম্পর্ক')}</h3>
            <p>{service==='all'?tr('All payment services','সব ধরনের পেমেন্ট'):SERVICE_LABELS[service][language]}</p>
          </div>
          <strong className="taxpay-bento-analytics__total tabular-nums">{hasFilteredData?money(displayedBeneficiaryTotal):'—'}</strong>
        </div>
      <div className="taxpay-recipient-snapshot" data-testid="dashboard-recipient-snapshot">
        <div className="taxpay-recipient-snapshot__progress">
          <div><strong className="tabular-nums">{isUnavailable?'—':formattedPct(knownRecipientPct)}</strong>
            <span>{tr('with a recorded recipient','প্রাপক নথিভুক্ত আছে')}</span></div>
          <div className="taxpay-recipient-snapshot__bar" role="img" aria-label={tr('Share with a recorded recipient','প্রাপকের তথ্যসহ পেমেন্টের অনুপাত')}>
            <span style={{width:(isUnavailable?0:knownRecipientPct)+'%'}}/>
          </div>
        </div>
        <dl className="taxpay-recipient-snapshot__figures">
          <div><dt>{tr('Other taxpayers','অন্য করদাতা')}</dt><dd className="tabular-nums">{formatSnapshotFigure(filteredOthersMinor)}</dd></div>
          <div><dt>{tr('Not recorded','নথিভুক্ত নয়')}</dt><dd className="tabular-nums">{formatSnapshotFigure(filteredMissingMinor)}</dd></div>
          <div><dt>{tr('For myself','নিজের জন্য')}</dt><dd className="tabular-nums">{formatSnapshotFigure(filteredSelfMinor)}</dd></div>
        </dl>
        {hasFilteredData&&filtered.unclassified.recipientKnownMinor>0n&&
          <p className="taxpay-recipient-snapshot__notice">{tr('Some recipients have no saved relationship yet. Add a relationship for clearer reporting.','কিছু প্রাপকের সংরক্ষিত সম্পর্ক নেই। আরও স্পষ্ট তথ্যের জন্য সম্পর্ক যোগ করুন।')}</p>}
        {relNotice&&<p className="taxpay-bento-analytics__empty" role={relNotice.role}>{relNotice.text}</p>}
      </div>
        <details className="taxpay-recipient-extra" data-testid="dashboard-recipient-advanced">
          <summary>{tr('Relationship filters and details','সম্পর্কের ফিল্টার ও বিস্তারিত')}</summary>
        <div className="taxpay-bento-analytics__view-switch" role="group"
          aria-label={tr('Beneficiary chart view','উপকারভোগীর চার্টের ধরন')} data-testid="dashboard-beneficiary-view">
          <button type="button" aria-pressed={beneficiaryView==='relationships'} onClick={()=>{setBeneficiaryView('relationships');setTag(null);}}>
            {tr('Relationships','সম্পর্ক')}
          </button>
          <button type="button" aria-pressed={beneficiaryView==='tags'} onClick={()=>{setBeneficiaryView('tags');setTag(null);}}>
            {tr('Tags','ট্যাগ')}
          </button>
          <button type="button" aria-pressed={beneficiaryView==='top'} onClick={()=>setBeneficiaryView('top')}>
            {tr('Top 5','শীর্ষ ৫')}
          </button>
        </div>
        {(service!=='all'||tag!==null)&&<UiButton type="button" variant="outline" className="taxpay-bento-analytics__clear !min-h-9 !px-3 !py-1.5 text-sm"
          onClick={()=>{setService('all');setTag(null);}}
          data-testid="dashboard-reset-filters">
          {tr('Reset chart filters','চার্ট ফিল্টার মুছুন')}
        </UiButton>}
        {hasFilteredData&&beneficiaryView==='top'&&<label className="taxpay-bento-analytics__relation-filter">
          <span>{tr('Relationship','সম্পর্ক')}</span>
          <UiSelect aria-label={tr('Filter top beneficiaries by relationship','সম্পর্ক অনুযায়ী শীর্ষ উপকারভোগী ফিল্টার')}
            className="!w-auto text-sm"
            value={tag??'all'} onChange={event=>setTag(event.target.value==='all'?null:event.target.value as DashboardChartTag)}>
            <option value="all">{tr('All relationships','সব সম্পর্ক')}</option>
            {DASHBOARD_TAG_KEYS.map(key=><option key={key} value={key}>{TAG_LABELS[key][language]}</option>)}
          </UiSelect>
        </label>}
        {hasFilteredData&&beneficiaryView==='relationships'?<>
          {onlyUnclassified&&<p className="taxpay-bento-analytics__unclassified-intro" role="status">
            {tr('No saved relationships match these payments. Review the unmatched amounts below.',
              'এই পেমেন্টগুলোর সঙ্গে সংরক্ষিত কোনো সম্পর্ক মেলেনি। নিচে শ্রেণিবিহীন পরিমাণ দেখুন।')}
          </p>}
          {!onlyUnclassified&&<div className="taxpay-bento-analytics__segments" role="img"
            aria-label={tr('Beneficiary spending proportions','উপকারভোগী অনুযায়ী ব্যয়ের অনুপাত')}>
            {filtered.byTag.filter(item=>item.amountMinor>0n).map(item=>
              <span key={item.key} className={'taxpay-bento-analytics__segment taxpay-bento-analytics__segment--'+item.key}
                style={{width:dashboardChartPercentage(item.amountMinor,filtered.totalMinor)+'%'}}/>)}
          </div>}
          <div className="taxpay-bento-analytics__tags" role="group"
            aria-label={tr('Select beneficiary category','উপকারভোগীর শ্রেণি নির্বাচন')}>
            {filtered.byTag.filter(item=>item.amountMinor>0n).map(item=>
              <button type="button" key={item.key} data-tag={item.key}
                aria-pressed={tag===item.key} onClick={()=>setTag(current=>current===item.key?null:item.key)}>
                <span className={'taxpay-bento-analytics__dot taxpay-bento-analytics__dot--'+item.key} aria-hidden="true"/>
                <span className="taxpay-bento-analytics__tag-label">{TAG_LABELS[item.key][language]}</span>
                <strong className="tabular-nums">{money(item.amountMinor)}</strong>
              </button>)}
          </div>
          {selectedTag&&selectedTag.amountMinor>0n&&<div className="taxpay-bento-analytics__selection"
            role="status" data-testid="dashboard-selected-tag">
            <span>{TAG_LABELS[selectedTag.key][language]} · {selectedTag.paymentCount} {selectedTag.paymentCount===1?tr('payment','টি পেমেন্ট'):tr('payments','টি পেমেন্ট')}</span>
            <strong>{money(selectedTag.amountMinor)}</strong>
          </div>}
          {filtered.byTag.some(item=>item.key==='unassigned'&&item.amountMinor>0n)&&
            <div className="taxpay-bento-analytics__unclassified-details" role="status" data-testid="dashboard-unclassified-recovery">
              <p>{tr('Why some spending is unclassified','কিছু ব্যয় শ্রেণিবিহীন কেন')}</p>
              <dl>
                {filtered.unclassified.recipientKnownMinor>0n&&<div>
                  <dt>{new Intl.NumberFormat(bn?'bn-BD':'en-BD').format(filtered.unclassified.untaggedRecipientCount)} {filtered.unclassified.untaggedRecipientCount===1?tr('recipient without a matching saved relationship','জন প্রাপকের সংরক্ষিত সম্পর্ক মেলেনি'):tr('recipients without a matching saved relationship','জন প্রাপকের সংরক্ষিত সম্পর্ক মেলেনি')}</dt>
                  <dd className="tabular-nums">{money(filtered.unclassified.recipientKnownMinor)}</dd>
                </div>}
                {filtered.unclassified.recipientMissingMinor>0n&&<div>
                  <dt>{new Intl.NumberFormat(bn?'bn-BD':'en-BD').format(filtered.unclassified.missingRecipientPaymentCount)} {filtered.unclassified.missingRecipientPaymentCount===1?tr('payment without a recorded recipient','টি পেমেন্টে প্রাপকের তথ্য নেই'):tr('payments without a recorded recipient','টি পেমেন্টে প্রাপকের তথ্য নেই')}</dt>
                  <dd className="tabular-nums">{money(filtered.unclassified.recipientMissingMinor)}</dd>
                </div>}
              </dl>
              {filtered.unclassified.recipientKnownMinor>0n&&onManageBeneficiaries&&
                <UiButton type="button" variant="quiet" className="taxpay-bento-analytics__link !min-h-0 !p-0 text-sm" onClick={onManageBeneficiaries}>
                  {tr('Manage beneficiary tags','উপকারভোগীর ট্যাগ পরিচালনা')}
                </UiButton>}
            </div>}
        </>:null}
        {hasFilteredData&&beneficiaryView==='tags'&&
          <div className="taxpay-bento-analytics__bars" role="group" aria-label={tr('Saved beneficiary tag allocations','সংরক্ষিত উপকারভোগী ট্যাগের বরাদ্দ')}
            data-testid="dashboard-beneficiary-tags-chart">
            {[...filtered.byTag].filter(item=>item.amountMinor>0n).sort((a,b)=>a.amountMinor>b.amountMinor?-1:a.amountMinor<b.amountMinor?1:0).map(item=>
              <button type="button" key={item.key} className="taxpay-bento-analytics__bar-item"
                aria-pressed={tag===item.key} onClick={()=>setTag(current=>current===item.key?null:item.key)}>
                <span className="taxpay-bento-analytics__bar-top">
                  <span>{TAG_LABELS[item.key][language]}</span><strong className="tabular-nums">{money(item.amountMinor)}</strong>
                </span>
                <span className="taxpay-bento-analytics__bar-track" aria-hidden="true">
                  <span style={{width:dashboardChartPercentage(item.amountMinor,filtered.totalMinor)+'%'}}/>
                </span>
              </button>)}
          </div>}
        {hasFilteredData&&beneficiaryView==='top'&&<>
          {topBeneficiaries.length?<div className="taxpay-bento-analytics__top-list" role="group"
            aria-label={tr('Top five beneficiaries by payment amount','অর্থের পরিমাণ অনুযায়ী শীর্ষ পাঁচ উপকারভোগী')}
            data-testid="dashboard-top-beneficiaries">
            {topBeneficiaries.map((person,index)=>{
              const personName=person.tin===ownerTin?tr('My tax','নিজের কর')
                :person.name??tr('Recipient','প্রাপক')+' '+maskedTin(person.tin);
              const target=person.saved&&person.tin!==ownerTin&&onOpenBeneficiary
                ?()=>onOpenBeneficiary(person.tin)
                :()=>onOpenHistory(tag??undefined,service,person.tin);
              return <button key={person.tin} type="button" className="taxpay-bento-analytics__top-item"
                data-rank={index+1} data-recipient-saved={person.saved?'true':'false'}
                onClick={target}
                aria-label={personName+': '+money(person.amountMinor)+', '+person.paymentCount+' '+(person.paymentCount===1?tr('payment','টি পেমেন্ট'):tr('payments','টি পেমেন্ট'))}
                title={tr('Open beneficiary payments','উপকারভোগীর পেমেন্ট দেখুন')}>
                <span className="taxpay-bento-analytics__top-heading">
                  <span className="taxpay-bento-analytics__top-name">{index+1}. {personName}</span>
                  <strong className="tabular-nums">{money(person.amountMinor)}</strong>
                </span>
                <span className="taxpay-bento-analytics__top-meta">{TAG_LABELS[person.tag][language]}
                  {' · '}{new Intl.NumberFormat(bn?'bn-BD':'en-BD').format(person.paymentCount)}
                  {' '}{person.paymentCount===1?tr('payment','টি পেমেন্ট'):tr('payments','টি পেমেন্ট')}
                </span>
                <span className="taxpay-bento-analytics__bar-track" aria-hidden="true">
                  <span style={{width:dashboardChartPercentage(person.amountMinor,topMax)+'%'}}/>
                </span>
              </button>;
            })}
          </div>:<p role="status" className="taxpay-bento-analytics__empty">
            {tr('No identified beneficiaries match this selection. Payments with no recipient cannot appear in the ranking.',
              'এই বাছাইয়ে শনাক্তকৃত উপকারভোগী নেই। প্রাপকবিহীন পেমেন্ট তালিকায় দেখানো যায় না।')}
          </p>}
          {filtered.unclassified.recipientMissingMinor>0n&&<p className="taxpay-bento-analytics__footnote" data-testid="dashboard-unranked-amount">
            {tr('Excluded from ranking: payments without a recorded recipient','তালিকার বাইরে: প্রাপকবিহীন পেমেন্ট')}
            {' · '}{money(filtered.unclassified.recipientMissingMinor)}
          </p>}
          {onManageBeneficiaries&&<UiButton type="button" variant="quiet" className="taxpay-bento-analytics__link !min-h-0 !p-0 text-sm"
            onClick={onManageBeneficiaries}>{tr('View all saved beneficiaries','সংরক্ষিত সব উপকারভোগী দেখুন')}
            <ArrowRight size={16} aria-hidden="true"/>
          </UiButton>}
        </>}
        {hasFilteredData&&<UiButton type="button" variant="quiet" className="taxpay-bento-analytics__link !min-h-0 !p-0 text-sm"
          onClick={()=>onOpenHistory(tag??undefined,service)}>
          {tr('View payment records','পেমেন্টের রেকর্ড দেখুন')}
          <ArrowRight size={16} aria-hidden="true"/>
        </UiButton>}
        {!hasFilteredData&&<p role={isUnavailable&&viewState==='error'?'alert':'status'} className="taxpay-bento-analytics__empty">
          {viewState==='error'
            ?tr('Beneficiary allocations are unavailable until payment records load.','পেমেন্ট রেকর্ড লোড না হওয়া পর্যন্ত উপকারভোগীর বরাদ্দ পাওয়া যাচ্ছে না।')
            :viewState==='loading'||viewState==='pending_identity'
              ?tr('Loading beneficiary allocations…','উপকারভোগীর বরাদ্দ লোড হচ্ছে…')
              :tr('No beneficiary allocations for this selection.','এই বাছাইয়ের জন্য কোনো উপকারভোগী বরাদ্দ নেই।')}
        </p>}
        </details>
      </section>

      <section className="taxpay-bento-analytics__card taxpay-bento-analytics__card--ranking"
        data-testid="dashboard-ranked-beneficiaries" aria-labelledby="dashboard-ranked-beneficiaries-title">
        <div className="taxpay-bento-analytics__card-header">
          <div><h3 id="dashboard-ranked-beneficiaries-title">{tr('Top beneficiaries','শীর্ষ উপকারভোগী')}</h3>
            <p>{tr('Highest amounts I paid for others','অন্যদের জন্য আমার সর্বোচ্চ পরিশোধ')}</p></div>
        </div>
        {rankedPeople.length?<div className="taxpay-bento-analytics__top-list" role="group"
          aria-label={tr('Top five beneficiaries','শীর্ষ পাঁচ উপকারভোগী')}>
          {rankedPeople.map((person,index)=>{
            const personName=person.name??tr('Recipient','প্রাপক')+' '+maskedTin(person.tin);
            const target=person.saved&&onOpenBeneficiary
              ?()=>onOpenBeneficiary(person.tin)
              :()=>onOpenHistory(undefined,service,person.tin);
            return <button key={person.tin} type="button" className="taxpay-bento-analytics__top-item"
              onClick={target} title={tr('Open beneficiary payment history','উপকারভোগীর পেমেন্ট ইতিহাস দেখুন')}
              aria-label={personName+': '+money(person.amountMinor)}>
              <span className="taxpay-bento-analytics__top-heading">
                <span className="taxpay-bento-analytics__top-name">{index+1}. {personName}</span>
                <strong className="tabular-nums">{money(person.amountMinor)}</strong>
              </span>
              <span className="taxpay-bento-analytics__top-meta">
                {TAG_LABELS[person.tag][language]} · {new Intl.NumberFormat(bn?'bn-BD':'en-BD').format(person.paymentCount)} {person.paymentCount===1?tr('payment','টি পেমেন্ট'):tr('payments','টি পেমেন্ট')}
              </span>
              <span className="taxpay-bento-analytics__bar-track" aria-hidden="true">
                <span style={{width:dashboardChartPercentage(person.amountMinor,rankedMax)+'%'}}/>
              </span>
            </button>;
          })}
        </div>:<p className="taxpay-bento-analytics__empty" role={rankNotice.role}>
          {rankNotice.text}
        </p>}
        {hasFilteredData&&filtered.unclassified.recipientMissingMinor>0n&&<p className="taxpay-bento-analytics__footnote">
          {tr('Unranked payments without a recorded recipient','নথিভুক্ত প্রাপক না থাকায় তালিকার বাইরে')}
          {' · '}{money(filtered.unclassified.recipientMissingMinor)}
        </p>}
        {onManageBeneficiaries&&<UiButton type="button" variant="quiet" className="taxpay-bento-analytics__link !min-h-0 !p-0 text-sm"
          onClick={onManageBeneficiaries}>{tr('View all beneficiaries','সব উপকারভোগী দেখুন')}
          <ArrowRight size={16} aria-hidden="true"/></UiButton>}
      </section>
      <div className="taxpay-payment-extra" data-testid="dashboard-payment-extra">
        <div className="taxpay-payment-extra__cards">
      <section className="taxpay-bento-analytics__card" data-testid="dashboard-service-breakdown"
        aria-labelledby="dashboard-service-breakdown-title">
        <div className="taxpay-bento-analytics__card-header">
          <div>
            <h3 id="dashboard-service-breakdown-title">{tr('By payment service','পেমেন্টের ধরন অনুযায়ী')}</h3>
            <p>{tr('Select a service to filter beneficiary spending','উপকারভোগীর ব্যয় ফিল্টার করতে ধরন বাছুন')}</p>
          </div>
          <strong className="taxpay-bento-analytics__total tabular-nums">{hasData?money(all.totalMinor):'—'}</strong>
        </div>
        {hasData?<div className="taxpay-bento-analytics__bars" role="group"
          aria-label={tr('Select payment service','পেমেন্টের ধরন নির্বাচন')}>
          {[...all.byService].filter(item=>item.amountMinor>0n).sort((a,b)=>a.amountMinor>b.amountMinor?-1:a.amountMinor<b.amountMinor?1:a.key.localeCompare(b.key)).map(item=>{
            const value=dashboardChartPercentage(item.amountMinor,all.totalMinor);
            const label=SERVICE_LABELS[item.key][language];
            return <button key={item.key} type="button" data-service={item.key}
              className="taxpay-bento-analytics__bar-item"
              aria-pressed={service===item.key}
              title={label+': '+money(item.amountMinor)}
              onClick={()=>{setService(current=>current===item.key?'all':item.key);setTag(null);}}
              aria-label={label+': '+money(item.amountMinor)+', '+item.paymentCount+' '+(item.paymentCount===1?tr('payment','টি পেমেন্ট'):tr('payments','টি পেমেন্ট'))}>
              <span className="taxpay-bento-analytics__bar-top">
                <span>{label}</span><strong className="tabular-nums">{money(item.amountMinor)}</strong>
              </span>
              <span className="taxpay-bento-analytics__bar-track" aria-hidden="true">
                <span style={{width:value+'%'}}/>
              </span>
            </button>;
          })}
          {service!=='all'&&<UiButton type="button" variant="outline" className="taxpay-bento-analytics__clear !min-h-9 !px-3 !py-1.5 text-sm"
            onClick={()=>{setService('all');setTag(null);}}>
            {tr('Show all payment services','সব পেমেন্টের ধরন দেখুন')}
          </UiButton>}
        </div>:<p role={svcNotice.role} className="taxpay-bento-analytics__empty">{svcNotice.text}</p>}
        {!isUnavailable&&source==='recorded'&&all.omittedRecords>0&&
          <p className="taxpay-bento-analytics__footnote" role="status">
            {tr('Some historical records lack itemized allocations and are excluded from these totals.',
              'কিছু পুরনো রেকর্ডে পৃথক বরাদ্দ নেই; এগুলো এই মোট হিসাব থেকে বাদ রাখা হয়েছে।')}
          </p>}
      </section>

      <section className="taxpay-bento-analytics__card taxpay-bento-analytics__card--roles"
        data-testid="dashboard-role-breakdown" aria-labelledby="dashboard-role-breakdown-title">
        <div className="taxpay-bento-analytics__card-header">
          <div><h3 id="dashboard-role-breakdown-title">{tr('Payment relationships','পেমেন্টের সম্পর্ক')}</h3>
            <p>{tr('Who received the payments I initiated?','আমার শুরু করা পেমেন্ট কার নামে হয়েছে?')}</p></div>
        </div>
        {hasData?<div className="taxpay-bento-analytics__role-layout">
          <svg viewBox="0 0 160 160" role="img" className="taxpay-bento-analytics__role-donut"
            aria-label={tr('My tax','নিজের কর')+': '+money(selfMinor)+', '+tr('Paid for others','অন্যদের জন্য পরিশোধ')+': '+money(forOthersMinor)+', '+tr('Recipient not recorded','প্রাপক নথিভুক্ত নয়')+': '+money(unknownRecipientMinor)}>
            <circle cx="80" cy="80" r="55" fill="none" stroke="var(--citizen-border)" strokeWidth="19"/>
            <circle cx="80" cy="80" r="55" fill="none" stroke="var(--citizen-primary-hover)" strokeWidth="19"
              pathLength="100" strokeDasharray={rolePercent(selfMinor)+' 100'} transform="rotate(-90 80 80)"/>
            <circle cx="80" cy="80" r="55" fill="none" stroke="var(--citizen-primary)" strokeWidth="19"
              pathLength="100" strokeDasharray={rolePercent(forOthersMinor)+' 100'}
              strokeDashoffset={-rolePercent(selfMinor)} transform="rotate(-90 80 80)"/>
            <circle cx="80" cy="80" r="55" fill="none" stroke="var(--citizen-muted)" strokeWidth="19"
              pathLength="100" strokeDasharray={rolePercent(unknownRecipientMinor)+' 100'}
              strokeDashoffset={-(rolePercent(selfMinor)+rolePercent(forOthersMinor))} transform="rotate(-90 80 80)"/>
            <text x="80" y="76" fontSize="13.5" textAnchor="middle" fill="currentColor" fontWeight="600">{tr('Paid by me','আমার পেমেন্ট')}</text>
            <text x="80" y="95" fontSize="13.5" textAnchor="middle" fill="currentColor" fontWeight="500">{new Intl.NumberFormat(bn?'bn-BD':'en-BD').format(all.paymentCount)}</text>
          </svg>
          <dl className="taxpay-bento-analytics__role-legend">
            {([
              {en:'For myself',bn:'নিজের জন্য',minor:selfMinor,color:'var(--citizen-primary-hover)'},
              {en:'For other taxpayers',bn:'অন্য করদাতাদের জন্য',minor:forOthersMinor,color:'var(--citizen-primary)'},
              {en:'Recipient not recorded',bn:'প্রাপক নথিভুক্ত নয়',minor:unknownRecipientMinor,color:'var(--citizen-muted)'}
            ] as const).map(row=><div key={row.en}>
              <dt><span style={{background:row.color}} aria-hidden="true"/>{tr(row.en,row.bn)}</dt>
              <dd className="tabular-nums">{money(row.minor)}</dd>
            </div>)}
          </dl>
        </div>:<p className="taxpay-bento-analytics__empty" role={payerRoleNotice.role}>
          {payerRoleNotice.text}
        </p>}
        <p className="taxpay-bento-analytics__footnote">
          {tr('Payments received from other people are separate from my spending. View Activity for received payments.',
            'অন্যদের কাছ থেকে প্রাপ্ত পেমেন্ট আমার ব্যয় থেকে পৃথক। প্রাপ্ত পেমেন্ট কার্যক্রমে দেখুন।')}
        </p>
        <UiButton type="button" variant="quiet" className="taxpay-bento-analytics__link !min-h-0 !p-0 text-sm" onClick={()=>onOpenHistory(undefined,'all')}>
          {tr('View payment history','পেমেন্টের ইতিহাস দেখুন')}<ArrowRight size={16} aria-hidden="true"/>
        </UiButton>
      </section>

        </div>
      </div>
    </div>
  </section>;
};
