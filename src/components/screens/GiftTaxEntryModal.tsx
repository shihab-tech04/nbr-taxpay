import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {demoTaxpayerCardClassificationLabel} from '../../services/demoIncomeTaxType';
import {isPaymentRemarksValid} from '../../services/challanRemarks';
import {deriveGiftTaxJourney} from '../../services/giftTaxJourney';
import {deriveGiftTaxPayerPresentation, giftTaxPayerLabels, syncGiftTaxPayerDraft} from '../../services/giftTaxPayerPresentation';
import {demoTaxpayerFixtureForTin} from '../../data/demoTaxpayerCatalogue';
import {useTaxState} from '../../services/taxState';
import {TaxPayModal} from '../ui/TaxPayModal';
import {WalkInDiscardConfirmation} from '../ui/WalkInDiscardConfirmation';
import {PaymentRemarksField} from '../ui/PaymentRemarksField';
import {GiftTaxPaymentResult} from './GiftTaxPaymentResult';
import {GiftTaxRoleExemptionControls, giftTaxDeclaredRoleLabel, type GiftTaxDeclaredRole} from './GiftTaxRoleExemptionControls';
import {simulateGiftTaxPayment, type GiftTaxPaymentInput, type GiftTaxPaymentOutcome} from '../../services/giftTaxPaymentGateway';
import {
  persistGiftTaxSimulation,
  persistGiftTaxSimulationFailure,
  readPendingGiftTax,
  readGuestGiftTax,
  giftGuestPersistenceEnabled,
  giftTaxDisconnectedDemoEnabled,
  prepareGiftTaxBankSlip,
  dismissGiftTaxPending,
} from '../../services/giftTaxSimulationPersistence';
import {type PaymentChannel, type PaymentMethodGroup, type PaymentMethod} from '../ui/PaymentMethodSelector';
import {beneficiaryChoiceParts} from '../../services/beneficiaryClassificationChoice';
import {BENEFICIARY_RELATIONS, beneficiaryTagLabel, beneficiaryFinalTagLabel, validBeneficiaryClassification} from '../../services/beneficiaryTags';
import {TaxpayerTinLookup, TaxpayerTinSearchResultCard} from '../ui/TaxpayerTinLookup';
import {lookupSampleTaxpayer} from '../../services/sampleTaxpayerLookup';
import {isOptionalReceiptEmailValid} from '../../services/receiptEmail';
import {giftTaxBreakdown, parseGiftValue} from '../../services/giftTaxEstimate';
import {giftRelationshipEligibility, giftRelationshipConfirmationKey, sampleRelationshipExemptionApplies} from '../../services/giftTaxRelationshipEligibility';
import {deriveCandidateDeclaration} from '../../services/giftTaxStep1State';
import {giftTaxAssessmentYear, validGiftDate} from '../../services/giftTaxDate';
import {activePreviewSession} from '../../services/previewAccountSession';
import '../../styles/taxpay-unified-v3.css';
import '../../styles/other-tax-modal.css';
import '../../styles/gift-tax-revised-journey.css';
import {GIFT_SECONDARY_CLASS as secondaryClass, localToday, type Party, type Person} from './gift-tax/helpers';
import {GiftTaxDoneeClassification} from './gift-tax/GiftTaxDoneeClassification';
import {GiftTaxStep2Form, GiftTaxStep2SummaryRail} from './gift-tax/GiftTaxStep2Details';
import {GiftTaxCheckoutStep} from './gift-tax/GiftTaxCheckoutStep';
import {GiftTaxPayerStage} from './gift-tax/GiftTaxPayerStage';
import {GiftTaxReviewStep} from './gift-tax/GiftTaxReviewStep';
import {GiftTaxConfirmedPartyCard} from './gift-tax/GiftTaxConfirmedPartyCard';
import {GiftTaxModalFooter} from './gift-tax/GiftTaxModalFooter';
import {buildGiftTaxPaymentInput} from './gift-tax/giftTaxPaymentPayload';
import {useGiftTaxPartyState} from './gift-tax/useGiftTaxPartyState';
import {useGiftTaxRegistration} from './gift-tax/useGiftTaxRegistration';

/**
 * Gift Tax V1 — approved two-screen data entry and final review.
 * The public TIN fixture is NOT NBR identity; the tax is an estimate only.
 * No authorized Gift Tax head, government payment API, or official credit-posting
 * path currently exists. Never turn this public form into a financial write.
 */
export function GiftTaxEntryModal({onClose, onBack, signedIn = false}: {onClose: () => void; onBack?: () => void; signedIn?: boolean}) {
  const {language, navigate, previewAccount} = useTaxState();
  const bn = language === 'bn';
  const t = (en: string, bd: string) => (bn ? bd : en);
  const connectedGuest = !signedIn && giftGuestPersistenceEnabled;
  const disconnectedDemoMode = giftTaxDisconnectedDemoEnabled();
  const guestSimulation = connectedGuest || (!signedIn && disconnectedDemoMode);
  const [recovered] = useState(() => (signedIn ? readPendingGiftTax() : readGuestGiftTax()));
  const recoveryStarted = useRef(false);
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(recovered ? 4 : 1);
  const [giftAmount, setGiftAmount] = useState('');
  const [dateOfGift, setDateOfGift] = useState('');
  const [remarks, setRemarks] = useState('');
  const [payerName, setPayerName] = useState('');
  const [receiptPhone, setReceiptPhone] = useState('');
  const [receiptEmail, setReceiptEmail] = useState('');
  const [payerStageUsed, setPayerStageUsed] = useState(false);
  const [remarksReturnToPreview, setRemarksReturnToPreview] = useState(false);
  const [payerTin, setPayerTin] = useState('');
  const [payerLookup, setPayerLookup] = useState<Person | null>(null);
  const [payerLookupSearchedTin, setPayerLookupSearchedTin] = useState('');
  const [payerError, setPayerError] = useState<'name' | 'phone' | 'email' | 'tin' | null>(null);
  const [formError, setFormError] = useState('');
  const [invalidGiftField, setInvalidGiftField] = useState<'amount' | 'date' | null>(null);
  const [doneeChoice, setDoneeChoice] = useState('');
  const [doneeOther, setDoneeOther] = useState('');
  const [committedDoneeChoice, setCommittedDoneeChoice] = useState('');
  const [committedDoneeOther, setCommittedDoneeOther] = useState('');
  const [confirmedRelationshipKey, setConfirmedRelationshipKey] = useState<string | null>(null);
  const [declaredRole, setDeclaredRole] = useState<GiftTaxDeclaredRole>('donor');
  const [claimRequested, setClaimRequested] = useState(false);
  const [candidateClaimRequested, setCandidateClaimRequested] = useState(false);
  const [exitPromptOpen, setExitPromptOpen] = useState(false);
  const [paymentInput, setPaymentInput] = useState<GiftTaxPaymentInput | null>(recovered?.input ?? null);
  const [paymentOutcome, setPaymentOutcome] = useState<GiftTaxPaymentOutcome | null>(
    recovered
      ? recovered.phase === 'bank'
        ? {kind: 'SIMULATED_PENDING', reference: 'SIM-GIFT-' + recovered.input.idempotencyKey}
        : recovered.phase === 'failed'
          ? {
              kind: 'SIMULATED_FAILED',
              reason:
                language === 'bn'
                  ? 'আগের নমুনা পেমেন্ট প্রত্যাখ্যাত হয়েছে। অন্য পদ্ধতিতে আবার চেষ্টা করুন।'
                  : 'The previous sample payment was declined. Retry with another method.',
              retryable: true,
            }
          : {kind: 'SIMULATED_SYNC_PENDING', reference: 'SIM-GIFT-' + recovered.input.idempotencyKey, method: recovered.method}
      : null,
  );
  const [paymentAttemptKey, setPaymentAttemptKey] = useState<string | null>(recovered?.input.idempotencyKey ?? null);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [paymentChannel, setPaymentChannel] = useState<PaymentChannel | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(null);
  const [paymentMethodGroup, setPaymentMethodGroup] = useState<PaymentMethodGroup | null>(null);
  const [paymentAcknowledged, setPaymentAcknowledged] = useState(false);
  const [simulateDecline, setSimulateDecline] = useState(false);

  const doneeClass = beneficiaryChoiceParts(doneeChoice);
  const doneeClassValid = validBeneficiaryClassification(doneeClass.tag, doneeClass.relationship, doneeOther);

  const resetDonorPayerDraft = () => {
    setPayerName('');
    setPayerTin('');
    setReceiptPhone('');
    setReceiptEmail('');
    setPayerLookup(null);
    setPayerLookupSearchedTin('');
    setPayerError(null);
  };

  const partyState = useGiftTaxPartyState({
    language,
    declaredRole,
    doneeChoice,
    doneeOther,
    doneeClassValid,
    committedDoneeChoice,
    committedDoneeOther,
    claimRequested,
    confirmedRelationshipKey,
    candidateClaimRequested,
    setDoneeChoice,
    setDoneeOther,
    setCommittedDoneeChoice,
    setCommittedDoneeOther,
    setClaimRequested,
    setConfirmedRelationshipKey,
    setCandidateClaimRequested,
    onResetDonorPayerDraft: resetDonorPayerDraft,
  });

  const {
    tinInput,
    setTinInput,
    searched,
    added,
    setAdded,
    lookupError,
    setLookupError,
    editing,
    setEditing,
    lastRemoved,
    updateTin,
    beginEdit,
    cancelEdit,
    removeParty,
    undoRemoval,
    searchTin,
    addParty,
  } = partyState;

  const {user, identityLoading, ownPreview, ownProfile, ownTin, ownName, ownPayerName, profileLoading, donorIdentityLoading} = useGiftTaxRegistration({
    signedIn,
    language,
    previewAccount,
    recovered: Boolean(recovered),
    onClose,
    setAdded,
    setTinInput,
    setEditing,
  });

  useLayoutEffect(() => {
    document.querySelector<HTMLElement>('.gift-tax-dialog .taxpay-modal__body')?.scrollTo({top: 0, left: 0});
  }, [step, checkoutOpen]);

  const requestClose = () => {
    if (paymentBusy) return;
    if (paymentOutcome?.kind === 'SIMULATED_SYNC_PENDING' && (signedIn ? readPendingGiftTax() : readGuestGiftTax())) {
      onClose();
      return;
    }
    setExitPromptOpen(true);
  };

  const doneeOptions = [
    {value: 'clients', label: t('Clients', 'ক্লায়েন্ট'), group: t('Clients', 'ক্লায়েন্ট')},
    ...BENEFICIARY_RELATIONS.map((relation) => ({
      value: 'friends_family:' + relation,
      label: beneficiaryFinalTagLabel('friends_family', relation, language) ?? relation,
      group: t('Friends & family members', 'বন্ধু ও পরিবারের সদস্য'),
    })),
    {value: 'others', label: t('Others — specify', 'অন্যান্য — লিখুন'), group: t('Others', 'অন্যান্য')},
  ];
  const committedDoneeClass = beneficiaryChoiceParts(committedDoneeChoice);
  const committedDoneeValid = validBeneficiaryClassification(committedDoneeClass.tag, committedDoneeClass.relationship, committedDoneeOther);
  const doneeClassLabel = beneficiaryTagLabel(committedDoneeClass.tag || null, committedDoneeClass.relationship || null, language, committedDoneeOther);
  const number = (value: number) => new Intl.NumberFormat(bn ? 'bn-BD' : 'en-IN', {minimumFractionDigits: 2, maximumFractionDigits: 2}).format(value);
  const parsedAmount = parseGiftValue(giftAmount);
  const relationshipEligibility = giftRelationshipEligibility(committedDoneeClass.tag, committedDoneeClass.relationship, committedDoneeOther);
  const confirmationKey = giftRelationshipConfirmationKey(added.donor?.tin, added.donee?.tin, committedDoneeClass.tag, committedDoneeClass.relationship, committedDoneeOther);
  const relationshipExempt = claimRequested && sampleRelationshipExemptionApplies(confirmationKey, confirmedRelationshipKey);
  const candidateDeclaration = deriveCandidateDeclaration({
    donorTin: added.donor?.tin,
    candidateDoneeTin: searched.donee?.tin,
    doneeChoice,
    doneeOther,
    candidateClaimRequested,
  });
  const declaredRoleLabel = giftTaxDeclaredRoleLabel(declaredRole, language);
  const facilitating = declaredRole === 'facilitator';
  const payerLabels = giftTaxPayerLabels(declaredRole, language);
  const {heading: contactHeading, nameLabel: contactNameLabel, tinLabel: contactTinLabel, phoneLabel: contactPhoneLabel, emailLabel: contactEmailLabel, previewHeading: previewContactHeading} = payerLabels;
  const claimStatusLabel = !claimRequested ? t('Not claimed', 'দাবি করা হয়নি') : relationshipExempt ? t('Confirmed for sample only', 'শুধু নমুনার জন্য নিশ্চিত') : t('Requested — not applied', 'দাবি করা হয়েছে — প্রযোজ্য হয়নি');

  const changeClaim = (requested: boolean) => {
    setClaimRequested(requested);
    setConfirmedRelationshipKey(requested && confirmationKey !== null ? confirmationKey : null);
    setCandidateClaimRequested(requested);
  };
  const changeDeclaredRole = (role: GiftTaxDeclaredRole) => {
    if (role === declaredRole) return;
    setDeclaredRole(role);
    resetDonorPayerDraft();
    setFormError('');
    setPayerStageUsed(true);
  };
  const toggleRelationshipConfirmation = () => {
    if (!confirmationKey) return;
    if (relationshipExempt) {
      setConfirmedRelationshipKey(null);
      return;
    }
    setClaimRequested(true);
    setConfirmedRelationshipKey(confirmationKey);
  };

  const breakdown = parsedAmount === null ? null : giftTaxBreakdown(parsedAmount, relationshipExempt);
  const estimatedTax = breakdown === null ? null : breakdown.taxMinor / 100;
  const assessmentYear = giftTaxAssessmentYear(dateOfGift);
  const appliedRates = breakdown?.slabs.filter((slab) => slab.taxableMinor > 0).map((slab) => new Intl.NumberFormat(bn ? 'bn-BD' : 'en-IN').format(slab.rate) + '%') ?? [];
  const previewRateLabel = breakdown === null ? '—' : breakdown.relationshipExempt ? (bn ? '০%' : '0%') : appliedRates.length ? appliedRates.join(' / ') : t('Not applicable — no taxable amount', 'প্রযোজ্য নয় — করযোগ্য পরিমাণ নেই');
  const eligibilityLabel = relationshipExempt
    ? t('0% — qualifying relationship (sample only)', '০% — যোগ্য সম্পর্ক (শুধু নমুনা)')
    : relationshipEligibility === 'full_sibling_required'
      ? t('Full brother or sister declaration required', 'আপন ভাই বা বোনের ঘোষণা প্রয়োজন')
      : relationshipEligibility === 'qualifying_relationship'
        ? t('Qualifying relationship — claim required for sample estimate', 'যোগ্য সম্পর্ক — নমুনা হিসাবের জন্য দাবি প্রয়োজন')
        : t('Relationship exemption not established', 'সম্পর্কভিত্তিক অব্যাহতি প্রতিষ্ঠিত নয়');
  const remarksValid = isPaymentRemarksValid(remarks);
  const payerPresentation = deriveGiftTaxPayerPresentation({
    signedIn,
    declaredRole,
    selectedDonor: added.donor,
    ownTin,
    ownPayerName,
    verifiedProfile: ownProfile,
  });
  const {
    selectedDonorMatchesRegistration,
    donorRoleIdentityMismatch,
    payerProfileBound,
    suggestedName: suggestedPayerName,
    suggestedTin: suggestedPayerTin,
    suggestedPhone: suggestedPayerPhone,
    suggestedEmail: suggestedPayerEmail,
    readOnlyName: readOnlyPayerName,
    readOnlyTin: readOnlyPayerTin,
    readOnlyPhone: readOnlyPayerPhone,
    readOnlyEmail: readOnlyPayerEmail,
    facilitatorAccountDetails,
    facilitatorBindingUnavailable,
  } = payerPresentation;

  const selectedDemoDonor = added.donor ? demoTaxpayerFixtureForTin(added.donor.tin) : null;
  const donorTaxZone = selectedDonorMatchesRegistration ? ownProfile?.taxesZone ?? null : selectedDemoDonor?.jurisdiction.taxZone ?? null;
  const donorTaxCircle = selectedDonorMatchesRegistration ? ownProfile?.taxesCircle ?? null : selectedDemoDonor?.jurisdiction.taxCircle ?? null;
  const donorTaxRange = selectedDonorMatchesRegistration ? ownProfile?.taxesRange ?? null : selectedDemoDonor?.jurisdiction.taxRange ?? null;
  const selectedDoneeMatchesProfile = Boolean(signedIn && ownTin && added.donee?.tin === ownTin);
  const selectedDoneeMatchesRegistration = Boolean(selectedDoneeMatchesProfile && ownProfile && ownProfile.tin === added.donee?.tin);
  const selectedDemoDonee = added.donee ? demoTaxpayerFixtureForTin(added.donee.tin) : null;
  const doneeTaxZone = selectedDoneeMatchesRegistration ? ownProfile?.taxesZone ?? null : selectedDemoDonee?.jurisdiction.taxZone ?? null;
  const doneeTaxCircle = selectedDoneeMatchesRegistration ? ownProfile?.taxesCircle ?? null : selectedDemoDonee?.jurisdiction.taxCircle ?? null;
  const unavailableJurisdictionLabel = t('Not available in selected demo profile', 'নির্বাচিত ডেমো প্রোফাইলে নেই');
  const candidateName = payerName || suggestedPayerName;
  const candidatePhone = receiptPhone || suggestedPayerPhone;
  const candidateEmail = receiptEmail || suggestedPayerEmail;
  const candidateTin = payerTin || suggestedPayerTin;

  useLayoutEffect(() => {
    if (recovered || profileLoading || step !== 5) return;
    const synced = syncGiftTaxPayerDraft({payerName, payerTin, receiptPhone, receiptEmail}, payerPresentation);
    if (synced.payerName !== payerName) setPayerName(synced.payerName);
    if (synced.payerTin !== payerTin) setPayerTin(synced.payerTin);
    if (synced.receiptPhone !== receiptPhone) setReceiptPhone(synced.receiptPhone);
    if (synced.receiptEmail !== receiptEmail) setReceiptEmail(synced.receiptEmail);
  }, [recovered, profileLoading, step, declaredRole, donorRoleIdentityMismatch, facilitatorBindingUnavailable, suggestedPayerName, suggestedPayerTin, suggestedPayerPhone, suggestedPayerEmail, readOnlyPayerName, readOnlyPayerTin, readOnlyPayerPhone, readOnlyPayerEmail]);

  const facilitatorUnavailableBlocked = Boolean(facilitating && signedIn && facilitatorBindingUnavailable);
  const payerFieldsValid =
    remarksValid &&
    !profileLoading &&
    !donorRoleIdentityMismatch &&
    !facilitatorUnavailableBlocked &&
    (!payerProfileBound ||
      ((!suggestedPayerName || payerName === suggestedPayerName) &&
        (!suggestedPayerTin || payerTin === suggestedPayerTin) &&
        (!suggestedPayerPhone || receiptPhone === suggestedPayerPhone) &&
        (!suggestedPayerEmail || receiptEmail === suggestedPayerEmail))) &&
    payerName.trim().length >= 2 &&
    /^01[3-9]\d{8}$/.test(receiptPhone) &&
    isOptionalReceiptEmailValid(receiptEmail) &&
    (!payerTin || /^\d{12,13}$/.test(payerTin));
  const journey = deriveGiftTaxJourney(breakdown?.taxMinor ?? null);
  const ownDonor = Boolean(signedIn && ownTin && ownName && added.donor?.tin === ownTin);
  const bothAdded = Boolean(added.donor && added.donee && added.donor.tin !== added.donee.tin && !editing.donor && !editing.donee && committedDoneeValid);

  const continueToDetails = () => {
    if (!bothAdded) return;
    setFormError('');
    setStep(2);
  };
  const continueToPreview = () => {
    if (parsedAmount === null || estimatedTax === null) {
      setInvalidGiftField('amount');
      setFormError(t('Enter a valid gift amount above zero (up to two decimals).', 'শূন্যের বেশি বৈধ দানের পরিমাণ লিখুন (সর্বোচ্চ দুই দশমিক স্থান)।'));
      document.getElementById('gift-tax-amount')?.focus();
      return;
    }
    if (!validGiftDate(dateOfGift, localToday())) {
      setInvalidGiftField('date');
      setFormError(t('Select a valid gift date, not in the future.', 'ভবিষ্যতের নয়, এমন বৈধ দানের তারিখ নির্বাচন করুন।'));
      document.getElementById('gift-tax-date')?.focus();
      return;
    }
    if (!bothAdded) {
      setStep(1);
      return;
    }
    if (profileLoading) {
      setFormError(t('Wait for your profile to finish loading.', 'প্রোফাইল লোড শেষ হলে এগিয়ে যান।'));
      return;
    }
    setInvalidGiftField(null);
    setFormError('');
    setPaymentAttemptKey(null);
    setPaymentInput(null);
    setPaymentOutcome(null);
    setCheckoutOpen(false);
    setPaymentChannel(null);
    setPaymentMethod(null);
    setPaymentMethodGroup(null);
    setPaymentAcknowledged(false);
    if (journey?.showPaymentRemarks) {
      const synced = syncGiftTaxPayerDraft({payerName: candidateName, payerTin: candidateTin, receiptPhone: candidatePhone, receiptEmail: candidateEmail}, payerPresentation);
      setPayerName(synced.payerName);
      setPayerTin(synced.payerTin);
      setReceiptPhone(synced.receiptPhone);
      setReceiptEmail(synced.receiptEmail);
      setPayerStageUsed(true);
      setRemarksReturnToPreview(false);
      setStep(5);
    } else {
      setPayerStageUsed(false);
      setStep(3);
    }
  };

  const continueSimulatedBankPayment = async () => {
    if (!paymentInput || paymentOutcome?.kind !== 'SIMULATED_PENDING' || paymentBusy) return;
    setPaymentBusy(true);
    try {
      if (!canRunGiftSimulation) return;
      setPaymentOutcome(signedIn || connectedGuest || disconnectedDemoMode ? await persistGiftTaxSimulation(paymentInput, 'BANK_BRANCH', guestSimulation) : {kind: 'SIMULATED_SUCCESS', reference: paymentOutcome.reference, method: 'BANK_BRANCH', createdAt: new Date().toISOString()});
    } catch {
      /* Retain the unconfirmed slip for explicit retry. */
    } finally {
      setPaymentBusy(false);
    }
  };
  const retryGiftSync = async () => {
    if (!paymentInput || paymentOutcome?.kind !== 'SIMULATED_SYNC_PENDING' || paymentBusy) return;
    setPaymentBusy(true);
    try {
      if (!canRunGiftSimulation) return;
      setPaymentOutcome(await persistGiftTaxSimulation(paymentInput, paymentOutcome.method, guestSimulation));
    } catch {
      /* Retain the original recovery reference. */
    } finally {
      setPaymentBusy(false);
    }
  };
  const validatePayer = () => {
    if (donorRoleIdentityMismatch) {
      setFormError(t('The selected donor does not match your linked profile. Choose Facilitator, or return to Step 1 and change the donor.', 'নির্বাচিত দাতা আপনার সংযুক্ত প্রোফাইলের সঙ্গে মেলে না। সহায়তাকারী নির্বাচন করুন, অথবা ধাপ ১-এ ফিরে দাতা পরিবর্তন করুন।'));
      return false;
    }
    if (facilitatorUnavailableBlocked) {
      setFormError(t('Authoritative linked account details are required to continue as a logged-in facilitator. Complete your linked registration profile, change the donor in Step 1, or log out for a walk-in payment.', 'লগইন করা সহায়তাকারী হিসেবে এগোতে আপনার সংযুক্ত অ্যাকাউন্টের যাচাইকৃত নিবন্ধন তথ্য প্রয়োজন। সংযুক্ত প্রোফাইল সম্পূর্ণ করুন, ধাপ ১-এ দাতা পরিবর্তন করুন, অথবা ওয়াক-ইন পেমেন্টের জন্য লগআউট করুন।'));
      return false;
    }
    if (payerName.trim().length < 2) {
      setPayerError('name');
      document.getElementById('gift-review-payer-name')?.focus();
      return false;
    }
    if (!/^01[3-9]\d{8}$/.test(receiptPhone)) {
      setPayerError('phone');
      document.getElementById('gift-review-phone')?.focus();
      return false;
    }
    if (!isOptionalReceiptEmailValid(receiptEmail)) {
      setPayerError('email');
      document.getElementById('gift-review-email')?.focus();
      return false;
    }
    if (payerTin && !/^\d{12,13}$/.test(payerTin)) {
      setPayerError('tin');
      document.getElementById('gift-review-payer-tin')?.focus();
      return false;
    }
    if (!remarksValid) {
      setPayerError(null);
      setFormError('');
      document.getElementById('gift-tax-final-remarks')?.focus();
      return false;
    }
    if (!payerFieldsValid) {
      setFormError(t('Review the payer details before continuing.', 'এগিয়ে যাওয়ার আগে পরিশোধকারীর তথ্য যাচাই করুন।'));
      return false;
    }
    setPayerError(null);
    setFormError('');
    return true;
  };

  const canRunGiftSimulation = !user && !identityLoading && (signedIn ? Boolean(ownPreview) : !activePreviewSession());
  useEffect(() => {
    if ((!connectedGuest && !disconnectedDemoMode) || !recovered || identityLoading) return;
    if (!canRunGiftSimulation) {
      onClose();
      return;
    }
    const shouldRetry = disconnectedDemoMode ? recovered.phase !== 'bank' && recovered.phase !== 'failed' : recovered.phase === 'complete';
    if (shouldRetry && !recoveryStarted.current) {
      recoveryStarted.current = true;
      void retryGiftSync();
    }
  }, [connectedGuest, disconnectedDemoMode, recovered, identityLoading, canRunGiftSimulation, onClose]);

  const proceedToApprovedChannel = () => {
    if (estimatedTax === 0 && canRunGiftSimulation) {
      setFormError('');
      void attemptSimulatedPayment();
      return;
    }
    if (estimatedTax === 0) {
      setFormError(t('Gift Tax certificate issuance is not configured. No certificate or payment has been created.', 'দানকর সনদ ইস্যুর ব্যবস্থা চালু নেই। কোনো সনদ বা পেমেন্ট তৈরি হয়নি।'));
      return;
    }
    if (!payerFieldsValid) {
      setStep(5);
      setPayerStageUsed(true);
      return;
    }
    if (!canRunGiftSimulation) {
      setFormError(t('Official Gift Tax payment is not configured. No payment was initiated.', 'সরকারি দানকর পরিশোধের ব্যবস্থা চালু নেই। কোনো পেমেন্ট শুরু হয়নি।'));
      return;
    }
    setFormError('');
    setCheckoutOpen(true);
  };

  const attemptSimulatedPayment = async () => {
    if (!canRunGiftSimulation || paymentBusy || !added.donor || !added.donee || !committedDoneeValid || !bothAdded || parsedAmount === null || estimatedTax === null || !validGiftDate(dateOfGift, localToday())) {
      setFormError(t('Review all required Gift Tax fields before payment.', 'পরিশোধের আগে দানকরের আবশ্যিক তথ্য যাচাই করুন।'));
      setStep(3);
      return;
    }
    const giftMinor = Math.round(parsedAmount * 100);
    const taxMinor = Math.round(estimatedTax * 100);
    if (!Number.isSafeInteger(giftMinor) || !Number.isSafeInteger(taxMinor)) {
      setFormError(t('Gift amount is outside the supported range.', 'দানের পরিমাণ সমর্থিত সীমার বাইরে।'));
      return;
    }
    const key = paymentAttemptKey ?? crypto.randomUUID();
    setPaymentAttemptKey(key);
    const nextInput = buildGiftTaxPaymentInput({
      donor: added.donor,
      donee: added.donee,
      giftMinor,
      taxMinor,
      dateOfGift,
      remarks,
      idempotencyKey: key,
      previousAttemptSnapshot: paymentInput?.recipientIdentitySnapshot,
      isNewAttempt: paymentAttemptKey === null,
      committedDoneeTag: committedDoneeClass.tag,
      committedDoneeRelationship: committedDoneeClass.relationship,
      committedDoneeOther,
      donorTaxZone,
      donorTaxCircle,
      donorTaxRange,
      jurisdictionSource: selectedDonorMatchesRegistration ? 'REGISTRATION' : selectedDemoDonor ? 'DEMO_FIXTURE' : 'UNAVAILABLE',
      relationshipExempt,
      claimRequested,
      declaredRole,
      payerName,
      receiptPhone,
      receiptEmail,
      payerTin,
    });
    setPaymentInput(nextInput);
    if (taxMinor > 0 && !remarksValid) {
      setFormError('');
      setCheckoutOpen(false);
      setStep(5);
      return;
    }
    if (taxMinor > 0 && (!payerFieldsValid || !paymentChannel || !paymentMethod || !paymentAcknowledged)) {
      setFormError(t('Choose a payment channel and confirm the simulation details.', 'পেমেন্ট মাধ্যম বেছে নিয়ে সিমুলেশনের তথ্য নিশ্চিত করুন।'));
      setCheckoutOpen(true);
      return;
    }
    setPaymentBusy(true);
    try {
      const nextOutcome = simulateGiftTaxPayment(nextInput, paymentMethod ?? 'SIMULATED', simulateDecline);
      if ((connectedGuest || disconnectedDemoMode) && nextOutcome.kind === 'SIMULATED_PENDING') prepareGiftTaxBankSlip(nextInput, guestSimulation);
      const persistedOutcome =
        (signedIn || connectedGuest || disconnectedDemoMode) && nextOutcome.kind === 'SIMULATED_SUCCESS'
          ? await persistGiftTaxSimulation(nextInput, nextOutcome.method, guestSimulation)
          : disconnectedDemoMode && nextOutcome.kind === 'SIMULATED_FAILED'
            ? await persistGiftTaxSimulationFailure(nextInput, paymentMethod ?? 'SIMULATED', nextOutcome, guestSimulation)
            : nextOutcome;
      setPaymentOutcome(persistedOutcome);
    } catch {
      setPaymentOutcome({kind: 'SIMULATED_FAILED', reason: t('Unable to prepare the simulation. Retry without losing your details.', 'সিমুলেশন প্রস্তুত হয়নি। তথ্য না হারিয়ে আবার চেষ্টা করুন।'), retryable: true});
    } finally {
      setPaymentBusy(false);
      setStep(4);
    }
  };

  const doneeSectionVisible = Boolean(added.donor && !editing.donor);
  const partyLookup = (party: Party) => {
    const confirmed = added[party];
    const match = searched[party];
    const title = party === 'donor' ? t('Donor', 'দাতা') : t('Donee', 'গ্রহীতা');
    const showUndoInSection = lastRemoved && ((party === 'donor' && (lastRemoved.party === 'donor' || !doneeSectionVisible)) || (party === 'donee' && lastRemoved.party === 'donee' && doneeSectionVisible));
    return (
      <section className="gift-tax-person-section" data-testid={'gift-' + party + '-section'}>
        <h2 className="unified-taxpayer-workspace__heading">
          {confirmed && !editing[party] ? title : editing[party] ? (party === 'donor' ? t('Edit donor', 'দাতা সম্পাদনা') : t('Edit donee', 'গ্রহীতা সম্পাদনা')) : party === 'donor' ? t('Add donor', 'দাতা যোগ করুন') : t('Add donee', 'গ্রহীতা যোগ করুন')}
        </h2>
        {(!confirmed || editing[party]) && (
          <p className="unified-taxpayer-workspace__subheading">
            {editing[party]
              ? party === 'donee'
                ? t('Update details below, search a new TIN, or cancel to keep the current donee.', 'নিচের তথ্য হালনাগাদ করুন, নতুন টিআইএন খুঁজুন অথবা আগের গ্রহীতাকে রাখতে বাতিল করুন।')
                : t('Search for a replacement, or cancel to keep the current person.', 'নতুন ব্যক্তি খুঁজুন, অথবা আগের ব্যক্তিকে রাখতে বাতিল করুন।')
              : t('Enter a TIN and search.', 'টিআইএন লিখে অনুসন্ধান করুন।')}
          </p>
        )}
        {showUndoInSection && (
          <div className="gift-tax-undo-banner" data-testid="gift-tax-undo-banner">
            <button type="button" className="gift-tax-undo" onClick={undoRemoval} data-testid="gift-tax-undo">
              {t('Undo removal of ', 'ফিরিয়ে আনুন: ')}
              {lastRemoved!.party === 'donor' ? t('donor', 'দাতা') : t('donee', 'গ্রহীতা')}
            </button>
          </div>
        )}
        {confirmed && !editing[party] ? (
          <GiftTaxConfirmedPartyCard
            language={language}
            party={party}
            confirmed={confirmed}
            title={title}
            committedDoneeChoice={committedDoneeChoice}
            committedDoneeClass={committedDoneeClass}
            committedDoneeOther={committedDoneeOther}
            doneeClassLabel={doneeClassLabel}
            eligibilityLabel={eligibilityLabel}
            claimStatusLabel={claimStatusLabel}
            onBeginEdit={beginEdit}
            onRemoveParty={removeParty}
          />
        ) : (
          <>
            {editing[party] && (
              <div className="gift-tax-editing-notice" role="status">
                <span>{t('Current selection stays in this payment until a replacement is added.', 'নতুন ব্যক্তি যোগ না করা পর্যন্ত বর্তমান নির্বাচন এই পেমেন্টে থাকবে।')}</span>
                <button type="button" className={secondaryClass} onClick={() => cancelEdit(party)}>{t('Cancel editing', 'সম্পাদনা বাতিল')}</button>
              </div>
            )}
            <TaxpayerTinLookup
              language={language}
              tinId={'gift-' + party + '-tin'}
              nameId={'gift-' + party + '-name'}
              tin={tinInput[party]}
              name={match?.name ?? ''}
              onTinChange={(value) => updateTin(party, value)}
              onClear={() => updateTin(party, '')}
              onSearch={() => searchTin(party)}
              canSearch={/^\d{12}$/.test(tinInput[party])}
              resultShown={Boolean((match && match.tin === tinInput[party]) || lookupError[party])}
              omitNameField
              directDigitEdit
              submitOnEnter
              showClearButton={false}
              suggestedTins={[]}
              tinLabel={party === 'donor' ? t('Donor TIN', 'দাতার টিআইএন') : t('Donee TIN', 'গ্রহীতার টিআইএন')}
              searchLabel={t('Search ', 'খুঁজুন: ') + (party === 'donor' ? t('donor information', 'দাতার তথ্য') : t('donee information', 'গ্রহীতার তথ্য'))}
              inputTestId={'gift-' + party + '-tin-input'}
              className="unified-taxpayer-workspace__shared-lookup"
            />
            {(lookupError[party] || match) && (
            <div className="unified-taxpayer-workspace__result" aria-live="polite">
              {lookupError[party] && <p className="unified-taxpayer-workspace__error" role="alert">{lookupError[party]}</p>}
              {match && (
                <>
                  <TaxpayerTinSearchResultCard
                    language={language}
                    tin={match.tin}
                    name={match.name}
                    classification={demoTaxpayerCardClassificationLabel(match.tin, language)}
                    testId={'gift-' + party + '-result'}
                    {...(party === 'donor' ? {onAdd: () => addParty(party), canAdd: true, addLabel: editing.donor ? t('Save changes', 'পরিবর্তন সংরক্ষণ করুন') : t('Add donor', 'দাতা যোগ করুন')} : {})}
                  />
                  {party === 'donee' && (
                    <GiftTaxDoneeClassification
                      language={language}
                      editingDonee={editing.donee}
                      doneeChoice={doneeChoice}
                      doneeOther={doneeOther}
                      doneeClassValid={doneeClassValid}
                      doneeOptions={doneeOptions}
                      declaredRole={declaredRole}
                      candidateClaimRequested={candidateClaimRequested}
                      candidateDeclaration={candidateDeclaration}
                      onChoiceChange={(value) => {
                        if (value !== doneeChoice) setCandidateClaimRequested(false);
                        setDoneeChoice(value);
                        setDoneeOther('');
                        setLookupError((current) => ({...current, donee: ''}));
                      }}
                      onOtherChange={(value) => {
                        setDoneeOther(value);
                        setCandidateClaimRequested(false);
                        setLookupError((current) => ({...current, donee: ''}));
                      }}
                      onRoleChange={changeDeclaredRole}
                      onClaimChange={(requested) => setCandidateClaimRequested(requested)}
                      onToggleConfirm={() => setCandidateClaimRequested((current) => !current)}
                      onCommitDonee={() => addParty('donee')}
                    />
                  )}
                  <p className="gift-tax-lookup-notice">{t('Sample lookup only — not an NBR verified identity.', 'শুধু নমুনা অনুসন্ধান — NBR যাচাইকৃত পরিচয় নয়।')}</p>
                </>
              )}
            </div>
            )}
          </>
        )}
      </section>
    );
  };

  const workspace = (testId: string, content: React.ReactNode, rail: React.ReactNode) => (
    <div className="payment-flow-embedded payment-flow-embedded--unified gift-tax-workspace" data-testid={testId}>
      <div className="payment-flow-embedded__content">
        <div className="payment-form-layout payment-flow-embedded__identity unified-taxpayer-workspace">
          <section className="payment-form-layout__sections unified-taxpayer-workspace__editor gift-tax-main">{content}</section>
          {rail}
        </div>
      </div>
    </div>
  );

  const progressTotal = step === 2 && journey ? journey.stages.length : payerStageUsed || (step === 5 && !remarksReturnToPreview) ? 4 : 3;
  const progressCurrent = step === 5 ? 3 : step === 3 ? progressTotal : step;
  const roleControls = (mode: 'role' | 'exemption') => (
    <GiftTaxRoleExemptionControls
      mode={mode}
      language={language}
      role={declaredRole}
      onRoleChange={changeDeclaredRole}
      claimRequested={claimRequested}
      onClaimChange={changeClaim}
      eligibility={relationshipEligibility}
      confirmed={relationshipExempt}
      canConfirm={confirmationKey !== null}
      onConfirm={toggleRelationshipConfirmation}
    />
  );

  const [resultDocumentOpen, setResultDocumentOpen] = useState(false);
  useEffect(() => {
    if (step === 4) {
      setResultDocumentOpen(paymentOutcome?.kind === 'SIMULATED_NO_TAX');
    } else {
      setResultDocumentOpen(false);
    }
  }, [step, paymentOutcome?.kind]);

  return (
    <>
      <TaxPayModal
        title={
          step === 4
            ? resultDocumentOpen
              ? t('Sample Gift Tax certificate', 'নমুনা দানকর সনদ')
              : t('Payment result', 'পেমেন্টের ফলাফল')
            : step === 5
              ? contactHeading
              : step === 3
                ? checkoutOpen
                  ? t('Payment channel', 'পেমেন্ট চ্যানেল')
                  : t('Final preview', 'চূড়ান্ত পর্যালোচনা')
                : t('Gift tax', 'দানকর')
        }
        ariaLabel={t('Gift tax', 'দানকর')}
        service="gift"
        className={
          'gift-tax-dialog taxpay-v5-locked' +
          (step === 1 ? ' gift-tax-entry-stage' : '') +
          (step === 2 ? ' gift-tax-details-stage' : '') +
          (step >= 3 ? ' gift-tax-approved-stage' : '') +
          (step === 5 ? ' gift-tax-payer-stage' : '') +
          (step === 4 ? ' gift-tax-result-stage' : '') +
          (step === 4 && resultDocumentOpen ? ' gift-tax-sample-document-stage' : '')
        }
        progress={
          step === 4 || (step === 3 && checkoutOpen)
            ? undefined
            : {
                current: progressCurrent,
                total: progressTotal,
                label: t('Steps', 'ধাপ'),
                subtitle: signedIn ? t('Gift tax', 'দানকর') : t('Walk-in payment', 'ওয়াক-ইন পেমেন্ট'),
                accessibilityLabel: t('Payment progress', 'পেমেন্টের অগ্রগতি'),
                accessibilityValueText: t(`Step ${progressCurrent} of ${progressTotal}`, `${new Intl.NumberFormat('bn-BD').format(progressTotal)} ধাপের ${new Intl.NumberFormat('bn-BD').format(progressCurrent)} নম্বর ধাপ`),
              }
        }
        closeIconLabel={t('Close Gift Tax', 'দানকর বন্ধ করুন')}
        onClose={requestClose}
        onBack={
          paymentOutcome?.kind === 'SIMULATED_SYNC_PENDING' || paymentBusy
            ? undefined
            : step === 4
              ? resultDocumentOpen
                ? () => setResultDocumentOpen(false)
                : undefined
              : step === 1
                ? onBack
                : () => {
                    if (step === 3 && checkoutOpen) setCheckoutOpen(false);
                    else if (step === 5) {
                      setStep(remarksReturnToPreview ? 3 : 2);
                      setRemarksReturnToPreview(false);
                    } else setStep(step === 3 ? (payerStageUsed ? 5 : 2) : 1);
                  }
        }
        backLabel={
          step === 4 && resultDocumentOpen
            ? t('Back to payment result', 'পেমেন্টের ফলে ফিরুন')
            : step === 1
              ? t('Back to Other tax payments', 'অন্যান্য কর পরিশোধে ফিরুন')
              : t('Back to previous Gift Tax screen', 'আগের দানকর স্ক্রিনে ফিরুন')
        }
        footer={
          <GiftTaxModalFooter
            language={language}
            step={step}
            bothAdded={bothAdded}
            journeyNextAfterGift={journey?.nextAfterGift}
            declaredRole={declaredRole}
            facilitatorUnavailableBlocked={facilitatorUnavailableBlocked}
            donorRoleIdentityMismatch={donorRoleIdentityMismatch}
            checkoutOpen={checkoutOpen}
            estimatedTax={estimatedTax}
            paymentBusy={paymentBusy}
            paymentChannel={paymentChannel}
            paymentMethod={paymentMethod}
            paymentAcknowledged={paymentAcknowledged}
            canRunGiftSimulation={canRunGiftSimulation}
            onContinueToDetails={continueToDetails}
            onContinueToPreview={continueToPreview}
            onValidatePayer={validatePayer}
            onPayerValidContinue={() => {
              setStep(3);
              setRemarksReturnToPreview(false);
            }}
            onProceedToApprovedChannel={proceedToApprovedChannel}
            onAttemptSimulatedPayment={() => {
              void attemptSimulatedPayment();
            }}
          />
        }
      >
        {step === 1 &&
          workspace(
            'gift-tax-entry-form',
            <>
              {signedIn && donorIdentityLoading && <p role="status" className="gift-tax-lookup-notice">{t('Loading your donor profile…', 'দাতার প্রোফাইল লোড হচ্ছে…')}</p>}
              {signedIn && !donorIdentityLoading && !ownTin && !ownDonor && (
                <p className="gift-tax-lookup-notice" role="status">
                  {t('Your linked donor profile is unavailable. Use the existing TIN search to review a sample record.', 'সংযুক্ত দাতা প্রোফাইল পাওয়া যায়নি। নমুনা তথ্য দেখতে বিদ্যমান টিআইএন অনুসন্ধান করুন।')}
                </p>
              )}
              {!(signedIn && donorIdentityLoading) && partyLookup('donor')}
              {doneeSectionVisible && partyLookup('donee')}
            </>,
            null,
          )}
        {step === 2 &&
          workspace(
            'gift-tax-details-form',
            <GiftTaxStep2Form language={language} dateOfGift={dateOfGift} giftAmount={giftAmount} invalidGiftField={invalidGiftField} formError={formError} onDateChange={(value) => { setDateOfGift(value); setFormError(''); setInvalidGiftField(null); }} onAmountChange={(value) => { setGiftAmount(value); setFormError(''); setInvalidGiftField(null); }} />,
            <GiftTaxStep2SummaryRail language={language} estimatedTax={estimatedTax} assessmentYear={assessmentYear} breakdown={breakdown} relationshipExempt={relationshipExempt} previewRateLabel={previewRateLabel} eligibilityLabel={eligibilityLabel} claimStatusLabel={claimStatusLabel} formatNumber={number} />,
          )}
        {step === 3 && checkoutOpen && (
          <GiftTaxCheckoutStep language={language} paymentChannel={paymentChannel} paymentMethodGroup={paymentMethodGroup} paymentMethod={paymentMethod} paymentAcknowledged={paymentAcknowledged} simulateDecline={simulateDecline} formError={formError} onChannelChange={(channel, method) => { setPaymentChannel(channel); setPaymentMethod(method); setPaymentMethodGroup(null); setPaymentAcknowledged(false); }} onGroupChange={(group) => { setPaymentMethodGroup(group); setPaymentMethod(null); setPaymentAcknowledged(false); }} onMethodChange={(method) => { setPaymentMethod(method); setPaymentAcknowledged(false); }} onAcknowledgeChange={setPaymentAcknowledged} onSimulateDeclineChange={setSimulateDecline} />
        )}
        {step === 5 && journey?.showPaymentRemarks && (
          <GiftTaxPayerStage
            language={language}
            roleControls={roleControls('role')}
            donorRoleIdentityMismatch={donorRoleIdentityMismatch}
            facilitatorUnavailableBlocked={facilitatorUnavailableBlocked}
            facilitating={facilitating}
            contactHeading={contactHeading}
            contactNameLabel={contactNameLabel}
            contactPhoneLabel={contactPhoneLabel}
            contactEmailLabel={contactEmailLabel}
            contactTinLabel={contactTinLabel}
            payerLabels={payerLabels}
            facilitatorAccountDetails={facilitatorAccountDetails}
            payerName={payerName}
            receiptPhone={receiptPhone}
            receiptEmail={receiptEmail}
            payerTin={payerTin}
            payerLookup={payerLookup}
            payerLookupSearchedTin={payerLookupSearchedTin}
            payerError={payerError}
            readOnlyPayerName={readOnlyPayerName}
            readOnlyPayerPhone={readOnlyPayerPhone}
            readOnlyPayerEmail={readOnlyPayerEmail}
            readOnlyPayerTin={readOnlyPayerTin}
            formError={formError}
            remarksField={<PaymentRemarksField id="gift-tax-final-remarks" validationId="gift-remarks-limit" language={language} value={remarks} onChange={(nextValue) => { setRemarks(nextValue); setFormError(''); }} placeholder={t('e.g. Gift document or payment reference', 'যেমন দানের দলিল বা পেমেন্ট রেফারেন্স')} textareaClassName="gift-tax-field-control" rows={4} variant="unified" />}
            onChangeDonorStep1={() => { setFormError(''); setStep(1); }}
            onPayerNameChange={(value) => { setPayerName(value); setPayerError(null); }}
            onReceiptPhoneChange={(value) => { setReceiptPhone(value); setPayerError(null); }}
            onReceiptEmailChange={(value) => { setReceiptEmail(value); setPayerError(null); }}
            onPayerTinChange={(value) => { setPayerTin(value); setPayerLookup(null); setPayerLookupSearchedTin(''); setPayerError(null); }}
            onSearchPayerTin={() => {
              const found = lookupSampleTaxpayer(payerTin);
              const foundName = found ? (bn ? found.nameBn : found.nameEn) : '';
              setPayerLookupSearchedTin(payerTin);
              setPayerLookup(found ? {tin: payerTin, name: foundName} : null);
              if (found && !readOnlyPayerName && !payerName.trim()) {
                setPayerName(foundName);
                setPayerError(null);
              }
            }}
            onClearPayerTin={() => { setPayerTin(''); setPayerLookup(null); setPayerLookupSearchedTin(''); setPayerError(null); }}
          />
        )}
        {step === 3 && !checkoutOpen && (
          <GiftTaxReviewStep language={language} donor={added.donor} donee={added.donee} donorTaxZone={donorTaxZone} donorTaxCircle={donorTaxCircle} doneeTaxZone={doneeTaxZone} doneeTaxCircle={doneeTaxCircle} unavailableJurisdictionLabel={unavailableJurisdictionLabel} dateOfGift={dateOfGift} canRunGiftSimulation={canRunGiftSimulation} assessmentYear={assessmentYear} doneeClassLabel={doneeClassLabel} parsedAmount={parsedAmount} showPaymentRemarks={Boolean(journey?.showPaymentRemarks)} declaredRoleLabel={declaredRoleLabel} eligibilityLabel={eligibilityLabel} claimStatusLabel={claimStatusLabel} breakdown={breakdown} previewRateLabel={previewRateLabel} estimatedTax={estimatedTax} facilitating={facilitating} previewContactHeading={previewContactHeading} contactNameLabel={contactNameLabel} contactPhoneLabel={contactPhoneLabel} contactTinLabel={contactTinLabel} payerLabels={payerLabels} payerName={payerName} receiptPhone={receiptPhone} receiptEmail={receiptEmail} payerTin={payerTin} remarks={remarks} formError={formError} formatNumber={number} onEditStep1={() => setStep(1)} onEditStep2={() => setStep(2)} onEditPayer={() => { setFormError(''); setRemarksReturnToPreview(true); setStep(5); }} onRequestClose={requestClose} />
        )}
        {step === 4 && paymentInput && paymentOutcome && (!recovered || (!identityLoading && !user)) && (
          <div className="gift-tax-approved-flow gift-tax-result-workspace" data-testid="gift-tax-result-workspace">
            <GiftTaxPaymentResult
              signedIn={signedIn}
              language={language}
              input={paymentInput}
              outcome={paymentOutcome}
              showSampleDocument={resultDocumentOpen}
              onShowSampleDocumentChange={setResultDocumentOpen}
              onBack={() => {
                dismissGiftTaxPending(guestSimulation);
                if (recovered) { onClose(); return; }
                if (paymentOutcome.kind === 'SIMULATED_PENDING') { setPaymentInput(null); setPaymentOutcome(null); setPaymentAttemptKey(null); }
                setResultDocumentOpen(false);
                setCheckoutOpen(false);
                setStep(3);
              }}
              onRetry={() => { setResultDocumentOpen(false); setCheckoutOpen(true); setStep(3); setPaymentAcknowledged(false); }}
              onContinueBank={continueSimulatedBankPayment}
              onRefresh={retryGiftSync}
              busy={paymentBusy}
              onLogin={() => { dismissGiftTaxPending(guestSimulation); onClose(); navigate('taxpayer_login'); }}
            />
          </div>
        )}
      </TaxPayModal>
      {exitPromptOpen && <WalkInDiscardConfirmation language={language} onKeepEditing={() => setExitPromptOpen(false)} onDiscard={() => { dismissGiftTaxPending(guestSimulation); onClose(); }} />}
    </>
  );
}
