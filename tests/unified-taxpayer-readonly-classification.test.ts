import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { demoIncomeTaxTypeForTin } from '../src/services/demoIncomeTaxType';
import { sampleTinForUserNumber } from '../src/data/sampleTinSuggestions';

test('fictional entity type is read from explicit metadata rather than withholding-agent role or TIN digits', () => {
  assert.equal(demoIncomeTaxTypeForTin(sampleTinForUserNumber(21)!), 'NON_COMPANY');
  assert.equal(demoIncomeTaxTypeForTin('9000000000021'), 'NON_COMPANY');
  assert.equal(demoIncomeTaxTypeForTin(sampleTinForUserNumber(28)!), 'COMPANY');
  assert.equal(demoIncomeTaxTypeForTin('9000000000028'), 'COMPANY');
  assert.equal(demoIncomeTaxTypeForTin(sampleTinForUserNumber(14)!), 'COMPANY');
  assert.equal(demoIncomeTaxTypeForTin('222222222222'), 'NON_COMPANY');
  assert.equal(demoIncomeTaxTypeForTin('333333333333'), 'COMPANY');
});

test('unified payment cannot override profile classification or restore overrides from a draft', () => {
  const workspace = readFileSync(new URL('../src/components/screens/UnifiedTaxpayerWorkspace.tsx', import.meta.url), 'utf8');
  const payment = readFileSync(new URL('../src/components/screens/GuestPayment.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(workspace, /onClassification|<select\b/);
  assert.match(workspace, /Taxpayer type unverified\. Remove this taxpayer to continue\./);
  assert.doesNotMatch(payment, /taxpayerEntityOverrides|setTaxpayerEntityOverrides/);
  assert.match(payment, /const entityTypeForTin = demoIncomeTaxTypeForTin;/);
  assert.match(payment, /batchTaxpayers\.some\(person => !entityTypeForTin\(person\.tin\)\)/);
});
