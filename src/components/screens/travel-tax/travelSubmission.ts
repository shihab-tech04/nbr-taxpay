import {
  TRAVEL_TAX_YEAR,
  travelTaxRateEvidence,
  type TravelMode,
  type TravelPassenger,
} from '../../../data/travelTax2026';
import { getConfirmedReceipt } from '../../../services/confirmedPaymentCertificate';
import { persistSimulatedPayment, type StoryPaymentAcknowledgement } from '../../../services/simulatedPaymentStory';
import type { PendingTravelPayment } from '../../../services/travelPendingPayment';
import { matchesConfirmedTravelTaxReceipt } from '../../../services/travelTaxReceiptReadback';
import type { ChallanReceipt } from '../../../types/tax';

export function buildPendingTravelPaymentPayload(params: {
  paymentNonce: string;
  storySessionId: string;
  totalAmount: number;
  sourcePaymentId: string | null;
  passengers: TravelPassenger[];
  paymentMethod: ChallanReceipt['paymentMethod'] | null;
  paymentChannel: 'NOW' | 'OTC' | null;
  receipt: ChallanReceipt;
  phone: string;
  mode: TravelMode;
  selectedPort: string;
  destination: string;
  travelDate: string;
  unitRate: number;
}): PendingTravelPayment {
  return {
    idempotencyKey: params.paymentNonce,
    sessionId: params.storySessionId,
    service: 'TRAVEL_TAX',
    amountMinor: Math.round(params.totalAmount * 100),
    details: {
      ...(params.sourcePaymentId ? { sourcePaymentId: params.sourcePaymentId } : {}),
      payerName: params.passengers[0].name.trim(),
      assessmentYear: TRAVEL_TAX_YEAR,
      paymentMethod: params.paymentMethod,
      paymentChannel: params.paymentChannel,
      receiptReference: params.receipt.tokenNumber,
      receiptMobile: params.phone,
      travelMode: params.mode,
      departurePort: params.selectedPort,
      destination: params.destination.trim(),
      travelDate: params.travelDate,
      economicCode: params.receipt.travelDetails?.economicCode ?? '',
      travelRateEvidence: travelTaxRateEvidence(params.mode, params.unitRate),
      passengers: params.receipt.travelDetails?.passengers,
      lines: params.receipt.items,
      receiptSnapshot: params.receipt,
    },
  };
}

export async function persistTravelPaymentPreview(
  request: PendingTravelPayment,
  pendingPaymentKey: string,
): Promise<{
  stored: ChallanReceipt;
  officeSyncStatus: StoryPaymentAcknowledgement['officeSyncStatus'] | null;
}> {
  try { sessionStorage.setItem(pendingPaymentKey, JSON.stringify(request)); } catch { /* noop */ }
  const ack = await persistSimulatedPayment(request);
  const recorded = await getConfirmedReceipt(ack.id);
  if (!matchesConfirmedTravelTaxReceipt(request.details.receiptSnapshot, recorded, ack.id)) {
    throw new Error('Travel Tax receipt does not match the saved Taxpayer payment');
  }
  const officeSyncStatus = ack.officeSyncStatus ?? (ack.mirrored ? 'SYNCED' : null);
  if (officeSyncStatus !== 'PENDING') {
    try { sessionStorage.removeItem(pendingPaymentKey); } catch { /* noop */ }
  }
  return { stored: recorded, officeSyncStatus };
}
