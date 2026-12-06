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
];

const REQUIRED_WIDTH_TOKENS: Record<string, string> = {
  '--taxpay-modal-width-confirm': '440px',
  '--taxpay-modal-width-compact': '520px',
  '--taxpay-modal-width-standard-sm': '640px',
  '--taxpay-modal-width-login': '700px',
  '--taxpay-modal-width-standard-md': '720px',
  '--taxpay-modal-width-default': '760px',
  '--taxpay-modal-width-receipt-sm': '840px',
  '--taxpay-modal-width-detail': '880px',
  '--taxpay-modal-width-status': '920px',
  '--taxpay-modal-width-workspace': '1140px',
  '--taxpay-modal-width-travel': '1160px',
  '--taxpay-modal-width-wide': '1392px',
};

test('authoritative modal token sheet exists, is imported before citizen styles, and locks approved V1 tokens', () => {
  const indexCss = read('src/index.css');
  const modalImportPos = indexCss.indexOf('@import "./styles/taxpay-modal-system.css";');
  const citizenImportPos = indexCss.indexOf('@import "./styles/taxpay-citizen.css";');
  assert.ok(modalImportPos >= 0, 'src/index.css must import ./styles/taxpay-modal-system.css');
  assert.ok(modalImportPos < citizenImportPos, 'taxpay-modal-system.css must load before taxpay-citizen.css');

  const tokensCss = read('src/styles/taxpay-modal-system.css');
  assert.match(tokensCss, /--taxpay-modal-radius-desktop:\s*24px;/);
  assert.match(tokensCss, /--taxpay-modal-radius-sheet:\s*18px 18px 0 0;/);
  assert.match(tokensCss, /--taxpay-modal-close-size:\s*44px;/);
  assert.match(tokensCss, /--taxpay-modal-header-min-height:\s*72px;/);
  assert.match(tokensCss, /--taxpay-modal-footer-min-height:\s*72px;/);
  assert.match(tokensCss, /--taxpay-modal-header-min-height-compact:\s*56px;/);
  assert.match(tokensCss, /--taxpay-modal-footer-min-height-compact:\s*58px;/);
  assert.match(tokensCss, /--taxpay-modal-header-min-height-mobile:\s*64px;/);
  assert.match(tokensCss, /--taxpay-modal-footer-min-height-mobile:\s*64px;/);

  for (const [token, value] of Object.entries(REQUIRED_WIDTH_TOKENS)) {
    assert.match(
      tokensCss,
      new RegExp(`${token}:\\s*${value};`),
      `Missing locked modal width token ${token}: ${value}`,
    );
  }
});

test('dead superseded Travel 1000px and Transaction Detail overlay/576px rules remain removed', () => {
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
    /\.taxpay-taxpayer-reference\s+\.taxpayer-transaction-detail\s*\{[^}]*max-width:\s*576px/s,
    'Superseded 576px transaction detail rule must stay removed',
  );
  assert.match(
    refCss,
    /\.taxpay-citizen-shell\s+\.taxpay-modal\.taxpayer-transaction-detail\s*\{[^}]*var\(--taxpay-modal-width-detail\)/s,
    'Active transaction detail modal width must bind to --taxpay-modal-width-detail (880px)',
  );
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
