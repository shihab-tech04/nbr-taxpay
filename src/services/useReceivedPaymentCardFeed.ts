import {disconnectedRecipientMode,readDisconnectedRecipientNotices,setDisconnectedRecipientNoticeState} from './disconnectedRecipientNotices';
import {useEffect,useRef,useState} from 'react';
import {listAccountReceivedPayments,acknowledgeAccountReceivedPayment} from './accountReceivedPaymentNotices';
import {listReceivedPaymentNotices,acknowledgeReceivedPaymentNotice} from './demoReceivedPaymentNotices';
import {completedPreviewPaymentNotices,groupReceivedPaymentNotificationCards,visibleUnreadAcknowledgements,type ReceivedPaymentCard} from './receivedPaymentNotificationCards';

import {listReceivedNoticeState,changeReceivedNoticeState} from './receivedPaymentNoticeState';

type Kind='auth'|'preview';
export type ReceivedPaymentFeedStatus='idle'|'loading'|'ready'|'error';
export type ReceivedPaymentFeedSnapshot={
  key:string;
  status:ReceivedPaymentFeedStatus;
  cards:ReceivedPaymentCard[];
  stale:boolean;
  retrievalError:string;
};

export function createInitialFeedSnapshot(key:string):ReceivedPaymentFeedSnapshot{
  return {key,status:key?'loading':'idle',cards:[],stale:false,retrievalError:''};
}

export function applyFeedLoadStart(prev:ReceivedPaymentFeedSnapshot|null,key:string):ReceivedPaymentFeedSnapshot{
  if(!key)return createInitialFeedSnapshot('');
  if(prev&&prev.key===key&&prev.status==='ready')return prev;
  return {key,status:'loading',cards:[],stale:false,retrievalError:''};
}

export function applyFeedLoadSuccess(key:string,cards:ReceivedPaymentCard[]):ReceivedPaymentFeedSnapshot{
  return {key,status:'ready',cards,stale:false,retrievalError:''};
}

export function applyFeedLoadFailure(prev:ReceivedPaymentFeedSnapshot|null,key:string,language:'en'|'bn'):ReceivedPaymentFeedSnapshot{
  const bn=language==='bn';
  if(prev&&prev.key===key&&prev.status==='ready'){
    return {
      key,
      status:'ready',
      cards:prev.cards,
      stale:true,
      retrievalError:bn?'প্রাপ্ত পেমেন্টের বিজ্ঞপ্তি হালনাগাদ করা যায়নি।':'Could not refresh received payment notices.',
    };
  }
  return {
    key,
    status:'error',
    cards:[],
    stale:false,
    retrievalError:bn?'প্রাপ্ত পেমেন্টের বিজ্ঞপ্তি লোড করা যায়নি।':'Could not load received payment notices.',
  };
}

export function retranslateFeedSnapshot(prev:ReceivedPaymentFeedSnapshot|null,language:'en'|'bn'):ReceivedPaymentFeedSnapshot|null{
  if(!prev)return null;
  const bn=language==='bn';
  if(prev.status==='error'){
    return {...prev,retrievalError:bn?'প্রাপ্ত পেমেন্টের বিজ্ঞপ্তি লোড করা যায়নি।':'Could not load received payment notices.'};
  }
  if(prev.status==='ready'&&prev.stale){
    return {...prev,retrievalError:bn?'প্রাপ্ত পেমেন্টের বিজ্ঞপ্তি হালনাগাদ করা যায়নি।':'Could not refresh received payment notices.'};
  }
  return prev;
}

export function resolveRenderedDismissalEvents(cards:readonly ReceivedPaymentCard[],shownUnread:readonly string[]):string[]{
  return visibleUnreadAcknowledgements([...cards],shownUnread);
}

// Explicit rollout gate: enable only with the corresponding SQL and Edge
// version. Once enabled, never fall back to legacy ACK on a failed request.
const independent=import.meta.env?.VITE_RECEIVED_NOTICE_STATE_ENABLED==='true';
const local=(kind:Kind)=>kind==='preview'&&disconnectedRecipientMode();
const read=async(kind:Kind,owner:string)=>{
  if(local(kind))return readDisconnectedRecipientNotices(owner);
  const rows=independent?await listReceivedNoticeState(kind,owner):
    kind==='auth'?await listAccountReceivedPayments(owner):await listReceivedPaymentNotices(owner);
  return kind==='preview'?completedPreviewPaymentNotices(rows):rows;
};
const ack=async(kind:Kind,owner:string,event:string)=>{
  if(local(kind)){setDisconnectedRecipientNoticeState(owner,event,{isDismissed:true});return;}
  if(independent){await changeReceivedNoticeState(kind,owner,'dismiss',event);return;}
  if(kind==='auth')await acknowledgeAccountReceivedPayment(owner,event);
  else await acknowledgeReceivedPaymentNotice(owner,event);
};

/** Full owner-scoped list (including already-read allocations) is necessary to
 * compute each transaction's complete recipient amount. No TIN-based lookup.
 * The release-gated independent API persists dismissal without reading the
 * register. Never acknowledge a newly arrived unseen event. */
export function useReceivedPaymentCardFeed(kind:Kind,owner:string|null,enabled:boolean,language:'en'|'bn'){
 const key=enabled&&owner?kind+':'+owner:'';
 const keyRef=useRef(key);keyRef.current=key;
 const langRef=useRef(language);langRef.current=language;
 const epoch=useRef(0);
 const lock=useRef<object|null>(null);
 const [snapshot,setSnapshot]=useState<ReceivedPaymentFeedSnapshot|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [retryCount,setRetryCount]=useState(0);
 const current=snapshot?.key===key?snapshot:createInitialFeedSnapshot(key);
 const cards=current.status==='ready'?current.cards:[];
 useEffect(()=>{
  setSnapshot(prev=>retranslateFeedSnapshot(prev,language));
  setError(prev=>prev?(language==='bn'?'বিজ্ঞপ্তি বন্ধ করা যায়নি। আবার চেষ্টা করুন।':'Could not confirm dismissal. Please retry.'):'');
 },[language]);
 useEffect(()=>{
  epoch.current++;lock.current=null;setBusy(false);setError('');
  setSnapshot(prev=>prev?.key===key?prev:createInitialFeedSnapshot(key));
  if(!key||!owner)return;
  let alive=true;
  const refresh=async()=>{
   if(lock.current)return;
   const revision=++epoch.current;
   setSnapshot(prev=>applyFeedLoadStart(prev?.key===key?prev:null,key));
   try{
    const next=groupReceivedPaymentNotificationCards(await read(kind,owner));
    if(alive&&keyRef.current===key&&revision===epoch.current&&!lock.current)
      setSnapshot(applyFeedLoadSuccess(key,next));
   }catch{
    if(alive&&keyRef.current===key&&revision===epoch.current&&!lock.current)
      setSnapshot(prev=>applyFeedLoadFailure(prev?.key===key?prev:null,key,langRef.current));
   }
  };
  void refresh();
  const onChanged=()=>{void refresh();};
  const onVisible=()=>{if(document.visibilityState==='visible')void refresh();};
  window.addEventListener('online',onChanged);
  window.addEventListener('focus',onVisible);
  window.addEventListener('taxpay:received-notices-changed',onChanged);
  document.addEventListener('visibilitychange',onVisible);
  const timer=window.setInterval(()=>void refresh(),kind==='auth'?30000:5000);
  return()=>{
   alive=false;epoch.current++;window.clearInterval(timer);
   window.removeEventListener('online',onChanged);
   window.removeEventListener('focus',onVisible);
   window.removeEventListener('taxpay:received-notices-changed',onChanged);
   document.removeEventListener('visibilitychange',onVisible);
  };
 },[key,kind,owner,retryCount]);
 const retry=()=>{
  if(!key||lock.current)return;
  setRetryCount(c=>c+1);
 };
 const dismiss=async(shown:readonly string[])=>{
  if(!key||!owner||lock.current||!cards.length)return;
  const events=resolveRenderedDismissalEvents(cards,shown);
  if(!events.length)return;
  const operation={};lock.current=operation;epoch.current++;
  setBusy(true);setError('');
  // The view supplies its last rendered list, not hidden polling additions.
  const stillActive=()=>keyRef.current===key&&lock.current===operation;
  try{
   for(const event of events){
    if(!stillActive())return;
    await ack(kind,owner,event);
   }
   const rows=await read(kind,owner);
   const remaining=new Set(rows.filter(row=>(local(kind)||independent)?('isDismissed' in row&&row.isDismissed===true):row.isRead).map(row=>row.eventId));
   if(events.some(event=>!remaining.has(event)))throw Error('Acknowledgment not verified');
   if(stillActive()){
    setSnapshot(applyFeedLoadSuccess(key,groupReceivedPaymentNotificationCards(rows)));
    setError('');
   }
  }catch{
   if(stillActive())setError(langRef.current==='bn'?'বিজ্ঞপ্তি বন্ধ করা যায়নি। আবার চেষ্টা করুন।':'Could not confirm dismissal. Please retry.');
  }finally{
   if(stillActive()){lock.current=null;setBusy(false);}
  }
 };
 return {
  cards,
  status:current.status,
  verifiedEmpty:current.status==='ready'&&cards.length===0,
  retrievalFailed:current.status==='error',
  stale:current.status==='ready'&&current.stale,
  retrievalError:current.retrievalError,
  busy:snapshot?.key===key&&busy,
  error:snapshot?.key===key?error:'',
  retry,
  dismiss,
 };
}
