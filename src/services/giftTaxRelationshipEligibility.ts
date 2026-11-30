import {validBeneficiaryClassification} from './beneficiaryTags';

/**
 * Gift Tax Act, 1990, section 4(1)(h) / ধারা ৪(১)(জ).
 * Official source: https://bdlaws.minlaw.gov.bd/act-print-743/section-print-30416.html
 * The existing TIN directory and relationship tags are fictional/user-declared.
 * This policy is ONLY for a nonfinancial sample; never asserts NBR verification.
 * Section 4(2)'s annual allowance and other exemptions are distinct.
 */
export const GIFT_RELATIONSHIP_LAW_URL = 'https://bdlaws.minlaw.gov.bd/act-print-743/section-print-30416.html';
export type GiftRelationshipEligibility = 'unselected' | 'qualifying_relationship' | 'full_sibling_required' | 'not_established';

export function giftRelationshipEligibility(tag:unknown, relationship:unknown, otherLabel:unknown):GiftRelationshipEligibility {
  if (!validBeneficiaryClassification(tag,relationship,otherLabel)) return 'unselected';
  if(tag !== 'friends_family') return 'not_established';
  switch(relationship){
    case 'father': case 'mother': case 'son': case 'daughter': case 'spouse':
      return 'qualifying_relationship';
    case 'siblings': return 'full_sibling_required';
    default: return 'not_established';
  }
}

/** Bind a sample declaration to the exact two identities and committed relationship. */
export function giftRelationshipConfirmationKey(
  donorTin:string|undefined, doneeTin:string|undefined, tag:unknown, relationship:unknown, otherLabel:unknown
):string|null {
  if(!donorTin || !doneeTin || !/^\d{12}$/.test(donorTin) || !/^\d{12}$/.test(doneeTin) || donorTin===doneeTin) return null;
  const eligibility=giftRelationshipEligibility(tag,relationship,otherLabel);
  return eligibility==='qualifying_relationship'||eligibility==='full_sibling_required'
    ? JSON.stringify([donorTin,doneeTin,tag,relationship]) : null;
}

/** A deliberate matching declaration is necessary for a zero-tax relationship scenario.
 * Other relationships and stale/absent confirmations retain the existing estimate.
 * Never use the result to establish official exemption or to authorize a financial write.
 */
export function sampleRelationshipExemptionApplies(key:string|null, confirmedKey:string|null):boolean {
  return key!==null && key===confirmedKey;
}
