import React,{useEffect,useRef,useState} from 'react';
import {AccountCenter} from './AccountCenter';
import {PreviewCorrectionNotifications} from './PreviewCorrectionNotifications';
import { SessionPaymentNotifications } from './SessionPaymentNotifications';
import {getStoryNotices,getStorySessionPayments} from '../../services/simulatedPaymentStory';
import {formatSimulatedAmount,getDemoStoryPaymentHistory} from '../../services/simulatedPaymentsApi';
import {reconcileDemoSimulationActivity,type DemoSimulationActivity} from '../../services/demoSimulationActivity';
import {reconcileStoryPaymentNotices,type VerifiedStoryPaymentNotice} from '../../services/storyNotificationReconciliation';
import {reconcilePrivateSimulationNotices,type VerifiedPrivateSimulationNotice} from '../../services/privateSimulationNotices';
import { TaxpayerPageHeading, TaxpayerPageShell } from '../layout/TaxpayerPageStructure';
import {TaxPayActiveFilterChips,TaxPayDataGrid,TaxPayOfficeRegisterFilters,TaxPayOfficeRegisterFooter,TaxPayOfficeRegisterToolbar,TaxPayTableState} from '../ui/TaxPayDataTable';
import {countActiveTableFilters,downloadTableCsv} from '../../utils/unifiedTableHelpers';
import {tableStatusBadgeClass} from '../../services/tableStatusGroup';
import {useTaxState} from '../../services/taxState';
import {useAccountIdentity} from '../../services/accountIdentity';
import {getBoundSimulationUser,getPrivateSimulationHistory,getPrivateSimulationNotices,setPrivateSimulationNoticeRead,type SimulationNotice,type SimulationUser} from '../../services/simulatedPaymentsApi';
import {isCurrentNoticeOwner,type NoticeOwnerIdentity} from '../../services/notificationAccountGuard';
import {TaxPayModal} from '../ui/TaxPayModal';
import {UiButton,UiSelect} from '../ui/Controls';
import {PaymentLifecycleDetails,type PaymentLifecycleRecord} from './EventBasedTaxLedger';
import {simulationCategoryLabels,type SimulationTransaction} from '../../contracts/paymentSimulationContract';
import {formatUiDateOnly,formatUiDateTime} from '../../utils/timeFormat';

/** In-app notifications backed by the SAME SQL event rows as the officer ledger. */
export const NotificationsView:React.FC=()=>{
  const {previewAccount,language,navigate}=useTaxState();
  const {user:authenticatedUser,loading:authLoading}=useAccountIdentity();
  const [boundId,setBoundId]=useState<SimulationUser|null>(null);
  const [boundOwnerUid,setBoundOwnerUid]=useState<string|null>(null);
  const [,setBindingError]=useState('');
  const [bindingReady,setBindingReady]=useState(false);
  const [busyNotice,setBusyNotice]=useState<number|null>(null);
  const privateMode=Boolean(authenticatedUser);
  // Do not render the previous account's bound profile during an Auth switch.
  const id=(privateMode&&authenticatedUser&&boundOwnerUid===authenticatedUser.id?boundId:undefined) as SimulationUser|undefined;
  // A delayed SQL acknowledgment must be scoped to the Auth UID and profile
  // that started it. Refresh this ref during render, before passive effects.
  const currentNoticeIdentity=useRef<NoticeOwnerIdentity>({authUid:authenticatedUser?.id??null,profileId:id??null});
  currentNoticeIdentity.current={authUid:authenticatedUser?.id??null,profileId:id??null};
  const [notices,setNotices]=useState<VerifiedPrivateSimulationNotice[]>([]);
  const [noticeOwner,setNoticeOwner]=useState<SimulationUser|null>(null);
  const [privatePaymentRows,setPrivatePaymentRows]=useState<{
    owner:SimulationUser; payer:SimulationTransaction[]; beneficiary:SimulationTransaction[];
  }|null>(null);
  const [selectedPayment,setSelectedPayment]=useState<PaymentLifecycleRecord|null>(null);
  const [guestNotices,setGuestNotices]=useState<VerifiedStoryPaymentNotice[]>([]);
  const [guestError,setGuestError]=useState('');
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(true);
  // Bind each preview response to the precise account that requested it.
  // Do not render the previous account's notices or amounts while the next
  // account is loading; effects run after render and cannot clear them in time.
  const [previewPaymentResult,setPreviewPaymentResult]=useState<{
    owner:string;events:DemoSimulationActivity[];error:string;
  }|null>(null);
  const previewPaymentEvents=previewAccount && previewPaymentResult?.owner===previewAccount.id
    ?previewPaymentResult.events:[];
  const previewPaymentError=previewAccount && previewPaymentResult?.owner===previewAccount.id
    ?previewPaymentResult.error:'';
  const [paymentSearch,setPaymentSearch]=useState('');
  const [paymentPerspectiveFilter,setPaymentPerspectiveFilter]=useState<'all'|'payer'|'beneficiary'>('all');
  const [paymentFiltersOpen,setPaymentFiltersOpen]=useState(false);
  const bn=language==='bn';
  const label=(en:string,bangla:string)=>bn?bangla:en;
  const noticeTitle=(code:string)=>({
    SIM_OFFICER_MAKER_ACKNOWLEDGED:label('Officer Maker acknowledged','মেকার অনুরোধ গ্রহণ করেছেন'),
    SIM_OFFICER_REVIEWER_VERIFIED:label('Officer Reviewer verified','রিভিউয়ার যাচাই করেছেন'),
    SIM_OFFICER_APPROVER_CLOSED:label('Officer Approver closed the review','অনুমোদনকারী পর্যালোচনা শেষ করেছেন')
  } as Record<string,string>)[code]??label('Payment record added','পেমেন্ট রেকর্ড যোগ হয়েছে');
  useEffect(()=>{
    if(!previewAccount){setPreviewPaymentResult(null);return;}
    let active=true;
    const owner=previewAccount.id;
    const refresh=async()=>{
      try{
        const [payerRows,beneficiaryRows]=await Promise.all([
          getDemoStoryPaymentHistory(owner,'payer'),
          getDemoStoryPaymentHistory(owner,'beneficiary'),
        ]);
        const records=reconcileDemoSimulationActivity(owner,payerRows,beneficiaryRows);
        if(active)setPreviewPaymentResult({owner,events:records,error:''});
      }catch(e){if(active)setPreviewPaymentResult({
        owner,events:[],error:e instanceof Error?e.message:label('Payment updates unavailable','পেমেন্টের হালনাগাদ পাওয়া যাচ্ছে না'),
      });}
    };
    void refresh();const timer=window.setInterval(()=>void refresh(),7000);
    const onRefresh=()=>{void refresh();};
    window.addEventListener('taxpay:story-payments-recovered',onRefresh);
    window.addEventListener('taxpay:received-notices-changed',onRefresh);
    window.addEventListener('taxpay:preview-corrections-changed',onRefresh);
    window.addEventListener('taxpay:correction-notices-changed',onRefresh);
    return()=>{
      active=false;window.clearInterval(timer);
      window.removeEventListener('taxpay:story-payments-recovered',onRefresh);
      window.removeEventListener('taxpay:received-notices-changed',onRefresh);
      window.removeEventListener('taxpay:preview-corrections-changed',onRefresh);
      window.removeEventListener('taxpay:correction-notices-changed',onRefresh);
    };
  },[previewAccount?.id]);
  useEffect(()=>{
    if(authenticatedUser||previewAccount){setGuestNotices([]);setGuestError('');return;}
    let active=true;
    const refresh=async()=>{
      try{
        const [events,payments]=await Promise.all([getStoryNotices(),getStorySessionPayments()]);
        const verified=reconcileStoryPaymentNotices(events,payments);
        if(active){setGuestNotices(verified);setGuestError('');}
      }
      catch{if(active){setGuestNotices([]);setGuestError(language==='bn'?'বিজ্ঞপ্তির পরিমাণ যাচাই করা যায়নি।':'Could not verify the amount for these notifications.');}}
    };
    void refresh();
    const timer=window.setInterval(()=>void refresh(),7000);
    const onRefresh=()=>{void refresh();};
    window.addEventListener('taxpay:story-payments-recovered',onRefresh);
    window.addEventListener('taxpay:received-notices-changed',onRefresh);
    return()=>{
      active=false;window.clearInterval(timer);
      window.removeEventListener('taxpay:story-payments-recovered',onRefresh);
      window.removeEventListener('taxpay:received-notices-changed',onRefresh);
    };
  },[authenticatedUser?.id,previewAccount?.id,language]);
  useEffect(()=>{
    // Retire any previous-account action or detail view immediately.
    setBusyNotice(null);setSelectedPayment(null);
    if(!authenticatedUser){setBoundId(null);setBoundOwnerUid(null);setBindingError('');setBindingReady(false);return;}
    let active=true;setBoundId(null);setBoundOwnerUid(null);setBindingError('');setBindingReady(false);
    getBoundSimulationUser().then(profile=>{if(active){setBoundId(profile);setBoundOwnerUid(authenticatedUser.id);setBindingReady(true);}})
      .catch(e=>{if(active){setBindingError(e instanceof Error?e.message:label('Profile assignment unavailable','প্রোফাইল নির্ধারণ পাওয়া যায়নি'));setBindingReady(true);}});
    return()=>{active=false;};
  },[authenticatedUser?.id]);
  useEffect(()=>{
    let active=true;
    setNotices([]);setNoticeOwner(null);setPrivatePaymentRows(null);setSelectedPayment(null);setBusyNotice(null);setError('');
    if(!id||!privateMode){setLoading(false);return()=>{active=false;};}
    setLoading(true);
    const read=async()=>{
      try{
        const [data,payerRows,beneficiaryRows]=await Promise.all([
          getPrivateSimulationNotices(),getPrivateSimulationHistory('payer'),getPrivateSimulationHistory('beneficiary'),
        ]);
        const verified=reconcilePrivateSimulationNotices(id,data,payerRows,beneficiaryRows);
        if(active){setNotices(verified);setNoticeOwner(id);setPrivatePaymentRows({owner:id,payer:payerRows,beneficiary:beneficiaryRows});setLoading(false);setError('');}
      }catch(e){if(active){setNoticeOwner(id);setPrivatePaymentRows({owner:id,payer:[],beneficiary:[]});setError(e instanceof Error?e.message:label('Unable to load notifications','বিজ্ঞপ্তি লোড করা যায়নি'));setLoading(false);}}
    };
    void read();const timer=window.setInterval(()=>void read(),7000);
    const onRefresh=()=>{void read();};
    window.addEventListener('taxpay:story-payments-recovered',onRefresh);
    window.addEventListener('taxpay:received-notices-changed',onRefresh);
    window.addEventListener('taxpay:preview-corrections-changed',onRefresh);
    window.addEventListener('taxpay:correction-notices-changed',onRefresh);
    return()=>{
      active=false;window.clearInterval(timer);
      window.removeEventListener('taxpay:story-payments-recovered',onRefresh);
      window.removeEventListener('taxpay:received-notices-changed',onRefresh);
      window.removeEventListener('taxpay:preview-corrections-changed',onRefresh);
      window.removeEventListener('taxpay:correction-notices-changed',onRefresh);
    };
  },[id,privateMode]);
  const privateNotices=noticeOwner===id?notices:[];
  const openRelatedPayment=(notice:VerifiedPrivateSimulationNotice)=>{
    setError('');
    const rows=privatePaymentRows?.owner===id?privatePaymentRows:null;
    const source=notice.perspective==='payer'?rows?.payer:notice.perspective==='beneficiary'?rows?.beneficiary:undefined;
    const transaction=source?.find(row=>row.transactionId===notice.transactionId&&row.simulationOnly===true&&row.state==='SIMULATED');
    if(!id||noticeOwner!==id||!transaction||notice.amountMinor===null||!notice.perspective){
      setError(label('The related payment details could not be verified.','সংশ্লিষ্ট পেমেন্টের তথ্য যাচাই করা যায়নি।'));return;
    }
    const allocations=notice.perspective==='beneficiary'
      ?transaction.allocations.filter(line=>line.beneficiary===id)
      :transaction.allocations;
    let allocatedMinor=0;
    for(const allocation of allocations){
      if(!Number.isSafeInteger(allocation.amountMinor)||allocation.amountMinor<=0||
        !Number.isSafeInteger(allocatedMinor+allocation.amountMinor)){
        setError(label('The related payment details could not be verified.','সংশ্লিষ্ট পেমেন্টের তথ্য যাচাই করা যায়নি।'));return;
      }
      allocatedMinor+=allocation.amountMinor;
    }
    if(!allocations.length||allocatedMinor!==notice.amountMinor||
      (notice.perspective==='payer'&&allocatedMinor!==transaction.totalMinor)){
      setError(label('The related payment details could not be verified.','সংশ্লিষ্ট পেমেন্টের তথ্য যাচাই করা যায়নি।'));return;
    }
    const years=[...new Set(allocations.map(line=>line.assessmentYear))];
    const paymentTypes=[...new Set(allocations.map(line=>simulationCategoryLabels[line.category][bn?'bn':'en']))];
    setSelectedPayment({
      reference:transaction.id,transactionId:transaction.transactionId,payerName:transaction.payer,
      taxpayerName:notice.perspective==='beneficiary'?id:allocations.length===1?allocations[0].beneficiary:undefined,
      assessmentYear:years.join(', '),paymentType:paymentTypes.join(', '),amountMinor:notice.amountMinor,
      createdAt:transaction.createdAt,status:transaction.state,
      financialReceiptStatus:label('Not verified','যাচাই হয়নি'),taxCreditStatus:label('Not verified','যাচাই হয়নি'),
      source:'TaxPay SQL',events:[{id:'notice-'+notice.id,title:noticeTitle(notice.messageCode),
        occurredAt:notice.createdAt,source:'TaxPay SQL'}],
      allocations:allocations.map(line=>({id:line.id,title:line.beneficiary+' · '+simulationCategoryLabels[line.category][bn?'bn':'en'],
        assessmentYear:line.assessmentYear,amountMinor:line.amountMinor}))
    });
  };
  const markRead=async (notice:SimulationNotice)=>{
    const requestOwner:NoticeOwnerIdentity={authUid:authenticatedUser?.id??null,profileId:id??null};
    if(!privateMode||boundOwnerUid!==requestOwner.authUid||noticeOwner!==id||
      !isCurrentNoticeOwner(requestOwner,currentNoticeIdentity.current)||busyNotice!==null)return;
    setBusyNotice(notice.id);setError('');
    try{
      const confirmed=await setPrivateSimulationNoticeRead(notice.id,!notice.isRead);
      if(!isCurrentNoticeOwner(requestOwner,currentNoticeIdentity.current))return;
      if(confirmed.id!==notice.id||confirmed.isRead===notice.isRead)throw Error('Notification read-back mismatch');
      const [after,payerRows,beneficiaryRows]=await Promise.all([
        getPrivateSimulationNotices(),getPrivateSimulationHistory('payer'),getPrivateSimulationHistory('beneficiary'),
      ]);
      if(!isCurrentNoticeOwner(requestOwner,currentNoticeIdentity.current))return;
      if(!after.some(n=>n.id===notice.id&&n.isRead===confirmed.isRead))throw Error('SQL notification read-back failed');
      setNotices(reconcilePrivateSimulationNotices(id!,after,payerRows,beneficiaryRows));
    }catch(e){
      if(isCurrentNoticeOwner(requestOwner,currentNoticeIdentity.current))
        setError(e instanceof Error?e.message:'Notification update failed');
    }finally{
      if(isCurrentNoticeOwner(requestOwner,currentNoticeIdentity.current))setBusyNotice(null);
    }
  };
  if(authLoading)return <TaxpayerPageShell className="mx-auto max-w-7xl space-y-4 pb-12" lang={language}><TaxpayerPageHeading title={label('Notifications','বিজ্ঞপ্তি')}/><section className="taxpay-office-register-frame rounded-2xl border border-taxpay-border bg-white"><TaxPayTableState>{label('Checking account…','অ্যাকাউন্ট যাচাই হচ্ছে…')}</TaxPayTableState></section></TaxpayerPageShell>;
  const visiblePayments=previewPaymentEvents.filter(p=>(paymentPerspectiveFilter==='all'||p.perspective===paymentPerspectiveFilter)&&
    (p.transactionId+" "+p.payer+" "+p.state+" "+p.createdAt.slice(0,10)).toLocaleLowerCase().includes(paymentSearch.trim().toLocaleLowerCase()));
  if(previewAccount&&!authenticatedUser)return <TaxpayerPageShell data-taxpay-register-page="true" className="mx-auto max-w-7xl space-y-4 pb-12" lang={language}>
    <TaxpayerPageHeading title={label('Notifications','বিজ্ঞপ্তি')}/>
    <section className="taxpayer-records-panel taxpay-office-register-frame" aria-label={label('Payment updates','পেমেন্ট হালনাগাদ')}>
      {previewPaymentEvents.length > 0 && <p className="px-4 py-2 text-sm text-taxpay-text">
        {label('No funds transferred or tax credit issued.', 'কোনো অর্থ স্থানান্তর বা কর ক্রেডিট প্রদান করা হয়নি।')}
      </p>}
      <TaxPayOfficeRegisterToolbar language={language}
        title={label('Payment updates','পেমেন্ট হালনাগাদ')}
        count={visiblePayments.length} total={previewPaymentEvents.length} countLabel={label('Records','রেকর্ড')}
        searchValue={paymentSearch} onSearchChange={setPaymentSearch}
        searchLabel={label('Search payment updates','পেমেন্টের হালনাগাদ খুঁজুন')}
        searchPlaceholder={label('Search payer or reference','পরিশোধকারী বা রেফারেন্স খুঁজুন')}
        filtersOpen={paymentFiltersOpen}
        onToggleFilters={()=>setPaymentFiltersOpen(open=>!open)}
        filterLabel={label('Filter','ফিল্টার')}
        activeFilterCount={countActiveTableFilters([paymentPerspectiveFilter])}
        onDownload={()=>downloadTableCsv(
          'Sohojkor_payment_updates.csv',
          [label('Payment','পেমেন্ট'),label('Reference','রেফারেন্স'),label('Amount (৳)','পরিমাণ (৳)'),label('Status','অবস্থা'),label('Date','তারিখ')],
          visiblePayments.map(p=>[
            p.perspective==='beneficiary'?label('Allocated to you by '+p.payer,p.payer+' আপনার জন্য বরাদ্দ করেছেন'):label('Your recorded payment','আপনার সংরক্ষিত পেমেন্ট'),
            p.transactionId,
            formatSimulatedAmount(p.amountMinor,language),
            p.state==='SIMULATED'?label('Recorded','সংরক্ষিত'):String(p.state),
            formatUiDateOnly(p.createdAt,language),
          ]),
        )}
        downloadLabel={label('Download payment updates CSV','পেমেন্ট হালনাগাদ CSV ডাউনলোড')}
        downloadDisabled={!visiblePayments.length}/>
      <TaxPayOfficeRegisterFilters open={paymentFiltersOpen}>
        <label className="taxpayer-transaction-filter">
          <span>{label('Record type','রেকর্ডের ধরন')}</span>
          <UiSelect value={paymentPerspectiveFilter} onChange={e=>setPaymentPerspectiveFilter(e.target.value as 'all'|'payer'|'beneficiary')}
            aria-label={label('Filter payment updates by type','ধরন অনুযায়ী পেমেন্ট হালনাগাদ ফিল্টার')}>
            <option value="all">{label('All updates','সব হালনাগাদ')}</option>
            <option value="payer">{label('Your recorded payments','আপনার সংরক্ষিত পেমেন্ট')}</option>
            <option value="beneficiary">{label('Allocated to you','আপনার জন্য বরাদ্দ')}</option>
          </UiSelect>
        </label>
      </TaxPayOfficeRegisterFilters>
      <TaxPayActiveFilterChips language={language} clearLabel={countActiveTableFilters([paymentPerspectiveFilter])===0?label('Clear search','অনুসন্ধান মুছুন'):label('Clear filters','ফিল্টার মুছুন')}
        onClear={()=>{setPaymentSearch('');setPaymentPerspectiveFilter('all');}}
        filters={[
          ...(paymentSearch.trim()?[{key:'search',label:label('Search: ','অনুসন্ধান: ')+paymentSearch.trim(),onRemove:()=>setPaymentSearch('')}]:[]),
          ...(paymentPerspectiveFilter!=='all'?[{key:'perspective',label:paymentPerspectiveFilter==='payer'?label('Your recorded payments','আপনার সংরক্ষিত পেমেন্ট'):label('Allocated to you','আপনার জন্য বরাদ্দ'),onRemove:()=>setPaymentPerspectiveFilter('all')}]:[])
        ]}/>
      {previewPaymentError?<TaxPayTableState tone="error" description={previewPaymentError}/>:
       !visiblePayments.length?<TaxPayTableState>{previewPaymentEvents.length?label('No payment updates match this search.','এই অনুসন্ধানে কোনো পেমেন্ট হালনাগাদ পাওয়া যায়নি।'):label('No payment activity yet.','এখনো কোনো পেমেন্ট কার্যক্রম নেই।')}</TaxPayTableState>:
       <TaxPayDataGrid language={language} variant="tabular" rows={visiblePayments}
         getRowKey={p=>p.transactionId+':'+p.perspective}
         ariaLabel={label('Recorded payment updates','সংরক্ষিত পেমেন্টের হালনাগাদ')}
         columns={[
           {key:'payment',header:label('Payment','পেমেন্ট'),renderCell:p=><p className="text-base font-semibold text-taxpay-text">{p.perspective==='beneficiary'
             ?label('Allocated to you by '+p.payer,p.payer+' আপনার জন্য বরাদ্দ করেছেন')
             :label('Your recorded payment','আপনার সংরক্ষিত পেমেন্ট')}</p>},
           {key:'reference',header:label('Reference','রেফারেন্স'),renderCell:p=><p className="truncate max-w-[260px] text-sm text-taxpay-muted" title={p.transactionId}>{p.transactionId}</p>},
           {key:'amount',header:label('Amount (৳)','পরিমাণ (৳)'),headerClassName:'text-right',cellClassName:'text-right tabular-nums',renderCell:p=><p className="text-base font-semibold tabular-nums text-taxpay-text">{formatSimulatedAmount(p.amountMinor,language)}</p>},
           {key:'status',header:label('Status','অবস্থা'),renderCell:p=><div className="space-y-1 text-sm text-taxpay-muted">
             <span className={tableStatusBadgeClass(p.state)}>{p.state==='SIMULATED'
             ?label('Recorded','সংরক্ষিত'):String(p.state).replaceAll('_',' ').toLowerCase()}</span>
             <time dateTime={p.createdAt} className="block text-sm">
               {formatUiDateOnly(p.createdAt,language)}
             </time>
           </div>}
         ]}/>}
      <TaxPayOfficeRegisterFooter shown={visiblePayments.length} total={previewPaymentEvents.length}
        labels={{showing:label('Showing','দেখানো হচ্ছে'),of:label('of','মোট'),records:label('records','রেকর্ড')}}/>
    </section>
    <PreviewCorrectionNotifications/>
    <SessionPaymentNotifications language={language}/>
  </TaxpayerPageShell>;
  // Keep the existing pre-payment account entry; successful guest payments
  // use their own session-scoped SQL notification feed without logging in.
  const hasGuestPayment=guestNotices.length>0 || (()=>{try{return sessionStorage.getItem('taxpay-guest-story-payment')==='true';}catch{return false;}})();
  if(!authenticatedUser&&!hasGuestPayment)return <TaxpayerPageShell className="mx-auto max-w-7xl space-y-4 pb-12" lang={language}>
    <TaxpayerPageHeading
      title={label('Login to view payment notifications','পেমেন্ট বিজ্ঞপ্তি দেখতে লগইন করুন')}
      actions={<UiButton variant="primary" className="!px-5" onClick={()=>navigate('taxpayer_login')}>{label('Login','লগইন')}</UiButton>}
    />
  </TaxpayerPageShell>;
  if(!authenticatedUser)return <TaxpayerPageShell data-taxpay-register-page="true" className="mx-auto max-w-7xl space-y-4 pb-12" lang={language}>
    <TaxpayerPageHeading title={label('Payment notifications','পেমেন্ট বিজ্ঞপ্তি')}/>
    <section className="taxpayer-records-panel taxpay-office-register-frame" aria-live="polite">
      <TaxPayOfficeRegisterToolbar language={language}
        title={label('Payment updates','পেমেন্ট হালনাগাদ')}
        count={guestNotices.length} total={guestNotices.length} countLabel={label('Records','রেকর্ড')}/>
      {guestError?<TaxPayTableState tone="error" description={guestError}/>:
        !guestNotices.length?<TaxPayTableState>{label('No notifications yet.','এখনো কোনো বিজ্ঞপ্তি নেই।')}</TaxPayTableState>:
        <TaxPayDataGrid variant="tabular" rows={guestNotices} getRowKey={n=>String(n.id)}
          ariaLabel={label('Payment notices','পেমেন্ট বিজ্ঞপ্তি')}
          columns={[
            {key:'update',header:label('Update','হালনাগাদ'),renderCell:()=><h2 className="text-base font-semibold text-taxpay-text">{label('Payment record saved','পেমেন্ট রেকর্ড সংরক্ষিত')}</h2>},
            {key:'amount',header:label('Amount (৳)','পরিমাণ (৳)'),headerClassName:'text-right',cellClassName:'text-right tabular-nums',renderCell:n=><p className="font-semibold tabular-nums text-taxpay-text">{label('Amount','পরিমাণ')}: {formatSimulatedAmount(n.amountMinor,language)}</p>},
            {key:'reference',header:label('Reference','রেফারেন্স'),renderCell:n=><p className="truncate max-w-[260px] text-sm text-taxpay-muted" title={n.paymentId}>{n.paymentId}</p>},
            {key:'date',header:label('Recorded','সংরক্ষণের সময়'),renderCell:n=><time className="text-sm text-taxpay-muted" dateTime={n.createdAt}>{formatUiDateTime(n.createdAt,language)}</time>}
          ]}/>}
      <TaxPayOfficeRegisterFooter shown={guestNotices.length} total={guestNotices.length}
        labels={{showing:label('Showing','দেখানো হচ্ছে'),of:label('of','মোট'),records:label('records','রেকর্ড')}}/>
    </section>
  </TaxpayerPageShell>;
  // Authenticated general TaxPay users can receive review/draft notifications
  // without a fictional simulator profile. The AccountCenter has its own
  // authenticated owner-only SQL query, so never block that private inbox.
  if(privateMode&&!id){
    if(!bindingReady)return <TaxpayerPageShell className="mx-auto max-w-7xl space-y-4 pb-12" lang={language}><TaxpayerPageHeading title={label('Protected notifications','সুরক্ষিত বিজ্ঞপ্তি')}/><section className="taxpay-office-register-frame rounded-2xl border border-taxpay-border bg-white"><TaxPayTableState>{label('Checking account…','অ্যাকাউন্ট যাচাই হচ্ছে…')}</TaxPayTableState></section></TaxpayerPageShell>;
    return <AccountCenter page="notifications"/>;
  }
  if(!id)return <AccountCenter page="notifications"/>;
  return <TaxpayerPageShell data-taxpay-register-page="true" className="mx-auto max-w-7xl space-y-4 pb-12" lang={language}>
    <TaxpayerPageHeading title={label('Payment notifications','পেমেন্ট বিজ্ঞপ্তি')}/>
    <section className="taxpayer-records-panel taxpay-office-register-frame" aria-live="polite">
      <TaxPayOfficeRegisterToolbar language={language}
        title={label('Account payment notifications','অ্যাকাউন্টের পেমেন্ট বিজ্ঞপ্তি')}
        count={loading||noticeOwner!==id||error?0:privateNotices.length}
        total={loading||noticeOwner!==id||error?0:privateNotices.length}
        countLabel={label('Records','রেকর্ড')}
        onDownload={()=>downloadTableCsv(
          'Sohojkor_account_notifications.csv',
          [label('Update','হালনাগাদ'),label('Reference','রেফারেন্স'),label('Date','তারিখ'),label('Status','অবস্থা')],
          privateNotices.map(n=>[noticeTitle(n.messageCode),n.transactionId,formatUiDateTime(n.createdAt,language),n.isRead?label('Read','পঠিত'):label('Unread','অপঠিত')]),
        )}
        downloadLabel={label('Download notifications CSV','বিজ্ঞপ্তির CSV ডাউনলোড')}
        downloadDisabled={loading||noticeOwner!==id||Boolean(error)||privateNotices.length===0}/>
      {loading||noticeOwner!==id?<TaxPayTableState>{label('Loading…','লোড হচ্ছে…')}</TaxPayTableState>:error?<TaxPayTableState tone="error" description={error}/>:
        !privateNotices.length?<TaxPayTableState>{label('No notifications yet.','এখনো কোনো বিজ্ঞপ্তি নেই।')}</TaxPayTableState>:
        <TaxPayDataGrid variant="tabular" rows={privateNotices} getRowKey={n=>String(n.id)}
          ariaLabel={label('Account payment notifications','অ্যাকাউন্টের পেমেন্ট বিজ্ঞপ্তি')}
          columns={[
            {key:'update',header:label('Update','হালনাগাদ'),renderCell:n=><div>
              <h2 className="text-base font-semibold text-taxpay-text">{noticeTitle(n.messageCode)}</h2>
              <p className="mt-1 text-sm text-taxpay-muted">{n.isRead?label('Read','পঠিত'):label('Unread','অপঠিত')}</p>
            </div>},
            {key:'amount',header:label('Amount','পরিমাণ'),headerClassName:'text-right',cellClassName:'text-right tabular-nums',renderCell:n=>n.amountMinor!==null
              ?<p className="font-semibold tabular-nums text-taxpay-text">{label(n.perspective==='beneficiary'?'Your allocation':'Amount',n.perspective==='beneficiary'?'আপনার বরাদ্দ':'পরিমাণ')}: {formatSimulatedAmount(n.amountMinor,language)}</p>
              :<p className="text-sm text-taxpay-muted">{label('Amount not verified','পরিমাণ যাচাই করা যায়নি')}</p>},
            {key:'reference',header:label('Reference and date','রেফারেন্স ও তারিখ'),renderCell:n=><div>
              <p className="break-all text-sm text-taxpay-muted">{n.transactionId}</p>
              <time className="text-sm text-taxpay-muted" dateTime={n.createdAt}>{formatUiDateTime(n.createdAt,language)}</time>
            </div>},
            {key:'action',header:label('Actions','কার্যক্রম'),renderCell:n=><div className="flex flex-col gap-2 sm:flex-row">
              <UiButton variant="outline" className="!px-3 !py-2 !text-sm"
                onClick={()=>openRelatedPayment(n)}>{label('View payment details','পেমেন্টের বিবরণ দেখুন')}</UiButton>
              <UiButton variant="outline" className="!px-3 !py-2 !text-sm !text-taxpay-dark"
                disabled={busyNotice!==null} onClick={()=>void markRead(n)}>{n.isRead?label('Mark unread','অপঠিত করুন'):label('Mark read','পঠিত করুন')}</UiButton>
            </div>}
          ]}/>}
      <TaxPayOfficeRegisterFooter shown={loading||noticeOwner!==id||error?0:privateNotices.length} total={loading||noticeOwner!==id||error?0:privateNotices.length}
        labels={{showing:label('Showing','দেখানো হচ্ছে'),of:label('of','মোট'),records:label('records','রেকর্ড')}}/>
    </section>
    <SessionPaymentNotifications language={language}/>
    {selectedPayment&&id&&noticeOwner===id&&<TaxPayModal title={label('Payment details','পেমেন্টের বিবরণ')}
      onClose={()=>setSelectedPayment(null)} closeIconLabel={label('Close modal','বন্ধ করুন')} hideFooter className="taxpayer-transaction-detail">
      <PaymentLifecycleDetails record={selectedPayment} language={language}/>
    </TaxPayModal>}
  </TaxpayerPageShell>;
};
