import { loadBeneficiaries } from '../../../services/beneficiaries';
import { lookupSampleTaxpayer } from '../../../services/sampleTaxpayerLookup';
import type { Language } from '../../../types/tax';
import type { OtherTaxTaxpayer } from '../OtherTaxBatchComposer';
import type { GuestErrorField } from './constants';

export async function verifyCurrentSavedBeneficiaries(params: {
  ownerUid: string | null;
  tins: string[];
  confirmedOneTime: OtherTaxTaxpayer | null;
  signedInBeneficiarySelection: boolean;
  signedInProfileTin?: string;
}): Promise<boolean> {
  const { ownerUid, tins, confirmedOneTime, signedInBeneficiarySelection, signedInProfileTin } = params;
  if (!tins.length || tins.some(t => !t)) return false;
  const saved = await loadBeneficiaries(ownerUid, { forceFresh: true });
  const ownedListIds = new Set(saved.lists.map(list => list.id));
  const allowed = new Set(saved.people.filter(person => ownedListIds.has(person.list_id)).map(person => person.tin));
  if (confirmedOneTime) {
    const match = lookupSampleTaxpayer(confirmedOneTime.tin);
    if (
      !signedInBeneficiarySelection ||
      !match ||
      match.tin !== confirmedOneTime.tin ||
      match.nameEn !== confirmedOneTime.name ||
      !tins.includes(confirmedOneTime.tin) ||
      allowed.has(confirmedOneTime.tin) ||
      confirmedOneTime.tin === signedInProfileTin
    ) {
      return false;
    }
  }
  return tins.every(t => t === confirmedOneTime?.tin || t === signedInProfileTin || allowed.has(t));
}

export function classifyWalkInPayerConfirmError(
  message: string,
  language: Language,
): { message: string; field: GuestErrorField } | null {
  if (!/^(INVALID_WALKIN_PAYER_TIN|UNMATCHED_WALKIN_PAYER_TIN|UNCONFIRMED_WALKIN_PAYER)$/.test(message)) {
    return null;
  }
  return {
    field: 'payerTin',
    message:
      message === 'INVALID_WALKIN_PAYER_TIN'
        ? language === 'bn'
          ? 'পরিশোধকারীর টিআইএন ১২ বা ১৩ সংখ্যার হতে হবে। সংশোধন করুন অথবা ঐচ্ছিক ঘরটি খালি রাখুন।'
          : 'Payer TIN must contain 12 or 13 digits. Correct it or leave this optional field blank.'
        : message === 'UNMATCHED_WALKIN_PAYER_TIN'
          ? language === 'bn'
            ? 'পরিশোধকারীর টিআইএন নমুনা তালিকায় পাওয়া যায়নি। তথ্য আবার খুঁজুন অথবা ঘরটি খালি রাখুন।'
            : 'Payer TIN was not found in the sample list. Search again or leave this optional field blank.'
          : language === 'bn'
            ? 'পরিশোধকারীর নাম ও টিআইএন মিলছে না। আবার খুঁজে তথ্য নিশ্চিত করুন।'
            : 'Payer name and TIN do not match. Search and confirm the payer again.',
  };
}

export function classifySimulationConfirmError(
  error: unknown,
  language: Language,
): {
  validationBlocked: boolean;
  retryable: boolean;
  message: string;
} {
  const detail = error instanceof Error ? error.message : '';
  const validationBlocked = /^(Choose a saved demo beneficiary|Choose a demo beneficiary|INVALID_BENEFICIARY|AUTHORIZATION_REQUIRED|PROFILE_CAPABILITY_REQUIRED|SUBMISSION_FAILED|Simulation payment details are incomplete)/.test(
    detail,
  );
  const retryable =
    !validationBlocked &&
    (detail === 'SIMULATION_READBACK_PENDING' || detail === 'SIMULATION_SUBMISSION_PENDING' || error instanceof TypeError);
  const message = validationBlocked
    ? language === 'bn'
      ? 'সিমুলেশন সংরক্ষণ করা যায়নি। করদাতার তথ্য ও পেমেন্টের বিবরণ যাচাই করে আবার চেষ্টা করুন।'
      : 'The simulation could not be saved. Review the taxpayer and payment details before retrying.'
    : language === 'bn'
      ? 'সিমুলেশন সংরক্ষণের নিশ্চয়তা পাওয়া যায়নি। একই অনুরোধ আবার চেষ্টা করুন।'
      : 'Simulation confirmation is unavailable. Retry the same request.';
  return { validationBlocked, retryable, message };
}

export function classifyBatchConfirmError(
  error: unknown,
  language: Language,
): { validationBlocked: boolean; message: string } {
  const detail = error instanceof Error ? error.message : '';
  const validationBlocked = /^(Choose a saved demo beneficiary|A selected beneficiary|INVALID_BENEFICIARY|AUTHORIZATION_REQUIRED)/.test(
    detail,
  );
  const message = validationBlocked
    ? language === 'bn'
      ? 'নির্বাচিত করদাতা সংরক্ষিত তালিকায় নেই। তালিকাটি আবার লোড করে নির্বাচন করুন।'
      : 'Selected taxpayer is not in your saved list. Reload the list and select again.'
    : language === 'bn'
      ? 'কিছু পেমেন্ট রেকর্ড অপেক্ষমাণ। একই অনুরোধ আবার চেষ্টা করুন।'
      : 'Some payment records are pending. Retry the same request.';
  return { validationBlocked, message };
}

export function formatStartPaymentRequestError(error: unknown, language: Language): string {
  const detail = error instanceof Error ? error.message : '';
  if (detail === 'PAYMENT_DETAILS_TOO_LONG') {
    return language === 'bn'
      ? 'পেমেন্টের তথ্য অনেক দীর্ঘ। নাম বা রেফারেন্স ছোট করে আবার চেষ্টা করুন।'
      : 'Payment details are too long. Shorten the name or reference and try again.';
  }
  if (/^(INVALID_COMBINED|DUPLICATE_COMBINED|COMBINED_TOTAL_MISMATCH|INVALID_BENEFICIARY)/.test(detail)) {
    return language === 'bn'
      ? 'উপকারভোগী, কর খাত, করবর্ষ ও পরিমাণ যাচাই করে আবার চেষ্টা করুন।'
      : 'Check each beneficiary, payment head, assessment year and amount before retrying.';
  }
  return language === 'bn'
    ? 'পেমেন্টের অনুরোধ শুরু করা যায়নি। বিস্তারিত যাচাই করে আবার চেষ্টা করুন।'
    : 'The payment request could not start. Review the details and retry.';
}
