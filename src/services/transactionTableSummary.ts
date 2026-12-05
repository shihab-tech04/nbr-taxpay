/** Presentation only: never change source payment identities or allocations. */
export function maskTransactionTin(value:string|null|undefined):string{
  if(!value||!/^\d{12,13}$/.test(value))return '';
  return value.slice(0,4)+'•'.repeat(value.length-8)+value.slice(-4);
}
export function maskTransactionName(value:string):string{
  // Some historical receipts use a TIN as a fallback display name.
  return value.replace(/\d{8,}/g,digits=>maskTransactionTin(digits)||'•'.repeat(digits.length));
}
export function maskTransactionPassport(value:string,language:'en'|'bn'):string{
  const tail=value.trim().match(/[A-Za-z0-9]{1,4}$/)?.[0];
  if(!tail)return '';
  return (language==='bn'?'পাসপোর্ট: ':'Passport: ')+'••••'+(tail.length===4?tail:'');
}
export const transactionMoreLabel=(hidden:number,language:'en'|'bn')=>
  language==='bn'?'আরও '+hidden+' টি':'+'+hidden+' more';

/** Resolve saved external-recipient identities without displaying their raw TIN. */
export function savedTinFromBeneficiary(value:string):string|null{
  const match=/^SAVED_TIN:([0-9]{12,13})$/.exec(value);
  return match?.[1]??null;
}
export function transactionBeneficiaryFallback(value:unknown,language:'en'|'bn'){
  // Historical allocations may have no resolved identity. Retain the allocation
  // and amount without inventing a person or disclosing another account's TIN.
  if(typeof value!=='string'||!value.trim())return language==='bn'?'উপকারভোগীর তথ্য নেই':'Beneficiary not recorded';
  const tin=savedTinFromBeneficiary(value);
  return tin?(language==='bn'?'করদাতা ':'Taxpayer ')+maskTransactionTin(tin):maskTransactionName(value);
}

/** The approved display convention for an imported source record is not a legal
 * attribution change: actual source payer and taxpayer identities remain intact. */
export function ledgerDisplayParties(event:{sourceCode?:string;source:string;taxpayerName?:string;taxpayerTin?:string|null;payerName?:string;payerTin?:string|null},language:'en'|'bn'){
  const taxpayer=event.taxpayerName||event.taxpayerTin?[{name:event.taxpayerName||(language==='bn'?'করদাতা':'Taxpayer'),tin:event.taxpayerTin}]:[];
  if(event.sourceCode)return {by:taxpayer,for:[{name:event.source}]};
  return {by:event.payerName||event.payerTin?[{name:event.payerName||(language==='bn'?'পরিশোধকারী':'Payer'),tin:event.payerTin}]:[],for:taxpayer};
}

/** Keep only recorded year values in filter options; missing years remain on the original allocation. */
export function recordedTransactionYears(values:readonly unknown[]):string[]{
  return [...new Set(values.filter((value):value is string=>typeof value==='string'&&value.trim().length>0))].sort((a,b)=>b.localeCompare(a));
}
export function transactionYearLabel(value:unknown,language:'en'|'bn'):string{
  return typeof value==='string'&&value.trim()?value:language==='bn'?'করবর্ষের তথ্য নেই':'Assessment year not recorded';
}
