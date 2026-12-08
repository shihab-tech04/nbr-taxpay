import assert from 'node:assert/strict';
import test from 'node:test';
import {
  deriveCandidateDeclaration,
  initialDoneeEditDeclaration,
  resolveDoneeCommitDeclaration,
  resolveDonorSaveEffects,
} from '../src/services/giftTaxStep1State';
import {giftRelationshipConfirmationKey, sampleRelationshipExemptionApplies} from '../src/services/giftTaxRelationshipEligibility';

test('deriveCandidateDeclaration distinguishes eligible, full-sibling, non-qualifying, and invalid candidate inputs', () => {
  const fatherUnclaimed = deriveCandidateDeclaration({
    donorTin: '111111111111',
    candidateDoneeTin: '222222222222',
    doneeChoice: 'friends_family:father',
    doneeOther: '',
    candidateClaimRequested: false,
  });
  assert.equal(fatherUnclaimed.doneeClassValid, true);
  assert.equal(fatherUnclaimed.eligibility, 'qualifying_relationship');
  assert.equal(fatherUnclaimed.canConfirm, true);
  assert.equal(fatherUnclaimed.candidateConfirmed, false);

  const siblingClaimed = deriveCandidateDeclaration({
    donorTin: '111111111111',
    candidateDoneeTin: '222222222222',
    doneeChoice: 'friends_family:siblings',
    doneeOther: '',
    candidateClaimRequested: true,
  });
  assert.equal(siblingClaimed.eligibility, 'full_sibling_required');
  assert.equal(siblingClaimed.canConfirm, true);
  assert.equal(siblingClaimed.candidateConfirmed, true);

  const friendClaimed = deriveCandidateDeclaration({
    donorTin: '111111111111',
    candidateDoneeTin: '222222222222',
    doneeChoice: 'friends_family:friends',
    doneeOther: '',
    candidateClaimRequested: true,
  });
  assert.equal(friendClaimed.eligibility, 'not_established');
  assert.equal(friendClaimed.canConfirm, false);
  assert.equal(friendClaimed.candidateConfirmed, false);

  const sameTin = deriveCandidateDeclaration({
    donorTin: '111111111111',
    candidateDoneeTin: '111111111111',
    doneeChoice: 'friends_family:father',
    doneeOther: '',
    candidateClaimRequested: true,
  });
  assert.equal(sameTin.confirmationKey, null);
  assert.equal(sameTin.candidateConfirmed, false);

  const emptyOther = deriveCandidateDeclaration({
    donorTin: '111111111111',
    candidateDoneeTin: '222222222222',
    doneeChoice: 'others',
    doneeOther: '   ',
    candidateClaimRequested: true,
  });
  assert.equal(emptyOther.doneeClassValid, false);
  assert.equal(emptyOther.confirmationKey, null);
});

test('resolveDoneeCommitDeclaration commits qualifying claim atomically and prevents non-qualifying or unclaimed exemption', () => {
  const claimedQualifying = resolveDoneeCommitDeclaration({
    donorTin: '111111111111',
    candidateDoneeTin: '222222222222',
    doneeChoice: 'friends_family:father',
    doneeOther: '',
    candidateClaimRequested: true,
  });
  const expectedKey = giftRelationshipConfirmationKey('111111111111', '222222222222', 'friends_family', 'father', '');
  assert.equal(claimedQualifying.claimRequested, true);
  assert.equal(claimedQualifying.confirmedRelationshipKey, expectedKey);
  assert.equal(sampleRelationshipExemptionApplies(expectedKey, claimedQualifying.confirmedRelationshipKey), true);

  // Unclaimed qualifying pair never automatically turns exempt.
  const unclaimedQualifying = resolveDoneeCommitDeclaration({
    donorTin: '111111111111',
    candidateDoneeTin: '222222222222',
    doneeChoice: 'friends_family:father',
    doneeOther: '',
    candidateClaimRequested: false,
  });
  assert.equal(unclaimedQualifying.claimRequested, false);
  assert.equal(unclaimedQualifying.confirmedRelationshipKey, null);
  assert.equal(sampleRelationshipExemptionApplies(expectedKey, unclaimedQualifying.confirmedRelationshipKey), false);

  // Non-qualifying claim remains requested-not-applied and never grants relationshipExempt.
  const nonQualifying = resolveDoneeCommitDeclaration({
    donorTin: '111111111111',
    candidateDoneeTin: '222222222222',
    doneeChoice: 'friends_family:friends',
    doneeOther: '',
    candidateClaimRequested: true,
  });
  assert.equal(nonQualifying.claimRequested, true);
  assert.equal(nonQualifying.confirmedRelationshipKey, null);
  assert.equal(sampleRelationshipExemptionApplies(expectedKey, nonQualifying.confirmedRelationshipKey), false);
});

test('initialDoneeEditDeclaration preserves exact pair declaration and rejects stale or mismatched confirmation keys', () => {
  const validKey = giftRelationshipConfirmationKey('111111111111', '222222222222', 'friends_family', 'siblings', '');

  assert.equal(
    initialDoneeEditDeclaration({
      donorTin: '111111111111',
      committedDoneeTin: '222222222222',
      committedDoneeChoice: 'friends_family:siblings',
      committedDoneeOther: '',
      claimRequested: true,
      confirmedRelationshipKey: validKey,
    }),
    true,
  );

  // Stale key bound to a different donor or donee must not pre-check the checkbox.
  assert.equal(
    initialDoneeEditDeclaration({
      donorTin: '333333333333',
      committedDoneeTin: '222222222222',
      committedDoneeChoice: 'friends_family:siblings',
      committedDoneeOther: '',
      claimRequested: true,
      confirmedRelationshipKey: validKey,
    }),
    false,
  );

  // Non-qualifying requested claim preserves checkbox only when key is null.
  assert.equal(
    initialDoneeEditDeclaration({
      donorTin: '111111111111',
      committedDoneeTin: '222222222222',
      committedDoneeChoice: 'friends_family:friends',
      committedDoneeOther: '',
      claimRequested: true,
      confirmedRelationshipKey: null,
    }),
    true,
  );
  assert.equal(
    initialDoneeEditDeclaration({
      donorTin: '111111111111',
      committedDoneeTin: '222222222222',
      committedDoneeChoice: 'friends_family:friends',
      committedDoneeOther: '',
      claimRequested: true,
      confirmedRelationshipKey: validKey,
    }),
    false,
  );
});

test('resolveDonorSaveEffects requires reconfirmation and clears declaration when donor changes, while keeping unchanged donor', () => {
  const replaced = resolveDonorSaveEffects({
    previousDonorTin: '111111111111',
    nextDonorTin: '333333333333',
    hasCommittedDonee: true,
  });
  assert.deepEqual(replaced, {
    donorChanged: true,
    requireDoneeReconfirmation: true,
    clearDeclaration: true,
  });

  const unchanged = resolveDonorSaveEffects({
    previousDonorTin: '111111111111',
    nextDonorTin: '111111111111',
    hasCommittedDonee: true,
  });
  assert.deepEqual(unchanged, {
    donorChanged: false,
    requireDoneeReconfirmation: false,
    clearDeclaration: false,
  });

  const reattachedAfterRemoval = resolveDonorSaveEffects({
    previousDonorTin: undefined,
    nextDonorTin: '333333333333',
    hasCommittedDonee: true,
  });
  assert.deepEqual(reattachedAfterRemoval, {
    donorChanged: true,
    requireDoneeReconfirmation: true,
    clearDeclaration: true,
  });
});
