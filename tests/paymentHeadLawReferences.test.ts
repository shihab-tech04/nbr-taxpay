import test from 'node:test';
import assert from 'node:assert/strict';
import { getSimulationHeadInformation, getPaymentHeadLawReference } from '../src/data/paymentHeadLawReferences.ts';
import { V11_SOURCE_HEADS, getVerifiedHeadReferences } from '../src/data/v11SourceHeads.ts';

test('reviewed references use current sections and preserve the original catalogue', () => {
  const expected = [[8,'50','86'],[10,'50B','87'],[75,'53F','102'],[121,'64','154–155'],[122,'68A','152'],[123,'68B','153'],[125,'74','173–174']] as const;
  for (const [id,code,section] of expected) {
    assert.equal(V11_SOURCE_HEADS.find(h=>h.id===id)?.codeEn,code);
    const ref=getPaymentHeadLawReference(id,code,'en');
    assert.equal(ref?.section,section);
    assert.match(ref?.sourceUrl ?? '', /^https:\/\/bdlaws\.minlaw\.gov\.bd\//);
    assert.ok(ref?.description);
    assert.ok(getPaymentHeadLawReference(id,code,'bn')?.description);
    assert.equal(getPaymentHeadLawReference(id,'wrong-code','en'),null);
  }
  assert.equal(getPaymentHeadLawReference(121,'64','bn')?.section,'১৫৪–১৫৫');
  assert.equal(getPaymentHeadLawReference(5,'19AAAAA','en'),null);
  assert.equal(getPaymentHeadLawReference(150,'56(1)(28)','bn'),null);
  assert.equal(getPaymentHeadLawReference(999,'64','en'),null);
});


test('all 170 heads retain their original authority status; related references never certify a crosswalk', () => {
  assert.equal(V11_SOURCE_HEADS.length,170);
  let covered=0;
  for(const head of V11_SOURCE_HEADS){
    const en=getPaymentHeadLawReference(head.id,head.codeEn,'en');
    const bn=getPaymentHeadLawReference(head.id,head.codeEn,'bn');
    assert.equal(Boolean(en),Boolean(bn));
    assert.equal(getPaymentHeadLawReference(head.id,head.codeEn+'-invalid','en'),null);
    assert.equal(getVerifiedHeadReferences(head).verifiedAcsEconomicCode,null);
    assert.equal(getVerifiedHeadReferences(head).verifiedAct2023Section,null);
    if(!en)continue;
    covered++;
    assert.notEqual(head.map,'OWNER_REVIEW');
    assert.equal(en.crosswalkStatus,'UNVERIFIED');
    assert.equal(bn?.crosswalkStatus,'UNVERIFIED');
    assert.match(en.sourceUrl,/^https:\/\/bdlaws\.minlaw\.gov\.bd\//);
    assert.ok(en.section && en.title && en.description && bn?.section && bn.title && bn.description);
  }
  assert.equal(covered,142);
});


test('all 170 simulated heads have bilingual source-bound information without legal or financial certification',()=>{
  for(const head of V11_SOURCE_HEADS){
    for(const language of ['en','bn'] as const){
      const info=getSimulationHeadInformation(head.id,head.codeEn,language);
      assert.ok(info?.title && info.description && info.sourceReference);
      assert.equal(info.legalStatus,'UNVERIFIED');
      assert.equal(info.reviewRequired,head.map==='OWNER_REVIEW'||head.id===5||head.id===150);
      assert.equal(Boolean(info.reference),Boolean(getPaymentHeadLawReference(head.id,head.codeEn,language)));
      assert.equal(getSimulationHeadInformation(head.id,head.codeEn+'-invalid',language),null);
    }
  }
  assert.equal(getSimulationHeadInformation(999,'64','en'),null);
});
