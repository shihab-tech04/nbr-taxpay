import { V11_PAYMENT_OPTIONS } from '../data/v11PaymentOptions';
import type { Language } from '../types/tax';
import type { TableStatusGroup } from './tableStatusGroup';

/**
 * Unified payment status lifecycle domain module.
 *
 * Enforces the 7 canonical display statuses, strict 3-color semantic mapping
 * (green / amber / red), deterministic single-status resolution across separate
 * correction and recipient-reporting workflows, recipient-only reporting
 * eligibility, clean requested-change diffs, and preserved historical timelines.
 */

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
];

const CANONICAL_STATUS_META: Record<
  CanonicalPaymentStatus,
  { en: string; bn: string; tone: TableStatusGroup; isPending: boolean }
> = {
  RECORDED: {
    en: 'Recorded',
    bn: 'নথিভুক্ত',
    tone: 'positive',
    isPending: false,
  },
  REQUESTED_FOR_CORRECTION: {
    en: 'Requested for correction',
    bn: 'সংশোধনের অনুরোধ করা হয়েছে',
    tone: 'pending',
    isPending: true,
  },
  CORRECTION_APPROVED: {
    en: 'Correction approved',
    bn: 'সংশোধন অনুমোদিত',
    tone: 'positive',
    isPending: false,
  },
  CORRECTION_REJECTED: {
    en: 'Correction rejected',
    bn: 'সংশোধন প্রত্যাখ্যাত',
    tone: 'attention',
    isPending: false,
  },
  REPORTED: {
    en: 'Reported',
    bn: 'রিপোর্ট করা হয়েছে',
    tone: 'pending',
    isPending: true,
  },
  REPORT_RESOLVED: {
    en: 'Report resolved',
    bn: 'রিপোর্ট নিষ্পত্তি হয়েছে',
    tone: 'positive',
    isPending: false,
  },
  REPORT_REJECTED: {
    en: 'Report rejected',
    bn: 'রিপোর্ট প্রত্যাখ্যাত',
    tone: 'attention',
    isPending: false,
  },
};

export function canonicalPaymentStatusLabel(
  status: CanonicalPaymentStatus,
  language: Language,
): string {
  return CANONICAL_STATUS_META[status][language];
}

export function canonicalPaymentStatusTone(
  status: CanonicalPaymentStatus,
): TableStatusGroup {
  return CANONICAL_STATUS_META[status].tone;
}

export function canonicalPaymentStatusBadgeClass(
  status: CanonicalPaymentStatus,
): string {
  return `taxpay-status-badge taxpay-status-badge--${canonicalPaymentStatusTone(status)}`;
}

export function isPendingCanonicalStatus(status: CanonicalPaymentStatus): boolean {
  return CANONICAL_STATUS_META[status].isPending;
}

export function canonicalPaymentStatusOptions(
  language: Language,
  statuses: readonly CanonicalPaymentStatus[] = CANONICAL_PAYMENT_STATUS_ORDER,
): { value: CanonicalPaymentStatus; label: string }[] {
  return statuses.map((value) => ({
    value,
    label: canonicalPaymentStatusLabel(value, language),
  }));
}

export interface LifecycleCaseInput {
  id?: string | null;
  caseKind?: 'CORRECTION_REVIEW' | 'UNSOLICITED_PAYMENT_REPORT' | string | null;
  officeSyncState?: 'PENDING' | 'ACKNOWLEDGED' | string | null;
  reviewState?: string | null;
  createdAt?: string | null;
  reviewUpdatedAt?: string | null;
  reviewReason?: string | null;
  reason?: string | null;
  localOnly?: boolean;
  paymentId?: string | null;
  originalReference?: string | null;
  recipientEventId?: string | null;
  allocationId?: string | null;
}

function normalizeStateToken(value: string | null | undefined): string {
  return (value ?? '').trim().toUpperCase();
}

export function isReportCaseKind(caseKind: string | null | undefined): boolean {
  return normalizeStateToken(caseKind) === 'UNSOLICITED_PAYMENT_REPORT';
}

/**
 * Resolve a single correction or recipient-report case into one of the
 * canonical display statuses using authoritative Office/SQL states.
 */
export function resolveCaseLifecycleStatus(
  record: LifecycleCaseInput,
): CanonicalPaymentStatus {
  const report = isReportCaseKind(record.caseKind);
  const reviewState = normalizeStateToken(record.reviewState);
  const syncState = normalizeStateToken(record.officeSyncState);

  // When officeSyncState is explicitly tracked (preview/Story1 bridge),
  // decisions only become final once Office has acknowledged delivery.
  if (record.localOnly || (syncState !== '' && syncState !== 'ACKNOWLEDGED')) {
    return report ? 'REPORTED' : 'REQUESTED_FOR_CORRECTION';
  }

  if (report) {
    if (
      reviewState === 'APPROVED' ||
      reviewState === 'APPROVER_CLOSED' ||
      reviewState === 'RESOLVED'
    ) {
      return 'REPORT_RESOLVED';
    }
    if (reviewState === 'REJECTED') {
      return 'REPORT_REJECTED';
    }
    return 'REPORTED';
  }

  if (reviewState === 'APPROVED' || reviewState === 'APPROVER_CLOSED') {
    return 'CORRECTION_APPROVED';
  }
  if (reviewState === 'REJECTED') {
    return 'CORRECTION_REJECTED';
  }
  return 'REQUESTED_FOR_CORRECTION';
}

function parseEpoch(value: string | null | undefined): number {
  if (!value) return 0;
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

/**
 * Resolve the single visible current status for a transaction from all linked
 * correction and reporting cases (including overlapping or repeated requests).
 *
 * Precedence rules:
 * 1. If there are no linked cases, the transaction status is RECORDED.
 * 2. Any active pending request/report (REQUESTED_FOR_CORRECTION / REPORTED)
 *    takes precedence over older decided cases. If multiple requests are
 *    concurrently pending, the most recently active case wins deterministically.
 * 3. Otherwise, the most recently decided case (ordered by decision/update time,
 *    then creation time, then ID) determines the single visible status.
 */
export function resolvePaymentLifecycleStatus(
  cases: readonly LifecycleCaseInput[],
): CanonicalPaymentStatus {
  if (!cases.length) return 'RECORDED';

  const evaluated = cases.map((item) => {
    const status = resolveCaseLifecycleStatus(item);
    const createdAt = parseEpoch(item.createdAt);
    const updatedAt = parseEpoch(item.reviewUpdatedAt) || createdAt;
    return {
      status,
      isPending: isPendingCanonicalStatus(status),
      updatedAt,
      createdAt,
      id: item.id ?? '',
    };
  });

  const pending = evaluated.filter((entry) => entry.isPending);
  const pool = pending.length > 0 ? pending : evaluated;

  pool.sort(
    (a, b) =>
      b.updatedAt - a.updatedAt ||
      b.createdAt - a.createdAt ||
      b.id.localeCompare(a.id),
  );

  return pool[0].status;
}

/**
 * Match all linked correction AND recipient-report cases belonging to a
 * transaction or specific recipient notice event.
 */
export function matchLinkedCasesForTransaction<T extends LifecycleCaseInput>(
  cases: readonly T[],
  target: {
    paymentId?: string | null;
    reference?: string | null;
    eventId?: string | null;
    allocationId?: string | null;
  },
): T[] {
  const paymentId = target.paymentId?.trim() || null;
  const reference = target.reference?.trim() || null;
  const eventId = target.eventId?.trim() || null;
  const allocationId = target.allocationId?.trim() || null;

  return cases.filter((item) => {
    if (eventId) {
      if (item.recipientEventId && item.recipientEventId === eventId) return true;
      if (
        paymentId &&
        allocationId &&
        item.paymentId === paymentId &&
        item.allocationId === allocationId
      ) {
        return true;
      }
      // If eventId is scoped to a specific recipient allocation and the case
      // explicitly targets a different allocation/event, do not cross-match.
      if (item.recipientEventId && item.recipientEventId !== eventId) return false;
      if (allocationId && item.allocationId && item.allocationId !== allocationId) return false;
    }

    if (paymentId && item.paymentId === paymentId) return true;
    if (reference && item.originalReference === reference) return true;
    return false;
  });
}

export interface ReportEligibilityInput {
  actorId?: string | null;
  actorTin?: string | null;
  actorName?: string | null;
  payerId?: string | null;
  payerTin?: string | null;
  payerName?: string | null;
  recipientId?: string | null;
  recipientTin?: string | null;
  isSelfInitiated?: boolean | null;
  isRecipientNotice?: boolean | null;
}

export interface ReportEligibilityResult {
  eligible: boolean;
  reason?: 'SELF_INITIATED' | 'NOT_RECIPIENT';
}

function normalizeTin(value: string | null | undefined): string {
  return (value ?? '').replace(/\D+/g, '');
}

function normalizeName(value: string | null | undefined): string {
  return (value ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Recipient-only reporting eligibility guard.
 * Allows eligible recipients to report payments initiated on their behalf by
 * another person, and strictly blocks users from reporting their own
 * self-initiated payments.
 */
export function canReportReceivedPayment(
  input: ReportEligibilityInput,
): ReportEligibilityResult {
  if (input.isSelfInitiated === true) {
    return { eligible: false, reason: 'SELF_INITIATED' };
  }

  const actorId = input.actorId?.trim() || '';
  const payerId = input.payerId?.trim() || '';
  if (actorId && payerId && actorId === payerId) {
    return { eligible: false, reason: 'SELF_INITIATED' };
  }

  const actorTin = normalizeTin(input.actorTin);
  const payerTin = normalizeTin(input.payerTin);
  if (actorTin && payerTin && actorTin === payerTin) {
    return { eligible: false, reason: 'SELF_INITIATED' };
  }

  // When backend notice rows expose payerName without payerId/payerTin,
  // guard against self-initiated matches by comparing actor vs payer name.
  const actorName = normalizeName(input.actorName);
  const payerName = normalizeName(input.payerName);
  if (!payerId && !payerTin && actorName && payerName && actorName === payerName) {
    return { eligible: false, reason: 'SELF_INITIATED' };
  }

  const recipientId = input.recipientId?.trim() || '';
  const recipientTin = normalizeTin(input.recipientTin);
  if (input.isRecipientNotice === false) {
    if (recipientId && actorId && recipientId !== actorId) {
      return { eligible: false, reason: 'NOT_RECIPIENT' };
    }
    if (recipientTin && actorTin && recipientTin !== actorTin) {
      return { eligible: false, reason: 'NOT_RECIPIENT' };
    }
    if (!recipientId && !recipientTin) {
      return { eligible: false, reason: 'NOT_RECIPIENT' };
    }
  }

  return { eligible: true };
}

export interface CorrectionFieldDiff {
  key: 'assessmentYear' | 'circle' | 'range' | 'head' | 'attribution';
  fieldLabel: string;
  originalValue: string;
  requestedValue: string;
}

export function formatReadablePaymentHead(
  headCode: string | null | undefined,
  language: Language,
  fallbackLabel?: string | null,
): string {
  const code = (headCode ?? '').trim();
  if (!code) {
    return fallbackLabel?.trim() || (language === 'bn' ? 'কর পরিশোধ' : 'Tax payment');
  }
  const match =
    V11_PAYMENT_OPTIONS.find(
      (option) => option.economicCode.toLowerCase() === code.toLowerCase(),
    ) ?? V11_PAYMENT_OPTIONS.find((option) => String(option.id) === code);
  if (match) {
    const title = language === 'bn' ? match.nameBn : match.nameEn;
    const section = match.economicCode.trim();
    if (section) {
      return language === 'bn'
        ? `ধারা ${section} — ${title}`
        : `Sec. ${section} — ${title}`;
    }
    return title;
  }
  if (fallbackLabel?.trim()) {
    return fallbackLabel.trim();
  }
  return language === 'bn' ? `ধারা ${code}` : `Sec. ${code}`;
}

export function formatReadableAssessmentYear(value: string | null | undefined): string {
  const raw = (value ?? '').trim();
  if (!raw) return '';
  return raw.replace(/^(20\d{2})-(\d{2})$/, (_, start: string, end: string) => `${start}–20${end}`).replace('-', '–');
}

function normalizedComparable(value: string | null | undefined): string {
  return (value ?? '')
    .trim()
    .toLowerCase()
    .replace(/^(20\d{2})[-–](\d{2})$/, (_, start: string, end: string) => `${start}-20${end}`)
    .replace(/–/g, '-')
    .replace(/\s+/g, ' ');
}

/**
 * Build a clean diff table for Correction Request Details containing ONLY
 * fields that actually changed (never blank arrows or unchanged values).
 */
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
    currentHeadLabel?: string | null;
    proposedHeadLabel?: string | null;
    currentAttribution?: string | null;
    proposedAttribution?: string | null;
  },
  language: Language,
): CorrectionFieldDiff[] {
  const bn = language === 'bn';
  const notRecorded = bn ? 'নথিভুক্ত নয়' : 'Not recorded';
  const diffs: CorrectionFieldDiff[] = [];

  const pushIfChanged = (
    key: CorrectionFieldDiff['key'],
    fieldLabel: string,
    originalRaw: string | null | undefined,
    requestedRaw: string | null | undefined,
    formatValue: (raw: string) => string = (v) => v.trim(),
  ) => {
    const reqTrimmed = (requestedRaw ?? '').trim();
    if (!reqTrimmed) return;
    if (normalizedComparable(originalRaw) === normalizedComparable(reqTrimmed)) return;
    const origTrimmed = (originalRaw ?? '').trim();
    diffs.push({
      key,
      fieldLabel,
      originalValue: origTrimmed ? formatValue(origTrimmed) : notRecorded,
      requestedValue: formatValue(reqTrimmed),
    });
  };

  pushIfChanged(
    'assessmentYear',
    bn ? 'করবর্ষ' : 'Assessment year',
    input.currentAY,
    input.proposedAY,
    formatReadableAssessmentYear,
  );
  pushIfChanged(
    'circle',
    bn ? 'সার্কেল' : 'Circle',
    input.currentCircle,
    input.proposedCircle,
  );
  pushIfChanged(
    'range',
    bn ? 'রেঞ্জ' : 'Range',
    input.currentRange,
    input.proposedRange,
  );
  pushIfChanged(
    'head',
    bn ? 'পেমেন্ট খাত' : 'Payment head',
    input.currentHeadCode,
    input.proposedHeadCode,
    (raw) =>
      raw === (input.currentHeadCode ?? '').trim()
        ? formatReadablePaymentHead(raw, language, input.currentHeadLabel)
        : formatReadablePaymentHead(raw, language, input.proposedHeadLabel),
  );
  pushIfChanged(
    'attribution',
    bn ? 'পেমেন্টের দায়বদ্ধতা' : 'Payment attribution',
    input.currentAttribution,
    input.proposedAttribution,
  );

  return diffs;
}

export interface PaymentStatusHistoryEntry {
  id: string;
  status: CanonicalPaymentStatus;
  timestamp: string | null;
  actorLabel: string;
  note?: string | null;
  reference?: string | null;
}

/**
 * Build a preserved chronological status timeline for transaction details and
 * correction/report detail views (newest first or chronological).
 */
export function buildPaymentStatusHistory(
  input: {
    paymentRecordedAt?: string | null;
    paymentReference?: string | null;
    cases: readonly LifecycleCaseInput[];
  },
  language: Language,
): PaymentStatusHistoryEntry[] {
  const bn = language === 'bn';
  const entries: PaymentStatusHistoryEntry[] = [];

  if (input.paymentRecordedAt) {
    entries.push({
      id: 'payment-recorded',
      status: 'RECORDED',
      timestamp: input.paymentRecordedAt,
      actorLabel: bn ? 'সিস্টেম রেকর্ড' : 'Payment recorded',
      reference: input.paymentReference ?? null,
    });
  }

  for (let idx = 0; idx < input.cases.length; idx += 1) {
    const item = input.cases[idx];
    const baseId = item.id ?? `case-${idx}`;
    const report = isReportCaseKind(item.caseKind);
    const initialStatus: CanonicalPaymentStatus = report
      ? 'REPORTED'
      : 'REQUESTED_FOR_CORRECTION';

    entries.push({
      id: `${baseId}:submitted`,
      status: initialStatus,
      timestamp: item.createdAt ?? null,
      actorLabel: report
        ? bn
          ? 'প্রাপকের রিপোর্ট'
          : 'Recipient report submitted'
        : bn
          ? 'সংশোধনের অনুরোধ'
          : 'Correction request submitted',
      note: item.reason?.trim() || null,
      reference: item.id ?? null,
    });

    const resolved = resolveCaseLifecycleStatus(item);
    const reviewState = normalizeStateToken(item.reviewState);
    if (
      resolved === 'REQUESTED_FOR_CORRECTION' ||
      resolved === 'REPORTED'
    ) {
      if (reviewState === 'MAKER_ACKNOWLEDGED' || reviewState === 'REVIEWER_VERIFIED') {
        entries.push({
          id: `${baseId}:review-stage`,
          status: resolved,
          timestamp: item.reviewUpdatedAt ?? item.createdAt ?? null,
          actorLabel:
            reviewState === 'REVIEWER_VERIFIED'
              ? bn
                ? 'অফিস পর্যালোচক যাচাই করেছেন'
                : 'Office reviewer verified'
              : bn
                ? 'অফিস গ্রহণ করেছে'
                : 'Office acknowledged',
          note: item.reviewReason?.trim() || null,
          reference: item.id ?? null,
        });
      }
    } else {
      entries.push({
        id: `${baseId}:decision`,
        status: resolved,
        timestamp: item.reviewUpdatedAt ?? item.createdAt ?? null,
        actorLabel: bn ? 'অফিস সিদ্ধান্ত' : 'Office decision',
        note: item.reviewReason?.trim() || null,
        reference: item.id ?? null,
      });
    }
  }

  return entries.sort(
    (a, b) => parseEpoch(b.timestamp) - parseEpoch(a.timestamp),
  );
}
