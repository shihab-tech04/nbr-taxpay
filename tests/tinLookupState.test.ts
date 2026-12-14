import test from 'node:test';
import assert from 'node:assert/strict';
import {
  resolveTinSearchActionState,
  resolveUnifiedTaxpayerSearch,
} from '../src/utils/tinLookupState.ts';
import { lookupSampleTaxpayer } from '../src/services/sampleTaxpayerLookup.ts';
import { demoIncomeTaxTypeForTin } from '../src/services/demoIncomeTaxType.ts';

test('resolveTinSearchActionState maps blank, ready, and searched-result states cleanly', () => {
  // State 1: blank or incomplete TIN -> disabled Search button
  assert.equal(resolveTinSearchActionState({ canSearch: false, locked: false, resultShown: false }), 'disabled');
  // State 2: full TIN entered -> active Search button
  assert.equal(resolveTinSearchActionState({ canSearch: true, locked: false, resultShown: false }), 'search');
  // State 3: searched result shown -> Clear button replaces Search button
  assert.equal(resolveTinSearchActionState({ canSearch: true, locked: false, resultShown: true }), 'clear');
  assert.equal(resolveTinSearchActionState({ canSearch: false, locked: false, resultShown: true }), 'clear');
  // Locked/readonly -> always disabled
  assert.equal(resolveTinSearchActionState({ canSearch: true, locked: true, resultShown: true }), 'disabled');
});

test('resolveUnifiedTaxpayerSearch resolves saved beneficiaries first and database TINs for non-beneficiaries', () => {
  const savedBeneficiaries = [
    { tin: '222222222222', display_name: 'Karim Traders', listName: 'Clients' },
    { tin: '555555555555', display_name: 'Custom Saved Taxpayer', listName: 'Family' },
  ];

  // Saved beneficiary match wins over database default label and tags source = beneficiary
  const beneficiaryMatch = resolveUnifiedTaxpayerSearch({
    tin: '222222222222',
    savedBeneficiaries,
    lookupDatabaseTaxpayer: lookupSampleTaxpayer,
    resolveClassification: demoIncomeTaxTypeForTin,
  });
  assert.ok(beneficiaryMatch);
  assert.equal(beneficiaryMatch.source, 'beneficiary');
  assert.equal(beneficiaryMatch.nameEn, 'Karim Traders');
  assert.equal(beneficiaryMatch.listName, 'Clients');
  assert.ok(beneficiaryMatch.classification);

  // Database TIN not added as beneficiary resolves cleanly with source = database
  const dbMatch = resolveUnifiedTaxpayerSearch({
    tin: '333333333333',
    savedBeneficiaries,
    lookupDatabaseTaxpayer: lookupSampleTaxpayer,
    resolveClassification: demoIncomeTaxTypeForTin,
  });
  assert.ok(dbMatch);
  assert.equal(dbMatch.source, 'database');
  assert.equal(dbMatch.tin, '333333333333');
  assert.ok(dbMatch.nameEn.length > 0);
  assert.ok(dbMatch.classification);

  // Custom saved beneficiary TIN not in sample database still resolves
  const customSaved = resolveUnifiedTaxpayerSearch({
    tin: '123456789012',
    savedBeneficiaries: [{ tin: '123456789012', display_name: 'Nadia Chowdhury', listName: 'Family' }],
    lookupDatabaseTaxpayer: lookupSampleTaxpayer,
    resolveClassification: demoIncomeTaxTypeForTin,
  });
  assert.ok(customSaved);
  assert.equal(customSaved.source, 'beneficiary');
  assert.equal(customSaved.nameEn, 'Nadia Chowdhury');
  assert.equal(customSaved.classification, null);

  // An account link alone does not establish a legal taxpayer classification.
  const ownUnknown = resolveUnifiedTaxpayerSearch({
    tin: '123456789012',
    ownProfile: { tin: '123456789012', name: 'Unclassified test account' },
    lookupDatabaseTaxpayer: lookupSampleTaxpayer,
    resolveClassification: demoIncomeTaxTypeForTin,
  });
  assert.equal(ownUnknown?.source, 'self');
  assert.equal(ownUnknown?.classification, null);

  // Unknown non-beneficiary TIN returns null
  const missing = resolveUnifiedTaxpayerSearch({
    tin: '987654321098',
    savedBeneficiaries,
    lookupDatabaseTaxpayer: lookupSampleTaxpayer,
    resolveClassification: demoIncomeTaxTypeForTin,
  });
  assert.equal(missing, null);
});
