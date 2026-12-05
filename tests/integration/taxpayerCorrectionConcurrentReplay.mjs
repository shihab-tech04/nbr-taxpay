// G02: real concurrent delivery against the standalone disposable source.
// A holder locks the inquiry before a second session attempts the same RPC;
// wait for PostgreSQL to report the actual blocked session before committing.
// No hosted endpoint, financial mutation, or mocked database is permitted.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';

const env = process.env;
assert.equal(env.G02_DISPOSABLE_SQL, '1');
assert.equal(env.PGHOST, '127.0.0.1');
assert.equal(env.PGDATABASE, 'postgres');
assert.equal(env.PGUSER, 'postgres');
assert.match(env.PGPORT || '', /^\d{1,5}$/);
const args = ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1'];
const query = (sql) => execFileSync('psql', [...args, '-c', sql], {
  env, encoding: 'utf8', timeout: 10000,
}).trim();
const setup = execFileSync('psql', [...args, '-v', 'g02_replay_fixture=1',
  '-f', 'tests/integration/taxpayerSuperAdminDirectAcceptance.sql'], {
  env, encoding: 'utf8', timeout: 30000,
});
const match = setup.match(/G02_REPLAY_INQUIRY=([0-9a-f-]{36})/);
assert.ok(match, 'disposable owner-verified fixture missing');
const inquiry = match[1];
const command = {
  schemaVersion: '1.0.0', commandType: 'CORRECTION_REVIEW', origin: 'OFFICE_SQL',
  messageId: '90000000-0000-4000-8000-000000000063', requestId: inquiry,
  officerUid: 'a05f8fc6-a134-4a43-9b94-54881d858783', officerRole: 'SUPER_ADMIN',
  action: 'APPROVE', idempotencyKey: '90000000-0000-4000-8000-000000000063',
  reason: 'Verify concurrent disposable correction replay', expectedReviewState: 'PENDING_OFFICER',
  occurredAt: '2026-12-05T00:00:00Z',
};
const call = "SELECT public.taxpay_correction_record_office_decision('" + JSON.stringify(command) + "'::jsonb);";
function session(name) {
  const child = spawn('psql', args, { env: {...env, PGAPPNAME: name}, stdio: ['pipe', 'pipe', 'pipe'] });
  let stdout = '', stderr = '';
  child.stdout.on('data', d => { stdout += d; });
  child.stderr.on('data', d => { stderr += d; });
  const done = new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', code => resolve({code, stdout, stderr}));
  });
  return { child, done, output: () => stdout };
}
async function until(predicate, label) {
  for (let i = 0; i < 80; i++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  throw new Error(label);
}
function result(output) {
  const line = output.split(/\r?\n/).find(x => x.trim().startsWith('{'));
  assert.ok(line, 'decision JSON missing: ' + output);
  return JSON.parse(line);
}

const first = session('g02-correction-holder');
let second;
try {
  first.child.stdin.write("BEGIN; SET LOCAL statement_timeout='25s'; SELECT inquiry_id FROM public.taxpay_correction_inquiries WHERE inquiry_id='" + inquiry + "'::uuid FOR UPDATE;\n\\echo G02_LOCKED\n");
  await until(() => first.output().includes('G02_LOCKED'), 'holder never acquired lock');
  second = session('g02-correction-waiter');
  second.child.stdin.end("SET statement_timeout='25s'; SET ROLE service_role;\n" + call + "\n");
  await until(() => query("SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE application_name='g02-correction-waiter' AND wait_event_type='Lock' AND cardinality(pg_blocking_pids(pid))>0)") === 't',
    'retry did not block on the real inquiry lock');
  first.child.stdin.end("SET LOCAL ROLE service_role;\n" + call + "\nCOMMIT;\n");
  const [a, b] = await Promise.all([first.done, second.done]);
  assert.equal(a.code, 0, a.stderr);
  assert.equal(b.code, 0, b.stderr);
  const original = result(a.stdout), replay = result(b.stdout);
  assert.equal(original.duplicate, false);
  assert.equal(replay.duplicate, true);
  assert.equal(original.reviewState, 'APPROVED');
  assert.equal(replay.reviewState, 'APPROVED');
  assert.equal(original.messageId, replay.messageId);
  assert.equal(query("SELECT count(*) FROM public.taxpay_correction_review_decisions WHERE inquiry_id='" + inquiry + "'::uuid"), '1');
  assert.equal(query("SELECT office_review_revision FROM public.taxpay_correction_inquiries WHERE inquiry_id='" + inquiry + "'::uuid"), '2');
  assert.equal(query("SELECT count(*) FROM public.taxpay_in_app_notifications WHERE correction_inquiry_id='" + inquiry + "'::uuid AND message_code='CORRECTION_APPROVED'"), '1');
  console.log('G02_AUTH_CONCURRENT_DECISION_REPLAY_PASS: two sessions, one decision, one revision, one notice');
} finally {
  first.child.kill();
  second?.child.kill();
}
