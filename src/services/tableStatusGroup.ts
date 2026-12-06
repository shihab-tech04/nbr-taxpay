/**
 * Shared 3-group semantic status classification for citizen tables.
 * Consolidates noisy multi-hue status badges into three WCAG AA groups
 * ('positive' | 'pending' | 'attention') while keeping every distinct
 * status text label (EN/BN) completely unchanged.
 */
export type TableStatusGroup = 'positive' | 'pending' | 'attention';

const POSITIVE_STATUSES = new Set<string>([
  'POSTED',
  'ACTIVE',
  'APPROVED',
  'COMPLETED',
  'PAID',
  'RECORDED',
  'SIMULATED',
  'VERIFIED',
  'RESOLVED',
  'VIEWED',
  'READ',
  'APPLIED',
  'ISSUED',
  'SETTLED',
]);

const ATTENTION_STATUSES = new Set<string>([
  'FAILED',
  'REJECTED',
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
]);

const PENDING_STATUSES = new Set<string>([
  'PENDING',
  'REQUESTED',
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

  if (POSITIVE_STATUSES.has(normalized)) return 'positive';
  if (ATTENTION_STATUSES.has(normalized)) return 'attention';
  if (PENDING_STATUSES.has(normalized)) return 'pending';

  if (
    normalized.includes('FAIL') ||
    normalized.includes('REJECT') ||
    normalized.includes('DISPUT') ||
    normalized.includes('REVERS') ||
    normalized.includes('EXPIR') ||
    normalized.includes('REVOK') ||
    normalized.includes('CANCEL') ||
    normalized.includes('ERROR')
  ) {
    return 'attention';
  }
  if (normalized.includes('NOT_VERIF') || normalized.includes('UNVERIF')) {
    return 'pending';
  }
  if (
    normalized.includes('APPROV') ||
    normalized.includes('COMPLET') ||
    normalized.includes('RECORD') ||
    normalized.includes('POSTED') ||
    normalized.includes('SIMULATED') ||
    normalized.includes('SUCCESS') ||
    normalized.includes('ACTIVE') ||
    normalized.includes('VERIF') ||
    normalized.includes('RESOLV')
  ) {
    return 'positive';
  }
  return 'pending';
}

export function tableStatusBadgeClass(status: string | null | undefined): string {
  const group = classifyTableStatusGroup(status);
  return `taxpay-status-badge taxpay-status-badge--${group}`;
}
