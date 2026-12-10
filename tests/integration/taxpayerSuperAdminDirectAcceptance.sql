-- Isolated SQL contract test for the TaxPay side of Office correction review.
-- Run only against the disposable Supabase database created by CI.
BEGIN;

DO $correction_privileges$
DECLARE
  v_table text;
  v_privilege text;
BEGIN
  IF has_function_privilege('anon','public.taxpay_correction_my_history(integer)','EXECUTE')
     OR NOT has_function_privilege('authenticated','public.taxpay_correction_my_history(integer)','EXECUTE')
     OR has_function_privilege('anon','public.taxpay_correction_internal_claim(integer)','EXECUTE')
     OR has_function_privilege('authenticated','public.taxpay_correction_internal_claim(integer)','EXECUTE')
     OR has_function_privilege('anon','public.taxpay_correction_internal_ack(uuid,uuid,boolean,text)','EXECUTE')
     OR has_function_privilege('authenticated','public.taxpay_correction_internal_ack(uuid,uuid,boolean,text)','EXECUTE')
     OR has_function_privilege('anon','public.taxpay_correction_record_office_decision(jsonb)','EXECUTE')
     OR has_function_privilege('authenticated','public.taxpay_correction_record_office_decision(jsonb)','EXECUTE') THEN
    RAISE EXCEPTION 'A public or authenticated role can execute an internal correction RPC';
  END IF;
  IF NOT has_function_privilege('service_role','public.taxpay_correction_internal_claim(integer)','EXECUTE')
     OR NOT has_function_privilege('service_role','public.taxpay_correction_internal_ack(uuid,uuid,boolean,text)','EXECUTE')
     OR NOT has_function_privilege('service_role','public.taxpay_correction_record_office_decision(jsonb)','EXECUTE') THEN
    RAISE EXCEPTION 'The service role lacks an intended correction RPC grant';
  END IF;

  FOREACH v_table IN ARRAY ARRAY[
    'payment_sync.correction_outbox',
    'public.taxpay_correction_review_decisions'
  ] LOOP
    FOREACH v_privilege IN ARRAY ARRAY['SELECT','INSERT','UPDATE','DELETE'] LOOP
      IF has_table_privilege('anon',v_table,v_privilege)
         OR has_table_privilege('authenticated',v_table,v_privilege) THEN
        RAISE EXCEPTION 'A public or authenticated role has % on private correction table %',
          v_privilege,v_table;
      END IF;
    END LOOP;
  END LOOP;

  IF has_table_privilege('anon','public.taxpay_in_app_notifications','SELECT')
     OR NOT has_table_privilege('authenticated','public.taxpay_in_app_notifications','SELECT')
     OR has_column_privilege('anon','public.taxpay_in_app_notifications','correction_inquiry_id','SELECT')
     OR has_column_privilege('anon','public.taxpay_in_app_notifications','correction_decision_id','SELECT')
     OR NOT has_column_privilege('authenticated','public.taxpay_in_app_notifications','correction_inquiry_id','SELECT')
     OR NOT has_column_privilege('authenticated','public.taxpay_in_app_notifications','correction_decision_id','SELECT') THEN
    RAISE EXCEPTION 'Correction notification read grants do not match the owner-scoped contract';
  END IF;
END;
$correction_privileges$;

CREATE TEMP TABLE correction_bridge_test_state(
  inquiry_id uuid NOT NULL,event_id uuid,claim_token uuid,rejection_inquiry_id uuid
) ON COMMIT DROP;
GRANT SELECT,INSERT,UPDATE ON correction_bridge_test_state TO authenticated,service_role;

-- Synthetic walk-in parent, inserted before the no-mutation snapshot.
INSERT INTO demo_payment.story_payments(
  id,idempotency_key,session_id,service_code,amount_minor,data,status
) VALUES (
  '80000000-0000-4000-8000-000000000041',
  '80000000-0000-4000-8000-000000000042',
  '80000000-0000-4000-8000-000000000043',
  'OTHER_TAX_PAYMENT',100,
  jsonb_build_object(
    'idempotencyKey','80000000-0000-4000-8000-000000000042',
    'sessionId','80000000-0000-4000-8000-000000000043',
    'service','OTHER_TAX_PAYMENT','amountMinor',100,'origin','TAXPAY_UI',
    'details',jsonb_build_object(
      'payerMode','OTHER','payerTin','909000000030',
      'payerName','Taxpayer Account 30','receiptReference','SYN-REF-003',
      'allocations',jsonb_build_array(
        jsonb_build_object('allocationId','ws3-parent-owner-line',
          'taxpayerTin','909000000030','assessmentYear','2025-2026','amountMinor',50,'taxCircle','Circle A','taxZone','Zone A','taxRange','Range A'),
        jsonb_build_object('allocationId','ws3-verified-other-recipient',
          'taxpayerTin','444444444444','amountMinor',50,'taxCircle','Circle B','taxZone','Zone B','taxRange','Range B')),
      'receiptSnapshot',jsonb_build_object(
        'challanNo','SYN-REF-003','payerTin','909000000030','taxCircle','Circle A',
        'allocationItems',jsonb_build_array(jsonb_build_object('allocationId','ws3-parent-owner-line','economicCode','HEAD-A'),jsonb_build_object('allocationId','ws3-verified-other-recipient','economicCode','HEAD-B')),
        'payerName','Taxpayer Account 30'
      )
    )
  ),
  'SIMULATED_SUCCESS'
);

-- Separate synthetic self-payment passes the existing authorized line/total guard.
-- The historical walk-in fixture above remains unchanged in ownership semantics.
INSERT INTO demo_payment.story_payments(id,idempotency_key,session_id,service_code,amount_minor,data,status)
VALUES('90000000-0000-4000-8000-000000000082','90000000-0000-4000-8000-000000000083',
 '80000000-0000-4000-8000-000000000043','OTHER_TAX_PAYMENT',100,
 jsonb_build_object('origin','TAXPAY_UI','details',jsonb_build_object(
  'payerId','user30','payerMode','SELF','payerTin','909000000030','taxpayerTin','909000000030',
  'receiptReference','SYN-TYPED-082','assessmentYear','2025-2026','taxCircle','Circle A',
  'lines',jsonb_build_array(jsonb_build_object('beneficiary','user30','amountMinor',100,'assessmentYear','2025-2026','economicCode','HEAD-A')),
  'allocations',jsonb_build_array(jsonb_build_object('allocationId','typed-owner-line','taxpayerTin','909000000030','amountMinor',100,'assessmentYear','2025-2026')),
  'receiptSnapshot',jsonb_build_object('challanNo','SYN-TYPED-082','taxCircle','Circle A',
   'allocationItems',jsonb_build_array(jsonb_build_object('allocationId','typed-owner-line','economicCode','HEAD-A','amountMinor',100))))),'SIMULATED_SUCCESS');


-- Multi-recipient regression: a parent circle must never identify the other recipient.
DO $allocation_jurisdiction$
DECLARE d jsonb;
BEGIN
 SELECT data->'details' INTO d FROM demo_payment.story_payments
 WHERE id='80000000-0000-4000-8000-000000000041';
 IF taxpay_guest_private.recorded_allocation_jurisdiction(d,0,'taxCircle')<>'Circle A'
 OR taxpay_guest_private.recorded_allocation_jurisdiction(d,1,'taxCircle')<>'Circle B'
 OR taxpay_guest_private.recorded_allocation_jurisdiction(d,1,'taxZone')<>'Zone B'
 OR taxpay_guest_private.recorded_allocation_jurisdiction(d,1,'taxRange')<>'Range B'
 OR taxpay_guest_private.recorded_allocation_jurisdiction(d#-'{allocations,1,taxCircle}',1,'taxCircle')<>''
 THEN RAISE EXCEPTION 'Recipient jurisdiction snapshot regression'; END IF;
END;
$allocation_jurisdiction$;

CREATE TEMP TABLE correction_financial_guard(
  relation_name text PRIMARY KEY,row_count bigint NOT NULL,content_digest text NOT NULL
) ON COMMIT DROP;
DO $snapshot_financial$
DECLARE v_relation regclass; v_name text; v_count bigint; v_digest text;
BEGIN
  FOREACH v_name IN ARRAY ARRAY[
    'public.taxpay_payment_requests','public.sim_payment_transactions',
    'public.sim_payment_allocations','payment_sync.requests','payment_sync.events',
    'payment_sync.request_mutations','payment_sync.notifications',
    'demo_payment.story_payments','demo_payment.story_notifications'
  ] LOOP
    v_relation := pg_catalog.to_regclass(v_name);
    IF v_relation IS NULL THEN CONTINUE; END IF;
    EXECUTE pg_catalog.format(
      'SELECT count(*)::bigint,pg_catalog.md5(coalesce(pg_catalog.string_agg(pg_catalog.md5(row_to_json(t)::text), '''' ORDER BY row_to_json(t)::text),'''')) FROM %s t',
      v_relation
    ) INTO v_count,v_digest;
    INSERT INTO correction_financial_guard VALUES(v_relation::text,v_count,v_digest);
  END LOOP;
END;
$snapshot_financial$;

INSERT INTO auth.users(id,email,raw_user_meta_data,email_confirmed_at)
VALUES
  ('80000000-0000-4000-8000-000000000001','correction-bridge-test@example.invalid','{}'::jsonb,now()),
  ('80000000-0000-4000-8000-000000000002','correction-outsider-test@example.invalid','{}'::jsonb,now())
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.sim_payment_users(id) VALUES ('user30'),('user31')
ON CONFLICT (id) DO NOTHING;
INSERT INTO taxpay_guest_private.demo_profiles(demo_id,payment_session_id)
VALUES ('user30','80000000-0000-4000-8000-000000000043')
ON CONFLICT (demo_id) DO UPDATE SET payment_session_id=EXCLUDED.payment_session_id;
-- A distinct verified recipient is bound to user31, not to the payer user30.
-- Only disposable fixture identities are used; never copy this to hosted SQL.
INSERT INTO public.taxpay_taxpayer_registration_profiles(account_id,tin,profile)
VALUES ('user31','444444444444',
  jsonb_build_object('tin','444444444444','taxpayerName','WS3 recipient 31',
    'source','SYNTHETIC','sourceUpdatedAt','2026-01-01T00:00:00Z')
  || (SELECT jsonb_object_agg(field,'') FROM unnest(ARRAY[
      'taxpayerStatus','tinType','tinSubtype',
      'registeredOn','userType','localTaxpayer','previousTin','taxesCircle',
      'taxesZone','taxesRange','district','country','registeredAddress',
      'currentAddress','mobileNumber','emailAddress','certificateIssuedOn',
      'certificateLastUpdatedOn','issuingOfficer','taxOfficeAddress',
      'taxOfficePhone','lastLoginAt']) AS fields(field))
) ON CONFLICT(account_id) DO NOTHING;

-- Typed Office claims require the exact existing registration/TIN binding,
-- not only the walk-in alias used to prove payer ownership. Seed that real
-- registration relation in this rollback-only synthetic fixture.
INSERT INTO public.taxpay_taxpayer_registration_profiles(account_id,tin,profile)
VALUES ('user30','909000000030',
 jsonb_build_object('tin','909000000030','taxpayerName','WS3 payer 30',
    'source','SYNTHETIC','sourceUpdatedAt','2026-01-01T00:00:00Z')
 || (SELECT jsonb_object_agg(field,'') FROM unnest(ARRAY[
     'taxpayerStatus','tinType','tinSubtype',
     'registeredOn','userType','localTaxpayer','previousTin','taxesCircle',
     'taxesZone','taxesRange','district','country','registeredAddress',
     'currentAddress','mobileNumber','emailAddress','certificateIssuedOn',
     'certificateLastUpdatedOn','issuingOfficer','taxOfficeAddress',
     'taxOfficePhone','lastLoginAt']) AS fields(field))
) ON CONFLICT(account_id) DO NOTHING;
DO $typed_owner_fixture$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.taxpay_taxpayer_registration_profiles WHERE account_id='user30' AND tin='909000000030')
 THEN RAISE EXCEPTION 'Typed owner fixture lacks exact registered source TIN'; END IF;
END; $typed_owner_fixture$;

INSERT INTO public.sim_payment_account_bindings(user_id,owner_uid,assigned_by)
VALUES ('user30','80000000-0000-4000-8000-000000000001','80000000-0000-4000-8000-000000000001')
ON CONFLICT (user_id) DO UPDATE SET
  owner_uid=EXCLUDED.owner_uid,assigned_by=EXCLUDED.assigned_by;
INSERT INTO public.sim_payment_account_bindings(user_id,owner_uid,assigned_by)
VALUES ('user31','80000000-0000-4000-8000-000000000002',
  '80000000-0000-4000-8000-000000000002')
ON CONFLICT(user_id) DO UPDATE SET
  owner_uid=EXCLUDED.owner_uid,assigned_by=EXCLUDED.assigned_by;

SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','80000000-0000-4000-8000-000000000001',true);
DO $walkin_claim$
DECLARE v_claimed integer;
BEGIN
  v_claimed := public.taxpay_claim_walkin_payer_payments();
  IF v_claimed<>1 THEN
    RAISE EXCEPTION 'The verified bound account did not claim its synthetic walk-in payment';
  END IF;
END;
$walkin_claim$;
WITH inserted AS (
  INSERT INTO public.taxpay_correction_inquiries
    (requester_uid,original_reference,reason,requested_outcome,evidence_note,change_kind,old_value,new_value)
  VALUES
    ('80000000-0000-4000-8000-000000000001','SYN-REF-003',
     'Synthetic evidence-pending review request','Review this synthetic payment reference',
     E'বাংলা সহায়ক প্রমাণ\\nOffice intake details longer than twenty characters',
     'CIRCLE','Circle A','Circle B')
  RETURNING inquiry_id
)
INSERT INTO correction_bridge_test_state(inquiry_id) SELECT inquiry_id FROM inserted;

DO $owner_initial$
DECLARE v_count integer; v_state text; v_revision integer; v_parent uuid; v_kind text;
BEGIN
  SELECT count(*),min(office_review_state),min(office_review_revision),
         min(original_payment_id::text)::uuid,min(original_payment_kind)
    INTO v_count,v_state,v_revision,v_parent,v_kind
    FROM public.taxpay_correction_inquiries
    WHERE inquiry_id=(SELECT inquiry_id FROM correction_bridge_test_state);
  IF v_count<>1 OR v_state IS DISTINCT FROM 'PENDING_OFFICER' OR v_revision<>1
     OR v_parent IS DISTINCT FROM '80000000-0000-4000-8000-000000000041'
     OR v_kind IS DISTINCT FROM 'TAXPAY_STORY_PAYMENT' THEN
    RAISE EXCEPTION 'Initial owner correction status or original payment parent link failed';
  END IF;
END;
$owner_initial$;

-- The standalone concurrency harness invokes this explicitly after the full
-- rollback-only suite has passed. Commit only the isolated synthetic fixture.
\if :{?g02_replay_fixture}
RESET ROLE;
SELECT inquiry_id AS g02_inquiry FROM correction_bridge_test_state \gset
COMMIT;
\echo G02_REPLAY_INQUIRY=:g02_inquiry
\quit
\endif

-- Additional isolated authenticated projection cases. Source binding mirrors
-- the existing hosted bridge schema; synthetic keys, no enabled dispatch.
RESET ROLE;
CREATE TABLE IF NOT EXISTS payment_sync.bridge_config (
 singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),self_url text NOT NULL,
 peer_url text NOT NULL,dispatch_token text NOT NULL,signing_key text NOT NULL,
 enabled boolean NOT NULL DEFAULT false,updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE payment_sync.bridge_config ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON payment_sync.bridge_config FROM PUBLIC,anon,authenticated;
INSERT INTO payment_sync.bridge_config(singleton,self_url,peer_url,dispatch_token,signing_key,enabled)
VALUES(true,'https://gmuhitmaynfhipcvbvkh.supabase.co/functions/v1/payment-sync-bridge',
 'https://ihbtabrvmyiwikqqbhrf.supabase.co/functions/v1/payment-sync-bridge',repeat('a',64),repeat('b',64),false)
ON CONFLICT(singleton) DO UPDATE SET self_url=excluded.self_url,enabled=false;
CREATE TEMP TABLE g02_projection_cases(
 inquiry_id uuid PRIMARY KEY,case_label text NOT NULL,expected_error text,
 expected_year text NOT NULL,expected_circle text NOT NULL,expected_head text NOT NULL
) ON COMMIT DROP;
GRANT SELECT,INSERT ON g02_projection_cases TO authenticated;
GRANT SELECT ON g02_projection_cases TO service_role;
SET LOCAL ROLE authenticated;
WITH inserted AS (
 INSERT INTO public.taxpay_correction_inquiries
 (requester_uid,original_reference,target_allocation_id,reason,requested_outcome,change_kind,old_value,new_value)
 SELECT '80000000-0000-4000-8000-000000000001'::uuid,'SYN-REF-003','ws3-parent-owner-line',
   'Disposable exact projection: '||q.label,'Review exact original allocation',q.kind,q.old_value,q.new_value
 FROM (VALUES
  ('AY','ASSESSMENT_YEAR','2025-2026','2026-2027'),
  ('Circle','CIRCLE','Circle A','Circle B'),
  ('Head','PAYMENT_HEAD','HEAD-A','HEAD-B'),
  ('Stale','CIRCLE','Wrong Circle','Circle C'),
  ('Invalid year','ASSESSMENT_YEAR','2025-2026','invalid'),
  ('Nonconsecutive year','ASSESSMENT_YEAR','2025-2026','2026-2030'),
  ('Equivalent year','ASSESSMENT_YEAR','2025-2026','2025-26')
 ) q(label,kind,old_value,new_value)
 RETURNING inquiry_id,reason
)
INSERT INTO g02_projection_cases SELECT inquiry_id,substring(reason from length('Disposable exact projection: ')+1),
 CASE reason WHEN 'Disposable exact projection: Stale' THEN 'CORRECTION_STALE_VALUES'
 WHEN 'Disposable exact projection: Invalid year' THEN 'INVALID_CORRECTION_REQUEST'
 WHEN 'Disposable exact projection: Nonconsecutive year' THEN 'INVALID_CORRECTION_REQUEST'
 WHEN 'Disposable exact projection: Equivalent year' THEN 'CORRECTION_NO_CHANGE' END,
 CASE WHEN reason='Disposable exact projection: AY' THEN '2026-2027' ELSE '2025-2026' END,
 CASE WHEN reason='Disposable exact projection: Circle' THEN 'Circle B' ELSE 'Circle A' END,
 CASE WHEN reason='Disposable exact projection: Head' THEN 'HEAD-B' ELSE 'HEAD-A' END FROM inserted;

WITH inserted AS (
  INSERT INTO public.taxpay_correction_inquiries
    (requester_uid,original_reference,target_allocation_id,reason,requested_outcome,change_kind,old_value,new_value)
  VALUES
    ('80000000-0000-4000-8000-000000000001','SYN-REF-003','ws3-parent-owner-line',
     'Separate disposable assessment year request','Verify this assessment year proposal',
     'ASSESSMENT_YEAR','2025-2026','2026-2027')
  RETURNING inquiry_id
)
UPDATE correction_bridge_test_state SET rejection_inquiry_id=(SELECT inquiry_id FROM inserted);

SELECT set_config('request.jwt.claim.sub','80000000-0000-4000-8000-000000000002',true);
DO $outsider_parent$
DECLARE v_visible integer;
BEGIN
  SELECT count(*) INTO v_visible FROM public.taxpay_correction_inquiries
    WHERE inquiry_id=(SELECT inquiry_id FROM correction_bridge_test_state);
  IF v_visible<>0 THEN RAISE EXCEPTION 'Unrelated account read a correction inquiry'; END IF;
  BEGIN
    INSERT INTO public.taxpay_correction_inquiries(
      requester_uid,original_reference,reason,requested_outcome
    ) VALUES (
      '80000000-0000-4000-8000-000000000002','909000000030',
      'Synthetic unlinked TIN attempt','Review must not infer payment ownership from a typed TIN'
    );
    RAISE EXCEPTION 'TEST_UNEXPECTED_UNLINKED_CORRECTION';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM='TEST_UNEXPECTED_UNLINKED_CORRECTION' THEN RAISE; END IF;
    IF SQLERRM NOT LIKE '%CORRECTION_ORIGINAL_PAYMENT_NOT_LINKED%' THEN RAISE; END IF;
  END;
END;
$outsider_parent$;
SELECT set_config('request.jwt.claim.sub','80000000-0000-4000-8000-000000000001',true);


-- Continue the same original, owner-verified disposable fixture with direct decisions.
RESET ROLE;
INSERT INTO taxpay_guest_private.story_correction_requests(
 id,demo_id,payment_id,request_key,original_reference,current_year,proposed_year,current_circle,proposed_circle,current_head,proposed_head,reason)
VALUES
 ('90000000-0000-4000-8000-000000000001','user1',NULL,'90000000-0000-4000-8000-000000000011','DEMO-DIRECT-APPROVE','2025-2026','2026-2027','Circle A','Circle A','HEAD-A','HEAD-A','Disposable historical request'),
 ('90000000-0000-4000-8000-000000000002','user1',NULL,'90000000-0000-4000-8000-000000000012','DEMO-DIRECT-REJECT','2025-2026','2026-2027','Circle A','Circle A','HEAD-A','HEAD-A','Disposable historical request');
-- Isolated SQL projection fixtures, not hosted journey evidence.
INSERT INTO taxpay_guest_private.story_correction_requests(
 id,demo_id,payment_id,request_key,allocation_index,allocation_id,original_reference,
 current_year,proposed_year,current_circle,proposed_circle,current_head,proposed_head,reason)
VALUES
 ('90000000-0000-4000-8000-000000000003','user30','80000000-0000-4000-8000-000000000041','90000000-0000-4000-8000-000000000013',0,'ws3-parent-owner-line','SYN-REF-003',
 '2025-2026','2026-2027','Circle A','Circle B','HEAD-A','HEAD-B','Disposable typed correction approval'),
 ('90000000-0000-4000-8000-000000000004','user30','80000000-0000-4000-8000-000000000041','90000000-0000-4000-8000-000000000014',0,'ws3-parent-owner-line','SYN-REF-003',
 '2025-2026','2026-2027','Circle A','Circle B','HEAD-A','HEAD-B','Disposable typed correction rejection');
INSERT INTO taxpay_guest_private.story_correction_requests(
 id,demo_id,payment_id,request_key,allocation_index,allocation_id,original_reference,
 current_year,proposed_year,current_circle,proposed_circle,current_head,proposed_head,reason,case_kind,recipient_event_id)
VALUES ('90000000-0000-4000-8000-000000000005','user30','80000000-0000-4000-8000-000000000041','90000000-0000-4000-8000-000000000015',0,'ws3-parent-owner-line','SYN-REF-003',
 '2025-2026','2025-2026','Circle A','Circle A','HEAD-A','HEAD-A','Disposable nonfinancial report approval','UNSOLICITED_PAYMENT_REPORT','80000000-0000-4000-8000-000000000041:ws3-parent-owner-line');
-- The existing G04 normalization must not drop a newly approved invalid AY.
INSERT INTO taxpay_guest_private.story_correction_requests(
 id,demo_id,payment_id,request_key,allocation_index,allocation_id,original_reference,
 current_year,proposed_year,current_circle,proposed_circle,current_head,proposed_head,reason)
VALUES ('90000000-0000-4000-8000-000000000099','user30','80000000-0000-4000-8000-000000000041','90000000-0000-4000-8000-000000000098',0,'ws3-parent-owner-line','SYN-REF-003',
 '2025-2026','2026-2030','Circle A','Circle A','HEAD-A','HEAD-A','Disposable nonconsecutive year proposal');
SET LOCAL ROLE service_role;
DO $g02_invalid_preview_year$
DECLARE cmd jsonb;
BEGIN
 cmd:=jsonb_build_object('schemaVersion','1.0.0','commandType','CORRECTION_REVIEW','origin','OFFICE_SQL',
 'messageId','90000000-0000-4000-8000-000000000097','requestId','90000000-0000-4000-8000-000000000099',
 'officerUid','a05f8fc6-a134-4a43-9b94-54881d858783','officerRole','SUPER_ADMIN','action','APPROVE',
 'idempotencyKey','90000000-0000-4000-8000-000000000097','reason','Verify the invalid year is not applied',
 'expectedReviewState','PENDING_OFFICER','occurredAt',now(),'sourceProject','v2','simulationOnly',true,'caseKind','CORRECTION_REVIEW');
 BEGIN
  PERFORM public.taxpay_demo_correction_office_decision(cmd);
  RAISE EXCEPTION 'TEST_UNEXPECTED_NONCONSECUTIVE_YEAR';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM IS DISTINCT FROM 'INVALID_CORRECTION_REQUEST' THEN RAISE; END IF; END;
END;
$g02_invalid_preview_year$;
RESET ROLE;
DO $g02_invalid_preview_atomic$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM taxpay_guest_private.story_correction_requests
 WHERE id='90000000-0000-4000-8000-000000000099' AND review_state='PENDING_OFFICER' AND applied_correction IS NULL)
 OR EXISTS(SELECT 1 FROM taxpay_guest_private.story_correction_decisions
 WHERE request_id='90000000-0000-4000-8000-000000000099')
 OR EXISTS(SELECT 1 FROM taxpay_guest_private.story_correction_notice_events
 WHERE request_id='90000000-0000-4000-8000-000000000099' AND code='APPROVED')
 THEN RAISE EXCEPTION 'Invalid preview AY changed decision, projection or notice'; END IF;
 RAISE NOTICE 'G02_PREVIEW_NONCONSECUTIVE_AY_ATOMIC_REJECT_PASS';
END;
$g02_invalid_preview_atomic$;
SET LOCAL ROLE service_role;
DO $direct$
DECLARE cmd jsonb; got jsonb; replay jsonb; v_inquiry uuid; x record;
BEGIN
 SELECT inquiry_id INTO v_inquiry FROM correction_bridge_test_state;
 cmd:=jsonb_build_object('schemaVersion','1.0.0','commandType','CORRECTION_REVIEW','origin','OFFICE_SQL','messageId','90000000-0000-4000-8000-000000000021','requestId',v_inquiry,'officerUid','a05f8fc6-a134-4a43-9b94-54881d858783','officerRole','SUPER_ADMIN','action','APPROVE','idempotencyKey','90000000-0000-4000-8000-000000000031','reason','Verified correction in disposable fixture','expectedReviewState','PENDING_OFFICER','occurredAt',now());
 BEGIN
  PERFORM public.taxpay_correction_record_office_decision(cmd||'{"officerRole":"MAKER","action":"APPROVE"}');
  RAISE EXCEPTION 'TEST_UNEXPECTED_ROLE_ACTION_MISMATCH';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM IS DISTINCT FROM 'Invalid correction review action' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM public.taxpay_correction_record_office_decision(cmd||'{"officerUid":"90000000-0000-4000-8000-000000000090"}');
  RAISE EXCEPTION 'TEST_UNEXPECTED_FORGED_SUPER_ADMIN';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM IS DISTINCT FROM 'Invalid correction review action' THEN RAISE; END IF;
 END;
 got:=public.taxpay_correction_record_office_decision(cmd);
 replay:=public.taxpay_correction_record_office_decision(cmd);
 IF got->>'reviewState' IS DISTINCT FROM 'APPROVED' OR replay->>'duplicate' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'Direct authenticated approval/replay failed'; END IF;
 BEGIN
  PERFORM public.taxpay_correction_record_office_decision(cmd||'{"reason":"Conflicting direct replay"}');
  RAISE EXCEPTION 'TEST_UNEXPECTED_CONFLICTING_REPLAY';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM IS DISTINCT FROM 'Conflicting correction review replay' THEN RAISE; END IF;
 END;
 BEGIN
  PERFORM public.taxpay_correction_record_office_decision(cmd||'{"messageId":"90000000-0000-4000-8000-000000000061","idempotencyKey":"90000000-0000-4000-8000-000000000061","action":"REJECT"}');
  RAISE EXCEPTION 'TEST_UNEXPECTED_STALE_REVIEW';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM IS DISTINCT FROM 'Correction review state changed' THEN RAISE; END IF;
 END;
 cmd:=cmd||jsonb_build_object('requestId',(SELECT rejection_inquiry_id FROM correction_bridge_test_state),
  'messageId','90000000-0000-4000-8000-000000000062','idempotencyKey','90000000-0000-4000-8000-000000000062',
  'action','REJECT','reason','Assessment year change rejected after verification');
 got:=public.taxpay_correction_record_office_decision(cmd);
 replay:=public.taxpay_correction_record_office_decision(cmd);
 IF got->>'reviewState' IS DISTINCT FROM 'REJECTED' OR replay->>'duplicate' IS DISTINCT FROM 'true'
   OR replay->>'reviewState' IS DISTINCT FROM 'REJECTED' THEN RAISE EXCEPTION 'Authenticated rejection replay failed'; END IF;
 FOR x IN SELECT * FROM (VALUES
 ('90000000-0000-4000-8000-000000000001'::uuid,'90000000-0000-4000-8000-000000000022'::uuid,'APPROVE','APPROVED'),
 ('90000000-0000-4000-8000-000000000002'::uuid,'90000000-0000-4000-8000-000000000023'::uuid,'REJECT','REJECTED'),
 ('90000000-0000-4000-8000-000000000003'::uuid,'90000000-0000-4000-8000-000000000024'::uuid,'APPROVE','APPROVED'),
 ('90000000-0000-4000-8000-000000000004'::uuid,'90000000-0000-4000-8000-000000000025'::uuid,'REJECT','REJECTED'),
 ('90000000-0000-4000-8000-000000000005'::uuid,'90000000-0000-4000-8000-000000000026'::uuid,'APPROVE','APPROVED')) q(request_id,message_id,action,expected)
 LOOP
  cmd:=jsonb_build_object('schemaVersion','1.0.0','commandType','CORRECTION_REVIEW','origin','OFFICE_SQL','messageId',x.message_id,'requestId',x.request_id,'officerUid','a05f8fc6-a134-4a43-9b94-54881d858783','officerRole','SUPER_ADMIN','action',x.action,'idempotencyKey',x.message_id,'reason','Verified disposable correction decision','expectedReviewState','PENDING_OFFICER','occurredAt',now(),'sourceProject','v2','simulationOnly',true);
  IF x.request_id='90000000-0000-4000-8000-000000000005'::uuid THEN
   -- R10 report decisions remain on their dedicated RPC.
   got:=public.taxpay_demo_original_report_decide(cmd);
   replay:=public.taxpay_demo_original_report_decide(cmd);
  ELSE
   cmd:=cmd||'{"caseKind":"CORRECTION_REVIEW"}'::jsonb;
   got:=public.taxpay_demo_correction_office_decision(cmd);
   replay:=public.taxpay_demo_correction_office_decision(cmd);
  END IF;
  IF got->>'reviewState' IS DISTINCT FROM x.expected OR replay IS DISTINCT FROM got THEN RAISE EXCEPTION 'Direct simulation decision/replay failed'; END IF;
 END LOOP;
END;
$direct$;
DO $authenticated_projection$
DECLARE x record; cmd jsonb; result jsonb; replay jsonb; expected jsonb; message uuid;
BEGIN
 FOR x IN SELECT * FROM g02_projection_cases ORDER BY case_label LOOP
  message:=gen_random_uuid();
  cmd:=jsonb_build_object('schemaVersion','1.0.0','commandType','CORRECTION_REVIEW','origin','OFFICE_SQL',
   'messageId',message,'requestId',x.inquiry_id,'officerUid','a05f8fc6-a134-4a43-9b94-54881d858783',
   'officerRole','SUPER_ADMIN','action','APPROVE','idempotencyKey',message,
   'reason','Verified exact source correction proposal','expectedReviewState','PENDING_OFFICER','occurredAt',now());
  IF x.expected_error IS NOT NULL THEN
   BEGIN
    PERFORM public.taxpay_correction_record_office_decision(cmd);
    RAISE EXCEPTION 'TEST_UNEXPECTED_INVALID_AUTH_PROJECTION';
   EXCEPTION WHEN OTHERS THEN IF SQLERRM IS DISTINCT FROM x.expected_error THEN RAISE; END IF; END;
   CONTINUE;
  END IF;
  BEGIN
   PERFORM public.taxpay_correction_record_office_decision(cmd||'{"sourceProject":"original"}');
   RAISE EXCEPTION 'TEST_UNEXPECTED_WRONG_SOURCE';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM IS DISTINCT FROM 'CORRECTION_SOURCE_NOT_VERIFIED' THEN RAISE; END IF; END;
  expected:=jsonb_build_object('paymentId','80000000-0000-4000-8000-000000000041',
    'allocationIndex',0,'allocationId','ws3-parent-owner-line',
    'assessmentYear',x.expected_year,'circle',x.expected_circle,'headCode',x.expected_head,
    'sourceProject','v2','decisionMessageId',message);
  result:=public.taxpay_correction_record_office_decision(cmd);
  replay:=public.taxpay_correction_record_office_decision(cmd);
  IF result->>'reviewState' IS DISTINCT FROM 'APPROVED' OR result->'appliedCorrection' IS DISTINCT FROM expected
   OR replay->>'duplicate' IS DISTINCT FROM 'true' OR replay->'appliedCorrection' IS DISTINCT FROM expected THEN
   RAISE EXCEPTION 'Authenticated exact source projection/replay mismatch: %',x.case_label;
  END IF;
 END LOOP;
 RAISE NOTICE 'G02_AUTH_APPLIED_PROJECTION_PASS: AY, circle, head, stale/no-change/invalid year, wrong source, replay';
END;
$authenticated_projection$;
DO $typed_initiation$
DECLARE cmd jsonb; got jsonb; again jsonb; bad jsonb;
BEGIN
 cmd:=jsonb_build_object('schemaVersion','1.0.0','commandType','OFFICE_CORRECTION_INITIATED','origin','OFFICE_SQL',
 'messageId','90000000-0000-4000-8000-000000000081','requestId','90000000-0000-4000-8000-000000000081',
 'sourcePaymentId','90000000-0000-4000-8000-000000000082','originalReference','SYN-TYPED-082','taxpayerTin','909000000030',
 'officerUid','a05f8fc6-a134-4a43-9b94-54881d858783','officerRole','SUPER_ADMIN','reason','Verified typed correction reason',
 'requestedOutcome','Assessment year: 2026-2027','evidenceNote',NULL::text,'occurredAt',now(),'sourceProject','v2','simulationOnly',true,
 'typedCorrection','{"allocationIndex":0,"allocationId":"typed-owner-line","currentAY":"2025-2026","currentCircle":"Circle A","currentHeadCode":"HEAD-A","proposedAY":"2026-2027","proposedCircle":"Circle A","proposedHeadCode":"HEAD-A"}'::jsonb);
 BEGIN
  PERFORM public.taxpay_demo_correction_office_initiation(cmd-'typedCorrection');
  RAISE EXCEPTION 'TEST_UNEXPECTED_LEGACY_NO_EVIDENCE';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM IS DISTINCT FROM 'INVALID_OFFICE_INITIATION' THEN RAISE; END IF; END;
 got:=public.taxpay_demo_correction_office_initiation(cmd);
 again:=public.taxpay_demo_correction_office_initiation(cmd);
 IF got IS DISTINCT FROM again OR got->>'reviewState' IS DISTINCT FROM 'APPROVED'
   OR got#>>'{appliedCorrection,assessmentYear}' IS DISTINCT FROM '2026-2027' THEN RAISE EXCEPTION 'Typed Office source readback/replay mismatch'; END IF;
 BEGIN
  PERFORM public.taxpay_demo_correction_office_initiation(jsonb_set(cmd,'{typedCorrection,proposedAY}','"2026-2030"'::jsonb));
  RAISE EXCEPTION 'TEST_UNEXPECTED_TYPED_NONCONSECUTIVE_YEAR';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM IS DISTINCT FROM 'INVALID_OFFICE_TYPED_CORRECTION' THEN RAISE; END IF; END;
 FOR bad IN SELECT * FROM (VALUES
   (jsonb_set(cmd,'{typedCorrection,allocationId}','"wrong"'::jsonb)),
   (jsonb_set(cmd,'{typedCorrection,currentAY}','"2024-2025"'::jsonb)),
   (jsonb_set(cmd,'{typedCorrection,proposedAY}','"2025-26"'::jsonb)),
   (jsonb_set(cmd,'{typedCorrection,proposedAY}','"2027-2028"'::jsonb)),
   (cmd||'{"sourceProject":"original"}'::jsonb),
   (cmd||'{"officerRole":"MAKER"}'::jsonb)
 ) q(value) LOOP
  BEGIN
   PERFORM public.taxpay_demo_correction_office_initiation(bad);
   RAISE EXCEPTION 'TEST_UNEXPECTED_TYPED_INITIATION';
  EXCEPTION WHEN OTHERS THEN
   IF SQLERRM NOT IN ('INVALID_OFFICE_CORRECTION_ALLOCATION','OFFICE_CORRECTION_STALE_VALUES','CORRECTION_NO_CHANGE','OFFICE_INITIATION_CONFLICT','INVALID_OFFICE_INITIATION') THEN RAISE; END IF;
  END;
 END LOOP;
 -- Independently change circle and tax head, preserving exact source and other fields.
 FOR bad IN SELECT * FROM (VALUES
   (jsonb_build_object('id','90000000-0000-4000-8000-000000000084','field','proposedCircle','value','Circle B')),
   (jsonb_build_object('id','90000000-0000-4000-8000-000000000085','field','proposedHeadCode','value','HEAD-B'))
 ) q(value) LOOP
  cmd:=jsonb_set(cmd,'{typedCorrection,proposedAY}','"2025-2026"'::jsonb);
  cmd:=jsonb_set(cmd,'{typedCorrection,proposedCircle}','"Circle A"'::jsonb);
  cmd:=jsonb_set(cmd,'{typedCorrection,proposedHeadCode}','"HEAD-A"'::jsonb);
  cmd:=jsonb_set(cmd,ARRAY['typedCorrection',bad->>'field'],bad->'value')
     || jsonb_build_object('messageId',bad->>'id','requestId',bad->>'id');
  got:=public.taxpay_demo_correction_office_initiation(cmd);
  again:=public.taxpay_demo_correction_office_initiation(cmd);
  IF got IS DISTINCT FROM again OR got->>'reviewState' IS DISTINCT FROM 'APPROVED'
    OR got#>>'{appliedCorrection,assessmentYear}' IS DISTINCT FROM '2025-2026'
    OR got#>>'{appliedCorrection,paymentId}' IS DISTINCT FROM '90000000-0000-4000-8000-000000000082'
    OR got#>>'{appliedCorrection,allocationId}' IS DISTINCT FROM 'typed-owner-line'
    OR got#>>'{appliedCorrection,decisionMessageId}' IS DISTINCT FROM bad->>'id'
    OR got#>>'{appliedCorrection,circle}' IS DISTINCT FROM cmd#>>'{typedCorrection,proposedCircle}'
    OR got#>>'{appliedCorrection,headCode}' IS DISTINCT FROM cmd#>>'{typedCorrection,proposedHeadCode}'
    THEN RAISE EXCEPTION 'Independent typed correction projection/replay mismatch: %',bad->>'field'; END IF;
 END LOOP;
 RAISE NOTICE 'SQL09_SQL10_SQL11_TYPED_PREVIEW_FIELD_REPLAY_PASS';
END;
$typed_initiation$;
RESET ROLE;
\ir taxpayerAuthenticatedTypedOfficeInitiation.sql
DO $verify$
DECLARE x record; n bigint; d text; v_inquiry uuid;
BEGIN
 -- Resolve private function identity from the privileged fixture role; the
 -- authenticated role intentionally lacks USAGE on payment_sync.
 IF has_function_privilege('authenticated','payment_sync.authenticated_correction_projection(public.taxpay_correction_inquiries,uuid,jsonb)','EXECUTE')
  OR has_function_privilege('anon','payment_sync.authenticated_correction_projection(public.taxpay_correction_inquiries,uuid,jsonb)','EXECUTE')
  OR has_function_privilege('service_role','payment_sync.authenticated_correction_projection(public.taxpay_correction_inquiries,uuid,jsonb)','EXECUTE')
  THEN RAISE EXCEPTION 'Projection helper exposed outside authorized receiver'; END IF;
 SELECT inquiry_id INTO v_inquiry FROM correction_bridge_test_state;
 IF (SELECT count(*) FROM public.taxpay_correction_review_decisions WHERE inquiry_id=v_inquiry)<>1 OR
    (SELECT office_review_state FROM public.taxpay_correction_inquiries WHERE inquiry_id=v_inquiry) IS DISTINCT FROM 'APPROVED' THEN RAISE EXCEPTION 'Authenticated direct decision persistence failed'; END IF;
 IF (SELECT count(*) FROM public.taxpay_in_app_notifications WHERE correction_inquiry_id=v_inquiry AND message_code='CORRECTION_APPROVED')<>1 THEN RAISE EXCEPTION 'Approval notice missing or duplicated'; END IF;
 IF (SELECT count(*) FROM public.taxpay_correction_review_decisions
     WHERE inquiry_id=(SELECT rejection_inquiry_id FROM correction_bridge_test_state))<>1
    OR NOT EXISTS(SELECT 1 FROM public.taxpay_correction_review_decisions
     WHERE inquiry_id=(SELECT rejection_inquiry_id FROM correction_bridge_test_state)
       AND next_state='REJECTED' AND action_code='REJECT'
       AND reason='Assessment year change rejected after verification') THEN
  RAISE EXCEPTION 'Authenticated rejection reason missing or duplicated'; END IF;
 IF EXISTS(SELECT 1 FROM g02_projection_cases c JOIN public.taxpay_correction_inquiries i USING(inquiry_id)
  WHERE (c.expected_error IS NULL AND (i.office_review_state IS DISTINCT FROM 'APPROVED' OR i.applied_correction IS NULL
    OR (SELECT count(*) FROM public.taxpay_correction_review_decisions d WHERE d.inquiry_id=c.inquiry_id)<>1))
    OR (c.expected_error IS NOT NULL AND (i.office_review_state IS DISTINCT FROM 'PENDING_OFFICER' OR i.applied_correction IS NOT NULL
      OR EXISTS(SELECT 1 FROM public.taxpay_correction_review_decisions d WHERE d.inquiry_id=c.inquiry_id)))) THEN
  RAISE EXCEPTION 'Authenticated projection or atomicity mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM public.taxpay_correction_inquiries WHERE inquiry_id=(SELECT rejection_inquiry_id FROM correction_bridge_test_state) AND applied_correction IS NOT NULL)
 THEN RAISE EXCEPTION 'Rejection manufactured a projection'; END IF;
 IF (SELECT count(*) FROM taxpay_guest_private.story_correction_decisions WHERE request_id IN ('90000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000002'))<>2 THEN RAISE EXCEPTION 'Simulation decision replay duplicated'; END IF;
 IF (SELECT count(*) FROM taxpay_guest_private.story_correction_notice_events WHERE request_id IN ('90000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000002') AND code IN ('APPROVED','REJECTED'))<>2 THEN RAISE EXCEPTION 'Simulation decision notice missing'; END IF;
 IF NOT EXISTS(
   SELECT 1 FROM taxpay_guest_private.story_correction_requests r
   WHERE r.id='90000000-0000-4000-8000-000000000003'
     AND r.applied_correction=jsonb_build_object(
       'paymentId',r.payment_id,'allocationIndex',0,'allocationId','ws3-parent-owner-line',
       'assessmentYear','2026-2027','circle','Circle B','headCode','HEAD-B',
       'sourceProject','v2','decisionMessageId','90000000-0000-4000-8000-000000000024'::uuid)
     AND taxpay_guest_private.story_correction_json(r)->'appliedCorrection'=r.applied_correction
 ) THEN RAISE EXCEPTION 'Approved typed source projection missing or inconsistent'; END IF;
 IF EXISTS(SELECT 1 FROM taxpay_guest_private.story_correction_requests r
  WHERE r.id IN ('90000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000002',
   '90000000-0000-4000-8000-000000000004','90000000-0000-4000-8000-000000000005')
  AND (r.applied_correction IS NOT NULL OR taxpay_guest_private.story_correction_json(r)->'appliedCorrection' IS DISTINCT FROM 'null'::jsonb))
 THEN RAISE EXCEPTION 'Rejection, report or reference-only request manufactured an applied correction'; END IF;
 IF NOT EXISTS(SELECT 1 FROM taxpay_guest_private.story_correction_requests r WHERE r.id='90000000-0000-4000-8000-000000000081'
   AND r.demo_id='user30' AND r.review_state='APPROVED' AND r.office_sync_state='ACKNOWLEDGED'
   AND taxpay_guest_private.story_correction_json(r)#>>'{appliedCorrection,assessmentYear}'='2026-2027'
   AND taxpay_guest_private.story_correction_json(r)->>'initiatedBy'='OFFICE') THEN RAISE EXCEPTION 'Typed Office owner projection missing'; END IF;
 FOR x IN SELECT * FROM correction_financial_guard LOOP
  EXECUTE format('SELECT count(*)::bigint,pg_catalog.md5(coalesce(pg_catalog.string_agg(pg_catalog.md5(row_to_json(t)::text), '''' ORDER BY row_to_json(t)::text),'''')) FROM %s t',x.relation_name) INTO n,d;
  IF n IS DISTINCT FROM x.row_count OR d IS DISTINCT FROM x.content_digest THEN RAISE EXCEPTION 'Original financial records changed: %',x.relation_name; END IF;
 END LOOP;
END;
$verify$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','80000000-0000-4000-8000-000000000002',true);
DO $owner_boundary$
BEGIN
 IF EXISTS(SELECT 1 FROM public.taxpay_correction_inquiries WHERE inquiry_id=(SELECT inquiry_id FROM correction_bridge_test_state)) THEN RAISE EXCEPTION 'Unrelated account saw direct decision'; END IF;
 IF EXISTS(SELECT 1 FROM public.taxpay_in_app_notifications WHERE correction_inquiry_id=(SELECT inquiry_id FROM correction_bridge_test_state)) THEN RAISE EXCEPTION 'Unrelated account saw direct notice'; END IF;
 IF EXISTS(SELECT 1 FROM public.taxpay_correction_inquiries i JOIN g02_projection_cases c USING(inquiry_id))
 THEN RAISE EXCEPTION 'Unrelated account saw authenticated projection'; END IF;
END;
$owner_boundary$;
SELECT set_config('request.jwt.claim.sub','80000000-0000-4000-8000-000000000001',true);
DO $owner_readback$
BEGIN
 IF NOT EXISTS(SELECT 1 FROM public.taxpay_correction_inquiries WHERE inquiry_id=(SELECT inquiry_id FROM correction_bridge_test_state) AND office_review_state='APPROVED') THEN RAISE EXCEPTION 'Owner did not see direct approval'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.taxpay_in_app_notifications WHERE correction_inquiry_id=(SELECT inquiry_id FROM correction_bridge_test_state) AND message_code='CORRECTION_APPROVED') THEN RAISE EXCEPTION 'Owner did not see approval notice'; END IF;
 IF (SELECT count(*) FROM public.taxpay_correction_inquiries i JOIN g02_projection_cases c USING(inquiry_id)
  WHERE c.expected_error IS NULL AND i.applied_correction->>'assessmentYear'=c.expected_year
  AND i.applied_correction->>'circle'=c.expected_circle AND i.applied_correction->>'headCode'=c.expected_head)<>3 THEN
  RAISE EXCEPTION 'Owner did not see three exact applied projections'; END IF;
 IF EXISTS(SELECT 1 FROM public.taxpay_correction_inquiries WHERE inquiry_id=(SELECT inquiry_id FROM correction_bridge_test_state)
   AND applied_correction IS NOT NULL) THEN RAISE EXCEPTION 'Ambiguous historical proposal manufactured an applied projection'; END IF;
 IF has_column_privilege('authenticated','public.taxpay_correction_inquiries','applied_correction','INSERT')
  OR has_column_privilege('authenticated','public.taxpay_correction_inquiries','applied_correction','UPDATE')
  OR has_column_privilege('anon','public.taxpay_correction_inquiries','applied_correction','SELECT') THEN
  RAISE EXCEPTION 'Applied correction ACL changed owner-write boundary'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.taxpay_correction_my_history(50)
    WHERE inquiry_id=(SELECT rejection_inquiry_id FROM correction_bridge_test_state)
      AND action_code='REJECT' AND next_state='REJECTED'
      AND reason='Assessment year change rejected after verification') THEN
  RAISE EXCEPTION 'Owner did not receive persistent rejection reason'; END IF;
END;
$owner_readback$;
ROLLBACK;
