/**
 * Shared 3-group semantic status classification for citizen tables.
 * Consolidates noisy multi-hue status badges into three WCAG AA groups
 * ('positive' | 'pending' | 'attention') while keeping every distinct
 * status text label (EN/BN) completely unchanged.
 *
 * Uses strict whole-token matching (never naive substring `.includes()`)
 * so negated or compound states such as NOT_APPROVED, UNAPPROVED,
 * INCOMPLETE, UNPOSTED, UNRESOLVED, INACTIVE, UNRECORDED, UNSUCCESSFUL,
 * APPROVAL_PENDING, VERIFICATION_PENDING, SIMULATED_INITIATED,
 * NOT_CONFIRMED, or UNSETTLED can never false-positive as 'positive'.
 */
export type TableStatusGroup = 'positive' | 'pending' | 'attention';

const POSITIVE_STATUSES = new Set<string>([
  'POSTED',
  'ACTIVE',
  'APPROVED',
  'COMPLETED',
  'PAID',
  'RECORDED',
  'CORRECTION_APPROVED',
  'REPORT_RESOLVED',
  'SIMULATED',
  'SIMULATED_SUCCESS',
  'SCENARIO_POSTED',
  'GATEWAY_SUCCESS',
  'TREASURY_SCROLLED',
  'VERIFIED',
  'RESOLVED',
  'VIEWED',
  'READ',
  'APPLIED',
  'ISSUED',
  'SETTLED',
  'CONFIRMED',
  'SUCCESS',
  'SUCCEEDED',
]);

const ATTENTION_STATUSES = new Set<string>([
  'FAILED',
  'FAILURE',
  'REJECTED',
  'CORRECTION_REJECTED',
  'REPORT_REJECTED',
  'DISPUTED',
  'REVERSED',
  'EXPIRED',
  'REVOKED',
  'CANCELLED',
  'CANCELED',
  'CLOSED',
  'BLOCKED',
  'ERROR',
  'UNMATCHED',
  'VOID',
  'DECLINED',
  'DISAPPROVED',
  'UNSUCCESSFUL',
  'UNPAID',
  'INVALID',
  'DENIED',
  'REFUSED',
  'BOUNCED',
  'DISHONOURED',
  'DISHONORED',
]);

const PENDING_STATUSES = new Set<string>([
  'PENDING',
  'REQUESTED',
  'REQUESTED_FOR_CORRECTION',
  'REPORTED',
  'CODE_ISSUED',
  'IN_PROGRESS',
  'UNDER_REVIEW',
  'SUBMITTED',
  'ACKNOWLEDGED',
  'INFO_REQUESTED',
  'NEW',
  'UNREAD',
  'DRAFT',
  'PROCESSING',
  'OPEN',
  'RECEIVED',
  'CORRECTION_REQUESTED',
  'AWAITING_RECONCILIATION',
  'SIMULATED_INITIATED',
  'APPROVAL_PENDING',
  'PENDING_APPROVAL',
  'VERIFICATION_PENDING',
  'PENDING_VERIFICATION',
  'NOT_APPROVED',
  'UNAPPROVED',
  'INCOMPLETE',
  'NOT_COMPLETED',
  'UNPOSTED',
  'UNRESOLVED',
  'INACTIVE',
  'DEACTIVATED',
  'UNRECORDED',
  'NOT_RECORDED',
  'NOT_CONFIRMED',
  'UNCONFIRMED',
  'UNSETTLED',
  'NOT_VERIFIED',
  'UNVERIFIED',
  'NON_VERIFIED',
]);

const ATTENTION_TOKENS = new Set<string>([
  'FAILED',
  'FAILURE',
  'FAIL',
  'REJECTED',
  'REJECT',
  'DISPUTED',
  'DISPUTE',
  'REVERSED',
  'REVERSE',
  'EXPIRED',
  'EXPIRE',
  'REVOKED',
  'REVOKE',
  'CANCELLED',
  'CANCELED',
  'CANCEL',
  'BLOCKED',
  'ERROR',
  'UNMATCHED',
  'VOID',
  'DECLINED',
  'DECLINE',
  'DISAPPROVED',
  'DISAPPROVE',
  'UNSUCCESSFUL',
  'UNPAID',
  'INVALID',
  'DENIED',
  'REFUSED',
  'BOUNCED',
  'DISHONOURED',
  'DISHONORED',
  'CLOSED',
]);

const NEGATION_OR_PENDING_TOKENS = new Set<string>([
  'NOT',
  'NO',
  'UN',
  'NON',
  'PENDING',
  'AWAITING',
  'WAIT',
  'WAITING',
  'REQUESTED',
  'REQUEST',
  'INITIATED',
  'INITIATE',
  'DRAFT',
  'PROCESSING',
  'PROCESS',
  'INCOMPLETE',
  'UNAPPROVED',
  'UNPOSTED',
  'UNRESOLVED',
  'UNVERIFIED',
  'UNRECORDED',
  'UNSETTLED',
  'UNCONFIRMED',
  'INACTIVE',
  'DEACTIVATED',
  'REVIEW',
  'OPEN',
  'SUBMITTED',
  'ACKNOWLEDGED',
  'NEW',
  'UNREAD',
  'UNKNOWN',
  'UNAVAILABLE',
  'PARTIAL',
  'HOLD',
  'QUEUED',
  'PROGRESS',
  'REQUIRED',
  'RECEIVED',
  'INFO',
  'CORRECTION',
]);

const POSITIVE_TOKENS = new Set<string>([
  'POSTED',
  'APPROVED',
  'COMPLETED',
  'PAID',
  'RECORDED',
  'VERIFIED',
  'RESOLVED',
  'SETTLED',
  'CONFIRMED',
  'ACTIVE',
  'SUCCESS',
  'SUCCEEDED',
  'ISSUED',
  'VIEWED',
  'READ',
  'APPLIED',
  'SCROLLED',
  'SIMULATED',
]);

/**
 * Classifies a raw or display status string into one of three semantic color groups.
 * Never infers legal validity, tax credit, or settlement from display text.
 */
export function classifyTableStatusGroup(status: string | null | undefined): TableStatusGroup {
  if (!status) return 'pending';
  const normalized = status
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  if (!normalized) return 'pending';

  if (ATTENTION_STATUSES.has(normalized)) return 'attention';
  if (PENDING_STATUSES.has(normalized)) return 'pending';
  if (POSITIVE_STATUSES.has(normalized)) return 'positive';

  const tokens = normalized.split('_').filter(Boolean);
  if (tokens.some((token) => ATTENTION_TOKENS.has(token))) {
    return 'attention';
  }
  if (tokens.some((token) => NEGATION_OR_PENDING_TOKENS.has(token))) {
    return 'pending';
  }
  if (tokens.some((token) => POSITIVE_TOKENS.has(token))) {
    return 'positive';
  }
  return 'pending';
}

export function tableStatusBadgeClass(status: string | null | undefined): string {
  const group = classifyTableStatusGroup(status);
  return `taxpay-status-badge taxpay-status-badge--${group}`;
}
