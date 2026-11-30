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
  assert.equal(covered,164);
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


test('R08 reviewed additions and historical repeal are explicitly separated from current applicability',()=>{
 for(const [id,code,section] of [[1,"16A","18"],[2,"16F","23"],[3,"16G","22"],[4,"19AAAA","24"],[6,"19BBBBB","24"],[7,"19DD","24"],[51,"52M","124"],[56,"52T","99"],[61,"53AA","132"],[80,"53HH","128"],[82,"53J","109"],[168,"53J(1)","109"],[86,"53P","115"],[134,"124(2)","266"],[136,"124(4)","266"],[153,"19G","21"],[148,"SRO214","139"],[149,"SRO215","138"]] as const){
  const en=getPaymentHeadLawReference(id,code,'en');
  const bn=getPaymentHeadLawReference(id,code,'bn');
  assert.equal(en?.section,section);
  assert.ok(bn?.description && en?.description);
  assert.equal(en?.crosswalkStatus,'UNVERIFIED');
 }
 for(const language of ['en','bn'] as const){
  const info=getSimulationHeadInformation(58,'52V',language);
  assert.ok(info?.historicalNotice?.description);
  assert.equal(info?.reference,null);
  assert.equal(info?.legalStatus,'UNVERIFIED');
  assert.equal(getSimulationHeadInformation(58,'wrong',language),null);
 }
 assert.equal(getSimulationHeadInformation(56,'52T','en')?.historicalNotice,null);
});


test('R08 all 170 catalogue entries have an explicit related, historical or owner-review disposition',()=>{
 let related=0,historical=0,review=0;
 for(const head of V11_SOURCE_HEADS){
  const en=getSimulationHeadInformation(head.id,head.codeEn,'en')!;
  const bn=getSimulationHeadInformation(head.id,head.codeEn,'bn')!;
  assert.equal(Boolean(en.reference),Boolean(bn.reference));
  assert.equal(Boolean(en.historicalNotice),Boolean(bn.historicalNotice));
  if(en.reference){related++;assert.ok(en.reference.description && bn.reference?.description);}
  else if(en.historicalNotice){historical++;assert.ok(en.historicalNotice.description && bn.historicalNotice?.description);assert.match(en.historicalNotice.sourceUrl,/^https:\/\/bdlaws\.minlaw\.gov\.bd\//);}
  else {review++;assert.ok(en.reviewRequired);}
  assert.equal(en.legalStatus,'UNVERIFIED');
 }
 assert.deepEqual({related,historical,review},{related:164,historical:4,review:2});
});
