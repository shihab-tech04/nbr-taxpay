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
CREATE TABLE taxpay_guest_private.demo_profiles(demo_id text PRIMARY KEY,capability_token text,payment_session_id uuid);
CREATE TABLE taxpay_guest_private.demo_story_session_links(demo_id text,legacy_session_id uuid);
CREATE TABLE taxpay_guest_private.demo_received_payment_notice_ack(
  demo_id text NOT NULL REFERENCES taxpay_guest_private.demo_profiles(demo_id) ON DELETE CASCADE,
  event_id text NOT NULL, acknowledged_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(demo_id,event_id));
-- The isolated Phase 7 fixture omits the production immutable amount column.
ALTER TABLE demo_payment.story_payments ADD COLUMN amount_minor bigint, ADD COLUMN session_id uuid;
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

-- Explicit synthetic source rows for Auth binding/ACL acceptance. These are
-- not submission tests; real submissions are exercised by the preview suite.
DO $saved_auth$
DECLARE
  v_session uuid:='99999999-9999-4999-8999-999999999991';
  v_return uuid:='99999999-9999-4999-8999-999999999992';
  v_gift uuid:='99999999-9999-4999-8999-999999999993';
  v_wrong uuid:='99999999-9999-4999-8999-999999999994';
  payload jsonb; g jsonb; line jsonb; page jsonb; doc jsonb; denied boolean;
BEGIN
  INSERT INTO taxpay_guest_private.demo_profiles(demo_id,payment_session_id) VALUES ('user9',v_session);
  line:='{"headId":125,"headNameEn":"Tax with Return","economicCode":"111","taxAmount":7,"penaltyAmount":0,"surchargeAmount":0,"interestAmount":0,"totalAmount":7}'::jsonb;
  payload:=jsonb_build_object('origin','TAXPAY_UI','service','TAX_WITH_RETURN','amountMinor',700,
    'details',jsonb_build_object('payerId','user9','payerMode','OTHER','payerTin','999999999999','payerName','Fixture payer',
      'taxpayerTin','111111111111','taxpayerName','Recipient A','assessmentYear','2026-27',
      'receiptReference','REF-RETURN-A','paymentMethod','BKASH',
      'lines',jsonb_build_array(jsonb_build_object('beneficiary','SAVED_TIN:111111111111','category','TAX_WITH_RETURN','headId',125,'assessmentYear','2026-27','amountMinor',700,'totalAmount',7)),
      'receiptSnapshot',jsonb_build_object('paymentCategory','TAX_WITH_RETURN','taxpayerTin','111111111111','taxpayerName','Recipient A',
        'payerTin','999999999999','payerName','Fixture payer','assessmentYear','2026-27','challanNo','REF-RETURN-A','paymentMethod','BKASH','isSimulatedDemo',true,'totalAmount',7,'items',jsonb_build_array(line))));
  INSERT INTO demo_payment.story_payments(id,created_at,service_code,status,data,amount_minor,session_id) VALUES
    (v_return,now(),'TAX_WITH_RETURN','SIMULATED_SUCCESS',payload,700,v_session),
    (v_wrong,now(),'TAX_WITH_RETURN','SIMULATED_SUCCESS',payload,700,gen_random_uuid());
  g:='{"donor":{"tin":"111111111111"},"donee":{"tin":"222222222222"},"estimatedTaxMinor":700}'::jsonb;
  payload:=jsonb_build_object('origin','TAXPAY_UI','service','GIFT_TAX','amountMinor',700,
    'details',jsonb_build_object('sampleOnly',true,'payerId','user9','payerMode','OTHER','payerTin','999999999999','payerName','Fixture payer',
      'taxpayerTin','111111111111','assessmentYear','2026-27','receiptReference','REF-GIFT-A','giftDetails',g,
      'lines',jsonb_build_array(jsonb_build_object('beneficiary','SAVED_TIN:111111111111','category','GIFT_TAX','assessmentYear','2026-27','amountMinor',700)),
      'receiptSnapshot',jsonb_build_object('paymentCategory','GIFT_TAX','taxpayerTin','111111111111','payerTin','999999999999','payerName','Fixture payer',
        'assessmentYear','2026-27','challanNo','REF-GIFT-A','giftDetails',g,'isSimulatedDemo',true,'totalAmount',7,
        'taxCreditStatus','NOT_APPLICABLE','items','[{"headId":0,"economicCode":"SIM-GIFT","totalAmount":7}]'::jsonb)));
  INSERT INTO demo_payment.story_payments(id,created_at,service_code,status,data,amount_minor,session_id) VALUES
    (v_gift,now(),'GIFT_TAX','SIMULATED_SUCCESS',payload,700,v_session);
  PERFORM set_config('request.jwt.claim.sub','11111111-1111-4111-8111-111111111111',true);
  page:=public.taxpay_account_received_notice_state('list');
  IF (SELECT count(*) FROM jsonb_array_elements(page->'items') e
      WHERE e->>'paymentId' IN (v_return::text,v_gift::text) AND e->>'recipientTin' IS NULL AND e->>'allocationId' IS NULL
        AND e->>'recordState'='RECORDED_NOT_CONFIRMED_TAX_CREDIT')<>2
    OR EXISTS(SELECT 1 FROM jsonb_array_elements(page->'items') e WHERE e->>'paymentId'=v_wrong::text)
  THEN RAISE EXCEPTION 'Auth saved recipient ownership or masking invalid'; END IF;
  doc:=public.taxpay_account_received_payment_certificate(v_return);
  IF doc IS NULL OR doc->>'taxpayerTin' IS DISTINCT FROM '111111111111'
    OR (doc->>'totalAmount')::numeric IS DISTINCT FROM 7::numeric
    OR doc->>'paymentCategory' IS DISTINCT FROM 'TAX_WITH_RETURN'
    OR doc ? 'allocationItems' OR doc ? 'receiptEmail'
  THEN RAISE EXCEPTION 'Auth Return certificate invalid'; END IF;
  IF public.taxpay_account_received_payment_certificate(v_gift) IS NOT NULL
  THEN RAISE EXCEPTION 'Auth Gift produced certificate'; END IF;
  PERFORM public.taxpay_account_received_notice_state('dismiss',v_return::text||':legacy:1');
  IF public.taxpay_account_received_payment_certificate(v_return) IS DISTINCT FROM doc
  THEN RAISE EXCEPTION 'Dismissal changed Auth Return document'; END IF;
  PERFORM set_config('request.jwt.claim.sub','22222222-2222-4222-8222-222222222222',true);
  page:=public.taxpay_account_received_notice_state('list');
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(page->'items') e WHERE e->>'paymentId' IN (v_return::text,v_gift::text))
  THEN RAISE EXCEPTION 'Other owner/donee saw saved payment'; END IF;
  denied:=false;
  BEGIN PERFORM public.taxpay_account_received_payment_certificate(v_return);
  EXCEPTION WHEN SQLSTATE '42501' THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Other owner accessed Auth Return document'; END IF;
  RAISE NOTICE 'PASS Auth saved Return/Gift donor eligibility, masked feed, source session isolation and Return certificate';
END $saved_auth$;
