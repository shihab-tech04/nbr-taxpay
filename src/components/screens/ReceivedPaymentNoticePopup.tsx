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
/** Received-payment notices only. Authorization management was retired separately. */
export function ReceivedPaymentNoticePopup(){
  const {previewAccount,language,navigate,currentRoute}=useTaxState();
  const {user:authenticatedUser}=useAccountIdentity();
  const paymentModalActive=usePaymentModalActive();
  // A real Supabase Auth session must take precedence over any stale preview
  // session so recipient notices never mix two identities.
  const actor=authenticatedUser?undefined:previewAccount?.id;
  const bn=language==='bn';
  const feed=useReceivedPaymentCardFeed('preview',actor??null,(disconnectedRecipientMode()||import.meta.env.VITE_RECIPIENT_NOTICE_FEED_ENABLED==='true'),language);
  const [receivedError,setReceivedError]=useState('');
  const [welcomeOwner,setWelcomeOwner]=useState<string|null>(null);
  useEffect(()=>{
    setReceivedError('');
  },[actor]);
  useEffect(()=>{
    try{setWelcomeOwner(actor&&window.sessionStorage.getItem('sohojkor.preview-first-login-welcome.v1')===actor?actor:null);}
    catch{setWelcomeOwner(null);}
  },[actor]);
  const visibleReceived=currentRoute!=='corrections'?feed.cards[0]?.rows[0]??null:null;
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
    (visibleReceived!==null&&visibleReceived.paymentStatus===undefined)){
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
  if(visibleReceived){
    const demoActor=DEMO_USERS[actor];
    return <ReceivedPaymentCardsModal key={'preview:'+actor} language={language} cards={feed.cards} certificateAudience="preview"
      currentActor={{id:actor,tin:demoActor?.tin??null,name:demoActor?.nameEn??null}}
      busy={feed.busy} externalError={receivedError||feed.error||(feed.stale?feed.retrievalError:'')}
      onRetryExternal={feed.stale?feed.retry:undefined}
      onDismiss={shown=>void feed.dismiss(shown)} loadRecipientCertificate={card=>(disconnectedRecipientMode()||card.serviceCodes.every(service=>service==='GIFT_TAX'))?Promise.resolve(buildReceivedPaymentSampleCertificate(actor,card)):loadPreviewRecipientCertificate(actor,card)}
      onReport={row=>openReceivedCase(row,'UNSOLICITED_PAYMENT_REPORT')}
      onCorrection={row=>openReceivedCase(row,'CORRECTION_REVIEW')}/>;
  }
  if(feed.retrievalFailed&&currentRoute!=='corrections'){
    return <div role="status" aria-live="polite" data-testid="received-payment-feed-error"
      className="fixed top-20 right-4 left-4 z-40 mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-xl border border-taxpay-border bg-white px-4 py-3 text-sm text-taxpay-text shadow-md">
      <span>{feed.retrievalError}</span>
      <UiButton variant="outline" onClick={feed.retry}
        className="receipt-view__action receipt-view__action--secondary min-h-11 rounded-lg border border-taxpay-border bg-white px-3 py-1.5 text-sm font-semibold text-taxpay-primary">
        {bn?'আবার চেষ্টা করুন':'Retry'}
      </UiButton>
    </div>;
  }
  return null;
}
