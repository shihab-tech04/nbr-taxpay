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

test('classifyTableStatusGroup handles lowercase, punctuation, whitespace, and empty values safely', () => {
  assert.equal(classifyTableStatusGroup('  posted  '), 'positive');
  assert.equal(classifyTableStatusGroup('payment-failed'), 'attention');
  assert.equal(classifyTableStatusGroup('awaiting reconciliation'), 'pending');
  assert.equal(classifyTableStatusGroup('not verified'), 'pending');
  assert.equal(classifyTableStatusGroup(''), 'pending');
  assert.equal(classifyTableStatusGroup(null), 'pending');
  assert.equal(classifyTableStatusGroup(undefined), 'pending');
});

test('tableStatusBadgeClass returns deterministic shared badge classes', () => {
  assert.equal(tableStatusBadgeClass('POSTED'), 'taxpay-status-badge taxpay-status-badge--positive');
  assert.equal(tableStatusBadgeClass('PENDING'), 'taxpay-status-badge taxpay-status-badge--pending');
  assert.equal(tableStatusBadgeClass('FAILED'), 'taxpay-status-badge taxpay-status-badge--attention');
  assert.equal(tableStatusBadgeClass('REVERSED'), 'taxpay-status-badge taxpay-status-badge--attention');
  assert.equal(tableStatusBadgeClass('DISPUTED'), 'taxpay-status-badge taxpay-status-badge--attention');
  assert.equal(tableStatusBadgeClass('REQUESTED'), 'taxpay-status-badge taxpay-status-badge--pending');
});
