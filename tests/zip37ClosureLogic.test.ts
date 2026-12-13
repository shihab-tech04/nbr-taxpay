import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHeroServiceSlices } from '../src/components/screens/DashboardSharedComposition';
import { formatDashboardChartMoney } from '../src/components/screens/dashboardBentoAnalytics';
import { filterUser1HistoryRows } from '../src/components/screens/user1-demo/user1ActivityBuilders';
import type { StoryRecordItem } from '../src/components/screens/user1-demo/storyFixture';
import type { ChallanReceipt } from '../src/types/tax';

test('buildHeroServiceSlices keeps top 3 categories and rolls remaining categories into OTHER_CATEGORIES totaling 100%', () => {
  const entries = [
    { key: 'TAX_WITH_RETURN', label: 'Tax with Return', amountMinor: 500000n },
    { key: 'ADVANCE_TAX', label: 'Advance Tax', amountMinor: 300000n },
    { key: 'SOURCE_TAX_DEPOSIT', label: 'Source Tax', amountMinor: 150000n },
    { key: 'TRAVEL_TAX', label: 'Travel tax', amountMinor: 30000n },
    { key: 'GIFT_TAX', label: 'Gift Tax', amountMinor: 20000n },
  ];
  const slices = buildHeroServiceSlices(entries, 'en', formatDashboardChartMoney);
  assert.equal(slices.length, 4);
  assert.equal(slices[0].key, 'TAX_WITH_RETURN');
  assert.equal(slices[1].key, 'ADVANCE_TAX');
  assert.equal(slices[2].key, 'SOURCE_TAX_DEPOSIT');
  assert.equal(slices[3].key, 'OTHER_CATEGORIES');
  assert.equal(slices[3].label, 'Other categories');
  assert.equal(slices[3].amountMinor, 50000n);
  const sum = slices.reduce((acc, slice) => acc + slice.amountMinor, 0n);
  assert.equal(sum, 1000000n);

  const bnSlices = buildHeroServiceSlices(entries, 'bn', formatDashboardChartMoney);
  assert.equal(bnSlices[3].label, 'অন্যান্য খাত');
});

test('filterUser1HistoryRows prevents cross-allocation false positives across multi-allocation SQL records', () => {
  const beneficiaryA = '100000000002';
  const beneficiaryB = '100000000003';
  const receipt: ChallanReceipt = {
    id: 'tx-multi',
    paymentTransactionId: 'tx-multi',
    challanNo: 'CH-MULTI-1',
    tokenNumber: '—',
    paymentCategory: 'OTHER_TAX_PAYMENT',
    assessmentYear: '2026-27',
    payerName: 'User 1',
    payerTin: '100000000001',
    taxpayerTin: '100000000001',
    taxZone: '',
    taxCircle: '',
    isRepresentativePayment: true,
    isWithholding: false,
    items: [],
    allocationItems: [
      {
        taxpayerName: 'Person A',
        taxpayerTin: beneficiaryA,
        paymentServiceEn: 'Other Tax',
        paymentServiceBn: 'অন্যান্য কর',
        assessmentYear: '2026-27',
        amountMinor: 100000,
      },
      {
        taxpayerName: 'Person B',
        taxpayerTin: beneficiaryB,
        paymentServiceEn: 'Other Tax',
        paymentServiceBn: 'অন্যান্য কর',
        assessmentYear: '2025-26',
        amountMinor: 200000,
      },
    ],
    totalAmount: 3000,
    paymentMethod: 'SIMULATED',
    gatewayTransactionId: 'tx-multi',
    treasuryStatus: 'INITIATED',
    taxCreditStatus: 'PENDING_RECONCILIATION',
    createdAt: '2026-08-10T10:00:00Z',
    isSimulatedDemo: true,
  };
  const item: StoryRecordItem = {
    id: 'tx-multi',
    year: '2026-2027',
    years: ['2026-2027', '2025-2026'],
    date: '2026-08-10',
    kind: 'income',
    ref: 'CH-MULTI-1',
    title: 'Multi allocation payment',
    detail: 'Multi allocation',
    amount: 3000,
    state: 'POSTED',
    sql: { receipts: [receipt] },
  };
  const baseParams = {
    historyScoped: [item],
    historyYear: '2026-2027',
    dashboardHistorySource: 'all' as const,
    dashboardHistoryService: 'all' as const,
    dashboardHistoryCompletedOnly: false,
    kind: 'all' as const,
    status: 'all' as const,
    monthFilter: 'all',
    reviewFilter: null,
    beneficiaryFilter: beneficiaryB,
    paymentTagFilter: 'all' as const,
    tagLoadState: 'ready' as const,
    savedTagPeople: [],
    query: '',
    transactionBeneficiaries: () => [
      { name: 'Person A', tin: beneficiaryA, tag: null, heads: ['Other Tax'], assessmentYears: ['2026-2027'] },
      { name: 'Person B', tin: beneficiaryB, tag: null, heads: ['Other Tax'], assessmentYears: ['2025-2026'] },
    ],
    payerName: () => 'User 1',
  };

  // Person B's allocation belongs only to 2025-2026, not 2026-2027.
  assert.equal(filterUser1HistoryRows(baseParams).length, 0);
  // In 2025-2026, Person B matches accurately.
  assert.equal(filterUser1HistoryRows({ ...baseParams, historyYear: '2025-2026' }).length, 1);
  // In 2026-2027, Person A matches accurately.
  assert.equal(filterUser1HistoryRows({ ...baseParams, beneficiaryFilter: beneficiaryA }).length, 1);
});
