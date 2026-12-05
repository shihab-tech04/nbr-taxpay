import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_USERS } from '../src/data/demoUsers';
import { sampleTinForUserNumber } from '../src/data/sampleTinSuggestions';
import {
  demoIncomeTaxTypeForTin,
  demoTaxpayerCardClassificationLabel,
  incomeTaxEntityTypeLabel,
  resolveUnifiedIncomeTaxType,
  taxpayerCardClassificationLabel,
} from '../src/services/demoIncomeTaxType';
import { demoTaxpayerFixtureForTin } from '../src/data/demoTaxpayerCatalogue';

test('fictional User 2 and User 3 assignments are preserved independently of their roles', () => {
  assert.equal(demoIncomeTaxTypeForTin(sampleTinForUserNumber(2)!), 'NON_COMPANY');
  assert.equal(demoIncomeTaxTypeForTin(sampleTinForUserNumber(3)!), 'COMPANY');
  assert.equal(incomeTaxEntityTypeLabel('NON_COMPANY', 'en'), 'Person other than company');
  assert.equal(incomeTaxEntityTypeLabel('COMPANY', 'en'), 'Company');
  assert.equal(incomeTaxEntityTypeLabel('NON_COMPANY', 'bn'), 'কোম্পানি ব্যতীত ব্যক্তি');
  assert.equal(incomeTaxEntityTypeLabel('COMPANY', 'bn'), 'কোম্পানি');
});

test('all thirty fixtures use explicit catalogue assignments, including withholding-role Users 21 and 28', () => {
  for (let i = 1; i <= 30; i++) {
    const tin = sampleTinForUserNumber(i);
    assert.ok(tin);
    const id = `user${i}` as keyof typeof DEMO_USERS;
    assert.ok(Object.hasOwn(DEMO_USERS[id], 'incomeTaxEntityType'));
    assert.equal(demoIncomeTaxTypeForTin(tin!), DEMO_USERS[id].incomeTaxEntityType);
    assert.equal(demoIncomeTaxTypeForTin(DEMO_USERS[id].tin), DEMO_USERS[id].incomeTaxEntityType);
    assert.ok(DEMO_USERS[id].incomeTaxEntityType === 'NON_COMPANY' || DEMO_USERS[id].incomeTaxEntityType === 'COMPANY');
  }
  assert.equal(DEMO_USERS.user14.role, 'WITHHOLDING_AGENT');
  assert.equal(DEMO_USERS.user14.incomeTaxEntityType, 'COMPANY');
  assert.equal(DEMO_USERS.user21.role, 'WITHHOLDING_AGENT');
  assert.equal(DEMO_USERS.user21.incomeTaxEntityType, 'NON_COMPANY');
  assert.equal(DEMO_USERS.user28.role, 'WITHHOLDING_AGENT');
  assert.equal(DEMO_USERS.user28.incomeTaxEntityType, 'COMPANY');
});

test('all thirty demo jurisdictions are stable and shared by exact fixture TINs and sample aliases', () => {
  for (let i = 1; i <= 30; i++) {
    const id = `user${i}` as keyof typeof DEMO_USERS;
    const alias = sampleTinForUserNumber(i)!;
    const byAlias = demoTaxpayerFixtureForTin(alias);
    const byFixtureTin = demoTaxpayerFixtureForTin(DEMO_USERS[id].tin);
    assert.ok(byAlias);
    assert.ok(byFixtureTin);
    assert.equal(byAlias.user.id, id);
    assert.equal(byAlias.simulationOnly, true);
    assert.deepEqual(byAlias, byFixtureTin);
    assert.deepEqual(byAlias.jurisdiction, {
      taxZone: `Taxes Zone ${i}`,
      taxCircle: `circle-${i}`,
      taxRange: `Range-${i}`,
      source: 'DEMO_FIXTURE',
    });
  }
  assert.equal(demoTaxpayerFixtureForTin('123456789012'), null);
  assert.equal(demoTaxpayerFixtureForTin('1234567890123'), null);
});

test('TIN length or digits alone never determine legal entity classification', () => {
  assert.equal(demoIncomeTaxTypeForTin('123456789012'), null);
  assert.equal(demoIncomeTaxTypeForTin('1234567890123'), null);
});

test('shared card classification helper handles EN/BN and never misclassifies null or unknown TINs as Individual', () => {
  assert.equal(taxpayerCardClassificationLabel('COMPANY', 'en'), 'Company');
  assert.equal(taxpayerCardClassificationLabel('NON_COMPANY', 'en'), 'Individual');
  assert.equal(taxpayerCardClassificationLabel('COMPANY', 'bn'), 'কোম্পানি');
  assert.equal(taxpayerCardClassificationLabel('NON_COMPANY', 'bn'), 'ব্যক্তি');
  assert.equal(taxpayerCardClassificationLabel(null, 'en'), undefined);
  assert.equal(taxpayerCardClassificationLabel(undefined, 'bn'), undefined);

  assert.equal(demoTaxpayerCardClassificationLabel(sampleTinForUserNumber(21)!, 'en'), 'Individual');
  assert.equal(demoTaxpayerCardClassificationLabel(sampleTinForUserNumber(28)!, 'en'), 'Company');
  assert.equal(demoTaxpayerCardClassificationLabel(sampleTinForUserNumber(21)!, 'bn'), 'ব্যক্তি');
  assert.equal(demoTaxpayerCardClassificationLabel(sampleTinForUserNumber(28)!, 'bn'), 'কোম্পানি');
  assert.equal(demoTaxpayerCardClassificationLabel('123456789012', 'en'), undefined);
});

test('resolveUnifiedIncomeTaxType recomputes on taxpayer switch and corrects stale drafts while allowing unmapped legacy fallback', () => {
  const user21Tin = sampleTinForUserNumber(21)!;
  const user28Tin = sampleTinForUserNumber(28)!;

  // Switching from Account 21 (NON_COMPANY) to Account 28 (COMPANY) always overrides stale value.
  assert.equal(resolveUnifiedIncomeTaxType(user28Tin, demoIncomeTaxTypeForTin, 'NON_COMPANY'), 'COMPANY');
  // Switching from Account 28 (COMPANY) to Account 21 (NON_COMPANY) always overrides stale value.
  assert.equal(resolveUnifiedIncomeTaxType(user21Tin, demoIncomeTaxTypeForTin, 'COMPANY'), 'NON_COMPANY');
  // Switching to an unknown/unverified TIN without legacy fallback returns null (never inherits prior taxpayer).
  assert.equal(resolveUnifiedIncomeTaxType('123456789012', demoIncomeTaxTypeForTin), null);
  assert.equal(resolveUnifiedIncomeTaxType('', demoIncomeTaxTypeForTin), null);
  // Approved legacy draft recovery preserves saved classification only when TIN has no catalogue assignment.
  assert.equal(resolveUnifiedIncomeTaxType('123456789012', demoIncomeTaxTypeForTin, 'NON_COMPANY'), 'NON_COMPANY');
});

