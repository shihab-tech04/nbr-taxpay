import type { TaxpayerTinProfile } from '../contracts/taxpayerTinProfile';
import type { GiftTaxDeclaredRole } from '../components/screens/GiftTaxRoleExemptionControls';
import { isOptionalReceiptEmailValid } from './receiptEmail';

export interface GiftTaxFacilitatorAccountDetails {
  name: string;
  tin: string;
  mobile: string;
  email: string;
}

export interface GiftTaxPayerPresentationInput {
  signedIn: boolean;
  declaredRole: GiftTaxDeclaredRole;
  selectedDonor: { tin: string; name: string } | null;
  ownTin: string | null;
  ownPayerName: string;
  /** Existing verified registration record for the signed-in account only. */
  verifiedProfile: TaxpayerTinProfile | null;
}

export interface GiftTaxPayerPresentation {
  selectedDonorMatchesProfile: boolean;
  selectedDonorMatchesRegistration: boolean;
  donorRoleIdentityMismatch: boolean;
  payerProfileBound: boolean;
  suggestedName: string;
  suggestedTin: string;
  suggestedPhone: string;
  suggestedEmail: string;
  readOnlyName: boolean;
  readOnlyTin: boolean;
  readOnlyPhone: boolean;
  readOnlyEmail: boolean;
  /** Populated only for a logged-in facilitator with complete verified account binding. */
  facilitatorAccountDetails: GiftTaxFacilitatorAccountDetails | null;
  /** True when signed-in facilitator has no authoritative registration profile binding. */
  facilitatorBindingUnavailable: boolean;
}

const VALID_BD_MOBILE = /^01[3-9]\d{8}$/;
const VALID_TIN = /^\d{12,13}$/;

export function deriveGiftTaxPayerPresentation(
  input: GiftTaxPayerPresentationInput,
): GiftTaxPayerPresentation {
  const {
    signedIn,
    declaredRole,
    selectedDonor,
    ownTin,
    ownPayerName,
    verifiedProfile,
  } = input;

  const selectedDonorMatchesProfile = Boolean(
    signedIn && ownTin && selectedDonor?.tin === ownTin,
  );
  const selectedDonorMatchesRegistration = Boolean(
    selectedDonorMatchesProfile &&
      verifiedProfile &&
      verifiedProfile.tin === selectedDonor?.tin,
  );

  const verifiedName = verifiedProfile?.taxpayerName?.trim() ?? '';
  const verifiedTin = verifiedProfile?.tin?.trim() ?? '';
  const rawVerifiedMobile = verifiedProfile?.mobileNumber?.trim() ?? '';
  const rawVerifiedEmail = verifiedProfile?.emailAddress?.trim() ?? '';
  const verifiedPhone = VALID_BD_MOBILE.test(rawVerifiedMobile) ? rawVerifiedMobile : '';
  const verifiedEmail =
    rawVerifiedEmail && isOptionalReceiptEmailValid(rawVerifiedEmail)
      ? rawVerifiedEmail
      : '';

  if (declaredRole === 'facilitator') {
    if (!signedIn) {
      return {
        selectedDonorMatchesProfile,
        selectedDonorMatchesRegistration,
        donorRoleIdentityMismatch: false,
        payerProfileBound: false,
        suggestedName: '',
        suggestedTin: '',
        suggestedPhone: '',
        suggestedEmail: '',
        readOnlyName: false,
        readOnlyTin: false,
        readOnlyPhone: false,
        readOnlyEmail: false,
        facilitatorAccountDetails: null,
        facilitatorBindingUnavailable: false,
      };
    }

    const hasVerifiedFacilitatorIdentity =
      verifiedName.length >= 2 && VALID_TIN.test(verifiedTin);

    if (!hasVerifiedFacilitatorIdentity) {
      // Never invent facilitator profile values, substitute donor identity, or permit manual substitution.
      return {
        selectedDonorMatchesProfile,
        selectedDonorMatchesRegistration,
        donorRoleIdentityMismatch: false,
        payerProfileBound: false,
        suggestedName: '',
        suggestedTin: '',
        suggestedPhone: '',
        suggestedEmail: '',
        readOnlyName: true,
        readOnlyTin: true,
        readOnlyPhone: true,
        readOnlyEmail: true,
        facilitatorAccountDetails: null,
        facilitatorBindingUnavailable: true,
      };
    }

    const completeVerifiedAccount = Boolean(verifiedPhone);
    return {
      selectedDonorMatchesProfile,
      selectedDonorMatchesRegistration,
      donorRoleIdentityMismatch: false,
      payerProfileBound: true,
      suggestedName: verifiedName,
      suggestedTin: verifiedTin,
      suggestedPhone: verifiedPhone,
      suggestedEmail: verifiedEmail,
      readOnlyName: true,
      readOnlyTin: true,
      readOnlyPhone: Boolean(verifiedPhone),
      readOnlyEmail: Boolean(verifiedEmail),
      facilitatorAccountDetails: completeVerifiedAccount
        ? {
            name: verifiedName,
            tin: verifiedTin,
            mobile: verifiedPhone,
            email: verifiedEmail,
          }
        : null,
      facilitatorBindingUnavailable: false,
    };
  }

  // Donor role: logged-in matching donor is read-only; logged-out donor keeps
  // retrieved identity read-only and missing mandatory contact fields editable.
  const donorRoleIdentityMismatch = Boolean(signedIn && !selectedDonorMatchesProfile);
  const payerProfileBound = Boolean(signedIn && selectedDonorMatchesProfile);
  const selectedDonorName = selectedDonor?.name ?? '';
  const suggestedName = signedIn
    ? selectedDonorMatchesProfile
      ? ownPayerName || selectedDonorName
      : selectedDonorName
    : selectedDonorName;
  const suggestedTin = selectedDonor?.tin ?? '';
  const suggestedPhone = payerProfileBound ? verifiedPhone : '';
  const suggestedEmail = payerProfileBound ? verifiedEmail : '';

  return {
    selectedDonorMatchesProfile,
    selectedDonorMatchesRegistration,
    donorRoleIdentityMismatch,
    payerProfileBound,
    suggestedName,
    suggestedTin,
    suggestedPhone,
    suggestedEmail,
    readOnlyName: Boolean(suggestedName),
    readOnlyTin: Boolean(suggestedTin),
    readOnlyPhone: Boolean(suggestedPhone),
    readOnlyEmail: Boolean(suggestedEmail),
    facilitatorAccountDetails: null,
    facilitatorBindingUnavailable: false,
  };
}

export interface GiftTaxPayerLabels {
  heading: string;
  previewHeading: string;
  nameLabel: string;
  tinLabel: string;
  phoneLabel: string;
  emailLabel: string;
  previewEmailLabel: string;
  searchLabel: string;
  continueLabel: string;
}

export function giftTaxPayerLabels(
  declaredRole: GiftTaxDeclaredRole,
  language: 'en' | 'bn',
): GiftTaxPayerLabels {
  const bn = language === 'bn';
  if (declaredRole === 'facilitator') {
    return bn
      ? {
          heading: 'সহায়তাকারীর তথ্য',
          previewHeading: 'সহায়তাকারীর তথ্য',
          nameLabel: 'সহায়তাকারীর নাম',
          tinLabel: 'সহায়তাকারীর টিআইএন',
          phoneLabel: 'সহায়তাকারীর মোবাইল নম্বর',
          emailLabel: 'সহায়তাকারীর ইমেইল (ঐচ্ছিক)',
          previewEmailLabel: 'সহায়তাকারীর ইমেইল',
          searchLabel: 'সহায়তাকারীর টিআইএন খুঁজুন',
          continueLabel: 'সহায়তাকারীর তথ্যে এগিয়ে যান',
        }
      : {
          heading: 'Facilitator details',
          previewHeading: 'Facilitator information',
          nameLabel: 'Facilitator name',
          tinLabel: 'Facilitator TIN',
          phoneLabel: 'Facilitator mobile number',
          emailLabel: 'Facilitator email (optional)',
          previewEmailLabel: 'Facilitator email',
          searchLabel: 'Search facilitator TIN',
          continueLabel: 'Continue to facilitator details',
        };
  }
  return bn
    ? {
        heading: 'পরিশোধকারীর তথ্য',
        previewHeading: 'পরিশোধকারীর তথ্য',
        nameLabel: 'পরিশোধকারীর নাম',
        tinLabel: 'পরিশোধকারীর টিআইএন',
        phoneLabel: 'মোবাইল নম্বর',
        emailLabel: 'ইমেইল ঠিকানা (ঐচ্ছিক)',
        previewEmailLabel: 'ইমেইল ঠিকানা',
        searchLabel: 'পরিশোধকারীর টিআইএন খুঁজুন',
        continueLabel: 'পরিশোধকারীর তথ্যে এগিয়ে যান',
      }
    : {
        heading: 'Payer details',
        previewHeading: 'Payer information',
        nameLabel: 'Payer name',
        tinLabel: 'Payer TIN',
        phoneLabel: 'Mobile number',
        emailLabel: 'Email address (optional)',
        previewEmailLabel: 'Email address',
        searchLabel: 'Search payer TIN',
        continueLabel: 'Continue to payer details',
      };
}

export interface GiftTaxPayerDraftValues {
  payerName: string;
  payerTin: string;
  receiptPhone: string;
  receiptEmail: string;
}

/**
 * Reconciles Step 5 payer/facilitator draft fields against the derived presentation.
 * Clears stale contact fields when identity binding is unavailable or mismatched,
 * syncs authoritative/retrieved read-only values, and preserves user-editable fields.
 */
export function syncGiftTaxPayerDraft(
  current: GiftTaxPayerDraftValues,
  presentation: GiftTaxPayerPresentation,
): GiftTaxPayerDraftValues {
  if (presentation.facilitatorBindingUnavailable || presentation.donorRoleIdentityMismatch) {
    return {
      payerName: presentation.suggestedName,
      payerTin: presentation.suggestedTin,
      receiptPhone: presentation.suggestedPhone,
      receiptEmail: presentation.suggestedEmail,
    };
  }
  return {
    payerName: presentation.suggestedName || (presentation.readOnlyName ? '' : current.payerName),
    payerTin: presentation.suggestedTin || (presentation.readOnlyTin ? '' : current.payerTin),
    receiptPhone: presentation.suggestedPhone || (presentation.readOnlyPhone ? '' : current.receiptPhone),
    receiptEmail: presentation.suggestedEmail || (presentation.readOnlyEmail ? '' : current.receiptEmail),
  };
}

