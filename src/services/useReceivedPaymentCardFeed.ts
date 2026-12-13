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

type ReadNotices=(kind:Kind,owner:string)=>Promise<Awaited<ReturnType<typeof listReceivedPaymentNotices>>>;
type AckNotice=(kind:Kind,owner:string,eventId:string)=>Promise<void>;
export type ReceivedPaymentFeedState=Readonly<{
  snapshot:ReceivedPaymentFeedSnapshot|null;
  busy:boolean;
  error:string;
}>;
export type ReceivedPaymentFeedEngineDeps=Readonly<{
  read:ReadNotices;
  ack:AckNotice;
  usesDismissFlag:(kind:Kind)=>boolean;
  onStateChange:(next:ReceivedPaymentFeedState)=>void;
}>;

const dismissErrorCopy=(language:'en'|'bn')=>
  language==='bn'?'বিজ্ঞপ্তি বন্ধ করা যায়নি। আবার চেষ্টা করুন।':'Could not confirm dismissal. Please retry.';

export function createReceivedPaymentFeedEngine(deps:ReceivedPaymentFeedEngineDeps){
  let kind:Kind='preview';
  let owner:string|null=null;
  let key='';
  let language:'en'|'bn'='en';
  let epoch=0;
  let lock:object|null=null;
  let alive=false;
  let snapshot:ReceivedPaymentFeedSnapshot|null=null;
  let busy=false;
  let error='';

  const emit=()=>deps.onStateChange({snapshot,busy,error});

  const configure=(nextKind:Kind,nextOwner:string|null,enabled:boolean,nextLanguage:'en'|'bn')=>{
    kind=nextKind;
    owner=nextOwner;
    key=enabled&&nextOwner?nextKind+':'+nextOwner:'';
    language=nextLanguage;
  };

  const setLanguage=(nextLanguage:'en'|'bn')=>{
    language=nextLanguage;
    snapshot=retranslateFeedSnapshot(snapshot,nextLanguage);
    error=error?dismissErrorCopy(nextLanguage):'';
    emit();
  };

  const activateScope=(nextKind:Kind,nextOwner:string|null,enabled:boolean)=>{
    configure(nextKind,nextOwner,enabled,language);
    epoch++;
    lock=null;
    busy=false;
    error='';
    snapshot=snapshot?.key===key?snapshot:createInitialFeedSnapshot(key);
    alive=Boolean(key&&owner);
    emit();
  };

  const dispose=()=>{
    alive=false;
    epoch++;
  };

  const refresh=async()=>{
    const activeKey=key;
    const activeKind=kind;
    const activeOwner=owner;
    if(!alive||!activeKey||!activeOwner||lock)return;
    const revision=++epoch;
    snapshot=applyFeedLoadStart(snapshot?.key===activeKey?snapshot:null,activeKey);
    emit();
    try{
      const next=groupReceivedPaymentNotificationCards(await deps.read(activeKind,activeOwner));
      if(alive&&key===activeKey&&revision===epoch&&!lock){
        snapshot=applyFeedLoadSuccess(activeKey,next);
        emit();
      }
    }catch{
      if(alive&&key===activeKey&&revision===epoch&&!lock){
        snapshot=applyFeedLoadFailure(snapshot?.key===activeKey?snapshot:null,activeKey,language);
        emit();
      }
    }
  };

  const dismiss=async(shown:readonly string[])=>{
    const activeKey=key;
    const activeKind=kind;
    const activeOwner=owner;
    const current=snapshot?.key===activeKey?snapshot:null;
    const cards=current?.status==='ready'?current.cards:[];
    if(!activeKey||!activeOwner||lock||!cards.length)return;
    const events=resolveRenderedDismissalEvents(cards,shown);
    if(!events.length)return;
    const operation={};
    lock=operation;
    epoch++;
    busy=true;
    error='';
    emit();
    const stillActive=()=>key===activeKey&&lock===operation;
    try{
      for(const event of events){
        if(!stillActive())return;
        await deps.ack(activeKind,activeOwner,event);
      }
      const rows=await deps.read(activeKind,activeOwner);
      const remaining=new Set(
        rows
          .filter(row=>deps.usesDismissFlag(activeKind)?('isDismissed' in row&&row.isDismissed===true):row.isRead)
          .map(row=>row.eventId)
      );
      if(events.some(event=>!remaining.has(event)))throw Error('Acknowledgment not verified');
      if(stillActive()){
        snapshot=applyFeedLoadSuccess(activeKey,groupReceivedPaymentNotificationCards(rows));
        error='';
        emit();
      }
    }catch{
      if(stillActive()){
        error=dismissErrorCopy(language);
        emit();
      }
    }finally{
      if(stillActive()){
        lock=null;
        busy=false;
        emit();
      }
    }
  };

  return {
    getState:():ReceivedPaymentFeedState=>({snapshot,busy,error}),
    isDismissLocked:()=>lock!==null,
    configure,
    setLanguage,
    activateScope,
    dispose,
    refresh,
    dismiss,
  };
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
 const [viewState,setViewState]=useState<ReceivedPaymentFeedState>({snapshot:null,busy:false,error:''});
 const [retryCount,setRetryCount]=useState(0);
 const engineRef=useRef<ReturnType<typeof createReceivedPaymentFeedEngine>|null>(null);
 if(!engineRef.current){
  engineRef.current=createReceivedPaymentFeedEngine({
   read,
   ack,
   usesDismissFlag:activeKind=>local(activeKind)||independent,
   onStateChange:setViewState,
  });
 }
 const engine=engineRef.current;
 engine.configure(kind,owner,enabled,language);
 const current=viewState.snapshot?.key===key?viewState.snapshot:createInitialFeedSnapshot(key);
 const cards=current.status==='ready'?current.cards:[];
 useEffect(()=>{
  engine.setLanguage(language);
 },[engine,language]);
 useEffect(()=>{
  engine.activateScope(kind,owner,enabled);
  if(!key||!owner)return()=>{engine.dispose();};
  const onChanged=()=>{void engine.refresh();};
  const onVisible=()=>{if(document.visibilityState==='visible')void engine.refresh();};
  void engine.refresh();
  window.addEventListener('online',onChanged);
  window.addEventListener('focus',onVisible);
  window.addEventListener('taxpay:received-notices-changed',onChanged);
  window.addEventListener('taxpay:story-payments-recovered',onChanged);
  document.addEventListener('visibilitychange',onVisible);
  const timer=window.setInterval(()=>void engine.refresh(),kind==='auth'?30000:5000);
  return()=>{
   engine.dispose();
   window.clearInterval(timer);
   window.removeEventListener('online',onChanged);
   window.removeEventListener('focus',onVisible);
   window.removeEventListener('taxpay:received-notices-changed',onChanged);
   window.removeEventListener('taxpay:story-payments-recovered',onChanged);
   document.removeEventListener('visibilitychange',onVisible);
  };
 },[engine,key,kind,owner,enabled,retryCount]);
 const retry=()=>{
  if(!key||engine.isDismissLocked())return;
  setRetryCount(c=>c+1);
 };
 return {
  cards,
  status:current.status,
  verifiedEmpty:current.status==='ready'&&cards.length===0,
  retrievalFailed:current.status==='error',
  stale:current.status==='ready'&&current.stale,
  retrievalError:current.retrievalError,
  busy:viewState.snapshot?.key===key&&viewState.busy,
  error:viewState.snapshot?.key===key?viewState.error:'',
  retry,
  dismiss:(shown:readonly string[])=>engine.dismiss(shown),
 };
}
