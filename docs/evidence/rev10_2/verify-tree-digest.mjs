#!/usr/bin/env node
/**
 * Compatibility entrypoint delegating to the hardened Rev10.4 verifier
 * at docs/evidence/rev10_4/verify-tree-digest.mjs so either documented command
 * validates the exact cumulative archive and exits 0 when untampered.
 */
import path from 'node:path';
import { runVerification } from '../rev10_4/verify-tree-digest.mjs';

export {
  EXCLUDE_DIRS,
  EXCLUDE_FILES,
  EVIDENCE_ROOTS,
  validateRelPosixPath,
  walkSorted,
  computeTreeDigest,
  computeSubdirDigest,
  runVerification,
} from '../rev10_4/verify-tree-digest.mjs';

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);

if (isDirectRun) {
  let root = process.cwd();
  let skipExternal = false;
  for (let i = 2; i < process.argv.length; i++) {
    if (process.argv[i] === '--root' && process.argv[i + 1]) {
      root = path.resolve(process.argv[++i]);
    } else if (process.argv[i] === '--skip-external') {
      skipExternal = true;
    }
  }
  const summary = runVerification({ root, skipExternal });
  console.log(JSON.stringify(summary, null, 2));
  if (summary.errorCount > 0) process.exit(1);
}
