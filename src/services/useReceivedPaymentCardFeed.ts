import {disconnectedRecipientMode,readDisconnectedRecipientNotices,setDisconnectedRecipientNoticeState} from './disconnectedRecipientNotices';
import {useEffect,useRef,useState} from 'react';
import {listAccountReceivedPayments,acknowledgeAccountReceivedPayment} from './accountReceivedPaymentNotices';
import {listReceivedPaymentNotices,acknowledgeReceivedPaymentNotice} from './demoReceivedPaymentNotices';
import {completedPreviewPaymentNotices,groupReceivedPaymentNotificationCards,visibleUnreadAcknowledgements,type ReceivedPaymentCard} from './receivedPaymentNotificationCards';

import {listReceivedNoticeState,changeReceivedNoticeState} from './receivedPaymentNoticeState';

type Kind='auth'|'preview';
type Snapshot={key:string;cards:ReceivedPaymentCard[]};
// Explicit rollout gate: enable only with the corresponding SQL and Edge
// version. Once enabled, never fall back to legacy ACK on a failed request.
const independent=import.meta.env.VITE_RECEIVED_NOTICE_STATE_ENABLED==='true';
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
 const epoch=useRef(0);
 const lock=useRef<object|null>(null);
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const cards=snapshot?.key===key?snapshot.cards:[];
 useEffect(()=>{
  epoch.current++;lock.current=null;setBusy(false);setError('');setSnapshot(null);
  if(!key||!owner)return;
  let alive=true;
  const refresh=async()=>{
   if(lock.current)return;
   const revision=++epoch.current;
   try{
    const next=groupReceivedPaymentNotificationCards(await read(kind,owner));
    if(alive&&keyRef.current===key&&revision===epoch.current&&!lock.current)
      setSnapshot({key,cards:next});
   }catch{/* Preserve only the last verified snapshot for this same owner. */}
  };
  void refresh();
  const timer=window.setInterval(()=>void refresh(),kind==='auth'?30000:5000);
  return()=>{alive=false;epoch.current++;window.clearInterval(timer);};
 },[key,kind,owner]);
 const dismiss=async(shown:readonly string[])=>{
  if(!key||!owner||lock.current||!cards.length)return;
  const events=visibleUnreadAcknowledgements(cards,shown);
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
    setSnapshot({key,cards:groupReceivedPaymentNotificationCards(rows)});
    setError('');
   }
  }catch{
   if(stillActive())setError(language==='bn'?'বিজ্ঞপ্তি বন্ধ করা যায়নি। আবার চেষ্টা করুন।':'Could not confirm dismissal. Please retry.');
  }finally{
   if(stillActive()){lock.current=null;setBusy(false);}
  }
 };
 return {cards,busy:snapshot?.key===key&&busy,error:snapshot?.key===key?error:'',dismiss};
}
