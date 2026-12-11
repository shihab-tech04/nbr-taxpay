import {TaxPayTransactionGrid,TransactionPartyCell,TransactionSummaryCell} from '../ui/TaxPayTransactionGrid';
import React,{useCallback,useEffect,useState} from 'react';
import {recordedActivityCategoryLabel} from '../../services/activityRecordedCategory';
import {useTaxState} from '../../services/taxState';
import {useAccountIdentity} from '../../services/accountIdentity';
import {createPaymentHistoryRefresh} from '../../services/paymentHistoryRefresh';
import {getStorySessionId,persistSimulatedPayment} from '../../services/simulatedPaymentStory';
import {parsePaymentPrefill} from '../../services/paymentPrefill';
import {paymentStatusLabel,paymentReviewStatusLabel} from '../../services/paymentStatusDisplay';
import {copyPreviousPayment,canPayAgain,CURRENT_PAY_AGAIN_YEAR,PAY_AGAIN_YEAR_OPTIONS} from '../../services/payAgain';
import {DEMO_USERS,type DemoUserId} from '../../data/demoUsers';
import {sampleTinForUserNumber} from '../../data/sampleTinSuggestions';
import {loadBeneficiaries,type Beneficiary} from '../../services/beneficiaries';
import {beneficiaryFinalTagLabel} from '../../services/beneficiaryTags';
import {beneficiaryNameForDisplay} from '../../services/beneficiaryNames';
import {maskTransactionName,maskTransactionTin,transactionBeneficiaryFallback,recordedTransactionYears,transactionYearLabel} from '../../services/transactionTableSummary';
import {PAYMENT_TAG_GROUPS,paymentTagGroupLabels,paymentTagGroupForTin,type PaymentTagGroup} from '../../services/beneficiaryPaymentTags';
import {activeAuthorizationFor,getHostedAuthorizations} from '../../services/hostedDemoAuthorizations';
import {PaymentFormSection,PaymentLiveSummary} from '../ui/PaymentFormLayout';
import {TaxpayerActivityTabs, TaxpayerPageHeading, TaxpayerPageShell} from '../layout/TaxpayerPageStructure';
import {PaymentLifecycleDetails} from './EventBasedTaxLedger';
import {TaxPayModal} from '../ui/TaxPayModal';
import {TaxPayTableState,TaxPayActiveFilterChips,TaxPayOfficeRegisterToolbar,TaxPayOfficeRegisterFilters,TaxPayOfficeRegisterFooter} from '../ui/TaxPayDataTable';
import {formatUiDateTime} from '../../utils/timeFormat';
import {
  normalizeDrilldownService,
  normalizeDrilldownTag,
  normalizeDrilldownTin,
  normalizeDrilldownYear,
  serviceDrilldownLabel,
  transactionMatchesAllocationDrilldown,
  type DrilldownServiceFilter,
  type DrilldownTagFilter,
} from '../../utils/dashboardHistoryDrilldown';
import {
  simulationUsers,simulationCategories,simulationCategoryLabels,loadSimulationHistory,submitSimulatedPayment,
  parseSimulatedAmount,formatSimulatedAmount,getBoundSimulationUser,getPrivateSimulationHistory,submitPrivateSimulationPayment,getDemoStoryPaymentHistory,
  type SimulationUser,type SimulationCategory,type SimulationTransaction,type SimulationLine
} from '../../services/simulatedPaymentsApi';

/** The shared API contract can include user IDs without local fictional profiles.
 * Preview-only paths must never manufacture TINs or call the 30-profile reader
 * for those users. Real authenticated SQL journeys retain all contract IDs. */
const isDefinedDemoUser=(user:SimulationUser):user is DemoUserId=>
  Object.prototype.hasOwnProperty.call(DEMO_USERS,user);
type EditableLine={beneficiary:SimulationUser;category:SimulationCategory;assessmentYear:string;amount:string};
const freshLine=(user:SimulationUser):EditableLine=>({beneficiary:user,category:'TAX_WITH_RETURN',assessmentYear:CURRENT_PAY_AGAIN_YEAR,amount:'100.00'});
/** Public, persistent synthetic transaction workspace. NEVER official payment evidence. */
export const DemoPaymentActivity:React.FC<{activityTabs?:boolean}>=({activityTabs=false})=>{
  const {previewAccount,language,navigate,routeParams}=useTaxState();
  const {user:authenticatedUser,loading:authLoading}=useAccountIdentity();
  const [boundId,setBoundId]=useState<SimulationUser|null>(null);
  const [bindingError,setBindingError]=useState('');
  const privateMode=Boolean(authenticatedUser);
  const previewMode=Boolean(previewAccount&&!authenticatedUser);
  const id=(privateMode?boundId:previewAccount?.id) as SimulationUser|undefined;
  const bn=language==='bn';
  const txt=(en:string,bengali:string)=>bn?bengali:en;
  // Start with the user's initiated payments so Pay Again is visible without
  // switching perspectives. Fall back to received allocations for payees only.
  const [view,setView]=useState<'beneficiary'|'payer'>('payer');
  const [historyViewChosen,setHistoryViewChosen]=useState(false);
  const [rows,setRows]=useState<SimulationTransaction[]>([]);
  const [selectedPayment,setSelectedPayment]=useState<SimulationTransaction|null>(null);
  const [loading,setLoading]=useState(true);
  const [loadError,setLoadError]=useState('');
  const [recordQuery,setRecordQuery]=useState('');
  const [recordFiltersExpanded,setRecordFiltersExpanded]=useState(false);
  const [recordYear,setRecordYear]=useState('all');
  const [recordTag,setRecordTag]=useState<DrilldownTagFilter>('all');
  const [recordBeneficiary,setRecordBeneficiary]=useState('all');
  const [recordRecipientTin,setRecordRecipientTin]=useState<string|null>(null);
  const [recordService,setRecordService]=useState<DrilldownServiceFilter>('all');
  const [fromDashboardDrilldown,setFromDashboardDrilldown]=useState(false);
  const [savedTags,setSavedTags]=useState<{status:'loading'|'ready'|'error';people:Beneficiary[]}>({status:'loading',people:[]});
  const [revision,setRevision]=useState(0);
  const [lines,setLines]=useState<EditableLine[]>([freshLine('user1')]);
  const [nonce,setNonce]=useState(()=>crypto.randomUUID());
  const [saving,setSaving]=useState(false);
  const [submitMessage,setSubmitMessage]=useState('');
  const [permittedBeneficiaries,setPermittedBeneficiaries]=useState<SimulationUser[]>([]);
  const [paymentStage,setPaymentStage]=useState<0|1|2|3>(0);
  const [parentCategory,setParentCategory]=useState<SimulationCategory>('TAX_WITH_RETURN');
  const [completedReference,setCompletedReference]=useState('');
  const [payAgainSource,setPayAgainSource]=useState<string|null>(null);
  const chooseCategory=(category:SimulationCategory)=>{setPayAgainSource(null);setParentCategory(category);setLines(old=>old.map(line=>({...line,category})));setPaymentStage(1);};

  useEffect(()=>{
    const context=parsePaymentPrefill(routeParams??{});
    if(!context)return;
    setParentCategory(context.category);
    setLines(old=>old.map(line=>({...line,category:context.category,assessmentYear:context.assessmentYear,amount:context.amount})));
    setPaymentStage(2);
  },[routeParams?.initialCategory,routeParams?.initialAssessmentYear,routeParams?.initialAmount]);

  useEffect(()=>{
    const tag=normalizeDrilldownTag(routeParams?.dashboardTagFilter);
    const recipientTin=normalizeDrilldownTin(routeParams?.dashboardRecipientTin);
    const service=normalizeDrilldownService(routeParams?.dashboardService);
    const yearNorm=normalizeDrilldownYear(routeParams?.dashboardYear);
    if(tag==='all'&&!recipientTin&&service==='all'&&!yearNorm)return;
    setFromDashboardDrilldown(true);
    setRecordTag(tag);
    setRecordRecipientTin(recipientTin||null);
    setRecordService(service);
    if(yearNorm){
      const match=/^(20\d{2})-20(\d{2})$/.exec(yearNorm);
      setRecordYear(match?`${match[1]}-${match[2]}`:yearNorm);
    }
    if(tag!=='all'||recipientTin||service!=='all')setRecordFiltersExpanded(true);
  },[routeParams?.dashboardTagFilter,routeParams?.dashboardRecipientTin,routeParams?.dashboardService,routeParams?.dashboardYear]);

  useEffect(()=>{
    if(!authenticatedUser){setBoundId(null);setBindingError('');return;}
    let active=true;setBoundId(null);setBindingError('');
    getBoundSimulationUser().then(profile=>{if(active)setBoundId(profile);})
      .catch(e=>{if(active)setBindingError(e instanceof Error?e.message:'Profile authorization unavailable');});
    return()=>{active=false;};
  },[authenticatedUser?.id]);
  useEffect(()=>{
    if(!id)return;
    setView('payer');setHistoryViewChosen(false);
    const context=parsePaymentPrefill(routeParams??{});
    setParentCategory(context?.category??'TAX_WITH_RETURN');
    setLines([{...freshLine(id),...(context??{})}]);
    setNonce(crypto.randomUUID());
    setSubmitMessage('');
    setPaymentStage(context?2:0);
  },[id,routeParams?.initialCategory,routeParams?.initialAssessmentYear,routeParams?.initialAmount]);
  useEffect(()=>{
    if(!id||!privateMode)return;
    setRows([]);setLoading(true);setLoadError('');
    const queue=createPaymentHistoryRefresh(
      ()=>getPrivateSimulationHistory(view),
      next=>{
        setRows(next);setLoadError('');setLoading(false);
        if(view==='payer'&&!historyViewChosen&&!next.length)setView('beneficiary');
      },
      e=>{setLoadError(e instanceof Error?e.message:'Read failed');setLoading(false);}
    );
    const invalidate=()=>{
      if(view==='beneficiary'&&!historyViewChosen)setView('payer');
      else queue.refresh();
    };
    window.addEventListener('taxpay:story-payments-recovered',invalidate);
    queue.refresh();
    const timer=window.setInterval(queue.poll,7000);
    return()=>{queue.dispose();window.removeEventListener('taxpay:story-payments-recovered',invalidate);window.clearInterval(timer);};
  },[id,view,revision,privateMode,historyViewChosen,authenticatedUser?.id]);
  useEffect(()=>{
    if(!id||!previewMode)return;
    if(!isDefinedDemoUser(id)){
      setRows([]);setLoading(false);setLoadError('No local preview profile exists for this account ID.');
      return;
    }
    const previewUserId=id;
    setRows([]);setLoading(true);setLoadError('');
    const queue=createPaymentHistoryRefresh(
      ()=>Promise.all([getDemoStoryPaymentHistory(previewUserId,view),getHostedAuthorizations(previewUserId)]),
      ([next,authorizationRecords])=>{
        setRows(next);setPermittedBeneficiaries(
          authorizationRecords.filter(r=>r.payerId===id&&r.status==='ACTIVE').map(r=>r.taxpayerId));
        setLoadError('');setLoading(false);
        if(view==='payer'&&!historyViewChosen&&!next.length)setView('beneficiary');
      },
      e=>{setLoadError(e instanceof Error?e.message:'Read failed');setLoading(false);}
    );
    const invalidate=()=>{
      if(view==='beneficiary'&&!historyViewChosen)setView('payer');
      else queue.refresh();
    };
    window.addEventListener('taxpay:story-payments-recovered',invalidate);
    queue.refresh();
    const timer=window.setInterval(queue.poll,7000);
    return()=>{queue.dispose();window.removeEventListener('taxpay:story-payments-recovered',invalidate);window.clearInterval(timer);};
  },[id,view,revision,previewMode,historyViewChosen]);

  useEffect(()=>{
    let active=true;
    if(!id){setSavedTags({status:'loading',people:[]});return()=>{active=false;};}
    setSavedTags({status:'loading',people:[]});
    void loadBeneficiaries(authenticatedUser?.id??null).then(result=>{
      if(active)setSavedTags({status:'ready',people:result.people});
    }).catch(()=>{if(active)setSavedTags({status:'error',people:[]});});
    return()=>{active=false;};
  },[id,authenticatedUser?.id,revision]);
  const allocationTin=(beneficiary:SimulationUser)=>{
    if(typeof beneficiary!=='string'||!beneficiary.trim())return null;
    const external=/^SAVED_TIN:([0-9]{12,13})$/.exec(beneficiary);
    if(external)return external[1];
    const match=/^user([0-9]+)$/.exec(beneficiary);
    return match?sampleTinForUserNumber(Number(match[1])):null;
  };
  const allocationPerson=(beneficiary:SimulationUser)=>{
    const tin=allocationTin(beneficiary);
    return savedTags.status==='ready'&&tin?savedTags.people.find(person=>person.tin===tin):undefined;
  };
  const allocationTag=(beneficiary:SimulationUser)=>
    paymentTagGroupForTin(allocationTin(beneficiary)??undefined,savedTags.people);
  const allocationDisplayName=(beneficiary:SimulationUser)=>{
    const person=allocationPerson(beneficiary);
    return person?maskTransactionName(beneficiaryNameForDisplay(person.display_name,beneficiary)):
      transactionBeneficiaryFallback(beneficiary,language);
  };
  const allocationLabel=(beneficiary:SimulationUser)=>{
    const person=allocationPerson(beneficiary);
    const name=allocationDisplayName(beneficiary);
    const tag=person?beneficiaryFinalTagLabel(person.tag,person.relationship,language,person.other_label):null;
    const canOpen=Boolean(person&&view==='payer'&&id);
    return <span>
      {canOpen?<button type="button" className="min-h-9 font-semibold text-taxpay-primary hover:underline"
        onClick={event=>{event.stopPropagation();navigate('beneficiaries',{openBeneficiaryTin:person!.tin,returnTo:'history'});}}
        aria-label={txt('Open beneficiary profile for ','উপকারভোগীর প্রোফাইল খুলুন: ')+name}>{name}</button>
       :<span className="font-medium">{name}</span>}
      {tag&&<span className="ml-2 text-sm text-taxpay-muted">· {tag}</span>}
      {person&&<span className="ml-2 break-all text-sm text-taxpay-muted">{maskTransactionTin(person.tin)}</span>}
    </span>;
  };
  const payAgain=(record:SimulationTransaction)=>{
    if(!id)return;
    try{
      const users=previewMode?[id,...permittedBeneficiaries]:simulationUsers;
      const copy=copyPreviousPayment(record,id,view,users,simulationCategories);
      setLines(copy.lines as EditableLine[]);
      setParentCategory(copy.lines[0].category as SimulationCategory);
      setPayAgainSource(record.id);
      setNonce(crypto.randomUUID());
      setSubmitMessage('');
      setSelectedPayment(null);
      setPaymentStage(2);
      window.scrollTo({top:0,behavior:'smooth'});
    }catch(error){setSubmitMessage(error instanceof Error?error.message:'This record cannot be safely reused.');}
  };
  const modify=(index:number,field:keyof EditableLine,value:string)=>{
    setLines(before=>before.map((l,i)=>i===index?{...l,[field]:value}:l));
    setNonce(crypto.randomUUID());setSubmitMessage('');
  };
  const addLine=()=>{if(id&&lines.length<20&&!lines.some(line=>line.category==='TAX_WITH_RETURN')){setLines(old=>[...old,{...freshLine(id),category:old[0]?.category??'OTHER_TAX_PAYMENT'}]);setNonce(crypto.randomUUID());setSubmitMessage('');}};
  const removeLine=(index:number)=>{if(lines.length>1){setLines(old=>old.filter((_,i)=>i!==index));setNonce(crypto.randomUUID());setSubmitMessage('');}};
  const submit=useCallback(async(e:React.FormEvent)=>{
    e.preventDefault();if(!id||saving)return;
    setSaving(true);setSubmitMessage('');
    try{
      if(lines.some(line=>!PAY_AGAIN_YEAR_OPTIONS.some(y=>y===line.assessmentYear)))
        throw new Error(txt('Select an assessment year for each allocation.','প্রতিটি বরাদ্দের করবর্ষ নির্বাচন করুন।'));
      if(lines.some(line=>line.category==='TAX_WITH_RETURN') &&
         lines.some(line=>line.category!=='TAX_WITH_RETURN'))
        throw new Error(txt('Tax with Return cannot be combined with another tax head.','রিটার্নসহ কর অন্য করের খাতের সঙ্গে একত্রে পরিশোধ করা যাবে না।'));
      if(lines.some(line=>line.category==='TAX_WITH_RETURN') && lines.length!==1)
        throw new Error(txt('Tax with Return must have exactly one taxpayer and one assessment year.','রিটার্নসহ করের জন্য একজন করদাতা ও একটি করবর্ষ নির্বাচন করুন।'));
      const checked:SimulationLine[]=lines.map(l=>({
        beneficiary:l.beneficiary,category:l.category,assessmentYear:l.assessmentYear,
        amountMinor:parseSimulatedAmount(l.amount)
      }));
      const expected=checked.reduce((sum,l)=>sum+l.amountMinor,0);
      if(previewMode){
        if(!isDefinedDemoUser(id))throw Error('A local preview profile is required before submitting a preview payment.');
        const previewUserId=id;
        // Every third-party allocation carries the confirmed consent ID. TaxPay
        // SQL checks it again inside the payment INSERT trigger before Office mirroring.
        const authorizationRecords=await getHostedAuthorizations(previewUserId);
        const auditedLines=checked.map(line=>{
          if(!isDefinedDemoUser(line.beneficiary))
            throw Error('This recipient has no local preview identity. Select a verified beneficiary.');
          if(line.beneficiary===previewUserId)return line;
          const consent=activeAuthorizationFor(authorizationRecords,previewUserId,line.beneficiary);
          if(!consent)throw Error(`Authorization for ${line.beneficiary} is not active. Go to Manage Authorization first.`);
          return {...line,authorizationId:consent.id};
        });
        const singleRecipient=auditedLines.length===1?auditedLines[0].beneficiary:null;
        if(singleRecipient&&!isDefinedDemoUser(singleRecipient))
          throw Error('No local preview identity exists for this recipient.');
        const synced=await persistSimulatedPayment({
          idempotencyKey:nonce,sessionId:getStorySessionId(),service:checked[0]?.category??parentCategory,
          amountMinor:expected,details:{
            payerId:previewUserId,payerName:previewUserId,
            taxpayerTin:singleRecipient?DEMO_USERS[singleRecipient].tin:'MULTIPLE_BENEFICIARIES',
            assessmentYear:checked[0]?.assessmentYear??'2026-27',
            paymentMethod:'SIMULATED',paymentChannel:'NOW',lines:auditedLines,
          }
        });
        // The source SQL receipt is authoritative for this *simulation*.
        // Office delivery runs through its durable retry outbox and is reported
        // separately; a delayed mirror must not masquerade as a bank decline.
        const checkedRows=await getDemoStoryPaymentHistory(previewUserId,'payer');
        const confirmed=checkedRows.find(t=>t.transactionId===synced.id);
        if(!confirmed||confirmed.totalMinor!==expected||confirmed.allocations.length!==checked.length)
          throw Error('Payment SQL read-back did not match. Retry the same payment.');
        setView('payer');setRevision(v=>v+1);setLines([freshLine(id)]);setNonce(crypto.randomUUID());setPayAgainSource(null);
        setCompletedReference(confirmed.id);setPaymentStage(3);
        setSubmitMessage((synced.mirrored
          ? txt('Payment record saved. Office copy confirmed; Treasury settlement unverified: ','পেমেন্ট রেকর্ড সংরক্ষিত। অফিস কপি নিশ্চিত; ট্রেজারি নিষ্পত্তি যাচাই হয়নি: ')
          : txt('Payment record saved. Office copy pending; Treasury settlement unverified: ','পেমেন্ট রেকর্ড সংরক্ষিত। অফিস কপি অপেক্ষমাণ; ট্রেজারি নিষ্পত্তি যাচাই হয়নি: '))+confirmed.id);
        return;
      }
      const result=privateMode?await submitPrivateSimulationPayment(checked,nonce):await submitSimulatedPayment(id,checked,nonce);
      const readback=privateMode?await getPrivateSimulationHistory('payer'):await loadSimulationHistory(id,'payer');
      const confirmed=readback.find(t=>t.transactionId===result.transactionId);
      if(!confirmed||confirmed.totalMinor!==expected||confirmed.allocations.length!==checked.length)throw new Error('SQL write may have succeeded, but read-back did not reconcile. Retry using the same form.');
      // Source and Office use separate SQL stores. The verified source
      // simulation is saved regardless of Office mirror delivery status;
      // Office reconciliation remains an independent, retryable outbox.
      let officeMirrorConfirmed = true;
      if (import.meta.env.VITE_SUPABASE_DISABLED !== 'true') {
        try {
          const synced=await persistSimulatedPayment({
          idempotencyKey: nonce,
          sessionId: getStorySessionId(),
          service: checked[0]?.category??parentCategory,
          amountMinor: expected,
          details: {
            payerName: id,
            taxpayerTin: String(id).startsWith('user')?
              String(Number(String(id).replace('user','')) || 1).repeat(13).slice(0,13):'',
            assessmentYear: checked[0]?.assessmentYear ?? '2026-27',
            paymentMethod: 'SIMULATED',
            paymentChannel: 'NOW',
            sourceTransactionId: confirmed.transactionId,
            originalReference: result.reference,
            lines: checked,
          }
        });
          officeMirrorConfirmed = synced.mirrored;
        } catch {
          // The private SQL payment was verified in the independent ledger
          // before the separate mirror request. Mirror transport failures
          // must not turn an existing simulation into a false decline.
          officeMirrorConfirmed = false;
        }
      }
      setView('payer');setRevision(v=>v+1);setLines([freshLine(id)]);setNonce(crypto.randomUUID());setPayAgainSource(null);
      if(typeof window!=='undefined')window.dispatchEvent(new Event('taxpay:story-payments-recovered'));
      setCompletedReference(result.reference);setPaymentStage(3);
      setSubmitMessage((officeMirrorConfirmed
        ? txt('Payment record saved. Treasury settlement unverified: ','পেমেন্ট রেকর্ড সংরক্ষিত। ট্রেজারি নিষ্পত্তি যাচাই হয়নি: ')
        : txt('Payment record saved. Office copy pending; Treasury settlement unverified: ','পেমেন্ট রেকর্ড সংরক্ষিত। অফিস কপি অপেক্ষমাণ; ট্রেজারি নিষ্পত্তি যাচাই হয়নি: '))+
        result.reference+(result.replayed?' (previous request)':''));
    }catch(err){setSubmitMessage(err instanceof Error?err.message:'Submission could not be verified');}
    finally{setSaving(false);}
  },[id,lines,nonce,saving,language,privateMode,previewMode,parentCategory]);

  if(authLoading)return <div className="mx-auto max-w-5xl p-6"><p role="status">{txt('Checking protected account…','সুরক্ষিত অ্যাকাউন্ট যাচাই হচ্ছে…')}</p></div>;
  // Anonymous simulator RPCs were revoked. Fail closed with an explicit sign-in
  // journey, rather than attempting a permanently rejected public transaction.
  if(!authenticatedUser&&!previewMode)return <TaxpayerPageShell className="mx-auto max-w-5xl space-y-4 pb-12" lang={language}>
    <TaxpayerPageHeading
      title={txt('Log in to manage payments','পেমেন্ট পরিচালনা করতে লগইন করুন')}
      description={txt('Log in with your assigned account to view payment records.','পেমেন্ট রেকর্ড দেখতে নির্ধারিত অ্যাকাউন্টে লগইন করুন।')}
      actions={<button type="button" className="min-h-11 rounded-lg bg-taxpay-primary px-5 font-semibold text-white" onClick={()=>navigate('taxpayer_login')}>{txt('Log in','লগইন')}</button>}
    />
  </TaxpayerPageShell>;
  if(privateMode&&!id)return <TaxpayerPageShell className="mx-auto max-w-5xl space-y-4 pb-12" lang={language}>
    <TaxpayerPageHeading
      title={txt('Protected payment account','সুরক্ষিত পেমেন্ট অ্যাকাউন্ট')}
      description={txt('Ask your account administrator to assign a taxpayer profile.','একটি করদাতা প্রোফাইল নির্ধারণের জন্য আপনার অ্যাকাউন্ট প্রশাসকের সাথে যোগাযোগ করুন।')}
    />
    <p role="status" className="rounded-xl border border-taxpay-border bg-white p-5 text-sm text-taxpay-muted">{bindingError||txt('Checking your verified account assignment…','আপনার যাচাইকৃত অ্যাকাউন্ট নির্ধারণ পরীক্ষা করা হচ্ছে…')}</p>
  </TaxpayerPageShell>;
  const scopedRows=rows.map(tx=>{
    if(view!=='beneficiary'||!id||tx.payer===id)return tx;
    const own=tx.allocations.filter(a=>a.beneficiary===id);
    const totalMinor=own.reduce((sum,a)=>sum+a.amountMinor,0);
    return {...tx,allocations:own,totalMinor};
  });
  const availableRecordYears=recordedTransactionYears(scopedRows.flatMap(tx=>tx.allocations.map(a=>a.assessmentYear)));
  const needle=recordQuery.trim().toLocaleLowerCase();
  const availableRecipients=[...new Set(scopedRows.flatMap(tx=>tx.allocations.map(a=>a.beneficiary)).filter(value=>typeof value==='string'&&value.trim().length>0))].sort();
  const visibleRows=scopedRows.filter(tx=>{
    const allocationCandidates=tx.allocations.map(a=>({
      assessmentYear:a.assessmentYear,
      category:a.category,
      beneficiary:a.beneficiary,
      recipientTin:allocationTin(a.beneficiary),
      tag:(a.beneficiary===id?'own':allocationTag(a.beneficiary)) as PaymentTagGroup|'own'|null,
    }));
    const matchesAllocations=transactionMatchesAllocationDrilldown(allocationCandidates,{
      year:recordYear,
      service:recordService,
      beneficiary:recordBeneficiary,
      recipientTin:recordRecipientTin??undefined,
      tag:recordTag,
      tagsReady:recordTag==='own'?true:savedTags.status==='ready',
    });
    if(!matchesAllocations)return false;
    return !needle||[tx.id,tx.transactionId,tx.payer,tx.state,tx.reviewStatus,...tx.allocations.flatMap(a=>{
      const person=allocationPerson(a.beneficiary);
      return [a.beneficiary,a.category,a.assessmentYear,person?.display_name??'',allocationTin(a.beneficiary)??'',
        person?beneficiaryFinalTagLabel(person.tag,person.relationship,language,person.other_label)??'':''];
    })].some(v=>String(v).toLocaleLowerCase().includes(needle));
  });
  const jumpToTravelRecords=()=>{
    const target=document.getElementById(privateMode?'beneficiary-payment-history':'recovered-story-history');
    if(target){target.scrollIntoView({behavior:'smooth',block:'start'});}
  };
  // Keep every authorized SQL allocation and event in the existing detail modal after compacting table cells.
  const lifecycleParts=(tx:SimulationTransaction)=>({
    events:tx.events.map(e=>({id:String(e.id),title:e.action.replaceAll('_',' '),
      occurredAt:e.occurredAt,source:'TaxPay SQL',note:e.note})),
    allocations:tx.allocations.map(a=>({id:a.id,
      title:allocationDisplayName(a.beneficiary)+' · '+recordedActivityCategoryLabel(a.category,language),
      assessmentYear:transactionYearLabel(a.assessmentYear,language),amountMinor:a.amountMinor}))
  });
  if(!id)return null;
  return <TaxpayerPageShell data-taxpay-register-page="true" className="mx-auto max-w-7xl space-y-5 pb-12" lang={language}>
    <TaxpayerPageHeading title={txt('Payments and transaction history','পেমেন্ট ও লেনদেনের ইতিহাস')}
      description={`${txt('User ID','ইউজার আইডি')}: ${id}`} />
    {activityTabs && <TaxpayerActivityTabs />}

    <section className="rounded-xl border border-taxpay-border bg-white p-4 sm:p-6" aria-label={txt('New payment','নতুন পেমেন্ট')}>
      <ol aria-label={txt('Payment steps','পেমেন্টের ধাপ')} className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[txt('Category','শ্রেণি'),txt('Information','তথ্য'),txt('Payment and review','পেমেন্ট ও পর্যালোচনা'),txt('Result','ফলাফল')].map((name,index)=>{
          const status=paymentStage>index?'complete':paymentStage===index?'current':'upcoming';
          return <li key={name} data-progress-status={status} aria-current={status==='current'?'step':undefined}
            className={`rounded-lg border px-3 py-3 text-sm font-semibold ${status==='current'?'border-taxpay-primary bg-taxpay-primary text-white':status==='complete'?'border-taxpay-primary bg-taxpay-light text-taxpay-dark':'border-taxpay-border bg-slate-50 text-taxpay-muted'}`}>
            {index+1}. {name}</li>;
        })}
      </ol>
      {paymentStage===0&&<div className="space-y-4">
        <h2 className="text-xl font-bold text-taxpay-text">{txt('Choose payment category','পেমেন্টের শ্রেণি নির্বাচন করুন')}</h2>
        <p className="text-sm text-taxpay-muted">{txt('Select the main category before entering payment details.','পেমেন্টের বিস্তারিত দেওয়ার আগে মূল শ্রেণি নির্বাচন করুন।')}</p>
        <div className="grid gap-3 sm:grid-cols-2">{simulationCategories.map(category=>
          <button key={category} type="button" data-payment-service={category} onClick={()=>chooseCategory(category)} className="taxpay-payment-category-option min-h-20 rounded-xl border border-taxpay-border p-4 text-left font-semibold text-taxpay-dark focus-visible:outline focus-visible:outline-2 focus-visible:outline-taxpay-primary">
            <span className="block">{simulationCategoryLabels[category][bn?'bn':'en']}</span>
            <span className="mt-2 block text-sm font-normal text-taxpay-muted">{txt('View category information →','শ্রেণির তথ্য দেখুন →')}</span>
          </button>)}</div>
      </div>}
      {paymentStage===1&&<div className="space-y-4">
        <h2 className="text-xl font-bold text-taxpay-text">{txt('Information before payment','পেমেন্টের আগে প্রয়োজনীয় তথ্য')}</h2>
        <p className="font-semibold taxpay-service-value" data-payment-service={parentCategory}>{simulationCategoryLabels[parentCategory][bn?'bn':'en']}</p>
        <p className="text-sm text-taxpay-muted">{txt('Enter the beneficiary, assessment year, payment category and amount. You can add multiple allocations to the same record.','সুবিধাভোগী, করবর্ষ, পেমেন্টের শ্রেণি ও পরিমাণ দিন। একই রেকর্ডে একাধিক বরাদ্দ যোগ করা যায়।')}</p>
        <div className="flex flex-wrap justify-between gap-3">
          <button type="button" onClick={()=>setPaymentStage(0)} className="min-h-11 rounded-lg border border-taxpay-border px-5 font-semibold">{txt('Back','পূর্ববর্তী')}</button>
          <button type="button" onClick={()=>setPaymentStage(2)} className="min-h-11 rounded-lg bg-taxpay-primary px-5 font-semibold text-white">{txt('Make payment →','পেমেন্ট করুন →')}</button>
        </div>
      </div>}
      {paymentStage===3&&<div className="space-y-4" role="status">
        <h2 className="text-xl font-bold text-taxpay-text">{txt('Payment record saved','পেমেন্ট রেকর্ড সংরক্ষিত')}</h2>
        <p className="text-sm text-taxpay-muted">{txt('Your reference is ready. You can find this entry in transaction history.','রেফারেন্স প্রস্তুত। লেনদেনের ইতিহাসেও এই রেকর্ড পাওয়া যাবে।')}</p>
        {submitMessage&&<p className="rounded-lg border border-taxpay-border bg-taxpay-surface-subtle px-3 py-2 text-sm text-taxpay-text" aria-live="polite">{submitMessage}</p>}
        <p className="rounded-lg border border-taxpay-border p-4 font-mono text-sm break-all">{completedReference}</p>
        <button type="button" onClick={()=>{setPaymentStage(0);setSubmitMessage('');}} className="min-h-11 rounded-lg bg-taxpay-primary px-5 font-semibold text-white">{txt('Make another payment','আরও একটি পেমেন্ট করুন')}</button>
      </div>}
      {paymentStage===2&&<>
      <h2 className="text-lg font-bold text-taxpay-text">{txt('Create a combined payment','একাধিক বরাদ্দের পেমেন্ট তৈরি করুন')}</h2>
      <p className="mt-1 text-sm text-taxpay-muted">{txt('Combine your own and other beneficiaries, categories and years in one atomic transaction.','একটি লেনদেনে নিজের ও অন্যের, একাধিক খাত ও একাধিক করবর্ষের বরাদ্দ রাখুন।')}</p>
      {payAgainSource&&<p role="status" data-testid="pay-again-copy-status" className="mb-3 rounded-lg border border-taxpay-border bg-taxpay-light p-3 text-sm text-taxpay-dark">
        {txt('Copied from','কপি করা হয়েছে')} <strong className="break-all">{payAgainSource}</strong>.
        {' '}{txt('Original payment unchanged. Review each amount and assessment year.','আগের পেমেন্ট অপরিবর্তিত। প্রতিটি পরিমাণ ও করবর্ষ যাচাই করুন।')}
        {lines.some(l=>!l.assessmentYear)&&<span className="mt-1 block font-medium">
          {txt(lines.filter(l=>!l.assessmentYear).length+' assessment years require selection.',
            lines.filter(l=>!l.assessmentYear).length+'টি করবর্ষ আলাদাভাবে নির্বাচন করতে হবে।')}
        </span>}
      </p>}
      <form onSubmit={e=>void submit(e)} className="mt-4 space-y-4">
        <button type="button" onClick={()=>setPaymentStage(1)} className="min-h-11 rounded-lg border border-taxpay-border px-4 text-sm font-semibold">{txt('← Category information','← শ্রেণির তথ্য')}</button>
        <div className="payment-form-layout">
          <div className="payment-form-layout__sections">
          <PaymentFormSection number={1} title={txt('Taxpayer & allocation details','করদাতা ও বরাদ্দের তথ্য')} description={txt('Beneficiary, payment head and assessment year','সুবিধাভোগী, করের খাত ও করবর্ষ')}>
        {lines.map((line,index)=><fieldset key={index} className="rounded-lg border border-taxpay-border p-3 sm:p-4">
          <legend className="px-2 text-sm font-semibold text-taxpay-text">{txt('Allocation','বরাদ্দ')} {index+1}</legend>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-semibold text-taxpay-text">{txt('Pay for','যার জন্য পেমেন্ট')}
              <select className="mt-1 min-h-11 w-full rounded-lg border border-taxpay-border bg-white px-3" value={line.beneficiary} onChange={e=>modify(index,'beneficiary',e.target.value)}>
                {simulationUsers.filter(u=>!previewMode||u===id||permittedBeneficiaries.includes(u)).map(u=>
                  <option key={u} value={u}>{u}{u===id?txt(' (self)',' (নিজের)'):isDefinedDemoUser(u)?` · TIN ${DEMO_USERS[u].tin}`:''}</option>)}
              </select>
            </label>
            {previewMode&&<p className="text-sm text-slate-600 sm:col-span-2">
              {txt('Other taxpayers appear after four-digit authorization is complete.','চার সংখ্যার কোড দিয়ে অনুমোদন সম্পন্ন হলে অন্য করদাতা তালিকায় আসবেন।')}
            </p>}
            <label className="block text-sm font-semibold text-taxpay-text">{txt('Payment category','পেমেন্টের খাত')}
              <select className="taxpay-service-select mt-1 min-h-11 w-full rounded-lg border border-taxpay-border bg-white px-3" data-payment-service={line.category} value={line.category} onChange={e=>modify(index,'category',e.target.value)}>
                {simulationCategories.map(c=><option value={c} key={c}>{c.replace(/_/g,' ')}</option>)}
              </select>
            </label>
            <label className="block text-sm font-semibold text-taxpay-text">{txt('Assessment year','করবর্ষ')}
              <select className="mt-1 min-h-11 w-full rounded-lg border border-taxpay-border bg-white px-3" value={line.assessmentYear} onChange={e=>modify(index,'assessmentYear',e.target.value)}>
                <option value="" disabled>{txt('Select assessment year','করবর্ষ নির্বাচন করুন')}</option>
                {PAY_AGAIN_YEAR_OPTIONS.map(y=><option key={y} value={y}>{y}</option>)}
              </select>
            </label>
            <label className="block text-sm font-semibold text-taxpay-text">{txt('Amount (৳)','টাকার পরিমাণ (৳)')}
              <input required inputMode="decimal" autoComplete="off" className="mt-1 min-h-11 w-full rounded-lg border border-taxpay-border bg-white px-3" value={line.amount} onChange={e=>modify(index,'amount',e.target.value)} placeholder="100.00"/>
            </label>
          </div>
          {lines.length>1&&<button type="button" onClick={()=>removeLine(index)} className="mt-3 min-h-11 rounded-lg border border-taxpay-border px-3 text-sm font-semibold">{txt('Remove allocation','বরাদ্দ বাদ দিন')}</button>}
        </fieldset>)}
          </PaymentFormSection>
          <PaymentFormSection number={2} title={txt('Review the calculated amount','হিসাবকৃত পরিমাণ যাচাই করুন')} description={txt('You can add more allocations','আরও বরাদ্দ যোগ করতে পারেন')}>
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={lines.length>=20||saving||lines.some(line=>line.category==='TAX_WITH_RETURN')} onClick={addLine} className="min-h-11 rounded-lg border border-taxpay-border px-4 font-semibold disabled:opacity-50">{txt('Add beneficiary / category','বরাদ্দ যোগ করুন')}</button>
          <button type="submit" disabled={saving} className="min-h-11 rounded-lg bg-taxpay-primary px-5 font-semibold text-white disabled:opacity-50">{saving?txt('Saving…','সংরক্ষণ হচ্ছে…'):txt('Save payment record','পেমেন্ট রেকর্ড সংরক্ষণ করুন')}</button>
        </div>
          </PaymentFormSection>
          </div>
          <PaymentLiveSummary language={language} category={simulationCategoryLabels[parentCategory][bn?'bn':'en']} categoryCode={parentCategory} year={lines.length===1?lines[0].assessmentYear:undefined} amount={lines.reduce((sum,line)=>sum+(Number(line.amount)||0),0)} breakdown={lines.map((line,index)=>({label:`${txt('Allocation','বরাদ্দ')} ${index+1} · ${line.beneficiary}`,value:Number(line.amount)||0}))} />
        </div>
        {submitMessage&&<p role="status" aria-live="polite" className="text-sm font-semibold text-taxpay-text">{submitMessage}</p>}
      </form></>}
    </section>

    <nav className="flex flex-wrap gap-2" aria-label={txt('History perspective','ইতিহাসের ধরন')}>
      {(['beneficiary','payer'] as const).map(mode=><button key={mode} type="button" aria-pressed={view===mode} onClick={()=>{setHistoryViewChosen(true);setView(mode);}}
        className="min-h-11 rounded-lg border border-taxpay-border bg-white px-4 font-semibold text-taxpay-dark">
        {mode==='beneficiary'?txt('Payments allocated to me','আমার হিসাবে বরাদ্দ'):txt('Payments I initiated','আমার শুরু করা পেমেন্ট')}
      </button>)}
    </nav>
    <section className="space-y-3 taxpay-office-register-frame" data-testid="signed-in-payment-activity" aria-label={txt('Transaction history','লেনদেনের ইতিহাস')}>
      <TaxPayOfficeRegisterToolbar title={txt('Transaction history','লেনদেনের ইতিহাস')}
        count={visibleRows.length} total={rows.length} countLabel={txt('records','রেকর্ড')}
        searchValue={recordQuery} onSearchChange={setRecordQuery}
        searchLabel={txt('Search transactions','লেনদেন খুঁজুন')}
        searchPlaceholder={txt('Reference or name','রেফারেন্স বা নাম')}
        filtersOpen={recordFiltersExpanded} onToggleFilters={()=>setRecordFiltersExpanded(open=>!open)}
        filterLabel={txt('Filter','ফিল্টার')}/>
      <TaxPayOfficeRegisterFilters open={recordFiltersExpanded} className="taxpay-record-page-filters">
        <label className="taxpayer-transaction-filter"><span>{txt('Assessment year','করবর্ষ')}</span>
          <select value={recordYear} onChange={event=>setRecordYear(event.target.value)}
            aria-label={txt('Filter transactions by year','করবর্ষ অনুযায়ী লেনদেন ফিল্টার')}
            className="min-h-11 w-full min-w-0 rounded-lg border border-taxpay-border bg-white px-3 text-base">
            <option value="all">{txt('All years','সব করবর্ষ')}</option>
            {availableRecordYears.map(y=><option key={y} value={y}>{y}</option>)}
          </select></label>
        <label className="taxpayer-transaction-filter"><span>{txt('Beneficiary','উপকারভোগী')}</span>
          <select value={recordBeneficiary} onChange={e=>setRecordBeneficiary(e.target.value)}
            aria-label={txt('Filter transactions by beneficiary','উপকারভোগী অনুযায়ী লেনদেন ফিল্টার')}
            className="min-h-11 w-full min-w-0 rounded-lg border border-taxpay-border bg-white px-3 text-base">
            <option value="all">{txt('All beneficiaries','সব উপকারভোগী')}</option>
            {availableRecipients.map(beneficiary=><option key={beneficiary} value={beneficiary}>{allocationDisplayName(beneficiary)}</option>)}
          </select>
        </label>
        <label className="taxpayer-transaction-filter"><span>{txt('Beneficiary tag','উপকারভোগীর ট্যাগ')}</span>
          <select value={recordTag} onChange={event=>setRecordTag(event.target.value as DrilldownTagFilter)}
            aria-label={txt('Filter transactions by beneficiary tag','উপকারভোগীর ট্যাগ দিয়ে লেনদেন ফিল্টার')}
            className="min-h-11 w-full min-w-0 rounded-lg border border-taxpay-border bg-white px-3 text-base">
            <option value="all">{txt('All tags','সব ট্যাগ')}</option>
            <option value="own">{txt('Own tax','নিজের কর')}</option>
            {PAYMENT_TAG_GROUPS.map(group=><option key={group} value={group}>{paymentTagGroupLabels[group][language]}</option>)}
          </select></label>
      </TaxPayOfficeRegisterFilters>
      <TaxPayActiveFilterChips language={language} clearLabel={txt('Clear filters','ফিল্টার মুছুন')}
        onClear={()=>{setRecordQuery('');setRecordYear('all');setRecordTag('all');setRecordBeneficiary('all');setRecordRecipientTin(null);setRecordService('all');}}
        filters={[
          ...(recordQuery.trim()?[{key:'search',label:txt('Search: ','অনুসন্ধান: ')+maskTransactionName(recordQuery.trim()),onRemove:()=>setRecordQuery('')}]:[]),
          ...(recordYear!=='all'?[{key:'year',label:recordYear,onRemove:()=>setRecordYear('all')}]:[]),
          ...(recordTag!=='all'?[{key:'tag',label:recordTag==='own'?txt('Own tax','নিজের কর'):paymentTagGroupLabels[recordTag][language],onRemove:()=>setRecordTag('all')}]:[]),
          ...(recordBeneficiary!=='all'?[{key:'beneficiary',label:allocationDisplayName(recordBeneficiary as SimulationUser),onRemove:()=>setRecordBeneficiary('all')}]:[]),
          ...(recordRecipientTin?[{key:'recipient-tin',label:maskTransactionTin(recordRecipientTin),onRemove:()=>setRecordRecipientTin(null)}]:[]),
          ...(recordService!=='all'?[{key:'service',label:serviceDrilldownLabel(recordService,language),onRemove:()=>setRecordService('all')}]:[])
        ]}/>
      {fromDashboardDrilldown&&<div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={()=>navigate('taxpayer_home')}
          className="min-h-11 rounded-lg border border-taxpay-border bg-white px-3 text-sm font-semibold text-taxpay-primary">
          {txt('← Back to overview','← সারসংক্ষেপে ফিরুন')}
        </button>
      </div>}
      {recordService==='travel'&&<div role="status" data-testid="travel-tax-drilldown-notice"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-taxpay-border bg-taxpay-surface-subtle p-4 text-sm text-taxpay-text">
        <p>{txt('Travel tax payments are listed in the authorized Travel & earlier saved payment records section below rather than the income-tax simulator table.','ভ্রমণ করের পেমেন্ট আয়কর সিমুলেটর সারণির পরিবর্তে নিচের অনুমোদিত ভ্রমণ ও সংরক্ষিত পেমেন্ট রেকর্ড অংশে দেখানো হয়।')}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={jumpToTravelRecords}
            className="min-h-11 rounded-lg bg-taxpay-primary px-4 text-sm font-semibold text-white">
            {txt('View Travel tax records','ভ্রমণ করের রেকর্ড দেখুন')}
          </button>
          <button type="button" onClick={()=>setRecordService('all')}
            className="min-h-11 rounded-lg border border-taxpay-border bg-white px-3 text-sm font-semibold text-taxpay-primary">
            {txt('Show income-tax records','আয়কর রেকর্ড দেখুন')}
          </button>
        </div>
      </div>}
      {loading?<TaxPayTableState>{txt('Loading transactions…','লেনদেন লোড হচ্ছে…')}</TaxPayTableState>:
       loadError?<TaxPayTableState tone="error"
         title={txt('Unable to load transactions.','লেনদেন লোড করা যায়নি।')}
         action={<button type="button" onClick={()=>setRevision(n=>n+1)} className="min-h-11 rounded-lg border border-taxpay-border bg-white px-4 text-sm font-semibold text-taxpay-primary hover:bg-taxpay-light">
           {txt('Retry','আবার চেষ্টা করুন')}</button>}/>:
       rows.length===0?<TaxPayTableState>{txt('No transactions yet.','এখনো কোনো লেনদেন নেই।')}</TaxPayTableState>:
       visibleRows.length===0?<TaxPayTableState>{recordService==='travel'
         ?txt('Income-tax simulator records are hidden while Travel tax is selected. Use the Travel tax records section below or clear the service filter.','ভ্রমণ কর নির্বাচিত থাকায় আয়কর সিমুলেটর রেকর্ড লুকানো আছে। নিচের ভ্রমণ করের রেকর্ড অংশ দেখুন অথবা সেবার ফিল্টার মুছুন।')
         :txt('No transactions match your filters.','ফিল্টারে কোনো লেনদেন নেই।')}</TaxPayTableState>:
       <TaxPayTransactionGrid language={language} rows={visibleRows} getRowKey={tx=>tx.transactionId}
         ariaLabel={txt('Transactions','লেনদেন')} testId="signed-in-payment-activity-table"
         mobileTestId="signed-in-payment-activity-cards" onViewRow={setSelectedPayment}
          cells={{
           head:tx=><TransactionSummaryCell language={language} values={[...new Set(tx.allocations.map(a=>recordedActivityCategoryLabel(a.category,language)))]} reference={tx.id}/>,
           date:tx=><div className="space-y-1"><time dateTime={tx.createdAt}>{formatUiDateTime(tx.createdAt,language,{fallback:txt('Not recorded','তথ্য নেই')})}</time><TransactionSummaryCell language={language} values={[...new Set(tx.allocations.map(a=>transactionYearLabel(a.assessmentYear,language)))]}/></div>,
           by:tx=><TransactionPartyCell language={language} parties={tx.payer?[{name:tx.payer}]:[]}/>,
           for:tx=><TransactionPartyCell language={language} parties={[...new Set(tx.allocations.map(a=>a.beneficiary))].map(beneficiary=>({name:allocationDisplayName(beneficiary),tin:allocationTin(beneficiary)}))}/>,
           status:tx=><div className="space-y-1"><p className="font-semibold">{paymentStatusLabel(tx.state,language,true)}</p><p className="text-sm text-taxpay-muted">{txt('Office review: ','অফিস পর্যালোচনা: ')}{paymentReviewStatusLabel(tx.reviewStatus,language)}</p></div>,
           amount:tx=><p className="whitespace-nowrap font-semibold tabular-nums">{formatSimulatedAmount(tx.allocations.reduce((sum,a)=>sum+a.amountMinor,0),language)}</p>
         }}/>}

      <TaxPayOfficeRegisterFooter shown={visibleRows.length} total={scopedRows.length}
        labels={{showing:txt('Showing','দেখানো হচ্ছে'),of:txt('of','মোট'),records:txt('records','রেকর্ড')}}/>
    </section>
    {selectedPayment&&<TaxPayModal
      title={txt('Payment details','পেমেন্টের বিবরণ')}
      onClose={()=>setSelectedPayment(null)} hideFooter className="taxpayer-transaction-detail">
      <PaymentLifecycleDetails language={language} record={{
        reference:selectedPayment.id,
        transactionId:selectedPayment.transactionId,
        payerName:selectedPayment.payer,
        taxpayerName:selectedPayment.allocations.length===1?allocationDisplayName(selectedPayment.allocations[0].beneficiary):undefined,
        assessmentYear:[...new Set(selectedPayment.allocations.map(a=>transactionYearLabel(a.assessmentYear,language)))].join(', '),
        paymentType:[...new Set(selectedPayment.allocations.map(a=>recordedActivityCategoryLabel(a.category,language)))].join(', '),
        amountMinor:selectedPayment.totalMinor,createdAt:selectedPayment.createdAt,
        status:selectedPayment.state,financialReceiptStatus:txt('Not verified','যাচাই হয়নি'),
        taxCreditStatus:txt('Not verified','যাচাই হয়নি'),source:'TaxPay SQL',
        ...lifecycleParts(selectedPayment)
      }}/>
      <section className="mt-4 rounded-lg border border-taxpay-border p-3" aria-label={txt('Allocation identities','বরাদ্দের পরিচয়')}><ul className="divide-y divide-taxpay-border">{selectedPayment.allocations.map(a=><li key={a.id} className="py-2 text-sm">{allocationLabel(a.beneficiary)} · {recordedActivityCategoryLabel(a.category,language)} · {transactionYearLabel(a.assessmentYear,language)} · {formatSimulatedAmount(a.amountMinor,language)}</li>)}</ul></section>
      <div className="mt-4 flex flex-wrap justify-end gap-2">
        {canPayAgain(selectedPayment,id??'',view)&&<button type="button" data-testid="pay-again-details" onClick={()=>payAgain(selectedPayment)}
          className="min-h-11 rounded-lg border border-taxpay-border px-4 text-sm text-taxpay-primary">
          {txt('Pay again','আবার পরিশোধ')}
        </button>}
        <button type="button" onClick={()=>{const reference=selectedPayment.id;setSelectedPayment(null);navigate('corrections',{originalReference:reference});}}
          className="min-h-11 rounded-lg border border-taxpay-border px-4 text-sm text-taxpay-primary">
          {txt('Request correction','সংশোধনের আবেদন')}
        </button>
      </div>
    </TaxPayModal>}
  </TaxpayerPageShell>;
};
