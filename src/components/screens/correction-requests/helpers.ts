import { MASTER_PAYMENT_HEADS } from '../../../data/paymentHeads';
import { V11_PAYMENT_OPTIONS } from '../../../data/v11PaymentOptions';
import { formatCurrency } from '../../../services/numberFormat';
import { maskTinForDisplay } from '../../../services/tinDisplay';
import { previewCorrectionStatus, type AppliedPreviewCorrection, type PreviewCorrectionRecord } from '../../../services/previewCorrections';
import {
  canonicalPaymentStatusLabel,
  formatReadablePaymentHead,
  resolveCaseLifecycleStatus,
} from '../../../services/paymentStatusLifecycle';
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
  paymentId?: string | null;
  caseKind?: PreviewCorrectionRecord['caseKind'];
  simulationRecorded?: boolean;
  officeSyncState?: PreviewCorrectionRecord['officeSyncState'];
  reviewState?: PreviewCorrectionRecord['reviewState'];
  reviewUpdatedAt?: string | null;
  initiatedBy?: PreviewCorrectionRecord['initiatedBy'];
  requestedOutcome?: string | null;
  evidenceNote?: string | null;
  appliedCorrection?: AppliedPreviewCorrection | null;
  localOnly?: boolean;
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

export const mapLocalRecipientCorrectionRow = (
  row: PreviewCorrectionRecord,
  taxpayerTin: string,
  taxpayerName: string,
): VisibleCorrection => ({
  id: row.id,
  paymentId: row.paymentId,
  caseKind: row.caseKind ?? 'CORRECTION_REVIEW',
  ticketNo: (row.caseKind === 'UNSOLICITED_PAYMENT_REPORT' ? 'SIM-RPT-' : 'SIM-CORR-') + row.id,
  challanNo: row.originalReference,
  taxpayerTin,
  taxpayerName,
  requestedBy: taxpayerName,
  requestDate: row.createdAt,
  lastUpdated: row.reviewUpdatedAt ?? row.createdAt,
  currentAssessmentYear: row.currentAY,
  proposedAssessmentYear: row.proposedAY,
  currentCircle: row.currentCircle,
  proposedCircle: row.proposedCircle,
  currentHeadCode: row.currentHeadCode,
  proposedHeadCode: row.proposedHeadCode,
  reason: row.reason,
  workflowStage: 'MAKER_SUBMITTED' as const,
  officeSyncState: row.officeSyncState,
  reviewState: row.reviewState,
  reviewUpdatedAt: row.reviewUpdatedAt ?? null,
  approverRemarks: row.reviewReason ?? undefined,
  localOnly: row.localOnly ?? true,
  makerRemarks: 'Local sample request only. No official petition or Revenue Officer workflow initiated.',
  ...(row.allocationId ? { targetAllocationId: row.allocationId } : {}),
});

export const filterCorrectionReferences = (params: {
  needle: string;
  selectedChallanNo: string;
  visibleHistorical: readonly HistoricalCorrectionReference[];
  visibleReceipts: readonly ChallanReceipt[];
  language: Language;
}) => {
  const q = params.needle.trim().toLocaleLowerCase();
  const filteredHistorical = params.visibleHistorical.filter(
    (r) =>
      !q ||
      r.reference === params.selectedChallanNo ||
      [r.reference, r.title, r.year, String(r.amount)].some((v) => v.toLocaleLowerCase().includes(q)),
  );
  const filteredReceipts = params.visibleReceipts.filter(
    (r) =>
      !q ||
      r.challanNo === params.selectedChallanNo ||
      [
        r.challanNo,
        r.paymentTransactionId ?? '',
        correctionReceiptDescription(r, params.language),
        r.assessmentYear,
        String(r.totalAmount),
      ].some((v) => v.toLocaleLowerCase().includes(q)),
  );
  return { filteredHistorical, filteredReceipts };
};

export const filterDisplayedCorrectionCases = (params: {
  displayedCorrections: readonly VisibleCorrection[];
  assessmentYear: string;
  caseSearch: string;
  language: Language;
}) => {
  const needle = params.caseSearch.trim().toLocaleLowerCase();
  const yearCases = params.displayedCorrections.filter(
    (c) => params.assessmentYear === 'all' || normalizeCorrectionYear(c.currentAssessmentYear) === normalizeCorrectionYear(params.assessmentYear),
  );
  const filteredCases = yearCases.filter(
    (c) =>
      !needle ||
      [
        c.ticketNo,
        c.challanNo,
        c.paymentId ?? '',
        formatReadablePaymentHead(c.currentHeadCode, params.language),
        canonicalPaymentStatusLabel(resolveCaseLifecycleStatus({
          caseKind: c.caseKind,
          officeSyncState: c.officeSyncState,
          reviewState: c.reviewState,
          localOnly: c.localOnly,
        }), params.language),
        c.simulationRecorded ? previewCorrectionStatus(c, params.language) : c.workflowStage,
        c.reason,
        c.currentAssessmentYear,
        c.proposedAssessmentYear,
      ].some((value) => String(value ?? '').toLocaleLowerCase().includes(needle)),
  );
  return { yearCases, filteredCases };
};
