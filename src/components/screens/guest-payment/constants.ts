import type { PaymentCategory } from '../../../types/tax';
import type { PaymentFormDraft } from '../../../services/accountPaymentFormDrafts';
import type { PaymentReuse } from '../../../services/paymentReuse';
import type { PaymentBeneficiaryPrefill } from '../../../services/taxState';

export const GUEST_COPY = {
  en: {
    withholdingMode: 'Withholding agent mode',
    publicPortal: 'Public guest portal',
    sourceTaxTitle: 'Source Tax Deposit (TDS / TCS)',
    paymentTitle: 'Guest Income Tax Payment',
    intro: 'Enter the details to prepare your payment.',
    selectedPurpose: 'Selected purpose',
    underReview: 'Under review',
    stepOf: (step: number) => `Step ${step} of 4`,
    steps: ['Taxpayer', 'Payment details', 'Review', 'Status'],
    tinPlaceholder: 'e-TIN',
    tinHint: 'Enter the 12-digit taxpayer identification number.',
    payerName: 'Payer legal name',
    payerNamePlaceholder: 'Your full name',
    year: 'Assessment year',
    zoneCircle: 'Taxes zone & circle',
    zone: 'Taxes Zone',
    circle: 'Taxes circle',
    range: 'Tax range',
    mobile: 'Mobile number (optional)',
    mobilePlaceholder: 'Contact number',
    email: 'Email address (optional)',
    deducteeDetails: 'Deductee (supplier / beneficiary) particulars',
    deducteeTin: 'Deductee TIN',
    deducteeTinPlaceholder: 'Beneficiary vendor 12-digit TIN',
    deducteeName: 'Deductee entity name',
    deducteeNamePlaceholder: 'Beneficiary supplier / contractor name',
    legalNote: 'Withholding credits require deductee ownership and reconciliation.',
    representativeCheck: 'I am an authorized legal representative paying on behalf of this taxpayer',
    representativeName: 'Representative name',
    representativeNamePlaceholder: 'Lawyer / CA / authorized relative',
    representativeTin: 'Representative TIN',
    representativeTinPlaceholder: 'Representative 12-digit TIN',
    continueHead: 'Continue to Payment Head',
    category: 'Payment category',
    selectHead: (count: number) => `Select master payment head (${count} available in category)`,
    searchHead: 'Search by payment head or code…',
    blocked: 'Unavailable',
    act: 'Act',
    legacy: 'Legacy',
    note: 'Note',
    amountBreakdown: 'Payment amount breakdown (৳)',
    taxAmount: 'Tax amount (৳)',
    penalty: 'Penalty (৳)',
    surcharge: 'Surcharge (৳)',
    interest: 'Interest (৳)',
    remarks: 'Payment remarks / Invoice reference (Optional)',
    remarksPlaceholder: 'e.g. Assessment order #190 / Salary withholding month Oct 2026',
    total: 'Total payable amount:',
    draft: 'Plan as a private draft',
    continueReview: 'Continue to Review',
    back: 'Back',
    backToHead: 'Back to payment head',
    reviewTitle: 'Payment summary',
    payer: 'Payer name',
    jurisdiction: 'Jurisdiction',
    headTitle: 'Payment head',
    unspecified: 'Unspecified',
    grandTotal: 'Total amount (৳)',
    channel: 'Payment method',
    noFee: 'No fee',
    directTreasury: 'Treasury route',
    govSwitch: 'Payment gateway',
    anotherPayment: 'Start another payment',
    invalidTin: 'Enter the taxpayer’s 12-digit TIN.',
    requiredPayer: 'Enter the payer’s full legal name.',
    requiredRepresentative: 'Enter the representative’s name and TIN to continue.',
    requiredDeductee: 'Enter the deductee (supplier or beneficiary) TIN for this source-tax payment.',
    requiredHead: 'Select an available payment head.',
    blockedHead: (id: number) => `Payment head #${id} is blocked for owner review and cannot be selected for this payment flow.`,
    positiveAmount: 'Enter an amount greater than zero for each selected payment head.',
  },
  bn: {
    withholdingMode: 'উৎসে কর কর্তনকারীর মোড',
    publicPortal: 'পাবলিক অতিথি পোর্টাল',
    sourceTaxTitle: 'উৎসে কর জমা (টিডিএস / টিসিএস)',
    paymentTitle: 'অতিথি আয়কর পরিশোধ',
    intro: 'পেমেন্ট প্রস্তুত করতে প্রয়োজনীয় তথ্য দিন।',
    selectedPurpose: 'নির্বাচিত উদ্দেশ্য',
    underReview: 'পর্যালোচনাধীন',
    stepOf: (step: number) => `ধাপ ${step} / ৪`,
    steps: ['করদাতা', 'পরিশোধের বিবরণ', 'পর্যালোচনা', 'অবস্থা'],
    tinPlaceholder: 'ই-টিআইএন',
    tinHint: '১২ সংখ্যার করদাতা শনাক্তকরণ নম্বর লিখুন।',
    payerName: 'পরিশোধকারীর নাম',
    payerNamePlaceholder: 'আপনার পূর্ণ নাম',
    year: 'করবর্ষ',
    zoneCircle: 'কর অঞ্চল ও সার্কেল',
    zone: 'কর অঞ্চল',
    circle: 'কর সার্কেল',
    range: 'কর রেঞ্জ',
    mobile: 'মোবাইল নম্বর (ঐচ্ছিক)',
    mobilePlaceholder: 'যোগাযোগ নম্বর',
    email: 'ইমেইল ঠিকানা (ঐচ্ছিক)',
    deducteeDetails: 'কর কর্তনগ্রহীতা (সরবরাহকারী / সুবিধাভোগী) তথ্য',
    deducteeTin: 'কর কর্তনগ্রহীতার টিআইএন',
    deducteeTinPlaceholder: 'সুবিধাভোগী বিক্রেতার ১২ সংখ্যার টিআইএন',
    deducteeName: 'কর কর্তনগ্রহীতা প্রতিষ্ঠানের নাম',
    deducteeNamePlaceholder: 'সুবিধাভোগী সরবরাহকারী / ঠিকাদারের নাম',
    legalNote: 'উৎসে কর ক্রেডিটের জন্য কর কর্তনগ্রহীতার মালিকানা ও সমন্বয় যাচাই প্রয়োজন।',
    representativeCheck: 'আমি এই করদাতার পক্ষে পরিশোধকারী অনুমোদিত আইনগত প্রতিনিধি',
    representativeName: 'প্রতিনিধির নাম',
    representativeNamePlaceholder: 'আইনজীবী / সিএ / অনুমোদিত আত্মীয়',
    representativeTin: 'প্রতিনিধির টিআইএন',
    representativeTinPlaceholder: 'প্রতিনিধির ১২ সংখ্যার টিআইএন',
    continueHead: 'পেমেন্ট খাতে এগিয়ে যান',
    category: 'পেমেন্টের শ্রেণি',
    selectHead: (count: number) => `মাস্টার পেমেন্ট খাত নির্বাচন করুন (এই শ্রেণিতে ${count}টি)`,
    searchHead: 'খাতের নাম বা কোড দিয়ে খুঁজুন…',
    blocked: 'নির্বাচনযোগ্য নয়',
    act: 'আইন',
    legacy: 'পূর্ববর্তী আইন',
    note: 'নোট',
    amountBreakdown: 'পেমেন্টের পরিমাণের হিসাব (টাকা)',
    taxAmount: 'কর (৳)',
    penalty: 'জরিমানা (৳)',
    surcharge: 'সারচার্জ (৳)',
    interest: 'সুদ (৳)',
    remarks: 'পেমেন্টের মন্তব্য / ইনভয়েস রেফারেন্স (ঐচ্ছিক)',
    remarksPlaceholder: 'যেমন: কর নির্ধারণ আদেশ #১৯০ / অক্টোবর ২০২৬-এর বেতন থেকে কর কর্তন',
    total: 'মোট প্রদেয় অর্থ:',
    draft: 'ব্যক্তিগত খসড়া হিসেবে পরিকল্পনা করুন',
    continueReview: 'পর্যালোচনায় এগিয়ে যান',
    back: 'পূর্ববর্তী ধাপ',
    backToHead: 'পেমেন্ট খাতে ফিরুন',
    reviewTitle: 'পেমেন্টের সারসংক্ষেপ',
    payer: 'করদাতার নাম',
    jurisdiction: 'এখতিয়ার',
    headTitle: 'পেমেন্ট খাত',
    unspecified: 'উল্লেখ করা হয়নি',
    grandTotal: 'মোট অর্থ (টাকা)',
    channel: 'পেমেন্ট মাধ্যম',
    noFee: 'কোনো ফি নেই',
    directTreasury: 'ট্রেজারি রুট',
    govSwitch: 'পেমেন্ট গেটওয়ে',
    anotherPayment: 'আরেকটি পেমেন্ট শুরু করুন',
    invalidTin: 'করদাতার ১২ সংখ্যার টিআইএন লিখুন।',
    requiredPayer: 'করদাতার পূর্ণ আইনগত নাম দিন।',
    requiredRepresentative: 'এগোতে প্রতিনিধির নাম ও টিআইএন দিন।',
    requiredDeductee: 'এই উৎসে কর জমার জন্য কর কর্তনগ্রহীতা (সরবরাহকারী বা সুবিধাভোগী)-এর টিআইএন দিন।',
    requiredHead: 'নির্বাচনযোগ্য একটি পেমেন্ট খাত নির্বাচন করুন।',
    blockedHead: (id: number) => `পেমেন্ট খাত #${id} পর্যালোচনাধীন; এখন এটি নির্বাচন করা যাবে না।`,
    positiveAmount: 'প্রতিটি নির্বাচিত খাতের জন্য শূন্যের বেশি অর্থ দিন।',
  },
} as const;

export type GuestErrorField =
  | 'payerChoice'
  | 'tin'
  | 'payerName'
  | 'payerTin'
  | 'phone'
  | 'email'
  | 'paymentRemarks'
  | 'incomeTaxType'
  | 'headId'
  | 'assessmentYear'
  | 'taxAmount';

export const ERROR_ID = 'guest-payment-error';

export type LifecycleStage =
  | 'INITIATED'
  | 'AUTHORIZED'
  | 'ACS_REFERENCE_CREATED'
  | 'PROCESSING'
  | 'TREASURY_SETTLED'
  | 'NBR_LEDGER_POSTED'
  | 'CREDITED'
  | 'FAILED';

export type PaymentPhase = 'review' | 'processing' | 'pending-bank' | 'failed' | 'settled';

export const ONLINE_LIFECYCLE: LifecycleStage[] = [
  'INITIATED',
  'AUTHORIZED',
  'ACS_REFERENCE_CREATED',
  'PROCESSING',
  'TREASURY_SETTLED',
  'NBR_LEDGER_POSTED',
  'CREDITED',
];

export const BANK_LIFECYCLE: LifecycleStage[] = ['INITIATED', 'AUTHORIZED', 'ACS_REFERENCE_CREATED'];
// The current Story 1 endpoint accepts at most twelve digits of minor units.
export const MAX_STORY_AMOUNT_MINOR = BigInt(['999999', '999999'].join(''));
export const BANK_SETTLEMENT: LifecycleStage[] = ['PROCESSING', 'TREASURY_SETTLED', 'NBR_LEDGER_POSTED', 'CREDITED'];

// v11 IT_TYPES: descriptions and government accounting codes are independent
// of the legacy payment-head codes in the 170-row NBR law master.
export const INCOME_TAX_TYPES = [
  {
    id: 'NON_COMPANY' as const,
    shortEn: 'Person other than company',
    shortBn: 'কোম্পানি ব্যতীত ব্যক্তি',
    codes: '0111 → 1111101',
    en: 'Income tax payable by persons other than companies (old code: 0111; new code: 1111101)',
    bn: 'কোম্পানি ব্যতীত অন্য ব্যক্তি (person) কর্তৃক দেয় আয়কর (পুরাতন কোড: ০১১১; নতুন কোড: ১১১১১০১)',
  },
  {
    id: 'COMPANY' as const,
    shortEn: 'Company',
    shortBn: 'কোম্পানি',
    codes: '0101 → 1112101',
    en: 'Income tax payable by companies (old code: 0101; new code: 1112101)',
    bn: 'কোম্পানিসমূহ কর্তৃক দেয় আয়কর (পুরাতন কোড: ০১০১; নতুন কোড: ১১১২১০১)',
  },
] as const;

export const governmentAccountingCode = (
  category: PaymentCategory,
  taxType: 'NON_COMPANY' | 'COMPANY' | null,
): string | null => {
  if (!taxType) return null;
  if (category === 'ADVANCE_TAX') return taxType === 'COMPANY' ? '1112102' : '1111102';
  return taxType === 'COMPANY' ? '1112101' : '1111101';
};

export const statusLabels: Record<LifecycleStage, { en: string; bn: string }> = {
  INITIATED: { en: 'Payment request started', bn: 'পেমেন্টের অনুরোধ শুরু হয়েছে' },
  AUTHORIZED: { en: 'Request details prepared', bn: 'অনুরোধের তথ্য প্রস্তুত' },
  ACS_REFERENCE_CREATED: { en: 'Reference generated', bn: 'রেফারেন্স তৈরি হয়েছে' },
  PROCESSING: { en: 'Preparing payment record', bn: 'পেমেন্ট রেকর্ড প্রস্তুত হচ্ছে' },
  TREASURY_SETTLED: { en: 'Treasury settlement not verified', bn: 'ট্রেজারি নিষ্পত্তি যাচাই হয়নি' },
  NBR_LEDGER_POSTED: { en: 'Ledger entry not confirmed', bn: 'লেজার এন্ট্রি নিশ্চিত হয়নি' },
  CREDITED: { en: 'Tax credit not confirmed', bn: 'কর ক্রেডিট নিশ্চিত হয়নি' },
  FAILED: { en: 'Request declined', bn: 'অনুরোধ প্রত্যাখ্যাত' },
};

export interface GuestPaymentProps {
  isWithholdingMode?: boolean;
  embedded?: boolean;
  withAccount?: boolean;
  initialCategory?: PaymentCategory;
  /** Previously verified account-owned draft selected at Pay Tax entry. */
  initialDraft?: PaymentFormDraft;
  initialReuse?: PaymentReuse;
  /** Payer relationship is chosen before service selection in the Pay Tax modal. */
  initialForSelf?: boolean;
  initialBeneficiary?: PaymentBeneficiaryPrefill;
  onBackToService?: () => void;
  onManageBeneficiaries?: () => void;
  onStageChange?: (stage: 1 | 2 | 3 | 4) => void;
  onResultViewChange?: (view: 'result' | 'receipt' | 'certificate') => void;
  onCheckoutChange?: (checkout: boolean) => void;
  /** Register this step's header Back handler; unified Walk-in footer stays single-CTA. */
  registerHeaderBack?: (action: (() => void) | null) => void;
  /** New Home entry: preserve the existing payment engine but present three input steps. */
  unifiedFlow?: boolean;
}
