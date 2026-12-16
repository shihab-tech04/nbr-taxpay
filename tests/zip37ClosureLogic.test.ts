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
    language: 'en' as const,
    resolveStatus: () => 'RECORDED' as const,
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
  assert.equal(filterUser1HistoryRows({ ...baseParams, beneficiaryFilter: beneficiaryA, status: 'RECORDED' }).length, 1);
  assert.equal(filterUser1HistoryRows({ ...baseParams, beneficiaryFilter: beneficiaryA, status: 'REPORTED' }).length, 0);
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

test('REV39 R04: User1DemoExperience derives availableYears from activityRecords so QA scenario years appear', () => {
  const source = fs.readFileSync('src/components/screens/User1DemoExperience.tsx', 'utf8');
  const activityPos = source.indexOf('const activityRecords = useMemo');
  const yearsPos = source.indexOf('const availableYears = useMemo');
  assert.ok(activityPos > 0 && yearsPos > activityPos, 'availableYears must be declared after activityRecords');
  assert.match(
    source,
    /const availableYears = useMemo\(\s*\(\) =>[\s\S]*?activityRecords[\s\S]*?\.flatMap\(\(row\) =>/,
    'availableYears must derive from activityRecords so illustrative QA scenario years such as 2025-2026 are available',
  );
});

test('REV39 R11: UiButton enforces the two approved button styles and destructive secondary tone', () => {
  const source = fs.readFileSync('src/components/ui/Controls.tsx', 'utf8');
  assert.match(source, /export type ButtonVariant = 'primary' \| 'secondary' \| 'outline' \| 'quiet' \| 'danger';/);
  assert.match(source, /data-button-style=\{variant === 'primary' \? 'primary' : 'secondary'\}/);
  assert.match(source, /data-button-tone=\{variant === 'danger' \? 'destructive' : undefined\}/);
  assert.match(source, /danger:\s*'border border-taxpay-error\/45 bg-taxpay-surface text-taxpay-error/);
});

test('REV39 R13: payment, ledger, dashboard, certificate, and notification screens refresh on correction events with cleanup', () => {
  const consumers = [
    'src/components/screens/BeneficiaryProfile.tsx',
    'src/components/screens/PreviewDashboardBento.tsx',
    'src/components/screens/AccountActivitySummary.tsx',
    'src/components/screens/DemoPaymentActivity.tsx',
    'src/components/screens/AccountSqlPaymentJourney.tsx',
    'src/components/screens/TaxJourney.tsx',
    'src/components/screens/user1-demo/useUser1SqlAndTagData.ts',
    'src/components/screens/TaxLedger.tsx',
    'src/components/screens/CertificatesView.tsx',
    'src/components/screens/NotificationsView.tsx',
    'src/components/screens/ReceivedPaymentNoticeRegister.tsx',
    'src/components/screens/RecoveredStoryHistory.tsx',
    'src/components/screens/AccountBeneficiaryHistory.tsx',
    'src/components/screens/AccountReviewHistory.tsx',
  ];
  for (const file of consumers) {
    const source = fs.readFileSync(file, 'utf8');
    assert.ok(
      source.includes('taxpay:preview-corrections-changed') && source.includes('taxpay:correction-notices-changed'),
      `${file} must listen to both correction refresh events`,
    );
    const addPreview = (source.match(/addEventListener\('taxpay:preview-corrections-changed'/g) ?? []).length;
    const removePreview = (source.match(/removeEventListener\('taxpay:preview-corrections-changed'/g) ?? []).length;
    assert.ok(addPreview > 0 && addPreview === removePreview, `${file} must clean up taxpay:preview-corrections-changed listener`);
    const addNotices = (source.match(/addEventListener\('taxpay:correction-notices-changed'/g) ?? []).length;
    const removeNotices = (source.match(/removeEventListener\('taxpay:correction-notices-changed'/g) ?? []).length;
    assert.ok(addNotices > 0 && addNotices === removeNotices, `${file} must clean up taxpay:correction-notices-changed listener`);
  }
});

test('REV39 R03/R05/R06: unified public footer keeps 5 links (incl. external NBR publications) and mobile dock exposes More trigger', () => {
  const publicShell = fs.readFileSync('src/components/layout/PublicShellShared.tsx', 'utf8');
  assert.match(publicShell, /PUBLIC_FOOTER_LINKS\.map/);
  assert.match(publicShell, /externalHref:\s*'https:\/\/nbr\.gov\.bd\/'/);
  assert.match(publicShell, /role="contentinfo"/);
  const nav = fs.readFileSync('src/components/layout/CitizenNavigation.tsx', 'utf8');
  assert.match(nav, /data-mobile-dock-more="true"/);
});

test('REV39 R04/DASH-01: User1DemoExperience preserves explicit scenarioYear and allows QA chart fallback without altering non-QA recorded mode', () => {
  const source = fs.readFileSync('src/components/screens/User1DemoExperience.tsx', 'utf8');
  assert.match(
    source,
    /chooseDashboardChartSource\(dashboardChartRecords,\s*year,\s*savedTagPeople,\s*DEMO_USERS\.user1\.tin\)/,
    'User1DemoExperience must resolve QA scenario chart source via chooseDashboardChartSource using DEMO_USERS.user1.tin',
  );
  assert.match(
    source,
    /const overviewSource = \(localQaScenario[\s\S]*?chooseDashboardChartSource\(dashboardChartRecords,\s*year,\s*savedTagPeople,\s*DEMO_USERS\.user1\.tin\)[\s\S]*?:\s*'recorded'\)/,
    'Non-QA user1 must stay strictly on recorded overview source while localQaScenario falls back via chooseDashboardChartSource',
  );
  assert.match(
    source,
    /\.\.\.\(\s*\/\^20\\d\{2\}-20\\d\{2\}\$\/\.test\(year\)\s*\?\s*\[year\]\s*:\s*\[\]\)/,
    'Explicit scenarioYear selection must remain selectable in availableYears',
  );
  const headingSource = fs.readFileSync('src/components/layout/TaxpayerPageStructure.tsx', 'utf8');
  assert.match(headingSource, /<h1 id=\{id\} className="text-taxpay-text">/);
  const tableSource = fs.readFileSync('src/components/ui/TaxPayDataTable.tsx', 'utf8');
  assert.match(tableSource, /className="taxpay-office-register__title text-taxpay-text"/);
});

test('REV40 B01: User1DemoExperience always exposes standard ASSESSMENT_YEARS in availableYears alongside recorded activity years', () => {
  const source = fs.readFileSync('src/components/screens/User1DemoExperience.tsx', 'utf8');
  assert.match(source, /import\s+\{\s*ASSESSMENT_YEARS\s*\}\s+from\s+'\.\.\/\.\.\/data\/(?:mockData|taxConstants)';/);
  assert.match(
    source,
    /const availableYears = useMemo\(\s*\(\) =>[\s\S]*?'2026-2027'[\s\S]*?\.\.\.ASSESSMENT_YEARS[\s\S]*?activityRecords/,
    'Connected user1 sessions must include standard ASSESSMENT_YEARS (including 2025-2026) in availableYears',
  );
  const selectSource = fs.readFileSync('src/components/screens/user1-demo/User1TransactionFiltersAndCells.tsx', 'utf8');
  assert.match(selectSource, /:\s*availableYears;/);
});

test('REV40 B02: receivedPaymentNoticePresentation uses shared 12-hour formatUiDateTime and public/Home2/receipt views enforce >= 14px typography', () => {
  const noticeSource = fs.readFileSync('src/services/receivedPaymentNoticePresentation.ts', 'utf8');
  assert.match(noticeSource, /import\s+\{formatUiDateTime\}\s+from\s+'\.\.\/utils\/timeFormat';/);
  assert.match(noticeSource, /dateTime:formatUiDateTime\(notice\.createdAt,language,\{timeZone:'Asia\/Dhaka'\}\)/);
  assert.doesNotMatch(noticeSource, /\.toLocaleString\(/);

  const sub14Files = [
    'src/components/layout/PublicShellShared.tsx',
    'src/components/screens/home2/views/DesktopView.tsx',
    'src/components/screens/home2/views/MobileView.tsx',
    'src/components/screens/home2/shared.tsx',
    'src/components/common/UnreconciledPaymentDetails.tsx',
  ];
  for (const file of sub14Files) {
    const content = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(content, /\btext-xs\b|\btext-\[1[0-3]px\]/, `${file} must not contain sub-14px text classes`);
  }
  const receiptCss = fs.readFileSync('src/styles/receipt-allocation-table.css', 'utf8');
  assert.doesNotMatch(receiptCss, /font-size\s*:\s*1[0-3]px/);
});

test('REV41 B03: logged-in V4 workspace uses sentence-case hero eyebrows, crisp hero donut geometry, and proper singular/plural counts', () => {
  const shared = fs.readFileSync('src/components/screens/DashboardSharedComposition.tsx', 'utf8');
  assert.match(shared, /viewBox="0 0 140 140"/);
  assert.match(shared, /fontSize="14"/);
  assert.doesNotMatch(shared, /fontSize="10\.5"/);
  const analytics = fs.readFileSync('src/components/screens/BentoPaymentAnalytics.tsx', 'utf8');
  assert.match(analytics, /paymentCount===1\?tr\('payment','টি পেমেন্ট'\):tr\('payments','টি পেমেন্ট'\)/);
  assert.doesNotMatch(analytics, /fontSize="13\.5"/);
  for (const file of [
    'src/components/screens/user1-demo/User1OverviewSection.tsx',
    'src/components/screens/PreviewDashboardBento.tsx',
    'src/components/screens/taxpayer-dashboard/AuthenticatedTaxpayerOverview.tsx',
  ]) {
    const content = fs.readFileSync(file, 'utf8');
    assert.doesNotMatch(content, /'PAYMENT ACTIVITY'|'RECEIVED ALLOCATION'/, `${file} must use sentence-case hero eyebrow copy`);
  }
});

test('REV41 B04: all four dashboards converge on data-dashboard-view V4 header, hero feature card, and shared TaxPayTransactionGrid summary', () => {
  const dashboard = fs.readFileSync('src/components/screens/TaxpayerDashboard.tsx', 'utf8');
  assert.match(dashboard, /data-dashboard-view="true"/);
  assert.match(dashboard, /taxpayer-dashboard-header--overview/);
  assert.match(dashboard, /taxpay-overview-feature/);
  assert.match(dashboard, /taxpay-unified-year/);
  assert.match(dashboard, /<TaxPayTransactionGrid language=\{language\} rows=\{records\.slice\(0,10\)\}/);
  const demoAnalytics = fs.readFileSync('src/components/screens/taxpayer-dashboard/DashboardDemoAnalyticsSection.tsx', 'utf8');
  assert.match(demoAnalytics, /bg-taxpay-primary/);
  assert.doesNotMatch(demoAnalytics, /taxpayer-dashboard__category-bar/);
});

test('REV41 B05: unified table stylesheets eliminate min-width:max-content and oversized fixed min-widths and protect status badges from mid-word breaks', () => {
  const tableCss = fs.readFileSync('src/styles/taxpay-unified-table.css', 'utf8');
  assert.doesNotMatch(tableCss, /min-width:\s*max-content/);
  assert.doesNotMatch(tableCss, /min-width:\s*1340px/);
  assert.doesNotMatch(tableCss, /min-width:\s*980px/);
  assert.doesNotMatch(tableCss, /\.taxpay-unified-table\.taxpay-universal-transaction-table\s*\{[^}]*min-width:\s*720px/);
  assert.match(tableCss, /\.taxpay-status-badge\s*\{[\s\S]*?overflow-wrap:\s*normal;[\s\S]*?word-break:\s*normal;/);
  const refCss = fs.readFileSync('src/styles/taxpay-taxpayer-reference.css', 'utf8');
  assert.doesNotMatch(refCss, /min-width:\s*1480px/);
  const dataTable = fs.readFileSync('src/components/ui/TaxPayDataTable.tsx', 'utf8');
  assert.doesNotMatch(dataTable, /min-w-\[840px\]/);
  const authPos = fs.readFileSync('src/components/screens/AuthenticatedDashboardPosition.tsx', 'utf8');
  assert.doesNotMatch(authPos, /min-w-\[660px\]/);
  assert.ok(!fs.existsSync('bun.lock'), 'bun.lock must remain absent');
});

test('REV43 T08/T09: mobile public footer clears bottom Help navigation and SQL notification test uses exact heading locator', () => {
  const citizenCss = fs.readFileSync('src/styles/taxpay-citizen.css', 'utf8');
  assert.match(citizenCss, /footer\[data-home2-view="chrome"\]\s*\{padding-bottom:calc\(120px \+ env\(safe-area-inset-bottom\)\);?\}/);
  const publicShell = fs.readFileSync('src/components/layout/PublicShellShared.tsx', 'utf8');
  assert.match(publicShell, /pb-\[calc\(120px\+env\(safe-area-inset-bottom\)\)\]/);
  const localSpec = fs.readFileSync('tests/e2e/sim-private-real-local.spec.ts', 'utf8');
  assert.match(localSpec, /getByRole\('heading',\{name:'Payment notifications',exact:true\}\)/);
});

test('REV44 B05/B11: unified table geometry locks 44px header, 52px row, 16px mobile card padding/radius, and clean public assets', () => {
  const tableCss = fs.readFileSync('src/styles/taxpay-unified-table.css', 'utf8');
  assert.match(tableCss, /--taxpay-table-header-height:\s*44px;/);
  assert.match(tableCss, /--taxpay-table-row-height:\s*52px;/);
  assert.match(tableCss, /\.taxpay-unified-table thead th\s*\{[\s\S]*?height:\s*44px;[\s\S]*?min-height:\s*44px;/);
  assert.match(tableCss, /\.taxpay-unified-table tbody td\s*\{[\s\S]*?height:\s*52px;[\s\S]*?min-height:\s*52px;/);
  assert.match(tableCss, /\.taxpay-mobile-table-cards\s*\{[\s\S]*?gap:\s*12px;/);
  assert.match(tableCss, /\.taxpay-mobile-table-card\s*\{[\s\S]*?padding:\s*16px;[\s\S]*?border-radius:\s*16px;/);
  assert.match(tableCss, /\.taxpay-mobile-table-card__fields\s*\{[\s\S]*?gap:\s*8px;/);
  assert.equal(fs.existsSync('public/assets/aistudio'), false, 'public/assets/aistudio prompt artifacts must not exist');
  assert.equal(fs.existsSync('bun.lock'), false, 'bun.lock must not exist');
});

