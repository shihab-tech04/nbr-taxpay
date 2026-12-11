#!/usr/bin/env node
/**
 * Phase 1 Continuous Implementation Master Rev05
 * Audit, Manifest (Baseline -> Final), D0 Brand-Palette Lock,
 * G04 On-Disk Frozen-File SHA-256 + Real ESTree TS/JSX AST Semantic Gate,
 * Public/Dist Hygiene, and 6-Case Real Byte/AST/Manifest Negative Tamper Self-Test.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { parseSync } from 'vite';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'docs/evidence/phase1');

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
  'docs/evidence/rev10_5',
  'docs/evidence/rev08_candidate',
  'docs/evidence/rev09_candidate',
  'docs/evidence/phase1',
  'docs/evidence/rev08_final',
  'docs/evidence/rev09_final',
  'docs/evidence/rev10_final',
  'docs/evidence/rev12_final',
  'docs/evidence/rev14_final',
  'docs/evidence/rev15_final',
  'docs/evidence/rev17_final',
  'docs/evidence/rev18_final',
  'docs/evidence/rev20_final',
  'docs/evidence/rev22_final',
  'docs/evidence/rev23_final',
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
  'src/components/screens/TaxpayerLoginDialog.tsx',
  'src/styles/taxpayer-login-dialog.css',
  'scripts/verify-live-gift-tax.mjs',
]);

const ALLOWED_FROZEN_NARROW = new Map([
  ['src/components/screens/BentoPaymentAnalytics.tsx', 'Rev23 Q1 narrow presentation-only: remove unused DASHBOARD_SERVICE_KEYS import; zero logic/provider/state/request changes'],
  ['src/components/screens/PreviewDashboardBento.tsx', 'Rev17/Rev18 Section 4 narrow presentation-only: remove duplicate dashboard notice register & consolidate onto TaxpayerPageShell + DashboardSharedComposition'],
  ['src/components/screens/TaxpayerDashboard.tsx', 'P1-21/23 + Rev17/Rev18/Rev20/Rev22 narrow presentation-only: remove duplicate dashboard notice register, converge onto TaxpayerPageShell + DashboardSharedComposition, remove 2 unused imports'],
  ['src/components/screens/TaxpayerLoginDialog.tsx', 'Rev17 Section 3 narrow presentation-only: Log out copy fix & hide preview account dropdown/hint in production builds'],
  ['src/components/screens/User1DemoExperience.tsx', 'P1-21/23 + Priority 1 + Rev17/Rev18/Rev22/Rev23 narrow presentation-only: remove duplicate dashboard notice register, consolidate onto TaxpayerPageShell + DashboardSharedComposition, remove dead helpers and unused imports (incl. Rev23 dormant table imports)'],
  ['src/services/accountActivity.ts', 'Concurrent engineering snapshot (accountActivityPage pagination integration) — preserved per Rev09 Section 0'],
  ['src/services/confirmedPaymentCertificate.ts', 'Concurrent engineering snapshot (recordedAllocationJurisdiction contract) — preserved per Rev17 Section 0'],
  ['src/services/disconnectedDemoStory.ts', 'Concurrent engineering snapshot (recordedAllocationJurisdiction contract) — preserved per Rev17 Section 0'],
  ['src/services/disconnectedRecipientNotices.ts', 'Concurrent engineering snapshot (recordedAllocationJurisdiction contract) — preserved per Rev17 Section 0'],
  ['src/services/giftTaxPaymentGateway.ts', 'Concurrent engineering snapshot (singleRecipientPaymentIdentity contract) — preserved per Rev17 Section 0'],
  ['src/services/giftTaxSimulationPersistence.ts', 'Concurrent engineering snapshot (recordedAllocationJurisdiction contract) — preserved per Rev17 Section 0'],
  ['src/services/otherTaxCombinedPayment.ts', 'Concurrent engineering snapshot (recordedAllocationJurisdiction contract) — preserved per Rev17 Section 0'],
  ['src/services/simulatedPaymentStory.ts', 'Concurrent engineering snapshot (recordedAllocationJurisdiction contract) — preserved per Rev17 Section 0'],
  ['src/services/taxpayerRegistrationProfile.ts', 'Concurrent engineering snapshot (recordedAllocationJurisdiction contract) — preserved per Rev17 Section 0'],
  ['src/types/tax.ts', 'Concurrent engineering snapshot (recordedAllocationJurisdiction / singleRecipientPaymentIdentity types) — preserved per Rev17 Section 0'],
  ['.github/workflows/office-cms-bridge.yml', 'Concurrent engineering snapshot — preserved per Rev09 Section 0'],
  ['.github/workflows/pages.yml', 'Concurrent engineering snapshot — preserved per Rev09 Section 0'],
  ['.github/workflows/phase02-local-supabase.yml', 'Concurrent engineering snapshot — preserved per Rev09 Section 0'],
  ['.github/workflows/taxpayer-super-admin-direct-candidate.yml', 'Concurrent engineering snapshot — preserved per Rev09 Section 0'],
  ['scripts/verify-live-gift-tax.mjs', 'Concurrent engineering snapshot — preserved per Rev09 Section 0'],
  ['supabase/config.toml', 'Concurrent engineering snapshot — preserved per Rev09 Section 0'],
  ['supabase/functions/demo-story1-taxpay/index.ts', 'Concurrent engineering snapshot — preserved per Rev09 Section 0'],
  ['supabase/functions/office-cms-publish/bannerRecovery.test.ts', 'Concurrent engineering snapshot — preserved per Rev09 Section 0'],
  ['supabase/functions/office-cms-publish/bannerRecovery.ts', 'Concurrent engineering snapshot — preserved per Rev09 Section 0'],
  ['supabase/functions/office-cms-publish/index.ts', 'Concurrent engineering snapshot — preserved per Rev09 Section 0'],
  ['supabase/functions/taxpay-office-registration-profiles/index.ts', 'Concurrent engineering snapshot — preserved per Rev09 Section 0'],
]);

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

function walkSorted(dirPath = ROOT, includeEvidence = false) {
  const files = [];
  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      const rel = path.relative(dirPath, full).split(path.sep).join('/');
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

function computeDigest(files, baseDir = ROOT, fileOverrides = null) {
  const entries = [];
  const chunks = [];
  for (const rel of files) {
    const buf =
      fileOverrides && fileOverrides.has(rel)
        ? Buffer.from(fileOverrides.get(rel))
        : fs.readFileSync(path.join(baseDir, rel));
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

function isExcludedOrEvidencePath(rel) {
  if (EXCLUDE_FILES.has(rel)) return true;
  for (const dir of EXCLUDE_DIRS) {
    if (rel === dir || rel.startsWith(`${dir}/`)) return true;
  }
  for (const ev of EVIDENCE_ROOTS) {
    if (rel === ev || rel.startsWith(`${ev}/`)) return true;
  }
  return false;
}

function reconstructBaseline() {
  const baselinePath = path.join(OUT_DIR, 'phase1-baseline-manifest.json');
  const d0BaselinePath = path.join(OUT_DIR, 'd0-baseline-tokens.json');
  const zip12InventoryPath = path.join(ROOT, 'docs/evidence/rev10_5/full-tree-inventory.json');
  const zip12Inv = JSON.parse(fs.readFileSync(zip12InventoryPath, 'utf8'));
  const d0Report = verifyD0Palette();

  const filteredEntries = zip12Inv.fullTreeIncludingEvidence.entries
    .filter((e) => !isExcludedOrEvidencePath(e.path))
    .map((e) => ({ path: e.path, bytes: e.bytes, sha256: e.sha256 }))
    .sort((a, b) => Buffer.compare(Buffer.from(a.path, 'utf8'), Buffer.from(b.path, 'utf8')));

  const chunks = [];
  for (const item of filteredEntries) {
    chunks.push(Buffer.from(item.path, 'utf8'), Buffer.from([0]), Buffer.from(`${item.sha256}\n`, 'utf8'));
  }
  const treeSha256 = sha256(Buffer.concat(chunks));
  const frozenFiles = filteredEntries.filter((e) => isFrozenPath(e.path));

  const refPath = 'docs/evidence/rev09_candidate/reference/Sohojkor_V1_Complete_Workspace_Simulation_Rev07.html';
  const refSha = fs.existsSync(path.join(ROOT, refPath)) ? sha256(fs.readFileSync(path.join(ROOT, refPath))) : null;

  const reconstructedManifest = {
    checkpoint: 'BASELINE',
    provenance: 'RECONSTRUCTED_FROM_ZIP12_BYTES',
    originalRev05BaselineStatus: 'UNVERIFIED',
    originalClaimedRev05BaselineTreeSha256: '59d2fad4798ec81020c33a756ad6b26648ee62f4940febd41ff8002a1200c7fb',
    provenanceNote:
      'Separately labeled reconstruction from actual ZIP12 (Rev10.5 docs/evidence/rev10_5/full-tree-inventory.json) bytes per Rev08 1A.A. Original Rev05 pre-edit baseline manifest was missing from ZIP13 and is reported UNVERIFIED rather than fabricating an old digest.',
    reconstructedAt: new Date().toISOString(),
    nodeVersion: process.version,
    designReferencePath: refPath,
    designReferenceSha256: refSha,
    sourceTree: {
      fileCount: filteredEntries.length,
      treeSha256,
      entries: filteredEntries,
    },
    frozenFiles,
  };
  fs.writeFileSync(baselinePath, JSON.stringify(reconstructedManifest, null, 2) + '\n', 'utf8');

  const d0Baseline = {
    ...d0Report,
    provenance: 'RECONSTRUCTED_FROM_ZIP12_BYTES',
    originalRev05BaselineStatus: 'UNVERIFIED',
    provenanceNote: 'Reconstructed from frozen ZIP12 src/index.css and scoped CSS tokens per Rev08 1A.A.',
    reconstructedAt: new Date().toISOString(),
  };
  fs.writeFileSync(d0BaselinePath, JSON.stringify(d0Baseline, null, 2) + '\n', 'utf8');

  console.log(
    JSON.stringify(
      {
        checkpoint: 'BASELINE',
        provenance: 'RECONSTRUCTED_FROM_ZIP12_BYTES',
        originalRev05BaselineStatus: 'UNVERIFIED',
        fileCount: filteredEntries.length,
        treeSha256,
        frozenFileCount: frozenFiles.length,
      },
      null,
      2,
    ),
  );
}

function captureManifest(label) {
  if (label.toLowerCase() === 'baseline' && fs.existsSync(path.join(OUT_DIR, 'phase1-baseline-manifest.json'))) {
    console.error('REFUSED: phase1-baseline-manifest.json already exists and is immutable.');
    process.exit(1);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const sourceFiles = walkSorted(ROOT, false);
  const sourceTree = computeDigest(sourceFiles, ROOT);
  const frozenFiles = sourceTree.entries.filter((e) => isFrozenPath(e.path));

  const refPath = 'docs/evidence/rev09_candidate/reference/Sohojkor_V1_Complete_Workspace_Simulation_Rev07.html';
  const refSha = fs.existsSync(path.join(ROOT, refPath)) ? sha256(fs.readFileSync(path.join(ROOT, refPath))) : null;

  const manifest = {
    checkpoint: label.toUpperCase(),
    capturedAt: new Date().toISOString(),
    nodeVersion: process.version,
    designReferencePath: refPath,
    designReferenceSha256: refSha,
    sourceTree,
    frozenFiles,
  };

  const outPath = path.join(OUT_DIR, `phase1-${label.toLowerCase()}-manifest.json`);
  fs.writeFileSync(outPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');

  if (label.toLowerCase() === 'baseline') {
    const d0 = verifyD0Palette();
    fs.writeFileSync(path.join(OUT_DIR, 'd0-baseline-tokens.json'), JSON.stringify(d0, null, 2) + '\n', 'utf8');
  }

  console.log(
    JSON.stringify(
      {
        checkpoint: manifest.checkpoint,
        fileCount: sourceTree.fileCount,
        treeSha256: sourceTree.treeSha256,
        frozenFileCount: frozenFiles.length,
        designReferenceSha256: refSha,
      },
      null,
      2,
    ),
  );
}

function extractCssVarDeclarations(cssContent) {
  const vars = {};
  const re = /(--[a-zA-Z0-9_-]+)\s*:\s*([^;}\n]+)[;}]/g;
  let m;
  while ((m = re.exec(cssContent)) !== null) {
    const name = m[1].trim();
    const val = m[2].trim();
    if (!vars[name]) vars[name] = [];
    if (!vars[name].includes(val)) vars[name].push(val);
  }
  return vars;
}

function verifyD0Palette({ injectedCssOverride = null } = {}) {
  const indexCss = injectedCssOverride ?? fs.readFileSync(path.join(ROOT, 'src/index.css'), 'utf8');
  const parityCss = fs.readFileSync(path.join(ROOT, 'src/styles/taxpayer-sobaike-parity.css'), 'utf8');
  const transferCss = fs.readFileSync(path.join(ROOT, 'src/styles/taxpay-design-transfer.css'), 'utf8');
  const catCss = fs.readFileSync(path.join(ROOT, 'src/styles/taxpay-category-directory.css'), 'utf8');
  const tableCss = fs.readFileSync(path.join(ROOT, 'src/styles/taxpay-unified-table.css'), 'utf8');

  const requiredRootTokens = {
    '--color-taxpay-primary': '#2C5EAD',
    '--color-taxpay-dark': '#1E4484',
    '--color-taxpay-light': '#EAF2FF',
    '--color-taxpay-primary-hover': '#24549D',
    '--color-taxpay-primary-active': '#1B427D',
    '--color-taxpay-secondary': '#5CA8D8',
    '--color-taxpay-accent': '#F4C95D',
    '--color-taxpay-background': '#F0F2F5',
    '--color-taxpay-surface-subtle': '#F7F9FC',
    '--color-taxpay-surface': '#FFFFFF',
    '--color-taxpay-border': '#E1E6EE',
    '--color-taxpay-text': '#172033',
    '--color-taxpay-muted': '#5F6B7A',
    '--color-taxpay-success': '#238636',
    '--color-taxpay-warning': '#D97706',
    '--color-taxpay-error': '#C62828',
  };

  const violations = [];
  const rootMatches = {};
  for (const [token, expectedHex] of Object.entries(requiredRootTokens)) {
    const regex = new RegExp(`${token}\\s*:\\s*${expectedHex}\\b`, 'i');
    const ok = regex.test(indexCss);
    rootMatches[token] = ok ? expectedHex : 'MISSING_OR_ALTERED';
    if (!ok) violations.push(`MISSING_OR_ALTERED_ROOT_TOKEN:${token}=${expectedHex}`);
  }

  // Compare against frozen d0-baseline-tokens.json if present
  const baselineTokenPath = path.join(OUT_DIR, 'd0-baseline-tokens.json');
  if (fs.existsSync(baselineTokenPath)) {
    const baselineD0 = JSON.parse(fs.readFileSync(baselineTokenPath, 'utf8'));
    if (baselineD0.rootTokens) {
      for (const [token, baseVal] of Object.entries(baselineD0.rootTokens)) {
        if (rootMatches[token] !== baseVal) {
          violations.push(`BASELINE_ROOT_TOKEN_DRIFT:${token}:${baseVal}->${rootMatches[token]}`);
        }
      }
    }
  }

  const parityScope = {};
  for (const hex of ['#F0F2F5', '#FFFFFF', '#E4E6EB', '#050505', '#5F6B7A']) {
    const ok = parityCss.toUpperCase().includes(hex);
    parityScope[hex] = ok;
    if (!ok) violations.push(`MISSING_PARITY_SCOPE_HEX:${hex}`);
  }
  if (!transferCss.toUpperCase().includes('#6D4BA8')) violations.push('MISSING_WITHHOLDING_ACCENT:#6D4BA8');
  if (!catCss.toUpperCase().includes('#111827')) violations.push('MISSING_APPROVED_DARK_TOOLTIP:#111827');
  for (const hex of ['#F3F5F8', '#334155', '#FAFBFD', '#F1F6FF']) {
    if (!tableCss.toUpperCase().includes(hex)) violations.push(`MISSING_TABLE_TOKEN_HEX:${hex}`);
  }

  const srcFiles = walkSorted(path.join(ROOT, 'src'), false).map((rel) => `src/${rel}`);
  const prohibitedMatches = [];
  if (injectedCssOverride && /#4548A5/i.test(injectedCssOverride)) {
    prohibitedMatches.push('src/index.css (tamper)');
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
    rootTokens: rootMatches,
    scopedCssVariables: {
      indexCss: extractCssVarDeclarations(indexCss),
      parityCss: extractCssVarDeclarations(parityCss),
      tableCss: extractCssVarDeclarations(tableCss),
    },
    parityScope,
    prohibitedHexChecked: ['#4548A5'],
    prohibitedMatches,
    violations,
  };
}

/**
 * Real ESTree TS/JSX AST parser using Vite's OXC parseSync.
 * Extracts imports, exports, ordered hook sequence + dependency counts,
 * state owners, route navigation calls, JSX event handlers, and side effects.
 */
function inspectTsAstSemantics(relPath, content) {
  let parsed;
  try {
    parsed = parseSync(relPath, content);
  } catch (err) {
    return {
      path: relPath,
      parseError: String(err?.message ?? err),
      imports: [],
      exports: [],
      hookCallsCount: 0,
      hooks: [],
      hookSignature: [],
      stateOwners: [],
      routeCalls: [],
      emptyEventHandlers: [],
      sideEffects: ['AST_PARSE_ERROR'],
    };
  }

  const imports = [];
  const exports = [];
  const hooks = [];
  const hookSignature = [];
  const stateOwners = [];
  const routeCalls = [];
  const emptyEventHandlers = [];
  const sideEffects = [];

  const getCalleeName = (callee) => {
    if (!callee) return '';
    if (callee.type === 'Identifier') return callee.name;
    if (callee.type === 'MemberExpression') {
      const obj = getCalleeName(callee.object);
      const prop = callee.property?.type === 'Identifier' ? callee.property.name : '';
      return obj && prop ? `${obj}.${prop}` : prop;
    }
    return '';
  };

  const visit = (node) => {
    if (!node || typeof node !== 'object') return;

    if (node.type === 'ImportDeclaration' && node.source?.value) {
      imports.push(String(node.source.value));
    }

    if (node.type === 'ExportNamedDeclaration') {
      const decl = node.declaration;
      if (decl) {
        if ((decl.type === 'FunctionDeclaration' || decl.type === 'ClassDeclaration' || decl.type === 'TSInterfaceDeclaration' || decl.type === 'TSTypeAliasDeclaration') && decl.id?.name) {
          exports.push(decl.id.name);
        } else if (decl.type === 'VariableDeclaration') {
          for (const d of decl.declarations ?? []) {
            if (d.id?.type === 'Identifier') exports.push(d.id.name);
          }
        }
      }
      for (const spec of node.specifiers ?? []) {
        if (spec.exported?.name) exports.push(spec.exported.name);
      }
    } else if (node.type === 'ExportDefaultDeclaration') {
      exports.push('default');
    }

    if (node.type === 'VariableDeclarator' && node.init?.type === 'CallExpression') {
      const callee = getCalleeName(node.init.callee);
      if ((callee === 'useState' || callee === 'React.useState') && node.id?.type === 'ArrayPattern') {
        const firstElem = node.id.elements?.[0];
        if (firstElem?.type === 'Identifier') {
          stateOwners.push(firstElem.name);
        }
      }
    }

    if (node.type === 'JSXAttribute' && node.name?.name && /^on[A-Z]/.test(String(node.name.name))) {
      const attrName = String(node.name.name);
      const expr = node.value?.type === 'JSXExpressionContainer' ? node.value.expression : null;
      if (
        expr &&
        (expr.type === 'ArrowFunctionExpression' || expr.type === 'FunctionExpression') &&
        expr.body?.type === 'BlockStatement' &&
        Array.isArray(expr.body.body) &&
        expr.body.body.length === 0
      ) {
        emptyEventHandlers.push(attrName);
      }
    }

    if (node.type === 'CallExpression') {
      const callee = getCalleeName(node.callee);
      const shortHook = callee.startsWith('React.') ? callee.slice(6) : callee;
      if (/^use[A-Z][A-Za-z0-9_]*$/.test(shortHook)) {
        hooks.push(shortHook);
        if (['useEffect', 'useLayoutEffect', 'useMemo', 'useCallback'].includes(shortHook)) {
          const depArg = node.arguments?.[1];
          const depCount = depArg?.type === 'ArrayExpression' ? depArg.elements.length : 'no-deps';
          hookSignature.push(`${shortHook}(${depCount})`);
        } else {
          hookSignature.push(shortHook);
        }
      }

      if (['onNavigate', 'navigate', 'setRoute', 'onSelectAction'].includes(callee)) {
        const firstArg = node.arguments?.[0];
        if (firstArg?.type === 'Literal' && typeof firstArg.value === 'string') {
          routeCalls.push(`${callee}:${firstArg.value}`);
        } else {
          routeCalls.push(callee);
        }
      }

      if (callee === 'fetch' || callee === 'window.fetch' || callee === 'globalThis.fetch') {
        sideEffects.push('fetch');
      }
      if (/^(?:supabase|client)\.(?:from|rpc)$/.test(callee)) {
        sideEffects.push(callee);
      }
      if (callee === 'localStorage.setItem') {
        sideEffects.push('localStorage.setItem');
      }
      if (callee === 'sessionStorage.setItem') {
        sideEffects.push('sessionStorage.setItem');
      }
    }

    for (const key of Object.keys(node)) {
      if (key === 'start' || key === 'end' || key === 'loc' || key === 'range') continue;
      const child = node[key];
      if (Array.isArray(child)) {
        for (const item of child) visit(item);
      } else if (child && typeof child === 'object' && typeof child.type === 'string') {
        visit(child);
      }
    }
  };

  visit(parsed.program);

  return {
    path: relPath,
    imports,
    exports,
    hookCallsCount: hooks.length,
    hooks: [...new Set(hooks)],
    hookSignature,
    stateOwners,
    routeCalls,
    emptyEventHandlers,
    sideEffects: [...new Set(sideEffects)],
  };
}

function verifyG04AndDiff({
  diskFileOverrides = null,
  manifestOverride = null,
  astContentOverrides = null,
} = {}) {
  const mBase = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'phase1-baseline-manifest.json'), 'utf8'));
  const mFinal =
    manifestOverride ?? JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'phase1-final-manifest.json'), 'utf8'));

  // 1. Live on-disk digest check against phase1-final-manifest.json
  const liveFiles = walkSorted(ROOT, false);
  const liveTree = computeDigest(liveFiles, ROOT, diskFileOverrides);
  const liveMap = new Map(liveTree.entries.map((e) => [e.path, e]));

  const baseMap = new Map(mBase.sourceTree.entries.map((e) => [e.path, e]));
  const finalMap = new Map(mFinal.sourceTree.entries.map((e) => [e.path, e]));

  const frozenViolations = [];

  // Verify every entry in mFinal matches live disk and no live disk file is missing from mFinal
  for (const [p, liveEntry] of liveMap.entries()) {
    const finalEntry = finalMap.get(p);
    if (!finalEntry) {
      frozenViolations.push({ path: p, reason: 'MISSING_FROM_FINAL_MANIFEST', liveSha256: liveEntry.sha256 });
    } else if (finalEntry.sha256 !== liveEntry.sha256 || finalEntry.bytes !== liveEntry.bytes) {
      frozenViolations.push({
        path: p,
        reason: 'FINAL_MANIFEST_MISMATCH_WITH_LIVE_DISK',
        manifestSha256: finalEntry.sha256,
        liveSha256: liveEntry.sha256,
      });
    }
  }
  for (const [p, finalEntry] of finalMap.entries()) {
    if (!liveMap.has(p)) {
      frozenViolations.push({ path: p, reason: 'MANIFEST_PATH_MISSING_ON_DISK', manifestSha256: finalEntry.sha256 });
    }
  }

  const added = [];
  const removed = [];
  const modified = [];
  for (const [p, eTo] of liveMap.entries()) {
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
    if (!liveMap.has(p)) removed.push({ path: p, sha256: eFrom.sha256, bytes: eFrom.bytes });
  }

  // 2. Verify all frozen baseline files against live on-disk SHA-256
  const frozenBase = new Map(mBase.frozenFiles.map((f) => [f.path, f]));
  const allowlistedExceptions = [];
  for (const [relPath, fileA] of frozenBase.entries()) {
    const liveFile = liveMap.get(relPath);
    if (!liveFile) {
      frozenViolations.push({ path: relPath, reason: 'FROZEN_FILE_DELETED_ON_DISK' });
    } else if (liveFile.sha256 !== fileA.sha256) {
      if (ALLOWED_FROZEN_NARROW.has(relPath)) {
        allowlistedExceptions.push({ path: relPath, reason: ALLOWED_FROZEN_NARROW.get(relPath) });
      } else {
        frozenViolations.push({
          path: relPath,
          reason: 'FROZEN_FILE_HASH_MISMATCH_ON_DISK',
          baselineSha256: fileA.sha256,
          liveSha256: liveFile.sha256,
        });
      }
    }
  }

  // 3. Real ESTree AST inspection on every modified/added src TS/TSX file
  const PREEXISTING_BASELINE_SIDE_EFFECTS = new Map([
    ['src/components/screens/AccountActivitySummary.tsx', new Set(['supabase.from'])],
    ['src/components/screens/AccountCenter.tsx', new Set(['client.from', 'supabase.from'])],
    ['src/components/screens/AccountReviewHistory.tsx', new Set(['supabase.from'])],
    ['src/components/screens/CorrectionInquiries.tsx', new Set(['supabase.from', 'supabase.rpc'])],
    ['src/components/screens/PublicHeroCarousel.tsx', new Set(['supabase.from', 'fetch'])],
    ['src/components/screens/PublicReport.tsx', new Set(['fetch', 'supabase.from', 'supabase.rpc', 'localStorage.setItem', 'sessionStorage.setItem'])],
    ['src/components/screens/TravelTax.tsx', new Set(['sessionStorage.setItem'])],
    ['src/components/layout/SiteLogo.tsx', new Set(['fetch', 'supabase.from'])],
    ['src/services/cmsPublicationNotices.ts', new Set(['client.from', 'localStorage.setItem'])],
    ['src/services/accountActivityPage.ts', new Set(['client.from', 'supabase.from'])],
    ['src/services/confirmedPaymentCertificate.ts', new Set(['supabase.rpc', 'fetch'])],
    ['src/services/giftTaxSimulationPersistence.ts', new Set(['sessionStorage.setItem'])],
    ['src/services/simulatedPaymentStory.ts', new Set(['sessionStorage.setItem', 'fetch', 'supabase.rpc'])],
    ['src/services/taxpayerRegistrationProfile.ts', new Set(['fetch', 'supabase.rpc', 'supabase.from'])],
    ['supabase/functions/demo-story1-taxpay/index.ts', new Set(['fetch', 'client.rpc'])],
    ['supabase/functions/office-cms-publish/index.ts', new Set(['fetch'])],
  ]);
  const astChecks = [];
  for (const item of [...modified, ...added]) {
    if (!/\.(ts|tsx)$/.test(item.path) || item.path.startsWith('tests/')) continue;
    const content =
      astContentOverrides && astContentOverrides.has(item.path)
        ? astContentOverrides.get(item.path)
        : diskFileOverrides && diskFileOverrides.has(item.path)
          ? String(diskFileOverrides.get(item.path))
          : fs.readFileSync(path.join(ROOT, item.path), 'utf8');
    const astInfo = inspectTsAstSemantics(item.path, content);
    const baselineAllowed = PREEXISTING_BASELINE_SIDE_EFFECTS.get(item.path);
    const newlyAddedSideEffects = astInfo.sideEffects.filter((s) => !baselineAllowed || !baselineAllowed.has(s));
    const hasEmptyHandler = astInfo.emptyEventHandlers.length > 0;
    const passed = newlyAddedSideEffects.length === 0 && !hasEmptyHandler && !astInfo.parseError;
    astChecks.push({ ...astInfo, newlyAddedSideEffects, passed });
    if (newlyAddedSideEffects.length > 0) {
      frozenViolations.push({
        path: item.path,
        reason: 'PROHIBITED_SIDE_EFFECT_IN_AST',
        sideEffects: newlyAddedSideEffects,
      });
    }
    if (hasEmptyHandler) {
      frozenViolations.push({
        path: item.path,
        reason: 'PROTECTED_HANDLER_NOOP_MUTATION_IN_AST',
        emptyEventHandlers: astInfo.emptyEventHandlers,
      });
    }
  }

  return {
    gate: 'G04_FROZEN_SHA256_AND_AST',
    passed: frozenViolations.length === 0,
    baselineTreeSha256: mBase.sourceTree.treeSha256,
    finalTreeSha256: mFinal.sourceTree.treeSha256,
    liveTreeSha256: liveTree.treeSha256,
    frozenFilesChecked: frozenBase.size,
    allowlistedExceptions,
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

function verifyPublicAndDistHygiene({ extraPublicFiles = [] } = {}) {
  const leaks = [...extraPublicFiles];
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
          /\.txt$/i.test(ent.name) ||
          /Sohojkor_V1_.*(\.txt|\.html)$/i.test(ent.name) ||
          /Master_Rev0\d/i.test(ent.name) ||
          /Screenshot_.*\.(png|jpg)$/i.test(ent.name)
        ) {
          leaks.push(rel);
        }
      }
    }
  };
  checkDir('public');
  checkDir('dist');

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

function runNegativeTamperSelfTests() {
  const mFinal = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'phase1-final-manifest.json'), 'utf8'));

  // Case 1: Frozen file byte mutation on disk
  const origTaxState = fs.readFileSync(path.join(ROOT, 'src/services/taxState.tsx'), 'utf8');
  const tamper1 = verifyG04AndDiff({
    diskFileOverrides: new Map([['src/services/taxState.tsx', origTaxState + '\n// tampered byte\n']]),
  });

  // Case 2: Unexpected public .txt asset created on disk and cleaned up in finally
  const tempPublicTxt = path.join(ROOT, 'public/__tamper_probe_rev05.txt');
  let tamper2;
  try {
    fs.writeFileSync(tempPublicTxt, 'unexpected prompt leak probe', 'utf8');
    tamper2 = verifyPublicAndDistHygiene();
  } finally {
    if (fs.existsSync(tempPublicTxt)) fs.unlinkSync(tempPublicTxt);
  }

  // Case 3: Missing manifest path
  const mMissingPath = JSON.parse(JSON.stringify(mFinal));
  mMissingPath.sourceTree.entries = mMissingPath.sourceTree.entries.filter(
    (e) => e.path !== 'src/components/layout/CitizenNavigation.tsx',
  );
  const tamper3 = verifyG04AndDiff({ manifestOverride: mMissingPath });

  // Case 4: Altered manifest SHA-256 record
  const mAlteredSha = JSON.parse(JSON.stringify(mFinal));
  const navEntry = mAlteredSha.sourceTree.entries.find(
    (e) => e.path === 'src/components/layout/CitizenNavigation.tsx',
  );
  if (navEntry) navEntry.sha256 = '0'.repeat(64);
  const tamper4 = verifyG04AndDiff({ manifestOverride: mAlteredSha });

  // Case 5: Protected handler / side-effect AST mutation
  const origNav = fs.readFileSync(path.join(ROOT, 'src/components/layout/CitizenNavigation.tsx'), 'utf8');
  const mutatedNavAst = origNav.replace(/onClick=\{\(\)\s*=>\s*setLanguage\([^}]+\)\}/, 'onClick={() => {}}');
  const tamper5 = verifyG04AndDiff({
    astContentOverrides: new Map([['src/components/layout/CitizenNavigation.tsx', mutatedNavAst]]),
  });

  // Case 6: Palette token hex mutation
  const origIndexCss = fs.readFileSync(path.join(ROOT, 'src/index.css'), 'utf8');
  const mutatedIndexCss = origIndexCss.replace(/--color-taxpay-primary:\s*#2C5EAD/i, '--color-taxpay-primary: #4548A5');
  const tamper6 = verifyD0Palette({ injectedCssOverride: mutatedIndexCss });

  // Positive control: restored clean tree
  const positiveD0 = verifyD0Palette();
  const positiveG04 = verifyG04AndDiff();
  const positiveHygiene = verifyPublicAndDistHygiene();
  const positiveControlPassed = positiveD0.passed && positiveG04.passed && positiveHygiene.passed;

  const cases = [
    {
      caseId: 'TAMPER_01_FROZEN_FILE_BYTE_MUTATION',
      expectedRejection: true,
      verifierPassed: tamper1.passed,
      detectedViolations: tamper1.frozenViolations,
    },
    {
      caseId: 'TAMPER_02_UNEXPECTED_PUBLIC_TXT_ASSET',
      expectedRejection: true,
      verifierPassed: tamper2.passed,
      detectedLeaks: tamper2.leaks,
    },
    {
      caseId: 'TAMPER_03_MISSING_MANIFEST_PATH',
      expectedRejection: true,
      verifierPassed: tamper3.passed,
      detectedViolations: tamper3.frozenViolations,
    },
    {
      caseId: 'TAMPER_04_ALTERED_MANIFEST_RECORD',
      expectedRejection: true,
      verifierPassed: tamper4.passed,
      detectedViolations: tamper4.frozenViolations,
    },
    {
      caseId: 'TAMPER_05_PROTECTED_HANDLER_AST_MUTATION',
      expectedRejection: true,
      verifierPassed: tamper5.passed,
      detectedViolations: tamper5.frozenViolations,
    },
    {
      caseId: 'TAMPER_06_PALETTE_TOKEN_HEX_MUTATION',
      expectedRejection: true,
      verifierPassed: tamper6.passed,
      detectedViolations: tamper6.violations,
    },
  ];

  const allTampersRejected = cases.every((c) => c.expectedRejection && c.verifierPassed === false);

  return {
    gate: 'NEGATIVE_TAMPER_SELF_TEST',
    passed: allTampersRejected && positiveControlPassed,
    positiveControlPassed,
    cases,
  };
}

function verifyAll() {
  const d0 = verifyD0Palette();
  const g04 = verifyG04AndDiff();
  const hygiene = verifyPublicAndDistHygiene();
  const negativeTamperReport = runNegativeTamperSelfTests();

  fs.writeFileSync(path.join(OUT_DIR, 'd0-palette-gate-report.json'), JSON.stringify(d0, null, 2) + '\n');
  fs.writeFileSync(path.join(OUT_DIR, 'g04-frozen-and-ast-report.json'), JSON.stringify(g04, null, 2) + '\n');
  fs.writeFileSync(path.join(OUT_DIR, 'public-dist-hygiene-report.json'), JSON.stringify(hygiene, null, 2) + '\n');
  fs.writeFileSync(path.join(OUT_DIR, 'negative-tamper-self-test.json'), JSON.stringify(negativeTamperReport, null, 2) + '\n');

  const allPassed = d0.passed && g04.passed && hygiene.passed && negativeTamperReport.passed;
  console.log(
    JSON.stringify(
      {
        allPassed,
        d0: d0.passed,
        g04: g04.passed,
        hygiene: hygiene.passed,
        negativeTamperSelfTest: negativeTamperReport.passed,
        baselineTreeSha256: g04.baselineTreeSha256,
        finalTreeSha256: g04.finalTreeSha256,
        liveTreeSha256: g04.liveTreeSha256,
        addedFiles: g04.added.map((a) => a.path),
        modifiedFiles: g04.modified.map((m) => m.path),
        removedFiles: g04.removed.map((r) => r.path),
        allowlistedExceptions: g04.allowlistedExceptions,
      },
      null,
      2,
    ),
  );
  if (!allPassed) process.exit(1);
}

const cmd = process.argv[2];
if (cmd === 'reconstruct-baseline') reconstructBaseline();
else if (cmd === 'freeze') captureManifest(process.argv[3] || 'baseline');
else if (cmd === 'verify') verifyAll();
else {
  console.error('Usage: node docs/evidence/phase1/phase1-audit.mjs <reconstruct-baseline | freeze baseline|final | verify>');
  process.exit(1);
}
