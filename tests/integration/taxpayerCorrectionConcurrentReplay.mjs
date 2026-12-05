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

/** G02 SQL-03: reuse the existing committed disposable fixture from above.
 * Two actual authenticated INSERT transactions contend on the exact request
 * payload. Verify one inquiry and one outbox, then allow a distinct request.
 */
const intakeUid='80000000-0000-4000-8000-000000000001';
const intakeReason='G02 exact concurrent ordinary intake replay';
const beginIntake="BEGIN; SET LOCAL statement_timeout='25s'; SET LOCAL ROLE authenticated; SELECT set_config('request.jwt.claim.sub','"+intakeUid+"',true);";
const intake=(value)=>"INSERT INTO public.taxpay_correction_inquiries(requester_uid,original_reference,target_allocation_id,reason,requested_outcome,change_kind,old_value,new_value) VALUES('"+intakeUid+"','SYN-REF-003','ws3-parent-owner-line','"+intakeReason+"','Verify the exact ordinary correction allocation','CIRCLE','Circle A','"+value+"') RETURNING inquiry_id;";
const countIntake=()=>query("SELECT count(*) FROM public.taxpay_correction_inquiries WHERE requester_uid='"+intakeUid+"' AND reason='"+intakeReason+"'");
const countOutbox=()=>query("SELECT count(*) FROM payment_sync.correction_outbox o JOIN public.taxpay_correction_inquiries q USING(inquiry_id) WHERE q.requester_uid='"+intakeUid+"' AND q.reason='"+intakeReason+"'");
const intakeFirst=session('g02-intake-holder');
let intakeSecond;
try {
 intakeFirst.child.stdin.write(beginIntake+"\n"+intake('Circle D')+"\n\\echo G02_INTAKE_HELD\n");
 await until(()=>intakeFirst.output().includes('G02_INTAKE_HELD'),'first intake never acquired its transaction lock');
 intakeSecond=session('g02-intake-waiter');
 intakeSecond.child.stdin.end(beginIntake+"\n"+intake('Circle D')+"\nCOMMIT;\n");
 await until(()=>query("SELECT EXISTS(SELECT 1 FROM pg_stat_activity WHERE application_name='g02-intake-waiter' AND wait_event_type='Lock' AND cardinality(pg_blocking_pids(pid))>0)")==='t',
   'identical intake did not contend on its actual transaction lock');
 intakeFirst.child.stdin.end("COMMIT;\n");
 const [a,b]=await Promise.all([intakeFirst.done,intakeSecond.done]);
 assert.equal(a.code,0,a.stderr);assert.equal(b.code,0,b.stderr);
 assert.equal(countIntake(),'1','concurrent retry created another ordinary inquiry');
 assert.equal(countOutbox(),'1','concurrent retry created another outbox event');
 query(beginIntake+intake('Circle D')+'COMMIT;');
 assert.equal(countIntake(),'1','sequential retry created a duplicate');
 assert.equal(countOutbox(),'1');
 query(beginIntake+intake('Circle E')+'COMMIT;');
 assert.equal(countIntake(),'2','different proposed value was silently suppressed');
 assert.equal(countOutbox(),'2');
 console.log('G02_AUTH_CONCURRENT_INTAKE_REPLAY_PASS: two authenticated sessions, one inquiry/outbox per exact payload, distinct proposal retained');
} finally {
 intakeFirst.child.kill();
 intakeSecond?.child.kill();
}
