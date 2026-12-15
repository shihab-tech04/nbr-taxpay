/**
 * Shared 12-digit TIN lookup fixtures for the thirty existing TaxPay example
 * profiles. They are lookup aliases, not new Supabase Auth users or issued TINs.
 * Preserve the ten previously approved repeated-digit suggestions.
 */
export const SAMPLE_TIN_SUGGESTIONS: readonly string[] = Object.freeze([
  ...Array.from({length:10},(_,index)=>String(index).repeat(12)),
  ...Array.from({length:20},(_,index)=>'9090000000'+String(index+11)),
]);
export function sampleUserNumberForTin(tin:string):number|null {
  const index=SAMPLE_TIN_SUGGESTIONS.indexOf(tin);
  if(index<0)return null;
  return index<10?(index===0?10:index):index+1;
}

export function sampleTinForUserNumber(userNumber:number):string|null {
  if(!Number.isInteger(userNumber)||userNumber<1||userNumber>30)return null;
  return SAMPLE_TIN_SUGGESTIONS[userNumber===10?0:userNumber<=9?userNumber:userNumber-1];
}

export function resolveDemoUserIdFromTin(input: string): string | null {
  const normalized = input.trim().toLowerCase();
  if (/^user(?:[1-9]|[12][0-9]|30)$/.test(normalized)) return normalized;
  const digits = normalized.replace(/\D/g, '');
  if (digits.length !== 12) return null;
  const userNumber = sampleUserNumberForTin(digits);
  return userNumber ? `user${userNumber}` : null;
}

