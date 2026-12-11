import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assessmentYearsMatch,
  categoryMatchesDrilldownService,
  matchesAllocationDrilldown,
  normalizeDrilldownService,
  normalizeDrilldownTag,
  normalizeDrilldownTin,
  normalizeDrilldownYear,
  transactionMatchesAllocationDrilldown,
  type DrilldownAllocationCandidate,
} from '../src/utils/dashboardHistoryDrilldown.ts';

test('single matching allocation satisfies combined recipient, service, tag and assessment-year drill-down', () => {
  const allocations: DrilldownAllocationCandidate[] = [
    {
      assessmentYear: '2025-2026',
      category: 'TAX_WITH_RETURN',
      beneficiary: 'user2',
      recipientTin: '222222222222',
      tag: 'family',
    },
  ];
  assert.equal(
    transactionMatchesAllocationDrilldown(allocations, {
      year: '2025-2026',
      service: 'income',
      beneficiary: 'user2',
      recipientTin: '222222222222',
      tag: 'family',
      tagsReady: true,
    }),
    true
  );
  // Short-form AY matches canonical long-form AY on the same allocation.
  assert.equal(
    transactionMatchesAllocationDrilldown(allocations, {
      year: '2025-26',
      service: 'income',
      recipientTin: '222222222222',
    }),
    true
  );
});

test('cross-allocation false positives are rejected when predicates only match different allocations of one parent batch', () => {
  const multiAllocationBatch: DrilldownAllocationCandidate[] = [
    {
      assessmentYear: '2025-2026',
      category: 'TAX_WITH_RETURN',
      beneficiary: 'user2',
      recipientTin: '222222222222',
      tag: 'family',
    },
    {
      assessmentYear: '2026-2027',
      category: 'ADVANCE_TAX',
      beneficiary: 'user3',
      recipientTin: '333333333333',
      tag: 'clients',
    },
  ];

  // Recipient from allocation 1 + AY from allocation 2 -> MUST REJECT.
  assert.equal(
    transactionMatchesAllocationDrilldown(multiAllocationBatch, {
      year: '2026-2027',
      recipientTin: '222222222222',
    }),
    false
  );

  // Service from allocation 2 + tag from allocation 1 -> MUST REJECT.
  assert.equal(
    transactionMatchesAllocationDrilldown(multiAllocationBatch, {
      service: 'ait',
      tag: 'family',
      tagsReady: true,
    }),
    false
  );

  // Beneficiary from allocation 1 + service from allocation 2 -> MUST REJECT.
  assert.equal(
    transactionMatchesAllocationDrilldown(multiAllocationBatch, {
      beneficiary: 'user2',
      service: 'ait',
    }),
    false
  );

  // Exact match on allocation 2 -> MUST PASS.
  assert.equal(
    transactionMatchesAllocationDrilldown(multiAllocationBatch, {
      year: '2026-2027',
      service: 'ait',
      beneficiary: 'user3',
      recipientTin: '333333333333',
      tag: 'clients',
      tagsReady: true,
    }),
    true
  );
});

test('missing or empty allocations fail closed when any allocation filter is active, and pass when unfiltered', () => {
  assert.equal(transactionMatchesAllocationDrilldown([], {}), true);
  assert.equal(transactionMatchesAllocationDrilldown([], { year: 'all', service: 'all', tag: 'all' }), true);
  assert.equal(transactionMatchesAllocationDrilldown([], { year: '2025-2026' }), false);
  assert.equal(transactionMatchesAllocationDrilldown([], { service: 'travel' }), false);
  assert.equal(transactionMatchesAllocationDrilldown([], { recipientTin: '222222222222' }), false);
});

test('tag filter fails closed when saved beneficiary tags are not yet loaded', () => {
  const allocation: DrilldownAllocationCandidate = {
    assessmentYear: '2025-2026',
    category: 'TAX_WITH_RETURN',
    recipientTin: '222222222222',
    tag: 'family',
  };
  assert.equal(matchesAllocationDrilldown(allocation, { tag: 'family', tagsReady: false }), false);
  assert.equal(matchesAllocationDrilldown(allocation, { tag: 'family', tagsReady: true }), true);
});

test('Travel Tax service filter matches TRAVEL_TAX records and rejects unrelated categories', () => {
  assert.equal(categoryMatchesDrilldownService('TRAVEL_TAX', 'travel'), true);
  assert.equal(categoryMatchesDrilldownService('TAX_WITH_RETURN', 'travel'), false);
  assert.equal(categoryMatchesDrilldownService('OTHER_TAX_PAYMENT', 'travel'), false);
  assert.equal(categoryMatchesDrilldownService('TRAVEL_TAX', 'other'), false);
  assert.equal(categoryMatchesDrilldownService('GIFT_TAX', 'other'), true);
  assert.equal(categoryMatchesDrilldownService('PENALTY', 'other'), true);
  assert.equal(categoryMatchesDrilldownService('', 'other'), false);

  const travelRecord: DrilldownAllocationCandidate[] = [
    {
      assessmentYear: '2025-2026',
      category: 'TRAVEL_TAX',
      recipientTin: '111111111111',
      tag: 'own',
    },
  ];
  assert.equal(
    transactionMatchesAllocationDrilldown(travelRecord, { service: 'travel', year: '2025-2026' }),
    true
  );
  assert.equal(
    transactionMatchesAllocationDrilldown(travelRecord, { service: 'income', year: '2025-2026' }),
    false
  );
});

test('normalizers sanitize year, TIN, service and tag inputs strictly', () => {
  assert.equal(normalizeDrilldownYear('2025-26'), '2025-2026');
  assert.equal(normalizeDrilldownYear('2025-2026'), '2025-2026');
  assert.equal(normalizeDrilldownYear('all'), null);
  assert.equal(normalizeDrilldownYear('bad-year'), null);
  assert.equal(assessmentYearsMatch('2025-26', '2025-2026'), true);
  assert.equal(assessmentYearsMatch('2024-25', '2025-2026'), false);

  assert.equal(normalizeDrilldownTin('123456789012'), '123456789012');
  assert.equal(normalizeDrilldownTin('1234567890123'), '1234567890123');
  assert.equal(normalizeDrilldownTin('12345'), '');
  assert.equal(normalizeDrilldownTin('abc'), '');

  assert.equal(normalizeDrilldownService('travel'), 'travel');
  assert.equal(normalizeDrilldownService('invalid'), 'all');
  assert.equal(normalizeDrilldownTag('family'), 'family');
  assert.equal(normalizeDrilldownTag('invalid'), 'all');
});
