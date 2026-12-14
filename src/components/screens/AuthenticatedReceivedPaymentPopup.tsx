import {useEffect,useState} from 'react';
import {TaxPayModal} from '../ui/TaxPayModal';
import {useTaxState} from '../../services/taxState';
import {useAccountIdentity} from '../../services/accountIdentity';
import {queueReceivedPaymentCaseIntent} from '../../services/receivedPaymentCaseIntent';
import type {StoredReceivedPaymentNotice} from '../../services/demoReceivedPaymentNotices';
import type {CorrectionCaseKind} from '../../services/correctionInquiryValidation';
import {useReceivedPaymentCardFeed} from '../../services/useReceivedPaymentCardFeed';
import {loadAuthenticatedRecipientCertificate} from '../../services/receivedPaymentCertificates';
import {ReceivedPaymentCardsModal} from './ReceivedPaymentCardsModal';

const WELCOME_KEY='sohojkor.verified-auth-welcome.v1';

/** Auth identity is verified by the existing SQL notice feed and certificate
 * endpoint. The modal key resets all document state at an account boundary. */
export function AuthenticatedReceivedPaymentPopup({deferPresentation=false}:{deferPresentation?:boolean}={}){
 const {user}=useAccountIdentity();
 const {language,navigate,currentRoute}=useTaxState();
 const uid=user?.id??null;
 const bn=language==='bn';
 const [welcomeOwner,setWelcomeOwner]=useState<string|null>(null);
 const [caseError,setCaseError]=useState('');
 const feed=useReceivedPaymentCardFeed('auth',uid,import.meta.env.VITE_ACCOUNT_RECEIVED_NOTICES_ENABLED==='true',language);
 useEffect(()=>{
  setCaseError('');
  try{setWelcomeOwner(uid&&sessionStorage.getItem(WELCOME_KEY)===uid?uid:null);}
  catch{setWelcomeOwner(null);}
 },[uid]);
 if(deferPresentation||!uid||currentRoute==='corrections')return null;
 if(feed.retrievalFailed){
  return <div role="status" aria-live="polite" data-testid="received-payment-feed-error"
    className="fixed top-20 right-4 left-4 z-40 mx-auto flex max-w-2xl flex-wrap items-center justify-between gap-3 rounded-xl border border-taxpay-border bg-white px-4 py-3 text-sm text-taxpay-text shadow-md">
    <span>{feed.retrievalError}</span>
    <button type="button" onClick={feed.retry}
      className="receipt-view__action receipt-view__action--secondary min-h-11 rounded-lg border border-taxpay-border bg-white px-3 py-1.5 text-sm font-semibold text-taxpay-primary">
      {bn?'আবার চেষ্টা করুন':'Retry'}
    </button>
  </div>;
 }
 if(!feed.cards.length)return null;
 const next=feed.cards[0].rows[0];
 if(welcomeOwner===uid&&next.paymentStatus===undefined&&currentRoute!=='taxpayer_login'){
  const close=()=>{try{sessionStorage.removeItem(WELCOME_KEY);}catch{/* Optional greeting. */}setWelcomeOwner(null);};
  return <TaxPayModal title={bn?'সহজকরে স্বাগতম':'Welcome to Sohojkor'} onClose={close}
    closeIconLabel={bn?'বন্ধ করুন':'Close modal'} className="taxpayer-authorization-modal"
    footer={<button type="button" className="tax-service-choice__continue taxpayer-welcome__action" onClick={close}>{bn?'বিজ্ঞপ্তি দেখুন':'Continue to notifications'}</button>}>
    <p role="status" className="mt-4 text-sm leading-6 text-taxpay-text">{bn?'আপনার অ্যাকাউন্টে নতুন প্রাপ্ত পেমেন্টের বিজ্ঞপ্তি আছে।':'You have unread received-payment notifications.'}</p>
  </TaxPayModal>;
 }
 const openCase=(row:StoredReceivedPaymentNotice,kind:CorrectionCaseKind)=>{
  if(feed.busy||!feed.cards.some(card=>card.rows.some(current=>current.eventId===row.eventId&&current.allocationId===row.allocationId)))return;
  try{queueReceivedPaymentCaseIntent(row,kind);setCaseError('');navigate('corrections');}
  catch{setCaseError(bn?'অনুরোধ প্রস্তুত করা যায়নি। আবার চেষ্টা করুন।':'Could not prepare the request. Please retry.');}
 };
 return <ReceivedPaymentCardsModal key={'auth:'+uid} language={language} cards={feed.cards} certificateAudience="auth"
   currentActor={{id:uid,name:(typeof user?.user_metadata?.full_name==='string'?user.user_metadata.full_name:user?.email)??null}}
   busy={feed.busy} externalError={caseError||feed.error||(feed.stale?feed.retrievalError:'')}
   onRetryExternal={feed.stale?feed.retry:undefined}
   onDismiss={shown=>void feed.dismiss(shown)} loadRecipientCertificate={card=>loadAuthenticatedRecipientCertificate(uid,card,card.rows.length===1?card.rows[0].eventId:undefined)}
   onReport={row=>openCase(row,'UNSOLICITED_PAYMENT_REPORT')} onCorrection={row=>openCase(row,'CORRECTION_REVIEW')}/>;
}
