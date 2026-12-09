-- Included inside the existing G02 rollback-only financial snapshot fixture.
RESET ROLE;
-- The existing walk-in fixture has a verified payment-owner link, but the
-- canonical registration SQL seeds only user1. Model the separate real
-- registration/TIN-account relationship explicitly in this disposable fixture.
INSERT INTO public.taxpay_taxpayer_registration_profiles(account_id,tin,profile)
VALUES ('user30','909000000030',
 jsonb_build_object('tin','909000000030','taxpayerName','Taxpayer Account 30')
 || (SELECT jsonb_object_agg(field,'') FROM unnest(ARRAY[
  'source','sourceUpdatedAt','taxpayerStatus','tinType','tinSubtype','registeredOn',
  'userType','localTaxpayer','previousTin','taxesCircle','taxesZone','taxesRange',
  'district','country','registeredAddress','currentAddress','mobileNumber','emailAddress',
  'certificateIssuedOn','certificateLastUpdatedOn','issuingOfficer','taxOfficeAddress',
  'taxOfficePhone','lastLoginAt']) AS fields(field)))
ON CONFLICT(account_id) DO NOTHING;
DO $typed_fixture_binding$
BEGIN
 IF (SELECT count(*) FROM public.sim_payment_account_bindings b
   JOIN public.taxpay_taxpayer_registration_profiles r ON r.account_id=b.user_id
   WHERE r.tin='909000000030' AND b.owner_uid='80000000-0000-4000-8000-000000000001'::uuid)<>1
 THEN RAISE EXCEPTION 'Disposable typed fixture must have the exact registered owner binding'; END IF;
END;
$typed_fixture_binding$;
CREATE TEMP TABLE g02_typed_office_fixture(case_id uuid PRIMARY KEY,command jsonb,expected jsonb) ON COMMIT DROP;
GRANT SELECT ON g02_typed_office_fixture TO authenticated,service_role;
INSERT INTO g02_typed_office_fixture
SELECT id,jsonb_build_object('schemaVersion','1.0.0','commandType','OFFICE_CORRECTION_INITIATED','origin','OFFICE_SQL',
 'messageId',id,'requestId',id,'sourcePaymentId','80000000-0000-4000-8000-000000000041','originalReference','SYN-REF-003',
 'taxpayerTin','909000000030','officerUid','a05f8fc6-a134-4a43-9b94-54881d858783','officerRole','SUPER_ADMIN',
 'reason','Verified exact authenticated typed correction','requestedOutcome','Assessment year: 2026-2027; Circle: Circle B; Payment head: HEAD-B',
 'evidenceNote',NULL::text,'occurredAt',now(),'sourceProject','v2','simulationOnly',true,
 'typedCorrection',jsonb_build_object('allocationIndex',0,'allocationId','ws3-parent-owner-line','currentAY','2025-2026',
 'currentCircle','Circle A','currentHeadCode','HEAD-A','proposedAY','2026-2027','proposedCircle','Circle B','proposedHeadCode','HEAD-B')),
 jsonb_build_object('paymentId','80000000-0000-4000-8000-000000000041','allocationIndex',0,'allocationId','ws3-parent-owner-line',
 'assessmentYear','2026-2027','circle','Circle B','headCode','HEAD-B','sourceProject','v2','decisionMessageId',id)
FROM (SELECT '90000000-0000-4000-8000-000000000091'::uuid id) q;
DO $typed_acl$ BEGIN
 IF has_function_privilege('anon','public.taxpay_correction_receive_office_initiation(jsonb)','EXECUTE')
  OR has_function_privilege('authenticated','public.taxpay_correction_receive_office_initiation(jsonb)','EXECUTE')
  OR NOT has_function_privilege('service_role','public.taxpay_correction_receive_office_initiation(jsonb)','EXECUTE')
  OR has_function_privilege('anon','payment_sync.authenticated_typed_office_projection(jsonb)','EXECUTE')
  OR has_function_privilege('authenticated','payment_sync.authenticated_typed_office_projection(jsonb)','EXECUTE')
  OR has_function_privilege('service_role','payment_sync.authenticated_typed_office_projection(jsonb)','EXECUTE')
  OR has_column_privilege('authenticated','public.taxpay_correction_inquiries','office_typed_correction','INSERT')
  OR has_column_privilege('authenticated','public.taxpay_correction_inquiries','office_typed_correction','UPDATE')
  THEN RAISE EXCEPTION 'Typed initiation ACL changed'; END IF;
END; $typed_acl$;
SET LOCAL ROLE service_role;
DO $receive_typed$
DECLARE c jsonb;bad record;ack jsonb;
BEGIN
 SELECT command INTO c FROM g02_typed_office_fixture;
 FOR bad IN SELECT * FROM (VALUES
  (c-'typedCorrection','INVALID_SIGNED_OFFICE_CORRECTION_FIELDS'),
  (c||'{"officerUid":"90000000-0000-4000-8000-000000000090"}'::jsonb,'INVALID_OFFICE_TYPED_CORRECTION_ACTOR'),
  (c||'{"officerRole":"MAKER"}'::jsonb,'INVALID_OFFICE_TYPED_CORRECTION_ACTOR'),
  (c||'{"sourceProject":"original"}'::jsonb,'CORRECTION_SOURCE_NOT_VERIFIED'),
  (c||'{"taxpayerTin":"444444444444"}'::jsonb,'OFFICE_INITIATION_RECIPIENT_MISMATCH'),
  (jsonb_set(c,'{typedCorrection,allocationIndex}','1'::jsonb),'INVALID_OFFICE_CORRECTION_ALLOCATION'),
  (jsonb_set(c,'{typedCorrection,currentCircle}','"stale"'::jsonb),'OFFICE_CORRECTION_STALE_VALUES'),
  (jsonb_set(c,'{typedCorrection,proposedAY}','"bad year"'::jsonb),'INVALID_OFFICE_TYPED_CORRECTION'),
  (jsonb_set(c,'{typedCorrection,proposedAY}','"2026-2030"'::jsonb),'INVALID_OFFICE_TYPED_CORRECTION'),
  (jsonb_set(c,'{typedCorrection}',c->'typedCorrection'||'{"proposedAY":"2025-26","proposedCircle":"Circle A","proposedHeadCode":"HEAD-A"}'::jsonb),'CORRECTION_NO_CHANGE')
 ) q(command,err) LOOP
  BEGIN
   PERFORM public.taxpay_correction_receive_office_initiation(bad.command);
   RAISE EXCEPTION 'TEST_UNEXPECTED_TYPED_OFFICE_ACCEPTANCE';
  EXCEPTION WHEN OTHERS THEN IF SQLERRM IS DISTINCT FROM bad.err THEN RAISE; END IF; END;
 END LOOP;
 ack:=public.taxpay_demo_correction_office_initiation(c);
 IF ack IS DISTINCT FROM public.taxpay_correction_receive_office_initiation(c)
  OR ack IS DISTINCT FROM public.taxpay_demo_correction_office_initiation(c) OR ack->>'stored' IS DISTINCT FROM 'true'
  OR ack->>'ownerLinked' IS DISTINCT FROM 'false' OR ack ? 'appliedCorrection' OR ack ? 'reviewState' THEN
  RAISE EXCEPTION 'Typed case falsely acknowledged before owner claim'; END IF;
 BEGIN
  PERFORM public.taxpay_correction_receive_office_initiation(jsonb_set(c,'{typedCorrection,proposedHeadCode}','"HEAD-C"'::jsonb));
  RAISE EXCEPTION 'TEST_UNEXPECTED_TYPED_CONFLICT';
 EXCEPTION WHEN OTHERS THEN IF SQLERRM IS DISTINCT FROM 'CONFLICTING_OFFICE_CORRECTION_REPLAY' THEN RAISE; END IF; END;
END; $receive_typed$;
RESET ROLE;
DO $pending_typed$ BEGIN
 IF (SELECT count(*) FROM payment_sync.office_initiated_correction_inbox i JOIN g02_typed_office_fixture f USING(case_id)
  WHERE i.claimed_by IS NULL AND i.typed_command=f.command AND i.validated_projection=f.expected AND i.evidence_note IS NULL)<>1
  OR EXISTS(SELECT 1 FROM public.taxpay_correction_inquiries i JOIN g02_typed_office_fixture f ON f.case_id=i.inquiry_id)
  THEN RAISE EXCEPTION 'Private typed inbox mismatch'; END IF;
END; $pending_typed$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','80000000-0000-4000-8000-000000000002',true);
SELECT public.taxpay_claim_office_initiated_corrections(20);
DO $outsider_claim$ BEGIN
 IF EXISTS(SELECT 1 FROM public.taxpay_correction_inquiries i JOIN g02_typed_office_fixture f ON f.case_id=i.inquiry_id)
 THEN RAISE EXCEPTION 'Unrelated recipient claimed/read another allocation'; END IF;
END; $outsider_claim$;
RESET ROLE;
DO $unclaimed$ BEGIN
 IF EXISTS(SELECT 1 FROM payment_sync.office_initiated_correction_inbox i JOIN g02_typed_office_fixture f USING(case_id) WHERE i.claimed_by IS NOT NULL)
 THEN RAISE EXCEPTION 'Cross-account claim mutated inbox'; END IF;
END; $unclaimed$;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claim.sub','80000000-0000-4000-8000-000000000001',true);
SELECT public.taxpay_claim_office_initiated_corrections(20);
SELECT public.taxpay_claim_office_initiated_corrections(20);
DO $owner_claim$ BEGIN
 IF (SELECT count(*) FROM public.taxpay_correction_inquiries i JOIN g02_typed_office_fixture f ON f.case_id=i.inquiry_id
 WHERE i.requester_uid=auth.uid() AND i.origin_system='OFFICE_SQL' AND i.office_review_state='APPROVED'
  AND i.applied_correction=f.expected AND i.office_typed_correction=f.command->'typedCorrection'
  AND i.evidence_note IS NULL AND i.requested_outcome=f.command->>'requestedOutcome')<>1 THEN
  RAISE EXCEPTION 'Typed Office authenticated owner projection missing'; END IF;
 IF (SELECT count(*) FROM public.taxpay_correction_my_history(50) h JOIN g02_typed_office_fixture f ON f.case_id=h.inquiry_id
  WHERE h.event_kind='OFFICE_INITIATED' AND h.actor_role='SUPER_ADMIN' AND h.next_state='APPROVED'
   AND h.actor_uid='a05f8fc6-a134-4a43-9b94-54881d858783'::uuid)<>1 THEN
  RAISE EXCEPTION 'Typed Office actor/history provenance mismatch'; END IF;
END; $owner_claim$;
RESET ROLE;
DO $typed_persisted$ BEGIN
 IF (SELECT count(*) FROM payment_sync.office_initiated_correction_inbox i JOIN g02_typed_office_fixture f USING(case_id)
  WHERE i.claimed_by='80000000-0000-4000-8000-000000000001'::uuid AND i.claimed_at IS NOT NULL)<>1
  OR EXISTS(SELECT 1 FROM taxpay_guest_private.story_correction_requests q JOIN g02_typed_office_fixture f ON f.case_id=q.id)
  OR EXISTS(SELECT 1 FROM payment_sync.correction_outbox o JOIN g02_typed_office_fixture f ON f.case_id=o.inquiry_id)
  OR (SELECT count(*) FROM public.taxpay_in_app_notifications n JOIN g02_typed_office_fixture f ON f.case_id=n.correction_inquiry_id
      WHERE n.message_code='CORRECTION_OFFICE_INITIATED')<>1 THEN RAISE EXCEPTION 'Typed claim persistence or notification mismatch'; END IF;
END; $typed_persisted$;
SET LOCAL ROLE service_role;
DO $final_typed_ack$
DECLARE c jsonb;e jsonb;ack jsonb;
BEGIN
 SELECT command,expected INTO c,e FROM g02_typed_office_fixture;
 ack:=public.taxpay_demo_correction_office_initiation(c);
 IF ack IS DISTINCT FROM public.taxpay_correction_receive_office_initiation(c)
  OR ack IS DISTINCT FROM public.taxpay_demo_correction_office_initiation(c)
  OR ack->>'ownerLinked' IS DISTINCT FROM 'true' OR ack->>'reviewState' IS DISTINCT FROM 'APPROVED'
  OR ack->'appliedCorrection' IS DISTINCT FROM e THEN RAISE EXCEPTION 'Typed final authenticated ACK mismatch'; END IF;
 RAISE NOTICE 'G02_AUTH_TYPED_OFFICE_INITIATION_PASS: exact owner claim, original/proposed values, pending/approved ACK, replay, actor, source, invalid allocation and isolation';
END; $final_typed_ack$;
RESET ROLE;
