import {usePaymentModalActive} from '../../services/paymentModalActivity';
import {disconnectedRecipientMode} from '../../services/disconnectedRecipientNotices';
import {useEffect,useState} from 'react';
import {TaxPayModal} from '../ui/TaxPayModal';
import {UiButton} from '../ui/Controls';
import {AuthenticatedReceivedPaymentPopup} from './AuthenticatedReceivedPaymentPopup';
import {DEMO_USERS} from '../../data/demoUsers';
import {useTaxState} from '../../services/taxState';
import {useAccountIdentity} from '../../services/accountIdentity';
import {queueReceivedPaymentCaseIntent,shouldOpenReceivedPaymentCaseDirectly} from '../../services/receivedPaymentCaseIntent';
import type {CorrectionCaseKind} from '../../services/correctionInquiryValidation';
import type {StoredReceivedPaymentNotice} from '../../services/demoReceivedPaymentNotices';
import {useReceivedPaymentCardFeed} from '../../services/useReceivedPaymentCardFeed';
import {loadPreviewRecipientCertificate} from '../../services/receivedPaymentCertificates';
import {buildReceivedPaymentSampleCertificate} from '../../services/receivedPaymentSampleCertificate';
import {ReceivedPaymentCardsModal} from './ReceivedPaymentCardsModal';
import {
  getHostedAuthorizations,performHostedAuthorization,type HostedAuthorization
} from '../../services/hostedDemoAuthorizations';

/** In-app live popup for synthetic accounts; also appears in Notifications/Manage Authorization. */
export function AuthorizationRequestPopup(){
  const {previewAccount,language,navigate,currentRoute}=useTaxState();
  const {user:authenticatedUser}=useAccountIdentity();
  const paymentModalActive=usePaymentModalActive();
  // A real Supabase Auth session must take precedence over any stale preview
  // session so recipient notices never mix two identities.
  const actor=authenticatedUser?undefined:previewAccount?.id;
  const bn=language==='bn';
  const [incoming,setIncoming]=useState<HostedAuthorization|null>(null);
  const [dismissed,setDismissed]=useState<string[]>([]);
  const [code,setCode]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const feed=useReceivedPaymentCardFeed('preview',actor??null,(disconnectedRecipientMode()||import.meta.env.VITE_RECIPIENT_NOTICE_FEED_ENABLED==='true'),language);
  const [receivedError,setReceivedError]=useState('');
  const [welcomeOwner,setWelcomeOwner]=useState<string|null>(null);
  useEffect(()=>{
    setIncoming(null);setDismissed([]);setCode(null);setError('');
    setReceivedError('');
  },[actor]);
  useEffect(()=>{
    try{setWelcomeOwner(actor&&window.sessionStorage.getItem('sohojkor.preview-first-login-welcome.v1')===actor?actor:null);}
    catch{setWelcomeOwner(null);}
  },[actor]);
  useEffect(()=>{
    if(!actor)return;
    let active=true;
    const poll=async()=>{
      try{
        const all=await getHostedAuthorizations(actor);
        const first=all.find(r=>r.taxpayerId===actor &&
          (r.status==='PENDING'||(r.status==='CODE_ISSUED'&&(r.codeResends??0)>0)) &&
          !dismissed.includes(`${r.id}:${r.codeResends??0}`));
        // A resend must replace an already-open original-code popup too.
        if(active&&(!code||first?.status==='CODE_ISSUED')){
          setIncoming(first??null);
          if(first?.status==='CODE_ISSUED')setCode(null);
        }
      }catch{/* Manage Authorization shows read errors; do not disrupt other pages */}
    };
    void poll();const timer=window.setInterval(()=>void poll(),5000);
    return()=>{active=false;window.clearInterval(timer);};
  },[actor,dismissed,code]);
  // Preserve the unrelated authorization request's priority and account scope.
  const visibleReceived=currentRoute!=='corrections'?feed.cards[0]?.rows[0]??null:null;
  const visibleIncoming=incoming?.taxpayerId===actor?incoming:null;
  const openReceivedCase=(row:StoredReceivedPaymentNotice,caseKind:CorrectionCaseKind)=>{
    if(!actor||feed.busy||!feed.cards.some(card=>card.rows.some(current=>current.eventId===row.eventId&&current.allocationId===row.allocationId)))return;
    try{
      queueReceivedPaymentCaseIntent(row,caseKind);
      setReceivedError('');
      if(shouldOpenReceivedPaymentCaseDirectly(caseKind,Boolean(authenticatedUser),disconnectedRecipientMode()))navigate('corrections');
      else navigate('secure_workspace',{returnTo:'corrections'});
    }catch{setReceivedError(bn?'অনুরোধের তথ্য প্রস্তুত করা যায়নি। আবার চেষ্টা করুন।':'Could not prepare the request. Please retry.');}
  };

  if(!actor)return <AuthenticatedReceivedPaymentPopup deferPresentation={paymentModalActive}/>;
  // Continue owner-scoped polling; never acknowledge or dismiss unseen arrivals.
  if(paymentModalActive)return null;
  // A first-login flag alone must not open a modal: check verified unread
  // payment notices or pending authorization requests for this account.
  if(welcomeOwner===actor&&currentRoute!=='taxpayer_login'&&
    (visibleIncoming!==null||(visibleReceived!==null&&visibleReceived.paymentStatus===undefined))){
    const continueAfterWelcome=()=>{
      try{window.sessionStorage.removeItem('sohojkor.preview-first-login-welcome.v1');}
      catch{/* Preview welcome is cosmetic, not a security control. */}
      setWelcomeOwner(null);
    };
    return <TaxPayModal title={bn?'সহজকরে স্বাগতম':'Welcome to Sohojkor'}
      onClose={continueAfterWelcome} closeIconLabel={bn?'বন্ধ করুন':'Close modal'}
      className="taxpayer-authorization-modal"
      footer={<UiButton className="tax-service-choice__continue taxpayer-welcome__action"
        onClick={continueAfterWelcome}>{bn?'বিজ্ঞপ্তি দেখুন':'Continue to notifications'}</UiButton>}>
      <p className="mt-4 text-sm leading-6 text-taxpay-text" role="status" data-testid="first-login-welcome">
        {bn?'আপনার অ্যাকাউন্টে নতুন বিজ্ঞপ্তি আছে। সেগুলো দেখুন।':'You have unread account notifications. Review your notifications.'}
      </p>
    </TaxPayModal>;
  }
  if(!visibleIncoming&&visibleReceived){
    const demoActor=DEMO_USERS[actor];
    return <ReceivedPaymentCardsModal key={'preview:'+actor} language={language} cards={feed.cards} certificateAudience="preview"
      currentActor={{id:actor,tin:demoActor?.tin??null,name:demoActor?.nameEn??null}}
      busy={feed.busy} externalError={receivedError||feed.error||(feed.stale?feed.retrievalError:'')}
      onRetryExternal={feed.stale?feed.retry:undefined}
      onDismiss={shown=>void feed.dismiss(shown)} loadRecipientCertificate={card=>(disconnectedRecipientMode()||card.serviceCodes.every(service=>service==='GIFT_TAX'))?Promise.resolve(buildReceivedPaymentSampleCertificate(actor,card)):loadPreviewRecipientCertificate(actor,card)}
      onReport={row=>openReceivedCase(row,'UNSOLICITED_PAYMENT_REPORT')}
      onCorrection={row=>openReceivedCase(row,'CORRECTION_REVIEW')}/>;
  }
  if(!visibleIncoming&&feed.retrievalFailed&&currentRoute!=='corrections'){
    return <div role="status" aria-live="polite" data-testid="received-payment-feed-error"
      className="fixed top-20 right-4 left-4 z-40 mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-xl border border-taxpay-border bg-white px-4 py-3 text-sm text-taxpay-text shadow-md">
      <span>{feed.retrievalError}</span>
      <UiButton variant="outline" onClick={feed.retry}
        className="receipt-view__action receipt-view__action--secondary min-h-11 rounded-lg border border-taxpay-border bg-white px-3 py-1.5 text-sm font-semibold text-taxpay-primary">
        {bn?'আবার চেষ্টা করুন':'Retry'}
      </UiButton>
    </div>;
  }
  if(!visibleIncoming)return null;
  const requester=DEMO_USERS[visibleIncoming.payerId];
  const displayedCode=code??(visibleIncoming.status==='CODE_ISSUED'?visibleIncoming.consentCode:null);
  const dismiss=()=>{setDismissed(before=>[...before,`${visibleIncoming.id}:${visibleIncoming.codeResends??0}`]);setIncoming(null);setCode(null);};
  const act=async(choice:'accept'|'decline')=>{
    if(busy)return;
    setBusy(true);setError('');
    try{
      const result=await performHostedAuthorization(actor,choice,{id:visibleIncoming.id});
      if(choice==='accept'&&result.consentCode)setCode(result.consentCode);
      else dismiss();
    }catch(e){setError(e instanceof Error?e.message:'Authorization unavailable');}
    finally{setBusy(false);}
  };
  const viewAuthorization = () => {
    try { sessionStorage.setItem('taxpay-authorization-open-tab', 'incoming'); }
    catch { /* Optional navigation hint. */ }
    dismiss();
    navigate('manage_authorization');
  };
  return <TaxPayModal
    title={bn ? 'পেমেন্ট অনুমোদনের অনুরোধ' : 'Payment authorization request'}
    onClose={dismiss}
    closeIconLabel={bn ? 'বন্ধ করুন' : 'Close modal'}
    className="taxpayer-authorization-modal"
    footer={displayedCode ? (
      <UiButton className="tax-service-choice__continue" onClick={viewAuthorization}>
        {bn ? 'অনুমোদন দেখুন' : 'View authorization'}
      </UiButton>
    ) : (
      <div className="tax-service-choice__actions">
        <UiButton variant="outline" disabled={busy} className="taxpay-modal__footer-close"
          onClick={() => void act('decline')}>{bn ? 'প্রত্যাখ্যান' : 'Decline'}</UiButton>
        <UiButton disabled={busy} className="tax-service-choice__continue"
          onClick={() => void act('accept')}>{bn ? 'গ্রহণ করুন' : 'Accept'}</UiButton>
      </div>
    )}
  >
      {displayedCode?<div className="mt-4 space-y-3">
        <p className="text-sm text-slate-700">{visibleIncoming.status==='CODE_ISSUED'
          ?(bn?'নতুন কোড এসেছে। আগের কোড বাতিল হয়েছে। সর্বশেষ কোডটি অনুরোধকারীকে দিন।':'New code received. The previous code is invalid. Share this latest code with the requester.')
          :(bn?'অনুরোধ গ্রহণ করা হয়েছে। এই কোডটি অনুরোধকারীকে দিন।':'Request accepted. Share this code with the requester.')}</p>
        <p className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-center font-mono text-3xl font-bold tracking-[0.3em] text-blue-900">{displayedCode}</p>
        <p className="text-sm text-slate-600">{bn?'কোডটি ১৫ মিনিট কার্যকর। অনুরোধকারী কোড লিখলে অনুমোদন সম্পূর্ণ হবে।':'This four-digit code expires in 15 minutes. Authorization completes when the requester enters it.'}</p>
      </div>:<div className="mt-4 space-y-4">
        <p className="text-sm leading-6 text-slate-700"><strong>{bn?requester.nameBn:requester.nameEn}</strong> ({requester.id}) {bn?'আপনার টিআইএনের কর পরিশোধের অনুমতি চাইছেন।':'wants permission to make tax payments for your TIN.'}</p>
        <p className="text-sm text-slate-600">{bn?'TIN:':'TIN:'} {DEMO_USERS[actor].tin}</p>
        {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
      </div>}
  </TaxPayModal>;
}
