import test from 'node:test';
import assert from 'node:assert/strict';
import {DEMO_USER_IDS} from '../src/data/demoUsers';
import type {SimulationTransaction, SimulationUser} from '../src/contracts/paymentSimulationContract';
import {
  assertPreviewDashboardOwnerScope,
  normalizeDashboardYear,
  projectPreviewDashboard,
} from '../src/services/previewDashboardProjection';

function makeTx(overrides: Partial<SimulationTransaction> & Pick<SimulationTransaction, 'transactionId' | 'payer' | 'allocations'>): SimulationTransaction {
  const totalMinor = overrides.totalMinor ?? overrides.allocations.reduce((sum, a) => sum + a.amountMinor, 0);
  return {
    transactionId: overrides.transactionId,
    payer: overrides.payer,
    state: overrides.state ?? 'SIMULATED',
    createdAt: overrides.createdAt ?? '2026-12-01T10:00:00Z',
    simulationOnly: overrides.simulationOnly ?? true,
    totalMinor,
    allocations: overrides.allocations,
    events: overrides.events ?? [],
  };
}

test('normalizeDashboardYear normalizes short AY formats and preserves full AY strings', () => {
  assert.equal(normalizeDashboardYear('2026-27'), '2026-2027');
  assert.equal(normalizeDashboardYear('2025-26'), '2025-2026');
  assert.equal(normalizeDashboardYear('2026-2027'), '2026-2027');
});

test('all 30 preview accounts (user1..user30) reconcile own payer payments and AY filters accurately', () => {
  assert.equal(DEMO_USER_IDS.length, 30);
  for (let i = 0; i < DEMO_USER_IDS.length; i += 1) {
    const userId = DEMO_USER_IDS[i] as SimulationUser;
    const amount26 = (i + 1) * 10000;
    const amount25 = (i + 1) * 5000;
    const tx26 = makeTx({
      transactionId: `tx-${userId}-26`,
      payer: userId,
      createdAt: '2026-12-01T10:00:00Z',
      allocations: [{
        id: `alloc-${userId}-26`,
        lineNo: 1,
        beneficiary: userId,
        category: 'ADVANCE_TAX',
        assessmentYear: '2026-27',
        amountMinor: amount26,
      }],
    });
    const tx25 = makeTx({
      transactionId: `tx-${userId}-25`,
      payer: userId,
      createdAt: '2025-11-10T10:00:00Z',
      allocations: [{
        id: `alloc-${userId}-25`,
        lineNo: 1,
        beneficiary: userId,
        category: 'RETURN_TAX',
        assessmentYear: '2025-26',
        amountMinor: amount25,
      }],
    });

    assert.doesNotThrow(() => assertPreviewDashboardOwnerScope(userId, [tx26, tx25], [tx26, tx25]));

    const p26 = projectPreviewDashboard(userId, '2026-2027', [tx26, tx25], [tx26, tx25], ['2025-2026']);
    assert.equal(p26.overviewMode, 'payer');
    assert.equal(p26.payerTotal, BigInt(amount26));
    assert.equal(p26.receivedTotal, 0n);
    assert.equal(p26.overviewTotal, BigInt(amount26));
    assert.equal(p26.selfTotal, BigInt(amount26));
    assert.equal(p26.paidForOthersTotal, 0n);
    assert.equal(p26.completedCount, 1);
    assert.equal(p26.largestShare, 100);
    assert.deepEqual(p26.years, ['2026-2027', '2025-2026']);

    const p25 = projectPreviewDashboard(userId, '2025-2026', [tx26, tx25], [], ['2025-2026']);
    assert.equal(p25.payerTotal, BigInt(amount25));
    assert.equal(p25.overviewTotal, BigInt(amount25));
    assert.equal(p25.completedCount, 1);
  }
});

test('multi-beneficiary facilitator batch isolates each recipient to ONLY their own allocation', () => {
  const batchTx = makeTx({
    transactionId: 'batch-multi-01',
    payer: 'user2',
    createdAt: '2026-12-03T12:00:00Z',
    allocations: [
      {id: 'a1', lineNo: 1, beneficiary: 'user2', category: 'ADVANCE_TAX', assessmentYear: '2026-27', amountMinor: 50000},
      {id: 'a2', lineNo: 2, beneficiary: 'user5', category: 'GIFT_TAX', assessmentYear: '2026-27', amountMinor: 100000},
      {id: 'a3', lineNo: 3, beneficiary: 'user6', category: 'TRAVEL_TAX', assessmentYear: '2026-27', amountMinor: 250000},
    ],
  });

  // Facilitator user2 sees full batch split between self (500) and others (3500), never double-counted when echoed in beneficiary feed.
  assert.doesNotThrow(() => assertPreviewDashboardOwnerScope('user2', [batchTx], [batchTx]));
  const facilitator = projectPreviewDashboard('user2', '2026-2027', [batchTx], [batchTx], ['2026-2027']);
  assert.equal(facilitator.overviewMode, 'payer');
  assert.equal(facilitator.payerTotal, 400000n);
  assert.equal(facilitator.receivedTotal, 0n);
  assert.equal(facilitator.overviewTotal, 400000n);
  assert.equal(facilitator.selfTotal, 50000n);
  assert.equal(facilitator.paidForOthersTotal, 350000n);
  assert.equal(facilitator.completedCount, 1);

  // Recipient user5 sees ONLY user5's 1000 allocation, never user6's 2500 or facilitator's 4000 batch total.
  assert.doesNotThrow(() => assertPreviewDashboardOwnerScope('user5', [], [batchTx]));
  const recipient5 = projectPreviewDashboard('user5', '2026-2027', [], [batchTx], ['2026-2027']);
  assert.equal(recipient5.overviewMode, 'recipient');
  assert.equal(recipient5.payerTotal, 0n);
  assert.equal(recipient5.receivedTotal, 100000n);
  assert.equal(recipient5.overviewTotal, 100000n);
  assert.equal(recipient5.completedCount, 1);
  assert.equal(recipient5.receivedRows.length, 1);
  assert.deepEqual(recipient5.receivedRows[0].allocations.map(a => a.beneficiary), ['user5']);
  assert.equal(recipient5.journeyRows[0].role, 'recipient');

  // Recipient user6 sees ONLY user6's 2500 allocation.
  assert.doesNotThrow(() => assertPreviewDashboardOwnerScope('user6', [], [batchTx]));
  const recipient6 = projectPreviewDashboard('user6', '2026-2027', [], [batchTx], ['2026-2027']);
  assert.equal(recipient6.overviewMode, 'recipient');
  assert.equal(recipient6.receivedTotal, 250000n);
  assert.equal(recipient6.overviewTotal, 250000n);
  assert.deepEqual(recipient6.receivedRows[0].allocations.map(a => a.beneficiary), ['user6']);
});

test('combined payer and recipient activity stays separated without conflating facilitator totals with received allocations', () => {
  const ownPayment = makeTx({
    transactionId: 'own-pay-01',
    payer: 'user2',
    createdAt: '2026-12-02T09:00:00Z',
    allocations: [
      {id: 'own-a1', lineNo: 1, beneficiary: 'user2', category: 'ADVANCE_TAX', assessmentYear: '2026-27', amountMinor: 125000},
    ],
  });
  const receivedFromUser3 = makeTx({
    transactionId: 'recv-pay-01',
    payer: 'user3',
    createdAt: '2026-12-04T15:00:00Z',
    allocations: [
      {id: 'r-a1', lineNo: 1, beneficiary: 'user2', category: 'GIFT_TAX', assessmentYear: '2026-27', amountMinor: 40000},
      {id: 'r-a2', lineNo: 2, beneficiary: 'user4', category: 'GIFT_TAX', assessmentYear: '2026-27', amountMinor: 90000},
    ],
  });

  assert.doesNotThrow(() => assertPreviewDashboardOwnerScope('user2', [ownPayment], [ownPayment, receivedFromUser3]));
  const combined = projectPreviewDashboard('user2', '2026-2027', [ownPayment, ownPayment], [ownPayment, receivedFromUser3, receivedFromUser3], ['2026-2027']);

  // Facilitator payer total is NOT summed with received allocation total.
  assert.equal(combined.overviewMode, 'payer');
  assert.equal(combined.payerTotal, 125000n);
  assert.equal(combined.receivedTotal, 40000n);
  assert.equal(combined.overviewTotal, 125000n);
  assert.equal(combined.completedCount, 2);
  // Chronologically ordered (newest first), deduplicated, and role-tagged.
  assert.deepEqual(combined.journeyRows.map(r => [r.id, r.role, r.amountMinor]), [
    ['recv-pay-01', 'recipient', 40000n],
    ['own-pay-01', 'payer', 125000n],
  ]);
});

test('non-SIMULATED records are excluded from completed totals', () => {
  const pendingTx = makeTx({
    transactionId: 'pending-01',
    payer: 'user10',
    state: 'PENDING' as SimulationTransaction['state'],
    allocations: [{id: 'p1', lineNo: 1, beneficiary: 'user10', category: 'ADVANCE_TAX', assessmentYear: '2026-27', amountMinor: 50000}],
  });
  const result = projectPreviewDashboard('user10', '2026-2027', [pendingTx], [], ['2026-2027']);
  assert.equal(result.overviewMode, 'empty');
  assert.equal(result.overviewTotal, 0n);
  assert.equal(result.completedCount, 0);
});

test('assertPreviewDashboardOwnerScope fails closed on cross-owner or non-simulation leakage', () => {
  const otherPayerTx = makeTx({
    transactionId: 'leak-01',
    payer: 'user9',
    allocations: [{id: 'l1', lineNo: 1, beneficiary: 'user9', category: 'ADVANCE_TAX', assessmentYear: '2026-27', amountMinor: 10000}],
  });
  assert.throws(() => assertPreviewDashboardOwnerScope('user2', [otherPayerTx], []), /Dashboard owner mismatch/);
  assert.throws(() => assertPreviewDashboardOwnerScope('user2', [], [otherPayerTx]), /Dashboard owner mismatch/);

  const nonSimTx = makeTx({
    transactionId: 'non-sim-01',
    payer: 'user2',
    simulationOnly: false as unknown as true,
    allocations: [{id: 'ns1', lineNo: 1, beneficiary: 'user2', category: 'ADVANCE_TAX', assessmentYear: '2026-27', amountMinor: 10000}],
  });
  assert.throws(() => assertPreviewDashboardOwnerScope('user2', [nonSimTx], []), /Dashboard owner mismatch/);
});
