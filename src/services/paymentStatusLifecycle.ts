import { MASTER_PAYMENT_HEADS } from '../data/paymentHeads';
import { V11_PAYMENT_OPTIONS } from '../data/v11PaymentOptions';
import type { Language } from '../types/tax';

export type CanonicalPaymentStatus =
  | 'RECORDED'
  | 'REQUESTED_FOR_CORRECTION'
  | 'CORRECTION_APPROVED'
  | 'CORRECTION_REJECTED'
  | 'REPORTED'
  | 'REPORT_RESOLVED'
  | 'REPORT_REJECTED';

export const CANONICAL_PAYMENT_STATUS_ORDER: readonly CanonicalPaymentStatus[] = [
  'RECORDED',
  'REQUESTED_FOR_CORRECTION',
  'CORRECTION_APPROVED',
  'CORRECTION_REJECTED',
  'REPORTED',
  'REPORT_RESOLVED',
  'REPORT_REJECTED',
] as const;

const STATUS_LABELS: Record<CanonicalPaymentStatus, { en: string; bn: string }> = {
  RECORDED: { en: 'Recorded', bn: 'নথিভুক্ত' },
  REQUESTED_FOR_CORRECTION: { en: 'Correction requested', bn: 'সংশোধনের আবেদন' },
  CORRECTION_APPROVED: { en: 'Correction approved', bn: 'সংশোধন অনুমোদিত' },
  CORRECTION_REJECTED: { en: 'Correction rejected', bn: 'সংশোধন প্রত্যাখ্যাত' },
  REPORTED: { en: 'Reported', bn: 'রিপোর্টকৃত' },
  REPORT_RESOLVED: { en: 'Report resolved', bn: 'রিপোর্ট নিষ্পত্তিকৃত' },
  REPORT_REJECTED: { en: 'Report rejected', bn: 'রিপোর্ট প্রত্যাখ্যাত' },
};

export function canonicalPaymentStatusLabel(
  status: CanonicalPaymentStatus | string,
  language: Language,
): string {
  const key = String(status || 'RECORDED').toUpperCase() as CanonicalPaymentStatus;
  const entry = STATUS_LABELS[key];
  if (entry) return language === 'bn' ? entry.bn : entry.en;
  return String(status || (language === 'bn' ? 'নথিভুক্ত' : 'Recorded'));
}

export function canonicalPaymentStatusOptions(
  language: Language,
): Array<{ value: CanonicalPaymentStatus; label: string }> {
  return CANONICAL_PAYMENT_STATUS_ORDER.map((value) => ({
    value,
    label: canonicalPaymentStatusLabel(value, language),
  }));
}

export function isPendingCanonicalStatus(status: CanonicalPaymentStatus | string): boolean {
  const normalized = String(status ?? '').toUpperCase();
  return normalized === 'REQUESTED_FOR_CORRECTION' || normalized === 'REPORTED';
}

export function isReportCaseKind(caseKind: string | null | undefined): boolean {
  return String(caseKind ?? '').toUpperCase() === 'UNSOLICITED_PAYMENT_REPORT';
}

export interface LifecycleCaseLike {
  id?: string | null;
  paymentId?: string | null;
  payment_id?: string | null;
  originalReference?: string | null;
  original_reference?: string | null;
  challanNo?: string | null;
  allocationId?: string | null;
  allocation_id?: string | null;
  eventId?: string | null;
  event_id?: string | null;
  recipientEventId?: string | null;
  recipient_event_id?: string | null;
  caseKind?: string | null;
  case_kind?: string | null;
  reviewState?: string | null;
  office_review_state?: string | null;
  officeSyncState?: string | null;
  status?: string | null;
  createdAt?: string | null;
  created_at?: string | null;
  requestDate?: string | null;
  reviewUpdatedAt?: string | null;
  office_review_updated_at?: string | null;
  reviewReason?: string | null;
  localOnly?: boolean;
}

export function resolveCaseLifecycleStatus(record: LifecycleCaseLike | null | undefined): CanonicalPaymentStatus {
  if (!record) return 'RECORDED';
  const isReport = isReportCaseKind(record.caseKind ?? record.case_kind);
  const rawState = String(
    record.reviewState ?? record.office_review_state ?? record.status ?? '',
  )
    .trim()
    .toUpperCase();

  if (rawState === 'APPROVED' || rawState === 'RESOLVED' || rawState === 'APPLIED' || rawState === 'REPORT_RESOLVED' || rawState === 'CORRECTION_APPROVED') {
    return isReport ? 'REPORT_RESOLVED' : 'CORRECTION_APPROVED';
  }
  if (rawState === 'REJECTED' || rawState === 'DECLINED' || rawState === 'REPORT_REJECTED' || rawState === 'CORRECTION_REJECTED') {
    return isReport ? 'REPORT_REJECTED' : 'CORRECTION_REJECTED';
  }
  return isReport ? 'REPORTED' : 'REQUESTED_FOR_CORRECTION';
}

export function resolvePaymentLifecycleStatus(
  cases: readonly LifecycleCaseLike[],
): CanonicalPaymentStatus {
  if (!cases.length) return 'RECORDED';
  const sorted = [...cases].sort((a, b) => {
    const aTime = Date.parse(String(a.reviewUpdatedAt ?? a.office_review_updated_at ?? a.createdAt ?? a.created_at ?? a.requestDate ?? '')) || 0;
    const bTime = Date.parse(String(b.reviewUpdatedAt ?? b.office_review_updated_at ?? b.createdAt ?? b.created_at ?? b.requestDate ?? '')) || 0;
    return bTime - aTime;
  });
  return resolveCaseLifecycleStatus(sorted[0]);
}

export function matchLinkedCasesForTransaction<T extends LifecycleCaseLike>(
  cases: readonly T[],
  target: {
    paymentId?: string | null;
    reference?: string | null;
    eventId?: string | null;
    allocationId?: string | null;
  },
): T[] {
  const payId = String(target.paymentId ?? '').trim().toLowerCase();
  const ref = String(target.reference ?? '').trim().toLowerCase();
  const eventId = String(target.eventId ?? '').trim().toLowerCase();
  const allocId = String(target.allocationId ?? '').trim().toLowerCase();

  return cases.filter((item) => {
    const itemPayId = String(item.paymentId ?? item.payment_id ?? '').trim().toLowerCase();
    const itemRef = String(item.originalReference ?? item.original_reference ?? item.challanNo ?? '').trim().toLowerCase();
    const itemEventId = String(item.eventId ?? item.event_id ?? item.recipientEventId ?? item.recipient_event_id ?? '').trim().toLowerCase();
    const itemAllocId = String(item.allocationId ?? item.allocation_id ?? '').trim().toLowerCase();

    // Recipient allocations share parent payment IDs and references. Never
    // transfer another allocation's case status by falling back to its parent.
    if (eventId || allocId) {
      if (payId && itemPayId && itemPayId !== payId) return false;
      if (eventId && itemEventId && itemEventId !== eventId) return false;
      if (allocId && itemAllocId && itemAllocId !== allocId) return false;
      return Boolean((eventId && itemEventId === eventId) || (allocId && itemAllocId === allocId));
    }
    if (payId && itemPayId && itemPayId === payId) return true;
    if (ref && itemRef && itemRef === ref) return true;
    if (payId && itemRef && itemRef === payId) return true;
    if (ref && itemPayId && itemPayId === ref) return true;
    return false;
  });
}

export function canReportReceivedPayment(input: {
  actorId?: string | null;
  actorTin?: string | null;
  actorName?: string | null;
  payerId?: string | null;
  payerTin?: string | null;
  payerName?: string | null;
  recipientTin?: string | null;
  isRecipientNotice?: boolean;
}): { eligible: boolean; reason?: string } {
  const norm = (value: string | null | undefined) => String(value ?? '').trim().toLowerCase();
  const actorId = norm(input.actorId);
  const payerId = norm(input.payerId);
  if (actorId && payerId && actorId === payerId) {
    return { eligible: false, reason: 'self_initiated' };
  }
  const actorTin = norm(input.actorTin).replace(/\D/g, '');
  const payerTin = norm(input.payerTin).replace(/\D/g, '');
  if (actorTin && payerTin && actorTin === payerTin) {
    return { eligible: false, reason: 'self_initiated' };
  }
  const actorName = norm(input.actorName);
  const payerName = norm(input.payerName);
  if (actorName && payerName && actorName === payerName) {
    return { eligible: false, reason: 'self_initiated' };
  }
  return { eligible: true };
}

export function formatReadableAssessmentYear(value: string | null | undefined): string {
  const raw = String(value ?? '').trim();
  if (!raw || raw === '—') return '—';
  const shortMatch = /^(\d{4})-(\d{2})$/.exec(raw);
  if (shortMatch) {
    return `${shortMatch[1]}-${shortMatch[1].slice(0, 2)}${shortMatch[2]}`;
  }
  return raw;
}

export function formatReadablePaymentHead(
  value: string | null | undefined,
  language: Language,
  fallback?: string,
): string {
  const clean = String(value ?? '').trim();
  if (!clean) return fallback || '—';
  const master = MASTER_PAYMENT_HEADS.find(
    (head) => head.economicCode === clean || String(head.id) === clean,
  );
  if (master) return language === 'bn' ? master.nameBn : master.nameEn;
  const v11 = V11_PAYMENT_OPTIONS.find(
    (head) => head.economicCode === clean || String(head.id) === clean,
  );
  if (v11) return language === 'bn' ? v11.nameBn : v11.nameEn;
  return clean || fallback || '—';
}

export interface CorrectionFieldDiff {
  key: string;
  fieldLabel: string;
  originalValue: string;
  requestedValue: string;
}

export function buildCorrectionFieldDiffs(
  input: {
    currentAY?: string | null;
    proposedAY?: string | null;
    currentCircle?: string | null;
    proposedCircle?: string | null;
    currentHeadCode?: string | null;
    proposedHeadCode?: string | null;
  },
  language: Language,
): CorrectionFieldDiff[] {
  const tr = (en: string, bn: string) => (language === 'bn' ? bn : en);
  const diffs: CorrectionFieldDiff[] = [];

  if (input.proposedAY && input.proposedAY !== input.currentAY) {
    diffs.push({
      key: 'assessment-year',
      fieldLabel: tr('Assessment year', 'করবর্ষ'),
      originalValue: formatReadableAssessmentYear(input.currentAY),
      requestedValue: formatReadableAssessmentYear(input.proposedAY),
    });
  }
  if (input.proposedHeadCode && input.proposedHeadCode !== input.currentHeadCode) {
    diffs.push({
      key: 'payment-head',
      fieldLabel: tr('Payment head', 'পেমেন্ট খাত'),
      originalValue: formatReadablePaymentHead(input.currentHeadCode, language),
      requestedValue: formatReadablePaymentHead(input.proposedHeadCode, language),
    });
  }
  if (input.proposedCircle && input.proposedCircle !== input.currentCircle) {
    diffs.push({
      key: 'tax-circle',
      fieldLabel: tr('Tax circle', 'কর সার্কেল'),
      originalValue: input.currentCircle || '—',
      requestedValue: input.proposedCircle,
    });
  }
  return diffs;
}

export interface PaymentStatusHistoryEntry {
  id: string;
  status: CanonicalPaymentStatus;
  title: string;
  occurredAt?: string | null;
  note?: string | null;
  reference?: string | null;
}

export function buildPaymentStatusHistory(
  input: {
    paymentRecordedAt?: string | null;
    paymentReference?: string | null;
    cases?: readonly LifecycleCaseLike[];
  },
  language: Language,
): PaymentStatusHistoryEntry[] {
  const tr = (en: string, bn: string) => (language === 'bn' ? bn : en);
  const entries: PaymentStatusHistoryEntry[] = [];

  if (input.paymentRecordedAt || input.paymentReference) {
    entries.push({
      id: `recorded:${input.paymentReference ?? 'payment'}`,
      status: 'RECORDED',
      title: tr('Payment recorded', 'পেমেন্ট নথিভুক্ত হয়েছে'),
      occurredAt: input.paymentRecordedAt ?? null,
      reference: input.paymentReference ?? null,
    });
  }

  for (const item of input.cases ?? []) {
    const isReport = isReportCaseKind(item.caseKind ?? item.case_kind);
    const caseId = String(item.id ?? Math.random().toString(36).slice(2));
    const submittedStatus: CanonicalPaymentStatus = isReport ? 'REPORTED' : 'REQUESTED_FOR_CORRECTION';
    entries.push({
      id: `submitted:${caseId}`,
      status: submittedStatus,
      title: isReport
        ? tr('Unsolicited payment report submitted', 'অযাচিত পেমেন্টের রিপোর্ট জমা দেওয়া হয়েছে')
        : tr('Correction request submitted', 'সংশোধনের আবেদন জমা দেওয়া হয়েছে'),
      occurredAt: item.createdAt ?? item.created_at ?? item.requestDate ?? null,
    });

    const resolvedStatus = resolveCaseLifecycleStatus(item);
    if (!isPendingCanonicalStatus(resolvedStatus)) {
      entries.push({
        id: `decision:${caseId}`,
        status: resolvedStatus,
        title: canonicalPaymentStatusLabel(resolvedStatus, language),
        occurredAt: item.reviewUpdatedAt ?? item.office_review_updated_at ?? null,
        note: item.reviewReason ?? null,
      });
    }
  }

  return entries;
}
