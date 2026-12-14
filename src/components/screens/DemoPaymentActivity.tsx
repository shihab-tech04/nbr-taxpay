import {TaxPayTransactionGrid,TransactionPartyCell,TransactionSummaryCell} from '../ui/TaxPayTransactionGrid';
import React,{useCallback,useEffect,useState} from 'react';
import {recordedActivityCategoryLabel} from '../../services/activityRecordedCategory';
import {useTaxState} from '../../services/taxState';
import {useAccountIdentity} from '../../services/accountIdentity';
import {createPaymentHistoryRefresh} from '../../services/paymentHistoryRefresh';
import {getStorySessionId,persistSimulatedPayment} from '../../services/simulatedPaymentStory';
import {parsePaymentPrefill} from '../../services/paymentPrefill';
import {usePreviewCorrectionRegister} from '../../services/previewCorrections';
import {
  buildPaymentStatusHistory,
  matchLinkedCasesForTransaction,
  resolvePaymentLifecycleStatus,
  type CanonicalPaymentStatus,
} from '../../services/paymentStatusLifecycle';
import {PaymentStatusBadge} from '../ui/PaymentStatusBadge';
import {copyPreviousPayment,CURRENT_PAY_AGAIN_YEAR,PAY_AGAIN_YEAR_OPTIONS} from '../../services/payAgain';
import {DEMO_USERS,type DemoUserId} from '../../data/demoUsers';
import {sampleTinForUserNumber} from '../../data/sampleTinSuggestions';
import {loadBeneficiaries,type Beneficiary} from '../../services/beneficiaries';
import {beneficiaryFinalTagLabel} from '../../services/beneficiaryTags';
import {beneficiaryNameForDisplay} from '../../services/beneficiaryNames';
import {maskTransactionName,maskTransactionTin,transactionBeneficiaryFallback,recordedTransactionYears,transactionYearLabel} from '../../services/transactionTableSummary';
import {PAYMENT_TAG_GROUPS,paymentTagGroupLabels,paymentTagGroupForTin,type PaymentTagGroup} from '../../services/beneficiaryPaymentTags';
import {activeAuthorizationFor,getHostedAuthorizations} from '../../services/hostedDemoAuthorizations';
import {TaxpayerActivityTabs, TaxpayerPageHeading, TaxpayerPageShell, TaxpayerTabBar} from '../layout/TaxpayerPageStructure';
import {TaxPayTableState,TaxPayActiveFilterChips,TaxPayOfficeRegisterToolbar,TaxPayOfficeRegisterFilters,TaxPayOfficeRegisterFooter,TaxPayAssessmentYearFilter} from '../ui/TaxPayDataTable';
import {formatUiDateTime} from '../../utils/timeFormat';
import {countActiveTableFilters,downloadTableCsv} from '../../utils/unifiedTableHelpers';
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
  simulationUsers,simulationCategories,loadSimulationHistory,submitSimulatedPayment,
  parseSimulatedAmount,formatSimulatedAmount,getBoundSimulationUser,getPrivateSimulationHistory,submitPrivateSimulationPayment,getDemoStoryPaymentHistory,
  type SimulationUser,type SimulationCategory,type SimulationTransaction,type SimulationLine
} from '../../services/simulatedPaymentsApi';
import { PaymentActivityWizard, type EditableActivityLine } from './payment-activity/PaymentActivityWizard';
import { PaymentActivityDetailModal } from './payment-activity/PaymentActivityDetailModal';
import {UiButton, UiSelect} from '../ui/Controls';

/** The shared API contract can include user IDs without local fictional profiles.
 * Preview-only paths must never manufacture TINs or call the 30-profile reader
 * for those users. Real authenticated SQL journeys retain all contract IDs. */
const isDefinedDemoUser=(user:SimulationUser):user is DemoUserId=>
  Object.prototype.hasOwnProperty.call(DEMO_USERS,user);
type EditableLine=EditableActivityLine;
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
  const previewCases=usePreviewCorrectionRegister(previewMode?(previewAccount?.id??null):null,previewMode);
  const linkedCasesForTx=(tx:SimulationTransaction)=>previewCases.phase==='ready'
    ?matchLinkedCasesForTransaction(previewCases.rows,{paymentId:tx.transactionId,reference:tx.id})
    :[];
  const resolveTxStatus=(tx:SimulationTransaction):CanonicalPaymentStatus=>{
    const cases=linkedCasesForTx(tx);
    if(cases.length>0)return resolvePaymentLifecycleStatus(cases);
    return 'RECORDED';
  };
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
  const [recordMonth,setRecordMonth]=useState('all');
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
    window.addEventListener('taxpay:received-notices-changed',invalidate);
    window.addEventListener('taxpay:preview-corrections-changed',invalidate);
    window.addEventListener('taxpay:correction-notices-changed',invalidate);
    queue.refresh();
    const timer=window.setInterval(queue.poll,7000);
    return()=>{queue.dispose();window.removeEventListener('taxpay:story-payments-recovered',invalidate);window.removeEventListener('taxpay:received-notices-changed',invalidate);window.removeEventListener('taxpay:preview-corrections-changed',invalidate);window.removeEventListener('taxpay:correction-notices-changed',invalidate);window.clearInterval(timer);};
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
    window.addEventListener('taxpay:received-notices-changed',invalidate);
    window.addEventListener('taxpay:preview-corrections-changed',invalidate);
    window.addEventListener('taxpay:correction-notices-changed',invalidate);
    queue.refresh();
    const timer=window.setInterval(queue.poll,7000);
    return()=>{queue.dispose();window.removeEventListener('taxpay:story-payments-recovered',invalidate);window.removeEventListener('taxpay:received-notices-changed',invalidate);window.removeEventListener('taxpay:preview-corrections-changed',invalidate);window.removeEventListener('taxpay:correction-notices-changed',invalidate);window.clearInterval(timer);};
  },[id,view,revision,previewMode,historyViewChosen]);

  useEffect(()=>{
    let active=true;
    if(!id){setSavedTags({status:'loading',people:[]});return()=>{active=false;};}
    const loadSaved=()=>{
      setSavedTags({status:'loading',people:[]});
      void loadBeneficiaries(authenticatedUser?.id??null).then(result=>{
        if(active)setSavedTags({status:'ready',people:result.people});
      }).catch(()=>{if(active)setSavedTags({status:'error',people:[]});});
    };
    loadSaved();
    const onBeneficiariesChanged=()=>{if(active)loadSaved();};
    window.addEventListener('taxpay:beneficiaries-changed',onBeneficiariesChanged);
    return()=>{active=false;window.removeEventListener('taxpay:beneficiaries-changed',onBeneficiariesChanged);};
  },[id,authenticatedUser?.id,revision]);
  const allocationTin=(beneficiary:SimulationUser)=>{
    if(typeof beneficiary!=='string'||!beneficiary.trim())return null;
    const external=/^SAVED_TIN:([0-9]{12,13})$/.exec(beneficiary);
    if(external)return external[1];
    const match=/^user([0-9]+)$/.exec(beneficiary);
    return match?(sampleTinForUserNumber(Number(match[1]))??(isDefinedDemoUser(beneficiary)?DEMO_USERS[beneficiary].tin:null)):null;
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
      {canOpen?<UiButton type="button" variant="quiet" className="min-h-9 !px-0 !py-0 text-sm hover:bg-transparent hover:underline"
        onClick={event=>{event.stopPropagation();navigate('beneficiaries',{openBeneficiaryTin:person!.tin,returnTo:'history'});}}
        aria-label={txt('Open beneficiary profile for ','উপকারভোগীর প্রোফাইল খুলুন: ')+name}>{name}</UiButton>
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
        if(typeof window!=='undefined'){
          window.dispatchEvent(new Event('taxpay:story-payments-recovered'));
          window.dispatchEvent(new Event('taxpay:received-notices-changed'));
        }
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
      if(typeof window!=='undefined'){
        window.dispatchEvent(new Event('taxpay:story-payments-recovered'));
        window.dispatchEvent(new Event('taxpay:received-notices-changed'));
      }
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
      actions={<UiButton type="button" variant="primary" className="px-5" onClick={()=>navigate('taxpayer_login')}>{txt('Log in','লগইন')}</UiButton>}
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
  const availableRecordMonths=[...new Set(scopedRows.map(tx=>String(tx.createdAt||'').slice(0,7)).filter(value=>/^20\d{2}-(0[1-9]|1[0-2])$/.test(value)))].sort((a,b)=>b.localeCompare(a));
  const needle=recordQuery.trim().toLocaleLowerCase();
  const availableRecipients=[...new Set(scopedRows.flatMap(tx=>tx.allocations.map(a=>a.beneficiary)).filter(value=>typeof value==='string'&&value.trim().length>0))].sort();
  const visibleRows=scopedRows.filter(tx=>{
    if(recordMonth!=='all'&&!String(tx.createdAt||'').startsWith(recordMonth))return false;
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

    <PaymentActivityWizard
      language={language}
      id={id}
      previewMode={previewMode}
      permittedBeneficiaries={permittedBeneficiaries}
      paymentStage={paymentStage}
      parentCategory={parentCategory}
      lines={lines}
      saving={saving}
      submitMessage={submitMessage}
      completedReference={completedReference}
      payAgainSource={payAgainSource}
      isDefinedDemoUser={isDefinedDemoUser}
      onChooseCategory={chooseCategory}
      onSetPaymentStage={setPaymentStage}
      onModifyLine={modify}
      onAddLine={addLine}
      onRemoveLine={removeLine}
      onSubmit={e => void submit(e)}
      onResetAfterSuccess={() => { setPaymentStage(0); setSubmitMessage(''); }}
    />

    <TaxpayerTabBar
      ariaLabel={txt('History perspective','ইতিহাসের ধরন')}
      items={(['beneficiary','payer'] as const).map(mode=>({
        id:mode,
        label:mode==='beneficiary'?txt('Payments allocated to me','আমার হিসাবে বরাদ্দ'):txt('Payments I initiated','আমার শুরু করা পেমেন্ট'),
        active:view===mode,
        onSelect:()=>{setHistoryViewChosen(true);setView(mode);},
      }))}
    />
    <section className="space-y-3 taxpay-office-register-frame" data-testid="signed-in-payment-activity" aria-label={txt('Transaction history','লেনদেনের ইতিহাস')}>
      <TaxPayOfficeRegisterToolbar language={language} title={txt('Transaction history','লেনদেনের ইতিহাস')}
        count={visibleRows.length} total={rows.length} countLabel={txt('records','রেকর্ড')}
        searchValue={recordQuery} onSearchChange={setRecordQuery}
        searchLabel={txt('Search transactions','লেনদেন খুঁজুন')}
        searchPlaceholder={txt('Reference or name','রেফারেন্স বা নাম')}
        filtersOpen={recordFiltersExpanded} onToggleFilters={()=>setRecordFiltersExpanded(open=>!open)}
        filterLabel={txt('Filter','ফিল্টার')}
        activeFilterCount={countActiveTableFilters([recordYear,recordMonth,recordService,recordBeneficiary,recordTag,recordRecipientTin])}
        onDownload={()=>downloadTableCsv(
          'Sohojkor_transaction_history.csv',
          [txt('Reference','রেফারেন্স'),txt('Payment head','পেমেন্ট খাত'),txt('Assessment year','করবর্ষ'),txt('Date','তারিখ'),txt('Paid by','পরিশোধকারী'),txt('Paid for','উপকারভোগী'),txt('Amount (৳)','পরিমাণ (৳)')],
          visibleRows.map(tx=>[
            tx.id,
            [...new Set(tx.allocations.map(a=>recordedActivityCategoryLabel(a.category,language)))].join('; '),
            [...new Set(tx.allocations.map(a=>transactionYearLabel(a.assessmentYear,language)))].join('; '),
            formatUiDateTime(tx.createdAt,language,{fallback:txt('Not recorded','তথ্য নেই')}),
            tx.payer,
            [...new Set(tx.allocations.map(a=>allocationDisplayName(a.beneficiary)))].join('; '),
            formatSimulatedAmount(tx.allocations.reduce((sum,a)=>sum+a.amountMinor,0),language),
          ]),
        )}
        downloadLabel={txt('Download transactions CSV','লেনদেনের CSV ডাউনলোড')}
        downloadDisabled={loading||Boolean(loadError)||visibleRows.length===0}/>
      <TaxPayOfficeRegisterFilters open={recordFiltersExpanded} className="taxpay-record-page-filters">
        <TaxPayAssessmentYearFilter
          language={language}
          value={recordYear}
          options={availableRecordYears}
          ariaLabel={txt('Filter transactions by year','করবর্ষ অনুযায়ী লেনদেন ফিল্টার')}
          onChange={setRecordYear}
        />
        <label className="taxpayer-transaction-filter"><span>{txt('Month','মাস')}</span>
          <UiSelect value={recordMonth} onChange={event=>setRecordMonth(event.target.value)}
            aria-label={txt('Filter transactions by month','মাস অনুযায়ী লেনদেন ফিল্টার')}>
            <option value="all">{txt('All months','সব মাস')}</option>
            {availableRecordMonths.map(month=><option key={month} value={month}>{month}</option>)}
          </UiSelect></label>
        <label className="taxpayer-transaction-filter"><span>{txt('Tax type','করের ধরন')}</span>
          <UiSelect value={recordService} onChange={event=>setRecordService(event.target.value as DrilldownServiceFilter)}
            aria-label={txt('Filter transactions by tax type','করের ধরন অনুযায়ী লেনদেন ফিল্টার')}>
            <option value="all">{txt('All tax types','সব করের ধরন')}</option>
            <option value="income">{txt('Tax with return','রিটার্নের সঙ্গে কর')}</option>
            <option value="ait">{txt('Advance tax','অগ্রিম কর')}</option>
            <option value="tds">{txt('Source tax','উৎসে কর')}</option>
            <option value="other">{txt('Other Tax','অন্যান্য কর')}</option>
            <option value="travel">{txt('Travel tax','ভ্রমণ কর')}</option>
          </UiSelect></label>
        <label className="taxpayer-transaction-filter"><span>{txt('Beneficiary','উপকারভোগী')}</span>
          <UiSelect value={recordBeneficiary} onChange={e=>setRecordBeneficiary(e.target.value)}
            aria-label={txt('Filter transactions by beneficiary','উপকারভোগী অনুযায়ী লেনদেন ফিল্টার')}>
            <option value="all">{txt('All beneficiaries','সব উপকারভোগী')}</option>
            {availableRecipients.map(beneficiary=><option key={beneficiary} value={beneficiary}>{allocationDisplayName(beneficiary)}</option>)}
          </UiSelect>
        </label>
        <label className="taxpayer-transaction-filter"><span>{txt('Beneficiary tag','উপকারভোগীর ট্যাগ')}</span>
          <UiSelect value={recordTag} onChange={event=>setRecordTag(event.target.value as DrilldownTagFilter)}
            aria-label={txt('Filter transactions by beneficiary tag','উপকারভোগীর ট্যাগ দিয়ে লেনদেন ফিল্টার')}>
            <option value="all">{txt('All tags','সব ট্যাগ')}</option>
            <option value="own">{txt('Own tax','নিজের কর')}</option>
            {PAYMENT_TAG_GROUPS.map(group=><option key={group} value={group}>{paymentTagGroupLabels[group][language]}</option>)}
          </UiSelect></label>
      </TaxPayOfficeRegisterFilters>
      <TaxPayActiveFilterChips language={language} clearLabel={txt('Clear filters','ফিল্টার মুছুন')}
        onClear={()=>{setRecordQuery('');setRecordYear('all');setRecordMonth('all');setRecordTag('all');setRecordBeneficiary('all');setRecordRecipientTin(null);setRecordService('all');}}
        filters={[
          ...(recordQuery.trim()?[{key:'search',label:txt('Search: ','অনুসন্ধান: ')+maskTransactionName(recordQuery.trim()),onRemove:()=>setRecordQuery('')}]:[]),
          ...(recordYear!=='all'?[{key:'year',label:recordYear,onRemove:()=>setRecordYear('all')}]:[]),
          ...(recordMonth!=='all'?[{key:'month',label:recordMonth,onRemove:()=>setRecordMonth('all')}]:[]),
          ...(recordTag!=='all'?[{key:'tag',label:recordTag==='own'?txt('Own tax','নিজের কর'):paymentTagGroupLabels[recordTag][language],onRemove:()=>setRecordTag('all')}]:[]),
          ...(recordBeneficiary!=='all'?[{key:'beneficiary',label:allocationDisplayName(recordBeneficiary as SimulationUser),onRemove:()=>setRecordBeneficiary('all')}]:[]),
          ...(recordRecipientTin?[{key:'recipient-tin',label:maskTransactionTin(recordRecipientTin),onRemove:()=>setRecordRecipientTin(null)}]:[]),
          ...(recordService!=='all'?[{key:'service',label:serviceDrilldownLabel(recordService,language),onRemove:()=>setRecordService('all')}]:[])
        ]}/>
      {fromDashboardDrilldown&&<div className="flex flex-wrap items-center gap-2">
        <UiButton type="button" variant="outline" onClick={()=>navigate('taxpayer_home')}
          className="px-3 text-sm">
          {txt('← Back to overview','← সারসংক্ষেপে ফিরুন')}
        </UiButton>
      </div>}
      {recordService==='travel'&&<div role="status" data-testid="travel-tax-drilldown-notice"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-taxpay-border bg-taxpay-surface-subtle p-4 text-sm text-taxpay-text">
        <p>{txt('Travel tax payments are listed in the authorized Travel & earlier saved payment records section below rather than the income-tax simulator table.','ভ্রমণ করের পেমেন্ট আয়কর সিমুলেটর সারণির পরিবর্তে নিচের অনুমোদিত ভ্রমণ ও সংরক্ষিত পেমেন্ট রেকর্ড অংশে দেখানো হয়।')}</p>
        <div className="flex flex-wrap gap-2">
          <UiButton type="button" variant="primary" onClick={jumpToTravelRecords}
            className="text-sm">
            {txt('View Travel tax records','ভ্রমণ করের রেকর্ড দেখুন')}
          </UiButton>
          <UiButton type="button" variant="outline" onClick={()=>setRecordService('all')}
            className="px-3 text-sm">
            {txt('Show income-tax records','আয়কর রেকর্ড দেখুন')}
          </UiButton>
        </div>
      </div>}
      {loading?<TaxPayTableState>{txt('Loading transactions…','লেনদেন লোড হচ্ছে…')}</TaxPayTableState>:
       loadError?<TaxPayTableState tone="error"
         title={txt('Unable to load transactions.','লেনদেন লোড করা যায়নি।')}
         action={<UiButton type="button" variant="outline" onClick={()=>setRevision(n=>n+1)} className="text-sm">
           {txt('Retry','আবার চেষ্টা করুন')}</UiButton>}/>:
       rows.length===0?<TaxPayTableState>{txt('No transactions yet.','এখনো কোনো লেনদেন নেই।')}</TaxPayTableState>:
       visibleRows.length===0?<TaxPayTableState>{recordService==='travel'
         ?txt('Income-tax simulator records are hidden while Travel tax is selected. Use the Travel tax records section below or clear the service filter.','ভ্রমণ কর নির্বাচিত থাকায় আয়কর সিমুলেটর রেকর্ড লুকানো আছে। নিচের ভ্রমণ করের রেকর্ড অংশ দেখুন অথবা সেবার ফিল্টার মুছুন।')
         :txt('No transactions match your filters.','ফিল্টারে কোনো লেনদেন নেই।')}</TaxPayTableState>:
       <TaxPayTransactionGrid language={language} rows={visibleRows} getRowKey={tx=>tx.transactionId}
         ariaLabel={txt('Transactions','লেনদেন')} testId="signed-in-payment-activity-table"
         mobileTestId="signed-in-payment-activity-cards" onViewRow={setSelectedPayment}
          cells={{
           head:tx=><TransactionSummaryCell language={language} values={[...new Set(tx.allocations.map(a=>recordedActivityCategoryLabel(a.category,language)))]}/>,
           date:tx=><div className="space-y-1"><time dateTime={tx.createdAt}>{formatUiDateTime(tx.createdAt,language,{fallback:txt('Not recorded','তথ্য নেই')})}</time><TransactionSummaryCell language={language} values={[...new Set(tx.allocations.map(a=>transactionYearLabel(a.assessmentYear,language)))]}/></div>,
           by:tx=><TransactionPartyCell language={language} parties={tx.payer?[{name:tx.payer}]:[]}/>,
           for:tx=><TransactionPartyCell language={language} parties={[...new Set(tx.allocations.map(a=>a.beneficiary))].map(beneficiary=>({name:allocationDisplayName(beneficiary),tin:allocationTin(beneficiary)}))}/>,
           status:tx=><PaymentStatusBadge status={resolveTxStatus(tx)} language={language}/>,
           amount:tx=><p className="whitespace-nowrap font-semibold tabular-nums">{formatSimulatedAmount(tx.allocations.reduce((sum,a)=>sum+a.amountMinor,0),language)}</p>
         }}/>}

      <TaxPayOfficeRegisterFooter shown={visibleRows.length} total={scopedRows.length}
        labels={{showing:txt('Showing','দেখানো হচ্ছে'),of:txt('of','মোট'),records:txt('records','রেকর্ড')}}/>
    </section>
    {selectedPayment && (
      <PaymentActivityDetailModal
        language={language}
        selectedPayment={selectedPayment}
        userId={id}
        view={view}
        allocationDisplayName={allocationDisplayName}
        allocationLabel={allocationLabel}
        lifecycleParts={lifecycleParts}
        currentStatus={resolveTxStatus(selectedPayment)}
        statusHistory={buildPaymentStatusHistory({
          paymentRecordedAt: selectedPayment.createdAt,
          paymentReference: selectedPayment.id,
          cases: linkedCasesForTx(selectedPayment),
        }, language)}
        onClose={() => setSelectedPayment(null)}
        onPayAgain={payAgain}
        onRequestCorrection={reference => {
          setSelectedPayment(null);
          navigate('corrections', { originalReference: reference });
        }}
      />
    )}
  </TaxpayerPageShell>;
};
