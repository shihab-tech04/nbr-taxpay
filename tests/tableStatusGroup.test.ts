import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyTableStatusGroup,
  tableStatusBadgeClass,
  type TableStatusGroup,
} from '../src/services/tableStatusGroup';

test('classifyTableStatusGroup collapses all citizen statuses into exactly 3 semantic groups', () => {
  const positiveCases = [
    'POSTED',
    'ACTIVE',
    'APPROVED',
    'COMPLETED',
    'PAID',
    'RECORDED',
    'SIMULATED',
    'SIMULATED_SUCCESS',
    'SCENARIO_POSTED',
    'VERIFIED',
    'RESOLVED',
    'VIEWED',
    'READ',
    'GATEWAY_SUCCESS',
    'TREASURY_SCROLLED',
    'CONFIRMED',
    'SETTLED',
    'ISSUED',
    'APPLIED',
  ];
  const pendingCases = [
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
    'REVIEW_REQUIRED',
    'PENDING_OFFICER',
    'NOT_VERIFIED',
    'UNVERIFIED',
    'UNKNOWN_REVIEW',
    'AWAITING_RECONCILIATION',
    'CORRECTION_REQUESTED',
  ];
  const attentionCases = [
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
    'DECLINED',
    'VOID',
  ];

  const observedGroups = new Set<TableStatusGroup>();

  for (const status of positiveCases) {
    const group = classifyTableStatusGroup(status);
    assert.equal(group, 'positive', `Expected positive for ${status}`);
    observedGroups.add(group);
  }
  for (const status of pendingCases) {
    const group = classifyTableStatusGroup(status);
    assert.equal(group, 'pending', `Expected pending for ${status}`);
    observedGroups.add(group);
  }
  for (const status of attentionCases) {
    const group = classifyTableStatusGroup(status);
    assert.equal(group, 'attention', `Expected attention for ${status}`);
    observedGroups.add(group);
  }

  assert.deepEqual([...observedGroups].sort(), ['attention', 'pending', 'positive']);
});

test('classifyTableStatusGroup never false-positives negated, incomplete, or pending compound statuses as positive', () => {
  const neverPositivePending = [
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
    'APPROVAL_PENDING',
    'PENDING_APPROVAL',
    'AWAITING_APPROVAL',
    'VERIFICATION_PENDING',
    'PENDING_VERIFICATION',
    'SIMULATED_INITIATED',
    'NOT_CONFIRMED',
    'PAYMENT_NOT_CONFIRMED',
    'UNCONFIRMED',
    'UNSETTLED',
    'NON_VERIFIED',
    'PARTIAL_POSTED',
    'RECORD_PENDING',
    'NOT_ACTIVE',
    'UN_APPROVED',
    'NOT_PAID',
  ];

  const neverPositiveAttention = [
    'DISAPPROVED',
    'UNSUCCESSFUL',
    'UNPAID',
    'FAILED_VERIFICATION',
    'REJECTED_APPROVAL',
    'CANCELLED_PAYMENT',
    'REVERSED_POSTED',
    'EXPIRED_ACTIVE',
    'INVALID_RECORDED',
    'DENIED_APPROVAL',
  ];

  for (const status of neverPositivePending) {
    assert.equal(
      classifyTableStatusGroup(status),
      'pending',
      `Expected pending (never positive) for ${status}`
    );
  }

  for (const status of neverPositiveAttention) {
    assert.equal(
      classifyTableStatusGroup(status),
      'attention',
      `Expected attention (never positive) for ${status}`
    );
  }
});

test('classifyTableStatusGroup handles lowercase, punctuation, whitespace, unknown, and empty values safely', () => {
  assert.equal(classifyTableStatusGroup('  posted  '), 'positive');
  assert.equal(classifyTableStatusGroup('payment-failed'), 'attention');
  assert.equal(classifyTableStatusGroup('awaiting reconciliation'), 'pending');
  assert.equal(classifyTableStatusGroup('not verified'), 'pending');
  assert.equal(classifyTableStatusGroup('not approved'), 'pending');
  assert.equal(classifyTableStatusGroup('approval pending'), 'pending');
  assert.equal(classifyTableStatusGroup('simulated initiated'), 'pending');
  assert.equal(classifyTableStatusGroup('CUSTOM_UNKNOWN_STATE'), 'pending');
  assert.equal(classifyTableStatusGroup('   '), 'pending');
  assert.equal(classifyTableStatusGroup(''), 'pending');
  assert.equal(classifyTableStatusGroup(null), 'pending');
  assert.equal(classifyTableStatusGroup(undefined), 'pending');
});

test('tableStatusBadgeClass returns deterministic shared badge classes', () => {
  assert.equal(tableStatusBadgeClass('POSTED'), 'taxpay-status-badge taxpay-status-badge--positive');
  assert.equal(tableStatusBadgeClass('PENDING'), 'taxpay-status-badge taxpay-status-badge--pending');
  assert.equal(tableStatusBadgeClass('NOT_APPROVED'), 'taxpay-status-badge taxpay-status-badge--pending');
  assert.equal(tableStatusBadgeClass('SIMULATED_INITIATED'), 'taxpay-status-badge taxpay-status-badge--pending');
  assert.equal(tableStatusBadgeClass('FAILED'), 'taxpay-status-badge taxpay-status-badge--attention');
  assert.equal(tableStatusBadgeClass('UNSUCCESSFUL'), 'taxpay-status-badge taxpay-status-badge--attention');
  assert.equal(tableStatusBadgeClass('REVERSED'), 'taxpay-status-badge taxpay-status-badge--attention');
  assert.equal(tableStatusBadgeClass('DISPUTED'), 'taxpay-status-badge taxpay-status-badge--attention');
  assert.equal(tableStatusBadgeClass('REQUESTED'), 'taxpay-status-badge taxpay-status-badge--pending');
});
