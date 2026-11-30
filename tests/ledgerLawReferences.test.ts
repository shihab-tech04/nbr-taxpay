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
