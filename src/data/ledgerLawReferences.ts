import type {Language} from '../types/tax';
import {getPaymentHeadLawReference} from './paymentHeadLawReferences';

// Exact statutory identity, never a guess from payment category, source code,
// amount, or a bare section number. The source's law applicability is unverified.
const explicitActSections:Readonly<Record<string,readonly [number,string]>>=Object.freeze({
 '86':[8,'50'],'87':[10,'50B'],'102':[75,'53F'],'152':[122,'68A'],'153':[123,'68B'],
 '154-155':[121,'64'],'173-174':[125,'74']
});
export function getRecordedLedgerLawReference(recordedSection:string,language:Language){
 const normalized=recordedSection.trim().replace(/[০-৯]/g,d=>String('০১২৩৪৫৬৭৮৯'.indexOf(d))).replace(/[–—‑]/g,'-').replace(/\s+/g,' ');
 const match=/^(?:Income Tax Act,?\s*2023|আয়কর আইন,?\s*2023|আয়কর আইন,?\s*2023)\s*(?:[-,:]\s*)?(?:Section|ধারা)\s+(\d+(?:\s*-\s*\d+)?)$/i.exec(normalized);
 const key=match?.[1].replace(/\s/g,'');
 if(!key||!Object.prototype.hasOwnProperty.call(explicitActSections,key))return null;
 const [id,sourceCode]=explicitActSections[key];
 return getPaymentHeadLawReference(id,sourceCode,language);
}
