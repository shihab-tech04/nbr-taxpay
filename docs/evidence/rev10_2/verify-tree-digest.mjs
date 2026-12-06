#!/usr/bin/env node
/**
 * Standalone deterministic UTF-8 byte-sorted tree digest & acceptance register verifier
 * for Sohojkor Taxpayer V1 (Revision 10.2 — 6 December 2026).
 *
 * Digest formula (exact Rev10.2 contract):
 *   SHA-256 over concatenated UTF-8 records: `<relPosixPath>\0<64-char-hex-sha256>\n`
 *   sorted strictly in UTF-8 byte order via `Buffer.compare(Buffer.from(a,'utf8'), Buffer.from(b,'utf8'))`.
 *
 * Usage:
 *   node docs/evidence/rev10_2/verify-tree-digest.mjs
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const fileSha = (rel) => sha(fs.readFileSync(path.join(root, rel)));

export const EXCLUDE_DIRS = new Set([
  'node_modules',
  'dist',
  '.playwright-cli',
  'test-results',
  'playwright-report',
  '.git',
  '.aistudio',
]);

export const EXCLUDE_FILES = new Set([
  '.env',
  'docs/acceptance-register-2026-12-06.json',
  'docs/evidence/rev10_2/archive-inventory.json',
]);

export function walkSorted(includeEvidence = false) {
  const out = [];
  function walk(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      const rel = path.relative(root, full).split(path.sep).join('/');
      if (ent.isDirectory()) {
        if (EXCLUDE_DIRS.has(ent.name)) continue;
        if (!includeEvidence && rel === 'docs/evidence/rev10_2') continue;
        walk(full);
      } else if (ent.isFile()) {
        if (EXCLUDE_FILES.has(rel)) continue;
        out.push(rel);
      }
    }
  }
  walk(root);
  out.sort((a, b) => Buffer.compare(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8')));
  return out;
}

export function computeTreeDigest(files) {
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

function findPromptFiles(dirRel) {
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

function main() {
  const registerPath = path.join(root, 'docs/acceptance-register-2026-12-06.json');
  const inventoryPath = path.join(root, 'docs/evidence/rev10_2/archive-inventory.json');
  const errors = [];

  const register = JSON.parse(fs.readFileSync(registerPath, 'utf8'));
  const inventory = JSON.parse(fs.readFileSync(inventoryPath, 'utf8'));

  const sourceTree = computeTreeDigest(walkSorted(false));
  const fullTree = computeTreeDigest(walkSorted(true));

  const regSrc = register.treeDigestReconciliation?.candidateSourceTree;
  if (!regSrc) {
    errors.push('Missing register.treeDigestReconciliation.candidateSourceTree');
  } else {
    if (regSrc.fileCount !== sourceTree.fileCount) {
      errors.push(`Source fileCount mismatch: register=${regSrc.fileCount} actual=${sourceTree.fileCount}`);
    }
    if (regSrc.treeSha256 !== sourceTree.treeSha256) {
      errors.push(`Source treeSha256 mismatch: register=${regSrc.treeSha256} actual=${sourceTree.treeSha256}`);
    }
  }

  if (inventory.sourceTree.fileCount !== sourceTree.fileCount || inventory.sourceTree.treeSha256 !== sourceTree.treeSha256) {
    errors.push(`archive-inventory.json sourceTree mismatch`);
  }
  if (inventory.fullTreeIncludingEvidence.fileCount !== fullTree.fileCount || inventory.fullTreeIncludingEvidence.treeSha256 !== fullTree.treeSha256) {
    errors.push(`archive-inventory.json fullTreeIncludingEvidence mismatch`);
  }

  // Verify every listed changed/added/protected file hash in register
  const manifest = register.pathPatchManifest || {};
  for (const item of manifest.addedFiles || []) {
    if (!fs.existsSync(path.join(root, item.path))) errors.push(`Missing added file: ${item.path}`);
    else if (fileSha(item.path) !== item.afterSha256) errors.push(`SHA mismatch for added file: ${item.path}`);
  }
  for (const item of manifest.modifiedFiles || []) {
    if (!fs.existsSync(path.join(root, item.path))) errors.push(`Missing modified file: ${item.path}`);
    else if (fileSha(item.path) !== item.afterSha256) errors.push(`SHA mismatch for modified file: ${item.path}`);
  }
  for (const item of manifest.deletedFiles || []) {
    if (fs.existsSync(path.join(root, item.path))) errors.push(`Deleted file still exists: ${item.path}`);
  }
  for (const item of register.protectedPathsZeroChangeReport?.coreFiles || []) {
    if (!fs.existsSync(path.join(root, item.path))) errors.push(`Missing protected file: ${item.path}`);
    else if (fileSha(item.path) !== item.baselineSha256) errors.push(`Protected file mutated: ${item.path}`);
  }

  // Verify zero internal prompt files in public/ or dist/
  const pubHits = findPromptFiles('public');
  const distHits = findPromptFiles('dist');
  if (pubHits.length > 0) errors.push(`Prompt/txt files in public/: ${pubHits.join(', ')}`);
  if (distHits.length > 0) errors.push(`Prompt/txt files in dist/: ${distHits.join(', ')}`);

  // Verify all raw log artifacts exist
  for (const log of register.rawLogArtifacts || []) {
    if (!fs.existsSync(path.join(root, log.path))) errors.push(`Missing raw log: ${log.path}`);
    else if (fileSha(log.path) !== log.sha256) errors.push(`SHA mismatch for raw log: ${log.path}`);
  }

  const summary = {
    status: errors.length === 0 ? 'VERIFIED_OK' : 'VERIFICATION_FAILED',
    errorCount: errors.length,
    sourceTreeFileCount: sourceTree.fileCount,
    sourceTreeSha256: sourceTree.treeSha256,
    fullTreeIncludingEvidenceFileCount: fullTree.fileCount,
    fullTreeIncludingEvidenceSha256: fullTree.treeSha256,
    publicPromptFiles: pubHits.length,
    distPromptFiles: distHits.length,
    registerSha256: fileSha('docs/acceptance-register-2026-12-06.json'),
    errors,
  };
  console.log(JSON.stringify(summary, null, 2));
  if (errors.length > 0) process.exit(1);
}

main();
