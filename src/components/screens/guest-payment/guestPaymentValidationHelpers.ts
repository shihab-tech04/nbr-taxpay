import { isPaymentRemarksValid, paymentRemarksLimitMessage } from '../../../services/challanRemarks';
import { demoIncomeTaxTypeForTin } from '../../../services/demoIncomeTaxType';
import { lookupSampleTaxpayer } from '../../../services/sampleTaxpayerLookup';
import { MAX_COMBINED_ALLOCATIONS } from '../../../services/otherTaxCombinedPayment';
import { isOptionalReceiptEmailValid } from '../../../services/receiptEmail';
import { isSupportedBeneficiaryTin } from '../../../services/taxpayerTinValidation';
import { RETURN_HEAD_ID } from '../../../services/taxWithReturnContract';
import { findRestoredV11GuestNotice, type V11GuestNotice } from '../../../services/v11GuestInput';
import type { Language, PaymentCategory } from '../../../types/tax';
import {
  OTHER_TAX_YEARS,
  isOtherTaxHeadEligible,
  otherTaxAllocationTotal,
  type OtherTaxAllocation,
  type OtherTaxTaxpayer,
} from '../OtherTaxBatchComposer';
import type { GuestErrorField } from './constants';

export interface IdentityValidationFailure {
  valid: false;
  message: string;
  field: GuestErrorField;
  invalidBatchTaxpayerId?: string | null;
}

export interface IdentityValidationSuccess {
  valid: true;
  matchedReference: V11GuestNotice | null;
}

export function validateGuestIdentityState(params: {
  language: Language;
  unifiedFlow: boolean;
  unifiedAccountSelection: boolean;
  signedInProfilePresent: boolean;
  forSelf: boolean | null;
  selfLiabilityHasAdditionalRecipients: boolean;
  ownAccountTax: boolean;
  ownProfilePresent: boolean;
  signedInAccount: boolean;
  signedInBeneficiarySelection: boolean;
  isWithholdingMode: boolean;
  embedded: boolean;
  otherBatch: boolean;
  allowSyntheticDemoTin: boolean;
  taxpayerTin: string;
  batchTaxpayers: readonly OtherTaxTaxpayer[];
  confirmedOtherTaxTins: Record<string, string>;
  lastSearchedTin: string | null;
  receiptPhone: string;
  walkInPayerTin: string;
  confirmedWalkInPayer: ReturnType<typeof lookupSampleTaxpayer>;
  effectivePayerName: string;
  receiptEmail: string;
  noticeReference: string;
  category: PaymentCategory;
  invalidTinMessage: string;
  requiredPayerMessage: string;
}): IdentityValidationFailure | IdentityValidationSuccess {
  const { language, unifiedFlow, unifiedAccountSelection, signedInProfilePresent, forSelf } = params;
  if (unifiedAccountSelection && !signedInProfilePresent) {
    return { valid: false, message: language === 'bn' ? 'সংযুক্ত করদাতার তথ্য পাওয়া যায়নি।' : 'Linked taxpayer profile is unavailable.', field: 'tin' };
  }
  if (forSelf === null) {
    return { valid: false, message: language === 'bn' ? 'কার জন্য পরিশোধ করছেন নির্বাচন করুন।' : 'Choose who you are paying for.', field: 'payerChoice' };
  }
  if (params.selfLiabilityHasAdditionalRecipients) {
    return {
      valid: false,
      message: language === 'bn'
        ? 'এই খসড়ায় অন্য করদাতা রয়েছেন। তাঁদের তথ্য রাখতে ফিরে গিয়ে অন্য করদাতার কর পরিশোধ নির্বাচন করুন।'
        : 'This saved payment includes other taxpayers. Go back and choose Facilitate another taxpayer’s payment to keep their allocations.',
      field: 'tin',
    };
  }
  if (params.ownAccountTax && !params.ownProfilePresent) {
    return { valid: false, message: language === 'bn' ? 'এই অ্যাকাউন্টের সঙ্গে করদাতার তথ্য যুক্ত নেই।' : 'No taxpayer profile is linked to this account.', field: 'tin' };
  }
  if (!(params.ownAccountTax ? /^\d{12,13}$/.test(params.taxpayerTin) : isSupportedBeneficiaryTin(params.taxpayerTin, params.allowSyntheticDemoTin))) {
    return {
      valid: false,
      invalidBatchTaxpayerId: params.otherBatch ? 'primary' : null,
      message: params.allowSyntheticDemoTin
        ? (language === 'bn' ? '১২ সংখ্যার টিআইএন বা পরিচিত ১৩ সংখ্যার টিআইএন দিন।' : 'Enter a 12-digit TIN or a recognized 13-digit TIN.')
        : params.invalidTinMessage,
      field: 'tin',
    };
  }
  if (params.otherBatch) {
    if (unifiedFlow && params.batchTaxpayers.some(person => !demoIncomeTaxTypeForTin(person.tin))) {
      return { valid: false, message: language === 'bn' ? 'এক বা একাধিক করদাতার ধরন যাচাই করা যায়নি। এগোতে তাঁদের সরান।' : 'One or more taxpayer types are unverified. Remove those taxpayers to continue.', field: 'incomeTaxType' };
    }
    const seenTins = new Set<string>();
    const invalidPerson = params.batchTaxpayers.find(person => {
      const tinValid = person.id === 'primary' && params.ownAccountTax
        ? /^\d{12,13}$/.test(person.tin)
        : isSupportedBeneficiaryTin(person.tin, params.allowSyntheticDemoTin);
      if (!tinValid || seenTins.has(person.tin)) return true;
      seenTins.add(person.tin);
      return false;
    });
    if (invalidPerson) {
      return {
        valid: false,
        invalidBatchTaxpayerId: invalidPerson.id,
        message: params.allowSyntheticDemoTin
          ? (language === 'bn' ? 'প্রত্যেক করদাতার জন্য পৃথক ১২ সংখ্যার টিআইএন বা পরিচিত ১৩ সংখ্যার টিআইএন দিন।' : 'Enter a unique 12-digit TIN or recognized 13-digit TIN for each taxpayer.')
          : (language === 'bn' ? 'প্রত্যেক করদাতার আলাদা ১২ সংখ্যার টিআইএন দিন। নাম ঐচ্ছিক।' : 'Enter a different 12-digit TIN for each taxpayer. Names are optional.'),
        field: 'tin',
      };
    }
    if (!params.signedInAccount) {
      const unconfirmed = params.batchTaxpayers.find(person =>
        (forSelf === false || person.id !== 'primary') && params.confirmedOtherTaxTins[person.id] !== person.tin);
      if (unconfirmed) {
        return {
          valid: false,
          invalidBatchTaxpayerId: unconfirmed.id,
          message: language === 'bn'
            ? 'টিআইএন খুঁজে করদাতার তথ্য দেখে করদাতা যোগ করুন।'
            : 'Search the TIN, review the taxpayer details, then select Add taxpayer.',
          field: 'tin',
        };
      }
    }
  }
  if (params.embedded && !params.signedInAccount && lookupSampleTaxpayer(params.taxpayerTin) && params.lastSearchedTin !== params.taxpayerTin) {
    return { valid: false, message: language === 'bn' ? 'এগোনোর আগে টিআইএন খুঁজুন।' : 'Search this TIN before continuing.', field: 'tin' };
  }
  if (!unifiedFlow) {
    if (!/^01\d{9}$/.test(params.receiptPhone)) {
      return {
        valid: false,
        message: language === 'bn' ? 'রসিদের জন্য ১১ সংখ্যার মোবাইল নম্বর দিন।' : 'Enter an 11-digit Bangladeshi mobile number for the receipt.',
        field: 'phone',
      };
    }
    if (params.otherBatch && forSelf === false && !params.signedInAccount && params.walkInPayerTin && !params.confirmedWalkInPayer) {
      return {
        valid: false,
        message: language === 'bn'
          ? 'পরিশোধকারীর ১২ সংখ্যার টিআইএন খুঁজে মিল পাওয়ার পর নিশ্চিত করুন, অথবা খালি রাখুন।'
          : 'Search and confirm the payer’s matching 12-digit TIN, or leave it blank.',
        field: 'payerTin',
      };
    }
    if (!forSelf && !params.signedInAccount && params.effectivePayerName.trim().length < 2) {
      return { valid: false, message: params.requiredPayerMessage, field: 'payerName' };
    }
    if (!isOptionalReceiptEmailValid(params.receiptEmail)) {
      return { valid: false, message: language === 'bn' ? 'সঠিক ইমেইল ঠিকানা দিন অথবা খালি রাখুন।' : 'Enter a valid email address or leave it blank.', field: 'email' };
    }
    const matchedReference = !params.isWithholdingMode && !params.ownAccountTax && !params.signedInBeneficiarySelection
      ? findRestoredV11GuestNotice(params.taxpayerTin, params.noticeReference, params.category)
      : null;
    return { valid: true, matchedReference };
  }
  return { valid: true, matchedReference: null };
}

export function findBatchStep2ValidationMessage(params: {
  language: Language;
  unifiedFlow: boolean;
  batchValid: boolean;
  otherTaxLines: readonly OtherTaxAllocation[];
  batchTaxpayers: readonly OtherTaxTaxpayer[];
  missingBatchTaxpayer: OtherTaxTaxpayer | undefined;
}): string | null {
  const { language, unifiedFlow, batchValid, otherTaxLines, batchTaxpayers, missingBatchTaxpayer } = params;
  const invalid = otherTaxLines.find(line =>
    !(isOtherTaxHeadEligible(line.headId) || (unifiedFlow && line.headId === RETURN_HEAD_ID)) ||
    !OTHER_TAX_YEARS.some(year => year === line.assessmentYear) ||
    !batchTaxpayers.some(taxpayer => taxpayer.id === line.taxpayerId) ||
    otherTaxAllocationTotal([line]) === null);
  if (batchValid && !invalid) return null;
  if (otherTaxLines.length > MAX_COMBINED_ALLOCATIONS) {
    return language === 'bn'
      ? 'একটি পেমেন্টে সর্বোচ্চ ' + MAX_COMBINED_ALLOCATIONS + 'টি বণ্টন রাখা যাবে।'
      : 'This payment supports up to ' + MAX_COMBINED_ALLOCATIONS + ' allocation lines.';
  }
  if (otherTaxLines.length === 0) {
    return language === 'bn' ? 'এগোনোর আগে অন্তত একটি পরিশোধের খাত নির্বাচন করুন।' : 'Select at least one payment head to continue.';
  }
  if (invalid) {
    return language === 'bn'
      ? 'লাল রঙে চিহ্নিত খাতগুলোর করবর্ষ ও শূন্যের বেশি পরিমাণ পূরণ করুন।'
      : 'Correct the highlighted payment heads: each needs a valid assessment year and positive amount.';
  }
  if (missingBatchTaxpayer) {
    return language === 'bn'
      ? `করদাতা ${batchTaxpayers.indexOf(missingBatchTaxpayer) + 1}-এর জন্য অন্তত একটি খাত নির্বাচন করুন।`
      : `Select at least one payment head for taxpayer ${batchTaxpayers.indexOf(missingBatchTaxpayer) + 1}.`;
  }
  return language === 'bn' ? 'মোট পরিমাণ সীমার বাইরে। প্রতিটি পরিমাণ পরীক্ষা করুন।' : 'The combined amount is outside the supported limit. Review the amounts.';
}

export function validateFinalPayerDetailsState(params: {
  language: Language;
  paymentRemarks: string;
  accountContactPending: boolean;
  lockedAccountPreview: boolean;
  signedInProfilePresent: boolean;
  receiptPhone: string;
  forSelf: boolean | null;
  signedInAccount: boolean;
  effectivePayerName: string;
  requiredPayerMessage: string;
  effectiveReceiptEmail: string;
  otherBatch: boolean;
  unifiedFlow: boolean;
  walkInPayerTin: string;
  confirmedWalkInPayer: ReturnType<typeof lookupSampleTaxpayer>;
}): { ok: true } | { ok: false; skipError?: boolean; resetToStep1?: boolean; message?: string; field?: GuestErrorField } {
  const { language } = params;
  if (!isPaymentRemarksValid(params.paymentRemarks)) {
    return { ok: false, message: paymentRemarksLimitMessage(language), field: 'paymentRemarks' };
  }
  if (params.accountContactPending) {
    return { ok: false, skipError: true };
  }
  if (params.lockedAccountPreview && !params.signedInProfilePresent) {
    return {
      ok: false,
      resetToStep1: true,
      message: language === 'bn' ? 'সংযুক্ত করদাতার তথ্য পাওয়া যায়নি।' : 'Linked taxpayer profile is unavailable.',
      field: 'tin',
    };
  }
  if (!/^01\d{9}$/.test(params.receiptPhone)) {
    return {
      ok: false,
      message: language === 'bn' ? 'রসিদের জন্য ১১ সংখ্যার মোবাইল নম্বর দিন।' : 'Enter an 11-digit Bangladeshi mobile number for the receipt.',
      field: 'phone',
    };
  }
  if (params.forSelf === false && !params.signedInAccount && params.effectivePayerName.trim().length < 2) {
    return { ok: false, message: params.requiredPayerMessage, field: 'payerName' };
  }
  if (!isOptionalReceiptEmailValid(params.effectiveReceiptEmail)) {
    return {
      ok: false,
      message: language === 'bn' ? 'সঠিক ইমেইল ঠিকানা দিন অথবা খালি রাখুন।' : 'Enter a valid email address or leave it blank.',
      field: 'email',
    };
  }
  if (params.otherBatch && params.forSelf === false && !params.signedInAccount && params.walkInPayerTin &&
    (!(params.unifiedFlow ? /^\d{12,13}$/ : /^\d{12}$/).test(params.walkInPayerTin) || !params.confirmedWalkInPayer)) {
    return {
      ok: false,
      message: language === 'bn'
        ? 'পরিশোধকারীর টিআইএন খুঁজে নিশ্চিত করুন, অথবা খালি রাখুন।'
        : 'Search and confirm the payer TIN, or leave it blank.',
      field: 'payerTin',
    };
  }
  return { ok: true };
}
