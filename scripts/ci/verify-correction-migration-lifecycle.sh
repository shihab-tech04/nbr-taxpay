#!/usr/bin/env bash
# SQL-27: compare a real clean install with the exact supported predecessor.
# Only isolated loopback Supabase projects; no hosted credentials or writes.
set -euo pipefail
[[ "$GITHUB_ACTIONS" == true && "$GITHUB_REPOSITORY" == shihab-tech04/nbr-taxpay ]]
root="$(git rev-parse --show-toplevel)"
cd "$root"
head="$(git rev-parse HEAD)"
predecessor=ba8bf50bc65303befb389d4e09110494575d5eb1
port="$(python3 -c 'import tomllib; print(tomllib.load(open("supabase/config.toml","rb"))["db"]["port"])')"
[[ "$port" =~ ^[0-9]+$ && "$port" != 54322 ]]
test ! -e supabase/.temp/project-ref
export PGHOST=127.0.0.1 PGPORT="$port" PGDATABASE=postgres PGUSER=postgres PGPASSWORD=postgres
unset PGURL DATABASE_URL SUPABASE_DB_URL
work="$(mktemp -d "$RUNNER_TEMP/g02-lifecycle.XXXXXXXX")"
upgrade="$work/upgrade"
cleanup() {
  if [[ -d "$upgrade/supabase" ]]; then
    (cd "$upgrade" && supabase stop --no-backup) >/dev/null 2>&1 || true
  fi
  git -C "$root" worktree remove --force "$upgrade" >/dev/null 2>&1 || true
  rm -rf "$work"
}
trap cleanup EXIT
git fetch --no-tags --depth=1 origin "$predecessor"
git cat-file -e "$predecessor^{commit}"
# Require actual predecessor migrations to be unchanged; candidate must be
# an ordered forward-only extension, not an edited migration history.
git diff --name-status "$predecessor" "$head" -- supabase/migrations/ > "$work/delta"
test -s "$work/delta"
awk -F '\t' '$1!="A" {exit 1}' "$work/delta"
cut -f2 "$work/delta" > "$work/new-migrations"
inventory() {
  find supabase/migrations -maxdepth 1 -name '*.sql' -printf '%f\n' | sed 's/_.*//' | sort > "$work/expected"
  psql -X -v ON_ERROR_STOP=1 -Atqc 'SELECT version FROM supabase_migrations.schema_migrations ORDER BY version' > "$work/installed"
  cmp "$work/expected" "$work/installed"
}
catalog() {
  psql -X -v ON_ERROR_STOP=1 -At <<'SQL'
SELECT jsonb_build_array(n.nspname,p.proname,pg_get_function_identity_arguments(p.oid),
 pg_get_userbyid(p.proowner),p.proacl::text,
 CASE WHEN p.oid='public.taxpay_demo_story1_history_page(text,text,timestamptz,uuid,integer)'::regprocedure
      THEN regexp_replace(pg_get_functiondef(p.oid),
        '(order by p[.]created_at desc,p[.]id desc[)])\\n\\n(    from [(])', E'\\\\1\\n\\\\2')
      ELSE pg_get_functiondef(p.oid) END)::text
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE (n.nspname,p.proname) IN (
 ('public','taxpay_demo_correction_notice_set_read'),
 ('public','taxpay_correction_record_office_decision'),
 ('public','taxpay_correction_receive_office_initiation'),
 ('public','taxpay_demo_correction_office_initiation'),
 ('public','taxpay_demo_correction_office_decision'),
 ('public','taxpay_claim_office_initiated_corrections'),
 ('public','taxpay_correction_my_history'),
 ('payment_sync','authenticated_correction_projection'),
 ('payment_sync','authenticated_typed_office_projection'),
 ('public','taxpay_enqueue_correction_submission'),
 ('taxpay_guest_private','recipient_certificate_projection'),
 ('taxpay_guest_private','g04_correction_attributions'),
 ('public','taxpay_my_story1_payments'),
 ('public','taxpay_my_story1_payment_by_reference'),
 ('public','taxpay_demo_story1_reference_payment'),
 ('public','taxpay_demo_story1_session_payment'),
 ('public','taxpay_demo_story1_history_page'))
ORDER BY n.nspname,p.proname,pg_get_function_identity_arguments(p.oid);
SELECT jsonb_build_array(c.conname,pg_get_constraintdef(c.oid))::text
FROM pg_constraint c WHERE c.conrelid='public.taxpay_correction_inquiries'::regclass
ORDER BY c.conname;
SELECT jsonb_build_array(column_name,data_type,is_nullable,column_default)::text
FROM information_schema.columns WHERE table_schema='public' AND table_name='taxpay_correction_inquiries'
ORDER BY ordinal_position;
SELECT jsonb_build_array(policyname,roles,cmd,qual,with_check)::text
FROM pg_policies WHERE schemaname='public' AND tablename='taxpay_correction_inquiries'
ORDER BY policyname;
SELECT jsonb_build_array(grantee,column_name,privilege_type)::text
FROM information_schema.column_privileges WHERE table_schema='public' AND table_name='taxpay_correction_inquiries'
ORDER BY grantee,column_name,privilege_type;
SQL
}
fingerprint() {
  psql -X -v ON_ERROR_STOP=1 -At <<'SQL'
SELECT jsonb_build_array('story_payments',count(*),md5(coalesce(string_agg(to_jsonb(p)::text,'|' ORDER BY id),''))) FROM demo_payment.story_payments p
UNION ALL
SELECT jsonb_build_array('sim_payment_transactions',count(*),md5(coalesce(string_agg(to_jsonb(p)::text,'|' ORDER BY to_jsonb(p)::text),''))) FROM public.sim_payment_transactions p
UNION ALL
SELECT jsonb_build_array('sim_payment_allocations',count(*),md5(coalesce(string_agg(to_jsonb(p)::text,'|' ORDER BY to_jsonb(p)::text),''))) FROM public.sim_payment_allocations p
UNION ALL
SELECT jsonb_build_array('inquiries',count(*),md5(coalesce(string_agg((to_jsonb(p)-'applied_correction'-'office_typed_correction')::text,'|' ORDER BY inquiry_id),''))) FROM public.taxpay_correction_inquiries p
UNION ALL
SELECT jsonb_build_array('decisions',count(*),md5(coalesce(string_agg(to_jsonb(p)::text,'|' ORDER BY message_id),''))) FROM public.taxpay_correction_review_decisions p
UNION ALL
SELECT jsonb_build_array('notice_reads',count(*),md5(coalesce(string_agg(to_jsonb(p)::text,'|' ORDER BY to_jsonb(p)::text),''))) FROM taxpay_guest_private.story_correction_notice_reads p;
SQL
}
inventory
catalog > "$work/clean.catalog"
clean_cluster="$(psql -X -Atqc 'SELECT system_identifier FROM pg_control_system()')"
git worktree add --detach "$upgrade" "$predecessor"
cd "$upgrade"
export G02_ROOT="$root"
# Use the candidate's existing isolation helper with an independent suffix.
python3 -c 'from pathlib import Path; import os,runpy; runpy.run_path(os.environ["G02_ROOT"]+"/scripts/ci/isolate-local-supabase.py")["prepare"](Path("supabase/config.toml"),os.environ["GITHUB_RUN_ID"],os.environ["GITHUB_RUN_ATTEMPT"]+"27")' 
test ! -e supabase/.temp/project-ref
supabase start -x studio,imgproxy,realtime,storage-api,edge-runtime,logflare,vector,supavisor,postgres-meta
export PGPORT="$(python3 -c 'import tomllib; print(tomllib.load(open("supabase/config.toml","rb"))["db"]["port"])')"
[[ "$PGPORT" =~ ^[0-9]+$ && "$PGPORT" != "$port" && "$PGPORT" != 54322 ]]
test "$clean_cluster" != "$(psql -X -Atqc 'SELECT system_identifier FROM pg_control_system()')"
inventory
# The exact previous release must exercise its own rollback-only acceptance
# before upgrade. A separate committed synthetic inquiry/payment fixture
# from its existing concurrency harness proves nonempty persistence.
psql -X -v ON_ERROR_STOP=1 -f tests/integration/taxpayerSuperAdminDirectAcceptance.sql
psql -X -v ON_ERROR_STOP=1 -v g02_replay_fixture=1 -f tests/integration/taxpayerSuperAdminDirectAcceptance.sql
test "$(psql -X -Atqc 'SELECT count(*)>0 FROM public.taxpay_correction_inquiries')" = t
fingerprint > "$work/before.data"
while IFS= read -r path; do
  test -f "$root/$path"
  case "$path" in
    */20261205130000_taxpay_correction_attribution_read_model.sql|*/20261205132500_taxpay_correction_assessment_year_consistency.sql)
      continue
      ;;
  esac
  cp "$root/$path" "$path"
done < "$work/new-migrations"
supabase migration up --help >/dev/null
# Apply all prerequisites first, leaving SQL-26 and its following migration
# unapplied so the exact fail-closed compatibility cases can run in isolation.
supabase migration up --local
inventory
cp "$root/supabase/migrations/20261205130000_taxpay_correction_attribution_read_model.sql" supabase/migrations/
cp "$root/supabase/migrations/20261205132500_taxpay_correction_assessment_year_consistency.sql" supabase/migrations/

g04_history_sig='public.taxpay_demo_story1_history_page(text,text,timestamptz,uuid,integer)'
g04_history_original="$work/g04-history-original.sql"
psql -X -v ON_ERROR_STOP=1 -Atqc "SELECT pg_get_functiondef('$g04_history_sig'::regprocedure)||';'" > "$g04_history_original"
test -s "$g04_history_original"
make_g04_history_fixture() {
  local fixture_mode="$1"
  psql -X -v ON_ERROR_STOP=1 -v fixture_mode="$fixture_mode" <<'SQL'
SELECT set_config('taxpay.g04_attribution_fixture_mode', :'fixture_mode', false);
DO $fixture$
DECLARE
  v_mode text := current_setting('taxpay.g04_attribution_fixture_mode');
  v_definition text;
  v_anchor text := ') order by p.created_at desc,p.id desc)'||chr(10)||'    from (';
  v_replacement text;
BEGIN
  SELECT pg_get_functiondef('public.taxpay_demo_story1_history_page(text,text,timestamptz,uuid,integer)'::regprocedure)
    INTO v_definition;
  IF (length(v_definition)-length(replace(v_definition,v_anchor,'')))/length(v_anchor) <> 1 THEN
    RAISE EXCEPTION 'SQL26 fixture requires exactly one standard predecessor anchor';
  END IF;
  IF v_mode = 'variant' THEN
    v_replacement := ') order by p.created_at desc,p.id desc)'||chr(10)||chr(10)||'    from (';
    v_definition := replace(v_definition,v_anchor,v_replacement);
  ELSIF v_mode = 'unknown' THEN
    v_replacement := ') order by p.created_at desc,p.id desc)'||chr(10)||chr(10)||chr(10)||'    from (';
    v_definition := replace(v_definition,v_anchor,v_replacement);
  ELSIF v_mode = 'ambiguous' THEN
    v_definition := rtrim(v_definition);
    IF right(v_definition,length('$function
catalog > "$work/upgraded.catalog"
cmp "$work/clean.catalog" "$work/upgraded.catalog"
fingerprint > "$work/after.data"
cmp "$work/before.data" "$work/after.data"
# The forward migration may add columns, but must never invent a historic applied change.
test "$(psql -X -Atqc 'SELECT count(*) FROM public.taxpay_correction_inquiries WHERE applied_correction IS NOT NULL OR office_typed_correction IS NOT NULL')" = 0
test "$(psql -X -Atqc 'SELECT count(*) FROM payment_sync.office_initiated_correction_inbox WHERE typed_command IS NOT NULL OR validated_projection IS NOT NULL')" = 0
# Replaying migration up must be a no-op, preserving exact installed state.
supabase migration up --local
inventory
catalog > "$work/replayed.catalog"
cmp "$work/upgraded.catalog" "$work/replayed.catalog"
fingerprint > "$work/replayed.data"
cmp "$work/after.data" "$work/replayed.data"
echo "SQL27_PREDECESSOR_UPGRADE_REPLAY_PASS predecessor=$predecessor tested_tree=$head"
)) IS DISTINCT FROM '$function
catalog > "$work/upgraded.catalog"
cmp "$work/clean.catalog" "$work/upgraded.catalog"
fingerprint > "$work/after.data"
cmp "$work/before.data" "$work/after.data"
# The forward migration may add columns, but must never invent a historic applied change.
test "$(psql -X -Atqc 'SELECT count(*) FROM public.taxpay_correction_inquiries WHERE applied_correction IS NOT NULL OR office_typed_correction IS NOT NULL')" = 0
test "$(psql -X -Atqc 'SELECT count(*) FROM payment_sync.office_initiated_correction_inbox WHERE typed_command IS NOT NULL OR validated_projection IS NOT NULL')" = 0
# Replaying migration up must be a no-op, preserving exact installed state.
supabase migration up --local
inventory
catalog > "$work/replayed.catalog"
cmp "$work/upgraded.catalog" "$work/replayed.catalog"
fingerprint > "$work/replayed.data"
cmp "$work/after.data" "$work/replayed.data"
echo "SQL27_PREDECESSOR_UPGRADE_REPLAY_PASS predecessor=$predecessor tested_tree=$head"
 THEN
      RAISE EXCEPTION 'SQL26 fixture could not find function delimiter';
    END IF;
    v_definition := left(v_definition,length(v_definition)-length('$function
catalog > "$work/upgraded.catalog"
cmp "$work/clean.catalog" "$work/upgraded.catalog"
fingerprint > "$work/after.data"
cmp "$work/before.data" "$work/after.data"
# The forward migration may add columns, but must never invent a historic applied change.
test "$(psql -X -Atqc 'SELECT count(*) FROM public.taxpay_correction_inquiries WHERE applied_correction IS NOT NULL OR office_typed_correction IS NOT NULL')" = 0
test "$(psql -X -Atqc 'SELECT count(*) FROM payment_sync.office_initiated_correction_inbox WHERE typed_command IS NOT NULL OR validated_projection IS NOT NULL')" = 0
# Replaying migration up must be a no-op, preserving exact installed state.
supabase migration up --local
inventory
catalog > "$work/replayed.catalog"
cmp "$work/upgraded.catalog" "$work/replayed.catalog"
fingerprint > "$work/replayed.data"
cmp "$work/after.data" "$work/replayed.data"
echo "SQL27_PREDECESSOR_UPGRADE_REPLAY_PASS predecessor=$predecessor tested_tree=$head"
))
      || E'\n/* SQL26 ambiguous-anchor fixture\n' || v_anchor || E'\n*/\n$function
catalog > "$work/upgraded.catalog"
cmp "$work/clean.catalog" "$work/upgraded.catalog"
fingerprint > "$work/after.data"
cmp "$work/before.data" "$work/after.data"
# The forward migration may add columns, but must never invent a historic applied change.
test "$(psql -X -Atqc 'SELECT count(*) FROM public.taxpay_correction_inquiries WHERE applied_correction IS NOT NULL OR office_typed_correction IS NOT NULL')" = 0
test "$(psql -X -Atqc 'SELECT count(*) FROM payment_sync.office_initiated_correction_inbox WHERE typed_command IS NOT NULL OR validated_projection IS NOT NULL')" = 0
# Replaying migration up must be a no-op, preserving exact installed state.
supabase migration up --local
inventory
catalog > "$work/replayed.catalog"
cmp "$work/upgraded.catalog" "$work/replayed.catalog"
fingerprint > "$work/replayed.data"
cmp "$work/after.data" "$work/replayed.data"
echo "SQL27_PREDECESSOR_UPGRADE_REPLAY_PASS predecessor=$predecessor tested_tree=$head"
;
  ELSE
    RAISE EXCEPTION 'Unsupported SQL26 fixture mode';
  END IF;
  EXECUTE v_definition;
END;
$fixture$;
SQL
}
snapshot_g04_routes() {
  local destination="$1"
  psql -X -v ON_ERROR_STOP=1 -At > "$destination" <<'SQL'
SELECT string_agg(jsonb_build_array(p.oid::regprocedure::text,p.proowner,p.proacl::text,
  p.prosecdef,p.provolatile,p.proconfig,pg_get_functiondef(p.oid))::text,
  E'\n' ORDER BY p.oid::regprocedure::text)
FROM pg_proc p
WHERE p.oid=ANY(ARRAY[
 'taxpay_guest_private.recipient_certificate_projection(text,jsonb)'::regprocedure,
 'public.taxpay_my_story1_payments(integer,integer)'::regprocedure,
 'public.taxpay_my_story1_payment_by_reference(text,text)'::regprocedure,
 'public.taxpay_demo_story1_reference_payment(text,text,text)'::regprocedure,
 'public.taxpay_demo_story1_session_payment(text,uuid)'::regprocedure,
 'public.taxpay_demo_story1_history_page(text,text,timestamptz,uuid,integer)'::regprocedure
]);
SQL
}
assert_g04_guard_rejects() {
  local mode="$1" label="$2"
  make_g04_history_fixture "$mode"
  snapshot_g04_routes "$work/g04-$mode-before.json"
  if psql -X -v ON_ERROR_STOP=1 -f supabase/migrations/20261205130000_taxpay_correction_attribution_read_model.sql > "$work/g04-$mode-migration.log" 2>&1; then
    echo "SQL-26 unexpectedly accepted the $mode history baseline" >&2
    exit 1
  fi
  grep -F 'G04_READ_MODEL_BASELINE_MISMATCH: public.taxpay_demo_story1_history_page(text,text,timestamptz,uuid,integer)' "$work/g04-$mode-migration.log" >/dev/null
  snapshot_g04_routes "$work/g04-$mode-after.json"
  cmp "$work/g04-$mode-before.json" "$work/g04-$mode-after.json"
  test "$(psql -X -Atqc "SELECT to_regprocedure('taxpay_guest_private.g04_ay(text)') IS NULL")" = t
  psql -X -v ON_ERROR_STOP=1 -f "$g04_history_original"
  echo "G04_READ_MODEL_${label}_REJECTION_ROLLBACK_PASS"
}
assert_g04_guard_rejects unknown UNKNOWN_BASELINE
assert_g04_guard_rejects ambiguous AMBIGUOUS_BASELINE

make_g04_history_fixture variant
g04_metadata() {
  psql -X -Atqc "SELECT jsonb_build_array(proowner,proacl::text,prosecdef,provolatile,proconfig)::text
    FROM pg_proc WHERE oid='$g04_history_sig'::regprocedure"
}
g04_metadata > "$work/g04-history-metadata-before.json"
supabase migration up --local
inventory
g04_metadata > "$work/g04-history-metadata-after.json"
cmp "$work/g04-history-metadata-before.json" "$work/g04-history-metadata-after.json"
echo "G04_READ_MODEL_TWO_NEWLINE_UPGRADE_METADATA_PASS"
catalog > "$work/upgraded.catalog"
cmp "$work/clean.catalog" "$work/upgraded.catalog"
fingerprint > "$work/after.data"
cmp "$work/before.data" "$work/after.data"
# The forward migration may add columns, but must never invent a historic applied change.
test "$(psql -X -Atqc 'SELECT count(*) FROM public.taxpay_correction_inquiries WHERE applied_correction IS NOT NULL OR office_typed_correction IS NOT NULL')" = 0
test "$(psql -X -Atqc 'SELECT count(*) FROM payment_sync.office_initiated_correction_inbox WHERE typed_command IS NOT NULL OR validated_projection IS NOT NULL')" = 0
# Replaying migration up must be a no-op, preserving exact installed state.
supabase migration up --local
inventory
catalog > "$work/replayed.catalog"
cmp "$work/upgraded.catalog" "$work/replayed.catalog"
fingerprint > "$work/replayed.data"
cmp "$work/after.data" "$work/replayed.data"
echo "SQL27_PREDECESSOR_UPGRADE_REPLAY_PASS predecessor=$predecessor tested_tree=$head"
