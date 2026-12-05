import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyFeedLoadFailure,
  applyFeedLoadStart,
  applyFeedLoadSuccess,
  createInitialFeedSnapshot,
} from '../src/services/useReceivedPaymentCardFeed';
import { groupReceivedPaymentNotificationCards } from '../src/services/receivedPaymentNotificationCards';
import type { StoredReceivedPaymentNotice } from '../src/services/demoReceivedPaymentNotices';

const sampleNotice: StoredReceivedPaymentNotice = {
  eventId: '00000000-0000-4000-8000-000000005511:allocation:1',
  paymentId: '00000000-0000-4000-8000-000000005511',
  allocationId: 'recipient-alloc-01',
  recipientTin: '123456789012',
  serviceCode: 'GIFT_TAX',
  headId: 'GIFT',
  assessmentYear: '2026-27',
  amountMinor: 12345,
  receiptReference: 'FIXTURE-5511',
  createdAt: '2026-11-25T10:30:00Z',
  payerName: 'Recorded payer',
  paymentStatus: 'SIMULATED_SUCCESS',
  isRead: false,
  acknowledgedAt: null,
};

test('F05 useReceivedPaymentCardFeed state machine distinguishes loading, verified empty, initial retrieval failure, and stale same-owner data', () => {
  const keyA = 'preview:user2';
  const keyB = 'preview:user3';

  // 1. Disabled / no owner -> idle
  const idle = createInitialFeedSnapshot('');
  assert.equal(idle.status, 'idle');
  assert.deepEqual(idle.cards, []);
  assert.equal(idle.stale, false);
  assert.equal(idle.retrievalError, '');

  // 2. Initial loading for owner keyA
  const loading = applyFeedLoadStart(null, keyA);
  assert.equal(loading.status, 'loading');
  assert.equal(loading.key, keyA);
  assert.deepEqual(loading.cards, []);
  assert.equal(loading.stale, false);

  // 3. Initial retrieval failure MUST NOT become verified empty (status='ready' with 0 cards)
  const failedEn = applyFeedLoadFailure(loading, keyA, 'en');
  assert.equal(failedEn.status, 'error');
  assert.equal(failedEn.key, keyA);
  assert.deepEqual(failedEn.cards, []);
  assert.equal(failedEn.stale, false);
  assert.equal(failedEn.retrievalError, 'Could not load received payment notices.');

  const failedBn = applyFeedLoadFailure(loading, keyA, 'bn');
  assert.equal(failedBn.status, 'error');
  assert.equal(failedBn.retrievalError, 'প্রাপ্ত পেমেন্টের বিজ্ঞপ্তি লোড করা যায়নি।');

  // 4. Retry transitions error -> loading -> ready (verified empty when 0 cards returned)
  const retryStart = applyFeedLoadStart(failedEn, keyA);
  assert.equal(retryStart.status, 'loading');
  assert.equal(retryStart.retrievalError, '');

  const verifiedEmpty = applyFeedLoadSuccess(keyA, []);
  assert.equal(verifiedEmpty.status, 'ready');
  assert.deepEqual(verifiedEmpty.cards, []);
  assert.equal(verifiedEmpty.stale, false);
  assert.equal(verifiedEmpty.retrievalError, '');

  // 5. Verified non-empty snapshot followed by a failed background poll preserves same-owner cards and marks stale=true
  const cards = groupReceivedPaymentNotificationCards([sampleNotice]);
  assert.equal(cards.length, 1);
  const verifiedReady = applyFeedLoadSuccess(keyA, cards);
  assert.equal(verifiedReady.status, 'ready');
  assert.equal(verifiedReady.cards.length, 1);
  assert.equal(verifiedReady.stale, false);

  const pollStart = applyFeedLoadStart(verifiedReady, keyA);
  assert.equal(pollStart.status, 'ready');
  assert.equal(pollStart.cards.length, 1);

  const staleAfterPollFailure = applyFeedLoadFailure(pollStart, keyA, 'en');
  assert.equal(staleAfterPollFailure.status, 'ready');
  assert.equal(staleAfterPollFailure.cards.length, 1);
  assert.equal(staleAfterPollFailure.stale, true);
  assert.equal(staleAfterPollFailure.retrievalError, 'Could not refresh received payment notices.');

  // 6. Subsequent network recovery clears stale flag and retrievalError
  const recovered = applyFeedLoadSuccess(keyA, cards);
  assert.equal(recovered.status, 'ready');
  assert.equal(recovered.stale, false);
  assert.equal(recovered.retrievalError, '');

  // 7. Owner switch from keyA to keyB immediately isolates state and never leaks keyA cards or stale state
  const switchedStart = applyFeedLoadStart(staleAfterPollFailure, keyB);
  assert.equal(switchedStart.key, keyB);
  assert.equal(switchedStart.status, 'loading');
  assert.deepEqual(switchedStart.cards, []);
  assert.equal(switchedStart.stale, false);
  assert.equal(switchedStart.retrievalError, '');

  const switchedFail = applyFeedLoadFailure(staleAfterPollFailure, keyB, 'en');
  assert.equal(switchedFail.key, keyB);
  assert.equal(switchedFail.status, 'error');
  assert.deepEqual(switchedFail.cards, []);
  assert.equal(switchedFail.stale, false);
});
