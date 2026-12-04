import test from 'node:test';
import assert from 'node:assert/strict';
import { deriveGiftTaxPayerPresentation } from '../src/services/giftTaxPayerPresentation.ts';
import type { TaxpayerTinProfile } from '../src/contracts/taxpayerTinProfile.ts';

const verifiedUser1Profile: TaxpayerTinProfile = {
  tin: '111111111111',
  taxpayerName: 'User 1',
  mobileNumber: '01712345678',
  emailAddress: 'owner@example.test',
  taxesZone: 'Taxes Zone 1',
  taxesCircle: 'circle-1',
  taxesRange: 'Range-1',
};

test('logged-in donor matching signed-in identity uses read-only verified fields', () => {
  const result = deriveGiftTaxPayerPresentation({
    signedIn: true,
    declaredRole: 'donor',
    selectedDonor: { tin: '111111111111', name: 'User 1' },
    ownTin: '111111111111',
    ownPayerName: 'User 1',
    verifiedProfile: verifiedUser1Profile,
  });

  assert.equal(result.donorRoleIdentityMismatch, false);
  assert.equal(result.payerProfileBound, true);
  assert.equal(result.suggestedName, 'User 1');
  assert.equal(result.suggestedTin, '111111111111');
  assert.equal(result.suggestedPhone, '01712345678');
  assert.equal(result.suggestedEmail, 'owner@example.test');
  assert.equal(result.readOnlyName, true);
  assert.equal(result.readOnlyTin, true);
  assert.equal(result.readOnlyPhone, true);
  assert.equal(result.readOnlyEmail, true);
  assert.equal(result.facilitatorAccountDetails, null);
  assert.equal(result.facilitatorBindingUnavailable, false);
});

test('logged-in donor never assumes signed-in user equals a different selected donor', () => {
  const result = deriveGiftTaxPayerPresentation({
    signedIn: true,
    declaredRole: 'donor',
    selectedDonor: { tin: '333333333333', name: 'User 3' },
    ownTin: '111111111111',
    ownPayerName: 'User 1',
    verifiedProfile: verifiedUser1Profile,
  });

  assert.equal(result.selectedDonorMatchesProfile, false);
  assert.equal(result.donorRoleIdentityMismatch, true);
  assert.equal(result.payerProfileBound, false);
  assert.equal(result.suggestedName, 'User 3');
  assert.equal(result.suggestedTin, '333333333333');
  assert.equal(result.suggestedPhone, '');
  assert.equal(result.suggestedEmail, '');
});

test('logged-out donor keeps retrieved identity read-only and missing contacts editable', () => {
  const result = deriveGiftTaxPayerPresentation({
    signedIn: false,
    declaredRole: 'donor',
    selectedDonor: { tin: '111111111111', name: 'User 1' },
    ownTin: null,
    ownPayerName: '',
    verifiedProfile: null,
  });

  assert.equal(result.donorRoleIdentityMismatch, false);
  assert.equal(result.suggestedName, 'User 1');
  assert.equal(result.suggestedTin, '111111111111');
  assert.equal(result.suggestedPhone, '');
  assert.equal(result.suggestedEmail, '');
  assert.equal(result.readOnlyName, true);
  assert.equal(result.readOnlyTin, true);
  assert.equal(result.readOnlyPhone, false);
  assert.equal(result.readOnlyEmail, false);
});

test('logged-in facilitator with complete verified registration renders read-only account details', () => {
  const result = deriveGiftTaxPayerPresentation({
    signedIn: true,
    declaredRole: 'facilitator',
    selectedDonor: { tin: '333333333333', name: 'User 3' },
    ownTin: '111111111111',
    ownPayerName: 'User 1',
    verifiedProfile: verifiedUser1Profile,
  });

  assert.equal(result.donorRoleIdentityMismatch, false);
  assert.equal(result.payerProfileBound, true);
  assert.equal(result.facilitatorBindingUnavailable, false);
  assert.deepEqual(result.facilitatorAccountDetails, {
    name: 'User 1',
    tin: '111111111111',
    mobile: '01712345678',
    email: 'owner@example.test',
  });
  assert.equal(result.readOnlyName, true);
  assert.equal(result.readOnlyTin, true);
  assert.equal(result.readOnlyPhone, true);
  assert.equal(result.readOnlyEmail, true);
});

test('logged-in facilitator with partial verified registration keeps verified identity read-only and missing mobile editable', () => {
  const partialProfile: TaxpayerTinProfile = {
    ...verifiedUser1Profile,
    mobileNumber: '',
    emailAddress: '',
  };
  const result = deriveGiftTaxPayerPresentation({
    signedIn: true,
    declaredRole: 'facilitator',
    selectedDonor: { tin: '333333333333', name: 'User 3' },
    ownTin: '111111111111',
    ownPayerName: 'User 1',
    verifiedProfile: partialProfile,
  });

  assert.equal(result.facilitatorBindingUnavailable, false);
  assert.equal(result.facilitatorAccountDetails, null);
  assert.equal(result.suggestedName, 'User 1');
  assert.equal(result.suggestedTin, '111111111111');
  assert.equal(result.suggestedPhone, '');
  assert.equal(result.readOnlyName, true);
  assert.equal(result.readOnlyTin, true);
  assert.equal(result.readOnlyPhone, false);
  assert.equal(result.readOnlyEmail, false);
});

test('logged-in facilitator without authoritative registration binding reports unavailability and never shows donor identity', () => {
  const result = deriveGiftTaxPayerPresentation({
    signedIn: true,
    declaredRole: 'facilitator',
    selectedDonor: { tin: '333333333333', name: 'User 3' },
    ownTin: '111111111111',
    ownPayerName: 'User 1',
    verifiedProfile: null,
  });

  assert.equal(result.facilitatorBindingUnavailable, true);
  assert.equal(result.facilitatorAccountDetails, null);
  assert.equal(result.payerProfileBound, false);
  assert.equal(result.suggestedName, '');
  assert.equal(result.suggestedTin, '');
  assert.equal(result.suggestedPhone, '');
  assert.equal(result.suggestedEmail, '');
  assert.equal(result.readOnlyName, true);
  assert.equal(result.readOnlyTin, true);
  assert.equal(result.readOnlyPhone, true);
  assert.equal(result.readOnlyEmail, true);
});

test('logged-out facilitator uses empty manual fields', () => {
  const result = deriveGiftTaxPayerPresentation({
    signedIn: false,
    declaredRole: 'facilitator',
    selectedDonor: { tin: '111111111111', name: 'User 1' },
    ownTin: null,
    ownPayerName: '',
    verifiedProfile: null,
  });

  assert.equal(result.facilitatorBindingUnavailable, false);
  assert.equal(result.facilitatorAccountDetails, null);
  assert.equal(result.suggestedName, '');
  assert.equal(result.suggestedTin, '');
  assert.equal(result.readOnlyName, false);
  assert.equal(result.readOnlyTin, false);
  assert.equal(result.readOnlyPhone, false);
  assert.equal(result.readOnlyEmail, false);
});
