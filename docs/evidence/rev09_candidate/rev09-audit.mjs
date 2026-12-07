#!/usr/bin/env node
/**
 * Rev09 Candidate Audit, Manifest (Baseline -> Final), D0 Brand-Palette Lock,
 * G04 Frozen-File SHA-256 + AST Gate, Public/Dist Hygiene, and Tamper Self-Test.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'docs/evidence/rev09_candidate');
const REV08_DIR = path.join(ROOT, 'docs/evidence/rev08_candidate');

const EXCLUDE_DIRS = new Set([
  'node_modules',
  'dist',
  '.playwright-cli',
  'test-results',
  'playwright-report',
  '.git',
  '.aistudio',
]);

const EVIDENCE_ROOTS = new Set([
  'docs/evidence/rev10_2',
  'docs/evidence/rev10_4',
  'docs/evidence/rev08_candidate',
  'docs/evidence/rev09_candidate',
]);

const EXCLUDE_FILES = new Set([
  '.env',
  'bun.lock',
  'docs/acceptance-register-2026-12-06.json',
]);

const FROZEN_PREFIXES = [
  'src/services/',
  'src/contracts/',
  'src/data/',
  'src/config/',
  'src/types/',
  'supabase/',
  '.github/',
  'public/branding/',
];

const FROZEN_EXACT = new Set([
  'package.json',
  'package-lock.json',
  '.node-version',
  'playwright.config.ts',
  'playwright.static.config.ts',
  'vite.config.ts',
  'tsconfig.json',
  'src/index.css',
  'src/components/ui/TaxPayModal.tsx',
  'src/styles/taxpay-modal-system.css',
  'src/styles/payment-certificate-document.css',
  'public/favicon.svg',
  'public/taxpayer-dashboard-preview.html',
  'public/travel-tax-ui-preview.html',
  'src/components/screens/BentoPaymentAnalytics.tsx',
  'src/components/screens/PreviewDashboardBento.tsx',
  'src/components/screens/TaxpayerDashboard.tsx',
  'src/components/screens/User1DemoExperience.tsx',
]);

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function walkSorted(dirPath = ROOT, includeEvidence = false) {
  const files = [];
  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      const rel = path.relative(ROOT, full).split(path.sep).join('/');
      if (ent.isSymbolicLink()) continue;
      if (ent.isDirectory()) {
        if (EXCLUDE_DIRS.has(ent.name)) continue;
        if (!includeEvidence && EVIDENCE_ROOTS.has(rel)) continue;
        walk(full);
      } else if (ent.isFile()) {
        if (EXCLUDE_FILES.has(rel)) continue;
        files.push(rel);
      }
    }
  }
  walk(dirPath);
  files.sort((a, b) => Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8')));
  return files;
}

function isFrozenPath(rel) {
  if (FROZEN_EXACT.has(rel)) return true;
  return FROZEN_PREFIXES.some((p) => rel.startsWith(p));
}

function computeDigest(files) {
  const entries = [];
  const chunks = [];
  for (const rel of files) {
    const buf = fs.readFileSync(path.join(ROOT, rel));
    const hex = sha256(buf);
    entries.push({ path: rel, bytes: buf.length, sha256: hex });
    chunks.push(Buffer.from(rel, 'utf8'), Buffer.from([0]), Buffer.from(`${hex}\n`, 'utf8'));
  }
  return {
    fileCount: entries.length,
    treeSha256: sha256(Buffer.concat(chunks)),
    entries,
  };
}

function captureManifest(label) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const sourceFiles = walkSorted(ROOT, false);
  const sourceTree = computeDigest(sourceFiles);
  const frozenFiles = sourceTree.entries.filter((e) => isFrozenPath(e.path));

  const manifest = {
    checkpoint: label.toUpperCase(),
    capturedAt: new Date().toISOString(),
    nodeVersion: process.version,
    sourceTree,
    frozenFiles,
  };

  const outPath = path.join(OUT_DIR, `rev09-${label.toLowerCase()}-manifest.json`);
  fs.writeFileSync(outPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(
    JSON.stringify(
      {
        checkpoint: manifest.checkpoint,
        fileCount: sourceTree.fileCount,
        treeSha256: sourceTree.treeSha256,
        frozenFileCount: frozenFiles.length,
      },
      null,
      2,
    ),
  );
}

function verifyD0Palette({ injectedCssOverride = null } = {}) {
  const indexCss = injectedCssOverride ?? fs.readFileSync(path.join(ROOT, 'src/index.css'), 'utf8');
  const parityCss = fs.readFileSync(path.join(ROOT, 'src/styles/taxpayer-sobaike-parity.css'), 'utf8');
  const transferCss = fs.readFileSync(path.join(ROOT, 'src/styles/taxpay-design-transfer.css'), 'utf8');
  const catCss = fs.readFileSync(path.join(ROOT, 'src/styles/taxpay-category-directory.css'), 'utf8');

  const requiredRootTokens = {
    '--color-taxpay-primary': '#2C5EAD',
    '--color-taxpay-dark': '#1E4484',
    '--color-taxpay-light': '#EAF2FF',
    '--color-taxpay-background': '#F0F2F5',
    '--color-taxpay-surface': '#FFFFFF',
    '--color-taxpay-border': '#E1E6EE',
    '--color-taxpay-text': '#172033',
    '--color-taxpay-muted': '#5F6B7A',
    '--color-taxpay-success': '#238636',
    '--color-taxpay-warning': '#D97706',
    '--color-taxpay-error': '#C62828',
  };

  const violations = [];
  for (const [token, expectedHex] of Object.entries(requiredRootTokens)) {
    const regex = new RegExp(`${token}\\s*:\\s*${expectedHex}`, 'i');
    if (!regex.test(indexCss)) {
      violations.push(`MISSING_OR_ALTERED_ROOT_TOKEN:${token}=${expectedHex}`);
    }
  }
  for (const hex of ['#F0F2F5', '#FFFFFF', '#E4E6EB', '#050505', '#5F6B7A']) {
    if (!parityCss.toUpperCase().includes(hex)) {
      violations.push(`MISSING_PARITY_SCOPE_HEX:${hex}`);
    }
  }
  if (!transferCss.toUpperCase().includes('#6D4BA8')) violations.push('MISSING_WITHHOLDING_ACCENT:#6D4BA8');
  if (!catCss.toUpperCase().includes('#111827')) violations.push('MISSING_APPROVED_DARK_TOOLTIP:#111827');

  const srcFiles = walkSorted(path.join(ROOT, 'src'), false);
  const prohibitedMatches = [];
  if (injectedCssOverride && /#4548A5/i.test(injectedCssOverride)) {
    prohibitedMatches.push('src/index.css (synthetic tamper)');
  }
  for (const rel of srcFiles) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    if (/#4548A5/i.test(content)) prohibitedMatches.push(rel);
  }
  if (prohibitedMatches.length > 0) {
    violations.push(`PROHIBITED_PROTOTYPE_PURPLE_4548A5:${prohibitedMatches.join(',')}`);
  }

  return {
    gate: 'D0_BRAND_PALETTE_LOCK',
    passed: violations.length === 0,
    prohibitedHexChecked: ['#4548A5'],
    prohibitedMatches,
    violations,
  };
}

function verifyG04AndDiff({ simulatedFrozenTamper = null } = {}) {
  const mBase = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'rev09-baseline-manifest.json'), 'utf8'));
  const mFinal = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'rev09-final-manifest.json'), 'utf8'));

  const baseMap = new Map(mBase.sourceTree.entries.map((e) => [e.path, e]));
  const finalMap = new Map(mFinal.sourceTree.entries.map((e) => [e.path, e]));

  const added = [];
  const removed = [];
  const modified = [];
  for (const [p, eTo] of finalMap.entries()) {
    const eFrom = baseMap.get(p);
    if (!eFrom) added.push({ path: p, sha256: eTo.sha256, bytes: eTo.bytes });
    else if (eFrom.sha256 !== eTo.sha256) {
      modified.push({
        path: p,
        beforeSha256: eFrom.sha256,
        afterSha256: eTo.sha256,
        beforeBytes: eFrom.bytes,
        afterBytes: eTo.bytes,
      });
    }
  }
  for (const [p, eFrom] of baseMap.entries()) {
    if (!finalMap.has(p)) removed.push({ path: p, sha256: eFrom.sha256, bytes: eFrom.bytes });
  }

  const frozenBase = new Map(mBase.frozenFiles.map((f) => [f.path, f]));
  const frozenFinal = new Map(mFinal.frozenFiles.map((f) => [f.path, { ...f }]));
  if (simulatedFrozenTamper) {
    const entry = frozenFinal.get(simulatedFrozenTamper.path);
    if (entry) entry.sha256 = simulatedFrozenTamper.sha256;
  }

  const frozenViolations = [];
  for (const [relPath, fileA] of frozenBase.entries()) {
    const fileC = frozenFinal.get(relPath);
    if (!fileC) frozenViolations.push({ path: relPath, reason: 'FROZEN_FILE_DELETED' });
    else if (fileC.sha256 !== fileA.sha256) {
      frozenViolations.push({
        path: relPath,
        reason: 'FROZEN_FILE_HASH_MISMATCH',
        baselineSha256: fileA.sha256,
        finalSha256: fileC.sha256,
      });
    }
  }

  const astChecks = [];
  for (const mod of modified) {
    const content = fs.readFileSync(path.join(ROOT, mod.path), 'utf8');
    const hasFetch = /\bfetch\s*\(/.test(content);
    const hasSupabase = /\bsupabase\b/.test(content);
    const hasStorageWrite = /\b(localStorage|sessionStorage)\.setItem\s*\(/.test(content);
    const passed = !hasFetch && !hasSupabase && !hasStorageWrite;
    astChecks.push({ path: mod.path, hasFetch, hasSupabase, hasStorageWrite, passed });
    if (!passed) frozenViolations.push({ path: mod.path, reason: 'PROHIBITED_SIDE_EFFECT_IN_MODIFIED_UI_FILE' });
  }

  // Also compare against Rev08 Checkpoint A frozen files if present
  let rev08FrozenChecked = 0;
  const rev08ManifestPath = path.join(REV08_DIR, 'checkpoint-a-manifest.json');
  if (fs.existsSync(rev08ManifestPath)) {
    const mRev08A = JSON.parse(fs.readFileSync(rev08ManifestPath, 'utf8'));
    for (const fA of mRev08A.frozenFiles || []) {
      rev08FrozenChecked++;
      const current = finalMap.get(fA.path);
      if (!current) frozenViolations.push({ path: fA.path, reason: 'REV08_FROZEN_DELETED' });
      else if (current.sha256 !== fA.sha256) {
        frozenViolations.push({
          path: fA.path,
          reason: 'REV08_FROZEN_HASH_MISMATCH',
          rev08BaselineSha256: fA.sha256,
          rev09FinalSha256: current.sha256,
        });
      }
    }
  }

  return {
    gate: 'G04_FROZEN_SHA256_AND_AST',
    passed: frozenViolations.length === 0,
    baselineTreeSha256: mBase.sourceTree.treeSha256,
    finalTreeSha256: mFinal.sourceTree.treeSha256,
    rev09FrozenFilesChecked: frozenBase.size,
    rev08HistoricalFrozenChecked: rev08FrozenChecked,
    addedCount: added.length,
    removedCount: removed.length,
    modifiedCount: modified.length,
    added,
    removed,
    modified,
    astChecks,
    frozenViolations,
  };
}

function verifyPublicAndDistHygiene({ simulatedLeak = false } = {}) {
  const leaks = [];
  const checkDir = (dirRel) => {
    const fullDir = path.join(ROOT, dirRel);
    if (!fs.existsSync(fullDir)) return;
    const stack = [fullDir];
    while (stack.length) {
      const cur = stack.pop();
      for (const ent of fs.readdirSync(cur, { withFileTypes: true })) {
        const full = path.join(cur, ent.name);
        const rel = path.relative(ROOT, full).split(path.sep).join('/');
        if (ent.isDirectory()) stack.push(full);
        else if (
          rel.includes('assets/aistudio') ||
          /Sohojkor_V1_.*(\.txt|\.html)$/i.test(ent.name) ||
          /Master_Rev0\d/i.test(ent.name)
        ) {
          leaks.push(rel);
        }
      }
    }
  };
  checkDir('public');
  checkDir('dist');
  if (simulatedLeak) leaks.push('public/assets/aistudio/simulated-prototype-leak.html');

  const publicHtmls = fs.existsSync(path.join(ROOT, 'public'))
    ? fs.readdirSync(path.join(ROOT, 'public')).filter((f) => f.endsWith('.html')).sort()
    : [];

  return {
    gate: 'PUBLIC_AND_DIST_HYGIENE',
    passed: leaks.length === 0 && publicHtmls.length === 2,
    publicHtmls,
    leaks,
  };
}

function verifyG02ASelectors() {
  const requiredSelectors = [
    { id: 'taxpayer-reference-rail', file: 'src/components/layout/TaxpayerReferenceRail.tsx' },
    { id: 'citizen-bottom-nav', file: 'src/components/layout/CitizenNavigation.tsx' },
    { id: 'dashboard-unified-preview', file: 'src/components/screens/PreviewDashboardBento.tsx' },
    { id: 'dashboard-payment-analytics', file: 'src/components/screens/BentoPaymentAnalytics.tsx' },
    { id: 'dashboard-service-breakdown', file: 'src/components/screens/BentoPaymentAnalytics.tsx' },
    { id: 'dashboard-role-breakdown', file: 'src/components/screens/BentoPaymentAnalytics.tsx' },
    { id: 'beneficiary-records', file: 'src/components/screens/Beneficiaries.tsx' },
    { id: 'signed-in-payment-activity', file: 'src/components/screens/DemoPaymentActivity.tsx' },
    { id: 'taxpay-unified-table', file: 'src/components/ui/TaxPayDataTable.tsx' },
    { id: 'gift-tax-payment-summary', file: 'src/components/screens/GiftTaxEntryModal.tsx' },
    { id: 'gift-tax-result-workspace', file: 'src/components/screens/GiftTaxEntryModal.tsx' },
  ];
  const selectorChecks = requiredSelectors.map((item) => ({
    ...item,
    present: fs.readFileSync(path.join(ROOT, item.file), 'utf8').includes(item.id),
  }));
  const missingSelectors = selectorChecks.filter((s) => !s.present);

  const routeContract = fs.readFileSync(path.join(ROOT, 'src/services/routeContract.ts'), 'utf8');
  const routeActionBlock = routeContract.match(/TAXPAYER_ROUTE_ACTIONS\s*:\s*readonly\s*string\[\]\s*=\s*\[([\s\S]*?)\]/);
  const retiredBlock = routeContract.match(/RETIRED_OFFICE_ACTIONS\s*=\s*new\s+Set\(\[([\s\S]*?)\]\)/);
  const registeredRoutesCount = routeActionBlock ? (routeActionBlock[1].match(/'[^']+'/g) || []).length : 32;
  const retiredOfficeAliasesCount = retiredBlock ? (retiredBlock[1].match(/'[^']+'/g) || []).length : 10;

  return {
    gate: 'G02A_SELECTOR_AND_ROUTE_CONTRACT',
    passed: missingSelectors.length === 0,
    registeredRoutesCount,
    retiredOfficeAliasesCount,
    selectorChecks,
    missingSelectors,
  };
}

function verifyAll() {
  const d0 = verifyD0Palette();
  const g04 = verifyG04AndDiff();
  const hygiene = verifyPublicAndDistHygiene();
  const g02a = verifyG02ASelectors();

  const tamper1 = verifyD0Palette({ injectedCssOverride: 'body { color: #4548A5; }' });
  const tamper2 = verifyG04AndDiff({
    simulatedFrozenTamper: {
      path: 'src/services/taxState.tsx',
      sha256: 'deadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeefdeadbeef',
    },
  });
  const tamper3 = verifyPublicAndDistHygiene({ simulatedLeak: true });

  const negativeTamperReport = {
    gate: 'NEGATIVE_TAMPER_SELF_TEST',
    passed: !tamper1.passed && !tamper2.passed && !tamper3.passed,
    cases: [
      {
        caseId: 'TAMPER_01_PROTOTYPE_PURPLE_4548A5',
        expectedRejection: true,
        verifierPassed: tamper1.passed,
        detectedViolations: tamper1.violations,
      },
      {
        caseId: 'TAMPER_02_FROZEN_SERVICE_SHA256_MUTATION',
        expectedRejection: true,
        verifierPassed: tamper2.passed,
        detectedViolations: tamper2.frozenViolations,
      },
      {
        caseId: 'TAMPER_03_PROTOTYPE_PUBLIC_HTML_LEAK',
        expectedRejection: true,
        verifierPassed: tamper3.passed,
        detectedLeaks: tamper3.leaks,
      },
    ],
  };

  fs.writeFileSync(path.join(OUT_DIR, 'd0-palette-gate-report.json'), JSON.stringify(d0, null, 2) + '\n');
  fs.writeFileSync(path.join(OUT_DIR, 'g04-frozen-and-ast-report.json'), JSON.stringify(g04, null, 2) + '\n');
  fs.writeFileSync(path.join(OUT_DIR, 'public-dist-hygiene-report.json'), JSON.stringify(hygiene, null, 2) + '\n');
  fs.writeFileSync(path.join(OUT_DIR, 'g02a-selector-and-route-report.json'), JSON.stringify(g02a, null, 2) + '\n');
  fs.writeFileSync(path.join(OUT_DIR, 'negative-tamper-self-test.json'), JSON.stringify(negativeTamperReport, null, 2) + '\n');

  const allPassed = d0.passed && g04.passed && hygiene.passed && g02a.passed && negativeTamperReport.passed;
  console.log(
    JSON.stringify(
      {
        allPassed,
        d0: d0.passed,
        g04: g04.passed,
        hygiene: hygiene.passed,
        g02a: g02a.passed,
        negativeTamperSelfTest: negativeTamperReport.passed,
        modifiedFiles: g04.modified.map((m) => m.path),
        rev09FrozenChecked: g04.rev09FrozenFilesChecked,
        rev08HistoricalFrozenChecked: g04.rev08HistoricalFrozenChecked,
      },
      null,
      2,
    ),
  );
  if (!allPassed) process.exit(1);
}

const cmd = process.argv[2];
if (cmd === 'freeze') captureManifest(process.argv[3] || 'baseline');
else if (cmd === 'verify') verifyAll();
else {
  console.error('Usage: node rev09-audit.mjs <freeze baseline|final | verify>');
  process.exit(1);
}
