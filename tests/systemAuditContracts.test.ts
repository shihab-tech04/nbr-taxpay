import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');

function collectSourceFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(fullPath));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

const sourceFiles = collectSourceFiles(SRC_DIR);

test('tsconfig enforces TypeScript strict mode', () => {
  const tsconfig = JSON.parse(fs.readFileSync(path.join(ROOT, 'tsconfig.json'), 'utf8')) as {
    compilerOptions?: { strict?: boolean };
  };
  assert.equal(tsconfig.compilerOptions?.strict, true, 'tsconfig.json must enable strict: true');
});

test('src avoids unsafe HTML injection, dynamic code evaluation, and native browser dialogs', () => {
  const violations: string[] = [];
  const forbidden: Array<{ label: string; pattern: RegExp }> = [
    { label: 'dangerouslySetInnerHTML', pattern: /\bdangerouslySetInnerHTML\b/ },
    { label: 'innerHTML/outerHTML', pattern: /\.(innerHTML|outerHTML)\s*=/ },
    { label: 'document.write', pattern: /\bdocument\.write\s*\(/ },
    { label: 'eval/new Function', pattern: /\b(eval\s*\(|new\s+Function\s*\()/ },
    { label: 'window.alert/confirm/prompt', pattern: /\bwindow\.(alert|confirm|prompt)\s*\(/ },
  ];

  for (const file of sourceFiles) {
    const raw = fs.readFileSync(file, 'utf8');
    const content = raw
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/^\s*\/\/.*$/gm, '');
    const rel = path.relative(ROOT, file);
    for (const check of forbidden) {
      if (check.pattern.test(content)) {
        violations.push(`${rel}: ${check.label}`);
      }
    }
  }

  assert.deepEqual(violations, [], `Found forbidden patterns:\n${violations.join('\n')}`);
});

test('src contains no debug console statements or explicit any annotations', () => {
  const consoleViolations: string[] = [];
  const anyViolations: string[] = [];

  for (const file of sourceFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const rel = path.relative(ROOT, file);
    if (/\bconsole\.(log|warn|error|debug)\s*\(/.test(content)) {
      consoleViolations.push(rel);
    }
    if (/:\s*any\b/.test(content)) {
      anyViolations.push(rel);
    }
  }

  assert.deepEqual(consoleViolations, [], `Unexpected console calls in: ${consoleViolations.join(', ')}`);
  assert.deepEqual(anyViolations, [], `Explicit any annotations found in: ${anyViolations.join(', ')}`);
});

test('App wraps active routes in shared ErrorBoundary and navigation uses ConfirmDialog', () => {
  const appSource = fs.readFileSync(path.join(SRC_DIR, 'App.tsx'), 'utf8');
  const navSource = fs.readFileSync(path.join(SRC_DIR, 'components/layout/CitizenNavigation.tsx'), 'utf8');

  assert.match(appSource, /import\s+\{\s*ErrorBoundary(?:\s*,\s*SilentErrorBoundary)?\s*\}\s+from\s+'\.\/components\/common\/ErrorBoundary'/);
  assert.match(appSource, /<ErrorBoundary[\s\S]*?\{renderActiveScreen\(\)\}[\s\S]*?<\/ErrorBoundary>/);
  assert.match(appSource, /history-route-recovery/);

  assert.match(navSource, /import\s+\{\s*ConfirmDialog\s*\}\s+from\s+'\.\.\/ui\/ConfirmDialog'/);
  assert.match(navSource, /<ConfirmDialog/);
});

test('Home and logged-in views share one unified top navbar with 2 logos, language toggle, and notification + profile icons', () => {
  const shared = fs.readFileSync(path.join(SRC_DIR, 'components/layout/PublicShellShared.tsx'), 'utf8');
  const navSource = fs.readFileSync(path.join(SRC_DIR, 'components/layout/CitizenNavigation.tsx'), 'utf8');

  const headerStart = shared.indexOf('export function Home2HeaderBar(');
  const headerEnd = shared.indexOf('export interface Home2DesktopFooterBarProps', headerStart);
  const headerBody = shared.slice(headerStart, headerEnd);

  assert.match(headerBody, /data-testid="unified-nav-notifications"/);
  assert.match(headerBody, /data-testid="unified-nav-profile"/);
  assert.match(headerBody, /data-testid="unified-nav-language"/, 'Top navbar must expose the unified language toggle');
  assert.match(headerBody, /onToggleLang/, 'Top navbar must accept onToggleLang callback');
  assert.match(headerBody, /langSwitchLabel/, 'Top navbar language toggle must include accessible bilingual label');

  assert.match(navSource, /<Home2HeaderBar/);
  assert.match(navSource, /<PublicBrandLockup variant="home2-mobile" \/>/);
  assert.doesNotMatch(navSource, /citizen-header__language|citizen-mobile-menu-trigger/);
});

test('Public desktop and mobile footers are unified on a crisp white surface without language switching', () => {
  const shared = fs.readFileSync(path.join(SRC_DIR, 'components/layout/PublicShellShared.tsx'), 'utf8');
  const mobileHome = fs.readFileSync(path.join(SRC_DIR, 'components/screens/home2/views/MobileView.tsx'), 'utf8');
  const unifiedChrome = fs.readFileSync(path.join(SRC_DIR, 'components/layout/PublicUnifiedChrome.tsx'), 'utf8');

  const desktopFooterStart = shared.indexOf('export function Home2DesktopFooterBar(');
  const desktopFooterEnd = shared.indexOf('export type PublicBottomNavKey', desktopFooterStart);
  const desktopFooterBody = shared.slice(desktopFooterStart, desktopFooterEnd);

  const mobileFooterStart = shared.indexOf('export function PublicMobileFooter(');
  const mobileFooterEnd = shared.indexOf('export function PublicPageShell(', mobileFooterStart);
  const mobileFooterBody = shared.slice(mobileFooterStart, mobileFooterEnd);

  assert.doesNotMatch(desktopFooterBody, /onToggleLang|langSwitchLabel|Globe/, 'Desktop footer must not contain a language switcher');
  assert.doesNotMatch(mobileFooterBody, /onToggleLang|langSwitchLabel|Globe/, 'Mobile footer must not contain a language switcher');
  assert.match(mobileFooterBody, /bg-white/, 'Mobile footer must render on a pure white surface so official brand marks blend seamlessly');
  assert.match(mobileHome, /<PublicMobileFooter\b/, 'Home mobile view must reuse unified PublicMobileFooter');
  assert.match(unifiedChrome, /<PublicMobileFooter\b/, 'Supporting public pages must reuse unified PublicMobileFooter');
});

test('All mobile modals (<= 900px) use bottom-anchored, full-width, zero-bottom-radius, native-content-height sheets', () => {
  const sheetCss = fs.readFileSync(path.join(SRC_DIR, 'styles/taxpay-mobile-bottom-sheets.css'), 'utf8');
  const modalSystemCss = fs.readFileSync(path.join(SRC_DIR, 'styles/taxpay-modal-system.css'), 'utf8');
  const helpChat = fs.readFileSync(path.join(SRC_DIR, 'components/layout/PublicHelpChat.tsx'), 'utf8');
  const walkInDiscard = fs.readFileSync(path.join(SRC_DIR, 'components/ui/WalkInDiscardConfirmation.tsx'), 'utf8');
  const paymentChoice = fs.readFileSync(path.join(SRC_DIR, 'components/screens/PaymentServiceChoiceDialog.tsx'), 'utf8');

  assert.match(modalSystemCss, /--taxpay-modal-radius-sheet:\s*18px 18px 0 0;/, 'Bottom sheet top radius must be 18px with 0 bottom radius');
  assert.match(sheetCss, /@media screen and \(max-width:\s*900px\)/, 'Bottom sheet stylesheet must cover <= 900px matching Services & menu');
  assert.match(sheetCss, /@keyframes taxpay-sheet-enter/, 'Bottom sheet stylesheet must define slide-up entry animation');
  assert.match(sheetCss, /align-items:\s*flex-end\s*!important;/, 'Mobile modal overlays must anchor dialogs to the bottom');
  assert.match(sheetCss, /height:\s*auto\s*!important;/, 'Mobile modals must size to native content height');
  assert.match(sheetCss, /border-radius:\s*var\(--taxpay-modal-radius-sheet\)\s*!important;/, 'Mobile modals must remove bottom border radius');
  assert.match(sheetCss, /border-bottom:\s*0\s*!important;/, 'Mobile modals must sit flush against the bottom edge');
  assert.doesNotMatch(sheetCss, /height:\s*calc\(100dvh\s*-\s*12px\)\s*!important;/, 'Travel step 0 must not force full-screen height instead of native content height');

  assert.match(helpChat, /matchMedia\('\(max-width:\s*900px\)'\)/, 'PublicHelpChat must match the 900px mobile bottom-sheet breakpoint');

  for (const [label, source] of [
    ['WalkInDiscardConfirmation', walkInDiscard],
    ['PaymentServiceChoiceDialog draft exit', paymentChoice],
  ] as const) {
    assert.match(source, /items-end justify-center bg-slate-950\/55 p-0 min-\[901px\]:items-center/, `${label} overlay must dock to bottom on mobile`);
    assert.match(source, /rounded-t-\[18px\] rounded-b-none border border-b-0/, `${label} must have 18px top radius and 0 bottom radius on mobile`);
    assert.match(source, /\bh-auto w-full max-w-full\b/, `${label} must be full width and native content height on mobile`);
  }
});

test('Stylesheets use the unified font system without hardcoded Poppins-only stacks, invalid font shorthand, or bare ui-monospace', () => {
  const stylesDir = path.join(SRC_DIR, 'styles');
  const cssFiles = fs.readdirSync(stylesDir).filter((name) => name.endsWith('.css'));
  const violations: string[] = [];

  for (const name of cssFiles) {
    const raw = fs.readFileSync(path.join(stylesDir, name), 'utf8');
    const content = raw.replace(/\/\*[\s\S]*?\*\//g, '');
    if (/Poppins\s*,\s*system-ui/i.test(content)) {
      violations.push(`src/styles/${name}: hardcoded Poppins, system-ui stack (use var(--font-text) or inherit)`);
    }
    if (/font\s*:\s*[^;]*\d+px[^;]*\binherit\b/i.test(content)) {
      violations.push(`src/styles/${name}: invalid CSS font shorthand containing inherit`);
    }
    for (const line of content.split('\n')) {
      if (/\bui-monospace\b/.test(line) && !line.includes('--font-numeric') && !line.includes('IBM Plex Mono')) {
        violations.push(`src/styles/${name}: bare ui-monospace without var(--font-numeric) or IBM Plex Mono`);
      }
    }
  }

  const lawTooltip = fs.readFileSync(path.join(SRC_DIR, 'components/ui/PaymentHeadLawInfo.tsx'), 'utf8');
  assert.match(lawTooltip, /fontFamily\s*:/, 'Portaled PaymentHeadLawInfo tooltip must inherit the unified font stack');

  assert.deepEqual(violations, [], `Unified font system violations:\n${violations.join('\n')}`);
});

test('Non-print citizen components enforce 14px minimum typography and unified UI tables', () => {
  const printOnlyFiles = new Set([
    'src/components/common/PaymentCertificateDocument.tsx',
    'src/components/common/CertificateDocumentFooter.tsx',
    'src/components/common/UnreconciledPaymentDetails.tsx',
    'src/components/screens/GiftTaxSampleDocument.tsx',
    'src/components/screens/CertificatesView.tsx',
  ]);
  const tablePrimitiveFile = 'src/components/ui/TaxPayDataTable.tsx';
  const typographyViolations: string[] = [];
  const rawTableViolations: string[] = [];

  const categoryDirectoryCss = fs.readFileSync(
    path.join(SRC_DIR, 'styles/taxpay-category-directory.css'),
    'utf8',
  );
  assert.match(
    categoryDirectoryCss,
    /\[data-head-row\]\s+span\.(?:text-xs|text-taxpay-muted):not\(\.taxpay-type-micro\)[^{]*\{\s*font-size:\s*14px;/,
    'OtherTaxHeadRow secondary label hook must render at 14px via taxpay-category-directory.css',
  );

  for (const file of sourceFiles) {
    const rel = path.relative(ROOT, file).replaceAll(path.sep, '/');
    if (!rel.startsWith('src/components/')) continue;
    const raw = fs.readFileSync(file, 'utf8');
    if (!printOnlyFiles.has(rel)) {
      const checked =
        rel === 'src/components/screens/other-tax-batch/OtherTaxHeadRow.tsx'
          ? raw.replace('className="block text-xs text-taxpay-muted mt-1"', '')
          : raw;
      if (/\b(?:text-xs|text-\[1[0-3]px\])\b/.test(checked)) {
        typographyViolations.push(rel);
      }
      if (rel !== tablePrimitiveFile && /<table\b/.test(raw)) {
        rawTableViolations.push(rel);
      }
    }
  }

  const correctionModal = fs.readFileSync(
    path.join(SRC_DIR, 'components/ui/CorrectionRequestDetailsModal.tsx'),
    'utf8',
  );
  assert.match(correctionModal, /<TaxPayUnifiedTable\b/, 'CorrectionRequestDetailsModal must render diffs with TaxPayUnifiedTable');

  assert.deepEqual(typographyViolations, [], `Sub-14px typography classes found in non-print components: ${typographyViolations.join(', ')}`);
  assert.deepEqual(rawTableViolations, [], `Raw <table> found outside TaxPayUnifiedTable/print documents: ${rawTableViolations.join(', ')}`);
});

test('Logged-in views share one unified heading chrome, card rhythm, layout order, and empty/error state system', () => {
  const citizenCss = fs.readFileSync(path.join(SRC_DIR, 'styles/taxpay-citizen.css'), 'utf8');
  const interactiveCss = fs.readFileSync(path.join(SRC_DIR, 'styles/taxpay-dashboard-interactive.css'), 'utf8');
  const previewBento = fs.readFileSync(path.join(SRC_DIR, 'components/screens/PreviewDashboardBento.tsx'), 'utf8');
  const drafts = fs.readFileSync(path.join(SRC_DIR, 'components/screens/DashboardPaymentDrafts.tsx'), 'utf8');
  const correctionNotices = fs.readFileSync(path.join(SRC_DIR, 'components/screens/PreviewCorrectionNotifications.tsx'), 'utf8');
  const serviceRecords = fs.readFileSync(path.join(SRC_DIR, 'components/screens/DemoServiceRecordsPanel.tsx'), 'utf8');
  const paymentServices = fs.readFileSync(path.join(SRC_DIR, 'components/screens/PaymentServicesPage.tsx'), 'utf8');

  assert.match(
    citizenCss,
    /\.taxpayer-account-heading\s*\{[^}]*background:\s*transparent;[^}]*border:\s*0;/,
    'Account/Profile page heading must match borderless TaxpayerPageHeading chrome',
  );
  assert.doesNotMatch(
    interactiveCss,
    /\.taxpay-bento-analytics__clear\s*,\s*\.taxpay-bento-analytics__link\s*\{[^}]*border:\s*0/,
    'Analytics clear/retry UiButton must keep its outline button chrome',
  );
  assert.match(
    previewBento,
    /'data-dashboard-empty':\s*!valid\s*\|\|\s*overviewTotal\s*===\s*0n\s*\?\s*'true'\s*:\s*'false'/,
    'PreviewDashboardBento must keep unified empty/unavailable section order matching User1 and authenticated views',
  );
  assert.match(drafts, /<DashboardEmptyState\b[\s\S]*testId="dashboard-drafts-empty"/, 'DashboardPaymentDrafts empty state must use DashboardEmptyState');
  assert.match(correctionNotices, /<TaxPayTableState\b/, 'PreviewCorrectionNotifications must use TaxPayTableState for loading/error/empty states');
  assert.match(serviceRecords, /<TaxPayTableState\b/, 'DemoServiceRecordsPanel must use TaxPayTableState for loading/error/empty states');
  assert.match(paymentServices, /<UiButton\b[^>]*variant="primary"/, 'PaymentServicesPage must use unified UiButton primary control');
});

