import test from 'node:test';
import assert from 'node:assert/strict';
import { DEMO_USERS } from '../src/data/demoUsers';
import { sampleTinForUserNumber } from '../src/data/sampleTinSuggestions';
import { demoIncomeTaxTypeForTin, incomeTaxEntityTypeLabel } from '../src/services/demoIncomeTaxType';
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
