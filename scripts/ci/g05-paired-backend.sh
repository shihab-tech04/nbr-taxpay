#!/usr/bin/env bash
# Independent G05 backend acceptance, additional to the unchanged Phase 02 gate.
set -euo pipefail
# Three independent local clusters; never link or write hosted SQL.
OFFICE_DIR="$RUNNER_TEMP/ws3-office-verified"
# Pair Taxpayer acceptance with the currently protected, deployed
# Office Main. Record its immutable SHA for this run so its current
# SQL guard and UI are tested together, not a stale work branch.
git clone --depth 1 --branch main \
  https://github.com/shihab-tech04/NBR-Officemanagment-UI-V2.git "$OFFICE_DIR"
OFFICE_SHA="f27f46257c43b9c98f247579097326c93dc508af"
git -C "$OFFICE_DIR" fetch --depth 1 origin "$OFFICE_SHA"
git -C "$OFFICE_DIR" checkout --detach "$OFFICE_SHA"
test "$OFFICE_SHA" = "$(git -C "$OFFICE_DIR" rev-parse HEAD)"
echo "Paired Office protected Main source SHA: $OFFICE_SHA"
export WS3_OFFICE_UI_FIXTURE_OUT="$RUNNER_TEMP/g05-paired-payment.json"
OFFICE_CONTAINER="ws3-office-sql-pg17-${GITHUB_RUN_ID}-${GITHUB_RUN_ATTEMPT}"
docker run --rm -d --name "$OFFICE_CONTAINER" \
  -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=postgres \
  -p 127.0.0.1::5432 postgres:17
ORIGINAL_SOURCE_DIR=""
cleanup_paired_databases() {
  if [ -n "$ORIGINAL_SOURCE_DIR" ] && [ -d "$ORIGINAL_SOURCE_DIR" ]; then
    (cd "$ORIGINAL_SOURCE_DIR" && supabase stop --no-backup) >/dev/null 2>&1 || true
    git worktree remove --force "$ORIGINAL_SOURCE_DIR" >/dev/null 2>&1 || true
  fi
  docker stop "$OFFICE_CONTAINER" >/dev/null 2>&1 || true
}
trap cleanup_paired_databases EXIT
OFFICE_PORT="$(docker port "$OFFICE_CONTAINER" 5432/tcp | sed -n 's/^127\.0\.0\.1://p')"
[[ "$OFFICE_PORT" =~ ^[0-9]+$ ]] && test "$OFFICE_PORT" -ne "$TAXPAY_LOCAL_DB_PORT"
export WS3_TAXPAYER_DB_URL="$TAXPAY_LOCAL_PG_DSN"
export WS3_OFFICE_DB_URL="postgresql://postgres:postgres@127.0.0.1:${OFFICE_PORT}/postgres"
export WS3_OFFICE_SOURCE="$OFFICE_DIR"
for attempt in $(seq 1 35); do
  if pg_isready -h 127.0.0.1 -p "$OFFICE_PORT" -U postgres -d postgres; then break; fi
  sleep 2
done
pg_isready -h 127.0.0.1 -p "$OFFICE_PORT" -U postgres -d postgres
psql -X -v ON_ERROR_STOP=1 "$WS3_OFFICE_DB_URL" -c \
  "CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;"
psql -X -v ON_ERROR_STOP=1 "$WS3_OFFICE_DB_URL" -f \
  "$OFFICE_DIR/tests/integration/officeMigrationAuthPrerequisite.sql"
while IFS= read -r migration; do
  psql -X -v ON_ERROR_STOP=1 "$WS3_OFFICE_DB_URL" -f "$migration" >/dev/null
done < <(find "$OFFICE_DIR/supabase/migrations" -maxdepth 1 -name '*.sql' -type f | sort)
node tests/integration/pairedTaxpayerOfficeSql.mjs
node tests/integration/pairedCorrectionOfficeSql.mjs
# Preserve WS1 one-time recipient original SQL/Office contract.
node tests/integration/pairedF039SavedOneTimeOfficeSql.mjs
# Existing actual Edge payment fixture and SQL readback, without the optional browser extension.
# Full Phase 02 continues to run that extension independently.
node tests/integration/pairedTaxpayerOfficeEdgeSql.mjs
# Preserve the exact current-Main tests above, then pair v7 with the
# separately accepted Office draft source and its candidate SQL.
V7_OFFICE_DIR="$RUNNER_TEMP/ws5-v7-office-candidate"
V7_OFFICE_SHA="8269d993aac2e59116b85e18b86a5fe5b80e5736"
git clone --depth 1 --branch ws5/recipient-report-immediate-intake-v7-20261126 https://github.com/shihab-tech04/NBR-Officemanagment-UI-V2.git "$V7_OFFICE_DIR"
git -C "$V7_OFFICE_DIR" fetch --depth 1 origin "$V7_OFFICE_SHA"
git -C "$V7_OFFICE_DIR" checkout --detach "$V7_OFFICE_SHA"
test "$(git -C "$V7_OFFICE_DIR" rev-parse HEAD)" = "$V7_OFFICE_SHA"
# When Office has released first, its ordered migration is already
# installed above. Prove exact identity rather than reapplying it.
if [ -f "$OFFICE_DIR/supabase/migrations/20261125205132_office_recipient_immediate_dual_source.sql" ]; then
  cmp "$OFFICE_DIR/supabase/migrations/20261125205132_office_recipient_immediate_dual_source.sql" "$V7_OFFICE_DIR/supabase/migrations/20261125205132_office_recipient_immediate_dual_source.sql"
else
  psql -X -v ON_ERROR_STOP=1 "$WS3_OFFICE_DB_URL" -f "$V7_OFFICE_DIR/supabase/migrations/20261125205132_office_recipient_immediate_dual_source.sql"
fi
# R10 is paired against the immutable original-report-only Office candidate.
# Keep the previous V7 intake provenance checks above.
R10_OFFICE_DIR="$RUNNER_TEMP/r10-office-candidate"
R10_OFFICE_SHA="e2ebbceb4a5f56e96743937243fa053cc6ce23fa"
git clone --depth 1 --branch fix/r10-active-taxpayer-report-routing https://github.com/shihab-tech04/NBR-Officemanagment-UI-V2.git "$R10_OFFICE_DIR"
git -C "$R10_OFFICE_DIR" fetch --depth 1 origin "$R10_OFFICE_SHA"
git -C "$R10_OFFICE_DIR" checkout --detach "$R10_OFFICE_SHA"
test "$(git -C "$R10_OFFICE_DIR" rev-parse HEAD)" = "$R10_OFFICE_SHA"
R10_SQL=supabase/migrations/20261130031001_office_original_report_super_admin.sql
if [ -f "$OFFICE_DIR/$R10_SQL" ]; then
  cmp "$OFFICE_DIR/$R10_SQL" "$R10_OFFICE_DIR/$R10_SQL"
else
  psql -X -v ON_ERROR_STOP=1 "$WS3_OFFICE_DB_URL" -c 'alter table auth.users add column if not exists email_confirmed_at timestamptz, add column if not exists deleted_at timestamptz, add column if not exists is_anonymous boolean not null default false, add column if not exists banned_until timestamptz'
  # The historical paired fixtures predate hosted officer decision checks.
  # Restore the exact pre-R10 checks on disposable SQL only; never skip a migration constraint.
  psql -X -v ON_ERROR_STOP=1 "$WS3_OFFICE_DB_URL" <<'SQL'
  DO $fixture$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='payment_sync.officer_decisions'::regclass AND conname='officer_decisions_action_code_check') THEN
      ALTER TABLE payment_sync.officer_decisions ADD CONSTRAINT officer_decisions_action_code_check CHECK(action_code IN ('MAKER_ACKNOWLEDGE','REVIEWER_VERIFY','APPROVER_CLOSE','REJECT'));
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='payment_sync.officer_decisions'::regclass AND conname='officer_decisions_officer_role_check') THEN
      ALTER TABLE payment_sync.officer_decisions ADD CONSTRAINT officer_decisions_officer_role_check CHECK(officer_role IN ('MAKER','REVIEWER','APPROVER'));
    END IF;
  END;
  $fixture$;
SQL
  psql -X -v ON_ERROR_STOP=1 "$WS3_OFFICE_DB_URL" -f "$R10_OFFICE_DIR/$R10_SQL"
fi
R10_ACTIVE_SQL=supabase/migrations/20261130050001_office_active_taxpayer_report_super_admin.sql
if [ -f "$OFFICE_DIR/$R10_ACTIVE_SQL" ]; then
  cmp "$OFFICE_DIR/$R10_ACTIVE_SQL" "$R10_OFFICE_DIR/$R10_ACTIVE_SQL"
else
  psql -X -v ON_ERROR_STOP=1 "$WS3_OFFICE_DB_URL" -f "$R10_OFFICE_DIR/$R10_ACTIVE_SQL"
fi
# Initialize a second Taxpayer cluster using the same exact checked-out
# migrations and existing synthetic seed. Do not share a DB or ports.
ORIGINAL_SOURCE_DIR="$RUNNER_TEMP/g05-original-taxpayer-source"
git worktree add --detach "$ORIGINAL_SOURCE_DIR" HEAD
test "$(git -C "$ORIGINAL_SOURCE_DIR" rev-parse HEAD)" = "$(git rev-parse HEAD)"
(
  cd "$ORIGINAL_SOURCE_DIR"
  python3 -c 'from pathlib import Path; import os,runpy; runpy.run_path("scripts/ci/isolate-local-supabase.py")["prepare"](Path("supabase/config.toml"),os.environ["GITHUB_RUN_ID"],os.environ["GITHUB_RUN_ATTEMPT"]+"05")'
  supabase start -x studio,imgproxy,realtime,storage-api,edge-runtime,logflare,vector,supavisor,postgres-meta
)
ORIGINAL_PORT="$(python3 -c 'import sys,tomllib; print(tomllib.load(open(sys.argv[1],"rb"))["db"]["port"])' "$ORIGINAL_SOURCE_DIR/supabase/config.toml")"
[[ "$ORIGINAL_PORT" =~ ^[0-9]+$ ]]
test "$ORIGINAL_PORT" -ne "$TAXPAY_LOCAL_DB_PORT"
test "$ORIGINAL_PORT" -ne "$OFFICE_PORT"
export WS3_ORIGINAL_TAXPAYER_DB_URL="postgresql://postgres:postgres@127.0.0.1:$ORIGINAL_PORT/postgres"
pg_isready -h 127.0.0.1 -p "$ORIGINAL_PORT" -U postgres -d postgres
export WS3_V7_OFFICE_SOURCE="$R10_OFFICE_DIR"
node tests/integration/pairedRecipientReportEdgeSql.mjs
# WS04: direct ordinary corrections are verified against the exact paired Office candidate.
DIRECT_OFFICE_DIR="$RUNNER_TEMP/ws04-direct-office-candidate"
DIRECT_OFFICE_SHA="308618306c73fd6cb07d17d473090d0159f551ec"
git clone --depth 1 --branch fix/correction-super-admin-office-contract-20261126 https://github.com/shihab-tech04/NBR-Officemanagment-UI-V2.git "$DIRECT_OFFICE_DIR"
git -C "$DIRECT_OFFICE_DIR" fetch --depth 1 origin "$DIRECT_OFFICE_SHA"
git -C "$DIRECT_OFFICE_DIR" checkout --detach "$DIRECT_OFFICE_SHA"
test "$(git -C "$DIRECT_OFFICE_DIR" rev-parse HEAD)" = "$DIRECT_OFFICE_SHA"
psql -X -v ON_ERROR_STOP=1 "$WS3_OFFICE_DB_URL" -f "$DIRECT_OFFICE_DIR/tests/integration/officeSuperAdminDirectCandidate.sql"
WS3_V7_OFFICE_SOURCE="$DIRECT_OFFICE_DIR" WS04_DIRECT_CORRECTIONS=1 node tests/integration/pairedRecipientReportEdgeSql.mjs
echo "PASS: paired ordinary correction request, direct Super Admin outcomes, source projection, ACK, notice, account isolation, Office initiation, replay and immutable financial parents"
