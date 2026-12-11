import { MASTER_PAYMENT_HEADS } from '../../../data/paymentHeads';
import { V11_PAYMENT_OPTIONS } from '../../../data/v11PaymentOptions';
import { formatCurrency } from '../../../services/numberFormat';
import { maskTinForDisplay } from '../../../services/tinDisplay';
import type { AppliedPreviewCorrection, PreviewCorrectionRecord } from '../../../services/previewCorrections';
import type { ChallanReceipt, CorrectionRequest, Language } from '../../../types/tax';

export type HistoricalCorrectionReference = {
  reference: string;
  year: string;
  amount: number;
  title: string;
};

export type FieldErrorMap = {
  challan?: string;
  allocation?: string;
  proposals?: string;
  reason?: string;
};

export type VisibleCorrection = CorrectionRequest & {
  simulationRecorded?: boolean;
  officeSyncState?: PreviewCorrectionRecord['officeSyncState'];
  reviewState?: PreviewCorrectionRecord['reviewState'];
  initiatedBy?: PreviewCorrectionRecord['initiatedBy'];
  requestedOutcome?: string | null;
  evidenceNote?: string | null;
  appliedCorrection?: AppliedPreviewCorrection | null;
};

export const activeProposedHeads = MASTER_PAYMENT_HEADS.filter((head) => head.status !== 'BLOCKED');

export const formatCorrectionTin = (rawTin: string): string => {
  const trimmed = rawTin.trim();
  if (!trimmed) return '';
  return /^\d{10,17}$/.test(trimmed) ? maskTinForDisplay(trimmed) : trimmed;
};

export const normalizeCorrectionYear = (year: string): string =>
  year.trim().replace(/^(\d{4})-(\d{2})$/, (_, start: string, end: string) => `${start}-${start.slice(0, 2)}${end}`);

export const headNameForCode = (code: string, language: Language, receipt?: ChallanReceipt): string => {
  const clean = code.trim();
  if (!clean) return '';
  const master = MASTER_PAYMENT_HEADS.find((h) => h.economicCode === clean);
  if (master) return language === 'bn' ? master.nameBn : master.nameEn;
  const v11 = V11_PAYMENT_OPTIONS.find((h) => h.economicCode === clean);
  if (v11) return language === 'bn' ? v11.nameBn : v11.nameEn;
  const line = receipt?.items?.find((i) => i.economicCode === clean);
  return line?.headNameEn ?? '';
};

export const correctionReceiptDescription = (r: ChallanReceipt, language: Language): string => {
  const tr = (en: string, bn: string) => (language === 'bn' ? bn : en);
  if (r.allocationItems?.length === 1) {
    return language === 'bn' ? r.allocationItems[0].paymentServiceBn : r.allocationItems[0].paymentServiceEn;
  }
  if (r.items?.[0]?.headNameEn) return r.items[0].headNameEn;
  if (r.items?.[0]?.economicCode) return headNameForCode(r.items[0].economicCode, language, r) || r.items[0].economicCode;
  return tr('Tax payment', 'কর পরিশোধ');
};

export const formatCorrectionAllocationText = (
  a: NonNullable<ChallanReceipt['allocationItems']>[number],
  language: Language,
): string => {
  const serviceLabel = language === 'bn' ? a.paymentServiceBn : a.paymentServiceEn;
  const tin = a.taxpayerTin ? formatCorrectionTin(a.taxpayerTin) : '';
  const amountLabel = formatCurrency(a.amountMinor / 100, language);
  return `${a.taxpayerName}${tin ? ` (${tin})` : ''} — ${serviceLabel} — ${a.assessmentYear} — ${amountLabel}`;
};
