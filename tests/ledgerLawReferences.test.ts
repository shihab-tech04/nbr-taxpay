import test from 'node:test';
import assert from 'node:assert/strict';
import {getRecordedLedgerLawReference} from '../src/data/ledgerLawReferences';
test('ledger requires an explicit supported Act and section; never infer from legacy section or category',()=>{
 for(const ambiguous of ['Section 64','64','Section 102','Income Tax Ordinance, 1984 — Section 102','Income Tax Act, 2023 — Section 64','Income Tax Act, 2023 — Section 102 extra','Income Tax Act, 2023 — Section 173','']){
  assert.equal(getRecordedLedgerLawReference(ambiguous,'en'),null);
 }
 assert.equal(getRecordedLedgerLawReference('Income Tax Act, 2023 — Section 102','en')?.section,'102');
 assert.equal(getRecordedLedgerLawReference('আয়কর আইন, ২০২৩ — ধারা ১০২','bn')?.section,'১০২');
 assert.equal(getRecordedLedgerLawReference('Income Tax Act, 2023 — Section 154–155','en')?.section,'154–155');
 assert.equal(getRecordedLedgerLawReference('Income Tax Act, 2023 — Section 102','en')?.crosswalkStatus,'UNVERIFIED');
});


test('explicit current Act sections reuse reviewed statutory text without certifying the payment crosswalk',()=>{
 for(const section of ['89','90','107','119','123','125','138','265','291']){
  const en=getRecordedLedgerLawReference('Income Tax Act, 2023 — Section '+section,'en');
  const bn=getRecordedLedgerLawReference('আয়কর আইন, ২০২৩ — ধারা '+section,'bn');
  assert.equal(en?.section,section);
  assert.ok(en?.title && en.description && bn?.title && bn.description);
  assert.equal(en?.crosswalkStatus,'UNVERIFIED');
  assert.equal(bn?.crosswalkStatus,'UNVERIFIED');
 }
 for(const ambiguous of ['89','Section 89','Income Tax Ordinance, 1984 — Section 89','Income Tax Act, 2023 — Section 9999','Income Tax Act, 2023 — Section 89–90'])assert.equal(getRecordedLedgerLawReference(ambiguous,'en'),null);
});
