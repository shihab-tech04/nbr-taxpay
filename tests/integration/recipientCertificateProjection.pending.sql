\set ON_ERROR_STOP on
-- Disposable DB only. Run from repo root on an EMPTY PostgreSQL instance.
-- Reuse the existing Auth notice ownership and acknowledgement fixtures.
\i tests/integration/phase7VerifiedRecipientNotices.sql
-- Stub the preview entrypoint solely for this isolated Auth fixture because
-- the original phase7 harness does not install preview capability SQL.
-- This does NOT constitute preview permission or integration acceptance.
CREATE FUNCTION public.taxpay_demo_received_payment_notices(text,text,text,integer,integer)
RETURNS jsonb LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'PREVIEW_NOT_INSTALLED'; END $$;
-- Only the isolated Auth harness lacks the preview tables. These empty
-- tables satisfy the pending migration's FK/backfill DDL; actual preview
-- behavior is tested against the real disposable Supabase project.
CREATE TABLE taxpay_guest_private.demo_profiles(demo_id text PRIMARY KEY,capability_token text);
CREATE TABLE taxpay_guest_private.demo_received_payment_notice_ack(
  demo_id text NOT NULL REFERENCES taxpay_guest_private.demo_profiles(demo_id) ON DELETE CASCADE,
  event_id text NOT NULL, acknowledged_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(demo_id,event_id));
-- The isolated Phase 7 fixture omits the production immutable amount column.
ALTER TABLE demo_payment.story_payments ADD COLUMN amount_minor bigint;
\i supabase/recipient-certificate-projection.pending.sql

INSERT INTO demo_payment.story_payments(id,created_at,service_code,status,data) VALUES
 ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','2026-11-17 00:00:00+00','OTHER_TAX_PAYMENT','SIMULATED_SUCCESS',
  '{"origin":"TAXPAY_UI","details":{"payerId":"payer","payerName":"Fixture facilitator","paymentMethod":"BKASH","allocationContractVersion":5,"receiptReference":"REF-2026-002",
    "allocations":[
      {"allocationId":"A1","taxpayerTin":"111111111111","headId":10,"assessmentYear":"2026-27","amountMinor":1000},
      {"allocationId":"B1","taxpayerTin":"222222222222","headId":20,"assessmentYear":"2026-27","amountMinor":1000},
      {"allocationId":"A2","taxpayerTin":"111111111111","headId":30,"assessmentYear":"2025-26","amountMinor":2000}],
    "receiptSnapshot":{"paymentCategory":"OTHER_TAX_PAYMENT","isSimulatedDemo":true,"payerName":"Fixture facilitator","paymentMethod":"BKASH","challanNo":"REF-2026-002",
      "receiptEmail":"private@example.invalid","paymentRemarks":"private note",
      "allocationItems":[
        {"allocationId":"A1","taxpayerName":"Recipient A","taxpayerTin":"111111111111","paymentServiceEn":"Head A1","paymentServiceBn":"খাত ১","assessmentYear":"2026-27","amountMinor":1000,"economicCode":"111"},
        {"allocationId":"B1","taxpayerName":"Recipient B","taxpayerTin":"222222222222","paymentServiceEn":"Head B1","paymentServiceBn":"খাত ২","assessmentYear":"2026-27","amountMinor":1000,"economicCode":"222"},
        {"allocationId":"A2","taxpayerName":"Recipient A","taxpayerTin":"111111111111","paymentServiceEn":"Head A2","paymentServiceBn":"খাত ৩","assessmentYear":"2025-26","amountMinor":2000,"economicCode":"333"}],
      "items":[{"headId":10,"headNameEn":"Head A1","economicCode":"111","totalAmount":10},
        {"headId":20,"headNameEn":"Head B1","economicCode":"222","totalAmount":10},
        {"headId":30,"headNameEn":"Head A2","economicCode":"333","totalAmount":20}]}}}'::jsonb);
DO $test$
DECLARE v jsonb; notices jsonb; denied boolean; parent_id uuid:='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee';
BEGIN
 PERFORM set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
 notices:=public.taxpay_account_received_payment_notices('list');
 IF (SELECT count(*) FROM jsonb_array_elements(notices->'items') a WHERE a->>'paymentId'=parent_id::text AND a->>'payerName'='Fixture facilitator' AND a->>'paymentStatus'='SIMULATED_SUCCESS' AND a->>'recipientTin' IS NULL AND a->>'recordState'='RECORDED_NOT_CONFIRMED_TAX_CREDIT')<>2 THEN
   RAISE EXCEPTION 'Auth notice facilitator/status provenance invalid'; END IF;
 v:=public.taxpay_account_received_payment_certificate(parent_id);
 IF v IS NULL OR (v->>'totalAmount')::numeric<>30 OR jsonb_array_length(v->'allocationItems')<>2
    OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(v->'allocationItems') a WHERE a->>'allocationId'='A1')
    OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(v->'allocationItems') a WHERE a->>'allocationId'='A2')
    OR EXISTS(SELECT 1 FROM jsonb_array_elements(v->'allocationItems') a WHERE a->>'allocationId'='B1' OR a->>'taxpayerTin'<>'111111111111')
    OR v ? 'receiptEmail' OR v ? 'paymentRemarks'
 THEN RAISE EXCEPTION 'Recipient A projection invalid'; END IF;
 PERFORM public.taxpay_account_received_payment_notices('ack',parent_id::text||':allocation:1');
 IF (public.taxpay_account_received_payment_certificate(parent_id)->>'totalAmount')::numeric<>30
 THEN RAISE EXCEPTION 'Read allocation disappeared from certificate'; END IF;
 PERFORM set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
 v:=public.taxpay_account_received_payment_certificate(parent_id);
 IF v IS NULL OR (v->>'totalAmount')::numeric<>10 OR jsonb_array_length(v->'allocationItems')<>1
    OR v->'allocationItems'->0->>'allocationId'<>'B1'
 THEN RAISE EXCEPTION 'Recipient B projection invalid'; END IF;
 PERFORM set_config('request.jwt.claim.sub','44444444-4444-4444-8444-444444444444',true);
 denied:=false;
 BEGIN PERFORM public.taxpay_account_received_payment_certificate(parent_id);
 EXCEPTION WHEN SQLSTATE '42501' THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Unbound recipient gained certificate access'; END IF;
 PERFORM set_config('request.jwt.claim.sub','33333333-3333-4333-8333-333333333333',true);
 denied:=false;
 BEGIN PERFORM public.taxpay_account_received_payment_certificate(parent_id);
 EXCEPTION WHEN SQLSTATE '42501' THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'Unconfirmed recipient gained access'; END IF;
 IF has_function_privilege('anon','public.taxpay_account_received_payment_certificate(uuid)','EXECUTE')
    OR has_function_privilege('authenticated','public.taxpay_demo_received_payment_certificate(text,uuid)','EXECUTE')
    OR has_function_privilege('authenticated','taxpay_guest_private.project_received_payment_certificate(uuid,jsonb)','EXECUTE')
 THEN RAISE EXCEPTION 'Unexpected certificate execute grant'; END IF;
 RAISE NOTICE 'PASS: Auth recipient scope, equal allocation amount isolation, read retention, unbound and unconfirmed denial, ACLs';
END $test$;

DO $independent_state$
DECLARE v jsonb; page jsonb; denied boolean;
  event_a text:='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee:allocation:3';
  event_b text:='eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee:allocation:2';
BEGIN
  PERFORM set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
  v:=public.taxpay_account_received_notice_state('dismiss',event_a);
  IF v->>'isRead' IS DISTINCT FROM 'false' OR v->>'isDismissed' IS DISTINCT FROM 'true'
    THEN RAISE EXCEPTION 'Dismissal unexpectedly read the register item'; END IF;
  v:=public.taxpay_account_received_notice_state('mark-read',event_a);
  IF v->>'isRead' IS DISTINCT FROM 'true' OR v->>'isDismissed' IS DISTINCT FROM 'true'
    THEN RAISE EXCEPTION 'Read state did not persist independently'; END IF;
  v:=public.taxpay_account_received_notice_state('mark-unread',event_a);
  IF v->>'isRead' IS DISTINCT FROM 'false' OR v->>'isDismissed' IS DISTINCT FROM 'true'
    THEN RAISE EXCEPTION 'Mark unread reopened dismissed popup'; END IF;
  page:=public.taxpay_account_received_notice_state('list');
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(page->'items') x
    WHERE x->>'eventId'=event_a AND x->>'isRead'='false' AND x->>'isDismissed'='true')
    THEN RAISE EXCEPTION 'Reload did not retain independent state'; END IF;
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(page->'items') x
    WHERE x->>'eventId'='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa:allocation:1'
      AND x->>'isRead'='true' AND x->>'isDismissed'='true')
    THEN RAISE EXCEPTION 'Legacy acknowledged event reopened'; END IF;
  denied:=false;
  BEGIN PERFORM public.taxpay_account_received_notice_state('dismiss',event_b);
  EXCEPTION WHEN SQLSTATE '42501' THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Cross-account dismissal accepted'; END IF;
  PERFORM set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
  page:=public.taxpay_account_received_notice_state('list');
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(page->'items') x
    WHERE x->>'eventId'=event_b AND x->>'isDismissed'='false' AND x->>'isRead'='false')
    THEN RAISE EXCEPTION 'Other recipient state changed'; END IF;
  denied:=false;
  BEGIN PERFORM public.taxpay_account_received_notice_state('mark-unread',event_a);
  EXCEPTION WHEN SQLSTATE '42501' THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Cross-account unread accepted'; END IF;
  IF has_function_privilege('anon','public.taxpay_account_received_notice_state(text,text,integer,integer)','EXECUTE')
    OR has_function_privilege('authenticated','public.taxpay_demo_received_notice_state(text,text,text,integer,integer)','EXECUTE')
    OR has_table_privilege('authenticated','taxpay_guest_private.account_received_payment_popup_dismissal','SELECT')
    OR has_table_privilege('service_role','taxpay_guest_private.demo_received_payment_popup_dismissal','INSERT')
    THEN RAISE EXCEPTION 'Independent state ACL invalid'; END IF;
  RAISE NOTICE 'PASS independent Auth dismissal/read/unread, legacy migration, owner isolation, ACL';
END $independent_state$;
