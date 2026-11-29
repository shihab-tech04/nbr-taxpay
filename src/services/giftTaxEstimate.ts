/**
 * Gift Tax display estimate only, based on the client-supplied Gift Tax flow
 * and its progressive bracket table. Never use this calculation to initiate
 * payment, issue a government challan, or post a tax credit.
 *
 * The Tk 20,000 allowance is annual; other statutory exemptions and prior
 * gifts cannot be verified from the approved three-field form.
 */
export function parseGiftValue(input: string): number | null {
  const value = input.replace(/,/g, '').trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(value)) return null;
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount <= 0 || !Number.isSafeInteger(Math.round(amount * 100))) return null;
  return amount;
}

/** Gift Tax Act 1990, sections 3–4 and Schedule: progressive widths, in paisa.
 * https://bdcode.gov.bd/upload/bdcodeact/2024-01-22-10-15-31-37.-Act-No.-44-of-1990_1996_fina-ka.pdf
 * The sample payment contract assumes zero prior non-exempt gifts. A verified
 * annual history can be supplied by a future authorized assessment integration;
 * never infer it from sample payment history or unverified TIN data.
 */
export const GIFT_TAX_ANNUAL_ALLOWANCE_MINOR = 2_000_000;
const brackets = [
  {widthMinor:50_000_000,rate:5},
  {widthMinor:100_000_000,rate:10},
  {widthMinor:200_000_000,rate:15},
  {widthMinor:Number.MAX_SAFE_INTEGER,rate:20},
] as const;

export type GiftTaxSlab = {
  rate:5|10|15|20;
  taxableMinor:number;
  taxMinor:number;
};
export type GiftTaxBreakdown = {
  giftMinor:number;
  exemptMinor:number;
  taxableMinor:number;
  taxMinor:number;
  relationshipExempt:boolean;
  priorNonExemptMinor:number;
  slabs:GiftTaxSlab[];
};

const minorValue=(value:number):number|null=>{
  const minor=Math.round(value*100);
  return Number.isFinite(value)&&value>=0&&Number.isSafeInteger(minor)?minor:null;
};
// Exact positive half-up rounding, same as the existing SQL numeric calculation.
// BigInt prevents intermediate multiplication from exceeding safe integer precision.
const slabTax=(minor:number,rate:number):number=>Number((BigInt(minor)*BigInt(rate)+50n)/100n);

/** Current-gift incremental estimate. Prior amount means earlier non-exempt gifts
 * in the same donor financial year, before the annual allowance (not taxes paid).
 * For the existing sample UI the explicit assumption is zero prior gifts.
 */
export function giftTaxBreakdown(giftValue:number,relationshipExempt=false,priorNonExemptValue=0):GiftTaxBreakdown|null {
  const giftMinor=minorValue(giftValue);
  const priorNonExemptMinor=minorValue(priorNonExemptValue);
  if(giftMinor===null||priorNonExemptMinor===null||!Number.isSafeInteger(giftMinor+priorNonExemptMinor))return null;
  const remainingAllowance=Math.max(0,GIFT_TAX_ANNUAL_ALLOWANCE_MINOR-priorNonExemptMinor);
  const exemptMinor=relationshipExempt?giftMinor:Math.min(giftMinor,remainingAllowance);
  const taxableMinor=giftMinor-exemptMinor;
  let before=Math.max(0,priorNonExemptMinor-GIFT_TAX_ANNUAL_ALLOWANCE_MINOR);
  let after=before+taxableMinor;
  const slabs=brackets.map(({widthMinor,rate})=>{
    const oldPart=Math.min(before,widthMinor),newPart=Math.min(after,widthMinor);
    before-=oldPart;after-=newPart;
    return {rate,taxableMinor:newPart-oldPart,taxMinor:slabTax(newPart,rate)-slabTax(oldPart,rate)};
  });
  return {giftMinor,exemptMinor,taxableMinor,relationshipExempt,priorNonExemptMinor,
    taxMinor:slabs.reduce((total,slab)=>total+slab.taxMinor,0),slabs};
}

/** Preserve the established positive sample SQL contract and historical callers. */
export function estimateGiftTax(giftValue:number):number|null {
  const breakdown=giftTaxBreakdown(giftValue);
  return breakdown===null?null:breakdown.taxMinor/100;
}
