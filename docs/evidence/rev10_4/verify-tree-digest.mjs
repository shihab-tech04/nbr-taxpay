#!/usr/bin/env node
/**
 * Hardened standalone deterministic UTF-8 byte-sorted tree digest, archive inventory,
 * artifact integrity, and acceptance register verifier for Sohojkor Taxpayer V1
 * (Revision 10.4 — 7 December 2026).
 *
 * Digest formula (exact Rev10.2 / Rev10.4 contract):
 *   SHA-256 over concatenated UTF-8 records: `<relPosixPath>\0<64-char-hex-sha256>\n`
 *   sorted strictly in UTF-8 byte order via `Buffer.compare(Buffer.from(a,'utf8'), Buffer.from(b,'utf8'))`.
 *
 * Usage:
 *   node docs/evidence/rev10_4/verify-tree-digest.mjs [--root <dir>] [--skip-external]
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const EXCLUDE_DIRS = new Set([
  'node_modules',
  'dist',
  '.playwright-cli',
  'test-results',
  'playwright-report',
  '.git',
  '.aistudio',
]);

export const EVIDENCE_ROOTS = new Set([
  'docs/evidence/rev10_2',
  'docs/evidence/rev10_4',
]);

export const EXCLUDE_FILES = new Set([
  '.env',
  // Untracked container-generated lockfile stripped by the AI Studio ZIP exporter;
  // left untouched on disk locally and verified opportunistically if present.
  'bun.lock',
  // Self-referential / generated acceptance & hash manifests verified externally
  // via docs/evidence/rev10_4/external-hashes.json (never self-hashed).
  'docs/acceptance-register-2026-12-06.json',
  'docs/evidence/rev10_4/archive-inventory.json',
  'docs/evidence/rev10_4/external-hashes.json',
  'docs/evidence/rev10_2/archive-inventory.json',
]);

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

export function validateRelPosixPath(rel) {
  if (typeof rel !== 'string' || rel.length === 0) return 'empty path';
  if (rel.includes('\0')) return 'contains NUL byte';
  if (rel.includes('\\')) return 'contains backslash';
  if (rel.startsWith('/')) return 'absolute path';
  if (rel.startsWith('./')) return 'leading ./';
  if (rel.endsWith('/')) return 'trailing /';
  const segs = rel.split('/');
  for (const s of segs) {
    if (s === '' || s === '.' || s === '..') return `unsafe path segment "${s}"`;
  }
  return null;
}

export function walkSorted(root, includeEvidence = false, errors = []) {
  const out = [];
  const seen = new Set();
  const seenLower = new Map();

  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      const rel = path.relative(root, full).split(path.sep).join('/');
      if (ent.isSymbolicLink()) {
        if (EXCLUDE_DIRS.has(ent.name)) continue;
        errors.push(`Disallowed symlink in tree: ${rel}`);
        continue;
      }
      if (ent.isDirectory()) {
        if (EXCLUDE_DIRS.has(ent.name)) continue;
        if (!includeEvidence && EVIDENCE_ROOTS.has(rel)) continue;
        walk(full);
      } else if (ent.isFile()) {
        if (EXCLUDE_FILES.has(rel)) continue;
        const bad = validateRelPosixPath(rel);
        if (bad) {
          errors.push(`Unsafe walked path (${bad}): ${rel}`);
          continue;
        }
        if (seen.has(rel)) {
          errors.push(`Duplicate walked path: ${rel}`);
          continue;
        }
        const lower = rel.toLowerCase();
        if (seenLower.has(lower) && seenLower.get(lower) !== rel) {
          errors.push(`Case-colliding paths: "${seenLower.get(lower)}" vs "${rel}"`);
        }
        seen.add(rel);
        seenLower.set(lower, rel);
        out.push(rel);
      }
    }
  }

  walk(root);
  out.sort((a, b) => Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8')));
  return out;
}

export function computeTreeDigest(root, files) {
  const entries = [];
  const chunks = [];
  for (const rel of files) {
    const buf = fs.readFileSync(path.join(root, rel));
    const hex = sha(buf);
    entries.push({ path: rel, bytes: buf.length, sha256: hex });
    chunks.push(Buffer.from(rel, 'utf8'), Buffer.from([0]), Buffer.from(`${hex}\n`, 'utf8'));
  }
  return {
    fileCount: entries.length,
    treeSha256: sha(Buffer.concat(chunks)),
    entries,
  };
}

export function computeSubdirDigest(root, subdirRel) {
  const target = path.join(root, subdirRel);
  if (!fs.existsSync(target)) return { fileCount: 0, treeSha256: sha(Buffer.alloc(0)), files: [] };
  const files = [];
  function scan(d) {
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, ent.name);
      const rel = path.relative(root, full).split(path.sep).join('/');
      if (ent.isDirectory()) scan(full);
      else if (ent.isFile()) files.push(rel);
    }
  }
  scan(target);
  files.sort((a, b) => Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8')));
  const d = computeTreeDigest(root, files);
  return { fileCount: d.fileCount, treeSha256: d.treeSha256, files };
}

function findPromptFiles(root, dirRel) {
  const target = path.join(root, dirRel);
  if (!fs.existsSync(target)) return [];
  const hits = [];
  const re = /(?:Gemini_Master|Final_Closure|Rev9|Rev10|\.txt$)/i;
  function scan(d) {
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, ent.name);
      const rel = path.relative(root, full).split(path.sep).join('/');
      if (ent.isDirectory()) scan(full);
      else if (ent.isFile() && re.test(ent.name)) hits.push(rel);
    }
  }
  scan(target);
  return hits;
}

function findEvidenceLogFiles(root) {
  const target = path.join(root, 'docs/evidence');
  if (!fs.existsSync(target)) return [];
  const hits = [];
  function scan(d) {
    for (const ent of fs.readdirSync(d, { withFileTypes: true })) {
      const full = path.join(d, ent.name);
      const rel = path.relative(root, full).split(path.sep).join('/');
      if (ent.isDirectory()) scan(full);
      else if (ent.isFile() && ent.name.toLowerCase().endsWith('.log')) hits.push(rel);
    }
  }
  scan(target);
  return hits;
}

function verifyInventorySection(label, invSection, actualTree, errors) {
  if (!invSection || !Array.isArray(invSection.entries)) {
    errors.push(`archive-inventory.json missing ${label}.entries array`);
    return;
  }
  if (invSection.fileCount !== actualTree.fileCount) {
    errors.push(`archive-inventory.json ${label}.fileCount mismatch: inventory=${invSection.fileCount} actual=${actualTree.fileCount}`);
  }
  if (invSection.treeSha256 !== actualTree.treeSha256) {
    errors.push(`archive-inventory.json ${label}.treeSha256 mismatch: inventory=${invSection.treeSha256} actual=${actualTree.treeSha256}`);
  }
  if (invSection.entries.length !== invSection.fileCount) {
    errors.push(`archive-inventory.json ${label}.entries.length (${invSection.entries.length}) !== fileCount (${invSection.fileCount})`);
  }

  const actualMap = new Map(actualTree.entries.map((e) => [e.path, e]));
  const invSeen = new Set();
  const invLower = new Map();
  let prevPath = null;

  for (const entry of invSection.entries) {
    const p = entry?.path;
    const bad = validateRelPosixPath(p);
    if (bad) {
      errors.push(`archive-inventory.json ${label} unsafe path (${bad}): ${String(p)}`);
      continue;
    }
    if (invSeen.has(p)) {
      errors.push(`archive-inventory.json ${label} duplicate entry: ${p}`);
      continue;
    }
    const lower = p.toLowerCase();
    if (invLower.has(lower) && invLower.get(lower) !== p) {
      errors.push(`archive-inventory.json ${label} case-colliding entries: "${invLower.get(lower)}" vs "${p}"`);
    }
    invLower.set(lower, p);
    invSeen.add(p);

    if (prevPath !== null && Buffer.compare(Buffer.from(prevPath, 'utf8'), Buffer.from(p, 'utf8')) >= 0) {
      errors.push(`archive-inventory.json ${label} not strictly UTF-8 byte-sorted at: "${prevPath}" -> "${p}"`);
    }
    prevPath = p;

    const actual = actualMap.get(p);
    if (!actual) {
      errors.push(`archive-inventory.json ${label} lists file missing on disk: ${p}`);
      continue;
    }
    if (entry.bytes !== actual.bytes) {
      errors.push(`archive-inventory.json ${label} byte-size mismatch for ${p}: inventory=${entry.bytes} actual=${actual.bytes}`);
    }
    if (entry.sha256 !== actual.sha256) {
      errors.push(`archive-inventory.json ${label} sha256 mismatch for ${p}: inventory=${entry.sha256} actual=${actual.sha256}`);
    }
  }

  for (const actual of actualTree.entries) {
    if (!invSeen.has(actual.path)) {
      errors.push(`archive-inventory.json ${label} missing disk file: ${actual.path}`);
    }
  }
}

function checkFileRef(root, label, item, errors, shaKey = 'sha256') {
  const rel = typeof item === 'string' ? item : item?.path;
  if (!rel) {
    errors.push(`Missing path in ${label}`);
    return;
  }
  const bad = validateRelPosixPath(rel);
  if (bad) {
    errors.push(`Unsafe path in ${label} (${bad}): ${rel}`);
    return;
  }
  const full = path.join(root, rel);
  if (!fs.existsSync(full) || !fs.statSync(full).isFile()) {
    errors.push(`Missing ${label}: ${rel}`);
    return;
  }
  const buf = fs.readFileSync(full);
  if (typeof item === 'object' && item !== null) {
    const expectedSha = item[shaKey];
    if (expectedSha && sha(buf) !== expectedSha) {
      errors.push(`SHA mismatch for ${label}: ${rel} (expected=${expectedSha} actual=${sha(buf)})`);
    }
    const expectedBytes = item.bytes ?? item.afterBytes;
    if (typeof expectedBytes === 'number' && buf.length !== expectedBytes) {
      errors.push(`Byte-size mismatch for ${label}: ${rel} (expected=${expectedBytes} actual=${buf.length})`);
    }
  }
}

function parseArgs(argv) {
  let root = process.cwd();
  let skipExternal = false;
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === '--root' && argv[i + 1]) {
      root = path.resolve(argv[++i]);
    } else if (argv[i] === '--skip-external') {
      skipExternal = true;
    }
  }
  return { root, skipExternal };
}

export function runVerification({ root = process.cwd(), skipExternal = false } = {}) {
  const errors = [];
  const registerRel = 'docs/acceptance-register-2026-12-06.json';
  const inventoryRel = 'docs/evidence/rev10_4/archive-inventory.json';
  const externalRel = 'docs/evidence/rev10_4/external-hashes.json';

  const registerPath = path.join(root, registerRel);
  const inventoryPath = path.join(root, inventoryRel);
  const externalPath = path.join(root, externalRel);

  if (!fs.existsSync(registerPath)) errors.push(`Missing register: ${registerRel}`);
  if (!fs.existsSync(inventoryPath)) errors.push(`Missing archive inventory: ${inventoryRel}`);

  if (errors.length > 0) {
    return { status: 'VERIFICATION_FAILED', errorCount: errors.length, errors };
  }

  let register;
  let inventory;
  try {
    register = JSON.parse(fs.readFileSync(registerPath, 'utf8'));
  } catch (e) {
    errors.push(`Invalid JSON in ${registerRel}: ${e.message}`);
  }
  try {
    inventory = JSON.parse(fs.readFileSync(inventoryPath, 'utf8'));
  } catch (e) {
    errors.push(`Invalid JSON in ${inventoryRel}: ${e.message}`);
  }
  if (errors.length > 0) {
    return { status: 'VERIFICATION_FAILED', errorCount: errors.length, errors };
  }

  // 1. Live walked trees + path hygiene + zero .log files under docs/evidence/
  const sourceFiles = walkSorted(root, false, errors);
  const fullFiles = walkSorted(root, true, errors);
  const sourceTree = computeTreeDigest(root, sourceFiles);
  const fullTree = computeTreeDigest(root, fullFiles);

  const strayLogs = findEvidenceLogFiles(root);
  if (strayLogs.length > 0) {
    errors.push(`Disallowed .gitignore-ignored *.log files under docs/evidence/: ${strayLogs.join(', ')}`);
  }

  // 2. Check BOTH current source-digest fields in acceptance register
  if (register.source?.treeFileCount !== sourceTree.fileCount) {
    errors.push(`register.source.treeFileCount mismatch: register=${register.source?.treeFileCount} actual=${sourceTree.fileCount}`);
  }
  if (register.source?.treeSha256 !== sourceTree.treeSha256) {
    errors.push(`register.source.treeSha256 mismatch: register=${register.source?.treeSha256} actual=${sourceTree.treeSha256}`);
  }

  const regSrc = register.treeDigestReconciliation?.candidateSourceTree;
  if (!regSrc) {
    errors.push('Missing register.treeDigestReconciliation.candidateSourceTree');
  } else {
    if (regSrc.fileCount !== sourceTree.fileCount) {
      errors.push(`candidateSourceTree.fileCount mismatch: register=${regSrc.fileCount} actual=${sourceTree.fileCount}`);
    }
    if (regSrc.treeSha256 !== sourceTree.treeSha256) {
      errors.push(`candidateSourceTree.treeSha256 mismatch: register=${regSrc.treeSha256} actual=${sourceTree.treeSha256}`);
    }
  }

  const regFull = register.treeDigestReconciliation?.candidateFullTreeIncludingEvidence;
  if (!regFull) {
    errors.push('Missing register.treeDigestReconciliation.candidateFullTreeIncludingEvidence');
  } else {
    if (regFull.fileCount !== fullTree.fileCount) {
      errors.push(`candidateFullTreeIncludingEvidence.fileCount mismatch: register=${regFull.fileCount} actual=${fullTree.fileCount}`);
    }
    if (regFull.treeSha256 !== fullTree.treeSha256) {
      errors.push(`candidateFullTreeIncludingEvidence.treeSha256 mismatch: register=${regFull.treeSha256} actual=${fullTree.treeSha256}`);
    }
  }

  // 3. Verify EVERY individual entry & exact path-set membership of archive-inventory.json
  verifyInventorySection('sourceTree', inventory.sourceTree, sourceTree, errors);
  verifyInventorySection('fullTreeIncludingEvidence', inventory.fullTreeIncludingEvidence, fullTree, errors);

  // 4. Verify pathPatchManifest (added, modified, deleted, patches)
  const manifest = register.pathPatchManifest || {};
  for (const item of manifest.addedFiles || []) checkFileRef(root, 'added file', item, errors, 'afterSha256');
  for (const item of manifest.modifiedFiles || []) checkFileRef(root, 'modified file', item, errors, 'afterSha256');
  for (const item of manifest.deletedFiles || []) {
    const rel = typeof item === 'string' ? item : item?.path;
    if (rel && fs.existsSync(path.join(root, rel))) errors.push(`Deleted file still exists: ${rel}`);
  }
  for (const item of manifest.patchArtifacts || []) checkFileRef(root, 'patch artifact', item, errors, 'sha256');

  // Also check top-level cleanup/modal patch references
  if (register.cleanupPackage?.revertPatch) {
    checkFileRef(root, 'cleanupPackage.revertPatch', register.cleanupPackage.revertPatch, errors, 'sha256');
  }
  if (register.modalPackage?.forwardPatch) {
    checkFileRef(root, 'modalPackage.forwardPatch', register.modalPackage.forwardPatch, errors, 'sha256');
  }
  if (register.modalPackage?.revertPatch) {
    checkFileRef(root, 'modalPackage.revertPatch', register.modalPackage.revertPatch, errors, 'sha256');
  }
  for (const s of register.modalPackage?.slices || []) {
    if (s.forwardPatch) checkFileRef(root, `modal slice ${s.sliceId} forwardPatch`, s.forwardPatch, errors, 'sha256');
    if (s.revertPatch) checkFileRef(root, `modal slice ${s.sliceId} revertPatch`, s.revertPatch, errors, 'sha256');
  }

  // 5. Verify protected paths (core files + aggregate .github/workflows + supabase)
  const prot = register.protectedPathsZeroChangeReport || {};
  for (const item of prot.coreFiles || []) {
    if (item.exporterStrippedOptional && !fs.existsSync(path.join(root, item.path))) {
      continue;
    }
    checkFileRef(root, 'protected core file', item, errors, 'baselineSha256');
  }
  if (prot.githubWorkflows?.treeSha256) {
    const wf = computeSubdirDigest(root, '.github/workflows');
    if (wf.fileCount !== prot.githubWorkflows.fileCount || wf.treeSha256 !== prot.githubWorkflows.treeSha256) {
      errors.push(`.github/workflows digest mismatch: expected=${prot.githubWorkflows.fileCount}/${prot.githubWorkflows.treeSha256} actual=${wf.fileCount}/${wf.treeSha256}`);
    }
  }
  if (prot.supabaseDirectory?.treeSha256) {
    const sb = computeSubdirDigest(root, 'supabase');
    if (sb.fileCount !== prot.supabaseDirectory.fileCount || sb.treeSha256 !== prot.supabaseDirectory.treeSha256) {
      errors.push(`supabase digest mismatch: expected=${prot.supabaseDirectory.fileCount}/${prot.supabaseDirectory.treeSha256} actual=${sb.fileCount}/${sb.treeSha256}`);
    }
  }

  // 6. Verify all referenced raw log artifacts (must be tracked non-.log files!)
  const rawLogs = register.rawLogArtifacts || [];
  if (rawLogs.length === 0) errors.push('register.rawLogArtifacts is empty');
  for (const log of rawLogs) {
    if (typeof log?.path === 'string' && log.path.toLowerCase().endsWith('.log')) {
      errors.push(`Raw log artifact uses .gitignore-ignored .log extension: ${log.path}`);
    }
    checkFileRef(root, 'raw log artifact', log, errors, 'sha256');
  }

  // 7. Verify all referenced screenshots (baseline, baseline_b, candidate, etc.)
  const shots = register.screenshotsEvidence || {};
  let checkedShots = 0;
  for (const [bucket, list] of Object.entries(shots)) {
    if (!Array.isArray(list)) continue;
    for (const s of list) {
      if (s && typeof s === 'object' && s.path) {
        checkedShots++;
        checkFileRef(root, `screenshot(${bucket})`, s, errors, 'sha256');
      }
    }
  }
  if (checkedShots === 0) errors.push('No screenshot artifacts referenced in register.screenshotsEvidence');

  // 8. Verify zero internal prompt / .txt files in public/ and dist/
  const pubHits = findPromptFiles(root, 'public');
  const distHits = findPromptFiles(root, 'dist');
  if (pubHits.length > 0) errors.push(`Prompt/txt files in public/: ${pubHits.join(', ')}`);
  if (distHits.length > 0) errors.push(`Prompt/txt files in dist/: ${distHits.join(', ')}`);

  // 9. Verify external non-self-referential hash manifest for register & inventory
  let externalManifestVerified = false;
  if (!skipExternal) {
    if (!fs.existsSync(externalPath)) {
      errors.push(`Missing external hash manifest: ${externalRel}`);
    } else {
      try {
        const ext = JSON.parse(fs.readFileSync(externalPath, 'utf8'));
        const filesMap = ext.files || {};
        for (const reqKey of [registerRel, inventoryRel]) {
          if (!filesMap[reqKey]) {
            errors.push(`external-hashes.json missing required entry: ${reqKey}`);
          }
        }
        for (const [rel, meta] of Object.entries(filesMap)) {
          if (rel === externalRel) {
            errors.push('external-hashes.json must never self-reference itself');
            continue;
          }
          checkFileRef(root, 'external-hashes entry', { path: rel, ...meta }, errors, 'sha256');
        }
        if (ext.sourceTreeSha256 && ext.sourceTreeSha256 !== sourceTree.treeSha256) {
          errors.push(`external-hashes.json sourceTreeSha256 mismatch: expected=${ext.sourceTreeSha256} actual=${sourceTree.treeSha256}`);
        }
        if (ext.fullTreeIncludingEvidenceSha256 && ext.fullTreeIncludingEvidenceSha256 !== fullTree.treeSha256) {
          errors.push(`external-hashes.json fullTreeIncludingEvidenceSha256 mismatch: expected=${ext.fullTreeIncludingEvidenceSha256} actual=${fullTree.treeSha256}`);
        }
        externalManifestVerified = errors.length === 0;
      } catch (e) {
        errors.push(`Invalid JSON in ${externalRel}: ${e.message}`);
      }
    }
  }

  return {
    status: errors.length === 0 ? 'VERIFIED_OK' : 'VERIFICATION_FAILED',
    verifierRevision: 'rev10.4-hardened',
    root,
    errorCount: errors.length,
    sourceTreeFileCount: sourceTree.fileCount,
    sourceTreeSha256: sourceTree.treeSha256,
    fullTreeIncludingEvidenceFileCount: fullTree.fileCount,
    fullTreeIncludingEvidenceSha256: fullTree.treeSha256,
    checkedInventoryEntries: {
      sourceTree: sourceTree.entries.length,
      fullTreeIncludingEvidence: fullTree.entries.length,
    },
    checkedRawLogs: rawLogs.length,
    checkedScreenshots: checkedShots,
    checkedPatchArtifacts: (manifest.patchArtifacts || []).length,
    strayEvidenceDotLogFiles: strayLogs.length,
    bunLockPresentOnDisk: fs.existsSync(path.join(root, 'bun.lock')),
    publicPromptFiles: pubHits.length,
    distPromptFiles: distHits.length,
    externalManifestVerified,
    registerSha256: sha(fs.readFileSync(registerPath)),
    inventorySha256: sha(fs.readFileSync(inventoryPath)),
    errors,
  };
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isDirectRun) {
  const opts = parseArgs(process.argv);
  const summary = runVerification(opts);
  console.log(JSON.stringify(summary, null, 2));
  if (summary.errorCount > 0) process.exit(1);
}
