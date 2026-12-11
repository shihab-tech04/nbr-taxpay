import React, { useContext, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, ChevronDown, CreditCard, FileText, ReceiptText } from 'lucide-react';
import '../../styles/taxpay-service-choice.css';
import '../../styles/taxpay-payment-form.css';
import { TaxpayerTinLookup, TaxpayerTinSearchResultCard } from '../ui/TaxpayerTinLookup';
import { useTaxState } from '../../services/taxState';
import { backendConfigured } from '../../services/supabaseClient';
import { BLOCKED_HEAD_IDS, CATEGORY_LABELS } from '../../data/paymentHeads';
import { V11_PAYMENT_OPTIONS } from '../../data/v11PaymentOptions';
import type { ChallanReceipt, PaymentCategory } from '../../types/tax';
import { formatCurrency } from '../../services/numberFormat';
import { UI_STRINGS } from '../../services/localization';
import { PaymentFormSection, PaymentLiveSummary } from '../ui/PaymentFormLayout';
import { PaymentRadioCard } from '../ui/PaymentRadioCard';
import { TaxPayModalFooterTarget } from '../ui/TaxPayModal';
import { type PaymentMethodGroup } from '../ui/PaymentMethodSelector';
import { parseGuestAmount, parseGuestMinorUnits, sumGuestAmounts, sumGuestMinorUnits } from '../../services/guestAmount';
import { paymentAmountRowColumns } from '../../services/paymentAmountLayout';
import { findRestoredV11GuestNotice, type V11GuestNotice } from '../../services/v11GuestInput';
import { useAccountIdentity } from '../../services/accountIdentity';
import { AccountPaymentDraftControls } from '../ui/AccountPaymentDraftControls';
import { deletePaymentFormDraft, isPaymentDraftService, type PaymentDraftActor, type PaymentFormDraft } from '../../services/accountPaymentFormDrafts';
import { isOptionalReceiptEmailValid } from '../../services/receiptEmail';
import { usePaymentAccountProfile } from '../../services/paymentAccountProfile';
import { loadTaxpayerRegistrationProfile } from '../../services/taxpayerRegistrationProfile';
import { loadAuthenticatedRegistrationProfile } from '../../services/authenticatedRegistrationProfile';
import { isPaymentRemarksValid, paymentRemarksLimitMessage } from '../../services/challanRemarks';
import { PaymentRemarksField } from '../ui/PaymentRemarksField';
import { activePreviewSession } from '../../services/previewAccountSession';
import { getStorySessionId, persistSimulatedPayment, type StoryPaymentInput } from '../../services/simulatedPaymentStory';
import {
  clearCombinedOtherTaxRequest,
  fitsCombinedAllocationCapacity,
  loadCombinedOtherTaxRequest,
  MAX_COMBINED_ALLOCATIONS,
  prepareCombinedOtherTaxPayment,
  saveCombinedOtherTaxRequest,
} from '../../services/otherTaxCombinedPayment';
import {
  clearOtherTaxBatch,
  confirmedBatchReceipts,
  loadOtherTaxBatch,
  saveOtherTaxBatch,
  syncOtherTaxBatch,
  type OtherTaxBatch,
} from '../../services/otherTaxBatchSubmission';
import { OtherTaxTaxpayerList } from './OtherTaxTaxpayerList';
import { UnifiedTaxpayerWorkspace } from './UnifiedTaxpayerWorkspace';
import { SavedBeneficiaryPicker } from './SavedBeneficiaryPicker';
import { SignedInTaxpayerCard } from './SignedInPaymentEnhancements';
import { paymentAmountSuggestionFor, type SuggestedAmountGroup } from '../../services/paymentAmountSuggestions';
import { loadBeneficiaries } from '../../services/beneficiaries';
import { demoIncomeTaxTypeForTin, incomeTaxEntityTypeLabel, resolveUnifiedIncomeTaxType, taxpayerCardClassificationLabel } from '../../services/demoIncomeTaxType';
import { userIdForHostedTin } from '../../services/hostedDemoAuthorizations';
import { isSupportedBeneficiaryTin } from '../../services/taxpayerTinValidation';
import { normalizeRestoredWalkInPayerTin } from '../../services/walkInPayerTinDraft';
import { lookupSampleTaxpayer } from '../../services/sampleTaxpayerLookup';
import { RETURN_HEAD_ID, returnOnlyIssue, assertReturnDraftExclusive } from '../../services/taxWithReturnContract';
import { formatSourceHeadSection } from '../../data/v11SourceHeads';
import type { DemoUserId } from '../../data/demoUsers';
import {
  OtherTaxBatchComposer,
  OTHER_TAX_YEARS,
  isOtherTaxHeadEligible,
  otherTaxAllocationHead,
  otherTaxAllocationTotal,
  type OtherTaxAllocation,
  type OtherTaxTaxpayer,
} from './OtherTaxBatchComposer';
import {
  BANK_LIFECYCLE,
  BANK_SETTLEMENT,
  ERROR_ID,
  GUEST_COPY,
  MAX_STORY_AMOUNT_MINOR,
  ONLINE_LIFECYCLE,
  type GuestErrorField,
  type GuestPaymentProps,
  type LifecycleStage,
  type PaymentPhase,
} from './guest-payment/constants';
import {
  buildGuestPaymentDraftSubmission,
  formatPreviewHeadLabel,
  parseInitialConfirmedTins,
  parseInitialOtherTaxLines,
  parseRestoredOtherTaxLines,
} from './guest-payment/helpers';
import { GuestPaymentStep4Result } from './guest-payment/GuestPaymentStep4Result';
import { GuestPaymentOneTimeTaxpayer } from './guest-payment/GuestPaymentOneTimeTaxpayer';
import { GuestPaymentPayerFields, GuestPaymentReceiptEmailField } from './guest-payment/GuestPaymentPayerFields';
import { GuestPaymentHeadAndAmountStep } from './guest-payment/GuestPaymentHeadAndAmountStep';
import { GuestPaymentReviewAndCheckout } from './guest-payment/GuestPaymentReviewAndCheckout';

export const GuestPayment: React.FC<GuestPaymentProps> = ({
  isWithholdingMode = false,
  embedded = false,
  withAccount = false,
  initialCategory,
  initialDraft,
  initialReuse,
  initialForSelf,
  initialBeneficiary,
  onBackToService,
  onManageBeneficiaries,
  onStageChange,
  onResultViewChange,
  onCheckoutChange,
  registerHeaderBack,
  unifiedFlow = false,
}) => {
  const { language, navigate, addPaymentReceipt, routeParams, previewAccount, setPaymentServiceChoiceOpen, startPaymentReuse } = useTaxState();
  const { user: authenticatedUser } = useAccountIdentity();
  const signedInAccount = withAccount || Boolean(authenticatedUser || previewAccount);
  const unifiedAccountSelection = unifiedFlow && withAccount && signedInAccount;
  const unsignedGuestDrafts = !signedInAccount && backendConfigured && !unifiedFlow;
  const accountTaxpayer = usePaymentAccountProfile(signedInAccount ? authenticatedUser?.id ?? null : null, signedInAccount ? previewAccount : null);
  const modalFooterTarget = useContext(TaxPayModalFooterTarget);
  const commonCopy = UI_STRINGS[language];
  const copy = GUEST_COPY[language];

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [unifiedCheckout, setUnifiedCheckout] = useState(false);
  const [mobilePaymentFooter, setMobilePaymentFooter] = useState(() =>
    typeof window !== 'undefined' && window.matchMedia('(max-width: 650px)').matches);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 650px)');
    const sync = () => setMobilePaymentFooter(query.matches);
    query.addEventListener('change', sync);
    sync();
    return () => query.removeEventListener('change', sync);
  }, []);

  const [tin, setTin] = useState(initialBeneficiary?.tin ?? '');
  const [payerName, setPayerName] = useState('');
  const [walkInPayerTin, setWalkInPayerTin] = useState('');
  const [walkInPayerLookup, setWalkInPayerLookup] = useState<ReturnType<typeof lookupSampleTaxpayer>>(null);
  const [walkInPayerConfirmed, setWalkInPayerConfirmed] = useState(false);
  const [walkInPayerSearchedTin, setWalkInPayerSearchedTin] = useState('');
  const confirmedWalkInPayer = walkInPayerConfirmed && walkInPayerLookup?.tin === walkInPayerTin ? walkInPayerLookup : null;
  const [otherTaxpayerName, setOtherTaxpayerName] = useState(initialBeneficiary?.name ?? '');
  const [additionalTaxpayers, setAdditionalTaxpayers] = useState<OtherTaxTaxpayer[]>(() =>
    (initialBeneficiary?.additional ?? []).map(person => ({
      ...person,
      id: initialBeneficiary?.parallelSource ? 'parallel-' + person.tin : crypto.randomUUID(),
    })),
  );
  const [oneTimeTaxpayer, setOneTimeTaxpayer] = useState<OtherTaxTaxpayer | null>(null);
  const [oneTimeTinDraft, setOneTimeTinDraft] = useState('');
  const [oneTimeSearchedTin, setOneTimeSearchedTin] = useState<string | null>(null);
  const [oneTimeLookupError, setOneTimeLookupError] = useState('');
  const [confirmedOtherTaxTins, setConfirmedOtherTaxTins] = useState<Record<string, string>>(() =>
    parseInitialConfirmedTins(initialBeneficiary),
  );
  const [invalidBatchTaxpayerId, setInvalidBatchTaxpayerId] = useState<string | null>(null);
  const [otherTaxLines, setOtherTaxLines] = useState<OtherTaxAllocation[]>(() =>
    parseInitialOtherTaxLines(initialBeneficiary, unifiedFlow),
  );
  const [summaryJump, setSummaryJump] = useState<{ lineId: string; requestId: number }>({ lineId: '', requestId: 0 });
  const [activeCalculationLineId, setActiveCalculationLineId] = useState<string | null>(null);
  const [, setAuthorizedTaxpayerIds] = useState<Record<string, DemoUserId>>({});
  const [phone, setPhone] = useState('');
  const [receiptEmail, setReceiptEmail] = useState('');
  const [assessmentYear, setAssessmentYear] = useState('2026-27');
  const [forSelf, setForSelf] = useState<boolean | null>(initialForSelf ?? null);
  const ownAccountTax = signedInAccount && forSelf === true;
  const signedInBeneficiarySelection = signedInAccount && forSelf === false;
  const oneTimeSearchMatch = oneTimeSearchedTin === oneTimeTinDraft ? lookupSampleTaxpayer(oneTimeTinDraft) : null;
  const [availableSavedTins, setAvailableSavedTins] = useState<string[] | null>(null);
  const [oneTimeRecipient, setOneTimeRecipient] = useState<{ ownerId: string; tin: string; nameEn: string; nameBn: string } | null>(null);
  const paymentOwnerId = authenticatedUser?.id ?? previewAccount?.id ?? null;
  const activeOneTimeRecipient = paymentOwnerId && oneTimeRecipient?.ownerId === paymentOwnerId ? oneTimeRecipient : null;
  const signedInProfile = signedInAccount ? accountTaxpayer.profile : null;
  const lockedAccountPreview = unifiedFlow && signedInAccount;
  const contactOwner = lockedAccountPreview && signedInProfile && step === 3 ? paymentOwnerId : null;
  const previewContactId = !authenticatedUser && previewAccount && activePreviewSession()?.profileId === previewAccount.id
    ? previewAccount.id : null;
  const [accountContact, setAccountContact] = useState<{ owner: string; email: string } | null>(null);
  useEffect(() => {
    if (!contactOwner) { setAccountContact(null); return; }
    let active = true;
    setAccountContact(null);
    const read = authenticatedUser?.id
      ? loadAuthenticatedRegistrationProfile(authenticatedUser.id)
      : previewContactId ? loadTaxpayerRegistrationProfile(previewContactId).then(row => row?.profile ?? null)
        : Promise.resolve(null);
    void read.then(profile => {
      const email = profile?.emailAddress?.trim() ?? '';
      if (active) setAccountContact({ owner: contactOwner, email: isOptionalReceiptEmailValid(email) ? email : '' });
    }).catch(() => { if (active) setAccountContact({ owner: contactOwner, email: '' }); });
    return () => { active = false; };
  }, [contactOwner, authenticatedUser?.id, previewContactId]);
  const accountEmail = contactOwner && accountContact?.owner === contactOwner ? accountContact.email : '';
  const accountContactPending = Boolean(contactOwner && accountContact?.owner !== contactOwner);
  const restoredPaymentEmail = lockedAccountPreview && receiptEmail.trim() ? receiptEmail.trim() : '';
  const effectiveReceiptEmail = lockedAccountPreview ? restoredPaymentEmail || accountEmail : receiptEmail;
  const ownProfile = ownAccountTax ? signedInProfile : null;
  const accountName = ownProfile ? (language === 'bn' ? ownProfile.nameBn : ownProfile.nameEn) : '';
  const signedInPayerName = signedInProfile ? (language === 'bn' ? signedInProfile.nameBn : signedInProfile.nameEn) : '';
  const demoConsentActor = previewAccount?.id ?? (signedInProfile ? userIdForHostedTin(signedInProfile.tin) : null);
  const allowSyntheticDemoTin = Boolean(signedInAccount && forSelf === false && demoConsentActor);
  const taxpayerTin = ownAccountTax ? ownProfile?.tin ?? '' : tin;
  const receiptPhone = signedInProfile?.receiptMobile || phone;
  const [, setAuthorizedTaxpayerId] = useState<DemoUserId | null>(null);
  const [beneficiaryChecking, setBeneficiaryChecking] = useState(false);
  const [beneficiaryRefreshKey, setBeneficiaryRefreshKey] = useState(0);
  const suggestionUserId = ownAccountTax ? demoConsentActor : null;
  const taxZone = ownProfile?.taxZone ?? '—';
  const taxCircle = ownProfile?.taxCircle ?? '—';
  const [noticeReference, setNoticeReference] = useState('');
  const [paymentRemarks, setPaymentRemarks] = useState('');
  const [lastSearchedTin, setLastSearchedTin] = useState<string | null>(
    initialBeneficiary?.parallelSource && lookupSampleTaxpayer(initialBeneficiary.tin) ? initialBeneficiary.tin : null);
  const sampleTaxpayer = lastSearchedTin === taxpayerTin
    ? (lookupSampleTaxpayer(taxpayerTin) ?? (ownAccountTax && ownProfile ? { tin: taxpayerTin, nameEn: ownProfile.nameEn, nameBn: ownProfile.nameBn } : null))
    : null;
  const tinLookupState = lastSearchedTin !== taxpayerTin ? 'idle' : sampleTaxpayer ? 'found' : 'missing';
  const searchTin = () => {
    setLastSearchedTin(taxpayerTin);
    const match = lookupSampleTaxpayer(taxpayerTin);
    if (match && forSelf === false && !otherBatch) setOtherTaxpayerName(match.nameEn);
  };
  const [verifiedReference, setVerifiedReference] = useState<V11GuestNotice | null>(null);
  const [incomeTaxType, setIncomeTaxType] = useState<'NON_COMPANY' | 'COMPANY' | null>(null);
  const [unifiedReturnSelectionNotice, setUnifiedReturnSelectionNotice] = useState('');
  const [unifiedOtherTaxParkedLines, setUnifiedOtherTaxParkedLines] = useState<OtherTaxAllocation[]>([]);

  const [category, setCategory] = useState<PaymentCategory>(
    isWithholdingMode ? 'SOURCE_TAX_DEPOSIT' :
      (initialCategory || (typeof routeParams?.initialCategory === 'string' && CATEGORY_LABELS[routeParams.initialCategory]
        ? routeParams.initialCategory as PaymentCategory : 'TAX_WITH_RETURN')),
  );
  const effectivePayerName = signedInAccount && signedInPayerName ? signedInPayerName
    : forSelf === false && category === 'OTHER_TAX_PAYMENT' && confirmedWalkInPayer
      ? (language === 'bn' ? confirmedWalkInPayer.nameBn : confirmedWalkInPayer.nameEn)
      : payerName;
  const [selectedHeadIds, setSelectedHeadIds] = useState<number[]>([]);
  const otherBatch = !isWithholdingMode && forSelf !== null && category === 'OTHER_TAX_PAYMENT';
  useEffect(() => { setOneTimeRecipient(null); }, [paymentOwnerId, unifiedAccountSelection ? null : forSelf, unifiedAccountSelection ? null : category]);
  const simpleOwnOtherTax = otherBatch && forSelf === true && !signedInAccount;
  const selfLiabilityHasAdditionalRecipients = forSelf === true &&
    (additionalTaxpayers.length > 0 || oneTimeTaxpayer !== null ||
      otherTaxLines.some(line => line.taxpayerId !== 'primary'));
  const savedBatchTaxpayers: OtherTaxTaxpayer[] = [
    { id: 'primary', tin: taxpayerTin, name: ownAccountTax ? accountName : otherTaxpayerName },
    ...(forSelf === false ? additionalTaxpayers : []),
  ];
  const batchTaxpayers: OtherTaxTaxpayer[] = forSelf === false && oneTimeTaxpayer
    ? [...savedBatchTaxpayers, oneTimeTaxpayer] : savedBatchTaxpayers;
  const entityTypeForTin = demoIncomeTaxTypeForTin;
  const primaryOneTimeRecipient: OtherTaxTaxpayer | null =
    signedInBeneficiarySelection && activeOneTimeRecipient?.tin === taxpayerTin && !oneTimeTaxpayer
      ? { id: 'primary', tin: taxpayerTin, name: activeOneTimeRecipient.nameEn } : null;
  const currentOneTimeRecipient = unifiedAccountSelection && activeOneTimeRecipient
    ? batchTaxpayers.find(p => p.tin === activeOneTimeRecipient.tin) ?? null
    : oneTimeTaxpayer ?? primaryOneTimeRecipient;
  const savedRecipientSelectionValid = Boolean(availableSavedTins) &&
    savedBatchTaxpayers.every(person => Boolean(person.tin) &&
      (availableSavedTins!.includes(person.tin) || (unifiedAccountSelection && (person.tin === signedInProfile?.tin || person.tin === currentOneTimeRecipient?.tin)) ||
        (person.id === 'primary' && primaryOneTimeRecipient?.tin === person.tin)));
  const batchAmount = otherTaxAllocationTotal(otherTaxLines);
  const missingBatchTaxpayer = batchTaxpayers.find(person => !otherTaxLines.some(line => line.taxpayerId === person.id));
  const uniqueBatchAllocations = new Set(otherTaxLines.map(line =>
    `${line.taxpayerId}:${line.headId}:${line.assessmentYear}`)).size === otherTaxLines.length;
  const batchValid = !selfLiabilityHasAdditionalRecipients && uniqueBatchAllocations && otherTaxLines.length > 0 && fitsCombinedAllocationCapacity(otherTaxLines.length) && batchAmount !== null && batchAmount > 0
    && !missingBatchTaxpayer
    && otherTaxLines.every(line => (isOtherTaxHeadEligible(line.headId) || (unifiedFlow && line.headId === RETURN_HEAD_ID))
      && batchTaxpayers.some(person => person.id === line.taxpayerId)
      && OTHER_TAX_YEARS.some(year => year === line.assessmentYear));

  const canContinueStep1 = (() => {
    if (unifiedAccountSelection && !signedInProfile) return false;
    if (beneficiaryChecking || forSelf === null || selfLiabilityHasAdditionalRecipients || (ownAccountTax && !ownProfile)) return false;
    if (signedInBeneficiarySelection && !savedRecipientSelectionValid) return false;
    if (ownAccountTax && additionalTaxpayers.length && (!availableSavedTins ||
      !additionalTaxpayers.every(person => availableSavedTins.includes(person.tin)))) return false;
    const tinValid = ownAccountTax
      ? /^\d{12,13}$/.test(taxpayerTin)
      : isSupportedBeneficiaryTin(taxpayerTin, allowSyntheticDemoTin);
    if (!tinValid) return false;
    if (otherBatch) {
      if (unifiedFlow && batchTaxpayers.some(person => !entityTypeForTin(person.tin))) return false;
      if (!signedInAccount && batchTaxpayers.some(person =>
          (forSelf === false || person.id !== 'primary') && confirmedOtherTaxTins[person.id] !== person.tin)) return false;
      const seenTins = new Set<string>();
      for (const person of batchTaxpayers) {
        const valid = person.id === 'primary' && ownAccountTax
          ? /^\d{12,13}$/.test(person.tin)
          : isSupportedBeneficiaryTin(person.tin, allowSyntheticDemoTin);
        if (!valid || seenTins.has(person.tin)) return false;
        seenTins.add(person.tin);
      }
    }
    if (embedded && !signedInAccount && lookupSampleTaxpayer(taxpayerTin) && lastSearchedTin !== taxpayerTin) return false;
    if (!unifiedFlow) {
      if (!/^01\d{9}$/.test(receiptPhone)) return false;
      if (!isOptionalReceiptEmailValid(receiptEmail)) return false;
      if (forSelf === false && !signedInAccount && effectivePayerName.trim().length < 2) return false;
      if (otherBatch && forSelf === false && !signedInAccount && walkInPayerTin &&
        (!(unifiedFlow ? /^\d{12,13}$/ : /^\d{12}$/).test(walkInPayerTin) || !confirmedWalkInPayer)) return false;
    }
    return true;
  })();

  const [headSearch, setHeadSearch] = useState('');
  const [headSearchDraft, setHeadSearchDraft] = useState('');
  const [amountInputs, setAmountInputs] = useState<Record<number, string>>({});

  const [paymentChannel, setPaymentChannel] = useState<'NOW' | 'OTC' | null>(null);
  const [methodGroup, setMethodGroup] = useState<PaymentMethodGroup | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<ChallanReceipt['paymentMethod'] | null>(null);
  const [acknowledged, setAcknowledged] = useState(false);
  const [simulateDecline, setSimulateDecline] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [sourcePaymentId, setSourcePaymentId] = useState<string | null>(initialReuse?.sourcePaymentId ?? null);
  const [sourceAllocationIds, setSourceAllocationIds] = useState<string[]>(
    initialReuse?.sourceAllocationIds ? [...initialReuse.sourceAllocationIds] : []);
  const [paymentPhase, setPaymentPhase] = useState<PaymentPhase>('review');
  const [officeMirrorPending, setOfficeMirrorPending] = useState(false);
  const [paymentValidationBlocked, setPaymentValidationBlocked] = useState(false);
  const [lifecycleStages, setLifecycleStages] = useState<LifecycleStage[]>([]);
  const [attemptReceipt, setAttemptReceipt] = useState<ChallanReceipt | null>(null);
  const lifecycleTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [createdReceipt, setCreatedReceipt] = useState<ChallanReceipt | null>(null);
  const [selectedAccountDraft, setSelectedAccountDraft] = useState<PaymentFormDraft | null>(null);
  const [draftFooterTarget, setDraftFooterTarget] = useState<HTMLDivElement | null>(null);
  const pendingStoryRef = useRef<{ payload: StoryPaymentInput; receipt: ChallanReceipt } | null>(null);
  const pendingMirrorRetryCount = useRef(0);
  const pendingConfirmationRetryable = useRef(false);
  const [batchAttempt, setBatchAttempt] = useState<OtherTaxBatch | null>(null);
  const batchAttemptRef = useRef<OtherTaxBatch | null>(null);
  const batchRecoveryChecked = useRef(false);
  const [batchRecoveryError, setBatchRecoveryError] = useState(false);
  const [showReceiptDetails, setShowReceiptDetails] = useState(false);
  const [selectedWalkInReceipt, setSelectedWalkInReceipt] = useState<ChallanReceipt | null>(null);
  const [skipPostPaymentLogin, setSkipPostPaymentLogin] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [paymentStorageWarning, setPaymentStorageWarning] = useState(false);
  const [errorField, setErrorField] = useState<GuestErrorField | null>(null);
  const [errorHeadId, setErrorHeadId] = useState<number | null>(null);

  const snapshotAccountDraft = (): Record<string, unknown> => ({
    schemaVersion: 1, category, step: Math.min(step, 2),
    ...(unifiedAccountSelection ? { unifiedFlowVersion: 5 } : {}),
    forSelf, tin, payerName, walkInPayerTin, otherTaxpayerName, additionalTaxpayers, oneTimeTaxpayer,
    otherTaxLines, phone, receiptEmail, assessmentYear, noticeReference, paymentRemarks,
    incomeTaxType, selectedHeadIds, amountInputs, sourcePaymentId, sourceAllocationIds,
  });
  const restoreAccountDraft = (saved: Record<string, unknown>) => {
    if (saved.schemaVersion !== 1 || saved.category !== category)
      throw new Error('Saved payment category does not match the selected service.');
    assertReturnDraftExclusive(saved);
    const stringField = (key: string) => typeof saved[key] === 'string' ? String(saved[key]) : '';
    const restoredSourcePaymentId = stringField('sourcePaymentId').trim();
    setSourcePaymentId(initialReuse?.sourcePaymentId ?? (restoredSourcePaymentId || null));
    const savedAllocationIds = Array.isArray(saved.sourceAllocationIds) &&
      saved.sourceAllocationIds.length <= MAX_COMBINED_ALLOCATIONS &&
      saved.sourceAllocationIds.every(id => typeof id === 'string' && id.length > 0 && id.length <= 128) &&
      new Set(saved.sourceAllocationIds).size === saved.sourceAllocationIds.length
      ? saved.sourceAllocationIds as string[] : [];
    setSourceAllocationIds((initialReuse?.sourceAllocationIds ??
      (restoredSourcePaymentId ? savedAllocationIds : [])).slice());
    if (saved.forSelf !== null && typeof saved.forSelf !== 'boolean')
      throw new Error('Saved payer relationship is invalid.');
    setForSelf(saved.forSelf === null ? null : saved.forSelf as boolean);
    const restoredTin = stringField('tin');
    setTin(restoredTin); setPayerName(stringField('payerName'));
    setWalkInPayerTin(normalizeRestoredWalkInPayerTin(stringField('walkInPayerTin')));
    setWalkInPayerLookup(null); setWalkInPayerConfirmed(false); setWalkInPayerSearchedTin('');
    setOtherTaxpayerName(stringField('otherTaxpayerName')); setPhone(stringField('phone'));
    setReceiptEmail(stringField('receiptEmail')); setAssessmentYear(stringField('assessmentYear') || (initialReuse ? '' : '2026-27'));
    setNoticeReference(stringField('noticeReference'));
    setVerifiedReference(null);
    setPaymentRemarks(stringField('paymentRemarks'));
    const savedIncomeTaxType = saved.incomeTaxType === 'COMPANY' || saved.incomeTaxType === 'NON_COMPANY'
      ? saved.incomeTaxType : null;
    const restoredClassificationTin = saved.forSelf === true && ownProfile?.tin ? ownProfile.tin : restoredTin;
    setIncomeTaxType(unifiedFlow
      ? resolveUnifiedIncomeTaxType(restoredClassificationTin, entityTypeForTin, savedIncomeTaxType)
      : savedIncomeTaxType);
    const heads = Array.isArray(saved.selectedHeadIds)
      ? saved.selectedHeadIds.filter((id): id is number => typeof id === 'number' && Number.isSafeInteger(id)) : [];
    setSelectedHeadIds(heads);
    const amounts = saved.amountInputs && typeof saved.amountInputs === 'object' && !Array.isArray(saved.amountInputs)
      ? saved.amountInputs as Record<number, string> : {};
    setAmountInputs(Object.fromEntries(Object.entries(amounts).filter(([key, value]) =>
      /^\d+$/.test(key) && typeof value === 'string' && value.length <= 20,
    )) as Record<number, string>);
    setAdditionalTaxpayers(Array.isArray(saved.additionalTaxpayers)
      ? saved.additionalTaxpayers.filter((person): person is OtherTaxTaxpayer =>
        person && typeof person.id === 'string' && typeof person.tin === 'string' &&
        typeof person.name === 'string').slice(0, 100) : []);
    const savedOneTime = saved.oneTimeTaxpayer && typeof saved.oneTimeTaxpayer === 'object' &&
      !Array.isArray(saved.oneTimeTaxpayer) ? saved.oneTimeTaxpayer as Partial<OtherTaxTaxpayer> : null;
    setOneTimeTaxpayer(savedOneTime && typeof savedOneTime.id === 'string' &&
      typeof savedOneTime.tin === 'string' && /^\d{12}$/.test(savedOneTime.tin) &&
      typeof savedOneTime.name === 'string' && savedOneTime.name.length <= 160
      ? { id: savedOneTime.id, tin: savedOneTime.tin, name: savedOneTime.name } : null);
    setOneTimeTinDraft(''); setOneTimeSearchedTin(null); setOneTimeLookupError('');
    setOtherTaxLines(parseRestoredOtherTaxLines(saved.otherTaxLines, initialReuse?.sourceAllocationIds ?? savedAllocationIds));
    setLastSearchedTin(null); setVerifiedReference(null);
    setAuthorizedTaxpayerIds({}); setAuthorizedTaxpayerId(null); setConfirmedOtherTaxTins({});
    setPaymentChannel(null); setMethodGroup(null); setPaymentMethod(null); setAcknowledged(false);
    setPaymentPhase('review'); setAttemptReceipt(null); setCreatedReceipt(null);
    setErrorMessage(''); setErrorField(null); setErrorHeadId(null);
    if (unifiedAccountSelection) {
      setOneTimeRecipient(null); setOneTimeTaxpayer(null);
      if (savedOneTime && typeof savedOneTime.tin === 'string' && typeof savedOneTime.name === 'string' && typeof savedOneTime.id === 'string') {
        setAdditionalTaxpayers(previous => previous.some(p => p.tin === savedOneTime.tin)
          ? previous : [...previous, { tin: savedOneTime.tin!, name: savedOneTime.name!, id: savedOneTime.id! }]);
      }
    }
    setStep(unifiedAccountSelection ? 1 : saved.step === 2 ? 2 : 1);
  };

  useEffect(() => {
    if (!initialDraft) return;
    try {
      if (initialDraft.service !== category) throw new Error('Saved payment service does not match.');
      restoreAccountDraft(initialDraft.form_payload);
      setSelectedAccountDraft(initialDraft);
    } catch (cause) {
      setErrorMessage(cause instanceof Error ? cause.message : 'Saved payment could not be restored.');
      setErrorField(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDraft?.id]);

  useEffect(() => {
    if (!initialReuse) return;
    const verifiedOwner = authenticatedUser?.id === initialReuse.ownerUid;
    const previewOwner = !authenticatedUser && previewAccount?.id === initialReuse.ownerUid &&
      activePreviewSession()?.profileId === initialReuse.ownerUid;
    if ((!verifiedOwner && !previewOwner) || initialReuse.service !== category) {
      setErrorMessage('Your account or payment category changed. Reopen your payment history.');
      return;
    }
    try { restoreAccountDraft(initialReuse.formPayload); }
    catch (cause) { setErrorMessage(cause instanceof Error ? cause.message : 'Unable to reuse the previous payment.'); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialReuse?.sourcePaymentId, authenticatedUser?.id]);

  useEffect(() => {
    const original = initialReuse?.formPayload.legacySourceAmount;
    if (typeof original !== 'string' || !/^\d+\.\d{2}$/.test(original)) return;
    const eligible = V11_PAYMENT_OPTIONS.filter(head => head.category === category &&
      head.status === 'ACTIVE' && !BLOCKED_HEAD_IDS.includes(head.id));
    const selected = selectedHeadIds.length === 1 ? selectedHeadIds[0]
      : eligible.length === 1 ? eligible[0].id : null;
    if (selected === null || !eligible.some(head => head.id === selected)) return;
    setAmountInputs(previous => Object.prototype.hasOwnProperty.call(previous, selected)
      ? previous : { ...previous, [selected]: original });
  }, [initialReuse?.sourcePaymentId, selectedHeadIds, category]);

  useEffect(() => {
    if (!selectedAccountDraft || !createdReceipt || paymentPhase !== 'settled') return;
    const actor: PaymentDraftActor | null = authenticatedUser
      ? { kind: 'authenticated', userId: authenticatedUser.id }
      : previewAccount ? { kind: 'preview', profileId: previewAccount.id }
      : unsignedGuestDrafts ? { kind: 'guest' } : null;
    if (!actor) return;
    let active = true;
    void deletePaymentFormDraft(actor, selectedAccountDraft).then(() => {
      if (active) setSelectedAccountDraft(null);
    }).catch(() => { /* keep the draft available for safe manual recovery */ });
    return () => { active = false; };
  }, [createdReceipt?.id, paymentPhase, selectedAccountDraft?.id, authenticatedUser?.id, previewAccount?.id, unsignedGuestDrafts]);

  const errorDescription = (field: GuestErrorField, hintId?: string) => {
    const ids = [hintId, errorField === field && errorMessage ? `${ERROR_ID}-${field}` : undefined].filter(Boolean);
    return ids.length ? ids.join(' ') : undefined;
  };
  const isFieldInvalid = (field: GuestErrorField) => errorField === field && Boolean(errorMessage);
  const fieldError = (field: GuestErrorField) => isFieldInvalid(field) ? (
    <p id={`${ERROR_ID}-${field}`} className="payment-form-field-error" role="alert">{errorMessage}</p>
  ) : null;
  const setValidationError = (message: string, field: GuestErrorField, headId: number | null = null) => {
    setErrorMessage(message); setErrorField(field); setErrorHeadId(headId);
  };
  const clearValidationError = () => {
    setErrorMessage(''); setErrorField(null); setErrorHeadId(null); setInvalidBatchTaxpayerId(null);
  };
  const rememberBatch = (batch: OtherTaxBatch | null) => {
    batchAttemptRef.current = batch; setBatchAttempt(batch);
  };

  useEffect(() => {
    if (isWithholdingMode || category !== 'OTHER_TAX_PAYMENT' || batchRecoveryChecked.current) return;
    batchRecoveryChecked.current = true;
    try {
      const batch = loadOtherTaxBatch(getStorySessionId());
      if (!batch) {
        const combined = loadCombinedOtherTaxRequest(getStorySessionId());
        if (!combined) return;
        pendingStoryRef.current = combined.request;
        setAttemptReceipt(combined.request.receipt);
        setPaymentChannel(combined.phase === 'PENDING_BANK' ? 'OTC' : 'NOW');
        setPaymentMethod(combined.request.receipt.paymentMethod);
        setLifecycleStages(combined.phase === 'PENDING_BANK' ? BANK_LIFECYCLE : ONLINE_LIFECYCLE.slice(0, -1));
        setPaymentPhase(combined.phase === 'PENDING_BANK' ? 'pending-bank' : 'failed');
        setErrorMessage(language === 'bn'
          ? 'একটি সম্মিলিত পেমেন্ট নিশ্চিত হওয়া বাকি। আগের রেফারেন্স দিয়েই আবার চেষ্টা করুন।'
          : 'Combined payment confirmation is pending. Retry the original reference.');
        setStep(4);
        return;
      }
      rememberBatch(batch);
      setOfficeMirrorPending(batch.items.some(item => item.officeMirrorPending === true));
      confirmedBatchReceipts(batch).forEach(addPaymentReceipt);
      setAttemptReceipt(batch.items[0].receipt);
      setCreatedReceipt(confirmedBatchReceipts(batch)[0] ?? null);
      setPaymentChannel(batch.phase === 'PENDING_BANK' ? 'OTC' :
        batch.items[0].payload.details.paymentChannel === 'OTC' ? 'OTC' : 'NOW');
      setPaymentMethod(batch.items[0].receipt.paymentMethod);
      setLifecycleStages(batch.phase === 'COMPLETE' ? ONLINE_LIFECYCLE : batch.phase === 'PENDING_BANK'
        ? BANK_LIFECYCLE : ONLINE_LIFECYCLE.slice(0, -1));
      setPaymentPhase(batch.phase === 'COMPLETE' ? 'settled' : batch.phase === 'PENDING_BANK' ? 'pending-bank' : 'failed');
      if (batch.phase === 'READY') setErrorMessage(language === 'bn'
        ? 'কিছু পেমেন্ট রেকর্ড অপেক্ষমাণ। একই অনুরোধ আবার চেষ্টা করুন।'
        : 'Some payment records are pending. Retry the same request.');
      setStep(4);
    } catch {
      setBatchRecoveryError(true);
    }
  }, [category, isWithholdingMode]);

  const clearReferenceSelection = () => {
    if (!verifiedReference) return;
    setVerifiedReference(null); setSelectedHeadIds([]); setAmountInputs({});
  };

  useEffect(() => { if (embedded) onStageChange?.(step); }, [embedded, onStageChange, step]);
  useEffect(() => { if (embedded && step === 4) onResultViewChange?.(!showReceiptDetails ? 'result' : 'certificate'); }, [embedded, onResultViewChange, step, showReceiptDetails]);

  useEffect(() => {
    if (!errorField || !errorMessage) return;
    const id: Record<GuestErrorField, string> = {
      payerChoice: 'guest-payer-self',
      tin: invalidBatchTaxpayerId && invalidBatchTaxpayerId !== 'primary' ? `other-tax-tin-${invalidBatchTaxpayerId}` : 'guest-tin',
      payerName: 'guest-payer-name', payerTin: 'guest-payer-tin', phone: 'guest-phone', email: 'guest-receipt-email',
      paymentRemarks: 'guest-payment-remarks', incomeTaxType: 'guest-income-type-NON_COMPANY',
      headId: 'guest-head-static', assessmentYear: 'guest-assessment-year',
      taxAmount: errorHeadId && selectedHeadIds.length > 0 && selectedHeadIds[0] !== errorHeadId ? `guest-tax-amount-${errorHeadId}` : 'guest-tax-amount',
    };
    const control = document.getElementById(id[errorField]) ||
      (errorField === 'headId' ? document.querySelector<HTMLElement>('#guest-head-search, .payment-head-options input') : null);
    if (!control) return;
    const section = control.closest('details');
    if (section) section.open = true;
    control.scrollIntoView({ block: 'center', behavior: 'auto' });
    control.focus({ preventScroll: true });
  }, [errorField, errorMessage, errorHeadId, selectedHeadIds, invalidBatchTaxpayerId]);

  useEffect(() => () => {
    lifecycleTimers.current.forEach(clearTimeout);
    lifecycleTimers.current = [];
  }, []);

  useEffect(() => {
    if (step !== 4 || !createdReceipt || !showReceiptDetails) return;
    const frame = requestAnimationFrame(() => {
      const target = embedded
        ? document.querySelector<HTMLElement>('.payment-flow-embedded--receipt .receipt-view__header h3')
        : document.querySelector<HTMLElement>('.receipt-view--page h1');
      target?.scrollIntoView({ block: 'start', behavior: 'auto' });
    });
    return () => cancelAnimationFrame(frame);
  }, [step, createdReceipt, embedded, showReceiptDetails]);

  useEffect(() => {
    if (isWithholdingMode && category !== 'SOURCE_TAX_DEPOSIT') {
      setCategory('SOURCE_TAX_DEPOSIT'); setSelectedHeadIds([]);
    }
  }, [isWithholdingMode, category]);

  useEffect(() => {
    const requestedCategory = initialCategory || routeParams?.initialCategory;
    if (!isWithholdingMode && !unifiedFlow && requestedCategory && CATEGORY_LABELS[requestedCategory]) {
      const next = requestedCategory as PaymentCategory;
      if (next !== category) {
        setCategory(next); setSelectedHeadIds([]);
        if (next === 'TAX_WITH_RETURN') {
          setOtherTaxLines([]); setAdditionalTaxpayers([]); setOneTimeTaxpayer(null); setAmountInputs({});
        }
      }
    }
  }, [routeParams, initialCategory, isWithholdingMode, unifiedFlow, category]);

  const categoryHeads = V11_PAYMENT_OPTIONS.filter(head => head.category === category);
  const availableHeads = categoryHeads.filter(head => {
    const matchQuery = headSearch
      ? head.nameEn.toLowerCase().includes(headSearch.toLowerCase()) ||
        head.nameBn.includes(headSearch) ||
        head.economicCode.includes(headSearch) ||
        head.sectionAct2023.toLowerCase().includes(headSearch.toLowerCase())
      : true;
    return matchQuery;
  });

  const selectedHeads = categoryHeads.length === 1
    ? categoryHeads.filter(head => head.status === 'ACTIVE' && !BLOCKED_HEAD_IDS.includes(head.id))
    : categoryHeads.filter(head => selectedHeadIds.includes(head.id));
  const selectedHead = selectedHeads[0];
  const exclusiveReturnIssue = category === 'TAX_WITH_RETURN' ? returnOnlyIssue({
    assessmentYear, additionalTaxpayers, oneTimeTaxpayer, otherTaxLines, selectedHeadIds, sourceAllocationIds,
  }) : null;
  const blockInvalidReturn = () => {
    if (!exclusiveReturnIssue) return false;
    const field: GuestErrorField = exclusiveReturnIssue === 'year' ? 'assessmentYear'
      : exclusiveReturnIssue === 'recipient' ? 'tin' : 'headId';
    setValidationError(exclusiveReturnIssue === 'year'
      ? (language === 'bn' ? 'রিটার্নসহ করের জন্য একটি বৈধ করবর্ষ নির্বাচন করুন।' : 'Select one valid assessment year for Tax with Return.')
      : exclusiveReturnIssue === 'recipient'
      ? (language === 'bn' ? 'রিটার্নসহ করে একজন করদাতাই রাখা যাবে।' : 'Tax with Return allows only one taxpayer.')
      : (language === 'bn' ? 'রিটার্নসহ করের সঙ্গে অন্য খাত যোগ করা যাবে না।' : 'Tax with Return cannot contain another payment head.'), field);
    return true;
  };

  const suggestionGroup: SuggestedAmountGroup | null =
    category === 'TAX_WITH_RETURN' ? 'Tax with Return' :
    category === 'ADVANCE_TAX' ? 'Advance Tax' :
    category === 'ASSESSED_DEMAND' ? 'Tax against Demand' :
    category === 'PENALTY' ? 'Penalty' :
    category === 'APPELLATE_TRIBUNAL' ? 'Appellate Tribunal' :
    category === 'OTHER_TAX_PAYMENT' ? 'Others' : null;
  const suggestedAmount = selectedHeads.length === 1 && !verifiedReference
    ? paymentAmountSuggestionFor(suggestionUserId, suggestionGroup, assessmentYear, selectedHead?.id) : null;
  const amountRowColumns = paymentAmountRowColumns(selectedHeads.length);
  const amountRawForHead = (headId: number) => verifiedReference ? String(verifiedReference.amount)
    : amountInputs[headId] ?? suggestedAmount?.amount ?? '';
  const headAmount = (headId: number) => parseGuestAmount(amountRawForHead(headId)) ?? 0;
  const validAmountInputs = selectedHeads.map(head => amountRawForHead(head.id)).filter(raw => parseGuestAmount(raw) !== null);
  const summedAmount = verifiedReference && selectedHeads.length > 1 ? null : sumGuestAmounts(validAmountInputs);
  const amountsValid = selectedHeads.length > 0 && validAmountInputs.length === selectedHeads.length && summedAmount !== null;
  const totalAmount = otherBatch ? batchAmount ?? 0 : summedAmount ?? 0;
  const storyAmountMinor = sumGuestMinorUnits(otherBatch
    ? otherTaxLines.map(line => line.amount)
    : selectedHeads.map(head => amountRawForHead(head.id)));
  const storyAmountSupported = storyAmountMinor !== null && storyAmountMinor > 0n && storyAmountMinor <= MAX_STORY_AMOUNT_MINOR;

  const previewHeadLabel = (head: typeof V11_PAYMENT_OPTIONS[number] | undefined) => formatPreviewHeadLabel(head, language);
  const otherTaxSummaryLineLabel = (line: OtherTaxAllocation, head = otherTaxAllocationHead(line.headId)): string => {
    const name = previewHeadLabel(head);
    if (!unifiedFlow) return name;
    const person = batchTaxpayers.find(taxpayer => taxpayer.id === line.taxpayerId);
    const entityType = person ? entityTypeForTin(person.tin) : null;
    if (entityType !== 'COMPANY') return name || '';
    const code = category === 'ADVANCE_TAX' ? '1112102' : '1112101';
    return `${name || ''}${code ? ` · ${language === 'bn' ? 'কোড' : 'Code'} ${code}` : ''}`;
  };

  const v5EnteredAmountTotal = unifiedFlow && otherBatch
    ? sumGuestAmounts(otherTaxLines.map(line => line.amount).filter(raw => parseGuestAmount(raw) !== null))
    : null;
  const v5IncompleteAmounts = unifiedFlow && otherBatch &&
    otherTaxLines.some(line => parseGuestAmount(line.amount) === null);

  const paymentCalculation = otherBatch ? (
    <PaymentLiveSummary
      language={language}
      hideService={embedded}
      compactTaxpayerView={unifiedFlow}
      progressiveHeads={unifiedFlow}
      activeEntryId={step === 2 && !unifiedFlow && forSelf === false ? activeCalculationLineId : undefined}
      onSelectEntry={step === 2 ? lineId => {
        if (!unifiedFlow && forSelf === false) setActiveCalculationLineId(lineId);
        setSummaryJump(current => ({ lineId, requestId: current.requestId + 1 }));
      } : undefined}
      category={language === 'bn' ? 'অন্যান্য কর পরিশোধ' : 'Other Tax Payment'}
      categoryCode={category}
      tin={unifiedFlow || batchTaxpayers.length > 1 ? undefined : taxpayerTin}
      year={unifiedFlow ? undefined : otherTaxLines.length === 1 ? otherTaxLines[0].assessmentYear : undefined}
      amount={step === 1 ? (unifiedFlow ? 0 : null) : unifiedFlow ? v5EnteredAmountTotal : batchAmount}
      helpText={v5IncompleteAmounts && step > 1 ? (language === 'bn'
        ? 'শুধু পূরণ করা পরিমাণ যোগ করা হয়েছে। এগোনোর আগে সব নির্বাচিত খাতের পরিমাণ দিন।'
        : 'Total includes entered amounts only. Complete every selected head before continuing.') : undefined}
      groupedBreakdown={(unifiedFlow || (step > 1 && batchTaxpayers.length > 1)) ? batchTaxpayers.map((person, index) => {
        const lines = otherTaxLines.filter(line => line.taxpayerId === person.id);
        return {
          id: person.id,
          label: person.name.trim() || (language === 'bn' ? `করদাতা ${index + 1}` : `Taxpayer ${index + 1}`),
          tin: person.tin,
          countLabel: unifiedFlow
            ? (language === 'bn' ? `${lines.length}টি পেমেন্ট লাইন` : `${lines.length} payment ${lines.length === 1 ? 'line' : 'lines'}`)
            : undefined,
          amount: unifiedFlow
            ? sumGuestAmounts(lines.map(line => line.amount).filter(raw => parseGuestAmount(raw) !== null))
            : lines.length ? otherTaxAllocationTotal(lines) : null,
          entries: lines.map(line => {
            const head = otherTaxAllocationHead(line.headId);
            return {
              id: line.id,
              label: otherTaxSummaryLineLabel(line, head),
              detail: line.assessmentYear,
              value: otherTaxAllocationTotal([line]),
            };
          }),
        };
      }) : undefined}
      breakdown={unifiedFlow || batchTaxpayers.length > 1 ? undefined : otherTaxLines.map(line => {
        const head = otherTaxAllocationHead(line.headId);
        const person = batchTaxpayers.find(t => t.id === line.taxpayerId);
        return {
          id: line.id,
          label: otherTaxSummaryLineLabel(line, head),
          detail: `${person?.name ? person.name + ' · ' : ''}${person?.tin || ''} · ${line.assessmentYear}`,
          value: otherTaxAllocationTotal([line]),
        };
      })}
    />
  ) : (
    <PaymentLiveSummary
      language={language}
      hideService={embedded}
      compactTaxpayerView={unifiedFlow}
      category={language === 'bn' ? CATEGORY_LABELS[category]?.bn : CATEGORY_LABELS[category]?.en}
      categoryCode={category}
      tin={taxpayerTin}
      year={assessmentYear}
      head={selectedHeads.length === 1 ? previewHeadLabel(selectedHead) : undefined}
      amount={summedAmount}
      breakdown={step >= 3 ? [
        ...(selectedHeads.length > 1 ? selectedHeads.map(head => ({ label: previewHeadLabel(head), value: parseGuestAmount(amountRawForHead(head.id)) })) : [{ label: language === 'bn' ? 'পরিশোধের পরিমাণ' : 'Payment amount', value: totalAmount }]),
        { label: language === 'bn' ? 'সার্ভিস চার্জ' : 'Service charge', value: 0 },
      ] : selectedHeads.length > 1 ? selectedHeads.map(head => ({ label: previewHeadLabel(head), value: parseGuestAmount(amountRawForHead(head.id)) })) : undefined}
    />
  );

  const inlinePaymentCalculation = embedded && mobilePaymentFooter && (!unifiedFlow || step === 2) ? null : paymentCalculation;
  const mobileSummaryTotal = otherBatch
    ? (step === 1 ? (unifiedFlow ? 0 : null) : unifiedFlow ? v5EnteredAmountTotal : batchAmount)
    : summedAmount;

  const taxpayerLookupResult = (
    <div className="tin-lookup__result" role="status" aria-live="polite" data-lookup-state={tinLookupState}>
      {tinLookupState === 'idle' ? <p>{language === 'bn' ? 'টিআইএন খুঁজে নাম দেখুন।' : 'Search TIN to fill taxpayer name.'}</p>
        : sampleTaxpayer ? (
          <TaxpayerTinSearchResultCard
            key={taxpayerTin}
            language={language}
            tin={taxpayerTin}
            name={language === 'bn' ? sampleTaxpayer.nameBn : sampleTaxpayer.nameEn}
            testId="searched-taxpayer-card"
            classification={taxpayerCardClassificationLabel(entityTypeForTin(taxpayerTin), language)}
          />
        )
        : <p>{language === 'bn' ? 'টিআইএন তথ্য পাওয়া যায়নি।' : 'TIN information not found.'}</p>}
    </div>
  );

  const renderOtherTaxTaxpayerList = (singleSelf: boolean) => (
    <OtherTaxTaxpayerList
      language={language}
      primaryTin={taxpayerTin}
      primaryName={ownAccountTax ? accountName : otherTaxpayerName}
      lockedPrimary={ownAccountTax}
      singleTaxpayerLayout={singleSelf}
      allowAdditional={forSelf === false}
      requireConfirmation={otherBatch && !signedInAccount}
      confirmPrimary={!singleSelf}
      confirmedTins={confirmedOtherTaxTins}
      onConfirmTaxpayer={(id, nextTin) => {
        setConfirmedOtherTaxTins(current => ({ ...current, [id]: nextTin })); clearValidationError();
      }}
      additional={forSelf === false ? additionalTaxpayers : []}
      allocations={otherTaxLines}
      invalidId={invalidBatchTaxpayerId}
      tinError={isFieldInvalid('tin') ? errorMessage : undefined}
      onPrimaryTin={value => {
        clearReferenceSelection(); setLastSearchedTin(null); setOtherTaxpayerName(''); setAuthorizedTaxpayerId(null);
        setAuthorizedTaxpayerIds(current => Object.fromEntries(Object.entries(current).filter(([knownTin]) => additionalTaxpayers.some(person => person.tin === knownTin))));
        setTin(value);
      }}
      onPrimarySearch={searchTin}
      onPrimaryName={setOtherTaxpayerName}
      allowSyntheticDemoTin={allowSyntheticDemoTin}
      onAdditional={people => {
        if (forSelf !== false) return;
        setAdditionalTaxpayers(people);
        setAuthorizedTaxpayerIds(current => Object.fromEntries(Object.entries(current).filter(([knownTin]) =>
          knownTin === taxpayerTin || people.some(person => person.tin === knownTin))));
      }}
      onAllocations={setOtherTaxLines}
      onClearError={clearValidationError}
    />
  );

  const selectedAccountRecipients = batchTaxpayers.filter(person => person.tin);
  const replaceAccountRecipients = (requested: OtherTaxTaxpayer[]) => {
    const unique = [...new Map(requested.filter(p => p.tin).map(p => [p.tin, p])).values()];
    const ownTin = signedInProfile?.tin;
    const self = unique.length === 1 && unique[0].tin === ownTin;
    const ordered = [...unique].sort((a, b) => Number(b.tin === ownTin) - Number(a.tin === ownTin));
    const next = ordered.map((p, index) => ({ ...p, id: index === 0 ? 'primary' : p.id === 'primary' ? crypto.randomUUID() : p.id }));
    const remap = (lines: OtherTaxAllocation[]) => lines.flatMap(line => {
      const original = selectedAccountRecipients.find(p => p.id === line.taxpayerId);
      const target = next.find(p => p.tin === original?.tin);
      return target ? [{ ...line, taxpayerId: target.id }] : [];
    });
    setForSelf(next.length ? self : null);
    setTin(self ? '' : next[0]?.tin ?? '');
    setOtherTaxpayerName(next[0]?.name ?? '');
    setAdditionalTaxpayers(next.slice(1));
    setOneTimeTaxpayer(null);
    if (activeOneTimeRecipient && !next.some(p => p.tin === activeOneTimeRecipient.tin)) setOneTimeRecipient(null);
    if (unifiedFlow && category === 'TAX_WITH_RETURN') {
      const nextPrimaryTin = self ? ownTin : next[0]?.tin ?? '';
      setIncomeTaxType(resolveUnifiedIncomeTaxType(nextPrimaryTin, entityTypeForTin));
    }
    setOtherTaxLines(remap); setUnifiedOtherTaxParkedLines(remap); setConfirmedOtherTaxTins({});
    clearValidationError();
  };
  const canAddAccountRecipient = (value: string) => {
    if (!signedInProfile || !paymentOwnerId || !availableSavedTins || value === signedInProfile.tin) return false;
    const exists = selectedAccountRecipients.some(p => p.tin === value);
    if (availableSavedTins.includes(value)) return !exists;
    if (activeOneTimeRecipient && activeOneTimeRecipient.tin !== value) return false;
    if (exists && activeOneTimeRecipient?.tin === value) return false;
    return !selectedAccountRecipients.some(p => p.tin !== value && p.tin !== signedInProfile.tin && !availableSavedTins.includes(p.tin));
  };
  const addAccountRecipient = (value: string, name: string) => {
    if (!canAddAccountRecipient(value)) return;
    const match = lookupSampleTaxpayer(value);
    if (!match || match.tin !== value || !demoIncomeTaxTypeForTin(value)) return;
    if (!availableSavedTins!.includes(value)) setOneTimeRecipient({ ownerId: paymentOwnerId!, tin: value, nameEn: match.nameEn, nameBn: match.nameBn });
    replaceAccountRecipients([...selectedAccountRecipients.filter(p => p.tin !== value), { id: selectedAccountRecipients.find(p => p.tin === value)?.id ?? crypto.randomUUID(), tin: value, name }]);
  };

  const validateIdentity = () => {
    if (unifiedAccountSelection && !signedInProfile) {
      setValidationError(language === 'bn' ? 'সংযুক্ত করদাতার তথ্য পাওয়া যায়নি।' : 'Linked taxpayer profile is unavailable.', 'tin'); return false;
    }
    if (forSelf === null) {
      setValidationError(language === 'bn' ? 'কার জন্য পরিশোধ করছেন নির্বাচন করুন।' : 'Choose who you are paying for.', 'payerChoice');
      return false;
    }
    if (selfLiabilityHasAdditionalRecipients) {
      setValidationError(language === 'bn'
        ? 'এই খসড়ায় অন্য করদাতা রয়েছেন। তাঁদের তথ্য রাখতে ফিরে গিয়ে অন্য করদাতার কর পরিশোধ নির্বাচন করুন।'
        : 'This saved payment includes other taxpayers. Go back and choose Facilitate another taxpayer’s payment to keep their allocations.', 'tin');
      return false;
    }
    if (ownAccountTax && !ownProfile) {
      setValidationError(language === 'bn' ? 'এই অ্যাকাউন্টের সঙ্গে করদাতার তথ্য যুক্ত নেই।' : 'No taxpayer profile is linked to this account.', 'tin');
      return false;
    }
    if (!(ownAccountTax ? /^\d{12,13}$/.test(taxpayerTin) : isSupportedBeneficiaryTin(taxpayerTin, allowSyntheticDemoTin))) {
      if (otherBatch) setInvalidBatchTaxpayerId('primary');
      setValidationError(allowSyntheticDemoTin
        ? (language === 'bn' ? '১২ সংখ্যার টিআইএন বা পরিচিত ১৩ সংখ্যার টিআইএন দিন।' : 'Enter a 12-digit TIN or a recognized 13-digit TIN.')
        : copy.invalidTin, 'tin');
      return false;
    }
    if (otherBatch) {
      if (unifiedFlow && batchTaxpayers.some(person => !entityTypeForTin(person.tin))) {
        setValidationError(language === 'bn' ? 'এক বা একাধিক করদাতার ধরন যাচাই করা যায়নি। এগোতে তাঁদের সরান।' : 'One or more taxpayer types are unverified. Remove those taxpayers to continue.', 'incomeTaxType');
        return false;
      }
      const seenTins = new Set<string>();
      const invalidPerson = batchTaxpayers.find(person => {
        const tinValid = person.id === 'primary' && ownAccountTax
          ? /^\d{12,13}$/.test(person.tin)
          : isSupportedBeneficiaryTin(person.tin, allowSyntheticDemoTin);
        if (!tinValid || seenTins.has(person.tin)) return true;
        seenTins.add(person.tin);
        return false;
      });
      if (invalidPerson) {
        setInvalidBatchTaxpayerId(invalidPerson.id);
        setValidationError(allowSyntheticDemoTin
          ? (language === 'bn' ? 'প্রত্যেক করদাতার জন্য পৃথক ১২ সংখ্যার টিআইএন বা পরিচিত ১৩ সংখ্যার টিআইএন দিন।' : 'Enter a unique 12-digit TIN or recognized 13-digit TIN for each taxpayer.')
          : (language === 'bn' ? 'প্রত্যেক করদাতার আলাদা ১২ সংখ্যার টিআইএন দিন। নাম ঐচ্ছিক।' : 'Enter a different 12-digit TIN for each taxpayer. Names are optional.'), 'tin');
        return false;
      }
      if (!signedInAccount) {
        const unconfirmed = batchTaxpayers.find(person =>
          (forSelf === false || person.id !== 'primary') && confirmedOtherTaxTins[person.id] !== person.tin);
        if (unconfirmed) {
          setInvalidBatchTaxpayerId(unconfirmed.id);
          setValidationError(language === 'bn'
            ? 'টিআইএন খুঁজে করদাতার তথ্য দেখে করদাতা যোগ করুন।'
            : 'Search the TIN, review the taxpayer details, then select Add taxpayer.', 'tin');
          return false;
        }
      }
    }
    if (embedded && !signedInAccount && lookupSampleTaxpayer(taxpayerTin) && lastSearchedTin !== taxpayerTin) {
      setValidationError(language === 'bn' ? 'এগোনোর আগে টিআইএন খুঁজুন।' : 'Search this TIN before continuing.', 'tin');
      return false;
    }
    if (!unifiedFlow) {
      if (!/^01\d{9}$/.test(receiptPhone)) {
        setValidationError(language === 'bn' ? 'রসিদের জন্য ১১ সংখ্যার মোবাইল নম্বর দিন।' :
          'Enter an 11-digit Bangladeshi mobile number for the receipt.', 'phone');
        return false;
      }
      if (otherBatch && forSelf === false && !signedInAccount && walkInPayerTin && !confirmedWalkInPayer) {
        setValidationError(language === 'bn'
          ? 'পরিশোধকারীর ১২ সংখ্যার টিআইএন খুঁজে মিল পাওয়ার পর নিশ্চিত করুন, অথবা খালি রাখুন।'
          : 'Search and confirm the payer’s matching 12-digit TIN, or leave it blank.', 'payerTin');
        return false;
      }
      if (!forSelf && !signedInAccount && effectivePayerName.trim().length < 2) {
        setValidationError(copy.requiredPayer, 'payerName');
        return false;
      }
      if (!isOptionalReceiptEmailValid(receiptEmail)) {
        setValidationError(language === 'bn' ? 'সঠিক ইমেইল ঠিকানা দিন অথবা খালি রাখুন।' : 'Enter a valid email address or leave it blank.', 'email');
        return false;
      }
      const matched = !isWithholdingMode && !ownAccountTax && !signedInBeneficiarySelection
        ? findRestoredV11GuestNotice(taxpayerTin, noticeReference, category) : null;
      setVerifiedReference(matched);
      if (matched) {
        setAssessmentYear(matched.assessmentYear);
        setSelectedHeadIds(matched.defaultHeadId ? [matched.defaultHeadId] : []);
        setAmountInputs({});
      }
    }
    clearValidationError();
    return true;
  };

  const areCurrentSavedBeneficiaries = async (
    tins: string[], confirmedOneTime: OtherTaxTaxpayer | null = null,
  ): Promise<boolean> => {
    if (!tins.length || tins.some(t => !t)) return false;
    const saved = await loadBeneficiaries(authenticatedUser?.id ?? null, { forceFresh: true });
    const ownedListIds = new Set(saved.lists.map(list => list.id));
    const allowed = new Set(saved.people.filter(person => ownedListIds.has(person.list_id)).map(person => person.tin));
    if (confirmedOneTime) {
      const match = lookupSampleTaxpayer(confirmedOneTime.tin);
      if (!signedInBeneficiarySelection ||
        !match || match.tin !== confirmedOneTime.tin ||
        match.nameEn !== confirmedOneTime.name ||
        !tins.includes(confirmedOneTime.tin) ||
        allowed.has(confirmedOneTime.tin) ||
        confirmedOneTime.tin === signedInProfile?.tin) return false;
    }
    return tins.every(t => t === confirmedOneTime?.tin ||
      t === signedInProfile?.tin || allowed.has(t));
  };

  const handleStep1Next = async () => {
    if (signedInBeneficiarySelection && !savedRecipientSelectionValid) {
      setValidationError(language === 'bn'
        ? 'সংরক্ষিত উপকারভোগী নির্বাচন করুন অথবা নতুন টিআইএন খুঁজে নিশ্চিত করুন।'
        : 'Select a saved beneficiary or search and confirm a one-time TIN.', 'tin');
      return;
    }
    if (beneficiaryChecking || !validateIdentity()) return;
    if (signedInBeneficiarySelection || (ownAccountTax && additionalTaxpayers.length > 0)) {
      setBeneficiaryChecking(true);
      try {
        const tins = (otherBatch ? batchTaxpayers : batchTaxpayers.slice(0, 1)).map(person => person.tin);
        if (!(await areCurrentSavedBeneficiaries(tins, currentOneTimeRecipient))) {
          setBeneficiaryRefreshKey(key => key + 1);
          setValidationError(language === 'bn'
            ? 'নির্বাচিত উপকারভোগী আপনার সংরক্ষিত তালিকায় নেই। তালিকাটি আবার লোড করে নির্বাচন করুন।'
            : 'A selected beneficiary is no longer in your saved lists. Reload the list and select again.', 'tin');
          return;
        }
        setAuthorizedTaxpayerIds({});
        setAuthorizedTaxpayerId(null);
      } catch {
        setValidationError(language === 'bn'
          ? 'সংরক্ষিত উপকারভোগীর তালিকা যাচাই করা যায়নি। আবার চেষ্টা করুন।'
          : 'Saved beneficiaries could not be verified. Try again.', 'tin');
        return;
      } finally {
        setBeneficiaryChecking(false);
      }
    }
    if (unifiedFlow && category === 'TAX_WITH_RETURN') {
      const resolvedType = resolveUnifiedIncomeTaxType(taxpayerTin, entityTypeForTin, incomeTaxType);
      if (resolvedType !== incomeTaxType) setIncomeTaxType(resolvedType);
    }
    setStep(2);
  };

  const validatePaymentRemarks = (): boolean => {
    if (isPaymentRemarksValid(paymentRemarks)) return true;
    setValidationError(paymentRemarksLimitMessage(language), 'paymentRemarks');
    return false;
  };

  const handleStep2Next = () => {
    if (!unifiedFlow && !validatePaymentRemarks()) return;
    if (blockInvalidReturn()) return;
    if (otherBatch) {
      const invalid = otherTaxLines.find(line =>
        !(isOtherTaxHeadEligible(line.headId) || (unifiedFlow && line.headId === RETURN_HEAD_ID)) || !OTHER_TAX_YEARS.some(year => year === line.assessmentYear) ||
        !batchTaxpayers.some(taxpayer => taxpayer.id === line.taxpayerId) ||
        otherTaxAllocationTotal([line]) === null);
      if (!batchValid || invalid) {
        const message = otherTaxLines.length > MAX_COMBINED_ALLOCATIONS
          ? language === 'bn' ? 'একটি পেমেন্টে সর্বোচ্চ ' + MAX_COMBINED_ALLOCATIONS + 'টি বণ্টন রাখা যাবে।' : 'This payment supports up to ' + MAX_COMBINED_ALLOCATIONS + ' allocation lines.'
          : otherTaxLines.length === 0
            ? language === 'bn' ? 'এগোনোর আগে অন্তত একটি পরিশোধের খাত নির্বাচন করুন।' : 'Select at least one payment head to continue.'
            : invalid
              ? language === 'bn' ? 'লাল রঙে চিহ্নিত খাতগুলোর করবর্ষ ও শূন্যের বেশি পরিমাণ পূরণ করুন।' : 'Correct the highlighted payment heads: each needs a valid assessment year and positive amount.'
              : missingBatchTaxpayer
                ? language === 'bn' ? `করদাতা ${batchTaxpayers.indexOf(missingBatchTaxpayer) + 1}-এর জন্য অন্তত একটি খাত নির্বাচন করুন।`
                  : `Select at least one payment head for taxpayer ${batchTaxpayers.indexOf(missingBatchTaxpayer) + 1}.`
                : language === 'bn' ? 'মোট পরিমাণ সীমার বাইরে। প্রতিটি পরিমাণ পরীক্ষা করুন।' : 'The combined amount is outside the supported limit. Review the amounts.';
        setValidationError(message, 'headId');
        return;
      }
      if (!storyAmountSupported && !(storyAmountMinor !== null && storyAmountMinor > MAX_STORY_AMOUNT_MINOR)) {
        setValidationError(language === 'bn'
          ? 'প্রতিটি খাতের পরিমাণ ও মোট পরিমাণের সীমা যাচাই করুন।'
          : 'Review each amount and the supported total before continuing.', 'taxAmount');
        return;
      }
      clearValidationError();
      setStep(3);
      return;
    }
    if (initialReuse && !OTHER_TAX_YEARS.some(year => year === assessmentYear)) {
      setValidationError(language === 'bn' ? 'আবার পেমেন্টের আগে করবর্ষ নির্বাচন করুন।' : 'Select an assessment year before paying again.', 'headId');
      return;
    }
    if (!isWithholdingMode && !incomeTaxType) {
      setValidationError(language === 'bn' ? 'আয়করের ধরন নির্বাচন করুন।' : 'Choose the income tax type.', 'incomeTaxType');
      return;
    }
    if (!selectedHeads.length) {
      setValidationError(copy.requiredHead, 'headId');
      return;
    }
    const blocked = selectedHeads.find(head => head.status !== 'ACTIVE' || BLOCKED_HEAD_IDS.includes(head.id));
    if (blocked) {
      setValidationError(copy.blockedHead(blocked.id), 'headId');
      return;
    }
    if (!amountsValid) {
      const firstInvalid = selectedHeads.find(head => parseGuestAmount(amountInputs[head.id] || '') === null);
      setValidationError(firstInvalid ? `${copy.positiveAmount} ${formatSourceHeadSection(firstInvalid.economicCode, 'source-section')} — ${language === 'bn' ? firstInvalid.nameBn : firstInvalid.nameEn}` : (language === 'bn' ? 'মোট পরিমাণ অনেক বেশি।' : 'The combined payment amount is too large.'), 'taxAmount', firstInvalid?.id);
      return;
    }
    clearValidationError();
    setStep(3);
  };

  const confirmSimulatedPayment = async (receipt: ChallanReceipt) => {
    const pending = pendingStoryRef.current;
    if (!pending) { setPaymentPhase('failed'); setIsProcessing(false); return; }
    try {
      if (signedInAccount && pending.payload.details.payerMode === 'OTHER') {
        const combined = pending.payload.details.combinedPayment === true;
        const allocations = pending.payload.details.allocations;
        const tins = combined
          ? Array.isArray(allocations) ? allocations.map(item =>
              item && typeof item === 'object' && !Array.isArray(item)
                ? (item as Record<string, unknown>).taxpayerTin : null) : []
          : [pending.payload.details.taxpayerTin];
        if (!tins.length || tins.some(t => typeof t !== 'string' || !/^\d{12,13}$/.test(t)) ||
          !(await areCurrentSavedBeneficiaries(tins as string[], currentOneTimeRecipient)))
          throw new Error('Selected beneficiary no longer belongs to the signed-in account.');
      }
      const confirmed = await persistSimulatedPayment(pending.payload);
      const settledReceipt: ChallanReceipt = {
        ...(pending.payload.details.combinedPayment === true ? pending.receipt : receipt),
        paymentTransactionId: confirmed.id,
        allocationContractVersion: pending.payload.details.allocationContractVersion === 5 ? 5 : undefined,
        treasuryStatus: 'GATEWAY_SUCCESS',
        treasuryScrollNo: undefined,
        treasuryDate: undefined,
        completedAt: new Date().toISOString(),
      };
      setLifecycleStages(previous => previous.includes('CREDITED') ? previous : [...previous, 'CREDITED']);
      if (createdReceipt?.paymentTransactionId !== confirmed.id) addPaymentReceipt(settledReceipt);
      setAttemptReceipt(settledReceipt);
      setCreatedReceipt(settledReceipt);
      const officeSyncPending = !confirmed.mirrored && confirmed.officeSyncStatus !== 'DISABLED';
      setOfficeMirrorPending(officeSyncPending);
      if (confirmed.mirrored) setPaymentStorageWarning(false);
      pendingConfirmationRetryable.current = false;
      setPaymentValidationBlocked(false);
      setErrorMessage(!officeSyncPending ? '' : language === 'bn'
        ? 'অফিস সমন্বয় এখনো অপেক্ষমাণ। একই অনুরোধ দিয়ে আবার চেষ্টা করুন।'
        : 'Office synchronization is still pending. Retry the same request.');
      setPaymentPhase('settled');
      pendingStoryRef.current = officeSyncPending ? pending : null;
      if (!officeSyncPending && pending.payload.details.combinedPayment === true) {
        try { clearCombinedOtherTaxRequest(getStorySessionId()); } catch { /* confirmed SQL record remains authoritative */ }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (unifiedFlow && /^(INVALID_WALKIN_PAYER_TIN|UNMATCHED_WALKIN_PAYER_TIN|UNCONFIRMED_WALKIN_PAYER)$/.test(message)) {
        pendingConfirmationRetryable.current = false;
        pendingStoryRef.current = null;
        try { clearCombinedOtherTaxRequest(getStorySessionId()); } catch { /* No valid SQL row was created. */ }
        setPaymentValidationBlocked(true);
        setPaymentPhase('review');
        setLifecycleStages([]);
        setAttemptReceipt(null);
        setUnifiedCheckout(false);
        onCheckoutChange?.(false);
        setStep(3);
        setValidationError(
          message === 'INVALID_WALKIN_PAYER_TIN'
            ? (language === 'bn'
                ? 'পরিশোধকারীর টিআইএন ১২ বা ১৩ সংখ্যার হতে হবে। সংশোধন করুন অথবা ঐচ্ছিক ঘরটি খালি রাখুন।'
                : 'Payer TIN must contain 12 or 13 digits. Correct it or leave this optional field blank.')
            : message === 'UNMATCHED_WALKIN_PAYER_TIN'
              ? (language === 'bn'
                  ? 'পরিশোধকারীর টিআইএন নমুনা তালিকায় পাওয়া যায়নি। তথ্য আবার খুঁজুন অথবা ঘরটি খালি রাখুন।'
                  : 'Payer TIN was not found in the sample list. Search again or leave this optional field blank.')
              : (language === 'bn'
                  ? 'পরিশোধকারীর নাম ও টিআইএন মিলছে না। আবার খুঁজে তথ্য নিশ্চিত করুন।'
                  : 'Payer name and TIN do not match. Search and confirm the payer again.'),
          'payerTin',
        );
        return;
      }
      const validationBlocked = /^(Choose a saved demo beneficiary|Choose a demo beneficiary|INVALID_BENEFICIARY|AUTHORIZATION_REQUIRED|PROFILE_CAPABILITY_REQUIRED|SUBMISSION_FAILED|Simulation payment details are incomplete)/.test(message);
      pendingConfirmationRetryable.current = !validationBlocked &&
        (message === 'SIMULATION_READBACK_PENDING' ||
          message === 'SIMULATION_SUBMISSION_PENDING' ||
          error instanceof TypeError);
      setPaymentValidationBlocked(validationBlocked);
      if (validationBlocked) pendingStoryRef.current = null;
      setErrorMessage(validationBlocked
        ? (language === 'bn'
            ? 'সিমুলেশন সংরক্ষণ করা যায়নি। করদাতার তথ্য ও পেমেন্টের বিবরণ যাচাই করে আবার চেষ্টা করুন।'
            : 'The simulation could not be saved. Review the taxpayer and payment details before retrying.')
        : (language === 'bn'
            ? 'সিমুলেশন সংরক্ষণের নিশ্চয়তা পাওয়া যায়নি। একই অনুরোধ আবার চেষ্টা করুন।'
            : 'Simulation confirmation is unavailable. Retry the same request.'));
      setPaymentPhase('failed');
    } finally {
      setIsProcessing(false);
    }
  };

  const confirmOtherTaxBatch = async () => {
    const batch = batchAttemptRef.current;
    const retryingOfficeQueue = batch?.phase === 'COMPLETE' &&
      batch.items.some(item => item.officeMirrorPending === true);
    if (!batch || (batch.phase !== 'READY' && !retryingOfficeQueue)) {
      setPaymentPhase('failed'); setIsProcessing(false); return;
    }
    try {
      if (!retryingOfficeQueue && signedInAccount && batch.items[0].payload.details.payerMode === 'OTHER') {
        const tins = batch.items.map(item => item.payload.details.taxpayerTin);
        if (tins.some(t => typeof t !== 'string') ||
          !(await areCurrentSavedBeneficiaries(tins as string[], currentOneTimeRecipient)))
          throw new Error('A selected beneficiary no longer belongs to the signed-in account.');
      }
      const completedBatch = await syncOtherTaxBatch(batch, persistSimulatedPayment, progress => {
        rememberBatch(progress);
        const receipts = confirmedBatchReceipts(progress);
        receipts.forEach(addPaymentReceipt);
        if (receipts[0]) setCreatedReceipt(receipts[0]);
      });
      const nextMirrorPending = completedBatch.items.some(item => item.officeMirrorPending === true);
      setLifecycleStages(previous => previous.includes('CREDITED') ? previous : [...previous, 'CREDITED']);
      setOfficeMirrorPending(nextMirrorPending);
      setPaymentValidationBlocked(false);
      setPaymentPhase('settled');
      setErrorMessage(nextMirrorPending
        ? (language === 'bn'
          ? 'অফিস সমন্বয় এখনো অপেক্ষমাণ। একই অনুরোধ দিয়ে আবার চেষ্টা করুন।'
          : 'Office synchronization is still pending. Retry the same request.')
        : '');
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      const validationBlocked = /^(Choose a saved demo beneficiary|A selected beneficiary|INVALID_BENEFICIARY|AUTHORIZATION_REQUIRED)/.test(message);
      setPaymentValidationBlocked(validationBlocked);
      setErrorMessage(validationBlocked
        ? (language === 'bn'
          ? 'নির্বাচিত করদাতা সংরক্ষিত তালিকায় নেই। তালিকাটি আবার লোড করে নির্বাচন করুন।'
          : 'Selected taxpayer is not in your saved list. Reload the list and select again.')
        : (language === 'bn'
          ? 'কিছু পেমেন্ট রেকর্ড অপেক্ষমাণ। একই অনুরোধ আবার চেষ্টা করুন।'
          : 'Some payment records are pending. Retry the same request.'));
      setPaymentPhase(retryingOfficeQueue ? 'settled' : 'failed');
    } finally {
      setIsProcessing(false);
    }
  };

  const runLifecycle = (sequence: LifecycleStage[], receipt: ChallanReceipt) => {
    lifecycleTimers.current.forEach(clearTimeout);
    lifecycleTimers.current = sequence.map((status, index) => setTimeout(() => {
      if (status !== 'CREDITED') setLifecycleStages(previous => [...previous, status]);
      if (index !== sequence.length - 1) return;
      if (status === 'FAILED') {
        setIsProcessing(false);
        setPaymentPhase('failed');
      } else if (status === 'ACS_REFERENCE_CREATED') {
        setIsProcessing(false);
        setPaymentPhase('pending-bank');
      } else if (status === 'CREDITED') {
        if (batchAttemptRef.current) void confirmOtherTaxBatch();
        else void confirmSimulatedPayment(receipt);
      }
    }, (index + 1) * 550));
  };

  const validateFinalPayerDetails = (): boolean => {
    if (!validatePaymentRemarks() || accountContactPending) return false;
    if (lockedAccountPreview && !signedInProfile) {
      setValidationError(language === 'bn' ? 'সংযুক্ত করদাতার তথ্য পাওয়া যায়নি।' : 'Linked taxpayer profile is unavailable.', 'tin');
      setStep(1);
      return false;
    }
    if (!/^01\d{9}$/.test(receiptPhone)) {
      setValidationError(language === 'bn'
        ? 'রসিদের জন্য ১১ সংখ্যার মোবাইল নম্বর দিন।'
        : 'Enter an 11-digit Bangladeshi mobile number for the receipt.', 'phone');
      return false;
    }
    if (forSelf === false && !signedInAccount && effectivePayerName.trim().length < 2) {
      setValidationError(copy.requiredPayer, 'payerName');
      return false;
    }
    if (!isOptionalReceiptEmailValid(effectiveReceiptEmail)) {
      setValidationError(language === 'bn' ? 'সঠিক ইমেইল ঠিকানা দিন অথবা খালি রাখুন।'
        : 'Enter a valid email address or leave it blank.', 'email');
      return false;
    }
    if (otherBatch && forSelf === false && !signedInAccount && walkInPayerTin &&
      (!(unifiedFlow ? /^\d{12,13}$/ : /^\d{12}$/).test(walkInPayerTin) || !confirmedWalkInPayer)) {
      setValidationError(language === 'bn'
        ? 'পরিশোধকারীর টিআইএন খুঁজে নিশ্চিত করুন, অথবা খালি রাখুন।'
        : 'Search and confirm the payer TIN, or leave it blank.', 'payerTin');
      return false;
    }
    clearValidationError();
    return true;
  };

  const handleExecutePayment = () => {
    if (selfLiabilityHasAdditionalRecipients) {
      setValidationError(language === 'bn'
        ? 'নিজের করদায়ের পেমেন্টে অন্য করদাতা যোগ করা যাবে না।'
        : 'My Tax Liability cannot include another taxpayer.', 'tin');
      setStep(1);
      return;
    }
    if (!unifiedFlow && !validatePaymentRemarks()) { setStep(2); return; }
    if (unifiedFlow && !validateFinalPayerDetails()) { setUnifiedCheckout(false); onCheckoutChange?.(false); return; }
    if (blockInvalidReturn()) { setUnifiedCheckout(false); onCheckoutChange?.(false); setStep(exclusiveReturnIssue === 'year' ? 2 : 1); return; }
    if (batchRecoveryError || isProcessing || !acknowledged || !paymentChannel || !paymentMethod ||
      !(otherBatch ? batchValid : amountsValid) || (initialReuse && !otherBatch && !OTHER_TAX_YEARS.some(year => year === assessmentYear)) ||
      !storyAmountSupported || storyAmountMinor === null) return;
    pendingMirrorRetryCount.current = 0;
    pendingConfirmationRetryable.current = false;
    setIsProcessing(true);
    setPaymentPhase('processing');
    setLifecycleStages([]);
    setShowReceiptDetails(false);
    setPaymentStorageWarning(false);
    clearValidationError();

    try {
      const attemptId = crypto.randomUUID();
      const now = new Date().toISOString().replace('T', ' ').substring(0, 19);
      const { receipt: newReceipt, payload, lineItems } = buildGuestPaymentDraftSubmission({
        attemptId, now, category, isWithholdingMode, otherBatch, unifiedFlow, forSelf,
        taxpayerTin, accountName, ownAccountTax, sampleTaxpayer, otherTaxpayerName, effectivePayerName,
        signedInAccount, signedInProfile, confirmedWalkInPayer, language, assessmentYear,
        receiptPhone, effectiveReceiptEmail, verifiedReference, paymentRemarks, taxZone, taxCircle,
        incomeTaxType, selectedHeads, headAmount, otherTaxLines, batchTaxpayers, totalAmount,
        storyAmountMinor, paymentChannel, paymentMethod, sourcePaymentId, sourceAllocationIds,
      });
      pendingStoryRef.current = { receipt: newReceipt, payload };
      if (otherBatch && !(paymentChannel === 'NOW' && simulateDecline)) {
        const request = prepareCombinedOtherTaxPayment(
          payload, newReceipt,
          otherTaxLines.map((line, index) => {
            const person = batchTaxpayers.find(candidate => candidate.id === line.taxpayerId)!;
            return {
              sourceId: line.id, taxpayerTin: person.tin, taxpayerName: person.name,
              assessmentYear: line.assessmentYear, amountMinor: Number(parseGuestMinorUnits(line.amount)),
              line: lineItems[index],
            };
          }),
          { unifiedV5: unifiedFlow },
        );
        const durable = saveCombinedOtherTaxRequest(request, paymentChannel === 'OTC' ? 'PENDING_BANK' : 'READY');
        setPaymentStorageWarning(!durable);
        pendingStoryRef.current = request;
        rememberBatch(null);
        setAttemptReceipt(request.receipt);
      } else {
        rememberBatch(null);
        setAttemptReceipt(newReceipt);
      }
      setStep(4);
      runLifecycle(paymentChannel === 'OTC' ? BANK_LIFECYCLE : simulateDecline ? [...ONLINE_LIFECYCLE.slice(0, 4), 'FAILED'] : ONLINE_LIFECYCLE, newReceipt);
    } catch (error) {
      pendingStoryRef.current = null;
      rememberBatch(null);
      setIsProcessing(false);
      setPaymentPhase('review');
      const detail = error instanceof Error ? error.message : '';
      setErrorMessage(detail === 'PAYMENT_DETAILS_TOO_LONG'
        ? (language === 'bn' ? 'পেমেন্টের তথ্য অনেক দীর্ঘ। নাম বা রেফারেন্স ছোট করে আবার চেষ্টা করুন।' : 'Payment details are too long. Shorten the name or reference and try again.')
        : /^(INVALID_COMBINED|DUPLICATE_COMBINED|COMBINED_TOTAL_MISMATCH|INVALID_BENEFICIARY)/.test(detail)
          ? (language === 'bn' ? 'উপকারভোগী, কর খাত, করবর্ষ ও পরিমাণ যাচাই করে আবার চেষ্টা করুন।' : 'Check each beneficiary, payment head, assessment year and amount before retrying.')
          : (language === 'bn' ? 'পেমেন্টের অনুরোধ শুরু করা যায়নি। বিস্তারিত যাচাই করে আবার চেষ্টা করুন।' : 'The payment request could not start. Review the details and retry.'));
    }
  };

  const simulateBankSettlement = () => {
    if (paymentPhase !== 'pending-bank' || !attemptReceipt || isProcessing) return;
    if (batchAttemptRef.current) {
      try {
        const ready: OtherTaxBatch = { ...batchAttemptRef.current, phase: 'READY' };
        saveOtherTaxBatch(ready);
        rememberBatch(ready);
      } catch {
        setErrorMessage(language === 'bn' ? 'অনুরোধ সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।' : 'The request could not be saved. Try again.');
        return;
      }
    }
    if (pendingStoryRef.current?.payload.details.combinedPayment === true) {
      try { setPaymentStorageWarning(!saveCombinedOtherTaxRequest(pendingStoryRef.current, 'READY')); }
      catch {
        setErrorMessage(language === 'bn' ? 'মূল পেমেন্ট অনুরোধ সংরক্ষণ করা যায়নি।' : 'Original payment request could not be saved.');
        return;
      }
    }
    setIsProcessing(true);
    setPaymentPhase('processing');
    runLifecycle(BANK_SETTLEMENT, attemptReceipt);
  };

  const openUnifiedCheckout = () => {
    if (!unifiedFlow || batchRecoveryError || isProcessing || !storyAmountSupported ||
      (otherBatch && !batchValid) ||
      (Boolean(initialReuse && !otherBatch) && !OTHER_TAX_YEARS.some(year => year === assessmentYear))) return;
    if (!validateFinalPayerDetails() || blockInvalidReturn()) return;
    clearValidationError();
    setUnifiedCheckout(true);
    onCheckoutChange?.(true);
  };
  const backToUnifiedPreview = () => {
    setUnifiedCheckout(false);
    onCheckoutChange?.(false);
  };

  useEffect(() => {
    if (!registerHeaderBack || (!unifiedFlow && step !== 4)) return;
    const back = () => {
      if (step === 4) {
        if (!showReceiptDetails) return;
        setShowReceiptDetails(false);
        return;
      }
      if (isProcessing) return;
      if (step === 1) { onBackToService?.(); return; }
      if (step === 2) { clearValidationError(); setStep(1); return; }
      if (unifiedCheckout) backToUnifiedPreview();
      else setStep(2);
    };
    registerHeaderBack(back);
    return () => registerHeaderBack(null);
  }, [unifiedFlow, registerHeaderBack, step, unifiedCheckout, isProcessing, showReceiptDetails, onBackToService, onCheckoutChange]);

  const retryPayment = () => {
    if (paymentPhase === 'failed' && batchAttemptRef.current?.phase === 'READY') {
      setIsProcessing(true); setPaymentPhase('processing'); void confirmOtherTaxBatch(); return;
    }
    if (paymentPhase === 'failed' && pendingStoryRef.current && !simulateDecline) {
      setIsProcessing(true); setPaymentPhase('processing'); void confirmSimulatedPayment(pendingStoryRef.current.receipt); return;
    }
    pendingStoryRef.current = null; pendingMirrorRetryCount.current = 0; pendingConfirmationRetryable.current = false;
    lifecycleTimers.current.forEach(clearTimeout); lifecycleTimers.current = [];
    setPaymentPhase('review'); setOfficeMirrorPending(false); setPaymentValidationBlocked(false);
    setLifecycleStages([]); setAttemptReceipt(null); setAcknowledged(false); setSimulateDecline(false);
    setPaymentChannel(null); setPaymentMethod(null); setMethodGroup(null); setShowReceiptDetails(false);
    backToUnifiedPreview(); setStep(3);
  };

  useEffect(() => {
    if (step !== 4 || isProcessing || simulateDecline || paymentValidationBlocked || batchAttempt ||
      !pendingStoryRef.current ||
      !((paymentPhase === 'settled' && officeMirrorPending) ||
        (paymentPhase === 'failed' && pendingConfirmationRetryable.current)) ||
      pendingMirrorRetryCount.current >= 3) return;
    const attempt = ++pendingMirrorRetryCount.current;
    const timer = setTimeout(() => {
      const pending = pendingStoryRef.current;
      if (!pending) return;
      setIsProcessing(true);
      void confirmSimulatedPayment(pending.receipt);
    }, attempt === 1 ? 2500 : attempt === 2 ? 5000 : 10000);
    return () => clearTimeout(timer);
  }, [step, paymentPhase, isProcessing, officeMirrorPending, simulateDecline, paymentValidationBlocked, batchAttempt]);

  const startAnotherBatch = () => {
    if (officeMirrorPending) return;
    try { clearOtherTaxBatch(); clearCombinedOtherTaxRequest(getStorySessionId()); } catch {
      setErrorMessage(language === 'bn' ? 'অনুরোধ সংরক্ষণ পরিষ্কার করা যায়নি।' : 'The saved request could not be cleared.');
      return;
    }
    rememberBatch(null);
    setPaymentStorageWarning(false);
    setCreatedReceipt(null); setAttemptReceipt(null); setPaymentPhase('review'); setLifecycleStages([]);
    setAcknowledged(false); setPaymentChannel(null); setPaymentMethod(null); setMethodGroup(null);
    setOtherTaxLines([]); setAdditionalTaxpayers([]); setConfirmedOtherTaxTins({}); setAuthorizedTaxpayerIds({});
    setSourcePaymentId(null); setSourceAllocationIds([]);
    setAuthorizedTaxpayerId(null); setTin(''); setOtherTaxpayerName('');
    setShowReceiptDetails(false); setSkipPostPaymentLogin(false); setErrorMessage(''); backToUnifiedPreview(); setStep(1);
  };

  if (step === 4) {
    return (
      <GuestPaymentStep4Result
        language={language}
        embedded={embedded}
        unifiedFlow={unifiedFlow}
        signedInAccount={signedInAccount}
        category={category}
        paymentPhase={paymentPhase}
        isProcessing={isProcessing}
        simulateDecline={simulateDecline}
        officeMirrorPending={officeMirrorPending}
        paymentValidationBlocked={paymentValidationBlocked}
        paymentStorageWarning={paymentStorageWarning}
        errorMessage={errorMessage}
        lifecycleStages={lifecycleStages}
        attemptReceipt={attemptReceipt}
        createdReceipt={createdReceipt}
        selectedWalkInReceipt={selectedWalkInReceipt}
        batchAttempt={batchAttempt}
        hasPendingStory={Boolean(pendingStoryRef.current)}
        hasPendingBatchAttempt={Boolean(batchAttemptRef.current)}
        totalAmount={totalAmount}
        showReceiptDetails={showReceiptDetails}
        skipPostPaymentLogin={skipPostPaymentLogin}
        authenticatedUserId={authenticatedUser?.id ?? null}
        previewAccountId={previewAccount?.id ?? null}
        signedInProfileTin={signedInProfile?.tin ?? null}
        modalFooterTarget={modalFooterTarget}
        anotherPaymentLabel={copy.anotherPayment}
        onSetShowReceiptDetails={setShowReceiptDetails}
        onSetSelectedWalkInReceipt={setSelectedWalkInReceipt}
        onSetCreatedReceipt={setCreatedReceipt}
        onSetSkipPostPaymentLogin={setSkipPostPaymentLogin}
        onWalkInSignIn={() => { setPaymentServiceChoiceOpen(false); navigate('taxpayer_login'); }}
        onStartPaymentReuse={startPaymentReuse}
        onApplyForCorrection={receipt => navigate('corrections', {
          originalReference: receipt.challanNo,
          applyForCorrection: Boolean(previewAccount),
        })}
        onSimulateBankSettlement={simulateBankSettlement}
        onRetryPayment={retryPayment}
        onRetryOfficeSync={() => {
          const batchOfficeRetry = batchAttemptRef.current?.phase === 'COMPLETE' &&
            batchAttemptRef.current.items.some(item => item.officeMirrorPending === true);
          if (batchOfficeRetry) { setIsProcessing(true); void confirmOtherTaxBatch(); return; }
          const pending = pendingStoryRef.current;
          if (pending) { setIsProcessing(true); void confirmSimulatedPayment(pending.receipt); }
        }}
        onStartAnotherBatch={startAnotherBatch}
      />
    );
  }

  const receiptEmailControl = (
    <GuestPaymentReceiptEmailField
      language={language}
      receiptEmail={receiptEmail}
      isInvalid={isFieldInvalid('email')}
      errorDescription={errorDescription('email')}
      fieldErrorNode={fieldError('email')}
      onEmailChange={value => { setReceiptEmail(value); if (isFieldInvalid('email')) clearValidationError(); }}
    />
  );

  const payerReceiptFields = (
    <GuestPaymentPayerFields
      language={language}
      ownAccountTax={ownAccountTax}
      isWithholdingMode={isWithholdingMode}
      signedInAccount={signedInAccount}
      forSelf={forSelf}
      otherBatch={otherBatch}
      unifiedFlow={unifiedFlow}
      signedInReceiptMobile={signedInProfile?.receiptMobile}
      signedInPayerName={signedInPayerName}
      payerNamePlaceholder={copy.payerNamePlaceholder}
      effectivePayerName={effectivePayerName}
      receiptPhone={receiptPhone}
      walkInPayerTin={walkInPayerTin}
      walkInPayerLookup={walkInPayerLookup}
      walkInPayerSearchedTin={walkInPayerSearchedTin}
      confirmedWalkInPayer={confirmedWalkInPayer}
      receiptEmailControl={receiptEmailControl}
      isFieldInvalid={isFieldInvalid}
      errorDescription={errorDescription}
      fieldError={fieldError}
      onPayerNameChange={setPayerName}
      onPhoneChange={setPhone}
      onWalkInPayerTinChange={value => {
        setWalkInPayerTin(value); setWalkInPayerLookup(null);
        setWalkInPayerSearchedTin(''); setWalkInPayerConfirmed(false); clearValidationError();
      }}
      onWalkInPayerClear={() => {
        setWalkInPayerTin(''); setWalkInPayerLookup(null);
        setWalkInPayerSearchedTin(''); setWalkInPayerConfirmed(false); clearValidationError();
      }}
      onWalkInPayerSearch={() => {
        setWalkInPayerSearchedTin(walkInPayerTin);
        setWalkInPayerLookup((unifiedFlow ? /^\d{12,13}$/ : /^\d{12}$/).test(walkInPayerTin)
          ? lookupSampleTaxpayer(walkInPayerTin) : null);
        setWalkInPayerConfirmed(false);
      }}
      onConfirmWalkInPayer={() => { setWalkInPayerConfirmed(true); clearValidationError(); }}
    />
  );

  const paymentRemarksControl = (
    <PaymentRemarksField
      id="guest-payment-remarks"
      validationId="guest-payment-remarks-limit"
      language={language}
      value={paymentRemarks}
      onChange={nextValue => {
        setPaymentRemarks(nextValue);
        if (isFieldInvalid('paymentRemarks')) clearValidationError();
      }}
      placeholder={copy.remarksPlaceholder}
      rows={unifiedFlow ? 4 : 3}
      variant={unifiedFlow ? 'unified' : 'card'}
      externalError={isFieldInvalid('paymentRemarks') ? errorMessage : null}
    />
  );

  const selectUnifiedTaxService = (next: 'TAX_WITH_RETURN' | 'OTHER_TAX_PAYMENT') => {
    setUnifiedReturnSelectionNotice('');
    if (next === category) return;
    if (next === 'TAX_WITH_RETURN') {
      if (batchTaxpayers.length !== 1) {
        setUnifiedReturnSelectionNotice(language === 'bn'
          ? 'রিটার্নসহ করের জন্য একজন করদাতা রাখুন। প্রথম ধাপে ফিরে অতিরিক্ত করদাতা সরান।'
          : 'Tax with Return is for one taxpayer. Go back to Taxpayer information and remove the additional taxpayer.');
        return;
      }
      if (otherTaxLines.length > 0) {
        setUnifiedOtherTaxParkedLines(otherTaxLines);
        setOtherTaxLines([]);
      }
      const type = entityTypeForTin(taxpayerTin);
      if (!type) {
        setUnifiedReturnSelectionNotice(language === 'bn'
          ? 'টিআইএন তথ্য থেকে করদাতার আয়করের ধরন যাচাই করুন।'
          : 'Verify the taxpayer income-tax type from their TIN profile first.');
        return;
      }
      setIncomeTaxType(type);
      setSelectedHeadIds([]);
      setCategory('TAX_WITH_RETURN');
    } else {
      setCategory('OTHER_TAX_PAYMENT');
      setSelectedHeadIds([]);
      if (unifiedOtherTaxParkedLines.length > 0) {
        setOtherTaxLines(unifiedOtherTaxParkedLines);
        setUnifiedOtherTaxParkedLines([]);
      }
    }
    setVerifiedReference(null);
    clearValidationError();
  };

  const unifiedServiceChoice = unifiedFlow ? (
    <section className="payment-unified-service-selection" aria-labelledby="unified-service-heading">
      <h3 id="unified-service-heading" className="tax-service-choice__entry-heading">
        {language === 'bn' ? 'কোন ধরনের কর পরিশোধ করতে চান?' : 'Which tax would you like to pay?'}
      </h3>
      <div className="tax-service-choice__grid tax-service-choice__tax-grid" role="group" aria-labelledby="unified-service-heading">
        {([
          { id: 'TAX_WITH_RETURN' as const, Icon: FileText, en: 'Tax with Return', bn: 'রিটার্নসহ কর', descriptionEn: 'Section 173', descriptionBn: 'ধারা ১৭৩' },
          { id: 'OTHER_TAX_PAYMENT' as const, Icon: CreditCard, en: 'Other Tax', bn: 'অন্যান্য কর', descriptionEn: 'Other tax payments.', descriptionBn: 'অন্যান্য কর পরিশোধ।' },
        ]).map(({ id, Icon, en, bn, descriptionEn, descriptionBn }) => (
          <button
            type="button"
            key={id}
            data-unified-tax-service={id}
            className="tax-service-choice__card"
            aria-pressed={category === id}
            onClick={() => selectUnifiedTaxService(id)}
          >
            <span className="tax-service-choice__icon"><Icon size={22} strokeWidth={1.9} aria-hidden="true" /></span>
            <span className="tax-service-choice__copy">
              <strong>{language === 'bn' ? bn : en}</strong>
              <span className="tax-service-choice__description">{language === 'bn' ? descriptionBn : descriptionEn}</span>
            </span>
            <span className="tax-service-choice__radio" aria-hidden="true"><span /></span>
          </button>
        ))}
      </div>
      {unifiedReturnSelectionNotice && (
        <p role="alert" className="payment-unified-service-selection__notice" data-testid="unified-return-eligibility">
          {unifiedReturnSelectionNotice}
          {batchTaxpayers.length !== 1 && (
            <button type="button" className="payment-unified-service-selection__edit" onClick={() => setStep(1)}>
              {language === 'bn' ? 'করদাতা সম্পাদনা করুন' : 'Edit taxpayers'}
            </button>
          )}
        </p>
      )}
    </section>
  ) : null;

  const legacySourceAmount = initialReuse?.formPayload.legacySourceAmount;

  return (
    <div lang={language === 'bn' ? 'bn' : 'en'} className={`${embedded ? 'payment-flow-embedded' : 'max-w-7xl mx-auto space-y-6 pb-12'} ${unifiedFlow ? 'payment-flow-embedded--unified' : ''} ${language === 'bn' ? 'font-bengali' : ''}`}>
      {sourcePaymentId && (
        <p role="status" data-testid="pay-again-reuse-notice" className="rounded-lg border border-taxpay-border bg-taxpay-light p-3 text-sm text-taxpay-dark">
          {language === 'bn' ? 'আগের পেমেন্ট থেকে তথ্য কপি করা হয়েছে: ' : 'Copied from previous payment: '}
          <strong className="break-all">{sourcePaymentId}</strong>.
          {' '}{language === 'bn' ? 'মূল পেমেন্ট অপরিবর্তিত। প্রতিটি করবর্ষ, পরিমাণ ও তথ্য যাচাই করুন।' : 'Original payment unchanged. Review every year, amount and taxpayer before submitting.'}
          {typeof legacySourceAmount === 'string' && (
            <span className="mt-2 block" data-testid="pay-again-legacy-note">
              {language === 'bn'
                ? 'পুরোনো রেকর্ডে পেমেন্ট খাতের আইডি ও করদাতার ধরন ছিল না। এগুলো নতুন করে নির্বাচন করুন। রেকর্ডকৃত পরিমাণ ৳' + legacySourceAmount + ' — খাত নির্বাচন করলে পরিমাণ প্রস্তাব করা হবে।'
                : 'This older record did not save the payment-head ID or income-tax classification. Choose them again. Original recorded amount: ৳' + legacySourceAmount + '. The amount is suggested after selecting a head.'}
            </span>
          )}
        </p>
      )}

      <div className={embedded ? 'payment-flow-embedded__content' : 'bg-white border border-slate-200 rounded-xl p-6 shadow-sm'}>
        {!embedded && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-taxpay-border pb-4 mb-4">
              <div>
                <span className="text-sm font-semibold uppercase tracking-wider text-taxpay-primary">
                  {isWithholdingMode ? copy.withholdingMode : copy.publicPortal}
                </span>
                <h1 className="text-2xl font-bold text-taxpay-dark">
                  {isWithholdingMode ? copy.sourceTaxTitle : copy.paymentTitle}
                </h1>
                <p className="text-sm text-taxpay-muted mt-0.5">{copy.intro}</p>
                <p className="mt-2 text-sm font-semibold text-taxpay-dark" aria-live="polite">
                  {copy.selectedPurpose}:{' '}
                  <span className="taxpay-service-value" data-payment-service={category}>
                    {language === 'bn' ? CATEGORY_LABELS[category]?.bn || copy.underReview : CATEGORY_LABELS[category]?.en || copy.underReview}
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span aria-live="polite" className="text-sm px-2.5 py-1 rounded-md font-semibold bg-taxpay-light text-taxpay-primary border border-taxpay-border">
                  {copy.stepOf(step)}
                </span>
              </div>
            </div>
            <ol aria-label={language === 'bn' ? 'পেমেন্ট ধাপ' : 'Payment steps'} className="list-none grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm font-semibold text-center mb-6">
              {copy.steps.map((stepLabel, index) => (
                <li key={stepLabel} aria-current={step === index + 1 ? 'step' : undefined} className={`min-h-11 p-2 rounded border ${step >= index + 1 ? 'bg-taxpay-primary text-white border-taxpay-primary' : 'bg-slate-50 text-slate-700 border-slate-200'}`}>
                  {index + 1}. {stepLabel}
                </li>
              ))}
            </ol>
          </>
        )}

        {(signedInAccount || unsignedGuestDrafts) && isPaymentDraftService(category) && step <= 3 && (
          <AccountPaymentDraftControls service={category} language={language} guardOnly={step === 3}
            allowGuest={unsignedGuestDrafts}
            snapshot={snapshotAccountDraft} restore={restoreAccountDraft}
            selectedDraft={selectedAccountDraft} onSelectedDraft={setSelectedAccountDraft}
            actionTarget={embedded ? draftFooterTarget : undefined} />
        )}

        {step === 1 && (unifiedAccountSelection ? (
          <UnifiedTaxpayerWorkspace
            language={language}
            primaryTin={taxpayerTin}
            primaryName={otherTaxpayerName}
            additional={additionalTaxpayers}
            confirmedTins={confirmedOtherTaxTins}
            allocations={otherTaxLines.length ? otherTaxLines : unifiedOtherTaxParkedLines}
            error={errorField === 'tin' || errorField === 'incomeTaxType' ? errorMessage : undefined}
            onAddPrimary={addAccountRecipient}
            onAddAdditional={p => addAccountRecipient(p.tin, p.name)}
            onRemove={id => replaceAccountRecipients(selectedAccountRecipients.filter(p => p.id !== id))}
            account={{
              own: signedInProfile ? { tin: signedInProfile.tin, name: signedInPayerName } : null,
              selected: selectedAccountRecipients,
              onToggleOwn: () => {
                if (!signedInProfile) return;
                replaceAccountRecipients(selectedAccountRecipients.some(p => p.tin === signedInProfile.tin)
                  ? selectedAccountRecipients.filter(p => p.tin !== signedInProfile.tin)
                  : [{ id: crypto.randomUUID(), tin: signedInProfile.tin, name: signedInPayerName }, ...selectedAccountRecipients]);
              },
              canAdd: canAddAccountRecipient,
              onAdd: addAccountRecipient,
              classification: entityTypeForTin,
              savedBeneficiaries: (
                <SavedBeneficiaryPicker
                  key={beneficiaryRefreshKey}
                  language={language}
                  allowMultiple
                  selectedTins={selectedAccountRecipients.filter(p => p.tin !== signedInProfile?.tin).map(p => p.tin)}
                  onAvailableTins={setAvailableSavedTins}
                  onManage={onManageBeneficiaries}
                  onChoose={people => {
                    if (!signedInProfile || !availableSavedTins) return;
                    const preserved = selectedAccountRecipients.filter(p => p.tin === signedInProfile.tin || !availableSavedTins.includes(p.tin));
                    const saved = people.filter(p => p.tin !== signedInProfile.tin && availableSavedTins.includes(p.tin))
                      .map(p => ({ ...p, id: selectedAccountRecipients.find(old => old.tin === p.tin)?.id ?? crypto.randomUUID() }));
                    const requested = [...preserved, ...saved];
                    const removed = selectedAccountRecipients.find(p => !requested.some(n => n.tin === p.tin) && [...otherTaxLines, ...unifiedOtherTaxParkedLines].some(l => l.taxpayerId === p.id));
                    if (removed) {
                      setValidationError(language === 'bn' ? 'নির্বাচিত খাতসহ করদাতা সরাতে ডান পাশের তালিকা ব্যবহার করুন।' : 'To remove a taxpayer with assigned payment heads, use the selected taxpayer list.', 'tin');
                      return;
                    }
                    replaceAccountRecipients(requested);
                  }}
                />
              ),
            }}
          />
        ) : unifiedFlow && !signedInAccount ? (
          <UnifiedTaxpayerWorkspace
            language={language}
            primaryTin={taxpayerTin}
            primaryName={otherTaxpayerName}
            additional={additionalTaxpayers}
            confirmedTins={confirmedOtherTaxTins}
            allocations={otherTaxLines.length ? otherTaxLines : unifiedOtherTaxParkedLines}
            error={errorField === 'tin' ? errorMessage : undefined}
            onAddPrimary={(newTin, newName) => {
              setTin(newTin); setOtherTaxpayerName(newName);
              setLastSearchedTin(newTin);
              setConfirmedOtherTaxTins(current => ({ ...current, primary: newTin }));
              if (category === 'TAX_WITH_RETURN') {
                setIncomeTaxType(resolveUnifiedIncomeTaxType(newTin, entityTypeForTin));
              }
              clearValidationError();
            }}
            onAddAdditional={person => {
              setAdditionalTaxpayers(current => [...current, person]);
              setConfirmedOtherTaxTins(current => ({ ...current, [person.id]: person.tin }));
              if (category === 'TAX_WITH_RETURN') {
                setCategory('OTHER_TAX_PAYMENT');
                if (unifiedOtherTaxParkedLines.length) {
                  setOtherTaxLines(unifiedOtherTaxParkedLines);
                  setUnifiedOtherTaxParkedLines([]);
                }
                setUnifiedReturnSelectionNotice(language === 'bn'
                  ? 'একাধিক করদাতার জন্য অন্যান্য কর নির্বাচন করা হয়েছে। রিটার্নসহ কর কেবল একজনের জন্য।'
                  : 'Other tax is selected for multiple taxpayers. Tax with Return is available for one taxpayer only.');
              }
              clearValidationError();
            }}
            onRemove={id => {
              if (id === 'primary') {
                const [promote, ...rest] = additionalTaxpayers;
                setTin(promote?.tin ?? '');
                setOtherTaxpayerName(promote?.name ?? '');
                setLastSearchedTin(promote?.tin ?? null);
                setAdditionalTaxpayers(rest);
                setConfirmedOtherTaxTins(current => {
                  const next = { ...current }; delete next.primary;
                  if (promote) { delete next[promote.id]; next.primary = promote.tin; }
                  return next;
                });
                setOtherTaxLines(current => current.filter(line => line.taxpayerId !== 'primary')
                  .map(line => line.taxpayerId === promote?.id ? { ...line, taxpayerId: 'primary' } : line));
                setUnifiedOtherTaxParkedLines(current => current.filter(line => line.taxpayerId !== 'primary')
                  .map(line => line.taxpayerId === promote?.id ? { ...line, taxpayerId: 'primary' } : line));
                if (category === 'TAX_WITH_RETURN') {
                  setIncomeTaxType(resolveUnifiedIncomeTaxType(promote?.tin, entityTypeForTin));
                }
              } else {
                setAdditionalTaxpayers(current => current.filter(person => person.id !== id));
                setConfirmedOtherTaxTins(current => { const next = { ...current }; delete next[id]; return next; });
                setOtherTaxLines(current => current.filter(line => line.taxpayerId !== id));
                setUnifiedOtherTaxParkedLines(current => current.filter(line => line.taxpayerId !== id));
              }
              setUnifiedReturnSelectionNotice('');
              clearValidationError();
            }}
          />
        ) : (
          <div className={`payment-form-layout${embedded ? ' payment-flow-embedded__identity' : ''}`}>
            <div className="payment-form-layout__sections">
              {(!embedded || initialForSelf === undefined) ? (
                <PaymentFormSection
                  number={1}
                  staticView={embedded}
                  title={language === 'bn' ? 'কার জন্য পরিশোধ করছেন?' : 'Who are you paying for?'}
                  description={language === 'bn' ? 'নিজের বা অন্যের হয়ে পরিশোধ নির্বাচন করুন' : 'Choose your relationship to the taxpayer'}
                >
                  <fieldset className="payment-form-radio-fieldset" aria-invalid={isFieldInvalid('payerChoice') || undefined}>
                    <legend className="sr-only">{language === 'bn' ? 'পরিশোধকারীর ধরন' : 'Payer relationship'}</legend>
                    <div className="payment-radio-card-grid">
                      {[
                        { value: true, en: isWithholdingMode ? 'I am the withholding agent' : 'My tax liability', bn: isWithholdingMode ? 'আমি উৎসে কর কর্তনকারী' : 'আমার করদায়' },
                        { value: false, en: isWithholdingMode ? 'Paying for the agent' : 'Facilitate another taxpayer’s payment', bn: isWithholdingMode ? 'এজেন্টের পক্ষে পরিশোধ' : 'অন্য করদাতার কর পরিশোধে সহায়তা করুন' },
                      ].map(choice => (
                        <PaymentRadioCard
                          key={String(choice.value)}
                          id={choice.value ? 'guest-payer-self' : 'guest-payer-other'}
                          name="guest-payer-relationship"
                          value={String(choice.value)}
                          checked={forSelf === choice.value}
                          onChange={() => {
                            clearReferenceSelection(); setOneTimeRecipient(null); setForSelf(choice.value);
                            setWalkInPayerTin(''); setWalkInPayerLookup(null); setWalkInPayerConfirmed(false);
                            setOneTimeTaxpayer(null); setOneTimeTinDraft(''); setOneTimeSearchedTin(null); setOneTimeLookupError('');
                            if (signedInAccount && !choice.value) { setTin(''); setOtherTaxpayerName(''); }
                            setAdditionalTaxpayers([]); setOtherTaxLines([]); setConfirmedOtherTaxTins({});
                            setAuthorizedTaxpayerIds({}); setAuthorizedTaxpayerId(null); clearValidationError();
                          }}
                          title={language === 'bn' ? choice.bn : choice.en}
                          invalid={isFieldInvalid('payerChoice')}
                          errorId={`${ERROR_ID}-payerChoice`}
                        />
                      ))}
                    </div>
                    {forSelf === null && <p className="payment-radio-card__empty">{language === 'bn' ? 'এগিয়ে যেতে একটি বিকল্প নির্বাচন করুন।' : 'No option selected. Choose one to continue.'}</p>}
                    {fieldError('payerChoice')}
                  </fieldset>
                </PaymentFormSection>
              ) : null}

              {forSelf !== null && !(unifiedFlow && otherBatch && !signedInAccount && forSelf === false) && (
                <PaymentFormSection
                  number={2}
                  staticView={embedded}
                  hideHeading={ownAccountTax}
                  title={simpleOwnOtherTax
                    ? (language === 'bn' ? 'করদাতার তথ্য' : 'Taxpayer information')
                    : signedInAccount && forSelf === false
                      ? (language === 'bn' ? 'উপকারভোগী নির্বাচন' : 'Choose beneficiaries')
                      : ownAccountTax
                        ? (language === 'bn' ? 'অ্যাকাউন্টের তথ্য' : 'Account details')
                        : otherBatch
                          ? (language === 'bn' ? 'পরিশোধকারীর তথ্য' : 'Payer details')
                          : (language === 'bn' ? 'করদাতার পরিচয়' : 'Taxpayer identification')}
                  description={simpleOwnOtherTax
                    ? ''
                    : signedInAccount && forSelf === false
                      ? (language === 'bn' ? 'সংরক্ষিত তালিকা থেকে উপকারভোগী নির্বাচন করুন' : 'Select beneficiaries from your saved lists')
                      : ownAccountTax
                        ? (language === 'bn' ? 'অ্যাকাউন্ট থেকে আপনার করদাতার তথ্য দেখানো হচ্ছে' : 'Your taxpayer information is filled from your signed-in account')
                        : otherBatch ? '' : (language === 'bn' ? 'করদাতার টিআইএন' : 'Taxpayer TIN')}
                >
                  {signedInBeneficiarySelection && (
                    <SavedBeneficiaryPicker
                      key={beneficiaryRefreshKey}
                      language={language}
                      allowMultiple={otherBatch}
                      selectedTins={(otherBatch ? batchTaxpayers : batchTaxpayers.slice(0, 1)).map(person => person.tin).filter(Boolean)}
                      onAvailableTins={setAvailableSavedTins}
                      allowOneTimeFallback={Boolean(paymentOwnerId)}
                      fallbackSelection={activeOneTimeRecipient ? { tin: activeOneTimeRecipient.tin, name: language === 'bn' ? activeOneTimeRecipient.nameBn : activeOneTimeRecipient.nameEn } : null}
                      onFallbackClear={() => {
                        if (oneTimeTaxpayer) setOtherTaxLines(lines => lines.filter(line => line.taxpayerId !== oneTimeTaxpayer.id));
                        if (primaryOneTimeRecipient) {
                          setOtherTaxLines(lines => lines.filter(line => line.taxpayerId !== 'primary'));
                          setTin(''); setOtherTaxpayerName('');
                        }
                        setOneTimeTaxpayer(null); setOneTimeRecipient(null);
                        setOneTimeTinDraft(''); setOneTimeSearchedTin(null); setOneTimeLookupError('');
                      }}
                      onFallbackSelect={person => {
                        const ownerId = paymentOwnerId;
                        const match = lookupSampleTaxpayer(person.tin);
                        if (!ownerId || !signedInBeneficiarySelection || !availableSavedTins ||
                          availableSavedTins.includes(person.tin) || person.tin === signedInProfile?.tin ||
                          !match || (match.nameEn !== person.name && match.nameBn !== person.name)) return;
                        const savedPrimary = Boolean(taxpayerTin && availableSavedTins.includes(taxpayerTin));
                        if (oneTimeTaxpayer) setOtherTaxLines(lines => lines.filter(line => line.taxpayerId !== oneTimeTaxpayer.id));
                        setOneTimeRecipient({ ownerId, tin: match.tin, nameEn: match.nameEn, nameBn: match.nameBn });
                        if (otherBatch && savedPrimary) {
                          setOneTimeTaxpayer({ id: crypto.randomUUID(), tin: match.tin, name: match.nameEn });
                        } else {
                          setTin(match.tin); setOtherTaxpayerName(match.nameEn);
                          setOneTimeTaxpayer(null); setAdditionalTaxpayers([]);
                          setOtherTaxLines([]); setSelectedHeadIds([]); setAmountInputs({});
                        }
                        setOneTimeTinDraft(''); setOneTimeSearchedTin(null); setOneTimeLookupError('');
                      }}
                      onChoose={selected => {
                        clearReferenceSelection();
                        const unique = selected.filter((person, index) =>
                          selected.findIndex(candidate => candidate.tin === person.tin) === index)
                          .filter(person => Boolean(availableSavedTins?.includes(person.tin)));
                        const first = unique[0];
                        const priorPrimaryTin = taxpayerTin;
                        if (primaryOneTimeRecipient && first?.tin !== primaryOneTimeRecipient.tin) setOneTimeRecipient(null);
                        if (oneTimeTaxpayer && unique.some(person => person.tin === oneTimeTaxpayer.tin)) {
                          setOneTimeLookupError(language === 'bn'
                            ? 'এই টিআইএনটি সংরক্ষিত তালিকায় আছে। পেমেন্টে সংরক্ষিত উপকারভোগী নির্বাচন করুন।'
                            : 'This TIN is already saved. Select its saved beneficiary entry for this payment.');
                          return;
                        }
                        const additional = otherBatch ? unique.slice(1).map(person => {
                          const previous = additionalTaxpayers.find(candidate => candidate.tin === person.tin);
                          return { ...person, id: previous?.id ?? crypto.randomUUID() };
                        }) : [];
                        setTin(first?.tin ?? '');
                        setOtherTaxpayerName(first?.name ?? '');
                        setAdditionalTaxpayers(additional);
                        setOtherTaxLines(lines => lines.filter(line => line.taxpayerId === 'primary'
                          ? Boolean(first && first.tin === priorPrimaryTin)
                          : additional.some(person => person.id === line.taxpayerId) ||
                            Boolean(oneTimeTaxpayer && line.taxpayerId === oneTimeTaxpayer.id)));
                        setOneTimeLookupError('');
                        setAuthorizedTaxpayerId(null);
                        setAuthorizedTaxpayerIds({});
                        clearValidationError();
                      }}
                    />
                  )}

                  {signedInBeneficiarySelection && otherBatch && !primaryOneTimeRecipient && (
                    <GuestPaymentOneTimeTaxpayer
                      language={language}
                      oneTimeTaxpayer={oneTimeTaxpayer}
                      oneTimeTinDraft={oneTimeTinDraft}
                      oneTimeSearchMatch={oneTimeSearchMatch}
                      oneTimeLookupError={oneTimeLookupError}
                      availableSavedTins={availableSavedTins}
                      savedBatchTaxpayers={savedBatchTaxpayers}
                      paymentOwnerId={paymentOwnerId}
                      beneficiaryChecking={beneficiaryChecking}
                      onRemoveOneTimeTaxpayer={taxpayerId => {
                        setOtherTaxLines(lines => lines.filter(line => line.taxpayerId !== taxpayerId));
                        setOneTimeTaxpayer(null); setOneTimeRecipient(null);
                        setOneTimeTinDraft(''); setOneTimeSearchedTin(null); setOneTimeLookupError('');
                      }}
                      onTinDraftChange={value => { setOneTimeTinDraft(value); setOneTimeSearchedTin(null); setOneTimeLookupError(''); }}
                      onSearch={() => {
                        setOneTimeSearchedTin(oneTimeTinDraft);
                        const match = lookupSampleTaxpayer(oneTimeTinDraft);
                        if (!match || match.tin !== oneTimeTinDraft) {
                          setOneTimeLookupError(language === 'bn' ? 'টিআইএন তথ্য পাওয়া যায়নি।' : 'TIN information not found.');
                        } else if (availableSavedTins?.includes(oneTimeTinDraft) || savedBatchTaxpayers.some(person => person.tin === oneTimeTinDraft)) {
                          setOneTimeLookupError(language === 'bn'
                            ? 'এই টিআইএনটি ইতিমধ্যে নির্বাচিত বা সংরক্ষিত। পেমেন্টের জন্য সংরক্ষিত উপকারভোগী নির্বাচন করুন।'
                            : 'This TIN is already selected or saved. Select the saved beneficiary entry for this payment.');
                        } else {
                          setOneTimeLookupError('');
                        }
                      }}
                      onClear={() => { setOneTimeTinDraft(''); setOneTimeSearchedTin(null); setOneTimeLookupError(''); }}
                      onAddMatchedTaxpayer={match => {
                        if (!availableSavedTins || availableSavedTins.includes(oneTimeTinDraft) ||
                          savedBatchTaxpayers.some(person => person.tin === oneTimeTinDraft)) {
                          setOneTimeLookupError(language === 'bn'
                            ? 'এই টিআইএনটি ইতিমধ্যে নির্বাচিত বা সংরক্ষিত। পেমেন্টের জন্য সংরক্ষিত উপকারভোগী নির্বাচন করুন।'
                            : 'This TIN is already selected or saved. Select the saved beneficiary entry for this payment.');
                          return;
                        }
                        setOneTimeTaxpayer({ id: crypto.randomUUID(), tin: match.tin, name: match.nameEn });
                        if (paymentOwnerId) setOneTimeRecipient({ ownerId: paymentOwnerId, tin: match.tin, nameEn: match.nameEn, nameBn: match.nameBn });
                        setOneTimeTinDraft(''); setOneTimeSearchedTin(null); setOneTimeLookupError('');
                      }}
                    />
                  )}

                  {signedInBeneficiarySelection && isFieldInvalid('tin') && (
                    <p className="text-sm text-red-700" role="alert">{errorMessage}</p>
                  )}
                  {selfLiabilityHasAdditionalRecipients && (
                    <p role="alert" data-testid="self-liability-extra-taxpayer-warning" className="mb-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                      {language === 'bn'
                        ? 'এই সংরক্ষিত পেমেন্টে অন্য করদাতার তথ্য আছে। তথ্য না হারিয়ে এগোতে ফিরে গিয়ে অন্য করদাতার কর পরিশোধ নির্বাচন করুন।'
                        : 'This saved payment contains other taxpayers. Go back and choose Facilitate another taxpayer’s payment to keep their allocations.'}
                    </p>
                  )}
                  {simpleOwnOtherTax && renderOtherTaxTaxpayerList(true)}

                  <div className="payment-identity__fields">
                    {ownAccountTax && <SignedInTaxpayerCard profile={ownProfile} language={language} id="signed-in-account-taxpayer-card" />}
                    {!ownAccountTax && !signedInAccount && (!otherBatch || ownAccountTax) && (
                      <TaxpayerTinLookup
                        directDigitEdit
                        language={language}
                        className="payment-identity__tin"
                        card
                        tinId="guest-tin"
                        nameId="guest-taxpayer-name"
                        tin={taxpayerTin}
                        hideNameField={tinLookupState !== 'missing'}
                        name={sampleTaxpayer ? (language === 'bn' ? sampleTaxpayer.nameBn : sampleTaxpayer.nameEn) : ownAccountTax ? accountName : ''}
                        tinLabel={isWithholdingMode ? (language === 'bn' ? 'উইথহোল্ডিং এজেন্টের টিআইএন' : 'Withholding agent’s TIN') : undefined}
                        maxTinLength={ownAccountTax || allowSyntheticDemoTin ? 13 : 12}
                        tinPlaceholder={allowSyntheticDemoTin ? (language === 'bn' ? '১২ বা ১৩ সংখ্যার টিআইএন' : '12- or 13-digit TIN') : language === 'bn' ? '১২ সংখ্যার টিআইএন লিখুন' : 'Enter the 12-digit TIN'}
                        readonlyTin={ownAccountTax}
                        canSearch={/^\d{12,13}$/.test(taxpayerTin)}
                        invalidTin={isFieldInvalid('tin')}
                        tinDescribedBy={errorDescription('tin')}
                        onTinChange={value => {
                          clearReferenceSelection(); setLastSearchedTin(null); setOtherTaxpayerName(''); setAuthorizedTaxpayerId(null);
                          setAuthorizedTaxpayerIds(current => Object.fromEntries(Object.entries(current).filter(([knownTin]) => additionalTaxpayers.some(person => person.tin === knownTin))));
                          setTin(value);
                        }}
                        onClear={() => {
                          clearReferenceSelection(); setLastSearchedTin(null); setOtherTaxpayerName(''); setAuthorizedTaxpayerId(null);
                          setAuthorizedTaxpayerIds(current => Object.fromEntries(Object.entries(current).filter(([knownTin]) => additionalTaxpayers.some(person => person.tin === knownTin))));
                          setTin('');
                        }}
                        onSearch={searchTin}
                        error={fieldError('tin')}
                        status={taxpayerLookupResult}
                      />
                    )}
                    {!unifiedFlow && payerReceiptFields}
                  </div>
                  {!unifiedFlow && ownAccountTax && !isWithholdingMode && receiptEmailControl}
                </PaymentFormSection>
              )}

              {otherBatch && !ownAccountTax && !signedInAccount && !simpleOwnOtherTax && (
                <PaymentFormSection number={3} staticView={embedded} title={language === 'bn' ? 'করদাতারা' : 'Taxpayers'}>
                  {renderOtherTaxTaxpayerList(false)}
                </PaymentFormSection>
              )}

              {unifiedFlow && otherBatch && batchTaxpayers.some(person => person.tin) && (
                <section className="payment-form-section payment-form-section--static" aria-label={language === 'bn' ? 'করদাতার আয়করের ধরন' : 'Taxpayer income tax types'}>
                  <div className="payment-form-section__body">
                    <h3 className="text-sm font-semibold text-taxpay-dark mb-2">{language === 'bn' ? 'আয়করের ধরন' : 'Income tax type'}</h3>
                    <div className="space-y-3">
                      {batchTaxpayers.filter(person => person.tin).map((person, index) => (
                        <div key={person.id} className="rounded-lg border border-taxpay-border p-3">
                          <div className="block text-sm font-medium text-taxpay-dark">
                            {person.name || (language === 'bn' ? `করদাতা ${index + 1}` : `Taxpayer ${index + 1}`)}
                            <span className="block text-sm font-normal text-taxpay-muted">
                              {entityTypeForTin(person.tin) ? incomeTaxEntityTypeLabel(entityTypeForTin(person.tin)!, language) : (language === 'bn' ? 'যাচাই হয়নি' : 'Unverified')}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                    {isFieldInvalid('incomeTaxType') && fieldError('incomeTaxType')}
                  </div>
                </section>
              )}

              {!embedded && (
                <div className="flex justify-end pt-3">
                  <button
                    onClick={handleStep1Next}
                    className="min-h-11 w-full sm:w-auto justify-center px-5 py-2.5 bg-taxpay-primary hover:bg-taxpay-dark text-white font-bold rounded-lg text-sm sm:text-sm flex items-center gap-2 cursor-pointer shadow-sm"
                  >
                    <span>{copy.continueHead}</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
            {inlinePaymentCalculation}
          </div>
        ))}

        {step === 2 && (otherBatch ? (
          <OtherTaxBatchComposer
            language={language}
            taxpayers={batchTaxpayers}
            summary={inlinePaymentCalculation}
            serviceSelection={undefined}
            unifiedV3={unifiedFlow}
            allowMixedReturn={unifiedFlow}
            showFrequentCategories={withAccount && signedInAccount}
            maskTaxpayerTin={unifiedFlow}
            remarks={unifiedFlow ? undefined : paymentRemarksControl}
            lines={otherTaxLines}
            suggestionTaxpayerIds={ownAccountTax ? { primary: demoConsentActor } : undefined}
            preserveSourcePaymentAmounts={Boolean(sourcePaymentId)}
            focusRequest={summaryJump}
            originalFacilitation={!unifiedFlow && forSelf === false}
            onFocusLine={!unifiedFlow && forSelf === false ? setActiveCalculationLineId : undefined}
            onChange={next => {
              setOtherTaxLines(next);
              if (isFieldInvalid('headId')) {
                const sum = otherTaxAllocationTotal(next);
                const unique = new Set(next.map(line => `${line.taxpayerId}:${line.headId}:${line.assessmentYear}`)).size === next.length;
                const allValid = unique && next.length > 0 && sum !== null && sum > 0 &&
                  next.every(line => (isOtherTaxHeadEligible(line.headId) || (unifiedFlow && line.headId === RETURN_HEAD_ID)) &&
                    OTHER_TAX_YEARS.some(year => year === line.assessmentYear) &&
                    batchTaxpayers.some(person => person.id === line.taxpayerId));
                if (allValid) clearValidationError();
              }
            }}
            error={isFieldInvalid('headId') ? errorMessage : undefined}
          />
        ) : (
          <GuestPaymentHeadAndAmountStep
            language={language}
            embedded={embedded}
            unifiedFlow={unifiedFlow}
            isWithholdingMode={isWithholdingMode}
            category={category}
            categoryLabel={commonCopy.category}
            showIncomeTaxTypeSelector={!isWithholdingMode && (!unifiedFlow || (Boolean(initialDraft) && category === 'TAX_WITH_RETURN' && !entityTypeForTin(taxpayerTin)))}
            incomeTaxType={incomeTaxType}
            verifiedReference={verifiedReference}
            categoryHeads={categoryHeads}
            availableHeads={availableHeads}
            selectedHeadIds={selectedHeadIds}
            selectedHeads={selectedHeads}
            headSearchDraft={headSearchDraft}
            assessmentYear={assessmentYear}
            amountRowColumns={amountRowColumns}
            suggestedAmount={suggestedAmount}
            errorHeadId={errorHeadId}
            unifiedServiceChoice={unifiedServiceChoice}
            remarksControl={paymentRemarksControl}
            inlinePaymentCalculation={inlinePaymentCalculation}
            standaloneDraftAction={
              <>
                {backendConfigured && !signedInAccount && (
                  <button
                    type="button"
                    onClick={() => navigate('secure_workspace', { draftCategory: category })}
                    className="min-h-11 px-4 py-2 border border-taxpay-primary text-taxpay-primary rounded-lg text-sm sm:text-sm font-semibold focus-visible:outline focus-visible:outline-2"
                  >
                    {copy.draft}
                  </button>
                )}
              </>
            }
            searchHeadPlaceholder={copy.searchHead}
            blockedLabel={copy.blocked}
            noteLabel={copy.note}
            backLabel={commonCopy.btnBack}
            continueReviewLabel={copy.continueReview}
            assessmentYearLabel={commonCopy.assessmentYear}
            amountRawForHead={amountRawForHead}
            isFieldInvalid={isFieldInvalid}
            errorDescription={errorDescription}
            fieldError={fieldError}
            onSelectIncomeTaxType={type => { setIncomeTaxType(type); clearValidationError(); }}
            onSelectCategory={newCat => {
              setCategory(newCat);
              if (newCat !== 'OTHER_TAX_PAYMENT' && oneTimeTaxpayer) {
                setOtherTaxLines(lines => lines.filter(line => line.taxpayerId !== oneTimeTaxpayer.id));
                setOneTimeTaxpayer(null); setOneTimeRecipient(null);
                setOneTimeTinDraft(''); setOneTimeSearchedTin(null); setOneTimeLookupError('');
              }
              setSelectedHeadIds([]); setVerifiedReference(null); setNoticeReference('');
              setAmountInputs({}); setHeadSearch(''); setHeadSearchDraft('');
            }}
            onHeadSearchDraftChange={setHeadSearchDraft}
            onApplyHeadSearch={() => setHeadSearch(headSearchDraft.trim())}
            onToggleHeadId={headId => setSelectedHeadIds(previous =>
              verifiedReference ? [headId] : previous.includes(headId) ? previous.filter(id => id !== headId) : [...previous, headId])}
            onAssessmentYearChange={nextYear => {
              setAssessmentYear(nextYear);
              if (isFieldInvalid('assessmentYear')) clearValidationError();
              if (suggestionUserId === 'user1') setAmountInputs({});
            }}
            onAmountInputChange={(headId, nextVal) => {
              setAmountInputs(previous => ({ ...previous, [headId]: nextVal }));
              if (errorHeadId === headId) clearValidationError();
            }}
            onBackToStep1={() => setStep(1)}
            onContinueStep2={handleStep2Next}
          />
        ))}

        {step === 3 && (
          <GuestPaymentReviewAndCheckout
            language={language}
            embedded={embedded}
            unifiedFlow={unifiedFlow}
            unifiedCheckout={unifiedCheckout}
            category={category}
            otherBatch={otherBatch}
            forSelf={forSelf}
            lockedAccountPreview={lockedAccountPreview}
            ownAccountTax={ownAccountTax}
            isWithholdingMode={isWithholdingMode}
            signedInPayerName={signedInPayerName}
            signedInProfile={signedInProfile}
            accountEmail={accountEmail}
            restoredPaymentEmail={restoredPaymentEmail}
            accountContactPending={accountContactPending}
            batchTaxpayers={batchTaxpayers}
            otherTaxpayerName={otherTaxpayerName}
            otherTaxLines={otherTaxLines}
            selectedHeads={selectedHeads}
            assessmentYear={assessmentYear}
            totalAmount={totalAmount}
            storyAmountSupported={storyAmountSupported}
            batchValid={batchValid}
            hasInitialReuse={Boolean(initialReuse)}
            batchRecoveryError={batchRecoveryError}
            isProcessing={isProcessing}
            errorField={errorField}
            errorMessage={errorMessage}
            paymentRemarks={paymentRemarks}
            remarksLabel={copy.remarks}
            zoneLabel={copy.zone}
            circleLabel={copy.circle}
            rangeLabel={copy.range}
            backLabel={commonCopy.btnBack}
            paymentChannel={paymentChannel}
            methodGroup={methodGroup}
            paymentMethod={paymentMethod}
            acknowledged={acknowledged}
            simulateDecline={simulateDecline}
            payerReceiptFields={payerReceiptFields}
            receiptEmailControl={receiptEmailControl}
            remarksControl={paymentRemarksControl}
            inlinePaymentCalculation={inlinePaymentCalculation}
            emailFieldError={lockedAccountPreview ? fieldError('email') : null}
            headAmount={headAmount}
            onEditStep1={() => setStep(1)}
            onEditStep2={() => setStep(2)}
            onBackToUnifiedPreview={backToUnifiedPreview}
            onOpenUnifiedCheckout={openUnifiedCheckout}
            onExecutePayment={handleExecutePayment}
            onChannelChange={(channel, method) => { setPaymentChannel(channel); setPaymentMethod(method); setMethodGroup(null); setAcknowledged(false); }}
            onGroupChange={group => { setMethodGroup(group); setPaymentMethod(null); setAcknowledged(false); }}
            onMethodChange={method => { setPaymentMethod(method); setAcknowledged(false); }}
            onAcknowledgedChange={setAcknowledged}
            onSimulateDeclineChange={setSimulateDecline}
          />
        )}
      </div>

      {embedded && modalFooterTarget && createPortal(
        <div className="payment-flow-embedded__footer-actions">
          {mobilePaymentFooter && (unifiedFlow ? step === 2 : step <= 3) && (
            <details key={step} className="payment-flow-embedded__mobile-summary" data-testid="mobile-payment-calculation">
              <summary className="payment-flow-embedded__mobile-summary-toggle" data-testid="mobile-payment-calculation-toggle">
                <span className="payment-flow-embedded__mobile-summary-heading">
                  <ReceiptText size={18} aria-hidden="true" />
                  {language === 'bn' ? 'পেমেন্টের হিসাব' : 'Payment calculation'}
                </span>
                <strong className="payment-flow-embedded__mobile-summary-total">
                  {mobileSummaryTotal === null ? '—' : formatCurrency(mobileSummaryTotal, language)}
                </strong>
                <ChevronDown size={18} className="payment-flow-embedded__mobile-summary-chevron" aria-hidden="true" />
              </summary>
              <div className="payment-flow-embedded__mobile-summary-details" data-testid="mobile-payment-calculation-details">
                {paymentCalculation}
              </div>
            </details>
          )}
          {step === 1 ? (
            <>
              {!unifiedFlow && (
                <button type="button" className="tax-service-choice__cancel" onClick={onBackToService}>
                  <ArrowLeft size={17} aria-hidden="true" />{commonCopy.btnBack}
                </button>
              )}
              {(signedInAccount || unsignedGuestDrafts) && isPaymentDraftService(category) && (
                <div className="payment-flow-embedded__draft-actions" ref={setDraftFooterTarget} />
              )}
              <button
                type="button"
                className="tax-service-choice__continue"
                aria-label={unifiedFlow ? (language === 'bn' ? 'পেমেন্ট খাতে এগিয়ে যান' : 'Continue to payment head') : (language === 'bn' ? 'খাত ও পরিমাণে এগিয়ে যান' : 'Continue to purpose & amount')}
                onClick={handleStep1Next}
                disabled={!canContinueStep1}
              >
                <span className="payment-flow-embedded__action-long">
                  {unifiedFlow ? (language === 'bn' ? 'পেমেন্ট খাতে এগিয়ে যান' : 'Continue to payment head') : (language === 'bn' ? 'খাত ও পরিমাণে এগিয়ে যান' : 'Continue to purpose & amount')}
                </span>
                <span className="payment-flow-embedded__action-short" aria-hidden="true">{language === 'bn' ? 'পরিমাণ' : 'Amount'}</span>
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </>
          ) : step === 2 ? (
            <>
              {!unifiedFlow && (
                <button type="button" className="tax-service-choice__cancel" onClick={() => { clearValidationError(); setStep(1); }}>
                  <ArrowLeft size={17} aria-hidden="true" />{commonCopy.btnBack}
                </button>
              )}
              {(signedInAccount || unsignedGuestDrafts) && isPaymentDraftService(category) && (
                <div className="payment-flow-embedded__draft-actions" ref={setDraftFooterTarget} />
              )}
              <button
                type="button"
                className="tax-service-choice__continue"
                aria-label={unifiedFlow ? (language === 'bn' ? 'চূড়ান্ত পর্যালোচনায় যান' : 'Continue to final preview') : (language === 'bn' ? 'পেমেন্ট চ্যানেলে এগিয়ে যান' : 'Continue to payment channel')}
                onClick={handleStep2Next}
                disabled={!initialReuse && otherBatch && (!batchValid || !storyAmountSupported)}
              >
                <span className="payment-flow-embedded__action-long">
                  {unifiedFlow ? (language === 'bn' ? 'চূড়ান্ত পর্যালোচনায় যান' : 'Continue to final preview') : (language === 'bn' ? 'পেমেন্ট চ্যানেলে এগিয়ে যান' : 'Continue to payment channel')}
                </span>
                <span className="payment-flow-embedded__action-short" aria-hidden="true">
                  {unifiedFlow ? (language === 'bn' ? 'পর্যালোচনা' : 'Preview') : (language === 'bn' ? 'চ্যানেল' : 'Channel')}
                </span>
                <ArrowRight size={18} aria-hidden="true" />
              </button>
            </>
          ) : step === 3 ? (
            <>
              {!unifiedFlow && (
                <button type="button" className="tax-service-choice__cancel" onClick={() => setStep(2)} disabled={isProcessing}>
                  <ArrowLeft size={17} aria-hidden="true" />{commonCopy.btnBack}
                </button>
              )}
              <button
                type="button"
                className="tax-service-choice__continue"
                onClick={unifiedFlow && !unifiedCheckout ? openUnifiedCheckout : handleExecutePayment}
                disabled={
                  accountContactPending || batchRecoveryError || isProcessing || !storyAmountSupported || (otherBatch && !batchValid) ||
                  (Boolean(initialReuse && !otherBatch) && !OTHER_TAX_YEARS.some(year => year === assessmentYear)) ||
                  ((!unifiedFlow || unifiedCheckout) && (!paymentChannel || !paymentMethod || !acknowledged))
                }
                aria-busy={isProcessing}
              >
                {unifiedFlow && !unifiedCheckout ? (
                  <>{language === 'bn' ? 'পেমেন্ট করুন' : 'Make payment'} <ArrowRight size={18} aria-hidden="true" /></>
                ) : (
                  <>
                    {paymentChannel === 'OTC' ? <FileText size={18} aria-hidden="true" /> : <CreditCard size={18} aria-hidden="true" />}
                    {paymentChannel === 'OTC'
                      ? (language === 'bn' ? 'পেমেন্ট-স্লিপ নিন' : 'Get payment slip')
                      : unifiedFlow
                        ? (language === 'bn' ? 'পরিশোধ নিশ্চিত করুন' : 'Confirm payment')
                        : (language === 'bn' ? `${formatCurrency(totalAmount, language)} পরিশোধ করুন` : `Pay ${formatCurrency(totalAmount, language)}`)}
                  </>
                )}
              </button>
            </>
          ) : null}
        </div>,
        modalFooterTarget,
      )}
    </div>
  );
};
