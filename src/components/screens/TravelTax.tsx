import React, { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, ArrowRight, Building2, FileText, Pencil } from 'lucide-react';
import '../../styles/taxpay-service-choice.css';
import '../../styles/taxpay-payment-form.css';
import { TaxPayUnifiedTable } from '../ui/TaxPayDataTable';
import { PaymentReviewTotal, PaymentReviewDetails, PaymentPayerDetails } from '../ui/UnifiedPaymentStages';
import { getStorySessionId, persistSimulatedPayment, type StoryPaymentAcknowledgement } from '../../services/simulatedPaymentStory';
import { type PendingTravelPayment } from '../../services/travelPendingPayment';
import { getConfirmedReceipt } from '../../services/confirmedPaymentCertificate';
import { matchesConfirmedTravelTaxReceipt } from '../../services/travelTaxReceiptReadback';
import { useTaxState } from '../../services/taxState';
import { useAccountIdentity } from '../../services/accountIdentity';
import { reuseRecordedPayment, type PaymentReuse } from '../../services/paymentReuse';
import { activePreviewSession } from '../../services/previewAccountSession';
import { AccountPaymentDraftControls } from '../ui/AccountPaymentDraftControls';
import { deletePaymentFormDraft, type PaymentDraftActor, type PaymentFormDraft } from '../../services/accountPaymentFormDrafts';
import { TRAVEL_TAX_RATES } from '../../data/mockData';
import {
  TRAVEL_TAX_YEAR,
  makeTravelPassenger,
  travelPartyTotal,
  travelTaxRateEvidence,
  validateTravelParty,
  assessTravelPassenger,
  type TravelMode,
  type TravelPassenger,
  type TravellerNationality,
} from '../../data/travelTax2026';
import { TravelCurrency } from '../ui/TravelCurrency';
import { amountInTakaWords } from '../../services/amountInWords';
import type { ChallanReceipt } from '../../types/tax';
import { ReceiptView } from '../common/ReceiptView';
import { type PaymentMethodGroup } from '../ui/PaymentMethodSelector';
import { PaymentJourneyFooter } from '../ui/PaymentJourneyFooter';
import { TaxPayModalFooterTarget } from '../ui/TaxPayModal';
import {
  buildTravelPaymentReceipt,
  findInvalidPassengerIds,
  getPassengerIdentityIssue,
  maskPassport,
  readPendingTravelPayment,
  scrollPassengerActionIntoView,
  translateTravel,
  validateTravelDetailsInput,
  validateTravelPassengersProblem,
  type PassengerIdentityIssue,
} from './travel-tax/helpers';
import { TravelTaxPassengerWorkspace } from './travel-tax/TravelTaxPassengerWorkspace';
import { TravelTaxTripDetailsStep } from './travel-tax/TravelTaxTripDetailsStep';
import {
  TravelTaxBankSlipResult,
  TravelTaxCheckoutStep,
  TravelTaxEmbeddedResult,
  TravelTaxRecoveringPayment,
  TravelTaxZeroTaxResult,
} from './travel-tax/TravelTaxCheckoutAndResult';
import { TravelTaxMobileSummaryDetails, TravelTaxSummarySidebar } from './travel-tax/TravelTaxSummarySidebar';

interface TravelTaxProps {
  embedded?: boolean;
  /** Previously verified account-owned draft selected at Pay Tax entry. */
  initialDraft?: PaymentFormDraft;
  initialReuse?: PaymentReuse;
  fourStepJourney?: boolean;
  onBackToService?: () => void;
  onStageChange?: (stage: 1 | 2 | 3 | 4) => void;
  registerHeaderBack?: (action: (() => void) | null) => void;
  onCheckoutChange?: (checkout: boolean) => void;
  onResultViewChange?: (view: 'result' | 'receipt' | 'certificate') => void;
}

/**
 * Four progressive stages in the existing TaxPay modal.
 * This is a UX/reference-data preview, not a real passport verification or
 * government A-Challan integration. An API owner can replace those boundaries.
 */
export const TravelTax: React.FC<TravelTaxProps> = ({
  embedded = false,
  initialDraft,
  initialReuse,
  onBackToService,
  onStageChange,
  registerHeaderBack,
  onCheckoutChange,
  onResultViewChange,
}) => {
  const { language, navigate, addPaymentReceipt, previewAccount, startPaymentReuse, setPaymentServiceChoiceOpen } = useTaxState();
  const { user: authenticatedUser } = useAccountIdentity();
  // Walk-in payments must never expose account-owned draft controls, even
  // when the production guest-capability API is available.
  const canSaveDraft = Boolean(authenticatedUser || previewAccount);
  const modalFooterTarget = useContext(TaxPayModalFooterTarget);
  const bn = language === 'bn';
  const tr = (en: string, bangla: string) => translateTravel(language, en, bangla);

  const [step, setStep] = useState<0 | 1 | 2 | 3>(0);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [mode, setMode] = useState<TravelMode>('LAND');
  const [port, setPort] = useState('');
  const [waterPort, setWaterPort] = useState('');
  const [destination, setDestination] = useState('');
  const [travelDate, setTravelDate] = useState('');
  const [passengers, setPassengers] = useState<TravelPassenger[]>([makeTravelPassenger('first', 'BD')]);
  const [phone, setPhone] = useState('');
  const [error, setError] = useState('');
  const errorFocusRevision = useRef(0);
  const [editingPassengerId, setEditingPassengerId] = useState<string | null>('first');
  const [confirmedPassengerIds, setConfirmedPassengerIds] = useState<string[]>([]);
  const [editBackup, setEditBackup] = useState<{ passenger: TravelPassenger; wasConfirmed: boolean } | null>(null);
  const [receiptReviewOpen, setReceiptReviewOpen] = useState(false);
  const [resultDocument, setResultDocument] = useState<'result' | 'receipt' | 'certificate'>('result');
  useEffect(() => { onResultViewChange?.(resultDocument); }, [resultDocument, onResultViewChange]);
  const [skipPostPaymentLogin, setSkipPostPaymentLogin] = useState(false);
  const [passengerIssue, setPassengerIssue] = useState<PassengerIdentityIssue | null>(null);
  const [passportSuggestionsFor, setPassportSuggestionsFor] = useState<string | null>(null);
  const [paymentChannel, setPaymentChannel] = useState<'NOW' | 'OTC' | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<ChallanReceipt['paymentMethod'] | null>(null);
  const [methodGroup, setMethodGroup] = useState<PaymentMethodGroup | null>(null);
  const [simulateDecline, setSimulateDecline] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [bankSlipPending, setBankSlipPending] = useState(false);
  const [officeSyncStatus, setOfficeSyncStatus] = useState<StoryPaymentAcknowledgement['officeSyncStatus'] | null>(null);
  const [zeroTaxReviewFinished, setZeroTaxReviewFinished] = useState(false);
  const [createdReceipt, setCreatedReceipt] = useState<ChallanReceipt | null>(null);
  const [sourcePaymentId, setSourcePaymentId] = useState<string | null>(null);
  const [selectedAccountDraft, setSelectedAccountDraft] = useState<PaymentFormDraft | null>(null);
  const [draftFooterTarget, setDraftFooterTarget] = useState<HTMLDivElement | null>(null);

  const storySessionId = getStorySessionId();
  const pendingPaymentKey = 'taxpay-travel-payment:' + storySessionId + ':' +
    (authenticatedUser?.id ?? previewAccount?.id ?? 'walk-in');
  const [recoveringPayment, setRecoveringPayment] = useState<PendingTravelPayment | null>(null);
  const pendingPayment = useRef<PendingTravelPayment | null>(null);

  useEffect(() => {
    const saved = readPendingTravelPayment(pendingPaymentKey, storySessionId);
    pendingPayment.current = saved;
    setRecoveringPayment(saved);
  }, [pendingPaymentKey, storySessionId]);
  const [paymentNonce, setPaymentNonce] = useState(() => crypto.randomUUID());

  // Travel passports require reconfirmation on resume. Never persist plaintext
  // passport values under a public preview or unsigned guest capability.
  const snapshotTravelDraft = (): Record<string, unknown> => ({
    schemaVersion: 1, step: Math.min(step, 2), mode, port, waterPort,
    destination, travelDate, phone, sourcePaymentId,
    passengers: previewAccount
      ? passengers.map(person => ({ ...person, passport: '', identitySource: person.nationality === 'BD' ? 'PENDING' : 'MANUAL' }))
      : passengers,
  });

  const restoreTravelDraft = (saved: Record<string, unknown>) => {
    if (saved.schemaVersion !== 1 || !Array.isArray(saved.passengers))
      throw new Error('Saved travel form could not be verified.');
    const restored = saved.passengers.filter((person): person is TravelPassenger =>
      Boolean(person && typeof person.id === 'string' && typeof person.name === 'string' &&
      typeof person.passport === 'string' && typeof person.birthDate === 'string' &&
      (person.nationality === 'BD' || person.nationality === 'FOREIGN')),
    );
    if (!restored.length || restored.length !== saved.passengers.length)
      throw new Error('Saved passenger information was incomplete.');
    setEditBackup(null);
    setMode(saved.mode === 'WATER' ? 'WATER' : 'LAND');
    setPort(typeof saved.port === 'string' ? saved.port : '');
    setWaterPort(typeof saved.waterPort === 'string' ? saved.waterPort : '');
    setDestination(typeof saved.destination === 'string' ? saved.destination : '');
    setTravelDate(typeof saved.travelDate === 'string' ? saved.travelDate : '');
    setPhone(typeof saved.phone === 'string' ? saved.phone : '');
    setSourcePaymentId(typeof saved.sourcePaymentId === 'string' && saved.sourcePaymentId.length
      ? saved.sourcePaymentId : null);
    setPassengers(restored.map(person => ({
      ...person, identitySource: person.nationality === 'BD' ? 'PENDING' : 'MANUAL',
    })));
    setConfirmedPassengerIds([]); setEditingPassengerId(restored[0].id);
    setPassportSuggestionsFor(null); setPassengerIssue(null);
    setPaymentChannel(null); setMethodGroup(null); setPaymentMethod(null);
    setAcknowledged(false); setSimulateDecline(false); setCreatedReceipt(null);
    setBankSlipPending(false); setOfficeSyncStatus(null); setZeroTaxReviewFinished(false);
    setReceiptReviewOpen(false); setResultDocument('result'); setProcessing(false);
    pendingPayment.current = null; setPaymentNonce(crypto.randomUUID()); setError(''); setStep(0);
  };

  useEffect(() => {
    if (!initialDraft) return;
    try {
      if (initialDraft.service !== 'TRAVEL_TAX') throw new Error('Saved travel payment service does not match.');
      restoreTravelDraft(initialDraft.form_payload);
      setSelectedAccountDraft(initialDraft);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Saved travel form could not be restored.');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialDraft?.id]);

  useEffect(() => {
    if (!initialReuse) return;
    const verifiedOwner = authenticatedUser?.id === initialReuse.ownerUid;
    const previewOwner = !authenticatedUser && previewAccount?.id === initialReuse.ownerUid &&
      activePreviewSession()?.profileId === initialReuse.ownerUid;
    if (initialReuse.service !== 'TRAVEL_TAX' || (!verifiedOwner && !previewOwner)) {
      setError('Account changed. Reopen your payment history before using Pay Again.');
      return;
    }
    try { restoreTravelDraft({ ...initialReuse.formPayload, sourcePaymentId: initialReuse.sourcePaymentId }); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Previous travel payment could not be copied.'); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialReuse?.sourcePaymentId, authenticatedUser?.id]);

  useEffect(() => {
    if (!selectedAccountDraft || !createdReceipt || bankSlipPending) return;
    const actor: PaymentDraftActor | null = authenticatedUser
      ? { kind: 'authenticated', userId: authenticatedUser.id }
      : previewAccount ? { kind: 'preview', profileId: previewAccount.id }
      : null;
    if (!actor) return;
    let active = true;
    void deletePaymentFormDraft(actor, selectedAccountDraft).then(() => {
      if (active) setSelectedAccountDraft(null);
    }).catch(() => { /* preserve a recoverable draft if SQL cleanup fails */ });
    return () => { active = false; };
  }, [createdReceipt?.id, bankSlipPending, selectedAccountDraft?.id, authenticatedUser?.id, previewAccount?.id]);

  useEffect(() => { onStageChange?.((step + 1) as 1 | 2 | 3 | 4); }, [step, onStageChange]);

  useEffect(() => {
    if (!createdReceipt || bankSlipPending) return;
    const modalBody = document.querySelector<HTMLElement>('.taxpay-modal__body');
    if (modalBody) {
      modalBody.scrollTop = 0;
    } else {
      document.querySelector<HTMLElement>('.travel-flow__main')?.scrollTo({ top: 0 });
      window.scrollTo({ top: 0 });
    }
  }, [createdReceipt, bankSlipPending, resultDocument]);

  const selectedRouteIdx = mode === 'LAND' ? 4 : 5;
  const route = TRAVEL_TAX_RATES[selectedRouteIdx];
  const unitRate = route.amount;
  const assessments = passengers.map(passenger => ({ passenger, assessment: assessTravelPassenger(passenger, unitRate, travelDate) }));
  const selectedPort = mode === 'WATER' ? waterPort.trim() : port;
  const invalidPassengerIds = findInvalidPassengerIds(passengers);
  const validAssessments = assessments.filter(({ passenger, assessment }) =>
    assessment !== null && !invalidPassengerIds.has(passenger.id));
  const provisionalAmount = validAssessments.reduce((sum, item) => sum + (item.assessment?.amount ?? 0), 0);
  const allCalculated = !!travelDate && !!selectedPort && !!destination.trim() &&
    invalidPassengerIds.size === 0 && assessments.every(item => item.assessment !== null) &&
    validateTravelParty(passengers, travelDate) === null;
  const totalAmount = allCalculated ? travelPartyTotal(passengers, unitRate, travelDate) : provisionalAmount;
  const amountWords = allCalculated ? amountInTakaWords(totalAmount, language) : '';
  const receiptMobileComplete = /^01\d{9}$/.test(phone);
  const canSubmit = allCalculated && totalAmount > 0 && receiptMobileComplete && !processing && !!paymentMethod && !!paymentChannel && acknowledged;

  const showError = (message: string) => {
    const revision = ++errorFocusRevision.current;
    setError(message);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (revision !== errorFocusRevision.current) return;
      const alert = document.getElementById('travel-tax-error');
      alert?.scrollIntoView({ block: 'nearest' });
      alert?.focus();
    }));
  };

  const changePassenger = (id: string, patch: Partial<TravelPassenger>) => {
    errorFocusRevision.current += 1;
    setPassengerIssue(previous => previous?.id === id ? null : previous);
    setConfirmedPassengerIds(existing => existing.filter(confirmedId => confirmedId !== id));
    setPassengers(existing => existing.map(item => item.id === id ? { ...item, ...patch } : item));
    setError('');
    setAcknowledged(false);
  };

  const beginPassengerEdit = (person: TravelPassenger) => {
    if (editBackup && editBackup.passenger.id !== person.id) {
      setPassengers(existing => existing.map(item =>
        item.id === editBackup.passenger.id ? editBackup.passenger : item));
      if (editBackup.wasConfirmed) setConfirmedPassengerIds(ids =>
        [...new Set([...ids, editBackup.passenger.id])]);
    }
    setEditBackup({ passenger: { ...person }, wasConfirmed: confirmedPassengerIds.includes(person.id) });
    setConfirmedPassengerIds(ids => ids.filter(id => id !== person.id));
    setEditingPassengerId(person.id); setPassengerIssue(null); setError('');
    setAcknowledged(false);
    scrollPassengerActionIntoView(person.id, '.travel-flow__edit', false);
  };

  const cancelPassengerEdit = () => {
    if (!editBackup) return;
    const { passenger, wasConfirmed } = editBackup;
    setPassengers(existing => existing.map(item => item.id === passenger.id ? passenger : item));
    setConfirmedPassengerIds(ids => wasConfirmed ? [...new Set([...ids, passenger.id])] :
      ids.filter(id => id !== passenger.id));
    setEditingPassengerId(null); setEditBackup(null); setPassengerIssue(null);
    setError(''); setAcknowledged(false);
  };

  const removeTravelPassenger = (person: TravelPassenger) => {
    setPassengers(existing => existing.filter(item => item.id !== person.id));
    setConfirmedPassengerIds(ids => ids.filter(id => id !== person.id));
    if (editingPassengerId === person.id) setEditingPassengerId(null);
    if (editBackup?.passenger.id === person.id) setEditBackup(null);
    setPassportSuggestionsFor(null); setPassengerIssue(null);
    setError(''); setAcknowledged(false);
  };

  const changePassengerType = (id: string, nationality: TravellerNationality) => {
    setPassportSuggestionsFor(null);
    changePassenger(id, {
      nationality, passport: '', name: '', birthDate: '',
      country: nationality === 'BD' ? 'Bangladesh' : '',
      identitySource: nationality === 'BD' ? 'PENDING' : 'MANUAL', medicalPortReferral: false,
    });
  };

  const stepTo = (next: 0 | 1 | 2 | 3) => {
    setError('');
    if (next !== 2) setCheckoutOpen(false);
    if (next !== 3) setZeroTaxReviewFinished(false);
    if (createdReceipt) setReceiptReviewOpen(next === 2);
    setStep(next);
    document.querySelector<HTMLElement>('.travel-flow__main')?.scrollTo({ top: 0 });
  };

  useEffect(() => { onCheckoutChange?.(checkoutOpen); }, [checkoutOpen, onCheckoutChange]);

  useLayoutEffect(() => {
    if (embedded && step === 2) {
      document.querySelector<HTMLElement>('.taxpay-modal[data-public-service="travel"] .taxpay-modal__body')?.scrollTo({ top: 0 });
    }
  }, [embedded, step, checkoutOpen]);

  useEffect(() => {
    if (!registerHeaderBack) return;
    const back = () => {
      if (createdReceipt) {
        if (!bankSlipPending && !receiptReviewOpen && resultDocument !== 'result') {
          setResultDocument('result'); return;
        }
        stepTo(receiptReviewOpen ? 3 : 2);
        return;
      }
      if (checkoutOpen) { setCheckoutOpen(false); return; }
      if (step > 0) stepTo((step - 1) as 0 | 1 | 2 | 3);
      else onBackToService?.();
    };
    registerHeaderBack(back);
    return () => registerHeaderBack(null);
  }, [registerHeaderBack, createdReceipt, receiptReviewOpen, checkoutOpen, step, onBackToService, resultDocument, bankSlipPending]);

  const validateTravelDetails = () => validateTravelDetailsInput(language, selectedPort, destination, travelDate);
  const firstIdentityIssue = (): PassengerIdentityIssue | null => {
    for (const item of passengers) {
      const issue = getPassengerIdentityIssue(language, passengers, item.id);
      if (issue) return issue;
    }
    return null;
  };

  const pendingConfirmationId = editingPassengerId ??
    passengers.find(item => !confirmedPassengerIds.includes(item.id))?.id ?? null;
  const canShowAddPassenger = passengers.some(item => item.id === pendingConfirmationId &&
    (item.nationality === 'BD'
      ? item.identitySource === 'PASSPORT_SAMPLE'
      : !!(item.passport.trim() || item.name.trim() || item.birthDate.trim() || item.country.trim())));
  const allPassengersComplete = passengers.length > 0 && firstIdentityIssue() === null &&
    passengers.every(item => confirmedPassengerIds.includes(item.id));
  const canContinueToTravel = allPassengersComplete;

  const reportIdentityIssue = (issue: PassengerIdentityIssue) => {
    setEditingPassengerId(issue.id); setPassengerIssue(issue);
    showError(issue.message);
    const focusId = 'travel-' + (issue.field ?? 'passport') + '-' + issue.id;
    requestAnimationFrame(() => requestAnimationFrame(() =>
      document.getElementById(focusId)?.focus()));
  };

  const validatePassengers = () => validateTravelPassengersProblem(language, passengers, travelDate);
  const validateReceiptContact = () => receiptMobileComplete ? null :
    tr('Enter a valid 11-digit receipt mobile number.', 'রসিদের জন্য ১১ সংখ্যার বৈধ মোবাইল নম্বর দিন।');

  const continueStep = () => {
    if (step === 0) {
      const issue = firstIdentityIssue();
      if (issue) { reportIdentityIssue(issue); return; }
      if (!allPassengersComplete) {
        showError(tr('Confirm each checked passenger with Add passenger first.', 'প্রতিটি যাচাইকৃত যাত্রী যোগ করুন বোতামে নিশ্চিত করুন।'));
        return;
      }
      setEditingPassengerId(null); stepTo(1); return;
    }
    const problem = validateTravelDetails() ?? validatePassengers();
    if (problem) { showError(problem); return; }
    stepTo(2);
  };

  const reset = () => {
    setStep(0); setCheckoutOpen(false); setMode('LAND'); setPort(''); setWaterPort('');
    setDestination(''); setTravelDate(''); setEditingPassengerId('first'); setPassengerIssue(null); setPassportSuggestionsFor(null);
    setPassengers([makeTravelPassenger('first', 'BD')]); setConfirmedPassengerIds([]);
    setEditBackup(null);
    setReceiptReviewOpen(false); setResultDocument('result'); setPhone(''); setError('');
    setPaymentChannel(null); setPaymentMethod(null); setMethodGroup(null);
    setSimulateDecline(false); setAcknowledged(false); setBankSlipPending(false);
    setZeroTaxReviewFinished(false); setCreatedReceipt(null); setOfficeSyncStatus(null);
    setProcessing(false); pendingPayment.current = null; setPaymentNonce(crypto.randomUUID());
  };

  const paymentReceipt = (pendingBank: boolean): ChallanReceipt =>
    buildTravelPaymentReceipt({
      paymentNonce, passengers, phone, mode, selectedPort, destination, travelDate,
      unitRate, totalAmount, paymentMethod, pendingBank,
    });

  const persistPreview = async (receipt: ChallanReceipt) => {
    let stored = receipt;
    let nextOfficeSyncStatus: StoryPaymentAcknowledgement['officeSyncStatus'] | null = null;
    if (import.meta.env.VITE_SUPABASE_DISABLED !== 'true') {
      pendingPayment.current ??= {
        idempotencyKey: paymentNonce,
        sessionId: storySessionId,
        service: 'TRAVEL_TAX',
        amountMinor: Math.round(totalAmount * 100),
        details: {
          ...(sourcePaymentId ? { sourcePaymentId } : {}),
          payerName: passengers[0].name.trim(),
          assessmentYear: TRAVEL_TAX_YEAR,
          paymentMethod, paymentChannel,
          receiptReference: receipt.tokenNumber, receiptMobile: phone,
          travelMode: mode, departurePort: selectedPort,
          destination: destination.trim(), travelDate,
          economicCode: receipt.travelDetails?.economicCode ?? '',
          travelRateEvidence: travelTaxRateEvidence(mode, unitRate),
          passengers: receipt.travelDetails?.passengers,
          lines: receipt.items, receiptSnapshot: receipt,
        },
      };
      const request = pendingPayment.current;
      try { sessionStorage.setItem(pendingPaymentKey, JSON.stringify(request)); } catch { /* noop */ }
      const ack = await persistSimulatedPayment(request);
      const recorded = await getConfirmedReceipt(ack.id);
      if (!matchesConfirmedTravelTaxReceipt(request.details.receiptSnapshot, recorded, ack.id)) {
        throw new Error('Travel Tax receipt does not match the saved Taxpayer payment');
      }
      stored = recorded;
      nextOfficeSyncStatus = ack.officeSyncStatus ?? (ack.mirrored ? 'SYNCED' : null);
      if (nextOfficeSyncStatus !== 'PENDING') {
        try { sessionStorage.removeItem(pendingPaymentKey); } catch { /* noop */ }
      }
    }
    setRecoveringPayment(null);
    addPaymentReceipt(stored);
    setResultDocument('result');
    setCreatedReceipt(stored);
    setOfficeSyncStatus(nextOfficeSyncStatus);
    if (nextOfficeSyncStatus !== 'PENDING') {
      pendingPayment.current = null; setPaymentNonce(crypto.randomUUID());
    }
    setBankSlipPending(false);
    stepTo(3);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (step !== 2 || !checkoutOpen || processing) return;
    const problem = pendingPayment.current ? null : validateTravelDetails() ?? validatePassengers() ?? validateReceiptContact();
    if (problem) { showError(problem); return; }
    if (!pendingPayment.current && (!paymentMethod || !paymentChannel || !acknowledged)) {
      setError(tr('Choose a payment method and confirm the details.', 'পেমেন্ট পদ্ধতি বেছে নিয়ে তথ্য নিশ্চিত করুন।'));
      return;
    }
    if (!pendingPayment.current && totalAmount <= 0) {
      setError(tr('No tax is payable for this passenger group.', 'এই যাত্রীদের জন্য কর প্রদেয় নেই।'));
      return;
    }
    setError(''); setProcessing(true);
    try {
      if (pendingPayment.current) {
        await persistPreview(pendingPayment.current.details.receiptSnapshot);
      } else if (paymentChannel === 'NOW' && simulateDecline) {
        setError(tr('Payment preview declined. Try again.', 'পেমেন্ট পরীক্ষাটি প্রত্যাখ্যাত হয়েছে। আবার চেষ্টা করুন।'));
      } else if (paymentChannel === 'OTC') {
        setCreatedReceipt(paymentReceipt(true));
        setBankSlipPending(true);
        stepTo(3);
      } else {
        await persistPreview(paymentReceipt(false));
      }
    } catch {
      setError(tr('Simulated payment could not be recorded. Retry with the same details.', 'নমুনা পেমেন্ট রেকর্ড করা যায়নি। একই তথ্য দিয়ে আবার চেষ্টা করুন।'));
    } finally { setProcessing(false); }
  };

  const settleBankSlip = async () => {
    if (!bankSlipPending || !createdReceipt || processing) return;
    setProcessing(true);
    try {
      await persistPreview({ ...createdReceipt, treasuryStatus: 'GATEWAY_SUCCESS', completedAt: new Date().toISOString() });
    } catch {
      setError(tr('Simulated bank settlement could not be recorded. Retry.', 'নমুনা ব্যাংক নিষ্পত্তি রেকর্ড হয়নি। আবার চেষ্টা করুন।'));
    } finally { setProcessing(false); }
  };

  const retryOfficeSync = async () => {
    const original = pendingPayment.current;
    if (processing || officeSyncStatus !== 'PENDING' || !original) return;
    setProcessing(true); setError('');
    try {
      await persistPreview(original.details.receiptSnapshot);
    } catch {
      setError(tr('Office synchronization is still unavailable. Retry the same payment record.',
        'অফিস সমন্বয় এখনো সম্ভব হয়নি। একই পেমেন্ট রেকর্ড দিয়ে আবার চেষ্টা করুন।'));
    } finally { setProcessing(false); }
  };

  const officeStatusNotice = (officeSyncStatus === 'PENDING' || officeSyncStatus === 'DISABLED') && (
    <div data-testid="travel-office-sync-status">
      <p role="status">{officeSyncStatus === 'PENDING'
        ? tr('Payment record saved — Office sync pending.', 'পেমেন্ট রেকর্ড সংরক্ষিত — অফিস সমন্বয় অপেক্ষমাণ।')
        : tr('Payment record saved — Office synchronization is disabled.', 'পেমেন্ট রেকর্ড সংরক্ষিত — অফিস সমন্বয় বন্ধ আছে।')}</p>
      {officeSyncStatus === 'PENDING' && <button type="button" className="payment-lifecycle__secondary"
        onClick={retryOfficeSync} disabled={processing || !pendingPayment.current}>
        {processing ? tr('Processing…', 'প্রক্রিয়াধীন…') : tr('Retry Office sync', 'অফিস সমন্বয় আবার চেষ্টা করুন')}
      </button>}
      {error && <p role="alert">{error}</p>}
    </div>
  );

  const confirmCheckedPassenger = (item: TravelPassenger) => {
    const issue = getPassengerIdentityIssue(language, passengers, item.id);
    if (issue) { reportIdentityIssue(issue); return; }
    setConfirmedPassengerIds(ids => [...new Set([...ids, item.id])]);
    setEditingPassengerId(null); setEditBackup(null); setPassengerIssue(null); setPassportSuggestionsFor(null);
  };

  if (recoveringPayment) {
    return (
      <TravelTaxRecoveringPayment
        language={language}
        recoveringPayment={recoveringPayment}
        processing={processing}
        error={error}
        modalFooterTarget={modalFooterTarget}
        onRecover={async () => {
          if (processing) return;
          setProcessing(true); setError('');
          try {
            pendingPayment.current = recoveringPayment;
            await persistPreview(recoveringPayment.details.receiptSnapshot);
          } catch {
            setError(tr('Payment confirmation is still unavailable. Retry again.', 'পেমেন্ট নিশ্চিতকরণ পাওয়া যায়নি। আবার চেষ্টা করুন।'));
          } finally { setProcessing(false); }
        }}
      />
    );
  }

  const pendingPassenger = passengers.find(p => p.id === editingPassengerId) ??
    passengers.find(p => !confirmedPassengerIds.includes(p.id)) ?? null;
  const beginNewPassenger = (nationality: TravellerNationality = 'BD', passport = '') => {
    if (pendingPassenger) { setEditingPassengerId(pendingPassenger.id); return; }
    const id = crypto.randomUUID();
    setPassengers(items => [...items, { ...makeTravelPassenger(id, nationality), passport }]);
    setEditingPassengerId(id); setPassengerIssue(null); setError(''); setAcknowledged(false);
    requestAnimationFrame(() => document.getElementById('travel-passport-' + id)?.focus());
  };

  const primaryAction = zeroTaxReviewFinished ? (
    <button type="button" className="travel-flow__primary" onClick={reset}>
      {tr('Start another travel review', 'আরেকটি ভ্রমণ পর্যালোচনা শুরু করুন')}<ArrowRight size={17} aria-hidden="true" />
    </button>
  ) : createdReceipt && bankSlipPending ? (
    <button type="button" className="travel-flow__primary" onClick={settleBankSlip} disabled={processing}>
      <Building2 size={17} aria-hidden="true" />
      {tr('Confirm sample bank settlement', 'নমুনা ব্যাংক নিষ্পত্তি নিশ্চিত করুন')}
    </button>
  ) : createdReceipt && receiptReviewOpen ? (
    <button type="button" className="travel-flow__primary" onClick={() => { setResultDocument('certificate'); stepTo(3); }}>
      {tr('View payment certificate', 'পেমেন্ট সনদ দেখুন')}<ArrowRight size={17} aria-hidden="true" />
    </button>
  ) : createdReceipt ? null : step === 2 && !checkoutOpen ? (
    <button
      type="button"
      className="travel-flow__primary"
      disabled={!allCalculated}
      data-testid={allCalculated && totalAmount === 0 ? 'travel-zero-tax-finish' : undefined}
      onClick={() => {
        const zeroPayable = totalAmount === 0;
        const problem = validateTravelDetails() ?? validatePassengers() ?? (zeroPayable ? null : validateReceiptContact());
        if (problem) {
          showError(problem);
          if (!zeroPayable && !receiptMobileComplete)
            requestAnimationFrame(() => document.getElementById('travel-mobile')?.focus());
          return;
        }
        if (zeroPayable) { setZeroTaxReviewFinished(true); stepTo(3); return; }
        setCheckoutOpen(true);
      }}
    >
      {allCalculated && totalAmount === 0
        ? tr('Finish no-tax review', 'করবিহীন পর্যালোচনা শেষ করুন')
        : tr('Make payment', 'পেমেন্ট করুন')}<ArrowRight size={17} aria-hidden="true" />
    </button>
  ) : step === 2 ? (
    <button
      type="button"
      className="travel-flow__primary"
      disabled={!canSubmit}
      onClick={() => {
        const form = document.getElementById('travel-tax-form');
        if (form instanceof HTMLFormElement) form.requestSubmit();
      }}
    >
      <FileText size={17} aria-hidden="true" />
      {processing ? tr('Processing…', 'প্রক্রিয়াধীন…') : tr('Confirm sample payment', 'নমুনা পেমেন্ট নিশ্চিত করুন')}
    </button>
  ) : (
    <button
      type="button"
      className="travel-flow__primary"
      aria-label={step === 0 ? tr('Continue to travel details', 'ভ্রমণের তথ্য দিতে এগিয়ে যান') : tr('Continue to review', 'পেমেন্ট পর্যালোচনায় যান')}
      disabled={step === 0 && !canContinueToTravel}
      onClick={continueStep}
    >
      <span className="travel-flow__action-long">
        {step === 0 ? tr('Continue to travel details', 'ভ্রমণের তথ্য দিতে এগিয়ে যান') : tr('Continue to review', 'পেমেন্ট পর্যালোচনায় যান')}
      </span>
      <span className="travel-flow__action-short" aria-hidden="true">{tr('Continue', 'এগিয়ে যান')}</span>
      <ArrowRight size={17} aria-hidden="true" />
    </button>
  );

  const receiptOwner = authenticatedUser?.id ??
    (previewAccount && activePreviewSession()?.profileId === previewAccount.id ? previewAccount.id : null);
  let receiptReuse: PaymentReuse | null = null;
  if (receiptOwner && createdReceipt?.paymentTransactionId && !bankSlipPending) {
    try {
      receiptReuse = reuseRecordedPayment([createdReceipt], receiptOwner, null,
        createdReceipt.batchId ?? createdReceipt.paymentTransactionId);
    } catch { /* Unsafe original cannot be repeated. */ }
  }
  const ownedReceiptActions = Boolean(receiptOwner && createdReceipt?.paymentTransactionId && !bankSlipPending);
  const applyReceiptCorrection = createdReceipt && ownedReceiptActions ? () => {
    navigate('corrections', { originalReference: createdReceipt.challanNo, applyForCorrection: Boolean(previewAccount) });
  } : undefined;

  if (embedded && createdReceipt && !bankSlipPending && !receiptReviewOpen) {
    return (
      <TravelTaxEmbeddedResult
        language={language}
        createdReceipt={createdReceipt}
        resultDocument={resultDocument}
        officeStatusNotice={officeStatusNotice}
        isAccountUser={Boolean(authenticatedUser || previewAccount)}
        skipPostPaymentLogin={skipPostPaymentLogin}
        modalFooterTarget={modalFooterTarget}
        ownedReceiptActions={ownedReceiptActions}
        receiptReuse={receiptReuse}
        onResultDocumentChange={setResultDocument}
        onWalkInSignIn={() => { setPaymentServiceChoiceOpen(false); navigate('taxpayer_login'); }}
        onSkipPostPaymentLogin={() => setSkipPostPaymentLogin(true)}
        onPayAgain={receiptReuse ? () => startPaymentReuse(receiptReuse!) : undefined}
        onApplyForCorrection={applyReceiptCorrection}
      />
    );
  }

  return (
    <div
      className={'travel-flow' + (step === 2 ? ' payment-flow-embedded--unified' : '') + (step === 0 && !createdReceipt ? ' travel-flow--identity' : '') + (bn ? ' font-bengali' : '')}
      lang={language}
      data-step={step}
      data-embedded={embedded ? 'true' : 'false'}
      data-receipt-review={receiptReviewOpen && !!createdReceipt ? 'true' : undefined}
    >
      <div className="travel-flow__main">
        {!embedded && <h1 className="travel-flow__standalone-title">{tr('Travel tax', 'ভ্রমণ কর')}</h1>}
        {!embedded && (
          <nav className="travel-flow__steps" aria-label={tr('Travel tax steps', 'ভ্রমণ করের ধাপ')}>
            {[tr('Passenger information', 'যাত্রীর তথ্য'), tr('Travel details', 'ভ্রমণের তথ্য'), tr('Final preview', 'চূড়ান্ত পর্যালোচনা')].map((name, idx) => (
              <button
                key={name}
                type="button"
                disabled={idx > step || !!createdReceipt}
                className={'travel-flow__step' + (idx === step ? ' travel-flow__step--current' : '')}
                aria-current={idx === step ? 'step' : undefined}
                onClick={() => stepTo(idx as 0 | 1 | 2 | 3)}
              >
                <span className="travel-flow__step-count">{idx + 1}</span><p>{name}</p>
              </button>
            ))}
          </nav>
        )}
        <form id="travel-tax-form" onSubmit={submit} noValidate>
          {sourcePaymentId && !createdReceipt && !zeroTaxReviewFinished && (
            <p role="status" data-testid="travel-pay-again-notice" className="rounded-lg border border-taxpay-border bg-taxpay-light px-3 py-2 text-sm text-taxpay-dark">
              {tr('Copied from previous travel payment (reference: ', 'আগের ভ্রমণ করের পেমেন্ট কপি করা হয়েছে (রেফারেন্স: ')}
              <strong className="break-all">{sourcePaymentId}</strong>.{' '}
              {tr('The original payment remains unchanged. Confirm each passenger again, enter passport and date of birth, and choose a new travel date before paying.',
                'মূল পেমেন্ট অপরিবর্তিত থাকবে। পরিশোধের আগে প্রতিটি যাত্রীর পাসপোর্ট ও জন্মতারিখ পুনরায় দিন, যাচাই করুন এবং নতুন ভ্রমণের তারিখ নির্বাচন করুন।')}
            </p>
          )}
          {error && <p className="travel-flow__error" id="travel-tax-error" role="alert" tabIndex={-1}>{error}</p>}
          {canSaveDraft && !createdReceipt && (
            <AccountPaymentDraftControls service="TRAVEL_TAX"
              language={language}
              snapshot={snapshotTravelDraft}
              restore={restoreTravelDraft}
              selectedDraft={selectedAccountDraft}
              onSelectedDraft={setSelectedAccountDraft}
              guardOnly={step >= 2}
              actionTarget={embedded ? draftFooterTarget : undefined}
            />
          )}

          {step === 0 && !createdReceipt && (
            <TravelTaxPassengerWorkspace
              language={language}
              unitRate={unitRate}
              travelDate={travelDate}
              passengers={passengers}
              confirmedPassengerIds={confirmedPassengerIds}
              pendingPassenger={pendingPassenger}
              pendingConfirmationId={pendingConfirmationId}
              canShowAddPassenger={canShowAddPassenger}
              editBackup={editBackup}
              passengerIssue={passengerIssue}
              passportSuggestionsFor={passportSuggestionsFor}
              errorFocusRevision={errorFocusRevision}
              onSetPassportSuggestionsFor={setPassportSuggestionsFor}
              onSetPassengerIssue={setPassengerIssue}
              onSetEditingPassengerId={setEditingPassengerId}
              onShowError={showError}
              onChangePassenger={changePassenger}
              onChangePassengerType={changePassengerType}
              onConfirmCheckedPassenger={confirmCheckedPassenger}
              onCancelPassengerEdit={cancelPassengerEdit}
              onBeginPassengerEdit={beginPassengerEdit}
              onRemoveTravelPassenger={removeTravelPassenger}
              onBeginNewPassenger={beginNewPassenger}
            />
          )}

          {step === 1 && !createdReceipt && (
            <TravelTaxTripDetailsStep
              language={language}
              embedded={embedded}
              mode={mode}
              port={port}
              waterPort={waterPort}
              destination={destination}
              travelDate={travelDate}
              passengerCount={passengers.length}
              onModeChange={nextMode => { setMode(nextMode); setError(''); setAcknowledged(false); }}
              onPortChange={value => { setPort(value); setError(''); setAcknowledged(false); }}
              onWaterPortChange={value => { setWaterPort(value); setError(''); setAcknowledged(false); }}
              onDestinationChange={value => { setDestination(value); setError(''); setAcknowledged(false); }}
              onTravelDateChange={value => { setTravelDate(value); setError(''); setAcknowledged(false); }}
              onEditPassengers={() => stepTo(0)}
            />
          )}

          {step === 2 && !checkoutOpen && (!createdReceipt || receiptReviewOpen) && (
            <section
              className="payment-review payment-review--unified-v5 travel-flow__unified-preview"
              data-testid="travel-unified-final-preview"
              aria-label={tr('Final preview', 'চূড়ান্ত পর্যালোচনা')}
            >
              <div className="payment-review__main" data-testid="travel-review-screen">
                <PaymentReviewDetails
                  language={language}
                  headingId="travel-unified-review-title"
                  testId="travel-payment-details"
                  actions={!createdReceipt && (
                    <div className="unified-v3-review__actions">
                      <button type="button" onClick={() => stepTo(0)}>
                        <Pencil size={14} aria-hidden="true" />
                        {tr('Edit passengers', 'যাত্রী সম্পাদনা')} ({passengers.length})
                      </button>
                      <button type="button" onClick={() => stepTo(1)}>
                        <Pencil size={14} aria-hidden="true" />
                        {tr('Edit travel details', 'ভ্রমণের তথ্য সম্পাদনা')}
                      </button>
                    </div>
                  )}
                >
                  <div className="unified-v3-review__table-wrap">
                    <TaxPayUnifiedTable
                      className="unified-v3-review__table unified-v3-review__table--kv travel-flow__review travel-flow__review--unified"
                      aria-label={tr('Travel details', 'ভ্রমণের বিবরণ')}
                    >
                      <thead>
                        <tr><th scope="col" colSpan={2}>{tr('Travel details', 'ভ্রমণের বিবরণ')}</th></tr>
                      </thead>
                      <tbody>
                        <tr><th scope="row">{tr('Travel', 'ভ্রমণ')}</th><td>{mode === 'LAND' ? tr('By land', 'স্থলপথে') : tr('By water', 'নৌপথে')}</td></tr>
                        <tr><th scope="row">{tr('Departure port', 'যাত্রা বন্দর')}</th><td>{selectedPort}</td></tr>
                        <tr><th scope="row">{tr('Destination / date', 'গন্তব্য / তারিখ')}</th><td>{destination} / {travelDate}</td></tr>
                        <tr><th scope="row">{tr('Tax Zone', 'কর অঞ্চল')}</th><td>{tr('Not available', 'পাওয়া যায়নি')}</td></tr>
                        <tr><th scope="row">{tr('Tax Circle', 'কর সার্কেল')}</th><td>{tr('Not available', 'পাওয়া যায়নি')}</td></tr>
                        <tr><th scope="row">{tr('Assessment year', 'করবর্ষ')}</th><td>{TRAVEL_TAX_YEAR}</td></tr>
                      </tbody>
                    </TaxPayUnifiedTable>
                  </div>
                  <div className="unified-v3-review__table-wrap travel-flow__table-wrap taxpay-table-viewport">
                    <TaxPayUnifiedTable
                      className="unified-v3-review__table travel-flow__passenger-table taxpay-unified-table"
                      aria-label={tr('Passenger-wise travel tax amounts', 'যাত্রীভিত্তিক ভ্রমণ কর')}
                    >
                      <thead>
                        <tr>
                          <th scope="col">{tr('Passenger', 'যাত্রী')}</th>
                          <th scope="col">{tr('Passport', 'পাসপোর্ট')}</th>
                          <th scope="col">{tr('Age', 'বয়স')}</th>
                          <th scope="col" className="text-right">{tr('Tax', 'কর')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {passengers.map(item => {
                          const assessment = assessTravelPassenger(item, unitRate, travelDate);
                          const rateNote = assessment
                            ? assessment.ageBand === 'UNDER5'
                              ? tr('Exempt (≤5)', 'অব্যাহতিপ্রাপ্ত (≤৫)')
                              : assessment.ageBand === 'CHILD'
                                ? tr('Half rate (50%)', 'অর্ধেক হার (৫০%)')
                                : tr('Full rate', 'পূর্ণ হার')
                            : null;
                          return (
                            <tr key={item.id}>
                              <td>{item.name}</td>
                              <td>{maskPassport(item.passport)}</td>
                              <td>{assessment ? `${assessment.age} · ${rateNote}` : '—'}</td>
                              <td className="text-right tabular-nums"><TravelCurrency amount={assessment?.amount ?? 0} language={language} /></td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </TaxPayUnifiedTable>
                  </div>
                  <PaymentReviewTotal
                    language={language}
                    amount={totalAmount}
                    formatted={<TravelCurrency amount={totalAmount} language={language} />}
                    testId="travel-preview-total"
                    wordsTestId="travel-preview-total-in-words"
                  />
                </PaymentReviewDetails>
                {totalAmount > 0 && (
                  <PaymentPayerDetails
                    language={language}
                    className="travel-flow__unified-contact"
                    headingId="travel-payer-title"
                    testId="travel-preview-receipt-contact"
                  >
                    <div className="travel-flow__field">
                      <label htmlFor="travel-mobile" className="block text-sm font-semibold text-slate-700 mb-1">
                        {tr('Mobile number for receipt', 'রসিদের জন্য মোবাইল নম্বর')} *
                      </label>
                      {createdReceipt ? <p className="travel-flow__contact-readonly">{phone}</p> : (
                        <>
                          <input
                            id="travel-mobile"
                            type="tel"
                            inputMode="numeric"
                            maxLength={11}
                            autoComplete="tel-national"
                            value={phone}
                            placeholder={tr('01XXXXXXXXX', '০১XXXXXXXXX')}
                            required
                            className="min-h-11 w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:outline-none focus:ring-2 focus:ring-taxpay-primary font-mono-plex"
                            aria-invalid={phone.length > 0 && !receiptMobileComplete}
                            aria-describedby={phone.length > 0 && !receiptMobileComplete ? 'travel-mobile-error' : undefined}
                            onChange={event => { setPhone(event.target.value.replace(/\D/g, '').slice(0, 11)); setError(''); setAcknowledged(false); }}
                          />
                          {phone.length > 0 && !receiptMobileComplete && (
                            <p id="travel-mobile-error" className="travel-flow__inline-error" role="status">
                              {tr('Enter a valid 11-digit mobile number starting with 01.', '০১ দিয়ে শুরু হওয়া ১১ সংখ্যার বৈধ মোবাইল নম্বর দিন।')}
                            </p>
                          )}
                        </>
                      )}
                    </div>
                  </PaymentPayerDetails>
                )}
              </div>
            </section>
          )}

          {step === 2 && checkoutOpen && !createdReceipt && (
            <TravelTaxCheckoutStep
              language={language}
              paymentChannel={paymentChannel}
              methodGroup={methodGroup}
              paymentMethod={paymentMethod}
              simulateDecline={simulateDecline}
              acknowledged={acknowledged}
              onChannelChange={(channel, method) => { setPaymentChannel(channel); setPaymentMethod(method); setMethodGroup(null); setAcknowledged(false); }}
              onGroupChange={group => { setMethodGroup(group); setPaymentMethod(null); setAcknowledged(false); }}
              onMethodChange={method => { setPaymentMethod(method); setAcknowledged(false); }}
              onSimulateDeclineChange={setSimulateDecline}
              onAcknowledgedChange={setAcknowledged}
            />
          )}

          {step === 3 && zeroTaxReviewFinished && !createdReceipt && (
            <TravelTaxZeroTaxResult
              language={language}
              passengerCount={passengers.length}
              travelDate={travelDate}
              onReviewAgain={() => stepTo(2)}
            />
          )}

          {step === 3 && bankSlipPending && createdReceipt && (
            <TravelTaxBankSlipResult
              language={language}
              challanNo={createdReceipt.challanNo}
              totalAmount={totalAmount}
            />
          )}

          {step === 3 && createdReceipt && !bankSlipPending && !embedded && (
            <>
              {officeStatusNotice}
              <ReceiptView
                receipt={createdReceipt}
                embedded
                onBack={() => navigate('home-2')}
                backLabel={tr('Back to home', 'মূল পাতায় ফিরুন')}
                transactionActions={ownedReceiptActions}
                onPayAgain={receiptReuse ? () => startPaymentReuse(receiptReuse!) : undefined}
                onApplyForCorrection={applyReceiptCorrection}
              />
            </>
          )}

          {!embedded && step === 2 && !createdReceipt && (
            <div className="travel-flow__standalone-actions" data-testid="travel-standalone-stage-actions">{primaryAction}</div>
          )}
          {!embedded && !createdReceipt && step > 0 && (
            <button className="travel-flow__back" type="button" onClick={() => stepTo((step - 1) as 0 | 1 | 2 | 3)}>
              <ArrowLeft size={16} aria-hidden="true" />{tr('Back', 'ফিরুন')}
            </button>
          )}
        </form>
      </div>

      <TravelTaxSummarySidebar
        language={language}
        embedded={embedded}
        step={step}
        mode={mode}
        travelDate={travelDate}
        passengers={passengers}
        assessments={assessments}
        invalidPassengerIds={invalidPassengerIds}
        allCalculated={allCalculated}
        hasValidPartial={validAssessments.length > 0}
        totalAmount={totalAmount}
        provisionalAmount={provisionalAmount}
        amountWords={amountWords}
        createdReceipt={createdReceipt}
        primaryAction={primaryAction}
      />

      {embedded && modalFooterTarget && createPortal(
        <div className="travel-flow__footer-content">
          {step > 0 && !checkoutOpen && (
            <TravelTaxMobileSummaryDetails
              language={language}
              step={step}
              mode={mode}
              travelDate={travelDate}
              passengerCount={passengers.length}
              assessments={assessments}
              allCalculated={allCalculated}
              hasValidPartial={validAssessments.length > 0}
              totalAmount={totalAmount}
              provisionalAmount={provisionalAmount}
              amountWords={amountWords}
            />
          )}
          <PaymentJourneyFooter
            className="travel-flow__footer-actions"
            leading={canSaveDraft && !createdReceipt && step < 2
              ? <div className="payment-flow-embedded__draft-actions" ref={setDraftFooterTarget} />
              : null}
            next={primaryAction}
          />
        </div>,
        modalFooterTarget,
      )}
    </div>
  );
};