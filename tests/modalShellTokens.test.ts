import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = process.cwd();
const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

const RETIRED_DEAD_FILES = [
  'src/components/screens/IncidentReporting.tsx',
  'src/components/layout/DemoNoticeBanner.tsx',
  'src/components/layout/Header.tsx',
  'src/components/screens/DashboardMonthlyPayments.tsx',
  'src/components/screens/OfficeLoginPage.tsx',
  'src/components/screens/RecordedPaymentReuseChooser.tsx',
  'src/components/screens/CaseManagement.tsx',
  'src/components/screens/CorrectionQueue.tsx',
  'src/components/screens/IncidentInvestigation.tsx',
  'src/components/screens/IntelligenceScreen.tsx',
  'src/components/screens/MonitoringScreen.tsx',
  'src/components/screens/Taxpayer360.tsx',
  // Rev14 Priority 5 verified zero-import dead-code removals:
  'src/components/layout/Footer.tsx',
  'src/components/screens/AuditTrail.tsx',
  'src/components/screens/OfficerHome.tsx',
  'src/components/screens/OfflineEvidence.tsx',
  'src/components/screens/ParallelTaxpayerDraftDialog.tsx',
  'src/components/screens/PaymentSearch.tsx',
  'src/styles/taxpay-parallel-taxpayer-draft.css',
  // Full-system dead-code audit verified removals:
  'src/components/screens/ArchitectureView.tsx',
  'src/components/screens/ParityRegisterModal.tsx',
  'src/components/screens/OntologyView.tsx',
  'src/components/screens/PaymentWizard.tsx',
  'src/components/screens/TaxpayerFinancialKpi.tsx',
  'src/components/office-ui/OfficeControls.tsx',
  'src/components/office-ui/OfficeLayout.tsx',
  'src/components/office-ui/OfficeTheme.tsx',
  'src/components/office-ui/auth/OfficeSourceLoginSlider.tsx',
  'src/components/office-ui/index.ts',
  'src/components/office-ui/themes.ts',
  'src/data/taxOntologyData.ts',
  'src/data/nbrLogoData.ts',
  'src/styles/taxpay-dashboard-preview.css',
  'src/styles/office-auth-source.css',
  'src/styles/office-design.css',
];

// Declared in frozen src/styles/taxpay-modal-system.css; formerly consumed only by retired ParallelTaxpayerDraftDialog.tsx
const RESERVED_FROZEN_MODAL_TOKENS = new Set([
  '--taxpay-modal-width-workspace',
]);

const REQUIRED_ACTIVE_WIDTH_TOKENS: Record<string, string> = {
  '--taxpay-modal-width-standard-sm': '640px',
  '--taxpay-modal-width-login': '700px',
  '--taxpay-modal-width-standard-md': '720px',
  '--taxpay-modal-width-default': '760px',
  '--taxpay-modal-width-receipt-sm': '840px',
  '--taxpay-modal-width-detail': '880px',
  '--taxpay-modal-width-status': '920px',
  '--taxpay-modal-width-parity': '1024px',
  '--taxpay-modal-width-workspace': '1140px',
  '--taxpay-modal-width-travel': '1160px',
  '--taxpay-modal-width-wide': '1392px',
};

const EXPECTED_CONSUMER_BINDINGS: Array<{ file: string; token: string }> = [
  { file: 'src/styles/taxpay-citizen.css', token: '--taxpay-modal-backdrop' },
  { file: 'src/styles/taxpay-citizen.css', token: '--taxpay-modal-width-standard-sm' },
  { file: 'src/styles/taxpay-citizen.css', token: '--taxpay-modal-width-default' },
  { file: 'src/styles/taxpay-citizen.css', token: '--taxpay-modal-width-receipt-sm' },
  { file: 'src/styles/taxpay-citizen.css', token: '--taxpay-modal-width-status' },
  { file: 'src/styles/taxpay-citizen.css', token: '--taxpay-modal-width-parity' },
  { file: 'src/styles/taxpay-citizen.css', token: '--taxpay-modal-width-travel' },
  // Login width is owned by its dedicated stylesheet; retain the active-token and exact consumer checks.
  { file: 'src/styles/taxpayer-login-dialog.css', token: '--taxpay-modal-width-login' },
  { file: 'src/styles/taxpay-service-choice.css', token: '--taxpay-modal-width-standard-md' },
  { file: 'src/styles/taxpay-service-choice.css', token: '--taxpay-modal-width-travel' },
  { file: 'src/styles/taxpay-service-choice.css', token: '--taxpay-modal-width-wide' },
  { file: 'src/styles/other-tax-modal.css', token: '--taxpay-modal-width-default' },
  { file: 'src/styles/other-tax-modal.css', token: '--taxpay-modal-width-travel' },
  { file: 'src/styles/taxpay-unified-v3.css', token: '--taxpay-modal-width-travel' },
  { file: 'src/styles/taxpay-unified-v3.css', token: '--taxpay-modal-width-default' },
  { file: 'src/styles/taxpay-taxpayer-reference.css', token: '--taxpay-modal-width-detail' },
  { file: 'src/styles/taxpay-taxpayer-reference.css', token: '--taxpay-modal-border-ref' },
  { file: 'src/styles/taxpay-mobile-bottom-sheets.css', token: '--taxpay-modal-border-ref' },
  { file: 'src/styles/taxpay-mobile-bottom-sheets.css', token: '--taxpay-modal-radius-sheet' },
  { file: 'src/styles/taxpay-design-transfer.css', token: '--taxpay-modal-radius-desktop' },
  { file: 'src/styles/taxpay-design-transfer.css', token: '--taxpay-modal-shadow' },
];

test('authoritative modal token sheet exists, is imported before citizen styles, and locks approved V1 tokens', () => {
  const indexCss = read('src/index.css');
  const modalImportPos = indexCss.indexOf('@import "./styles/taxpay-modal-system.css";');
  const citizenImportPos = indexCss.indexOf('@import "./styles/taxpay-citizen.css";');
  assert.ok(modalImportPos >= 0, 'src/index.css must import ./styles/taxpay-modal-system.css');
  assert.ok(modalImportPos < citizenImportPos, 'taxpay-modal-system.css must load before taxpay-citizen.css');

  const tokensCss = read('src/styles/taxpay-modal-system.css');
  assert.match(tokensCss, /--taxpay-modal-backdrop:\s*rgb\(15 23 42 \/ 56%\);/);
  assert.match(tokensCss, /--taxpay-modal-border-ref:\s*var\(--color-taxpay-border,\s*#E1E6EE\);/);
  assert.match(tokensCss, /--taxpay-modal-radius-desktop:\s*24px;/);
  assert.match(tokensCss, /--taxpay-modal-radius-sheet:\s*18px 18px 0 0;/);
  assert.match(tokensCss, /--taxpay-modal-close-size:\s*44px;/);
  assert.match(tokensCss, /--taxpay-modal-header-min-height:\s*72px;/);
  assert.match(tokensCss, /--taxpay-modal-footer-min-height:\s*72px;/);
  assert.match(tokensCss, /--taxpay-modal-header-min-height-compact:\s*56px;/);
  assert.match(tokensCss, /--taxpay-modal-footer-min-height-compact:\s*58px;/);
  assert.match(tokensCss, /--taxpay-modal-header-min-height-mobile:\s*64px;/);
  assert.match(tokensCss, /--taxpay-modal-footer-min-height-mobile:\s*64px;/);

  for (const [token, value] of Object.entries(REQUIRED_ACTIVE_WIDTH_TOKENS)) {
    assert.match(
      tokensCss,
      new RegExp(`${token}:\\s*${value};`),
      `Missing locked modal width token ${token}: ${value}`,
    );
  }
});

test('every --taxpay-modal-* token declared in taxpay-modal-system.css is actually consumed via var() in consumer CSS', () => {
  const tokensCss = read('src/styles/taxpay-modal-system.css');
  const declared = [...new Set([...tokensCss.matchAll(/(--taxpay-modal-[a-z0-9-]+)\s*:/g)].map(m => m[1]))];
  assert.ok(declared.length > 0, 'Expected modal tokens to be declared');

  const stylesDir = path.join(root, 'src/styles');
  const consumerContents = fs
    .readdirSync(stylesDir)
    .filter(f => f.endsWith('.css') && f !== 'taxpay-modal-system.css')
    .map(f => fs.readFileSync(path.join(stylesDir, f), 'utf8'))
    .join('\n');

  const unused = declared.filter(
    tok => !RESERVED_FROZEN_MODAL_TOKENS.has(tok) && !new RegExp(`var\\(${tok}\\b`).test(consumerContents),
  );
  assert.deepEqual(unused, [], `Unused modal tokens found in taxpay-modal-system.css: ${unused.join(', ')}`);

  for (const { file, token } of EXPECTED_CONSUMER_BINDINGS) {
    const css = read(file);
    assert.match(css, new RegExp(`var\\(${token}\\b`), `Expected ${file} to consume ${token}`);
  }
});

test('dead superseded Travel 1000px and all legacy Transaction Detail overlay/576px rules remain removed', () => {
  const citizenCss = read('src/styles/taxpay-citizen.css');
  assert.doesNotMatch(
    citizenCss,
    /\.taxpay-modal\[data-public-service="travel"\]\s*\{\s*width:\s*min\(100%,\s*1000px\);/,
    'Superseded Travel 1000px modal rule must stay removed',
  );
  assert.match(
    citizenCss,
    /\.taxpay-modal\[data-public-service="travel"\]\s*\{[^}]*var\(--taxpay-modal-width-travel\)/s,
    'Active Travel modal width must bind to --taxpay-modal-width-travel (1160px)',
  );

  const refCss = read('src/styles/taxpay-taxpayer-reference.css');
  assert.doesNotMatch(
    refCss,
    /\.taxpayer-transaction-detail__overlay\b/,
    'Dead .taxpayer-transaction-detail__overlay rule must stay removed',
  );
  assert.doesNotMatch(
    refCss,
    /576px/,
    'All superseded 576px transaction detail rules must stay removed from taxpay-taxpayer-reference.css',
  );
  assert.match(
    refCss,
    /\.taxpay-citizen-shell\s+\.taxpay-modal\.taxpayer-transaction-detail\s*\{[^}]*var\(--taxpay-modal-width-detail\)/s,
    'Active transaction detail modal width must bind to --taxpay-modal-width-detail (880px)',
  );
});

test('mobile bottom sheets bind border directly to --taxpay-modal-border-ref to preserve var(--color-taxpay-border) cascade', () => {
  const sheetCss = read('src/styles/taxpay-mobile-bottom-sheets.css');
  const matches = sheetCss.match(/border:\s*1px solid var\(--taxpay-modal-border-ref\);/g) || [];
  assert.equal(matches.length, 2, 'Both mobile modal bottom-sheet rules must use var(--taxpay-modal-border-ref)');
  assert.doesNotMatch(sheetCss, /var\(--taxpay-modal-border\)/, 'Mobile sheet must not depend on --citizen-border alias');
});

test('frozen TaxPayModal and modalStack runtime contract attributes and sheet boundary stay intact', () => {
  const modalTsx = read('src/components/ui/TaxPayModal.tsx');
  for (const marker of [
    'data-modal-id',
    'data-modal-topmost',
    'data-public-service',
    'data-payment-stage',
    'data-size-motion',
    'window.innerWidth <= 650',
    'BLOCKING_SUB_OVERLAY_SELECTOR',
  ]) {
    assert.ok(modalTsx.includes(marker), `TaxPayModal.tsx must retain frozen contract marker: ${marker}`);
  }
  const modalStackTs = read('src/services/modalStack.ts');
  for (const marker of [
    'BLOCKING_SUB_OVERLAY_SELECTOR',
    'EXTERNAL_MODAL_POPUP_SELECTOR',
    'MODAL_FOCUSABLE_SELECTOR',
  ]) {
    assert.ok(modalStackTs.includes(marker), `modalStack.ts must retain frozen selector export: ${marker}`);
  }
});

test('retired zero-consumer dead files remain absent and App.tsx has no unused IncidentReporting import', () => {
  for (const rel of RETIRED_DEAD_FILES) {
    assert.equal(fs.existsSync(path.join(root, rel)), false, `Retired dead file should remain removed: ${rel}`);
  }
  const appTsx = read('src/App.tsx');
  assert.doesNotMatch(appTsx, /IncidentReporting/, 'App.tsx must not eagerly import retired IncidentReporting');
});
