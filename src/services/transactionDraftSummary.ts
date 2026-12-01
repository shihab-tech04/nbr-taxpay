import type {PaymentFormDraft} from './accountPaymentFormDrafts';
import {CATEGORY_LABELS} from '../data/paymentHeads';
import {V11_PAYMENT_OPTIONS} from '../data/v11PaymentOptions';
import {sumGuestMinorUnits} from './guestAmount';
import {maskTransactionPassport} from './transactionTableSummary';

type Party={name:string;tin?:string;secondary?:string};
const record=(value:unknown):Record<string,unknown>|null=>value&&typeof value==='object'&&!Array.isArray(value)?value as Record<string,unknown>:null;
const str=(value:unknown)=>typeof value==='string'?value.trim():'';
const list=(value:unknown)=>Array.isArray(value)?value:[];
const uniq=(values:string[])=>[...new Set(values.filter(Boolean))];
/** Draft-only projection; never infer settlement, recalculate travel rates or count incomplete allocations. */
export function draftSummary(draft:PaymentFormDraft,language:'en'|'bn'){
  const p=draft.form_payload;
  const fallback=CATEGORY_LABELS[draft.service]?.[language]??draft.service;
  const heads:string[]=[];const years:string[]=[];const payer:Party[]=[];const recipients:Party[]=[];
  const head=(id:unknown)=>{const value=V11_PAYMENT_OPTIONS.find(h=>h.id===id);return value?(language==='bn'?value.nameBn:value.nameEn):'';};
  const add=(name:string,tin:string,secondary?:string)=>{
    if(!name&&!tin&&!secondary)return;
    if(tin&&recipients.some(x=>x.tin===tin))return;
    recipients.push({name:name||(tin?'TIN '+tin:language==='bn'?'যাত্রী':'Passenger'),...(tin?{tin}:{}),...(secondary?{secondary}:{})});
  };
  if(draft.service==='TRAVEL_TAX'){
    for(const value of list(p.passengers)){const passenger=record(value);if(passenger)add(str(passenger.name),'',maskTransactionPassport(str(passenger.passport),language));}
    return {heads:[fallback],years,payer,recipients,amountMinor:null};
  }
  const payerName=str(p.payerName),payerTin=str(p.walkInPayerTin);
  if(payerName||payerTin)payer.push({name:payerName||(payerTin?'TIN '+payerTin:''),tin:payerTin||undefined});
  const primaryTin=str(p.tin);
  if(p.forSelf===true)add(payerName,primaryTin);
  else if(p.forSelf===false){
    add(str(p.otherTaxpayerName),primaryTin);
    for(const value of [...list(p.additionalTaxpayers),p.oneTimeTaxpayer]){const person=record(value);if(person)add(str(person.name),str(person.tin));}
  }
  const lines=list(p.otherTaxLines).map(record);
  const ids=list(p.selectedHeadIds);
  const inputs=record(p.amountInputs);
  let amounts:string[]=[];
  if(draft.service==='OTHER_TAX_PAYMENT'&&lines.length){
    for(const line of lines){heads.push(head(line?.headId));years.push(str(line?.assessmentYear));amounts.push(str(line?.amount));}
  }else if(draft.service!=='OTHER_TAX_PAYMENT'){
    for(const id of ids){heads.push(head(id));amounts.push(str(inputs?.[String(id)]));}
    years.push(str(p.assessmentYear));
  }
  const amountMinor=amounts.length&&heads.every(Boolean)?sumGuestMinorUnits(amounts):null;
  return {heads:uniq(heads).length?uniq(heads):[fallback],years:uniq(years),payer,recipients,amountMinor};
}
