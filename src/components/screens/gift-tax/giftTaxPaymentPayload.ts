import {makeSingleRecipientSnapshot} from '../../../contracts/singleRecipientPaymentIdentity';
import type {GiftTaxPaymentInput} from '../../../services/giftTaxPaymentGateway';
import type {GiftTaxDeclaredRole} from '../GiftTaxRoleExemptionControls';
import type {Person} from './helpers';

export function buildGiftTaxPaymentInput(params: {
  donor: Person;
  donee: Person;
  giftMinor: number;
  taxMinor: number;
  dateOfGift: string;
  remarks: string;
  idempotencyKey: string;
  previousAttemptSnapshot?: GiftTaxPaymentInput['recipientIdentitySnapshot'];
  isNewAttempt: boolean;
  committedDoneeTag: string;
  committedDoneeRelationship: string;
  committedDoneeOther: string;
  donorTaxZone: string | null;
  donorTaxCircle: string | null;
  donorTaxRange: string | null;
  jurisdictionSource: 'REGISTRATION' | 'DEMO_FIXTURE' | 'UNAVAILABLE';
  relationshipExempt: boolean;
  claimRequested: boolean;
  declaredRole: GiftTaxDeclaredRole;
  payerName: string;
  receiptPhone: string;
  receiptEmail: string;
  payerTin: string;
}): GiftTaxPaymentInput {
  return {
    donor: {tin: params.donor.tin, name: params.donor.name},
    ...(params.isNewAttempt
      ? {recipientIdentitySnapshot: makeSingleRecipientSnapshot(params.donor.tin, params.donor.name)}
      : params.previousAttemptSnapshot
        ? {recipientIdentitySnapshot: params.previousAttemptSnapshot}
        : {}),
    donee: {
      tin: params.donee.tin,
      name: params.donee.name,
      tag: params.committedDoneeTag as GiftTaxPaymentInput['donee']['tag'],
      relationship: params.committedDoneeRelationship || null,
      otherLabel: params.committedDoneeTag === 'others' ? params.committedDoneeOther.trim() : null,
    },
    giftAmountMinor: params.giftMinor,
    estimatedTaxMinor: params.taxMinor,
    description: '',
    giftDate: params.dateOfGift,
    remarks: params.taxMinor > 0 ? params.remarks : '',
    idempotencyKey: params.idempotencyKey,
    donorJurisdiction: {
      zone: params.donorTaxZone,
      circle: params.donorTaxCircle,
      range: params.donorTaxRange,
      source: params.jurisdictionSource,
    },
    relationshipClaim: params.relationshipExempt ? 'confirmed_sample' : params.claimRequested ? 'requested' : 'not_claimed',
    ...(params.taxMinor > 0
      ? {
          declaredRole: params.declaredRole,
          payer: {
            name: params.payerName.trim(),
            phone: params.receiptPhone,
            email: params.receiptEmail.trim(),
            noticeReference: '',
            tin: params.payerTin,
          },
        }
      : {}),
  };
}
