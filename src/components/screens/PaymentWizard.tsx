import '../../styles/taxpay-payment-form.css';
import React, { useState, useEffect } from 'react';
import { 
  CreditCard, 
  ArrowRight, 
  ArrowLeft, 
  CheckCircle, 
  AlertCircle, 
  Lock,
  Pencil
} from 'lucide-react';
import { useTaxState } from '../../services/taxState';
import { BLOCKED_HEAD_IDS, CATEGORY_LABELS } from '../../data/paymentHeads';
import { V11_PAYMENT_OPTIONS } from '../../data/v11PaymentOptions';
import { formatSourceHeadSection } from '../../data/v11SourceHeads';
import { isPaymentRemarksValid } from '../../services/challanRemarks';
import { PaymentRemarksField } from '../ui/PaymentRemarksField';
import { PaymentHeadLawInfo } from '../ui/PaymentHeadLawInfo';
import { PaymentCategory, ChallanReceipt, PaymentLineItem } from '../../types/tax';
import { formatCurrency } from '../../services/numberFormat';
import { ReceiptView } from '../common/ReceiptView';
import { TaxPayModal } from '../ui/TaxPayModal';
import { TaxPayUnifiedTable } from '../ui/TaxPayDataTable';
import { DemoPaymentActivity } from './DemoPaymentActivity';
import { PaymentFormSection, PaymentLiveSummary } from '../ui/PaymentFormLayout';
import { PaymentPayerDetails, PaymentReviewDetails, PaymentReviewTotal } from '../ui/UnifiedPaymentStages';
import {useAccountIdentity} from '../../services/accountIdentity';
import {getStorySessionId,persistSimulatedPayment} from '../../services/simulatedPaymentStory';
import {makeSingleRecipientSnapshot,singleRecipientFields} from '../../contracts/singleRecipientPaymentIdentity';

const COPY = {
  en: {
    title: 'Income tax payment', eyebrow: 'Payment details', taxpayer: 'Taxpayer', step: 'Step', of: 'of',
    stages: ['Category and head', 'Amount breakdown', 'Review', 'Receipt'],
    year: 'Assessment year', category: 'Payment category', head: 'Select a payment head', search: 'Filter by code or title', review: 'Review payment details',
    blocked: 'Unavailable for review', unverified: 'Under review', act: 'Act reference', legacy: 'Legacy reference', note: 'Note',
    continueAmounts: 'Continue to amounts', continueReview: 'Continue to review', back: 'Back',
    selectedHead: 'Selected head', amountBreakdown: 'Payment amount breakdown (৳)', tax: 'Tax amount (৳)', penalty: 'Penalty (৳)', surcharge: 'Surcharge (৳)', interest: 'Interest (৳)',
    reference: 'Challan remarks (optional)', referencePlaceholder: 'e.g. Self-assessment return deposit', total: 'Total payable amount',
    payer: 'Payer', tin: 'e-TIN', headCode: 'Head code', remittance: 'Total amount', channel: 'Payment method',
    runSimulation: 'Continue payment', running: 'Processing payment…',
    complete: 'Payment record ready.', receipt: 'Payment reference:', newPayment: 'Start another payment',
    selectActive: 'Select an available payment head.', blockedError: (id: number) => `Head #${id} is unavailable while its source is reviewed.`,
    positive: 'Enter an amount greater than zero to continue.'
  },
  bn: {
    title: 'আয়কর পরিশোধ', eyebrow: 'পেমেন্টের তথ্য', taxpayer: 'করদাতা', step: 'ধাপ', of: '/',
    stages: ['কর পরিশোধের ধরন ও খাত', 'পরিমাণের বিবরণ', 'পর্যালোচনা', 'রসিদ'],
    year: 'করবর্ষ', category: 'কর পরিশোধের ধরন', head: 'কর পরিশোধের খাত বাছুন', search: 'কোড বা শিরোনাম দিয়ে খুঁজুন', review: 'পেমেন্টের তথ্য পর্যালোচনা',
    blocked: 'পর্যালোচনা চলায় অনুপলব্ধ', unverified: 'পর্যালোচনাধীন', act: 'আইনের ধারা', legacy: 'পুরোনো রেফারেন্স', note: 'নোট',
    continueAmounts: 'পরিমাণে এগিয়ে যান', continueReview: 'পর্যালোচনায় এগিয়ে যান', back: 'ফিরে যান',
    selectedHead: 'নির্বাচিত খাত', amountBreakdown: 'পরিশোধের পরিমাণের বিবরণ (টাকা)', tax: 'কর (৳)', penalty: 'জরিমানা (৳)', surcharge: 'সারচার্জ (৳)', interest: 'সুদ (৳)',
    reference: 'চালানের মন্তব্য (ঐচ্ছিক)', referencePlaceholder: 'যেমন, স্বনির্ধারণী রিটার্ন জমা', total: 'মোট প্রদেয় অর্থ',
    payer: 'করদাতা', tin: 'ই-টিআইএন', headCode: 'খাতের কোড', remittance: 'মোট অর্থ', channel: 'পেমেন্ট মাধ্যম',
    runSimulation: 'পেমেন্টে এগিয়ে যান', running: 'পেমেন্ট প্রক্রিয়াধীন…',
    complete: 'পেমেন্ট রেকর্ড প্রস্তুত।', receipt: 'পেমেন্ট রেফারেন্স:', newPayment: 'আরেকটি পেমেন্ট শুরু করুন',
    selectActive: 'উপলভ্য পেমেন্ট খাত বাছুন।', blockedError: (id: number) => `খাত #${id} এর উৎস পর্যালোচনায় থাকায় এটি অনুপলভ্য।`,
    positive: 'এগিয়ে যেতে শূন্যের বেশি পরিমাণ লিখুন।'
  }
} as const;

export const PaymentWizard: React.FC = () => {
  const { taxpayerProfile, addPaymentReceipt, routeParams, language, navigate, demoUser } = useTaxState();
  const {user:authenticatedUser}=useAccountIdentity();
  const bn = language === 'bn';
  const t = COPY[language];
  const renderProgress = (currentStep: number) => (
    <div>
      {currentStep === 4 && (
        <div className="mb-2 flex justify-end">
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
            {t.step} 4 {t.of} 4
          </span>
        </div>
      )}
      <ol aria-label={bn ? 'পেমেন্টের ধাপ' : 'Payment steps'}
        className="mb-6 grid grid-cols-2 gap-2 text-center text-sm font-semibold sm:grid-cols-4">
        {t.stages.map((label, index) => {
          const stepNumber = index + 1;
          const status = stepNumber < currentStep ? 'complete' : stepNumber === currentStep ? 'current' : 'upcoming';
          return (
            <li key={stepNumber} data-progress-status={status}
              aria-current={status === 'current' ? 'step' : undefined}
              className={`min-w-0 rounded border p-2 ${status === 'current'
                ? 'bg-taxpay-primary text-white border-taxpay-primary'
                : status === 'complete'
                  ? 'bg-taxpay-light text-taxpay-dark border-taxpay-primary'
                  : 'bg-slate-50 text-slate-400 border-slate-200'}`}>
              {stepNumber}. {label}
            </li>
          );
        })}
      </ol>
    </div>
  );

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Initial category from params if any
  const [category, setCategory] = useState<PaymentCategory>(
    (typeof routeParams?.initialCategory === 'string' && CATEGORY_LABELS[routeParams.initialCategory]
      ? routeParams.initialCategory as PaymentCategory : 'TAX_WITH_RETURN')
  );

  const [assessmentYear, setAssessmentYear] = useState('2026-27');
  const [selectedHeadId, setSelectedHeadId] = useState<number>(1);
  const [headSearch, setHeadSearch] = useState('');

  // Breakdown
  const [taxAmount, setTaxAmount] = useState<number>(25000);
  const [penaltyAmount, setPenaltyAmount] = useState<number>(0);
  const [surchargeAmount, setSurchargeAmount] = useState<number>(0);
  const [interestAmount, setInterestAmount] = useState<number>(0);
  const [note, setNote] = useState('');
  const remarksValid = isPaymentRemarksValid(note);

  // Gateway
  const [paymentMethod, setPaymentMethod] = useState<'BKASH' | 'NAGAD' | 'ROCKET' | 'SONALI_E_SHEBA' | 'A_CHALLAN_CARD' | 'BEFTN_RTGS'>('BKASH');
  const [isProcessing, setIsProcessing] = useState(false);
  const [createdReceipt, setCreatedReceipt] = useState<ChallanReceipt | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [paymentNonce,setPaymentNonce]=useState(()=>crypto.randomUUID());

  useEffect(() => {
    if (routeParams?.initialCategory && CATEGORY_LABELS[routeParams.initialCategory]) {
      setCategory(routeParams.initialCategory as PaymentCategory);
      const first = V11_PAYMENT_OPTIONS.find(h => h.category === routeParams.initialCategory && h.status === 'ACTIVE');
      if (first) setSelectedHeadId(first.id);
    }
  }, [routeParams]);

  const availableHeads = V11_PAYMENT_OPTIONS.filter(head => {
    const matchCat = head.category === category;
    const matchQuery = headSearch
      ? head.nameEn.toLowerCase().includes(headSearch.toLowerCase()) ||
        head.nameBn.includes(headSearch) ||
        head.economicCode.includes(headSearch) ||
        head.sectionAct2023.toLowerCase().includes(headSearch.toLowerCase())
      : true;
    return matchCat && matchQuery;
  });

  const selectedHead = V11_PAYMENT_OPTIONS.find(h => h.id === selectedHeadId && h.category === category) || availableHeads[0];

  const totalAmount = Number(taxAmount || 0) + Number(penaltyAmount || 0) + Number(surchargeAmount || 0) + Number(interestAmount || 0);

  const handleStep1Next = () => {
    if (!selectedHead) {
      setErrorMessage(t.selectActive);
      return;
    }
    if (selectedHead.status !== 'ACTIVE' || BLOCKED_HEAD_IDS.includes(selectedHead.id)) {
      setErrorMessage(t.blockedError(selectedHead.id));
      return;
    }
    setErrorMessage('');
    setStep(2);
  };

  const rejectInvalidRemarks = () => {
    if (remarksValid) return false;
    setErrorMessage('');
    document.getElementById('wizard-payment-reference')?.focus();
    return true;
  };

  const handleStep2Next = () => {
    if (rejectInvalidRemarks()) return;
    if (totalAmount <= 0) {
      setErrorMessage(t.positive);
      return;
    }
    setErrorMessage('');
    setStep(3);
  };

  const handleExecutePayment = () => {
    if (rejectInvalidRemarks()) { setStep(2); return; }
    setIsProcessing(true);
    setErrorMessage('');

    setTimeout(async () => {
      const now = new Date().toISOString().replace('T', ' ').substring(0, 19);

      const lineItem: PaymentLineItem = {
        headId: selectedHead.id,
        economicCode: selectedHead.economicCode,
        headNameEn: selectedHead.nameEn,
        taxAmount: Number(taxAmount),
        penaltyAmount: Number(penaltyAmount),
        surchargeAmount: Number(surchargeAmount),
        interestAmount: Number(interestAmount),
        totalAmount,
        note: note || undefined
      };

      // Legacy non-TIN demonstration records are not real taxpayer identities.
      // Preserve their existing route; opt in only with a valid recorded TIN.
      const recordedRecipientFields=/^\d{12,13}$/.test(taxpayerProfile.tin)
        ?singleRecipientFields(makeSingleRecipientSnapshot(taxpayerProfile.tin,taxpayerProfile.nameEn)):{};

      const newReceipt: ChallanReceipt = {
        id: `rcpt-wiz-${Date.now()}`,
        challanNo: `SIM-${paymentNonce}`,
        tokenNumber: `SIM-TOKEN-${paymentNonce}`,
        paymentCategory: category,
        assessmentYear,
        payerName: taxpayerProfile.nameEn,
        payerTin: taxpayerProfile.tin,
        isRepresentativePayment: false,
        taxZone: taxpayerProfile.taxZone,
        taxCircle: taxpayerProfile.taxCircle,
        ...recordedRecipientFields,
        isWithholding: category === 'SOURCE_TAX_DEPOSIT',
        paymentRemarks: note || undefined,
        items: [lineItem],
        totalAmount,
        paymentMethod,
        gatewayTransactionId: `SIM-TXN-${paymentNonce}`,
        treasuryStatus: 'GATEWAY_SUCCESS',
        taxCreditStatus: category === 'SOURCE_TAX_DEPOSIT' ? 'NOT_APPLICABLE' : 'PENDING_RECONCILIATION',
        createdAt: now,
        completedAt: now,
        isSimulatedDemo: true
      };

      try {
        let receipt=newReceipt;
        if (import.meta.env.VITE_SUPABASE_DISABLED !== 'true') {
          const ack=await persistSimulatedPayment({
            idempotencyKey:paymentNonce,sessionId:getStorySessionId(),
            service:category,amountMinor:Math.round(totalAmount*100),
            details:{payerName:taxpayerProfile.nameEn,taxpayerTin:taxpayerProfile.tin,
              assessmentYear,taxZone:taxpayerProfile.taxZone,taxCircle:taxpayerProfile.taxCircle,
              ...recordedRecipientFields,...('recipientIdentitySnapshot' in recordedRecipientFields?{payerTin:taxpayerProfile.tin,payerMode:'SELF'}:{}),
              paymentMethod,paymentChannel:'NOW',receiptReference:newReceipt.challanNo,
              lines:[lineItem],note,
              ...(newReceipt.paymentRemarks ? { paymentRemarks: newReceipt.paymentRemarks, challanRemarks: newReceipt.paymentRemarks } : {}),
              receiptSnapshot:newReceipt},
          });
          receipt={...newReceipt,paymentTransactionId:ack.id};
        }
        addPaymentReceipt(receipt);
        setCreatedReceipt(receipt);
        setPaymentNonce(crypto.randomUUID());
        setStep(4);
      }catch {
        setErrorMessage(bn?'অফিসে লেনদেন সংরক্ষিত হয়নি। একই অনুরোধ আবার চেষ্টা করুন।':'Office payment synchronization pending. Retry this payment.');
      }finally {setIsProcessing(false);}
    }, 1200);
  };

  // Synthetic user1–user10 go through the real SQL transaction composer, not the old session receipt preview.
  if(demoUser||authenticatedUser) return <DemoPaymentActivity/>;

  if (step === 4 && createdReceipt) {
    return (
      <div className="space-y-6">
        <div className="p-4 rounded-lg bg-emerald-100 border border-emerald-300 text-taxpay-dark flex flex-wrap items-center justify-between gap-3" lang={language}>
          <div className="flex items-center gap-3">
            <CheckCircle className="w-5 h-5 text-emerald-700 shrink-0" />
            <div>
              <span className="font-bold">{t.complete}</span>
              <p className="text-sm text-emerald-800">
                {t.receipt} <strong className="font-mono">{createdReceipt.challanNo}</strong>
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              setStep(1);
              setCreatedReceipt(null);
            }}
            className="min-h-11 px-3 py-1.5 rounded bg-emerald-800 text-white text-sm font-semibold hover:bg-taxpay-primary cursor-pointer"
          >
            {t.newPayment}
          </button>
        </div>
        <TaxPayModal
          title={bn ? 'পেমেন্ট সনদ' : 'Payment certificate'}
          service="status"
          className="receipt-modal"
          footer={<></>}
          onClose={() => navigate('taxpayer_home')}
        >
          {renderProgress(4)}
          <ReceiptView receipt={createdReceipt} embedded />
        </TaxPayModal>
      </div>
    );
  }

  return (
    <div className="taxpay-payment-wizard max-w-7xl mx-auto space-y-6 pb-4" lang={language}>
      <div className="bg-white border border-slate-200 rounded-xl p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4 mb-4">
          <div>
            <span className="text-sm font-bold uppercase tracking-wider text-emerald-800">
              {t.eyebrow}
            </span>
            <h1 className="font-serif-fraunces text-2xl font-bold text-slate-900">
              {t.title}
            </h1>
            <p className="text-sm text-slate-500">
              {t.taxpayer}: <strong className="text-slate-800">{bn ? taxpayerProfile.nameBn : taxpayerProfile.nameEn}</strong> ({t.tin}: {taxpayerProfile.tin})
            </p>
          </div>
          <span className="text-sm px-2.5 py-1 rounded-full font-semibold bg-emerald-100 text-emerald-800 border border-emerald-200">
            {t.step} {step} {t.of} 4
          </span>
        </div>

        {renderProgress(step)}

        {errorMessage && (
          <div id="wizard-error" role="alert" aria-live="assertive" aria-atomic="true" className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* STEP 1 */}
        {step === 1 && (
          <div className="payment-form-layout">
            <div className="payment-form-layout__sections">
            <PaymentFormSection number={1} title={bn ? 'কর পরিশোধের ধরন ও করবর্ষ' : 'Payment category & assessment year'}>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <label htmlFor="wizard-assessment-year" className="block font-semibold text-slate-700 mb-1">
                  {t.year} *
                </label>
                <select
                  id="wizard-assessment-year" value={assessmentYear}
                  onChange={(e) => setAssessmentYear(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 font-medium"
                >
                  {['2027-28','2026-27','2025-26','2024-25'].map(ay => (
                    <option key={ay} value={ay}>{ay}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="wizard-payment-category" className="block font-semibold text-slate-700 mb-1">
                  {t.category} *
                </label>
                <select
                  id="wizard-payment-category" value={category} data-payment-service={category}
                  onChange={(e) => {
                    const newCat = e.target.value as PaymentCategory;
                    setCategory(newCat);
                    const first = V11_PAYMENT_OPTIONS.find(h => h.category === newCat && h.status === 'ACTIVE');
                    if (first) setSelectedHeadId(first.id);
                  }}
                  className="taxpay-service-select w-full px-3 py-2 rounded-lg border border-slate-300 font-medium"
                >
                  {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {bn ? label.bn : label.en}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            </PaymentFormSection>

            {/* Master Heads List */}
            <PaymentFormSection number={2} title={bn ? 'পরিশোধের খাত নির্বাচন' : 'Choose payment head'} description={bn ? 'প্রযোজ্য খাত খুঁজে নির্বাচন করুন' : 'Search and select the applicable payment head'}>
            <div className="space-y-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <label htmlFor="wizard-head-search" className="block text-sm font-semibold text-slate-700">
                  {t.head} ({availableHeads.length})
                </label>
                <input
                  type="text"
                  id="wizard-head-search" aria-label={t.search} placeholder={t.search}
                  value={headSearch}
                  onChange={(e) => setHeadSearch(e.target.value)}
                  className="min-h-11 w-full sm:w-48 px-2.5 py-2 text-sm rounded border border-slate-300"
                />
              </div>

              <fieldset aria-label={t.head} aria-describedby={errorMessage ? 'wizard-error' : undefined} className="max-h-60 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 bg-slate-50/50 min-w-0">
                {availableHeads.map(head => {
                  const isBlocked = head.status !== 'ACTIVE';
                  const isSelected = selectedHead?.id === head.id;
                  return (
                    <label
                      key={head.id}
                      htmlFor={`wizard-head-${head.id}`}
                      className={`min-h-12 p-3 text-sm flex items-start justify-between gap-3 ${isBlocked ? 'cursor-not-allowed' : 'cursor-pointer'} transition-colors ${
                        isSelected
                          ? 'bg-emerald-100/70 border-l-4 border-taxpay-primary'
                          : isBlocked
                          ? 'bg-rose-50/60 opacity-70 cursor-not-allowed'
                          : 'hover:bg-white'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-plex font-bold text-taxpay-dark">
                            {formatSourceHeadSection(head.economicCode, 'source-section')}
                          </span>
                          <span className="font-semibold text-slate-800">
                            {bn ? head.nameBn : head.nameEn}
                          </span>
                          {isBlocked && (
                            <span className="inline-flex items-center gap-1 text-sm font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded border border-rose-300">
                              <Lock className="w-3 h-3" />
                              {t.blocked}
                            </span>
                          )}
                        </div>
                        {!bn && <div className="text-sm text-slate-500 font-bengali">{head.nameBn}</div>}
                        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
                          <span>{bn ? 'মূল নথির খাত-কোড' : 'Source head code'}: <strong>{formatSourceHeadSection(head.economicCode, 'source-section')}</strong></span>
                        </div>
                        {head.rateNote && (
                          <div className="text-sm text-emerald-800 font-medium">
                            {t.note}: {head.rateNote}
                          </div>
                        )}
                      </div>
                      <input
                        id={`wizard-head-${head.id}`} name="wizard-payment-head" type="radio"
                        checked={isSelected}
                        disabled={isBlocked}
                        onChange={() => setSelectedHeadId(head.id)}
                        aria-label={bn ? head.nameBn : head.nameEn}
                        className="mt-1 h-5 w-5 shrink-0 accent-emerald-800"
                      />
                    </label>
                  );
                })}
              </fieldset>
            </div>
            </PaymentFormSection>

            <div className="flex justify-end pt-3">
              <button
                onClick={handleStep1Next}
                className="px-5 py-2.5 bg-taxpay-primary hover:bg-taxpay-dark text-white font-bold rounded-lg text-sm sm:text-sm flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <span>{t.continueAmounts}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
            </div>
            <PaymentLiveSummary language={language} category={bn ? CATEGORY_LABELS[category]?.bn : CATEGORY_LABELS[category]?.en} categoryCode={category} tin={taxpayerProfile.tin} year={assessmentYear} head={category === 'TAX_WITH_RETURN' ? undefined : formatSourceHeadSection(selectedHead?.economicCode, 'source-section')} amount={totalAmount} />
          </div>
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <div className="payment-form-layout">
            <div className="payment-form-layout__sections">
            <PaymentFormSection number={3} title={bn ? 'পরিশোধের পরিমাণ ও মন্তব্য' : 'Tax amount & remarks'}>
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
              <h3 className="font-bold text-sm uppercase tracking-wider text-taxpay-dark">
                {t.amountBreakdown}
              </h3>
              <div data-testid="wizard-return-tax-head-inline" className="text-sm text-slate-700">
                <strong className="font-mono-plex text-taxpay-dark">
                  {formatSourceHeadSection(selectedHead?.economicCode, 'source-section')} — {bn ? selectedHead?.nameBn : selectedHead?.nameEn}
                </strong>
                <span className="ml-2 text-slate-600">· {t.year}: {assessmentYear}</span>
                {selectedHead && <PaymentHeadLawInfo headId={selectedHead.id} sourceCode={selectedHead.economicCode} headName={bn ? selectedHead.nameBn : selectedHead.nameEn} language={language} />}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 text-sm">
                <div>
                  <label htmlFor="wizard-tax-amount" className="block text-slate-600 font-medium mb-1">{t.tax} *</label>
                  <input
                    id="wizard-tax-amount"
                    type="number"
                    min="0"
                    inputMode="decimal"
                    aria-invalid={Boolean(errorMessage)}
                    aria-describedby={errorMessage ? 'wizard-error' : undefined}
                    value={taxAmount}
                    onChange={(e) => setTaxAmount(Number(e.target.value))}
                    className="w-full px-3 py-1.5 rounded border border-slate-300 font-mono-plex font-bold"
                  />
                </div>
                <div>
                  <label htmlFor="wizard-penalty" className="block text-slate-600 font-medium mb-1">{t.penalty}</label>
                  <input
                    id="wizard-penalty"
                    type="number"
                    min="0"
                    inputMode="decimal"
                    value={penaltyAmount}
                    onChange={(e) => setPenaltyAmount(Number(e.target.value))}
                    className="w-full px-3 py-1.5 rounded border border-slate-300 font-mono-plex"
                  />
                </div>
                <div>
                  <label htmlFor="wizard-surcharge" className="block text-slate-600 font-medium mb-1">{t.surcharge}</label>
                  <input
                    id="wizard-surcharge"
                    type="number"
                    min="0"
                    inputMode="decimal"
                    value={surchargeAmount}
                    onChange={(e) => setSurchargeAmount(Number(e.target.value))}
                    className="w-full px-3 py-1.5 rounded border border-slate-300 font-mono-plex"
                  />
                </div>
                <div>
                  <label htmlFor="wizard-interest" className="block text-slate-600 font-medium mb-1">{t.interest}</label>
                  <input
                    id="wizard-interest"
                    type="number"
                    min="0"
                    inputMode="decimal"
                    value={interestAmount}
                    onChange={(e) => setInterestAmount(Number(e.target.value))}
                    className="w-full px-3 py-1.5 rounded border border-slate-300 font-mono-plex"
                  />
                </div>
              </div>

              <PaymentRemarksField
                id="wizard-payment-reference"
                validationId="wizard-payment-remarks-limit"
                language={language}
                value={note}
                onChange={nextValue => { setNote(nextValue); setErrorMessage(''); }}
                placeholder={t.referencePlaceholder}
                rows={3}
                variant="inline"
              />

              <div className="pt-2 border-t border-slate-200 flex items-center justify-between">
                <span className="font-bold text-sm text-slate-800">
                  {t.total}:
                </span>
                <span className="font-mono-plex font-bold text-xl text-taxpay-dark">
                  {formatCurrency(totalAmount, language)}
                </span>
              </div>
            </div>
            </PaymentFormSection>

            <div className="flex justify-between pt-3">
              <button
                onClick={() => setStep(1)}
                className="px-4 py-2 border border-slate-300 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>{t.back}</span>
              </button>
              <button
                onClick={handleStep2Next}
                className="px-5 py-2.5 bg-taxpay-primary hover:bg-taxpay-dark text-white font-bold rounded-lg text-sm sm:text-sm flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <span>{t.continueReview}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
            </div>
            <PaymentLiveSummary language={language} category={bn ? CATEGORY_LABELS[category]?.bn : CATEGORY_LABELS[category]?.en} categoryCode={category} tin={taxpayerProfile.tin} year={assessmentYear} head={category === 'TAX_WITH_RETURN' ? undefined : formatSourceHeadSection(selectedHead?.economicCode, 'source-section')} amount={totalAmount} breakdown={[{label:t.tax,value:taxAmount},{label:t.penalty,value:penaltyAmount},{label:t.surcharge,value:surchargeAmount},{label:t.interest,value:interestAmount}]} />
          </div>
        )}

        {/* STEP 3 */}
        {step === 3 && (
          <div className="payment-review payment-review--unified-v5 payment-wizard-review space-y-6" data-testid="payment-wizard-review">
            <div className="payment-review__main">
              <PaymentReviewDetails
                language={language}
                headingId="wizard-review-heading"
                testId="wizard-review-payment-details"
                actions={
                  <div className="unified-v3-review__actions">
                    <button type="button" aria-label={bn ? 'করদাতার তথ্য সম্পাদনা' : 'Edit taxpayer details'} onClick={() => setStep(1)}>
                      <Pencil size={14} aria-hidden="true" />
                      {bn ? 'করদাতা ও খাত' : 'Category & head'}
                    </button>
                    <button type="button" aria-label={bn ? 'পরিমাণ সম্পাদনা' : 'Edit amounts'} onClick={() => setStep(2)}>
                      <Pencil size={14} aria-hidden="true" />
                      {bn ? 'পরিমাণ ও মন্তব্য' : 'Amounts & remarks'}
                    </button>
                  </div>
                }
              >
                <div className="unified-v3-review__table-wrap overflow-x-auto">
                  <TaxPayUnifiedTable className="unified-v3-review__table payment-wizard-review__table" data-testid="wizard-review-payment-table" aria-label={t.review}>
                    <thead><tr><th>{t.headCode}</th><th>{t.year}</th><th>{bn ? 'পরিমাণ' : 'Amount'}</th></tr></thead>
                    <tbody>
                      <tr>
                        <td className="break-words">{formatSourceHeadSection(selectedHead?.economicCode, 'source-section')} — {bn ? selectedHead?.nameBn : selectedHead?.nameEn}</td>
                        <td>{assessmentYear}</td>
                        <td className="text-right tabular-nums">{formatCurrency(taxAmount, language)}</td>
                      </tr>
                      {([ [t.penalty, penaltyAmount], [t.surcharge, surchargeAmount], [t.interest, interestAmount] ] as const).filter(([,amount])=>amount>0).map(([label,amount])=>(
                        <tr key={label}><td>{label}</td><td>{assessmentYear}</td><td className="text-right tabular-nums">{formatCurrency(amount,language)}</td></tr>
                      ))}
                    </tbody>
                  </TaxPayUnifiedTable>
                </div>
                {note !== '' && (
                  <div className="payment-wizard-review__remarks min-w-0">
                    <span className="payment-wizard-review__remarks-label">{bn ? 'পেমেন্টের মন্তব্য' : 'Payment remarks'}:</span>
                    <p className="whitespace-pre-wrap break-words" data-testid="wizard-review-remarks">{note}</p>
                  </div>
                )}
                <PaymentReviewTotal
                  language={language}
                  label={t.remittance}
                  amount={totalAmount}
                  formatted={formatCurrency(totalAmount, language)}
                  testId="wizard-review-total"
                  wordsTestId="wizard-review-total-in-words"
                />
              </PaymentReviewDetails>

              <PaymentPayerDetails
                language={language}
                hideHint
                headingId="wizard-review-payer-heading"
                testId="wizard-review-taxpayer"
                className="payment-wizard-review__payer"
                actions={
                  <div className="unified-v3-review__actions">
                    <button type="button" aria-label={bn ? 'করদাতার বিবরণ সম্পাদনা' : 'Edit payer details'} onClick={() => setStep(1)}>
                      <Pencil size={14} aria-hidden="true" />
                      {bn ? 'সম্পাদনা' : 'Edit'}
                    </button>
                  </div>
                }
              >
                <dl className="payment-review__rows">
                  <div>
                    <dt>{t.payer}</dt>
                    <dd>{bn ? taxpayerProfile.nameBn : taxpayerProfile.nameEn}</dd>
                  </div>
                  <div>
                    <dt>{t.tin}</dt>
                    <dd className="font-mono-plex text-taxpay-dark break-all">{taxpayerProfile.tin}</dd>
                  </div>
                  <div>
                    <dt>{bn ? 'কর অঞ্চল' : 'Tax zone'}</dt>
                    <dd data-testid="wizard-review-zone">{taxpayerProfile.taxZone?.trim() || (bn ? 'পাওয়া যায়নি' : 'Not available')}</dd>
                  </div>
                  <div>
                    <dt>{bn ? 'কর সার্কেল' : 'Tax circle'}</dt>
                    <dd data-testid="wizard-review-circle">{taxpayerProfile.taxCircle?.trim() || (bn ? 'পাওয়া যায়নি' : 'Not available')}</dd>
                  </div>
                </dl>
              </PaymentPayerDetails>

              {/* Gateway choices */}
              <section className="payment-review__panel payment-wizard-review__channel space-y-3">
                <label className="block text-sm font-bold uppercase tracking-wider text-slate-700">
                  {t.channel}
                </label>
                <div className="grid grid-cols-1 min-[360px]:grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2" role="group" aria-label={t.channel}>
                  {[
                    { id: 'BKASH', label: 'bKash MFS' },
                    { id: 'NAGAD', label: 'Nagad MFS' },
                    { id: 'ROCKET', label: 'Rocket DBBL' },
                    { id: 'SONALI_E_SHEBA', label: 'Sonali Bank' },
                    { id: 'A_CHALLAN_CARD', label: 'Cards' },
                    { id: 'BEFTN_RTGS', label: 'BEFTN Bank' }
                  ].map(gw => (
                    <button
                      key={gw.id}
                      type="button"
                      onClick={() => setPaymentMethod(gw.id as any)}
                      aria-pressed={paymentMethod === gw.id}
                      className={`min-h-11 p-2.5 rounded-lg border text-sm font-semibold cursor-pointer text-center ${
                        paymentMethod === gw.id
                          ? 'bg-taxpay-primary text-white border-taxpay-primary'
                          : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700'
                      }`}
                    >
                      {gw.label}
                    </button>
                  ))}
                </div>
              </section>

              <div className="flex flex-wrap justify-between gap-2 pt-1">
                <button
                  disabled={isProcessing}
                  onClick={() => setStep(2)}
                  className="min-h-11 px-4 py-2 border border-slate-300 rounded-lg text-sm font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer flex items-center gap-1.5"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{t.back}</span>
                </button>
                <button
                  disabled={isProcessing}
                  onClick={handleExecutePayment}
                  className="min-h-11 px-6 py-3 bg-amber-400 hover:bg-amber-300 text-taxpay-dark font-bold rounded-lg text-sm sm:text-sm flex items-center gap-2 cursor-pointer shadow-md disabled:opacity-50"
                >
                  {isProcessing ? (
                    <span>{t.running}</span>
                  ) : (
                    <>
                      <CreditCard className="w-4 h-4 text-taxpay-dark" />
                      <span>{t.runSimulation} · {formatCurrency(totalAmount, language)}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
