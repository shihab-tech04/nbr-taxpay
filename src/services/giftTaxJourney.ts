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
): GiftTaxJourney | null {
  // Invalid or absent estimates must never accidentally enter the zero-tax path.
  if (payableMinor === null || !Number.isSafeInteger(payableMinor) || payableMinor < 0) return null;
  const positive = payableMinor > 0;
  // Positive estimates always collect the declared role and receipt details,
  // even when a linked account already supplies some or all of those values.
  const needsPayer = positive;
  return {
    stages: needsPayer ? ['parties', 'gift', 'payer', 'preview'] : ['parties', 'gift', 'preview'],
    nextAfterGift: needsPayer ? 'payer' : 'preview',
    previewAction: positive ? 'make-payment' : 'generate-certificate',
    showPaymentRemarks: positive,
  };
}
