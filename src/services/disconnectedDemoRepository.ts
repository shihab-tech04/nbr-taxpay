import {simulationUsers,type SimulationUser} from '../contracts/paymentSimulationContract';

/** Explicit disconnected demonstration only; no government identity, real
 * authorization, settlement, official certificate or external network calls.
 * Consumers must bind currentActor to the actual demo login/session, not TIN.
 * The same versioned repository serves payer and recipient projections. */
export type DemoActor={kind:'account';id:SimulationUser}|{kind:'guest';id:string};
export type DemoService='INCOME_TAX'|'GIFT_TAX'|'TRAVEL_TAX';
export type DemoLifecycle='INITIATED'|'FAILED'|'CANCELLED'|'COMPLETED';
export type DemoLocalAllocation={
  id:string;recipient:SimulationUser|null;headId:number|null;economicCode:string|null;
  assessmentYear:string;amountMinor:number;zone:string|null;circle:string|null;range:string|null;
};
export type DemoLocalIntent={
  idempotencyKey:string;reference:string;service:DemoService;allocations:DemoLocalAllocation[];
};
export type DemoLocalTransaction=DemoLocalIntent&{
  id:string;payer:DemoActor;method:string;status:DemoLifecycle;simulationOnly:true;
  totalMinor:number;createdAt:string;updatedAt:string;completedAt:string|null;
};
export type DemoLocalNotice={
  eventId:string;transaction:DemoLocalTransaction;allocation:DemoLocalAllocation;
  isRead:boolean;acknowledgedAt:string|null;isDismissed:boolean;dismissedAt:string|null;
};
export type DemoLocalCase={
  id:string;recipient:SimulationUser;transactionId:string;allocationId:string;
  reference:string;kind:'CORRECTION_REVIEW'|'UNSOLICITED_PAYMENT_REPORT';
  reasonCode:string;note:string;status:'SUBMITTED';createdAt:string;
};
type NoticeState={eventId:string;recipient:SimulationUser;isRead:boolean;acknowledgedAt:string|null;isDismissed:boolean;dismissedAt:string|null};
type Store={version:1;transactions:DemoLocalTransaction[];notices:NoticeState[];cases:DemoLocalCase[]};
type StoragePort=Pick<Storage,'getItem'|'setItem'>;
const KEY='sohojkor.disconnected-demo-repository.v1';
const token=(value:unknown):value is string=>typeof value==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:/-]{0,159}$/.test(value);
const account=(id:unknown):id is SimulationUser=>typeof id==='string'&&simulationUsers.some(user=>user===id);
const timestamp=(x:unknown):x is string=>typeof x==='string'&&Number.isFinite(Date.parse(x));
const textField=(x:unknown):x is string|null=>x===null||typeof x==='string'&&x.length<=160;
const equalActor=(a:DemoActor,b:DemoActor)=>a.kind===b.kind&&a.id===b.id;
const validActor=(a:DemoActor|null):a is DemoActor=>!!a&&(a.kind==='account'?account(a.id):a.kind==='guest'&&token(a.id));
const services:readonly DemoService[]=['INCOME_TAX','GIFT_TAX','TRAVEL_TAX'];
const lifecycle:readonly DemoLifecycle[]=['INITIATED','FAILED','CANCELLED','COMPLETED'];
const canonical=(v:unknown):string=>{
  if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';
  if(v&&typeof v==='object'){const o=v as Record<string,unknown>;return '{'+Object.keys(o).sort().map(k=>JSON.stringify(k)+':'+canonical(o[k])).join(',')+'}';}
  return JSON.stringify(v)??'null';
};
function normalizedIntent(input:DemoLocalIntent):DemoLocalIntent {
  if(!input||!token(input.idempotencyKey)||!token(input.reference)||!services.includes(input.service)||
     !Array.isArray(input.allocations)||!input.allocations.length||input.allocations.length>1000)
    throw Error('Invalid demo payment intent');
  let total=0;const ids=new Set<string>();
  const allocations=input.allocations.map(line=>{
    if(!line||!token(line.id)||ids.has(line.id)||(line.recipient!==null&&!account(line.recipient))||
       (line.headId!==null&&(!Number.isSafeInteger(line.headId)||line.headId<0))||
       !textField(line.economicCode)||!textField(line.zone)||!textField(line.circle)||!textField(line.range)||
       typeof line.assessmentYear!=='string'||!/^\d{4}-(?:\d{2}|\d{4})$/.test(line.assessmentYear)||
       !Number.isSafeInteger(line.amountMinor)||line.amountMinor<=0||!Number.isSafeInteger(total+line.amountMinor))
      throw Error('Invalid demo allocation');
    ids.add(line.id);total+=line.amountMinor;
    return {id:line.id,recipient:line.recipient,headId:line.headId,economicCode:line.economicCode,
      assessmentYear:line.assessmentYear,amountMinor:line.amountMinor,zone:line.zone,circle:line.circle,range:line.range};
  });
  return {idempotencyKey:input.idempotencyKey,reference:input.reference,service:input.service,allocations};
}
const totalOf=(lines:readonly DemoLocalAllocation[])=>lines.reduce((n,l)=>n+l.amountMinor,0);
const intentOf=(tx:DemoLocalTransaction):DemoLocalIntent=>({idempotencyKey:tx.idempotencyKey,reference:tx.reference,service:tx.service,allocations:tx.allocations});
const noticeId=(tx:DemoLocalTransaction,line:DemoLocalAllocation)=>tx.id+':'+line.id;
function recipientProjection(tx:DemoLocalTransaction,recipient:SimulationUser):DemoLocalTransaction {
  const allocations=tx.allocations.filter(l=>l.recipient===recipient);
  // A recipient must not see the payer's other allocations or their total.
  return {...tx,allocations,totalMinor:totalOf(allocations)};
}
function load(storage:StoragePort):Store {
  const raw=storage.getItem(KEY);
  if(raw===null)return {version:1,transactions:[],notices:[],cases:[]};
  try{
    const s=JSON.parse(raw) as Store;
    if(s.version!==1||!Array.isArray(s.transactions)||!Array.isArray(s.notices)||!Array.isArray(s.cases))throw Error();
    const ids=new Set<string>(),keys=new Set<string>(),refs=new Set<string>();
    for(const tx of s.transactions){
      const i=normalizedIntent(tx),key=canonical([tx.payer,tx.idempotencyKey]);
      if(!validActor(tx.payer)||!token(tx.id)||ids.has(tx.id)||keys.has(key)||refs.has(tx.reference)||
         tx.simulationOnly!==true||!lifecycle.includes(tx.status)||!token(tx.method)||
         !timestamp(tx.createdAt)||!timestamp(tx.updatedAt)||Date.parse(tx.updatedAt)<Date.parse(tx.createdAt)||
         (tx.status==='COMPLETED'?!timestamp(tx.completedAt):tx.completedAt!==null)||
         totalOf(i.allocations)!==tx.totalMinor)throw Error();
      ids.add(tx.id);keys.add(key);refs.add(tx.reference);
    }
    const ownsNotice=(recipient:SimulationUser,eventId:string)=>s.transactions.some(tx=>
      tx.status==='COMPLETED'&&tx.allocations.some(l=>l.recipient===recipient&&noticeId(tx,l)===eventId));
    const seen=new Set<string>();
    s.notices=s.notices.map(raw=>{
      // Version 1 records written before timestamps were added remain readable.
      // Unknown historical timestamps stay null; future state changes record real clock values.
      const n=raw as NoticeState&{acknowledgedAt?:unknown;dismissedAt?:unknown};
      const acknowledgedAt=n.acknowledgedAt===undefined?null:n.acknowledgedAt;
      const dismissedAt=n.dismissedAt===undefined?null:n.dismissedAt;
      if(!account(n.recipient)||!ownsNotice(n.recipient,n.eventId)||seen.has(n.eventId)||
        typeof n.isRead!=='boolean'||typeof n.isDismissed!=='boolean'||
        acknowledgedAt!==null&&!timestamp(acknowledgedAt)||dismissedAt!==null&&!timestamp(dismissedAt)||
        !n.isRead&&acknowledgedAt!==null||!n.isDismissed&&dismissedAt!==null)throw Error();
      seen.add(n.eventId);
      return {...n,acknowledgedAt,dismissedAt} as NoticeState;
    });
    const cases=new Set<string>();
    for(const c of s.cases){
      if(!token(c.id)||cases.has(c.id)||!account(c.recipient)||!timestamp(c.createdAt)||
         c.status!=='SUBMITTED'||!['CORRECTION_REVIEW','UNSOLICITED_PAYMENT_REPORT'].includes(c.kind)||
         !token(c.reasonCode)||typeof c.note!=='string'||Array.from(c.note).length>450||
         !s.transactions.some(tx=>tx.id===c.transactionId&&tx.reference===c.reference&&tx.status==='COMPLETED'&&
           tx.allocations.some(l=>l.id===c.allocationId&&l.recipient===c.recipient)))throw Error();
      cases.add(c.id);
    }
    return s;
  }catch{throw Error('Demo repository could not be verified. Existing data was not changed.');}
}
const explicitMode=()=>((import.meta.env?.VITE_SUPABASE_DISABLED??(typeof process==='undefined'?undefined:process.env.VITE_SUPABASE_DISABLED))??'').trim().toLowerCase()==='true';

/** Injectable core for domain tests. Browser use must use openDisconnectedDemoRepository.
 * Same-origin browser-local demonstration storage, not a security boundary. */
export function createDisconnectedDemoRepository(storage:StoragePort,currentActor:()=>DemoActor|null,enabled:boolean,
  clock:()=>string=()=>new Date().toISOString(),newId:()=>string=()=>crypto.randomUUID()){
  const actor=()=>{const a=currentActor();if(!enabled||!validActor(a))throw Error('Explicit demo session required');return a;};
  const owner=()=>{const a=actor();if(a.kind!=='account')throw Error('Demo account required');return a.id;};
  const read=()=>{actor();return load(storage);};
  const save=(s:Store)=>{actor();storage.setItem(KEY,JSON.stringify(s));};
  const time=()=>{const now=clock();if(!timestamp(now))throw Error('Invalid demo clock');return now;};
  const findPayer=(s:Store,id:string,a:DemoActor)=>{const tx=s.transactions.find(t=>t.id===id&&equalActor(t.payer,a));if(!tx)throw Error('Demo payment unavailable');return tx;};
  return {
    /** Same actor + same immutable intent returns original record. Changed payload is rejected. */
    begin(input:DemoLocalIntent,method:string):DemoLocalTransaction{
      const a=actor(),s=read(),intent=normalizedIntent(input);
      if(!token(method))throw Error('Invalid demo method');
      const existing=s.transactions.find(t=>equalActor(t.payer,a)&&t.idempotencyKey===intent.idempotencyKey);
      if(existing){if(canonical(intentOf(existing))!==canonical(intent))throw Error('Demo idempotency conflict');return existing;}
      if(s.transactions.some(t=>t.reference===intent.reference))throw Error('Demo reference already exists');
      const id=newId(),now=time();if(!token(id)||s.transactions.some(t=>t.id===id))throw Error('Invalid demo transaction ID');
      const tx:DemoLocalTransaction={...intent,id,payer:{...a},method,status:'INITIATED',simulationOnly:true,
        totalMinor:totalOf(intent.allocations),createdAt:now,updatedAt:now,completedAt:null};
      s.transactions.push(tx);save(s);return tx;
    },
    transition(id:string,status:DemoLifecycle,method?:string):DemoLocalTransaction{
      const a=actor(),s=read(),tx=findPayer(s,id,a);
      if(!lifecycle.includes(status)||(method!==undefined&&!token(method)))throw Error('Invalid demo transition');
      if(tx.status===status&&(!method||method===tx.method))return tx;
      const allowed=tx.status==='INITIATED'&&['FAILED','CANCELLED','COMPLETED'].includes(status)||
        tx.status==='FAILED'&&status==='INITIATED';
      if(!allowed||method&&status!=='INITIATED'&&method!==tx.method)throw Error('Invalid demo transition');
      const now=time();if(Date.parse(now)<Date.parse(tx.updatedAt))throw Error('Invalid demo clock');
      const next:DemoLocalTransaction={...tx,status,method:method??tx.method,updatedAt:now,completedAt:status==='COMPLETED'?now:null};
      s.transactions=s.transactions.map(t=>t.id===id?next:t);save(s);return next;
    },
    payerHistory():DemoLocalTransaction[]{const a=actor();return read().transactions.filter(t=>equalActor(t.payer,a));},
    receivedHistory():DemoLocalTransaction[]{const recipient=owner();return read().transactions.filter(t=>t.status==='COMPLETED'&&t.allocations.some(l=>l.recipient===recipient)).map(t=>recipientProjection(t,recipient));},
    notices():DemoLocalNotice[]{
      const recipient=owner(),s=read();
      return s.transactions.filter(t=>t.status==='COMPLETED'&&!(t.payer.kind==='account'&&t.payer.id===recipient))
        .flatMap(t=>t.allocations.filter(l=>l.recipient===recipient).map(l=>{
          const eventId=noticeId(t,l),n=s.notices.find(n=>n.recipient===recipient&&n.eventId===eventId);
          return {eventId,transaction:recipientProjection(t,recipient),allocation:l,isRead:n?.isRead??false,
            acknowledgedAt:n?.acknowledgedAt??null,isDismissed:n?.isDismissed??false,dismissedAt:n?.dismissedAt??null};
        }));
    },
    setNoticeState(eventId:string,patch:{isRead?:boolean;isDismissed?:boolean}):void{
      const recipient=owner(),s=read();
      if(!s.transactions.some(t=>t.status==='COMPLETED'&&!(t.payer.kind==='account'&&t.payer.id===recipient)&&t.allocations.some(l=>l.recipient===recipient&&noticeId(t,l)===eventId)))throw Error('Demo notice unavailable');
      if((patch.isRead!==undefined&&typeof patch.isRead!=='boolean')||(patch.isDismissed!==undefined&&typeof patch.isDismissed!=='boolean'))throw Error('Invalid demo notice state');
      const old=s.notices.find(n=>n.recipient===recipient&&n.eventId===eventId);
      const now=time();
      const isRead=patch.isRead??old?.isRead??false;
      const isDismissed=patch.isDismissed??old?.isDismissed??false;
      const next={eventId,recipient,isRead,
        acknowledgedAt:patch.isRead===undefined?old?.acknowledgedAt??null:isRead?old?.acknowledgedAt??now:null,
        isDismissed,dismissedAt:patch.isDismissed===undefined?old?.dismissedAt??null:isDismissed?old?.dismissedAt??now:null};
      s.notices=s.notices.filter(n=>!(n.recipient===recipient&&n.eventId===eventId));s.notices.push(next);save(s);
    },
    submitCase(input:{transactionId:string;allocationId:string;kind:DemoLocalCase['kind'];reasonCode:string;note:string}):DemoLocalCase{
      const recipient=owner(),s=read();
      const tx=s.transactions.find(t=>t.id===input.transactionId&&t.status==='COMPLETED'&&t.allocations.some(l=>l.id===input.allocationId&&l.recipient===recipient));
      if(!tx||!['CORRECTION_REVIEW','UNSOLICITED_PAYMENT_REPORT'].includes(input.kind)||!token(input.reasonCode)||typeof input.note!=='string'||Array.from(input.note).length>450)throw Error('Invalid demo case');
      const previous=s.cases.find(c=>c.recipient===recipient&&c.transactionId===tx.id&&c.allocationId===input.allocationId&&c.kind===input.kind);
      if(previous){if(previous.reasonCode!==input.reasonCode||previous.note!==input.note)throw Error('Demo case already submitted');return previous;}
      const id=newId();if(!token(id)||s.cases.some(c=>c.id===id))throw Error('Invalid demo case ID');
      const c:DemoLocalCase={id,recipient,transactionId:tx.id,allocationId:input.allocationId,reference:tx.reference,
        kind:input.kind,reasonCode:input.reasonCode,note:input.note,status:'SUBMITTED',createdAt:time()};
      s.cases.push(c);save(s);return c;
    },
    cases():DemoLocalCase[]{const recipient=owner();return read().cases.filter(c=>c.recipient===recipient);},
  };
}
export function openDisconnectedDemoRepository(currentActor:()=>DemoActor|null){
  if(!explicitMode())throw Error('Disconnected demo mode is not enabled');
  return createDisconnectedDemoRepository(window.localStorage,currentActor,true);
}
