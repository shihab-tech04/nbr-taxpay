import {beneficiaryChoiceParts} from './beneficiaryClassificationChoice';
import {validBeneficiaryClassification} from './beneficiaryTags';
import {
  giftRelationshipConfirmationKey,
  giftRelationshipEligibility,
  sampleRelationshipExemptionApplies,
  type GiftRelationshipEligibility,
} from './giftTaxRelationshipEligibility';

export interface CandidateDeclarationInput {
  donorTin: string | undefined;
  candidateDoneeTin: string | undefined;
  doneeChoice: string;
  doneeOther: string;
  candidateClaimRequested: boolean;
}

export interface CandidateDeclarationDerived {
  tag: string;
  relationship: string;
  doneeClassValid: boolean;
  eligibility: GiftRelationshipEligibility;
  confirmationKey: string | null;
  canConfirm: boolean;
  candidateConfirmed: boolean;
}

export interface CommittedDeclarationState {
  claimRequested: boolean;
  confirmedRelationshipKey: string | null;
}

/**
 * Pure declaration derivation for the candidate donor/donee pair in Gift Tax Step 1.
 * Keeps candidate checkbox & eligibility completely isolated from committed pair state
 * until the user explicitly commits with Add donee / Save changes.
 */
export function deriveCandidateDeclaration(input: CandidateDeclarationInput): CandidateDeclarationDerived {
  const parts = beneficiaryChoiceParts(input.doneeChoice);
  const doneeClassValid = validBeneficiaryClassification(parts.tag, parts.relationship, input.doneeOther);
  const eligibility = giftRelationshipEligibility(parts.tag, parts.relationship, input.doneeOther);
  const confirmationKey = doneeClassValid
    ? giftRelationshipConfirmationKey(
        input.donorTin,
        input.candidateDoneeTin,
        parts.tag,
        parts.relationship,
        input.doneeOther,
      )
    : null;
  const canConfirm = confirmationKey !== null;
  const candidateConfirmed = input.candidateClaimRequested && sampleRelationshipExemptionApplies(confirmationKey, confirmationKey);
  return {
    tag: parts.tag,
    relationship: parts.relationship,
    doneeClassValid,
    eligibility,
    confirmationKey,
    canConfirm,
    candidateConfirmed,
  };
}

/**
 * Resolve the exact committed declaration atomically using local candidate values
 * during Add donee / Save changes (never reading stale state after setAdded).
 */
export function resolveDoneeCommitDeclaration(input: CandidateDeclarationInput): CommittedDeclarationState {
  const derived = deriveCandidateDeclaration(input);
  if (!derived.doneeClassValid || !input.candidateClaimRequested) {
    return {claimRequested: false, confirmedRelationshipKey: null};
  }
  return {
    claimRequested: true,
    confirmedRelationshipKey: derived.confirmationKey,
  };
}

/**
 * Initialize candidate exemption claim only when editing the exact matching committed pair.
 * Any mismatched or invalidated key clears stale claims instead of leaking across pairs.
 */
export function initialDoneeEditDeclaration(input: {
  donorTin: string | undefined;
  committedDoneeTin: string | undefined;
  committedDoneeChoice: string;
  committedDoneeOther: string;
  claimRequested: boolean;
  confirmedRelationshipKey: string | null;
}): boolean {
  if (!input.claimRequested) return false;
  const parts = beneficiaryChoiceParts(input.committedDoneeChoice);
  if (!validBeneficiaryClassification(parts.tag, parts.relationship, input.committedDoneeOther)) {
    return false;
  }
  const currentKey = giftRelationshipConfirmationKey(
    input.donorTin,
    input.committedDoneeTin,
    parts.tag,
    parts.relationship,
    input.committedDoneeOther,
  );
  if (currentKey === null) {
    return input.confirmedRelationshipKey === null;
  }
  return sampleRelationshipExemptionApplies(currentKey, input.confirmedRelationshipKey);
}

/**
 * Compute whether replacing/saving donor changes the donor identity and requires
 * clearing relationship & exemption confirmation.
 */
export function resolveDonorSaveEffects(input: {
  previousDonorTin: string | undefined;
  nextDonorTin: string;
  hasCommittedDonee: boolean;
}): {donorChanged: boolean; requireDoneeReconfirmation: boolean; clearDeclaration: boolean} {
  const replacedExisting = Boolean(input.previousDonorTin && input.previousDonorTin !== input.nextDonorTin);
  const reattachedAfterRemoval = Boolean(!input.previousDonorTin && input.hasCommittedDonee);
  const donorChanged = replacedExisting || reattachedAfterRemoval;
  const requireDoneeReconfirmation = Boolean(donorChanged && input.hasCommittedDonee);
  const clearDeclaration = !input.previousDonorTin || donorChanged;
  return {donorChanged, requireDoneeReconfirmation, clearDeclaration};
}
