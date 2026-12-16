import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCorrectionFieldDiffs,
  buildPaymentStatusHistory,
  CANONICAL_PAYMENT_STATUS_ORDER,
  canonicalPaymentStatusBadgeClass,
  canonicalPaymentStatusLabel,
  canonicalPaymentStatusTone,
  canReportReceivedPayment,
  matchLinkedCasesForTransaction,
  resolveCaseLifecycleStatus,
  resolvePaymentLifecycleStatus,
} from '../src/services/paymentStatusLifecycle';
import { classifyTableStatusGroup } from '../src/services/tableStatusGroup';

test('supports all 7 canonical display statuses in EN and BN with strictly 3 color tones', () => {
  assert.deepEqual(CANONICAL_PAYMENT_STATUS_ORDER, [
    'RECORDED',
    'REQUESTED_FOR_CORRECTION',
    'CORRECTION_APPROVED',
    'CORRECTION_REJECTED',
    'REPORTED',
    'REPORT_RESOLVED',
    'REPORT_REJECTED',
  ]);

  assert.equal(canonicalPaymentStatusLabel('RECORDED', 'en'), 'Recorded');
  assert.equal(canonicalPaymentStatusLabel('REQUESTED_FOR_CORRECTION', 'en'), 'Requested for correction');
  assert.equal(canonicalPaymentStatusLabel('CORRECTION_APPROVED', 'en'), 'Correction approved');
  assert.equal(canonicalPaymentStatusLabel('CORRECTION_REJECTED', 'en'), 'Correction rejected');
  assert.equal(canonicalPaymentStatusLabel('REPORTED', 'en'), 'Reported');
  assert.equal(canonicalPaymentStatusLabel('REPORT_RESOLVED', 'en'), 'Report resolved');
  assert.equal(canonicalPaymentStatusLabel('REPORT_REJECTED', 'en'), 'Report rejected');

  for (const status of CANONICAL_PAYMENT_STATUS_ORDER) {
    assert.ok(canonicalPaymentStatusLabel(status, 'bn').trim().length > 0);
  }

  // Strictly 3 semantic colors: green (positive), amber (pending), red (attention)
  assert.equal(canonicalPaymentStatusTone('RECORDED'), 'positive');
  assert.equal(canonicalPaymentStatusTone('CORRECTION_APPROVED'), 'positive');
  assert.equal(canonicalPaymentStatusTone('REPORT_RESOLVED'), 'positive');
  assert.equal(canonicalPaymentStatusTone('REQUESTED_FOR_CORRECTION'), 'pending');
  assert.equal(canonicalPaymentStatusTone('REPORTED'), 'pending');
  assert.equal(canonicalPaymentStatusTone('CORRECTION_REJECTED'), 'attention');
  assert.equal(canonicalPaymentStatusTone('REPORT_REJECTED'), 'attention');

  // Shared tableStatusGroup must match identically
  for (const status of CANONICAL_PAYMENT_STATUS_ORDER) {
    assert.equal(classifyTableStatusGroup(status), canonicalPaymentStatusTone(status));
    assert.equal(
      canonicalPaymentStatusBadgeClass(status),
      `taxpay-status-badge taxpay-status-badge--${canonicalPaymentStatusTone(status)}`,
    );
  }
});

test('resolves separate correction and reporting workflows accurately from authoritative Office/SQL states', () => {
  // Correction workflow
  assert.equal(
    resolveCaseLifecycleStatus({ caseKind: 'CORRECTION_REVIEW', officeSyncState: 'PENDING', reviewState: 'APPROVED' }),
    'REQUESTED_FOR_CORRECTION',
  );
  assert.equal(
    resolveCaseLifecycleStatus({ caseKind: 'CORRECTION_REVIEW', officeSyncState: 'ACKNOWLEDGED', reviewState: 'PENDING_OFFICER' }),
    'REQUESTED_FOR_CORRECTION',
  );
  assert.equal(
    resolveCaseLifecycleStatus({ caseKind: 'CORRECTION_REVIEW', officeSyncState: 'ACKNOWLEDGED', reviewState: 'MAKER_ACKNOWLEDGED' }),
    'REQUESTED_FOR_CORRECTION',
  );
  assert.equal(
    resolveCaseLifecycleStatus({ caseKind: 'CORRECTION_REVIEW', officeSyncState: 'ACKNOWLEDGED', reviewState: 'REVIEWER_VERIFIED' }),
    'REQUESTED_FOR_CORRECTION',
  );
  assert.equal(
    resolveCaseLifecycleStatus({ caseKind: 'CORRECTION_REVIEW', officeSyncState: 'ACKNOWLEDGED', reviewState: 'APPROVED' }),
    'CORRECTION_APPROVED',
  );
  assert.equal(
    resolveCaseLifecycleStatus({ caseKind: 'CORRECTION_REVIEW', officeSyncState: 'ACKNOWLEDGED', reviewState: 'REJECTED' }),
    'CORRECTION_REJECTED',
  );

  // Reporting workflow (separate display outcomes)
  assert.equal(
    resolveCaseLifecycleStatus({ caseKind: 'UNSOLICITED_PAYMENT_REPORT', officeSyncState: 'PENDING', reviewState: 'APPROVED' }),
    'REPORTED',
  );
  assert.equal(
    resolveCaseLifecycleStatus({ caseKind: 'UNSOLICITED_PAYMENT_REPORT', officeSyncState: 'ACKNOWLEDGED', reviewState: 'PENDING_OFFICER' }),
    'REPORTED',
  );
  assert.equal(
    resolveCaseLifecycleStatus({ caseKind: 'UNSOLICITED_PAYMENT_REPORT', officeSyncState: 'ACKNOWLEDGED', reviewState: 'APPROVED' }),
    'REPORT_RESOLVED',
  );
  assert.equal(
    resolveCaseLifecycleStatus({ caseKind: 'UNSOLICITED_PAYMENT_REPORT', officeSyncState: 'ACKNOWLEDGED', reviewState: 'APPROVER_CLOSED' }),
    'REPORT_RESOLVED',
  );
  assert.equal(
    resolveCaseLifecycleStatus({ caseKind: 'UNSOLICITED_PAYMENT_REPORT', officeSyncState: 'ACKNOWLEDGED', reviewState: 'REJECTED' }),
    'REPORT_REJECTED',
  );

  // Authenticated SQL inquiries without officeSyncState rely directly on office_review_state
  assert.equal(
    resolveCaseLifecycleStatus({ caseKind: 'UNSOLICITED_PAYMENT_REPORT', reviewState: 'APPROVED' }),
    'REPORT_RESOLVED',
  );
  assert.equal(
    resolveCaseLifecycleStatus({ caseKind: 'CORRECTION_REVIEW', reviewState: 'REJECTED' }),
    'CORRECTION_REJECTED',
  );
});

test('resolves single visible status across overlapping and repeated requests deterministically', () => {
  assert.equal(resolvePaymentLifecycleStatus([]), 'RECORDED');

  // Earlier rejected correction followed by a newer pending correction -> Requested for correction
  assert.equal(
    resolvePaymentLifecycleStatus([
      {
        id: 'case-1',
        caseKind: 'CORRECTION_REVIEW',
        officeSyncState: 'ACKNOWLEDGED',
        reviewState: 'REJECTED',
        createdAt: '2026-12-10T10:00:00Z',
        reviewUpdatedAt: '2026-12-11T10:00:00Z',
      },
      {
        id: 'case-2',
        caseKind: 'CORRECTION_REVIEW',
        officeSyncState: 'ACKNOWLEDGED',
        reviewState: 'PENDING_OFFICER',
        createdAt: '2026-12-12T10:00:00Z',
      },
    ]),
    'REQUESTED_FOR_CORRECTION',
  );

  // Approved correction later reported by recipient -> Reported (active pending wins)
  assert.equal(
    resolvePaymentLifecycleStatus([
      {
        id: 'corr-1',
        caseKind: 'CORRECTION_REVIEW',
        officeSyncState: 'ACKNOWLEDGED',
        reviewState: 'APPROVED',
        createdAt: '2026-12-10T10:00:00Z',
        reviewUpdatedAt: '2026-12-11T10:00:00Z',
      },
      {
        id: 'rep-1',
        caseKind: 'UNSOLICITED_PAYMENT_REPORT',
        officeSyncState: 'ACKNOWLEDGED',
        reviewState: 'PENDING_OFFICER',
        createdAt: '2026-12-12T10:00:00Z',
      },
    ]),
    'REPORTED',
  );

  // When both are decided, latest decision wins
  assert.equal(
    resolvePaymentLifecycleStatus([
      {
        id: 'corr-1',
        caseKind: 'CORRECTION_REVIEW',
        officeSyncState: 'ACKNOWLEDGED',
        reviewState: 'APPROVED',
        createdAt: '2026-12-10T10:00:00Z',
        reviewUpdatedAt: '2026-12-11T10:00:00Z',
      },
      {
        id: 'rep-1',
        caseKind: 'UNSOLICITED_PAYMENT_REPORT',
        officeSyncState: 'ACKNOWLEDGED',
        reviewState: 'APPROVED',
        createdAt: '2026-12-12T10:00:00Z',
        reviewUpdatedAt: '2026-12-13T10:00:00Z',
      },
    ]),
    'REPORT_RESOLVED',
  );
});

test('enforces recipient-only reporting eligibility and blocks self-initiated payments', () => {
  // Third-party payment to recipient -> eligible
  assert.deepEqual(
    canReportReceivedPayment({
      actorId: 'user2',
      actorTin: '222222222222',
      actorName: 'Meghna Trading Ltd.',
      payerId: 'user1',
      payerTin: '111111111111',
      payerName: 'Md. Arif Rahman',
      recipientId: 'user2',
      recipientTin: '222222222222',
      isRecipientNotice: true,
    }),
    { eligible: true },
  );

  // Self-initiated payment by actorId -> blocked
  assert.deepEqual(
    canReportReceivedPayment({
      actorId: 'user1',
      payerId: 'user1',
      recipientId: 'user1',
      isRecipientNotice: true,
    }),
    { eligible: false, reason: 'SELF_INITIATED' },
  );

  // Self-initiated payment by TIN -> blocked
  assert.deepEqual(
    canReportReceivedPayment({
      actorTin: '1111-1111-1111',
      payerTin: '111111111111',
      recipientTin: '111111111111',
      isRecipientNotice: true,
    }),
    { eligible: false, reason: 'SELF_INITIATED' },
  );

  // Self-initiated payment when only payerName is present -> blocked
  assert.deepEqual(
    canReportReceivedPayment({
      actorName: 'Md. Arif Rahman',
      payerName: 'Md. Arif Rahman',
      isRecipientNotice: true,
    }),
    { eligible: false, reason: 'SELF_INITIATED' },
  );

  // Explicit self-initiated flag -> blocked
  assert.deepEqual(
    canReportReceivedPayment({ isSelfInitiated: true }),
    { eligible: false, reason: 'SELF_INITIATED' },
  );
});

test('builds clean requested-change diffs omitting unchanged or empty fields', () => {
  const diffs = buildCorrectionFieldDiffs(
    {
      currentAY: '2026-27',
      proposedAY: '2026-2027', // normalized equal -> excluded
      currentCircle: 'Circle 05',
      proposedCircle: 'Circle 08', // changed -> included
      currentRange: 'Range 01',
      proposedRange: 'Range 02', // changed -> included
      currentHeadCode: '64',
      proposedHeadCode: '', // empty -> excluded
    },
    'en',
  );

  assert.equal(diffs.length, 2);
  assert.deepEqual(diffs[0], {
    key: 'circle',
    fieldLabel: 'Circle',
    originalValue: 'Circle 05',
    requestedValue: 'Circle 08',
  });
  assert.deepEqual(diffs[1], {
    key: 'range',
    fieldLabel: 'Range',
    originalValue: 'Range 01',
    requestedValue: 'Range 02',
  });

  // Payment head changes render human-readable section + title
  const headDiff = buildCorrectionFieldDiffs(
    { currentHeadCode: '64', proposedHeadCode: '74' },
    'en',
  );
  assert.equal(headDiff.length, 1);
  assert.match(headDiff[0].originalValue, /Sec\. 64/);
  assert.match(headDiff[0].requestedValue, /Sec\. 74/);
});

test('matches both correction and report cases and preserves full status history timeline', () => {
  const cases = [
    {
      id: 'corr-1',
      caseKind: 'CORRECTION_REVIEW',
      paymentId: 'pay-1',
      originalReference: 'ref-1',
      officeSyncState: 'ACKNOWLEDGED',
      reviewState: 'APPROVED',
      createdAt: '2026-12-13T10:00:00Z',
      reviewUpdatedAt: '2026-12-14T05:30:00Z',
      reason: 'Incorrect tax circle.',
      reviewReason: 'Circle updated after verification.',
    },
    {
      id: 'rep-1',
      caseKind: 'UNSOLICITED_PAYMENT_REPORT',
      paymentId: 'pay-1',
      originalReference: 'ref-1',
      recipientEventId: 'pay-1:alloc-1',
      officeSyncState: 'ACKNOWLEDGED',
      reviewState: 'PENDING_OFFICER',
      createdAt: '2026-12-14T06:00:00Z',
      reason: 'Unfamiliar payment received.',
    },
  ];

  const linked = matchLinkedCasesForTransaction(cases, { paymentId: 'pay-1', reference: 'ref-1' });
  assert.equal(linked.length, 2);
  assert.equal(resolvePaymentLifecycleStatus(linked), 'REPORTED');

  const history = buildPaymentStatusHistory(
    {
      paymentRecordedAt: '2026-12-13T09:00:00Z',
      paymentReference: 'ref-1',
      cases: linked,
    },
    'en',
  );
  // Preserves Recorded, Requested for correction, Correction approved, and Reported
  assert.deepEqual(
    history.map((h) => h.status),
    ['REPORTED', 'CORRECTION_APPROVED', 'REQUESTED_FOR_CORRECTION', 'RECORDED'],
  );
});

const target = { paymentId: 'parent', reference: 'receipt', eventId: 'parent:a', allocationId: 'a' };
const other = { paymentId: 'parent', originalReference: 'receipt', recipientEventId: 'parent:b', allocationId: 'b', caseKind: 'UNSOLICITED_PAYMENT_REPORT', reviewState: 'APPROVED' };
const own = { ...other, recipientEventId: 'parent:a', allocationId: 'a', reviewState: 'PENDING_OFFICER' };

test('recipient case status is scoped to the exact allocation, never to another allocation of the same payment', () => {
  assert.deepEqual(matchLinkedCasesForTransaction([other, own], target), [own]);
  assert.equal(resolvePaymentLifecycleStatus(matchLinkedCasesForTransaction([other], target)), 'RECORDED');
  assert.equal(resolvePaymentLifecycleStatus(matchLinkedCasesForTransaction([other, own], target)), 'REPORTED');
});

test('explicit identity mismatches and ambiguous parent-only cases do not leak status into recipient allocations', () => {
  assert.deepEqual(matchLinkedCasesForTransaction([{ ...own, paymentId: 'different' }, { ...own, allocationId: 'b' }, { ...own, recipientEventId: 'parent:b' }, { paymentId: 'parent', originalReference: 'receipt' }], target), []);
  assert.deepEqual(matchLinkedCasesForTransaction([{ ...own, allocationId: undefined }], target), [{ ...own, allocationId: undefined }]);
  assert.deepEqual(matchLinkedCasesForTransaction([{ ...own, recipientEventId: undefined }], target), [{ ...own, recipientEventId: undefined }]);
});

test('parent-level transaction history still aggregates cases linked to its payment', () => {
  assert.deepEqual(matchLinkedCasesForTransaction([other, own], { paymentId: 'parent', reference: 'receipt' }), [other, own]);
});

test('SQL recipient event keys isolate reports even without allocation IDs', () => {
  const row = { payment_id: 'parent', recipient_event_id: 'parent:a' };
  assert.deepEqual(matchLinkedCasesForTransaction([row, { ...row, recipient_event_id: 'parent:b' }], target), [row]);
});
