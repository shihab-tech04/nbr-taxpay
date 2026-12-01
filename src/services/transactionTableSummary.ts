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

/** The approved display convention for an imported source record is not a legal
 * attribution change: actual source payer and taxpayer identities remain intact. */
export function ledgerDisplayParties(event:{sourceCode?:string;source:string;taxpayerName?:string;taxpayerTin?:string|null;payerName?:string;payerTin?:string|null},language:'en'|'bn'){
  const taxpayer=event.taxpayerName||event.taxpayerTin?[{name:event.taxpayerName||(language==='bn'?'করদাতা':'Taxpayer'),tin:event.taxpayerTin}]:[];
  if(event.sourceCode)return {by:taxpayer,for:[{name:event.source}]};
  return {by:event.payerName||event.payerTin?[{name:event.payerName||(language==='bn'?'পরিশোধকারী':'Payer'),tin:event.payerTin}]:[],for:taxpayer};
}
