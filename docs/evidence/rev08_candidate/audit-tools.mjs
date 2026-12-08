#!/usr/bin/env node
/**
 * Rev08 Candidate Evidence, Checkpoint (A/B/C), D0 Palette Inventory,
 * Frozen-Path SHA-256 Gate, and Dead-Code Proof Tool.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, 'docs/evidence/rev08_candidate');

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
]);

const EXCLUDE_FILES = new Set([
  '.env',
  'bun.lock',
  'docs/acceptance-register-2026-12-06.json',
  'docs/evidence/rev10_4/archive-inventory.json',
  'docs/evidence/rev10_4/external-hashes.json',
  'docs/evidence/rev10_2/archive-inventory.json',
  'docs/evidence/rev08_candidate/external-hashes.json',
]);

export const RETIRED_DEAD_FILES = [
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
]);

const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

export function walkSorted(includeEvidence = false) {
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
        if (
          includeEvidence &&
          /^docs\/evidence\/rev08_candidate\/checkpoint-[abc]-manifest\.json$/.test(rel)
        ) {
          continue;
        }
        files.push(rel);
      }
    }
  }
  walk(ROOT);
  files.sort((a, b) => Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8')));
  return files;
}

export function computeDigest(files) {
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

function isFrozenPath(rel) {
  if (FROZEN_EXACT.has(rel)) return true;
  return FROZEN_PREFIXES.some((p) => rel.startsWith(p));
}

function captureCheckpoint(label) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const sourceFiles = walkSorted(false);
  const fullFiles = walkSorted(true);
  const sourceTree = computeDigest(sourceFiles);
  const fullTree = computeDigest(fullFiles);
  const frozenFiles = sourceTree.entries.filter((e) => isFrozenPath(e.path));

  const manifest = {
    checkpoint: label.toUpperCase(),
    capturedAt: new Date().toISOString(),
    nodeVersion: process.version,
    gitAvailable: fs.existsSync(path.join(ROOT, '.git')),
    baselineMode: fs.existsSync(path.join(ROOT, '.git'))
      ? 'GIT_HEAD'
      : 'PROVISIONAL_LOCAL_ARCHIVE_NO_GIT',
    sourceTree: {
      fileCount: sourceTree.fileCount,
      treeSha256: sourceTree.treeSha256,
      entries: sourceTree.entries,
    },
    fullTreeExcludingSelfManifest: {
      fileCount: fullTree.fileCount,
      treeSha256: fullTree.treeSha256,
    },
    frozenFiles,
  };

  const outPath = path.join(OUT_DIR, `checkpoint-${label.toLowerCase()}-manifest.json`);
  fs.writeFileSync(outPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  console.log(
    JSON.stringify(
      {
        checkpoint: manifest.checkpoint,
        outPath: path.relative(ROOT, outPath),
        sourceFileCount: sourceTree.fileCount,
        sourceTreeSha256: sourceTree.treeSha256,
        frozenFileCount: frozenFiles.length,
      },
      null,
      2,
    ),
  );
}

function extractCssVarDeclarations(rel) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) return [];
  const text = fs.readFileSync(full, 'utf8');
  const lines = text.split('\n');
  const decls = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const matches = [...line.matchAll(/(--[a-zA-Z0-9-]+)\s*:\s*([^;{}]+);/g)];
    for (const m of matches) {
      if (
        /color|bg|surface|border|text|muted|primary|secondary|accent|success|warning|error|service|choice|heading|stripe|hover|selected|backdrop|tooltip|shadow/i.test(
          m[1],
        ) ||
        /#[0-9a-fA-F]{3,8}|rgb\(/i.test(m[2])
      ) {
        decls.push({ file: rel, line: i + 1, token: m[1], value: m[2].trim() });
      }
    }
  }
  return decls;
}

function capturePaletteBaseline() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const paletteFiles = [
    'src/index.css',
    'src/styles/taxpayer-sobaike-parity.css',
    'src/styles/taxpay-design-transfer.css',
    'src/styles/taxpay-unified-table.css',
    'src/styles/payment-certificate-document.css',
    'src/styles/taxpay-modal-system.css',
    'src/styles/taxpay-category-directory.css',
    'src/styles/taxpay-citizen.css',
    'src/styles/taxpay-taxpayer-reference.css',
    'src/styles/taxpay-dashboard-bento.css',
  ];

  const fileHashes = paletteFiles
    .filter((f) => fs.existsSync(path.join(ROOT, f)))
    .map((f) => {
      const buf = fs.readFileSync(path.join(ROOT, f));
      return { path: f, bytes: buf.length, sha256: sha256(buf) };
    });

  const tokenDeclarations = paletteFiles.flatMap(extractCssVarDeclarations);

  const report = {
    capturedAt: new Date().toISOString(),
    lockedRootTheme: {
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
    },
    lockedSignedInScopeOverrides: {
      selector: '.taxpay-citizen-shell.taxpay-taxpayer-reference:not(.taxpay-taxpayer-flow)',
      '--color-taxpay-background': '#F0F2F5',
      '--color-taxpay-surface': '#FFFFFF',
      '--color-taxpay-surface-subtle': '#F0F2F5',
      '--color-taxpay-border': '#E4E6EB',
      '--color-taxpay-text': '#050505',
      '--color-taxpay-muted': '#5F6B7A',
    },
    fileHashes,
    tokenDeclarations,
  };

  const outPath = path.join(OUT_DIR, 'baseline-a-palette.json');
  fs.writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
  console.log(`Palette inventory written: ${tokenDeclarations.length} token declarations.`);
}

function captureCp01ProofAndRevert() {
  const patchesDir = path.join(OUT_DIR, 'patches');
  fs.mkdirSync(patchesDir, { recursive: true });

  const searchFiles = walkSorted(false).filter((rel) =>
    /\.(ts|tsx|js|mjs|cjs|html|css|json|yml|yaml|md)$/i.test(rel),
  );

  const deadProof = [];
  const revertPatchChunks = [];

  for (const deadRel of RETIRED_DEAD_FILES) {
    const abs = path.join(ROOT, deadRel);
    const exists = fs.existsSync(abs);
    const baseName = path.basename(deadRel, path.extname(deadRel));
    const dirRel = path.posix.dirname(deadRel);
    const tailSeg = `${path.posix.basename(dirRel)}/${baseName}`;
    const exactImportRe = new RegExp(
      `(?:from\\s+['"][^'"]*(?:/${baseName}(?:\\.tsx?)?)['"]|import\\s*\\([^)]*(?:/${baseName}(?:\\.tsx?)?)['"]\\)|['"][^'"]*${tailSeg}['"]|<${baseName}\\b|\\b${baseName}\\.)`,
    );
    const refs = [];
    for (const sf of searchFiles) {
      if (sf === deadRel) continue;
      if (sf.startsWith('docs/')) continue;
      const content = fs.readFileSync(path.join(ROOT, sf), 'utf8');
      const lines = content.split('\n');
      lines.forEach((line, idx) => {
        if (baseName === 'Header' ? exactImportRe.test(line) : line.includes(baseName)) {
          refs.push({ file: sf, line: idx + 1, text: line.trim() });
        }
      });
    }
    const onlyAllowedRefs = refs.every((r) => r.file === 'tests/modalShellTokens.test.ts');
    let fileSha = null;
    let fileBytes = 0;
    if (exists) {
      const buf = fs.readFileSync(abs);
      fileSha = sha256(buf);
      fileBytes = buf.length;
      const text = buf.toString('utf8');
      const lines = text.split('\n');
      const body = lines.map((l) => `+${l}`).join('\n');
      revertPatchChunks.push(
        `--- /dev/null\n+++ b/${deadRel}\n@@ -0,0 +1,${lines.length} @@\n${body}`,
      );
    }
    deadProof.push({
      path: deadRel,
      componentName: baseName,
      existsAtBaselineA: exists,
      bytes: fileBytes,
      sha256: fileSha,
      nonTestConsumers: refs.filter((r) => r.file !== 'tests/modalShellTokens.test.ts'),
      testGuardReferences: refs.filter((r) => r.file === 'tests/modalShellTokens.test.ts'),
      provenZeroActiveConsumer: onlyAllowedRefs,
    });
  }

  const promptFiles = walkSorted(false).filter((f) => f.startsWith('public/assets/aistudio/') && f.endsWith('.txt'));
  const promptArchive = promptFiles.map((rel) => {
    const abs = path.join(ROOT, rel);
    const exists = fs.existsSync(abs);
    const buf = exists ? fs.readFileSync(abs) : Buffer.alloc(0);
    return {
      path: rel,
      existsAtBaselineA: exists,
      bytes: buf.length,
      sha256: exists ? sha256(buf) : null,
      disposition: 'REMOVE_FROM_PUBLIC_AND_DIST_KEEP_ARCHIVE_RECORD',
    };
  });

  fs.writeFileSync(
    path.join(OUT_DIR, 'cp01-dead-files-proof.json'),
    JSON.stringify({ deadProof, promptArchive }, null, 2) + '\n',
    'utf8',
  );
  fs.writeFileSync(
    path.join(patchesDir, 'cp01-dead-files-revert.patch'),
    revertPatchChunks.join('\n') + '\n',
    'utf8',
  );
  console.log(
    `CP01 proof written. Dead files zero-consumer verified: ${deadProof.every((d) => d.provenZeroActiveConsumer)}, prompt files: ${promptFiles.length}`,
  );
}

function diffCheckpoints(fromLabel, toLabel) {
  const pFrom = path.join(OUT_DIR, `checkpoint-${fromLabel.toLowerCase()}-manifest.json`);
  const pTo = path.join(OUT_DIR, `checkpoint-${toLabel.toLowerCase()}-manifest.json`);
  const mFrom = JSON.parse(fs.readFileSync(pFrom, 'utf8'));
  const mTo = JSON.parse(fs.readFileSync(pTo, 'utf8'));

  const mapFrom = new Map(mFrom.sourceTree.entries.map((e) => [e.path, e]));
  const mapTo = new Map(mTo.sourceTree.entries.map((e) => [e.path, e]));

  const added = [];
  const removed = [];
  const modified = [];
  for (const [p, eTo] of mapTo.entries()) {
    const eFrom = mapFrom.get(p);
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
  for (const [p, eFrom] of mapFrom.entries()) {
    if (!mapTo.has(p)) removed.push({ path: p, sha256: eFrom.sha256, bytes: eFrom.bytes });
  }

  const frozenViolations = [];
  const toFrozen = new Map((mTo.frozenFiles || []).map((e) => [e.path, e]));
  for (const eFrom of mFrom.frozenFiles || []) {
    const eTo = toFrozen.get(eFrom.path);
    if (!eTo) {
      frozenViolations.push({ path: eFrom.path, issue: 'DELETED_FROZEN_FILE' });
    } else if (eTo.sha256 !== eFrom.sha256) {
      frozenViolations.push({
        path: eFrom.path,
        issue: 'MODIFIED_FROZEN_FILE',
        beforeSha256: eFrom.sha256,
        afterSha256: eTo.sha256,
      });
    }
  }

  const diffReport = {
    comparison: `${fromLabel.toUpperCase()} -> ${toLabel.toUpperCase()}`,
    generatedAt: new Date().toISOString(),
    addedCount: added.length,
    removedCount: removed.length,
    modifiedCount: modified.length,
    frozenViolationsCount: frozenViolations.length,
    added,
    removed,
    modified,
    frozenViolations,
  };
  const outPath = path.join(OUT_DIR, `diff-${fromLabel.toLowerCase()}-to-${toLabel.toLowerCase()}.json`);
  fs.writeFileSync(outPath, JSON.stringify(diffReport, null, 2) + '\n', 'utf8');
  console.log(JSON.stringify(diffReport, null, 2));
}

const cmd = process.argv[2];
if (cmd === 'freeze') captureCheckpoint(process.argv[3] || 'a');
else if (cmd === 'palette') capturePaletteBaseline();
else if (cmd === 'cp01-proof') captureCp01ProofAndRevert();
else if (cmd === 'diff') diffCheckpoints(process.argv[3], process.argv[4]);
else {
  console.error('Usage: node audit-tools.mjs <freeze a|b|c | palette | cp01-proof | diff a b>');
  process.exit(1);
}
