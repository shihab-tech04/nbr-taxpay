import React,{useEffect,useMemo,useState} from 'react';
import {useTaxState} from '../../services/taxState';
import {useAccountIdentity} from '../../services/accountIdentity';
import {usePaymentAccountProfile} from '../../services/paymentAccountProfile';
import {TaxpayerPageHeading, TaxpayerPageShell} from '../layout/TaxpayerPageStructure';
import {DemoServiceRecordsPanel} from './DemoServiceRecordsPanel';
import {
  getBoundSimulationUser,getDemoStoryPaymentHistory,getPrivateSimulationHistory,
  simulationCategoryLabels,type SimulationTransaction
} from '../../services/simulatedPaymentsApi';
import {EventBasedTaxLedger,PaymentLifecycleDetails,type TaxAccountEvent,type PaymentLifecycleRecord} from './EventBasedTaxLedger';
import {TaxPayModal} from '../ui/TaxPayModal';
import {escapeLedgerCsvCell,loadExternalLedgerEvents} from '../../services/externalLedgerRecords';
import {taxTypeFromRecordedCategory} from '../../services/ledgerRecordedTaxType';
import {TaxPayOfficeRegisterFooter,TaxPayOfficeRegisterToolbar,TaxPayTableState} from '../ui/TaxPayDataTable';
import {recordedActivityCategoryLabel} from '../../services/activityRecordedCategory';
import {UiButton} from '../ui/Controls';

function projectRecordedEvents(rows:readonly SimulationTransaction[],language:'en'|'bn'):TaxAccountEvent[]{
  const tr=(en:string,bn:string)=>language==='bn'?bn:en;
  return rows.flatMap(tx=>{
    // Each allocation owns its assessment year and amount. A mixed-year payment
    // must never be hidden under "Multiple years" or counted against the wrong AY.
    const lines=tx.allocations.length?tx.allocations:[{
      id:'unallocated',assessmentYear:tr('Unavailable','পাওয়া যায়নি'),amountMinor:tx.totalMinor,category:'UNALLOCATED'
    }];
    const recorded=tx.events.length?tx.events:[{
      id:'payment-record',occurredAt:tx.createdAt,
      action:'PAYMENT_RECORD_PRESENT',note:tr('Payment record present in SQL','SQL-এ পেমেন্ট রেকর্ড সংরক্ষিত আছে')
    }];
    return recorded.flatMap(event=>lines.map((line,index)=>({
      id:tx.transactionId+':'+event.id+':'+line.id+':'+index,
      occurredAt:event.occurredAt,
      code:event.action,
      title:event.action.replaceAll('_',' ').toLowerCase().replace(/^./,c=>c.toUpperCase()),
      assessmentYear:line.assessmentYear,
      component:recordedActivityCategoryLabel(line.category,language),
      taxType:taxTypeFromRecordedCategory(line.category,language),
      amountMinor:line.amountMinor,
      // Recording a payment event never establishes a tax liability or credit.
      effectMinor:null,
      balanceAfterMinor:null,
      actor:tr('Not recorded','নথিভুক্ত নয়'),
      source:tr('Sohojkor payment event','সহজকর পেমেন্ট ইভেন্ট'),
      payerName:tx.payer,
      taxpayerName:'beneficiary' in line&&typeof line.beneficiary==='string'?line.beneficiary:undefined,
      taxEventId:undefined,
      paymentId:tx.transactionId,
      reference:tx.id,
      status:tx.state,
      reason:event.note,
      linkedReferences:[tx.id,tx.transactionId,line.id]
    })));
  });
}
function paymentRecord(tx:SimulationTransaction,language:'en'|'bn'):PaymentLifecycleRecord{
  const tr=(en:string,bn:string)=>language==='bn'?bn:en;
  return {
    reference:tx.id,transactionId:tx.transactionId,payerName:tx.payer,
    assessmentYear:[...new Set(tx.allocations.map(a=>a.assessmentYear))].join(', '),
    paymentType:[...new Set(tx.allocations.map(a=>simulationCategoryLabels[a.category]?.[language]||a.category))].join(', '),
    amountMinor:tx.totalMinor,createdAt:tx.createdAt,status:tx.state,
    financialReceiptStatus:tr('Not verified','যাচাই হয়নি'),taxCreditStatus:tr('Not verified','যাচাই হয়নি'),
    source:tr('Sohojkor payment event','সহজকর পেমেন্ট ইভেন্ট'),
    events:tx.events.map(e=>({id:String(e.id),title:e.action.replaceAll('_',' '),
      occurredAt:e.occurredAt,source:tr('Sohojkor SQL','সহজকর SQL'),note:e.note})),
    allocations:tx.allocations.map(a=>({id:a.id,title:a.beneficiary+' · '+(simulationCategoryLabels[a.category]?.[language]||a.category),
      assessmentYear:a.assessmentYear,amountMinor:a.amountMinor}))
  };
}
export const TaxLedger:React.FC=()=>{
  const {language,previewAccount}=useTaxState();
  const {user:authenticatedUser,loading:identityPending}=useAccountIdentity();
  const profileSnapshot=usePaymentAccountProfile(authenticatedUser?.id??null,previewAccount);
  const boundProfile=profileSnapshot.status==='ready'?profileSnapshot.profile:null;
  const [snapshot,setSnapshot]=useState<{key:string;rows:SimulationTransaction[];state:'loading'|'ready'|'error';error:string}>({
    key:'',rows:[],state:'loading',error:''
  });
  const [revision,setRevision]=useState(0);
  const [externalSnapshot,setExternalSnapshot]=useState<{key:string;events:TaxAccountEvent[];state:'loading'|'ready'|'unavailable'|'error'}>({key:'',events:[],state:'loading'});
  const [selected,setSelected]=useState<PaymentLifecycleRecord|null>(null);
  const bn=language==='bn',t=(en:string,other:string)=>bn?other:en;
  const ownerKey=authenticatedUser?'auth:'+authenticatedUser.id:previewAccount?'preview:'+previewAccount.id:'unbound';
  useEffect(()=>{
    let live=true;
    setSnapshot({key:ownerKey,rows:[],state:'loading',error:''});
    setSelected(null);
    const scopeBeneficiaryRows=(profileId:string,rows:readonly SimulationTransaction[])=>
      rows.flatMap(tx=>{
        if(tx.payer===profileId)return [tx];
        const own=tx.allocations.filter(a=>a.beneficiary===profileId);
        if(!own.length)return [];
        const totalMinor=own.reduce((sum,a)=>sum+a.amountMinor,0);
        return [{...tx,allocations:own,totalMinor}];
      });
    async function load(){
      if(authenticatedUser){
        // Do not read public user IDs as a substitute for a signed-in, owner-scoped query.
        let profileId:string;
        try { profileId=await getBoundSimulationUser(); }
        catch(error) {
          if(error instanceof Error && error.message.includes('No approved synthetic profile binding'))return [];
          throw error;
        }
        const [payer,beneficiary]=await Promise.all([
          getPrivateSimulationHistory('payer'),getPrivateSimulationHistory('beneficiary')
        ]);
        const keyed=new Map<string,SimulationTransaction>();
        [...scopeBeneficiaryRows(profileId,beneficiary),...payer].forEach(tx=>keyed.set(tx.transactionId,tx));
        return [...keyed.values()];
      }
      if(previewAccount){
        const [payer,beneficiary]=await Promise.all([
          getDemoStoryPaymentHistory(previewAccount.id,'payer'),
          getDemoStoryPaymentHistory(previewAccount.id,'beneficiary')
        ]);
        const keyed=new Map<string,SimulationTransaction>();
        [...scopeBeneficiaryRows(previewAccount.id,beneficiary),...payer].forEach(tx=>keyed.set(tx.transactionId,tx));
        return [...keyed.values()];
      }
      return [];
    }
    void load().then(rows=>{if(live)setSnapshot({key:ownerKey,rows,state:'ready',error:''});})
      .catch(error=>{if(live)setSnapshot({key:ownerKey,rows:[],state:'error',
        error:error instanceof Error?error.message:t('History unavailable','ইতিহাস পাওয়া যাচ্ছে না')});});
    const onRecovered=()=>{if(live)setRevision(v=>v+1);};
    window.addEventListener('taxpay:story-payments-recovered',onRecovered);
    window.addEventListener('taxpay:received-notices-changed',onRecovered);
    window.addEventListener('taxpay:preview-corrections-changed',onRecovered);
    window.addEventListener('taxpay:correction-notices-changed',onRecovered);
    return()=>{
      live=false;
      window.removeEventListener('taxpay:story-payments-recovered',onRecovered);
      window.removeEventListener('taxpay:received-notices-changed',onRecovered);
      window.removeEventListener('taxpay:preview-corrections-changed',onRecovered);
      window.removeEventListener('taxpay:correction-notices-changed',onRecovered);
    };
  },[ownerKey,revision]);
  useEffect(()=>{
    let active=true;
    const key=ownerKey+':'+language;
    setExternalSnapshot({key,events:[],state:'loading'});
    if(!authenticatedUser){
      setExternalSnapshot({key,events:[],state:'unavailable'});
      return()=>{active=false;};
    }
    void loadExternalLedgerEvents(authenticatedUser.id,language).then(events=>{
      if(active)setExternalSnapshot({key,events,state:'ready'});
    }).catch(error=>{
      if(!active)return;
      // Existing deployments without the Phase 5 migration must keep the
      // Sohojkor ledger available, without implying the external feed is live.
      const code=(error as {code?:string})?.code;
      const state=code==='PGRST205'||code==='42P01'?'unavailable':'error';
      setExternalSnapshot({key,events:[],state});
    });
    return()=>{active=false;};
  },[ownerKey,language,revision]);
  const state=snapshot.key===ownerKey?snapshot:{key:ownerKey,rows:[],state:'loading' as const,error:''};
  const external=externalSnapshot.key===ownerKey+':'+language
    ?externalSnapshot:{key:'',events:[],state:'loading' as const};
  const events=useMemo(()=>[...projectRecordedEvents(state.rows,language),...external.events.map(event=>
    event.sourceCode&&event.taxpayerTin&&boundProfile?.tin===event.taxpayerTin
      ?{...event,taxpayerName:language==='bn'?boundProfile.nameBn:boundProfile.nameEn}:event)],
    [state.rows,language,external.events,boundProfile]);
  const exportLedger=()=>{
    if((state.state!=='ready'&&external.state!=='ready')||!events.length)return;
    const headers=['Date','Source','Dhara','Assessment year','Tax head','Event','Source status','Recorded amount (paisa)','Confirmed credit effect (paisa)','Challan','Reference','Credit evidence'];
    const lines=events.map(e=>[e.occurredAt,e.source,e.dhara,e.assessmentYear,e.component,e.code,e.status,
      e.creditEvidenceStatus==='OFFICIAL_POSTING'?null:e.amountMinor,e.effectMinor,e.challanNo,e.reference,e.creditEvidenceStatus].map(escapeLedgerCsvCell).join(','));
    const blob=new Blob(['\uFEFF',headers.map(escapeLedgerCsvCell).join(','),'\r\n',lines.join('\r\n')],{type:'text/csv;charset=utf-8'});
    const href=URL.createObjectURL(blob);
    const a=document.createElement('a');a.href=href;a.download='sohojkor-tax-ledger.csv';a.click();
    URL.revokeObjectURL(href);
  };
  const openPayment=(id:string)=>{
    const tx=state.rows.find(r=>r.transactionId===id);
    if(tx)setSelected(paymentRecord(tx,language));
  };
  return <TaxpayerPageShell data-taxpay-register-page="true" className="taxpayer-workspace mx-auto w-full max-w-7xl space-y-4 pb-12" lang={language}>
    <TaxpayerPageHeading title={t('Tax ledger','কর লেজার')} description={t('Track confirmed financial postings and recorded payment activity.','নিশ্চিত আর্থিক পোস্টিং ও নথিভুক্ত পেমেন্টের কার্যক্রম দেখুন।')}/>
    {identityPending||(state.state==='loading'&&external.state!=='ready')?<>
      <section className="taxpay-office-register-frame" aria-label={t('Tax event register','কর ঘটনার তালিকা')}>
        <TaxPayOfficeRegisterToolbar language={language} title={t('Tax event register','কর ঘটনার তালিকা')} count={0} total={0} countLabel={t('records','রেকর্ড')} onDownload={exportLedger} downloadLabel={t('Download ledger CSV','লেজার CSV ডাউনলোড')} downloadDisabled/>
        <TaxPayTableState>{t('Loading recorded events…','নথিভুক্ত ঘটনা লোড হচ্ছে…')}</TaxPayTableState>
        <TaxPayOfficeRegisterFooter shown={0} total={0} labels={{showing:t('Showing','দেখানো হচ্ছে'),of:t('of','মোট'),records:t('records','রেকর্ড')}}/>
      </section>
    </>:
    state.state==='error'&&external.state!=='ready'?<>
      <section className="taxpay-office-register-frame" aria-label={t('Tax event register','কর ঘটনার তালিকা')}>
        <TaxPayOfficeRegisterToolbar language={language} title={t('Tax event register','কর ঘটনার তালিকা')} count={0} total={0} countLabel={t('records','রেকর্ড')} onDownload={exportLedger} downloadLabel={t('Download ledger CSV','লেজার CSV ডাউনলোড')} downloadDisabled/>
        <TaxPayTableState tone="error"
          description={t('Unable to verify this account’s event history.','অ্যাকাউন্টের ঘটনার ইতিহাস যাচাই করা যাচ্ছে না।')}
          action={<UiButton variant="outline" className="text-sm text-taxpay-dark" type="button" onClick={()=>setRevision(i=>i+1)}>{t('Retry','আবার চেষ্টা করুন')}</UiButton>}/>
        <TaxPayOfficeRegisterFooter shown={0} total={0} labels={{showing:t('Showing','দেখানো হচ্ছে'),of:t('of','মোট'),records:t('records','রেকর্ড')}}/>
      </section>
    </>:
    <>
      {state.state==='error'&&<section role="alert" className="space-y-3 rounded-xl border border-taxpay-border bg-white p-5">
        <p className="text-sm text-taxpay-muted">{t('Sohojkor event history could not be verified. Available external records remain separate.','সহজকরের ঘটনার ইতিহাস যাচাই করা যায়নি। উপলব্ধ বহিরাগত রেকর্ড আলাদাভাবে দেখানো হচ্ছে।')}</p>
        <UiButton variant="outline" className="text-sm text-taxpay-dark" type="button" onClick={()=>setRevision(i=>i+1)}>{t('Retry','আবার চেষ্টা করুন')}</UiButton>
      </section>}
      {authenticatedUser&&external.state!=='ready'&&<div role={external.state==='error'?'alert':'status'} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-taxpay-border bg-white p-3 text-sm text-taxpay-muted">
        <span>{external.state==='loading'
          ?t('Checking the external payment ledger…','বহিরাগত পেমেন্ট লেজার পরীক্ষা করা হচ্ছে…')
          :external.state==='unavailable'
            ?t('External source records are not connected yet. Sohojkor records are shown separately.','বহিরাগত উৎসের রেকর্ড এখনো সংযুক্ত নয়। সহজকরের রেকর্ড আলাদাভাবে দেখানো হচ্ছে।')
            :t('External records could not be read. Showing available Sohojkor records only.','বহিরাগত রেকর্ড পড়া যায়নি। শুধু সহজকরের উপলব্ধ রেকর্ড দেখানো হচ্ছে।')}</span>
        {external.state==='error'&&<UiButton type="button" variant="outline" onClick={()=>setRevision(i=>i+1)}
          className="px-3 text-sm text-taxpay-dark">{t('Retry','আবার চেষ্টা করুন')}</UiButton>}
      </div>}
      <EventBasedTaxLedger key={ownerKey} events={events} language={language} onOpenPayment={openPayment} showExternalSources financialPresentation onDownload={exportLedger}/>
      <p className="text-sm text-taxpay-muted">{t('Sohojkor and imported external records are kept by their original source. An official liability, settlement or tax credit requires independently verified postings.',
        'সহজকর ও বহিরাগত রেকর্ড মূল উৎস অনুযায়ী পৃথক রাখা হয়। সরকারি দায়, নিষ্পত্তি বা কর ক্রেডিটের জন্য স্বতন্ত্রভাবে যাচাইকৃত পোস্টিং প্রয়োজন।')}</p>
    </>}
    {previewAccount&&<DemoServiceRecordsPanel userId={previewAccount.id} language={language}/>}
    {selected&&<TaxPayModal title={t('Payment details','পেমেন্টের বিবরণ')} onClose={()=>setSelected(null)} hideFooter className="taxpayer-transaction-detail">
      <PaymentLifecycleDetails record={selected} language={language}/>
    </TaxPayModal>}
  </TaxpayerPageShell>;
};
