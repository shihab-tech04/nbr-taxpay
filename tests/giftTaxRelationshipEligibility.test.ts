import {test} from 'node:test';
import assert from 'node:assert/strict';
import {giftRelationshipEligibility, giftRelationshipConfirmationKey, sampleRelationshipExemptionApplies} from '../src/services/giftTaxRelationshipEligibility';

test('Section 4(1)(h) names only the specific supported relations; generic sibling tag requires clarification',()=>{
  for(const relation of ['father','mother','son','daughter','spouse']){
    assert.equal(giftRelationshipEligibility('friends_family',relation,null),'qualifying_relationship');
  }
  assert.equal(giftRelationshipEligibility('friends_family','siblings',null),'full_sibling_required');
  assert.equal(giftRelationshipEligibility('friends_family','friends',null),'not_established');
  assert.equal(giftRelationshipEligibility('clients',null,null),'not_established');
  for(const text of ['father','own brother','spouse','আপন ভাই']){
    assert.equal(giftRelationshipEligibility('others',null,text),'not_established');
  }
  for(const [tag,relation,other] of [[null,null,null],['friends_family','uncle',null],['friends_family','father','fake'],['others',null,''],['clients','father',null]]){
    assert.equal(giftRelationshipEligibility(tag,relation,other),'unselected');
  }
});

test('Zero sample estimate requires confirmation matching two distinct valid TINs and eligible relationship',()=>{
  const donor='111111111111',donee='222222222222';
  const key=giftRelationshipConfirmationKey(donor,donee,'friends_family','father',null);
  assert.ok(key);
  assert.equal(sampleRelationshipExemptionApplies(key,null),false);
  assert.equal(sampleRelationshipExemptionApplies(key,key),true);
  for(const [d,r,tag,relation,other] of [
    [donee,donor,'friends_family','father',null],
    [donor,'333333333333','friends_family','father',null],
    [donor,donee,'friends_family','mother',null],
    [donor,donee,'friends_family','siblings',null],
    [donor,donee,'friends_family','friends',null],
    [donor,donee,'others',null,'father'],
    [donor,donor,'friends_family','father',null],
    ['invalid',donee,'friends_family','father',null],
    [undefined,donee,'friends_family','father',null],
  ] as const){
    assert.equal(sampleRelationshipExemptionApplies(giftRelationshipConfirmationKey(d,r,tag,relation,other),key),false);
  }
  assert.equal(sampleRelationshipExemptionApplies(null,null),false);
  const sibling=giftRelationshipConfirmationKey(donor,donee,'friends_family','siblings',null);
  assert.ok(sibling);
  assert.equal(sampleRelationshipExemptionApplies(sibling,null),false);
  assert.equal(sampleRelationshipExemptionApplies(sibling,sibling),true);
});
