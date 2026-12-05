\set ON_ERROR_STOP on
-- Run only in a fresh disposable PostgreSQL database. No production credentials.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
CREATE SCHEMA auth;
CREATE TABLE auth.users(id uuid PRIMARY KEY);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
GRANT USAGE ON SCHEMA auth TO authenticated;
\ir ../../supabase/migrations/20261116040500_taxpay_external_ledger_sources.sql
\ir ../../supabase/migrations/20261116054000_external_ledger_source_credit_idempotency.sql
INSERT INTO auth.users VALUES
  ('11111111-1111-4111-8111-111111111111'),
  ('22222222-2222-4222-8222-222222222222');
SET ROLE service_role;
INSERT INTO public.taxpay_external_payment_records
(id,owner_uid,source_system,source_transaction_id,source_allocation_id,taxpayer_tin,identity_binding_evidence_ref,
 assessment_year,tax_head,amount_minor,source_status,occurred_at,source_evidence_ref)
VALUES
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','11111111-1111-4111-8111-111111111111','BRTA','LOCAL-ONLY-TX','line-1','100000000001','local-binding','2026-27','local fixture',10000,'RECORDED_AT_SOURCE',now(),'local-only-evidence'),
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2','22222222-2222-4222-8222-222222222222','BRTA','LOCAL-ONLY-TX','line-2','100000000002','local-binding','2026-27','local fixture',10000,'RECORDED_AT_SOURCE',now(),'local-only-evidence'),
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3','11111111-1111-4111-8111-111111111111','BRTA','LOCAL-ONLY-TX','line-3','100000000001','local-binding','2026-27','local fixture',10000,'RECORDED_AT_SOURCE',now(),'local-only-evidence');
DO $test$
BEGIN
  IF has_any_column_privilege(current_user,'public.taxpay_external_payment_records','UPDATE') THEN RAISE EXCEPTION 'unexpected UPDATE privilege'; END IF;
  IF EXISTS(SELECT 1 FROM public.taxpay_external_credit_postings) THEN RAISE EXCEPTION 'source evidence fabricated a posting'; END IF;
  BEGIN
    INSERT INTO public.taxpay_external_credit_postings(payment_record_id,owner_uid,official_credit_reference,official_credit_source,credited_amount_minor,credited_at,verification_evidence_ref)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','11111111-1111-4111-8111-111111111111','LOCAL-BASELINE','LOCAL-TEST',1000,now(),'local-only');
    RAISE EXCEPTION 'baseline should reproduce 42501';
  EXCEPTION WHEN insufficient_privilege THEN
    RAISE NOTICE 'PASS baseline importer reproduces SQLSTATE 42501';
  END;
END $test$;
RESET ROLE;
\i :candidate_path
SET ROLE service_role;
INSERT INTO public.taxpay_external_credit_postings(payment_record_id,owner_uid,official_credit_reference,official_credit_source,credited_amount_minor,credited_at,verification_evidence_ref)
VALUES
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','11111111-1111-4111-8111-111111111111','LOCAL-SPLIT','LOCAL-TEST',4000,now(),'local-only'),
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','11111111-1111-4111-8111-111111111111','LOCAL-PARTIAL','LOCAL-TEST',6000,now(),'local-only'),
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2','22222222-2222-4222-8222-222222222222','LOCAL-SPLIT','LOCAL-TEST',2500,now(),'local-only');
DO $test$
BEGIN
  IF has_any_column_privilege(current_user,'public.taxpay_external_payment_records','UPDATE') THEN RAISE EXCEPTION 'source evidence became mutable'; END IF;
  IF (SELECT sum(credited_amount_minor) FROM public.taxpay_external_credit_postings WHERE payment_record_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1')<>10000 THEN RAISE EXCEPTION 'partial posting sum mismatch'; END IF;
  BEGIN
    INSERT INTO public.taxpay_external_credit_postings(payment_record_id,owner_uid,official_credit_reference,official_credit_source,credited_amount_minor,credited_at,verification_evidence_ref)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1','11111111-1111-4111-8111-111111111111','LOCAL-OVER','LOCAL-TEST',1,now(),'local-only');
    RAISE EXCEPTION 'overcredit accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'External credit exceeds recorded source amount' THEN RAISE; END IF;
  END;
  BEGIN
    INSERT INTO public.taxpay_external_credit_postings(payment_record_id,owner_uid,official_credit_reference,official_credit_source,credited_amount_minor,credited_at,verification_evidence_ref)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3','22222222-2222-4222-8222-222222222222','LOCAL-WRONG-OWNER','LOCAL-TEST',1,now(),'local-only');
    RAISE EXCEPTION 'wrong owner accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'External credit owner/payment mismatch' THEN RAISE; END IF;
  END;
  BEGIN
    INSERT INTO public.taxpay_external_credit_postings(payment_record_id,owner_uid,official_credit_reference,official_credit_source,credited_amount_minor,credited_at,verification_evidence_ref)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2','22222222-2222-4222-8222-222222222222','LOCAL-SPLIT','LOCAL-TEST',1,now(),'local-only');
    RAISE EXCEPTION 'duplicate credit accepted';
  EXCEPTION WHEN unique_violation THEN NULL;
  END;
  IF (SELECT count(*) FROM public.taxpay_external_credit_postings)<>3 THEN RAISE EXCEPTION 'negative paths changed postings'; END IF;
  RAISE NOTICE 'PASS service-role partial credit, shared issuer reference across distinct allocations, overcredit, owner mismatch, replay; no UPDATE grant';
END $test$;
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
DO $test$
BEGIN
  IF (SELECT count(*) FROM public.taxpay_external_payment_records)<>2 OR (SELECT count(*) FROM public.taxpay_external_credit_postings)<>2 THEN RAISE EXCEPTION 'owner A RLS mismatch'; END IF;
  IF has_table_privilege(current_user,'public.taxpay_external_credit_postings','INSERT') OR has_any_column_privilege(current_user,'public.taxpay_external_payment_records','UPDATE') THEN RAISE EXCEPTION 'taxpayer write grant'; END IF;
END $test$;
SELECT set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',false);
DO $test$
BEGIN
  IF (SELECT count(*) FROM public.taxpay_external_payment_records)<>1 OR (SELECT count(*) FROM public.taxpay_external_credit_postings)<>1 THEN RAISE EXCEPTION 'owner B RLS mismatch'; END IF;
  RAISE NOTICE 'PASS owner A/B read isolation and unchanged taxpayer write permissions';
END $test$;
RESET ROLE;
BEGIN ISOLATION LEVEL REPEATABLE READ;
SET LOCAL ROLE service_role;
DO $test$
BEGIN
  BEGIN
    INSERT INTO public.taxpay_external_credit_postings(payment_record_id,owner_uid,official_credit_reference,official_credit_source,credited_amount_minor,credited_at,verification_evidence_ref)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3','11111111-1111-4111-8111-111111111111','LOCAL-STALE','LOCAL-TEST',1,now(),'local-only');
    RAISE EXCEPTION 'fixed snapshot accepted';
  EXCEPTION WHEN SQLSTATE '25000' THEN
    IF SQLERRM <> 'External credit import requires READ COMMITTED' THEN RAISE; END IF;
  END;
  RAISE NOTICE 'PASS fixed-snapshot import rejected without writes';
END $test$;
ROLLBACK;

-- G04 / SQL-20: disposable fixtures only. Prove exact minor-unit credit,
-- rollback immutability and owner-scoped posting total reconciliation.
SET ROLE service_role;
DO $g04$
DECLARE
  source_before jsonb;
  source_after jsonb;
  postings_before jsonb;
  postings_after jsonb;
BEGIN
  IF has_any_column_privilege(current_user,'public.taxpay_external_payment_records','UPDATE')
     OR has_table_privilege(current_user,'public.taxpay_external_payment_records','DELETE')
     OR has_any_column_privilege(current_user,'public.taxpay_external_credit_postings','UPDATE')
     OR has_table_privilege(current_user,'public.taxpay_external_credit_postings','DELETE')
  THEN RAISE EXCEPTION 'G04 immutable evidence write privilege drift'; END IF;
  SELECT jsonb_agg(to_jsonb(p) ORDER BY p.id) INTO source_before FROM public.taxpay_external_payment_records p;
  SELECT jsonb_agg(to_jsonb(c) ORDER BY c.id) INTO postings_before FROM public.taxpay_external_credit_postings c;
  IF EXISTS(SELECT 1 FROM public.taxpay_external_credit_postings WHERE payment_record_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3')
     OR (SELECT sum(credited_amount_minor) FROM public.taxpay_external_credit_postings) IS DISTINCT FROM 12500::numeric
  THEN RAISE EXCEPTION 'G04 recorded-only allocation or confirmed total drift'; END IF;
  BEGIN
    INSERT INTO public.taxpay_external_credit_postings(payment_record_id,owner_uid,official_credit_reference,official_credit_source,credited_amount_minor,credited_at,verification_evidence_ref)
    VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3','11111111-1111-4111-8111-111111111111','LOCAL-G04-ONE-MINOR','LOCAL-TEST',1,now(),'local-only');
    IF (SELECT sum(credited_amount_minor) FROM public.taxpay_external_credit_postings WHERE payment_record_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3') IS DISTINCT FROM 1::numeric
       OR (SELECT sum(credited_amount_minor) FROM public.taxpay_external_credit_postings) IS DISTINCT FROM 12501::numeric
    THEN RAISE EXCEPTION 'G04 exact minor-unit posting failed'; END IF;
    RAISE EXCEPTION USING ERRCODE='Z0401', MESSAGE='G04 deliberate disposable rollback';
  EXCEPTION WHEN SQLSTATE 'Z0401' THEN
    IF SQLERRM<>'G04 deliberate disposable rollback' THEN RAISE; END IF;
  END;
  SELECT jsonb_agg(to_jsonb(p) ORDER BY p.id) INTO source_after FROM public.taxpay_external_payment_records p;
  SELECT jsonb_agg(to_jsonb(c) ORDER BY c.id) INTO postings_after FROM public.taxpay_external_credit_postings c;
  IF source_after IS DISTINCT FROM source_before OR postings_after IS DISTINCT FROM postings_before
  THEN RAISE EXCEPTION 'G04 rollback changed immutable source or postings'; END IF;
  RAISE NOTICE 'G04_EXACT_MINOR_RECORDED_ONLY_ROLLBACK_IMMUTABILITY_PASS';
END $g04$;
RESET ROLE;
SET ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',false);
DO $g04$
DECLARE full_total numeric; first_page numeric; second_page numeric;
BEGIN
  SELECT sum(credited_amount_minor) INTO full_total FROM public.taxpay_external_credit_postings;
  SELECT sum(credited_amount_minor) INTO first_page FROM
    (SELECT credited_amount_minor FROM public.taxpay_external_credit_postings ORDER BY id LIMIT 1 OFFSET 0) q;
  SELECT sum(credited_amount_minor) INTO second_page FROM
    (SELECT credited_amount_minor FROM public.taxpay_external_credit_postings ORDER BY id LIMIT 1 OFFSET 1) q;
  IF full_total IS DISTINCT FROM 10000::numeric
     OR (first_page + second_page) IS DISTINCT FROM full_total
     OR (SELECT sum(credited_amount_minor) FROM public.taxpay_external_credit_postings WHERE payment_record_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1') IS DISTINCT FROM full_total
     OR EXISTS(SELECT 1 FROM public.taxpay_external_credit_postings WHERE payment_record_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2')
     OR EXISTS(SELECT 1 FROM public.taxpay_external_credit_postings WHERE payment_record_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3')
  THEN RAISE EXCEPTION 'G04 owner-scoped credit totals or pagination drift'; END IF;
  RAISE NOTICE 'G04_OWNER_SCOPED_POSTING_TOTAL_PAGE_RECONCILIATION_PASS';
END $g04$;
RESET ROLE;
