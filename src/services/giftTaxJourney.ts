/** Navigation only. Neither a role declaration nor this helper authorizes payer reuse,
 * determines eligibility, settles payment, or issues a certificate. The caller must
 * resolve the current calculation and mandatory payer details from existing contracts. */
export type GiftTaxJourneyStage = 'parties' | 'gift' | 'payer' | 'preview';
export type GiftTaxJourney = {
  stages: readonly GiftTaxJourneyStage[];
  nextAfterGift: 'payer' | 'preview';
  previewAction: 'generate-certificate' | 'make-payment';
  showPaymentRemarks: boolean;
};

export function deriveGiftTaxJourney(
  payableMinor: number | null,
  hasAuthorizedMandatoryPayerDetails: boolean,
): GiftTaxJourney | null {
  // Invalid or absent estimates must never accidentally enter the zero-tax path.
  if (payableMinor === null || !Number.isSafeInteger(payableMinor) || payableMinor < 0) return null;
  const positive = payableMinor > 0;
  const needsPayer = positive && !hasAuthorizedMandatoryPayerDetails;
  return {
    stages: needsPayer ? ['parties', 'gift', 'payer', 'preview'] : ['parties', 'gift', 'preview'],
    nextAfterGift: needsPayer ? 'payer' : 'preview',
    previewAction: positive ? 'make-payment' : 'generate-certificate',
    showPaymentRemarks: positive,
  };
}

/** When the donor changes to the linked account, a relationship declared for
 * the old donor cannot be reused. A distinct donee may be re-confirmed. */
export function linkedDonorRelationshipReset<T extends {tin: string}>(
  role: 'donor' | 'facilitator',
  linkedTin: string,
  previousDonorTin: string | undefined,
  donee: T | null,
): {candidate: T | null} | null {
  if (role !== 'donor' || previousDonorTin === linkedTin || !donee) return null;
  return {candidate: donee.tin === linkedTin ? null : donee};
}
