import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyFeedLoadFailure,
  applyFeedLoadStart,
  applyFeedLoadSuccess,
  createInitialFeedSnapshot,
  createReceivedPaymentFeedEngine,
  resolveRenderedDismissalEvents,
  retranslateFeedSnapshot,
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

const newlyPolledNotice: StoredReceivedPaymentNotice = {
  ...sampleNotice,
  eventId: '00000000-0000-4000-8000-000000005522:allocation:1',
  paymentId: '00000000-0000-4000-8000-000000005522',
  allocationId: 'recipient-alloc-02',
  receiptReference: 'FIXTURE-5522',
  createdAt: '2026-11-26T10:30:00Z',
  amountMinor: 67890,
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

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

  // 8. Logout (empty key) immediately clears owner snapshot to idle
  const loggedOut = applyFeedLoadStart(verifiedReady, '');
  assert.equal(loggedOut.key, '');
  assert.equal(loggedOut.status, 'idle');
  assert.deepEqual(loggedOut.cards, []);
  assert.equal(loggedOut.stale, false);
  assert.equal(loggedOut.retrievalError, '');
});

test('F05 useReceivedPaymentCardFeed retranslates retrieval and stale errors on locale change and dismisses only rendered shownUnread events during concurrent polling', () => {
  const key = 'preview:user2';
  const cardsInitial = groupReceivedPaymentNotificationCards([sampleNotice]);
  const ready = applyFeedLoadSuccess(key, cardsInitial);
  const staleEn = applyFeedLoadFailure(ready, key, 'en');
  const staleBn = retranslateFeedSnapshot(staleEn, 'bn');
  assert.ok(staleBn);
  assert.equal(staleBn.status, 'ready');
  assert.equal(staleBn.stale, true);
  assert.equal(staleBn.cards.length, 1);
  assert.equal(staleBn.retrievalError, 'প্রাপ্ত পেমেন্টের বিজ্ঞপ্তি হালনাগাদ করা যায়নি।');

  const errorEn = applyFeedLoadFailure(null, key, 'en');
  const errorBn = retranslateFeedSnapshot(errorEn, 'bn');
  assert.ok(errorBn);
  assert.equal(errorBn.status, 'error');
  assert.equal(errorBn.retrievalError, 'প্রাপ্ত পেমেন্টের বিজ্ঞপ্তি লোড করা যায়নি।');

  // Rendered shownUnread list captured before concurrent poll arrival:
  const shownUnreadBeforePoll = cardsInitial.flatMap(card => card.unreadEventIds);
  assert.deepEqual(shownUnreadBeforePoll, [sampleNotice.eventId]);

  // Background poll adds a new unseen notice while the user is inspecting a certificate or closing the modal:
  const cardsAfterConcurrentPoll = groupReceivedPaymentNotificationCards([sampleNotice, newlyPolledNotice]);
  assert.equal(cardsAfterConcurrentPoll.length, 2);

  // Dismissal must acknowledge ONLY the rendered shownUnread event, never the newly polled unseen event:
  const toDismiss = resolveRenderedDismissalEvents(cardsAfterConcurrentPoll, shownUnreadBeforePoll);
  assert.deepEqual(toDismiss, [sampleNotice.eventId]);
  assert.equal(toDismiss.includes(newlyPolledNotice.eventId), false);
});

test('F05 createReceivedPaymentFeedEngine handles initial failure/retry, stale poll suppression, dismiss verification, and owner switch isolation', async () => {
  const reads: Array<{ owner: string; d: ReturnType<typeof deferred<StoredReceivedPaymentNotice[]>> }> = [];
  const ackCalls: Array<{ owner: string; eventId: string; d: ReturnType<typeof deferred<void>> }> = [];
  let latestState = { snapshot: null as ReturnType<typeof createInitialFeedSnapshot> | null, busy: false, error: '' };

  const engine = createReceivedPaymentFeedEngine({
    read: async (_kind, owner) => {
      const d = deferred<StoredReceivedPaymentNotice[]>();
      reads.push({ owner, d });
      return d.promise;
    },
    ack: async ( _kind, owner, eventId) => {
      const d = deferred<void>();
      ackCalls.push({ owner, eventId, d });
      return d.promise;
    },
    usesDismissFlag: () => true,
    onStateChange: state => {
      latestState = state;
    },
  });

  // 1. Activate preview:user2 and fail initial read -> must be 'error', never verified empty
  engine.activateScope('preview', 'user2', true);
  assert.equal(latestState.snapshot?.status, 'loading');
  const pFail = engine.refresh();
  assert.equal(reads.length, 1);
  reads[0].d.reject(new Error('503'));
  await pFail;
  assert.equal(latestState.snapshot?.status, 'error');
  assert.equal(latestState.snapshot?.cards.length, 0);

  // 2. Retry succeeds with 1 notice, then a slow stale poll resolves AFTER a newer poll -> stale poll ignored
  const pRetry = engine.refresh();
  reads[1].d.resolve([sampleNotice]);
  await pRetry;
  assert.equal(latestState.snapshot?.status, 'ready');
  assert.equal(latestState.snapshot?.cards.length, 1);

  const pSlow = engine.refresh();
  const pFast = engine.refresh();
  assert.equal(reads.length, 4);
  reads[3].d.resolve([{ ...sampleNotice, isDismissed: false }, newlyPolledNotice]);
  await pFast;
  assert.equal(latestState.snapshot?.cards.length, 2);

  // Slow poll resolves with old 1-item result -> must be discarded
  reads[2].d.resolve([sampleNotice]);
  await pSlow;
  assert.equal(latestState.snapshot?.cards.length, 2);

  // 3. Dismiss only shownUnread ([sampleNotice.eventId]); concurrent refresh is blocked while dismiss lock is active
  const pDismiss = engine.dismiss([sampleNotice.eventId]);
  assert.equal(latestState.busy, true);
  assert.equal(ackCalls.length, 1);
  assert.equal(ackCalls[0].eventId, sampleNotice.eventId);

  // Concurrent refresh while ack is in-flight does not trigger a read
  await engine.refresh();
  assert.equal(reads.length, 4);

  // Fail read-back verification first (server reports isDismissed: false) -> surfaces error & clears busy
  ackCalls[0].d.resolve();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(reads.length, 5);
  reads[4].d.resolve([{ ...sampleNotice, isDismissed: false }, newlyPolledNotice]);
  await pDismiss;
  assert.equal(latestState.busy, false);
  assert.equal(latestState.error, 'Could not confirm dismissal. Please retry.');

  // Localization updates dismiss error immediately
  engine.setLanguage('bn');
  assert.equal(latestState.error, 'বিজ্ঞপ্তি বন্ধ করা যায়নি। আবার চেষ্টা করুন।');
  engine.setLanguage('en');

  // 4. Retry dismiss succeeds when server returns isDismissed: true; newlyPolledNotice stays unread/undismissed
  const pDismissOk = engine.dismiss([sampleNotice.eventId]);
  assert.equal(ackCalls.length, 2);
  ackCalls[1].d.resolve();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(reads.length, 6);
  reads[5].d.resolve([{ ...sampleNotice, isDismissed: true }, { ...newlyPolledNotice, isDismissed: false }]);
  await pDismissOk;
  assert.equal(latestState.busy, false);
  assert.equal(latestState.error, '');
  assert.equal(latestState.snapshot?.cards.length, 1);
  assert.equal(latestState.snapshot?.cards[0].paymentId, newlyPolledNotice.paymentId);

  // 5. Owner switch mid-dismiss discards late user2 ack/read without touching user3 state
  const pLateDismiss = engine.dismiss([newlyPolledNotice.eventId]);
  assert.equal(ackCalls.length, 3);
  engine.activateScope('preview', 'user3', true);
  assert.equal(latestState.snapshot?.key, 'preview:user3');
  assert.equal(latestState.snapshot?.status, 'loading');
  assert.equal(latestState.busy, false);
  assert.equal(latestState.error, '');

  // Late user2 ack rejects -> ignored cleanly
  ackCalls[2].d.reject(new Error('network abort'));
  await pLateDismiss;
  assert.equal(latestState.snapshot?.key, 'preview:user3');
  assert.equal(latestState.busy, false);
  assert.equal(latestState.error, '');
});

