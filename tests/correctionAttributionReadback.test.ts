import test from 'node:test';
import assert from 'node:assert/strict';
import {verifiedCorrectionAttributions} from '../src/contracts/correctionAttributionReadback';
const paymentId='80000000-0000-4000-8000-000000000041';
const scope={paymentTransactionId:paymentId,challanNo:'SYN-REF-003',allocationItems:[
 {allocationId:'recipient-line',amountMinor:1,assessmentYear:'2025-26',economicCode:'HEAD-A'}
]};
const decision={caseId:'90000000-0000-4000-8000-000000000001',decisionMessageId:'90000000-0000-4000-8000-000000000021',
 sourceProject:'v2',occurredAt:'2026-12-05T10:00:00Z',changes:{assessmentYear:'2026-27'}};
const row={paymentId,allocationId:'recipient-line',allocationIndex:2,receiptReference:scope.challanNo,amountMinor:1,
 originalAttribution:{assessmentYear:'2025-26',circle:'Circle A',headCode:'HEAD-A'},
 correctedAttribution:{assessmentYear:'2026-27',circle:'Circle A',headCode:'HEAD-A'},
 decisions:[decision],conflictingFields:[],status:'APPLIED',financialEffectMinor:null};
test('corrected certificate retains exact scoped original and one minor unit; parent index is not recipient position',()=>{
 assert.deepEqual(verifiedCorrectionAttributions([row],scope),[row]);
 assert.equal(verifiedCorrectionAttributions(undefined,scope),undefined);
 assert.throws(()=>verifiedCorrectionAttributions([row],scope,true));
 assert.deepEqual(verifiedCorrectionAttributions([{...row,allocationIndex:0}],scope,true),[{...row,allocationIndex:0}]);
});
test('malformed, cross-owner, changed-reference, changed-amount and fake posting correction metadata fail closed',()=>{
 for(const bad of [
  {...row,paymentId:decision.caseId},{...row,allocationId:'unrelated'},{...row,amountMinor:100},
  {...row,receiptReference:'wrong'},{...row,financialEffectMinor:1},
  {...row,originalAttribution:{...row.originalAttribution,headCode:'WRONG'}},
  {...row,correctedAttribution:{...row.correctedAttribution,assessmentYear:'2028-29'}},
  {...row,decisions:[]},{...row,status:'REQUIRES_RECONCILIATION'}
 ])assert.throws(()=>verifiedCorrectionAttributions([bad],scope));
 assert.throws(()=>verifiedCorrectionAttributions([row,row],scope));
 assert.throws(()=>verifiedCorrectionAttributions([row],{...scope,allocationItems:undefined}));
 assert.throws(()=>verifiedCorrectionAttributions(null,scope));
});
test('conflicting approved field changes stay unresolved; original evidence remains unchanged',()=>{
 const second={...decision,caseId:'90000000-0000-4000-8000-000000000002',
  decisionMessageId:'90000000-0000-4000-8000-000000000022',changes:{assessmentYear:'2027-28'}};
 const conflict={...row,decisions:[decision,second],correctedAttribution:{...row.correctedAttribution,assessmentYear:null},
  conflictingFields:['assessmentYear'],status:'REQUIRES_RECONCILIATION'};
 assert.deepEqual(verifiedCorrectionAttributions([conflict],scope),[conflict]);
 assert.throws(()=>verifiedCorrectionAttributions([{...conflict,status:'APPLIED'}],scope));
 assert.throws(()=>verifiedCorrectionAttributions([{...conflict,correctedAttribution:row.correctedAttribution}],scope));
 assert.equal(row.originalAttribution.assessmentYear,'2025-26');
});
