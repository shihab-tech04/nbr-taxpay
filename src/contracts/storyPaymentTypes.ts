/** Shared payment story contract types and bounds used across simulation,
 * combined other-tax batching, and offline demo persistence without cycles. */
export type StoryPaymentInput = {
  idempotencyKey: string;
  sessionId: string;
  service: string;
  amountMinor: number;
  details: Record<string, unknown>;
};

export const MAX_COMBINED_ALLOCATIONS = 256;
