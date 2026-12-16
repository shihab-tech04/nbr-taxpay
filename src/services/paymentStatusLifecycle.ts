import { MASTER_PAYMENT_HEADS } from '../data/paymentHeads';
import { V11_PAYMENT_OPTIONS } from '../data/v11PaymentOptions';
import { formatSourceHeadSection } from '../data/v11SourceHeads';
import type { Language } from '../types/tax';
import type { TableStatusGroup } from './tableStatusGroup';

export type CanonicalPaymentStatus =
  | 'RECORDED'
  | 'REQUESTED_FOR_CORRECTION'
  | 'CORRECTION_APPROVED'
  | 'CORRECTION_REJECTED'
  | 'REPORTED'
  | 'REPORT_RESOLVED'
  | 'REPORT_REJECTED';

export type CanonicalPaymentStatusTone = TableStatusGroup;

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
  REQUESTED_FOR_CORRECTION: { en: 'Requested for correction', bn: 'সংশোধনের আবেদন' },
  CORRECTION_APPROVED: { en: 'Correction approved', bn: 'সংশোধন অনুমোদিত' },
  CORRECTION_REJECTED: { en: 'Correction rejected', bn: 'সংশোধন প্রত্যাখ্যাত' },
  REPORTED: { en: 'Reported', bn: 'রিপোর্টকৃত' },
  REPORT_RESOLVED: { en: 'Report resolved', bn: 'রিপোর্ট নিষ্পত্তিকৃত' },
  REPORT_REJECTED: { en: 'Report rejected', bn: 'রিপোর্ট প্রত্যাখ্যাত' },
};

const STATUS_TONES: Record<CanonicalPaymentStatus, CanonicalPaymentStatusTone> = {
  RECORDED: 'positive',
  CORRECTION_APPROVED: 'positive',
  REPORT_RESOLVED: 'positive',
  REQUESTED_FOR_CORRECTION: 'pending',
  REPORTED: 'pending',
  CORRECTION_REJECTED: 'attention',
  REPORT_REJECTED: 'attention',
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

export function canonicalPaymentStatusTone(
  status: CanonicalPaymentStatus | string,
): CanonicalPaymentStatusTone {
  const key = String(status || 'RECORDED').toUpperCase() as CanonicalPaymentStatus;
  return STATUS_TONES[key] ?? 'pending';
}

export function canonicalPaymentStatusBadgeClass(
  status: CanonicalPaymentStatus | string,
): string {
  return `taxpay-status-badge taxpay-status-badge--${canonicalPaymentStatusTone(status)}`;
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
  reason?: string | null;
  reviewReason?: string | null;
  localOnly?: boolean;
}

export function resolveCaseLifecycleStatus(record: LifecycleCaseLike | null | undefined): CanonicalPaymentStatus {
  if (!record) return 'RECORDED';
  const isReport = isReportCaseKind(record.caseKind ?? record.case_kind);
  const syncState = String(record.officeSyncState ?? '').trim().toUpperCase();
  if (syncState && syncState !== 'ACKNOWLEDGED') {
    return isReport ? 'REPORTED' : 'REQUESTED_FOR_CORRECTION';
  }

  const rawState = String(
    record.reviewState ?? record.office_review_state ?? record.status ?? '',
  )
    .trim()
    .toUpperCase();

  if (
    rawState === 'APPROVED' ||
    rawState === 'RESOLVED' ||
    rawState === 'APPLIED' ||
    rawState === 'APPROVER_CLOSED' ||
    rawState === 'REPORT_RESOLVED' ||
    rawState === 'CORRECTION_APPROVED'
  ) {
    return isReport ? 'REPORT_RESOLVED' : 'CORRECTION_APPROVED';
  }
  if (
    rawState === 'REJECTED' ||
    rawState === 'DECLINED' ||
    rawState === 'REPORT_REJECTED' ||
    rawState === 'CORRECTION_REJECTED'
  ) {
    return isReport ? 'REPORT_REJECTED' : 'CORRECTION_REJECTED';
  }
  return isReport ? 'REPORTED' : 'REQUESTED_FOR_CORRECTION';
}

function caseEventTimestamp(item: LifecycleCaseLike): number {
  return (
    Date.parse(
      String(
        item.reviewUpdatedAt ??
          item.office_review_updated_at ??
          item.createdAt ??
          item.created_at ??
          item.requestDate ??
          '',
      ),
    ) || 0
  );
}

export function resolvePaymentLifecycleStatus(
  cases: readonly LifecycleCaseLike[],
): CanonicalPaymentStatus {
  if (!cases.length) return 'RECORDED';
  const evaluated = cases.map((item) => ({
    status: resolveCaseLifecycleStatus(item),
    timestamp: caseEventTimestamp(item),
  }));
  const pending = evaluated
    .filter((entry) => isPendingCanonicalStatus(entry.status))
    .sort((a, b) => b.timestamp - a.timestamp);
  if (pending.length > 0) {
    return pending[0].status;
  }
  evaluated.sort((a, b) => b.timestamp - a.timestamp);
  return evaluated[0].status;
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
  recipientId?: string | null;
  recipientTin?: string | null;
  isRecipientNotice?: boolean;
  isSelfInitiated?: boolean;
}): { eligible: boolean; reason?: string } {
  if (input.isSelfInitiated) {
    return { eligible: false, reason: 'SELF_INITIATED' };
  }
  const norm = (value: string | null | undefined) => String(value ?? '').trim().toLowerCase();
  const actorId = norm(input.actorId);
  const payerId = norm(input.payerId);
  if (actorId && payerId && actorId === payerId) {
    return { eligible: false, reason: 'SELF_INITIATED' };
  }
  const actorTin = norm(input.actorTin).replace(/\D/g, '');
  const payerTin = norm(input.payerTin).replace(/\D/g, '');
  if (actorTin && payerTin && actorTin === payerTin) {
    return { eligible: false, reason: 'SELF_INITIATED' };
  }
  const actorName = norm(input.actorName);
  const payerName = norm(input.payerName);
  if (actorName && payerName && actorName === payerName) {
    return { eligible: false, reason: 'SELF_INITIATED' };
  }
  return { eligible: true };
}

export function formatReadableAssessmentYear(value: string | null | undefined): string {
  const raw = String(value ?? '').trim().replace(/[–—]/g, '-');
  if (!raw || raw === '-') return '—';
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
  const lower = clean.toLowerCase();

  const v11 =
    V11_PAYMENT_OPTIONS.find((head) => head.economicCode.toLowerCase() === lower) ??
    V11_PAYMENT_OPTIONS.find((head) => String(head.id) === clean);
  if (v11) {
    const label = language === 'bn' ? v11.nameBn : v11.nameEn;
    const section = formatSourceHeadSection(v11.economicCode);
    return section && section !== '—' && !label.includes(section)
      ? `${section} — ${label}`
      : label;
  }

  const master =
    MASTER_PAYMENT_HEADS.find((head) => head.economicCode.toLowerCase() === lower) ??
    MASTER_PAYMENT_HEADS.find((head) => String(head.id) === clean);
  if (master) {
    const label = language === 'bn' ? master.nameBn : master.nameEn;
    return label;
  }

  const formattedSection = formatSourceHeadSection(clean);
  return formattedSection || clean || fallback || '—';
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
    currentRange?: string | null;
    proposedRange?: string | null;
    currentHeadCode?: string | null;
    proposedHeadCode?: string | null;
  },
  language: Language,
): CorrectionFieldDiff[] {
  const tr = (en: string, bn: string) => (language === 'bn' ? bn : en);
  const diffs: CorrectionFieldDiff[] = [];

  const proposedAYRaw = String(input.proposedAY ?? '').trim();
  if (proposedAYRaw) {
    const currentAYNorm = formatReadableAssessmentYear(input.currentAY);
    const proposedAYNorm = formatReadableAssessmentYear(proposedAYRaw);
    if (proposedAYNorm !== '—' && proposedAYNorm !== currentAYNorm) {
      diffs.push({
        key: 'assessment-year',
        fieldLabel: tr('Assessment year', 'করবর্ষ'),
        originalValue: currentAYNorm,
        requestedValue: proposedAYNorm,
      });
    }
  }

  const proposedCircle = String(input.proposedCircle ?? '').trim();
  const currentCircle = String(input.currentCircle ?? '').trim();
  if (proposedCircle && proposedCircle !== currentCircle) {
    diffs.push({
      key: 'circle',
      fieldLabel: tr('Circle', 'সার্কেল'),
      originalValue: currentCircle || '—',
      requestedValue: proposedCircle,
    });
  }

  const proposedRange = String(input.proposedRange ?? '').trim();
  const currentRange = String(input.currentRange ?? '').trim();
  if (proposedRange && proposedRange !== currentRange) {
    diffs.push({
      key: 'range',
      fieldLabel: tr('Range', 'রেঞ্জ'),
      originalValue: currentRange || '—',
      requestedValue: proposedRange,
    });
  }

  const proposedHead = String(input.proposedHeadCode ?? '').trim();
  const currentHead = String(input.currentHeadCode ?? '').trim();
  if (proposedHead && proposedHead !== currentHead) {
    diffs.push({
      key: 'payment-head',
      fieldLabel: tr('Payment head', 'পেমেন্ট খাত'),
      originalValue: formatReadablePaymentHead(currentHead, language),
      requestedValue: formatReadablePaymentHead(proposedHead, language),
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
  const entries: Array<PaymentStatusHistoryEntry & { _order: number; _ts: number }> = [];
  let seq = 0;

  if (input.paymentRecordedAt || input.paymentReference) {
    const occurredAt = input.paymentRecordedAt ?? null;
    entries.push({
      id: `recorded:${input.paymentReference ?? 'payment'}`,
      status: 'RECORDED',
      title: tr('Payment recorded', 'পেমেন্ট নথিভুক্ত হয়েছে'),
      occurredAt,
      reference: input.paymentReference ?? null,
      _order: seq++,
      _ts: occurredAt ? Date.parse(occurredAt) || 0 : 0,
    });
  }

  for (const item of input.cases ?? []) {
    const isReport = isReportCaseKind(item.caseKind ?? item.case_kind);
    const caseId = String(item.id ?? `case-${seq}`);
    const submittedStatus: CanonicalPaymentStatus = isReport ? 'REPORTED' : 'REQUESTED_FOR_CORRECTION';
    const submittedAt = item.createdAt ?? item.created_at ?? item.requestDate ?? null;
    entries.push({
      id: `submitted:${caseId}`,
      status: submittedStatus,
      title: isReport
        ? tr('Unsolicited payment report submitted', 'অযাচিত পেমেন্টের রিপোর্ট জমা দেওয়া হয়েছে')
        : tr('Correction request submitted', 'সংশোধনের আবেদন জমা দেওয়া হয়েছে'),
      occurredAt: submittedAt,
      note: item.reason ?? null,
      _order: seq++,
      _ts: submittedAt ? Date.parse(submittedAt) || 0 : 0,
    });

    const resolvedStatus = resolveCaseLifecycleStatus(item);
    if (!isPendingCanonicalStatus(resolvedStatus)) {
      const decisionAt = item.reviewUpdatedAt ?? item.office_review_updated_at ?? null;
      entries.push({
        id: `decision:${caseId}`,
        status: resolvedStatus,
        title: canonicalPaymentStatusLabel(resolvedStatus, language),
        occurredAt: decisionAt,
        note: item.reviewReason ?? null,
        _order: seq++,
        _ts: decisionAt ? Date.parse(decisionAt) || 0 : 0,
      });
    }
  }

  entries.sort((a, b) => {
    if (b._ts !== a._ts) return b._ts - a._ts;
    return b._order - a._order;
  });

  return entries.map(({ _order: _o, _ts: _t, ...entry }) => entry);
}
