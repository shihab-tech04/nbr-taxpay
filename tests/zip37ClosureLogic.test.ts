import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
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

test('REV38 B00: package.json and package-lock.json stay reconciled with no competing lockfiles', () => {
  assert.equal(fs.existsSync('bun.lock'), false, 'bun.lock competing lockfile must not exist');
  assert.equal(fs.existsSync('yarn.lock'), false, 'yarn.lock competing lockfile must not exist');
  assert.equal(fs.existsSync('pnpm-lock.yaml'), false, 'pnpm-lock.yaml competing lockfile must not exist');

  const pkg = JSON.parse(fs.readFileSync('package.json', 'utf8')) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  const lock = JSON.parse(fs.readFileSync('package-lock.json', 'utf8')) as {
    packages: Record<string, { version?: string; dependencies?: Record<string, string>; devDependencies?: Record<string, string> }>;
  };
  const rootLock = lock.packages[''];
  for (const [name, spec] of Object.entries(pkg.dependencies ?? {})) {
    assert.equal(rootLock?.dependencies?.[name], spec, `lockfile dependency spec mismatch for ${name}`);
  }
  for (const [name, spec] of Object.entries(pkg.devDependencies ?? {})) {
    assert.equal(rootLock?.devDependencies?.[name], spec, `lockfile devDependency spec mismatch for ${name}`);
  }
  assert.equal(lock.packages['node_modules/dompurify']?.version, '3.5.1');
});

test('REV38 B01: non-print citizen UI stylesheets enforce >= 14px minimum typography', () => {
  const uiSheets = [
    'src/styles/taxpay-citizen.css',
    'src/styles/taxpay-unified-v3.css',
    'src/styles/taxpay-dashboard-bento.css',
    'src/styles/taxpay-service-choice.css',
    'src/styles/other-tax-modal.css',
    'src/styles/taxpay-payment-form.css',
    'src/styles/taxpay-taxpayer-reference.css',
    'src/styles/taxpayer-sobaike-parity.css',
    'src/styles/taxpayer-tin-lookup.css',
    'src/styles/gift-tax-revised-journey.css',
    'src/styles/public-guide-p3.css',
  ];
  const violations: string[] = [];
  for (const file of uiSheets) {
    const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
    let inPrint = false;
    let depth = 0;
    lines.forEach((line, idx) => {
      if (line.includes('@media print')) {
        inPrint = true;
        depth = (line.match(/\{/g)?.length ?? 0) - (line.match(/\}/g)?.length ?? 0);
        return;
      }
      if (inPrint) {
        depth += (line.match(/\{/g)?.length ?? 0) - (line.match(/\}/g)?.length ?? 0);
        if (depth <= 0) inPrint = false;
        return;
      }
      if (line.includes('.receipt-paper') || line.includes('.payment-certificate-document')) return;
      for (const m of line.matchAll(/font-size\s*:\s*([0-9]*\.?[0-9]+)(px|rem)/g)) {
        const val = Number(m[1]);
        const px = m[2] === 'px' ? val : val * 16;
        if (px < 14) violations.push(`${file}:${idx + 1} (${m[0]})`);
      }
    });
  }
  assert.deepEqual(violations, []);
});

test('REV38 B03: advanced filters start collapsed across all register and profile views', () => {
  const files = [
    'src/components/screens/BeneficiaryProfile.tsx',
    'src/components/screens/AccountBeneficiaryHistory.tsx',
    'src/components/screens/AccountReviewHistory.tsx',
    'src/components/screens/HeadCatalogue.tsx',
    'src/components/screens/ReceivedPaymentNoticeRegister.tsx',
  ];
  for (const file of files) {
    const source = fs.readFileSync(file, 'utf8');
    assert.match(source, /const\s+\[filtersOpen,\s*setFiltersOpen\]\s*=\s*useState\(false\)/, `${file} must initialize filtersOpen to false`);
  }
});

