import test from 'node:test';
import assert from 'node:assert/strict';
import { matchLinkedCasesForTransaction, resolvePaymentLifecycleStatus } from '../src/services/paymentStatusLifecycle.ts';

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
