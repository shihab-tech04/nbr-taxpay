import {hasSingleRecipientSnapshot,readSingleRecipientSnapshot} from '../contracts/singleRecipientPaymentIdentity';
import {DEMO_USERS,type DemoUserId} from '../data/demoUsers';
import {sampleTinForUserNumber} from '../data/sampleTinSuggestions';
import {activePreviewSession,PREVIEW_USER_KEY} from './previewAccountSession';
import {simulationUsers,type SimulationCategory,type SimulationTransaction} from '../contracts/paymentSimulationContract';
import {openDisconnectedDemoRepository,type DemoActor,type DemoLocalAllocation,type DemoLocalTransaction} from './disconnectedDemoRepository';
import type {StoryPaymentInput} from '../contracts/storyPaymentTypes';

const GUEST_SESSION_KEY='taxpay-guest-simulation-session';
const serviceCodes=new Set(['TAX_WITH_RETURN','ADVANCE_TAX','ASSESSED_DEMAND','PENALTY','SOURCE_TAX_DEPOSIT',
  'APPELLATE_TRIBUNAL','OTHER_TAX_PAYMENT','TRAVEL_TAX','GIFT_TAX']);
const demoPaymentMethods=new Set(['BKASH','NAGAD','ROCKET','SONALI_E_SHEBA','A_CHALLAN_CARD','BEFTN_RTGS',
  'INTERNET_BANKING','VISA','MASTERCARD','BANK_BRANCH','SIMULATED']);
const giftTags=new Set(['clients','friends_family','others']);
const giftRelationships=new Set(['father','mother','siblings','son','daughter','spouse','friends']);
const likelyPersonalIdentifier=/(?:[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|(?<!\d)(?:\+?880|0)1[3-9]\d{8}(?!\d)|(?<!\d)\d{12,13}(?!\d)|\b[A-Z]{1,2}\d{7,9}\b)/i;
const isRecord=(value:unknown):value is Record<string,unknown>=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
const nonblank=(value:unknown):string|null=>typeof value==='string'&&value.trim()?value.trim():null;

/** Keep receipt-mobile verification local and session-bound without persisting the phone number. */
export async function disconnectedReceiptMobileDigest(sessionId:string,mobile:string):Promise<string>{
  if(!nonblank(sessionId)||!/^[A-Za-z0-9][A-Za-z0-9:._/-]{0,159}$/.test(sessionId)||!/^01\d{9}$/.test(mobile))
    throw new Error('Invalid disconnected receipt-mobile proof.');
  const subtle=globalThis.crypto?.subtle;
  if(!subtle)throw new Error('Disconnected receipt-mobile verification is unavailable.');
  const source=new TextEncoder().encode(`sohojkor.receipt-mobile.v1:${sessionId}:${mobile}`);
  const digest=await subtle.digest('SHA-256',source);
  return Array.from(new Uint8Array(digest),value=>value.toString(16).padStart(2,'0')).join('');
}
const safeNumber=(value:unknown):number|null=>typeof value==='number'&&Number.isSafeInteger(value)?value:null;
const isSimulationUser=(value:unknown):value is (typeof simulationUsers)[number]=>
  typeof value==='string'&&simulationUsers.includes(value as (typeof simulationUsers)[number]);

export function disconnectedDemoModeEnabled():boolean{
  const env=import.meta.env?.VITE_SUPABASE_DISABLED??(typeof process==='undefined'?undefined:process.env.VITE_SUPABASE_DISABLED);
  return String(env??'').trim().toLowerCase()==='true';
}
/** Browser-local account selection is only a demo UI session, never Auth or ownership proof. */
export function currentDisconnectedDemoActor():DemoActor|null{
  if(!disconnectedDemoModeEnabled()||typeof window==='undefined')return null;
  try{
    const account=window.sessionStorage.getItem(PREVIEW_USER_KEY);
    if(isSimulationUser(account))return {kind:'account',id:account};
    const guest=window.sessionStorage.getItem(GUEST_SESSION_KEY);
    return guest?{kind:'guest',id:guest}:null;
  }catch{return null;}
}
function repository(){return openDisconnectedDemoRepository(currentDisconnectedDemoActor);}
function userForTin(value:unknown):DemoUserId|null{
  if(typeof value!=='string')return null;
  const tin=value.trim();
  for(const user of Object.values(DEMO_USERS)){
    const index=Number(user.id.slice(4));
    if(user.tin===tin||sampleTinForUserNumber(index)===tin)return user.id;
  }
  return null;
}
function knownTin(value:unknown):string|null{
  const tin=nonblank(value);
  return tin&&userForTin(tin)?tin:null;
}
function demoProfile(user:string){
  return Object.hasOwn(DEMO_USERS,user)?DEMO_USERS[user as DemoUserId]:null;
}
function userForBeneficiary(value:unknown):DemoUserId|null{
  if(typeof value!=='string')return null;
  if(Object.hasOwn(DEMO_USERS,value))return value as DemoUserId;
  const saved=/^SAVED_TIN:([0-9]{12,13})$/.exec(value);
  return saved?userForTin(saved[1]):null;
}
function serviceGroup(service:string):'INCOME_TAX'|'GIFT_TAX'|'TRAVEL_TAX'{
  if(service==='GIFT_TAX')return 'GIFT_TAX';
  if(service==='TRAVEL_TAX')return 'TRAVEL_TAX';
  return 'INCOME_TAX';
}
function paymentRows(input:StoryPaymentInput):Array<{allocation:Record<string,unknown>;line:Record<string,unknown>;index:number}>{
  const details=input.details;
  const snapshot=isRecord(details.receiptSnapshot)?details.receiptSnapshot:{};
  const explicit=Array.isArray(details.allocations)?details.allocations.filter(isRecord):[];
  const snapshotAllocations=Array.isArray(snapshot.allocationItems)?snapshot.allocationItems.filter(isRecord):[];
  const lines=Array.isArray(details.lines)?details.lines.filter(isRecord):[];
  const receiptItems=Array.isArray(snapshot.items)?snapshot.items.filter(isRecord):[];
  const length=Math.max(explicit.length,snapshotAllocations.length,lines.length,receiptItems.length);
  if(length<1)return [];
  return Array.from({length},(_,index)=>({
    allocation:explicit[index]??snapshotAllocations[index]??{},
    line:lines[index]??receiptItems[index]??{},index,
  }));
}
function amountFor(input:StoryPaymentInput,allocation:Record<string,unknown>,line:Record<string,unknown>,index:number,count:number):number{
  const direct=safeNumber(allocation.amountMinor)??safeNumber(line.amountMinor);
  if(direct!==null)return direct;
  const amount=line.totalAmount;
  if(typeof amount==='number'&&Number.isFinite(amount)&&amount>0&&Number.isSafeInteger(Math.round(amount*100)))return Math.round(amount*100);
  const snapshot=isRecord(input.details.receiptSnapshot)?input.details.receiptSnapshot:{};
  const item=Array.isArray(snapshot.allocationItems)&&isRecord(snapshot.allocationItems[index])
    ?snapshot.allocationItems[index] as Record<string,unknown>:{};
  const snapshotAmount=safeNumber(item.amountMinor);
  if(snapshotAmount!==null)return snapshotAmount;
  if(count===1)return input.amountMinor;
  throw Error('Demo allocation amount is unavailable');
}
function localAllocations(input:StoryPaymentInput):DemoLocalAllocation[]{
  const rows=paymentRows(input);
  if(!rows.length)throw Error('Demo allocation details are unavailable');
  const details=input.details;
  const snapshot=isRecord(details.receiptSnapshot)?details.receiptSnapshot:{};
  const single=hasSingleRecipientSnapshot(details)?readSingleRecipientSnapshot(details):null;
  if(hasSingleRecipientSnapshot(details)&&!single)throw Error('Invalid disconnected recipient snapshot');
  const years=new Set<string>();
  const allocations=rows.map(({allocation,line,index})=>{
    const tin=nonblank(allocation.taxpayerTin)??nonblank(line.taxpayerTin)??nonblank(details.taxpayerTin)??
      (isRecord(details.giftDetails)&&isRecord(details.giftDetails.donor)?nonblank(details.giftDetails.donor.tin):null);
    const fromLine=userForBeneficiary(line.beneficiary);
    const fromTin=userForTin(tin);
    if(tin&&!fromTin)throw Error('Use a listed fictional taxpayer in the disconnected demo.');
    if(fromLine&&fromTin&&fromLine!==fromTin)throw Error('Disconnected demo taxpayer does not match the selected profile.');
    const beneficiary=fromLine??fromTin;
    if(input.service!=='TRAVEL_TAX'&&!beneficiary)
      throw Error('Choose a listed fictional taxpayer for this disconnected demo payment.');
    const fixture=beneficiary?DEMO_USERS[beneficiary as DemoUserId]:undefined;
    const year=nonblank(allocation.assessmentYear)??nonblank(line.assessmentYear)??nonblank(details.assessmentYear)??
      nonblank(snapshot.assessmentYear);
    if(!year)throw Error('Demo assessment year is unavailable');
    years.add(year);
    const amountMinor=amountFor(input,allocation,line,index,rows.length);
    // Match the existing notification and correction event identity format.
    // The original source allocation ID remains in the immutable payment details.
    const sourceId=`allocation:${index+1}`;
    const serviceCode=nonblank(line.category)??nonblank(allocation.serviceCode)??input.service;
    const headId=safeNumber(allocation.headId)??safeNumber(line.headId);
    const economicCode=nonblank(line.economicCode)??nonblank(allocation.economicCode);
    const rawJurisdiction=snapshotAllocationsAt(snapshot,index);
    const jurisdiction=isRecord(rawJurisdiction)&&
      typeof allocation.allocationId==='string'&&allocation.allocationId===rawJurisdiction.allocationId&&
      tin!==null&&tin===rawJurisdiction.taxpayerTin?rawJurisdiction:{};
    const parentTin=nonblank(details.taxpayerTin)??nonblank(snapshot.taxpayerTin);
    const payerTin=nonblank(details.payerTin)??nonblank(snapshot.payerTin);
    const allowParent=rows.length===1&&tin!==null&&tin===parentTin&&
      (!payerTin||payerTin===tin)&&details.payerMode!=='OTHER'&&snapshot.isRepresentativePayment!==true;
    const resolve=(key:'taxZone'|'taxRange'|'taxCircle')=>{
      if(single)return single.taxpayerTin===tin?single[key]??null:null;
      if(allocation.jurisdictionSource==='UNAVAILABLE'||jurisdiction.jurisdictionSource==='UNAVAILABLE')return null;
      const direct=[allocation[key],line.taxpayerTin===tin?line[key]:null,jurisdiction[key]]
        .map(nonblank).filter((x):x is string=>Boolean(x&&x!=='—'&&!x.includes(',')));
      if(new Set(direct).size>1)return null;
      if(direct.length)return direct[0];
      if(!allowParent)return null;
      const parent=[details[key],snapshot[key]].map(nonblank)
        .filter((x):x is string=>Boolean(x&&x!=='—'&&!x.includes(',')));
      return new Set(parent).size===1?parent[0]:null;
    };
    const zone=resolve('taxZone'),circle=resolve('taxCircle'),range=resolve('taxRange');
    return {id:sourceId,recipient:beneficiary,headId,economicCode,assessmentYear:year,amountMinor,zone,circle,range,
      taxpayerTin:fixture?.tin??null,
      taxpayerName:fixture?.nameEn??null,
      serviceCode};
  });
  const total=allocations.reduce((sum,item)=>sum+item.amountMinor,0);
  if(!Number.isSafeInteger(total)||total!==input.amountMinor)throw Error('Demo allocations do not reconcile to the submitted total');
  if(years.size>1&&rows.some(({line})=>!nonblank(line.assessmentYear)))
    throw Error('Each demo allocation must retain its assessment year');
  return allocations;
}
function snapshotAllocationsAt(snapshot:Record<string,unknown>,index:number):unknown{
  return Array.isArray(snapshot.allocationItems)?snapshot.allocationItems[index]:undefined;
}

function safeMoney(value:unknown,fallback:number):number{
  return typeof value==='number'&&Number.isFinite(value)&&value>=0&&
    Number.isSafeInteger(Math.round(value*100))?value:fallback;
}
function safeReceiptLine(line:Record<string,unknown>,allocation:DemoLocalAllocation,synthetic:boolean,
  service:string):Record<string,unknown>{
  const amount=allocation.amountMinor/100;
  const category=serviceCodes.has(allocation.serviceCode??'')?allocation.serviceCode:'OTHER_TAX_PAYMENT';
  const result:Record<string,unknown>={
    headId:allocation.headId??0,economicCode:allocation.economicCode??'SIM-DEMO',
    headNameEn:service==='TRAVEL_TAX'?'Travel Tax':nonblank(line.headNameEn)??category,
    taxAmount:safeMoney(line.taxAmount,amount),penaltyAmount:safeMoney(line.penaltyAmount,0),
    surchargeAmount:safeMoney(line.surchargeAmount,0),interestAmount:safeMoney(line.interestAmount,0),
    totalAmount:amount,
  };
  if(typeof line.headNameBn==='string'&&line.headNameBn.trim())result.headNameBn=line.headNameBn.trim();
  if(typeof line.isWithholding==='boolean')result.isWithholding=line.isWithholding;
  if(synthetic&&allocation.recipient){
    result.beneficiary=allocation.recipient;
    result.category=category;
    result.assessmentYear=allocation.assessmentYear;
    result.amountMinor=allocation.amountMinor;
    result.taxpayerTin=allocation.taxpayerTin??demoProfile(allocation.recipient)?.tin??'';
    result.headId=allocation.headId??0;
    result.economicCode=allocation.economicCode??'SIM-DEMO';
  }
  return result;
}
function safeTravelDetails(snapshot:Record<string,unknown>):Record<string,unknown>|undefined{
  if(!isRecord(snapshot.travelDetails))return undefined;
  const travel=snapshot.travelDetails;
  if(!Array.isArray(travel.passengers)||travel.passengers.length<1)return undefined;
  const passengers=travel.passengers.map((raw,index)=>{
    if(!isRecord(raw))throw Error('Invalid disconnected demo passenger');
    const nationality=raw.nationality==='BD'?'BD':'FOREIGN';
    const ageBand=raw.ageBand==='CHILD'||raw.ageBand==='UNDER5'?raw.ageBand:'ADULT';
    const amount=safeMoney(raw.amount,0);
    return {name:'Passenger '+(index+1),passportMasked:'••••DEMO',nationality,
      ...(nonblank(raw.country)?{country:nonblank(raw.country)}:{}),ageBand,
      ...(typeof raw.age==='number'&&Number.isInteger(raw.age)&&raw.age>=0&&raw.age<=125?{age:raw.age}:{}),amount};
  });
  const mode=travel.mode==='WATER'?'WATER':'LAND';
  return {mode,departurePort:nonblank(travel.departurePort)??'Not specified',
    destination:nonblank(travel.destination)??'Not specified',
    travelDate:nonblank(travel.travelDate)??'',
    ...(nonblank(travel.organizationalCode)?{organizationalCode:nonblank(travel.organizationalCode)}:{}),
    economicCode:nonblank(travel.economicCode)??'SIM-DEMO',passengers};
}
function safeGiftDetails(details:Record<string,unknown>,remarks:string,amountMinor:number):{
  donor:{tin:string;name:string};
  donee:{tin:string;name:string;tag:'clients'|'friends_family'|'others';relationship:string|null;otherLabel:string|null};
  giftAmountMinor:number;estimatedTaxMinor:number;giftDate:string;description:string;remarks:string;
}{
  const giftSource=details.giftDetails;
  if(!isRecord(giftSource)||!isRecord(giftSource.donor)||!isRecord(giftSource.donee))
    throw Error('Disconnected Gift Tax demo details are unavailable.');
  const raw=giftSource,donor=giftSource.donor,donee=giftSource.donee;
  const donorId=userForTin(donor.tin),doneeId=userForTin(donee.tin);
  if(!donorId||!doneeId||donorId===doneeId)
    throw Error('Choose two listed fictional taxpayers for the disconnected Gift Tax demo.');
  const giftAmountMinor=safeNumber(raw.giftAmountMinor);
  if(giftAmountMinor===null||giftAmountMinor<=0)throw Error('Invalid disconnected Gift Tax amount.');
  const tag=giftTags.has(String(donee.tag))
    ?String(donee.tag) as 'clients'|'friends_family'|'others':'others';
  const relationship=giftRelationships.has(String(donee.relationship))
    ?String(donee.relationship) as 'father'|'mother'|'siblings'|'son'|'daughter'|'spouse'|'friends':null;
  return {donor:{tin:knownTin(donor.tin)!,name:DEMO_USERS[donorId].nameEn},
    donee:{tin:knownTin(donee.tin)!,name:DEMO_USERS[doneeId].nameEn,tag,relationship,
      otherLabel:tag==='others'?'Others':null},
    giftAmountMinor,estimatedTaxMinor:amountMinor,
    giftDate:nonblank(raw.giftDate)??'',description:'',remarks};
}
async function safeDemoDetails(input:StoryPaymentInput,actor:DemoActor,allocations:DemoLocalAllocation[],
  reference:string):Promise<Record<string,unknown>>{
  const source=input.details,snapshot=isRecord(source.receiptSnapshot)?source.receiptSnapshot:{};
  const rows=paymentRows(input);
  const remarks=typeof source.challanRemarks==='string'?source.challanRemarks:
    typeof source.paymentRemarks==='string'?source.paymentRemarks:'';
  if(Array.from(remarks).length>450||new TextEncoder().encode(remarks).length>16000||
    likelyPersonalIdentifier.test(remarks))
    throw Error('Demo remarks must not include contact or identity details and may not exceed 450 characters.');
  const method=nonblank(source.paymentMethod);
  const paymentMethod=method&&demoPaymentMethods.has(method)?method:'SIMULATED';
  const payer=actor.kind==='account'?demoProfile(actor.id):null;
  const receiptLines=rows.map(({line},index)=>safeReceiptLine(line,allocations[index],
    input.service!=='TRAVEL_TAX',input.service));
  const years=[...new Set(allocations.map(item=>item.assessmentYear))];
  const single=allocations.length===1?allocations[0]:null;
  const recipient=single?.recipient?demoProfile(single.recipient):null;
  const payerName=payer?.nameEn??'Guest payer';
  const payerTin=payer?.tin??'';
  const gift=input.service==='GIFT_TAX'?safeGiftDetails(source,remarks,input.amountMinor):undefined;
  const travel=input.service==='TRAVEL_TAX'?safeTravelDetails(snapshot):undefined;
  if(input.service==='TRAVEL_TAX'&&!travel)
    throw Error('Disconnected Travel Tax passenger details are unavailable.');
  const safeChallanNo=nonblank(snapshot.challanNo)?.startsWith('SIM-')&&!likelyPersonalIdentifier.test(String(snapshot.challanNo))
    ?String(snapshot.challanNo):reference;
  const safeToken=nonblank(snapshot.tokenNumber)?.startsWith('SIM-')&&!likelyPersonalIdentifier.test(String(snapshot.tokenNumber))
    ?String(snapshot.tokenNumber):'DEMO';
  const safeGateway=nonblank(snapshot.gatewayTransactionId)?.startsWith('SIM-')&&!likelyPersonalIdentifier.test(String(snapshot.gatewayTransactionId))
    ?String(snapshot.gatewayTransactionId):'SIM-TXN-'+input.idempotencyKey;
  const receiptMobile=(nonblank(snapshot.receiptMobile)??nonblank(source.receiptMobile))?.replace(/\D/g,'')??'';
  const receiptMobileDigest=/^01\d{9}$/.test(receiptMobile)
    ?await disconnectedReceiptMobileDigest(input.sessionId,receiptMobile):null;
  const common={id:safeChallanNo,challanNo:safeChallanNo,tokenNumber:safeToken,
    paymentCategory:input.service,assessmentYear:years.join(', '),payerName,payerTin,
    ...(single?{taxpayerName:recipient?.nameEn??'',taxpayerTin:single.taxpayerTin??recipient?.tin??''}:{}),
    ...(remarks||input.service==='GIFT_TAX'?{paymentRemarks:remarks}:{}),isRepresentativePayment:source.payerMode==='OTHER',
    taxZone:single?.zone??'—',taxCircle:single?.circle??'—',
    ...(single?.range?{taxRange:single.range}:{}),
    isWithholding:input.service==='SOURCE_TAX_DEPOSIT',items:receiptLines,
    totalAmount:input.amountMinor/100,paymentMethod,gatewayTransactionId:safeGateway,
    treasuryStatus:'INITIATED',taxCreditStatus:'NOT_APPLICABLE',
    createdAt:nonblank(snapshot.createdAt)??new Date().toISOString(),isSimulatedDemo:true};
  const safeSnapshot={...common,...(gift?{giftDetails:gift,taxpayerName:gift.donor.name,
    taxpayerTin:gift.donor.tin}:{}),...(travel?{travelDetails:travel}:{})};
  const safeAllocations=input.service==='TRAVEL_TAX'?undefined:allocations.map(allocation=>{
    const profile=allocation.recipient?demoProfile(allocation.recipient):null;
    return {taxpayerTin:allocation.taxpayerTin??profile?.tin??'',
      taxpayerName:profile?.nameEn??'',headId:allocation.headId??0,
      assessmentYear:allocation.assessmentYear,amountMinor:allocation.amountMinor,
      ...(allocation.zone?{taxZone:allocation.zone}:{}),
      ...(allocation.range?{taxRange:allocation.range}:{}),
      ...(allocation.circle?{taxCircle:allocation.circle}:{}),
      ...(allocation.economicCode?{economicCode:allocation.economicCode}:{})};
  });
  const result:Record<string,unknown>={localServiceCode:input.service,receiptReference:reference,
    paymentMethod,payerMode:source.payerMode==='OTHER'?'OTHER':'SELF',payerName,payerTin,
    assessmentYear:years.join(', '),challanRemarks:remarks,
    lines:receiptLines,receiptLines,receiptSnapshot:safeSnapshot,
    ...(receiptMobileDigest?{receiptMobileDigest}:{})};
  if(single){
    result.taxpayerName=recipient?.nameEn??'';
    result.taxpayerTin=single.taxpayerTin??recipient?.tin??'';
    result.taxZone=single.zone??'—';result.taxCircle=single.circle??'—';
    if(single.range)result.taxRange=single.range;
  }
  if(safeAllocations)result.allocations=safeAllocations;
  if(gift){result.giftDetails=gift;result.taxpayerName=gift.donor.name;result.taxpayerTin=gift.donor.tin;}
  if(travel)result.passengers=travel.passengers;
  return result;
}

export async function persistDisconnectedStoryPayment(input:StoryPaymentInput):Promise<DemoLocalTransaction>{
  const actor=currentDisconnectedDemoActor();
  if(!actor)throw Error('Explicit disconnected demo session required');
  if(!input||typeof input.idempotencyKey!=='string'||typeof input.sessionId!=='string'||
    !Number.isSafeInteger(input.amountMinor)||input.amountMinor<=0||!serviceCodes.has(input.service))
    throw Error('Invalid disconnected demo payment');
  if(typeof window==='undefined')throw Error('Disconnected demo session changed');
  if(actor.kind==='account'){
    const profile=activePreviewSession();
    if(!profile||profile.profileId!==actor.id||profile.paymentSessionId!==input.sessionId)
      throw Error('Disconnected demo session changed');
  }else if(window.sessionStorage.getItem(GUEST_SESSION_KEY)!==input.sessionId){
    throw Error('Disconnected demo session changed');
  }
  const suppliedReference=nonblank(input.details.receiptReference)||
    (isRecord(input.details.receiptSnapshot)?nonblank(input.details.receiptSnapshot.challanNo):null);
  const reference=input.service==='GIFT_TAX'?'SIM-GIFT-'+input.idempotencyKey:
    suppliedReference&&/^SIM-[A-Za-z0-9._:/-]{1,150}$/.test(suppliedReference)&&!likelyPersonalIdentifier.test(suppliedReference)
      ?suppliedReference:'SIM-'+input.idempotencyKey;
  const allocations=localAllocations(input);
  const details=await safeDemoDetails(input,actor,allocations,reference);
  const repo=repository();
  const transaction=repo.begin({idempotencyKey:input.idempotencyKey,reference,service:serviceGroup(input.service),
    allocations,details},nonblank(details.paymentMethod)??'SIMULATED');
  const initiated=transaction.status==='FAILED'?repo.transition(transaction.id,'INITIATED'):transaction;
  return initiated.status==='COMPLETED'?initiated:repo.transition(initiated.id,'COMPLETED');
}

function localSimulationState(tx:DemoLocalTransaction):SimulationTransaction['state']|null{
  if(tx.status==='COMPLETED')return 'SIMULATED';
  if(tx.status==='FAILED')return 'FAILED';
  if(tx.status==='INITIATED')return 'PENDING';
  return null;
}
function toSimulationTransaction(tx:DemoLocalTransaction):SimulationTransaction|null{
  const state=localSimulationState(tx);
  if(!state||tx.payer.kind!=='account')return null;
  const allocations=tx.allocations.filter(allocation=>allocation.recipient!==null).map((allocation,index)=>({
    id:allocation.id,lineNo:index+1,
    beneficiary:allocation.recipient as (typeof simulationUsers)[number],
    category:(allocation.serviceCode??tx.details?.localServiceCode??'OTHER_TAX_PAYMENT') as SimulationCategory,
    assessmentYear:allocation.assessmentYear,amountMinor:allocation.amountMinor,
  }));
  return {id:tx.id,transactionId:tx.id,payer:tx.payer.id,state,createdAt:tx.createdAt,simulationOnly:true,
    totalMinor:tx.totalMinor,reviewStatus:'NOT_APPLICABLE',allocations,
    events:[{id:1,action:tx.status==='COMPLETED'?'SIMULATION_COMPLETED':tx.status,
      note:'Browser-only demonstration record.',occurredAt:tx.completedAt??tx.updatedAt}]};
}
export function disconnectedStoryPaymentHistory(user:string,view:'beneficiary'|'payer'):SimulationTransaction[]{
  const actor=currentDisconnectedDemoActor();
  if(!actor||actor.kind!=='account'||actor.id!==user)throw Error('Sign in to the matching disconnected demo account.');
  const repo=repository();
  const records=view==='payer'?repo.payerHistory():repo.receivedHistory();
  return records.map(toSimulationTransaction).filter((row):row is SimulationTransaction=>row!==null)
    .sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)||a.transactionId.localeCompare(b.transactionId));
}
export function disconnectedVisibleTransaction(id:string):{transaction:DemoLocalTransaction;actor:DemoActor}{
  const actor=currentDisconnectedDemoActor();
  if(!actor)throw Error('Explicit disconnected demo session required');
  return {transaction:repository().visibleTransaction(id),actor};
}
export function disconnectedRepository(){return repository();}
