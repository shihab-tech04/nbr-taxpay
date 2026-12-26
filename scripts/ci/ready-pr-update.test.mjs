import test from 'node:test';
import assert from 'node:assert/strict';
import { planReadyUpdate, updateReadyPr, assertQuietHead } from './ready-pr-update.mjs';
const repo = 'shihab-tech04/nbr-taxpay';
const main = 'a'.repeat(40), head = 'b'.repeat(40), candidate = 'c'.repeat(40);
const pr = { state: 'open', draft: false, base: { ref: 'main', repo: { full_name: repo } }, head: { ref: 'fix/one', sha: head, repo: { full_name: repo } } };
const input = { pr, main, candidate, remoteHead: head, isAncestor: () => true };
test('ready branch update preserves history and targets one exact ref', () => assert.deepEqual(planReadyUpdate(input), {action:'push', ref:'refs/heads/fix/one', candidate}));
test('unchanged head emits no update', () => assert.deepEqual(planReadyUpdate({...input,candidate:head}), {action:'noop'}));
test('draft, wrong repository, Main head, stale remote, and missing ancestry fail closed', () => {
  for (const overrides of [{pr:{...pr,draft:true}}, {pr:{...pr,head:{...pr.head,repo:{full_name:'other/repo'}}}}, {pr:{...pr,head:{...pr.head,ref:'main'}}}, {remoteHead:main}, {isAncestor:()=>false}, {isAncestor:a=>a===head}]) assert.throws(()=>planReadyUpdate({...input,...overrides}));
});
const workflowNames = ['TaxPay - build and GitHub Pages', 'TaxPay Phase 02 - disposable Auth, RLS and draft persistence', 'Verified pre-release source recovery'];
const settled = workflowNames.map((name, i) => ({id: i+1, name, head_sha: head, head_branch: pr.head.ref, event: 'pull_request', status: 'completed', conclusion: 'success'}));
const response = (workflow_runs = settled) => ({total_count: workflow_runs.length, workflow_runs});
function mock({ unchanged = false, race = false, runs = () => response() } = {}) {
  const calls = []; let reads = 0;
  const run = (cmd,args) => {
    calls.push([cmd,...args]);
    if (cmd === 'gh') { if (args[1].includes('/actions/runs?')) return JSON.stringify(runs(reads)); reads++; return JSON.stringify(pr); }
    if (args[0] === 'remote') return `https://github.com/${repo}.git`;
    if (args[0] === 'status') return '';
    if (args[0] === 'rev-parse') return unchanged ? head : candidate;
    if (args[0] === 'ls-remote') return args.at(-1).endsWith('/main') ? (race && reads>1 ? candidate : main) : head;
    if (args[0] === 'merge-base' || args[0] === 'push') return '';
    throw Error('Unexpected command');
  }; return {run,calls};
}
test('dry-run and unchanged candidate never push or mutate PR status', () => {
  for (const unchanged of [false,true]) { const m=mock({unchanged}); updateReadyPr({number:1065,apply:unchanged,run:m.run}); assert.ok(!m.calls.some(c=>c[1]==='push')); assert.ok(m.calls.filter(c=>c[0]==='gh').every(c=>c[1]==='api')); }
});
test('apply uses exactly one non-force push and no status mutation', () => {const m=mock(); updateReadyPr({number:1065,apply:true,run:m.run}); assert.deepEqual(m.calls.filter(c=>c[1]==='push'),[['git','push','origin',`${candidate}:refs/heads/fix/one`]]); assert.ok(m.calls.filter(c=>c[0]==='gh').every(c=>c[1]==='api'));});
test('concurrent Main change prevents push', () => {const m=mock({race:true}); assert.throws(()=>updateReadyPr({number:1065,apply:true,run:m.run})); assert.ok(!m.calls.some(c=>c[1]==='push'));});

test('all active exact-head statuses prevent a replacement push', () => {
  for (const status of ['queued', 'pending', 'in_progress', 'waiting', 'requested']) {
    const m = mock({runs: () => response([...settled, {...settled[0], id: 4, status, conclusion: null}])});
    assert.throws(() => updateReadyPr({number:1164, apply:true, run:m.run}), /acceptance is active/);
    assert.ok(!m.calls.some(c=>c[1]==='push'));
  }
});
test('workflow registration gaps, draft-only skips and partial API pages fail closed', () => {
  for (const bad of [response([]), response(settled.slice(1)), response(settled.map(r=>({...r, conclusion:'skipped'}))), {...response(), total_count:101}, {}]) {
    assert.throws(() => assertQuietHead({pr, response:bad}));
  }
});
test('other PR heads and branches do not block independent development', () => {
  const unrelated = [{...settled[0], id:4, head_sha:candidate, status:'in_progress'}, {...settled[0], id:5, head_branch:'fix/other', status:'queued'}, {...settled[0], id:6, event:'push', status:'queued'}];
  assert.doesNotThrow(() => assertQuietHead({pr, response:response([...settled, ...unrelated])}));
});
test('settled failures allow a corrected batch, without certifying release', () => {
  const m = mock({runs: () => response(settled.map(r => ({...r, conclusion:'failure'})))});
  assert.equal(updateReadyPr({number:1164,apply:true,run:m.run}).action,'push');
  assert.equal(m.calls.filter(c=>c[1]==='push').length,1);
});
test('newly active run between plan and apply stops the push', () => {
  const m = mock({runs: reads => response(reads > 1 ? [...settled, {...settled[0], id:4, status:'queued', conclusion:null}] : settled)});
  assert.throws(()=>updateReadyPr({number:1164,apply:true,run:m.run}), /acceptance is active/);
  assert.ok(!m.calls.some(c=>c[1]==='push'));
});
test('unchanged head remains a no-op even while CI runs', () => {
  const m=mock({unchanged:true,runs:()=>{throw Error('No workflow read needed for noop');}});
  assert.deepEqual(updateReadyPr({number:1164,apply:true,run:m.run}),{action:'noop'});
});
