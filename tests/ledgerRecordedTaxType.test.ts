import assert from 'node:assert/strict';
import test from 'node:test';
import {taxTypeFromRecordedCategory,taxTypeFromExplicitServiceLabel} from '../src/services/ledgerRecordedTaxType';

test('exact recorded service code maps application tax type without inventing legal applicability',()=>{
  assert.equal(taxTypeFromRecordedCategory('TAX_WITH_RETURN','en'),'Income Tax');
  assert.equal(taxTypeFromRecordedCategory('ADVANCE_TAX','bn'),'আয়কর');
  assert.equal(taxTypeFromRecordedCategory('GIFT_TAX','bn'),'দানকর');
  assert.equal(taxTypeFromRecordedCategory('TRAVEL_TAX','en'),'Travel Tax');
  for(const unknown of ['OTHER_TAX_PAYMENT','UNALLOCATED','Section 64','__proto__','PENALTY_UNKNOWN',null])assert.equal(taxTypeFromRecordedCategory(unknown,'en'),undefined);
});
test('only explicit type labels map external or receipt allocation text',()=>{
  assert.equal(taxTypeFromExplicitServiceLabel('Gift Tax','bn'),'দানকর');
  assert.equal(taxTypeFromExplicitServiceLabel('  Income Tax  ','en'),'Income Tax');
  assert.equal(taxTypeFromExplicitServiceLabel('ভ্রমণ কর','en'),'Travel Tax');
  for(const unknown of ['Source tax deposit','Section 102','Tax with Return + Gift Tax','Bank','Penalty','Other tax',undefined])assert.equal(taxTypeFromExplicitServiceLabel(unknown,'en'),undefined);
});
