import type {Language} from '../types/tax';
import {getExplicitActSectionReference} from './paymentHeadLawReferences';

// Exact statutory identity, never a guess from payment category, source code,
// amount, or a bare section number. The source's law applicability is unverified.
export function getRecordedLedgerLawReference(recordedSection:string,language:Language){
 const normalized=recordedSection.trim().replace(/[০-৯]/g,d=>String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/[–—‑]/g,'-').replace(/\s+/g,' ');
 const match=/^(?:Income Tax Act,?\s*2023|আয়কর আইন,?\s*2023|আয়কর আইন,?\s*2023)\s*(?:[-,:]\s*)?(?:Section|ধারা)\s+(\d+(?:\s*-\s*\d+)?)$/i.exec(normalized);
 const key=match?.[1].replace(/\s/g,'');
 return key?getExplicitActSectionReference(key,language):null;
}
