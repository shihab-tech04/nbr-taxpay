import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const repo = 'shihab-tech04/nbr-taxpay';
const shaPattern = /^[0-9a-f]{40}$/;

export function planReadyUpdate({ pr, main, candidate, remoteHead, isAncestor }) {
  if (pr.state !== 'open' || pr.draft || pr.base?.ref !== 'main' ||
      pr.base?.repo?.full_name !== repo || pr.head?.repo?.full_name !== repo ||
      !pr.head?.ref || pr.head.ref === 'main') throw Error('Expected an existing ready same-repository Main PR');
  if (![main, candidate, remoteHead, pr.head.sha].every(s => shaPattern.test(s))) throw Error('Invalid commit identity');
  if (remoteHead !== pr.head.sha) throw Error('PR head changed; refresh before updating');
  if (candidate === remoteHead) return { action: 'noop' };
  if (!isAncestor(remoteHead, candidate)) throw Error('Candidate does not preserve current PR history');
  if (!isAncestor(main, candidate)) throw Error('Candidate must contain current Main, including CI recovery');
  return { action: 'push', ref: `refs/heads/${pr.head.ref}`, candidate };
}

const requiredWorkflows = [
  'TaxPay - build and GitHub Pages',
  'TaxPay Phase 02 - disposable Auth, RLS and draft persistence',
  'Verified pre-release source recovery',
];

// Protect useful exact-head acceptance against replacement by another push.
// This is a client-side guard, not a repository-wide lock or release approval.
export function assertQuietHead({ pr, response }) {
  const runs = response?.workflow_runs;
  if (!Array.isArray(runs) || response.total_count !== runs.length) {
    throw Error('Incomplete workflow snapshot; do not replace the current PR head');
  }
  const exact = runs.filter(r => r.head_sha === pr.head.sha &&
    r.head_branch === pr.head.ref && r.event === 'pull_request');
  const active = exact.filter(r => r.status !== 'completed');
  if (active.length) {
    throw Error('Current PR acceptance is active; batch changes off the PR ref: ' +
      active.map(r => `${r.name} (${r.id}: ${r.status})`).join('; '));
  }
  for (const name of requiredWorkflows) {
    // A missing workflow or draft-only skip is not evidence that acceptance has settled.
    const latest = exact.filter(r => r.name === name).sort((a, b) => b.id - a.id)[0];
    if (!latest || latest.status !== 'completed' || !latest.conclusion || latest.conclusion === 'skipped') {
      throw Error('Current PR acceptance not yet settled: ' + name);
    }
  }
}

export function updateReadyPr({ number, apply = false, run }) {
  if (!/^\d+$/.test(String(number)) || Number(number) < 1) throw Error('Use an existing PR number');
  const git = (...args) => run('git', args).trim();
  const readPr = () => JSON.parse(run('gh', ['api', `repos/${repo}/pulls/${number}`]));
  const remote = git('remote', 'get-url', '--push', 'origin');
  if (!['https://github.com/' + repo, 'https://github.com/' + repo + '.git', 'git@github.com:' + repo + '.git', 'ssh://git@github.com/' + repo + '.git'].includes(remote)) throw Error('Unexpected origin push URL');
  if (git('status', '--porcelain')) throw Error('Commit or stash local changes first');
  const candidate = git('rev-parse', 'HEAD');
  const snapshot = () => {
    const pr = readPr();
    const main = git('ls-remote', '--exit-code', 'origin', 'refs/heads/main').split(/\s+/)[0];
    const remoteHead = git('ls-remote', '--exit-code', 'origin', `refs/heads/${pr.head.ref}`).split(/\s+/)[0];
    const isAncestor = (a, b) => { try { git('merge-base', '--is-ancestor', a, b); return true; } catch { return false; } };
    const plan = planReadyUpdate({pr, main, remoteHead, candidate, isAncestor});
    if (plan.action === 'push') {
      const response = JSON.parse(run('gh', ['api', `repos/${repo}/actions/runs?event=pull_request&head_sha=${remoteHead}&per_page=100`]));
      assertQuietHead({pr, response});
    }
    return { pr, main, remoteHead, plan };
  };
  const first = snapshot();
  if (!apply || first.plan.action === 'noop') return first.plan;
  const last = snapshot();
  if (last.main !== first.main || last.remoteHead !== first.remoteHead || last.plan.action !== 'push' || last.plan.ref !== first.plan.ref) throw Error('Main or PR changed; do not push');
  git('push', 'origin', `${candidate}:${first.plan.ref}`);
  return first.plan;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [number, flag, ...rest] = process.argv.slice(2);
    if (!number || rest.length || (flag && flag !== '--apply')) throw Error('Usage: node scripts/ci/ready-pr-update.mjs PR_NUMBER [--apply]');
    const result = updateReadyPr({ number, apply: flag === '--apply', run: (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) });
    console.log(JSON.stringify(result));
  } catch (error) { console.error(error.message); process.exitCode = 1; }
}
