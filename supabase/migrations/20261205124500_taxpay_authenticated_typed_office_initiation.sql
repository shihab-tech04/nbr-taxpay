-- G02 SQL-08: typed authenticated Office intake and verified owner claim.
-- No authenticated identity impersonation, financial writes, or new roles.
BEGIN;
ALTER TABLE payment_sync.office_initiated_correction_inbox ADD COLUMN typed_command jsonb, ADD COLUMN validated_projection jsonb;
-- No evidence is fabricated for a typed correction. Legacy envelopes retain
-- the existing evidence requirement, including their existing length checks.
ALTER TABLE payment_sync.office_initiated_correction_inbox ALTER COLUMN evidence_note DROP NOT NULL;
ALTER TABLE payment_sync.office_initiated_correction_inbox ADD CONSTRAINT taxpay_office_evidence_or_typed
 CHECK (evidence_note IS NOT NULL OR typed_command IS NOT NULL);
ALTER TABLE payment_sync.office_initiated_correction_inbox ADD CONSTRAINT taxpay_office_typed_inbox_shape CHECK (
 (typed_command IS NULL AND validated_projection IS NULL) OR (
  (jsonb_typeof(typed_command)='object') IS TRUE AND (jsonb_typeof(validated_projection)='object') IS TRUE
  AND (typed_command->>'messageId'=case_id::text) IS TRUE AND (typed_command->>'requestId'=case_id::text) IS TRUE
  AND (typed_command->>'sourcePaymentId'=source_payment_id::text) IS TRUE
  AND (typed_command->>'taxpayerTin'=taxpayer_tin) IS TRUE AND (typed_command->>'officerUid'=officer_uid::text) IS TRUE
  AND officer_role='SUPER_ADMIN' AND (validated_projection->>'paymentId'=source_payment_id::text) IS TRUE
  AND (validated_projection->>'decisionMessageId'=case_id::text) IS TRUE AND (validated_projection->>'sourceProject'='v2') IS TRUE
 ));
COMMENT ON COLUMN payment_sync.office_initiated_correction_inbox.validated_projection IS
 'Validated source values, not a final applied owner readback until an actual owner claim.';
ALTER TABLE public.taxpay_correction_inquiries ADD COLUMN office_typed_correction jsonb;
ALTER TABLE public.taxpay_correction_inquiries DROP CONSTRAINT taxpay_auth_applied_projection_shape;
ALTER TABLE public.taxpay_correction_inquiries ADD CONSTRAINT taxpay_auth_applied_projection_shape CHECK (
 applied_correction IS NULL OR (
   case_kind='CORRECTION_REVIEW'
   AND office_review_state='APPROVED' AND original_payment_id IS NOT NULL
   AND target_allocation_id IS NOT NULL
   AND jsonb_typeof(applied_correction)='object'
   AND (applied_correction->>'paymentId'=original_payment_id::text) IS TRUE
   AND (applied_correction->>'allocationId'=target_allocation_id) IS TRUE
   AND (jsonb_typeof(applied_correction->'allocationIndex')='number') IS TRUE
   AND (applied_correction->>'allocationIndex' ~ '^[0-9]+$') IS TRUE
   AND (jsonb_typeof(applied_correction->'assessmentYear')='string') IS TRUE
   AND (jsonb_typeof(applied_correction->'circle')='string') IS TRUE
   AND (jsonb_typeof(applied_correction->'headCode')='string') IS TRUE
   AND (applied_correction->>'sourceProject'='v2') IS TRUE
   AND (applied_correction->>'decisionMessageId' ~ '^[0-9a-f-]{36}$') IS TRUE
   AND (
    (origin_system='TAXPAY_SQL' AND office_typed_correction IS NULL
      AND change_kind IN ('ASSESSMENT_YEAR','CIRCLE','PAYMENT_HEAD')
      AND (CASE change_kind WHEN 'ASSESSMENT_YEAR' THEN applied_correction->>'assessmentYear'
          WHEN 'CIRCLE' THEN applied_correction->>'circle'
          WHEN 'PAYMENT_HEAD' THEN applied_correction->>'headCode' END = btrim(new_value)) IS TRUE)
    OR (origin_system='OFFICE_SQL' AND (jsonb_typeof(office_typed_correction)='object') IS TRUE
      AND (office_typed_correction->>'allocationId'=target_allocation_id) IS TRUE
      AND (office_typed_correction->'allocationIndex'=applied_correction->'allocationIndex') IS TRUE
      AND (office_typed_correction->>'proposedAY'=applied_correction->>'assessmentYear') IS TRUE
      AND (office_typed_correction->>'proposedCircle'=applied_correction->>'circle') IS TRUE
      AND (office_typed_correction->>'proposedHeadCode'=applied_correction->>'headCode') IS TRUE
      AND (applied_correction->>'decisionMessageId'=inquiry_id::text) IS TRUE)
   )
 ));
ALTER TABLE public.taxpay_correction_inquiries ADD CONSTRAINT taxpay_auth_office_typed_pair CHECK (
 office_typed_correction IS NULL OR (origin_system='OFFICE_SQL' AND applied_correction IS NOT NULL));
REVOKE INSERT(office_typed_correction), UPDATE(office_typed_correction) ON public.taxpay_correction_inquiries FROM PUBLIC,anon,authenticated;
COMMENT ON COLUMN public.taxpay_correction_inquiries.office_typed_correction IS
 'Exact signed current/proposed values, owner readable only after the existing verified claim.';
-- Private source validation reuses the existing typed preview validation rules,
-- with the authenticated contract's explicit, unique allocation requirement.
CREATE FUNCTION payment_sync.authenticated_typed_office_projection(p_command jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $typed$
DECLARE
 v_typed jsonb:=p_command->'typedCorrection'; v_payment_id uuid:=(p_command->>'sourcePaymentId')::uuid;
 v_id uuid:=(p_command->>'messageId')::uuid;v_tin text:=p_command->>'taxpayerTin';v_host text;
 v_details jsonb;v_snapshot jsonb;v_alloc jsonb;v_alloc_index integer;v_alloc_id text;v_count integer;
 v_allocs jsonb;v_items jsonb;v_lines jsonb;v_snap_alloc jsonb;v_year text;v_circle text;v_head text;
 v_new_year text;v_new_circle text;v_new_head text;v_year_normal text;v_new_year_normal text;v_applied jsonb;
BEGIN
 IF p_command->>'officerRole' IS DISTINCT FROM 'SUPER_ADMIN'
  OR p_command->>'officerUid' IS DISTINCT FROM 'a05f8fc6-a134-4a43-9b94-54881d858783' THEN
  RAISE EXCEPTION 'INVALID_OFFICE_TYPED_CORRECTION_ACTOR';
 END IF;
 IF pg_catalog.to_regclass('payment_sync.bridge_config') IS NULL THEN RAISE EXCEPTION 'CORRECTION_SOURCE_NOT_VERIFIED'; END IF;
 EXECUTE 'SELECT split_part(self_url,''/'',3) FROM payment_sync.bridge_config WHERE singleton' INTO v_host;
 IF v_host IS DISTINCT FROM 'gmuhitmaynfhipcvbvkh.supabase.co'
  OR p_command->>'sourceProject' IS DISTINCT FROM 'v2'
  OR p_command->>'simulationOnly' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'CORRECTION_SOURCE_NOT_VERIFIED'; END IF;
 SELECT p.data->'details' INTO v_details FROM demo_payment.story_payments p
 WHERE p.id=v_payment_id AND p.status='SIMULATED_SUCCESS' AND p.data->>'origin'='TAXPAY_UI'
  AND (p.id::text=p_command->>'originalReference' OR p.data#>>'{details,receiptReference}'=p_command->>'originalReference'
    OR p.data#>>'{details,receiptSnapshot,challanNo}'=p_command->>'originalReference');
 IF NOT FOUND THEN RAISE EXCEPTION 'OFFICE_CORRECTION_SOURCE_PAYMENT_NOT_VERIFIED'; END IF;
 v_snapshot:=coalesce(v_details->'receiptSnapshot','{}'::jsonb);
  IF jsonb_typeof(v_typed) IS DISTINCT FROM 'object' OR
     NOT(v_typed ?& ARRAY['allocationIndex','allocationId','currentAY','currentCircle','currentHeadCode','proposedAY','proposedCircle','proposedHeadCode']) OR
     (SELECT count(*) FROM jsonb_object_keys(v_typed))<>8 OR
     EXISTS(SELECT 1 FROM jsonb_each(v_typed) e WHERE e.key NOT IN ('allocationIndex','allocationId') AND jsonb_typeof(e.value)<>'string') OR
     jsonb_typeof(v_typed->'allocationIndex') NOT IN ('number','null') OR
     jsonb_typeof(v_typed->'allocationId') NOT IN ('string','null') THEN
   RAISE EXCEPTION 'INVALID_OFFICE_TYPED_CORRECTION';
  END IF;
  v_allocs:=case when jsonb_typeof(v_details->'allocations')='array' then v_details->'allocations' else '[]'::jsonb end;
  v_items:=case when jsonb_typeof(v_snapshot->'allocationItems')='array' then v_snapshot->'allocationItems' else '[]'::jsonb end;
  v_lines:=case when jsonb_typeof(v_details->'lines')='array' then v_details->'lines' else '[]'::jsonb end;
  v_count:=greatest(jsonb_array_length(v_allocs),jsonb_array_length(v_items),jsonb_array_length(v_lines));
  IF v_typed->>'allocationIndex' IS NOT NULL THEN
   IF v_typed->>'allocationIndex' !~ ('^[0-9]{1,6}'||chr(36)) THEN RAISE EXCEPTION 'INVALID_OFFICE_CORRECTION_ALLOCATION'; END IF;
   v_alloc_index:=(v_typed->>'allocationIndex')::integer;
  END IF;
  IF (v_count=0 AND v_alloc_index IS NOT NULL) OR (v_count>0 AND (v_alloc_index IS NULL OR v_alloc_index>=v_count)) THEN
   RAISE EXCEPTION 'INVALID_OFFICE_CORRECTION_ALLOCATION';
  END IF;
  v_alloc:=v_allocs->v_alloc_index;v_snap_alloc:=v_items->v_alloc_index;
  v_alloc_id:=nullif(coalesce(v_alloc->>'allocationId',v_snap_alloc->>'allocationId'),'');
  -- Authenticated claims must be linked to the exact real allocation.
  IF v_alloc_index IS NULL OR v_alloc_id IS NULL OR v_alloc->>'allocationId' IS DISTINCT FROM v_alloc_id
     OR (SELECT count(*) FROM jsonb_array_elements(v_allocs) a WHERE a->>'allocationId'=v_alloc_id)<>1
     OR (jsonb_array_length(v_items)>0 AND (
         v_snap_alloc->>'allocationId' IS DISTINCT FROM v_alloc_id
         OR (SELECT count(*) FROM jsonb_array_elements(v_items) a WHERE a->>'allocationId'=v_alloc_id)<>1))
  THEN RAISE EXCEPTION 'INVALID_OFFICE_CORRECTION_ALLOCATION'; END IF;
  IF v_typed->>'allocationId' IS DISTINCT FROM v_alloc_id OR
     (v_count>1 AND (v_alloc_id IS NULL OR (v_alloc IS NULL AND v_snap_alloc IS NULL))) THEN
   RAISE EXCEPTION 'INVALID_OFFICE_CORRECTION_ALLOCATION';
  END IF;
  IF coalesce(nullif(v_alloc->>'taxpayerTin',''),nullif(v_snap_alloc->>'taxpayerTin',''),
     CASE WHEN v_count<=1 THEN nullif(v_details->>'taxpayerTin','') END) IS DISTINCT FROM v_tin THEN
   RAISE EXCEPTION 'OFFICE_INITIATION_RECIPIENT_MISMATCH';
  END IF;
  v_year:=coalesce(nullif(v_alloc->>'assessmentYear',''),nullif(v_snap_alloc->>'assessmentYear',''),
    nullif(v_lines->v_alloc_index->>'assessmentYear',''),nullif(v_snapshot->>'assessmentYear',''),nullif(v_details->>'assessmentYear',''),'');
  v_circle:=coalesce(v_snapshot->>'taxCircle',v_details->>'taxCircle','');
  v_head:=coalesce(nullif(v_snap_alloc->>'economicCode',''),nullif(v_lines->v_alloc_index->>'economicCode',''),
    nullif(v_snapshot->'items'->v_alloc_index->>'economicCode',''),
    CASE WHEN v_count<=1 THEN nullif(v_snapshot#>>'{items,0,economicCode}','') END,'');
  IF (v_typed->>'currentAY',v_typed->>'currentCircle',v_typed->>'currentHeadCode') IS DISTINCT FROM (v_year,v_circle,v_head) THEN
   RAISE EXCEPTION 'OFFICE_CORRECTION_STALE_VALUES';
  END IF;
  v_new_year:=btrim(v_typed->>'proposedAY');v_new_circle:=btrim(v_typed->>'proposedCircle');v_new_head:=btrim(v_typed->>'proposedHeadCode');
  IF (v_new_year IS DISTINCT FROM v_year AND v_new_year !~ ('^[0-9]{4}-([0-9]{2}|[0-9]{4})'||chr(36))) OR
     length(v_new_circle)>120 OR length(v_new_head)>120 OR
     (v_new_circle='' AND v_circle<>'') OR (v_new_head='' AND v_head<>'') THEN RAISE EXCEPTION 'INVALID_OFFICE_TYPED_CORRECTION'; END IF;
  IF (v_new_year,v_new_circle,v_new_head) IS DISTINCT FROM
       (v_typed->>'proposedAY',v_typed->>'proposedCircle',v_typed->>'proposedHeadCode') THEN
    RAISE EXCEPTION 'INVALID_OFFICE_TYPED_CORRECTION';
  END IF;
  v_year_normal:=case when v_year ~ ('^[0-9]{4}-[0-9]{2}'||chr(36)) then left(v_year,5)||left(v_year,2)||right(v_year,2) else v_year end;
  v_new_year_normal:=case when v_new_year ~ ('^[0-9]{4}-[0-9]{2}'||chr(36)) then left(v_new_year,5)||left(v_new_year,2)||right(v_new_year,2) else v_new_year end;
  IF (v_year_normal,v_circle,v_head) IS NOT DISTINCT FROM (v_new_year_normal,v_new_circle,v_new_head) THEN
   RAISE EXCEPTION 'CORRECTION_NO_CHANGE';
  END IF;
  v_applied:=jsonb_build_object('paymentId',v_payment_id,'allocationIndex',v_alloc_index,'allocationId',v_alloc_id,
   'assessmentYear',v_new_year,'circle',v_new_circle,'headCode',v_new_head,'sourceProject','v2','decisionMessageId',v_id);

 RETURN v_applied;
END;
$typed$;
REVOKE ALL ON FUNCTION payment_sync.authenticated_typed_office_projection(jsonb) FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.taxpay_correction_receive_office_initiation(p_command jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER VOLATILE SET search_path TO ''
AS $receive$
DECLARE v_case uuid;v_payment uuid;v_officer uuid;v_occurred timestamptz;
 v_existing payment_sync.office_initiated_correction_inbox%ROWTYPE;
 v_reason text;v_outcome text;v_note text;v_ref text;v_tin text;v_role text;
 v_typed_command jsonb;v_projection jsonb;
BEGIN
 IF p_command IS NULL OR pg_catalog.jsonb_typeof(p_command)<>'object'
    OR pg_catalog.octet_length(p_command::text)>20000
    OR p_command->>'schemaVersion' IS DISTINCT FROM '1.0.0'
    OR p_command->>'commandType' IS DISTINCT FROM 'OFFICE_CORRECTION_INITIATED'
    OR p_command->>'origin' IS DISTINCT FROM 'OFFICE_SQL'
    OR coalesce(p_command->>'messageId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    OR p_command->>'messageId' IS DISTINCT FROM p_command->>'requestId'
    OR coalesce(p_command->>'sourcePaymentId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    OR coalesce(p_command->>'officerUid','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    OR p_command ? 'requesterUid' OR p_command ? 'claimedBy' THEN
  RAISE EXCEPTION 'INVALID_SIGNED_OFFICE_CORRECTION';
 END IF;
 -- Typed source validation and owner claim below; legacy text stays unapplied.
 v_case:=(p_command->>'messageId')::uuid;
 -- The signed dedicated and legacy receiver share a case lock. Never permit
 -- the same Office case to be stored in both owner lanes.
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_case::text,0));
 IF EXISTS(SELECT 1 FROM taxpay_guest_private.story_correction_requests q WHERE q.id=v_case)
 THEN RAISE EXCEPTION 'CONFLICTING_OFFICE_CORRECTION_REPLAY'; END IF;
 v_payment:=(p_command->>'sourcePaymentId')::uuid;
 v_officer:=(p_command->>'officerUid')::uuid;
 v_ref:=p_command->>'originalReference';
 v_tin:=p_command->>'taxpayerTin';
 v_reason:=pg_catalog.btrim(p_command->>'reason');
 v_outcome:=pg_catalog.btrim(p_command->>'requestedOutcome');
 v_note:=p_command->>'evidenceNote';
 v_role:=p_command->>'officerRole';
 IF v_ref IS NULL OR v_ref !~ '^[A-Za-z0-9][A-Za-z0-9._/-]{5,79}$'
    OR v_tin IS NULL OR v_tin !~ '^[0-9]{12,13}$'
    OR v_reason IS NULL OR char_length(v_reason) NOT BETWEEN 10 AND 1000
    OR v_outcome IS NULL OR char_length(v_outcome) NOT BETWEEN 10 AND 600
    OR (v_note IS NULL AND NOT (p_command ? 'typedCorrection'))
    OR (v_note IS NOT NULL AND (char_length(btrim(v_note)) NOT BETWEEN 10 AND 2000 OR octet_length(v_note)>8000))
    OR octet_length(v_reason)>4000 OR v_role NOT IN ('MAKER','APPROVER','SUPER_ADMIN') THEN
  RAISE EXCEPTION 'INVALID_SIGNED_OFFICE_CORRECTION_FIELDS';
 END IF;
 BEGIN
  v_occurred:=(p_command->>'occurredAt')::timestamptz;
 EXCEPTION WHEN invalid_datetime_format OR datetime_field_overflow THEN
  RAISE EXCEPTION 'INVALID_OFFICE_CORRECTION_TIMESTAMP';
 END;
 IF v_occurred IS NULL OR v_occurred>now()+interval '5 minutes' THEN
  RAISE EXCEPTION 'INVALID_OFFICE_CORRECTION_TIMESTAMP';
 END IF;
 IF p_command ? 'typedCorrection' THEN
  v_typed_command:=p_command;
  v_projection:=payment_sync.authenticated_typed_office_projection(p_command);
 END IF;
 IF NOT EXISTS(
  SELECT 1 FROM demo_payment.story_payments p
   WHERE p.id=v_payment AND p.status='SIMULATED_SUCCESS'
     AND p.data->>'origin'='TAXPAY_UI'
     AND (p.id::text=v_ref OR p.data#>>'{details,receiptReference}'=v_ref
        OR p.data#>>'{details,receiptSnapshot,challanNo}'=v_ref)
     AND (p.data#>>'{details,taxpayerTin}'=v_tin OR EXISTS (
       SELECT 1 FROM pg_catalog.jsonb_array_elements(
         CASE WHEN pg_catalog.jsonb_typeof(p.data#>'{details,allocations}')='array'
           THEN p.data#>'{details,allocations}' ELSE '[]'::jsonb END
       ) AS allocation(line)
       WHERE allocation.line->>'taxpayerTin'=v_tin))
 ) THEN RAISE EXCEPTION 'OFFICE_CORRECTION_SOURCE_PAYMENT_NOT_VERIFIED'; END IF;
 INSERT INTO payment_sync.office_initiated_correction_inbox(
  case_id,source_payment_id,original_reference,taxpayer_tin,reason,
  requested_outcome,evidence_note,officer_uid,officer_role,occurred_at,typed_command,validated_projection)
 VALUES(v_case,v_payment,v_ref,v_tin,v_reason,v_outcome,v_note,v_officer,v_role,v_occurred,v_typed_command,v_projection)
 ON CONFLICT(case_id) DO NOTHING;
 SELECT * INTO v_existing FROM payment_sync.office_initiated_correction_inbox
  WHERE case_id=v_case;
 IF v_existing.case_id IS NULL OR v_existing.source_payment_id IS DISTINCT FROM v_payment
  OR v_existing.original_reference IS DISTINCT FROM v_ref
  OR v_existing.taxpayer_tin IS DISTINCT FROM v_tin
  OR v_existing.reason IS DISTINCT FROM v_reason
  OR v_existing.requested_outcome IS DISTINCT FROM v_outcome
  OR v_existing.evidence_note IS DISTINCT FROM v_note
  OR v_existing.officer_uid IS DISTINCT FROM v_officer
  OR v_existing.officer_role IS DISTINCT FROM v_role
  OR v_existing.occurred_at IS DISTINCT FROM v_occurred
  OR v_existing.typed_command IS DISTINCT FROM v_typed_command
  OR v_existing.validated_projection IS DISTINCT FROM v_projection THEN
  RAISE EXCEPTION 'CONFLICTING_OFFICE_CORRECTION_REPLAY';
 END IF;
 IF v_typed_command IS NOT NULL AND v_existing.claimed_by IS NOT NULL THEN
  IF NOT EXISTS(SELECT 1 FROM public.taxpay_correction_inquiries i
    WHERE i.inquiry_id=v_case AND i.requester_uid=v_existing.claimed_by AND i.original_payment_id=v_payment
     AND i.origin_system='OFFICE_SQL' AND i.office_review_state='APPROVED' AND i.applied_correction=v_projection
     AND i.office_typed_correction=v_typed_command->'typedCorrection') THEN
    RAISE EXCEPTION 'OFFICE_INITIATION_CLAIM_CONFLICT';
  END IF;
  RETURN jsonb_build_object('messageId',v_case,'stored',true,'ownerLinked',true,'reviewState','APPROVED','appliedCorrection',v_projection);
 END IF;
 -- A pending inbox row is not an applied correction or final typed ACK.
 RETURN pg_catalog.jsonb_build_object('messageId',v_case,'stored',true,
  'ownerLinked',v_existing.claimed_by IS NOT NULL);
END;
$receive$;
CREATE OR REPLACE FUNCTION public.taxpay_enqueue_correction_submission()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $outbox$
BEGIN
 -- An applied typed Office case is confirmed by the original command ACK;
 -- do not echo a second false pending taxpayer submission to Office.
 IF NEW.origin_system='OFFICE_SQL' AND NEW.office_typed_correction IS NOT NULL
    AND NEW.applied_correction IS NOT NULL THEN RETURN NEW; END IF;
 INSERT INTO payment_sync.correction_outbox(inquiry_id,event_payload)
 VALUES(NEW.inquiry_id,pg_catalog.jsonb_build_object(
  'originalReference',NEW.original_reference,
  'originalPaymentId',NEW.original_payment_id,
  'originalPaymentKind',NEW.original_payment_kind,
  'targetAllocationId',NEW.target_allocation_id,
  'caseKind',NEW.case_kind,'originSystem',NEW.origin_system,
  'reason',NEW.reason,'evidenceNote',NEW.evidence_note,
  'requestedOutcome',NEW.requested_outcome,
  'evidenceState',NEW.evidence_state,
  'claimantVerified',NEW.claimant_verified,
  'originalReceiptVerified',NEW.original_receipt_verified,
  'mayChangeFinancialRecords',NEW.may_change_financial_records,
  'changeKind',NEW.change_kind,'oldValue',NEW.old_value,
  'newValue',NEW.new_value,'createdAt',NEW.created_at
 ));
 RETURN NEW;
END;
$outbox$;
CREATE OR REPLACE FUNCTION public.taxpay_claim_office_initiated_corrections(p_limit integer DEFAULT 20)
RETURNS integer LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO ''
AS $claim$
DECLARE v_actor uuid:=auth.uid();v_case payment_sync.office_initiated_correction_inbox%ROWTYPE;
 v_owner boolean;v_alloc_count bigint;v_alloc text;v_claimed integer:=0;
 v_projection jsonb;v_typed jsonb;v_target text;
BEGIN
 IF v_actor IS NULL THEN RAISE EXCEPTION 'AUTHENTICATED_ACCOUNT_REQUIRED' USING ERRCODE='42501'; END IF;
 IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 50 THEN
  RAISE EXCEPTION 'Invalid Office initiation claim limit';
 END IF;
 FOR v_case IN
  SELECT q.* FROM payment_sync.office_initiated_correction_inbox q
  WHERE q.claimed_by IS NULL
    AND EXISTS(
      SELECT 1 FROM public.sim_payment_account_bindings b
      JOIN public.taxpay_taxpayer_registration_profiles p
        ON p.account_id=b.user_id
      WHERE b.owner_uid=v_actor AND p.tin=q.taxpayer_tin
    )
  ORDER BY q.occurred_at,q.case_id LIMIT p_limit FOR UPDATE SKIP LOCKED
 LOOP
  -- Never accept a typed TIN alone as account ownership.
  IF (SELECT count(DISTINCT b.user_id) FROM public.sim_payment_account_bindings b
      JOIN public.taxpay_taxpayer_registration_profiles p ON p.account_id=b.user_id
      WHERE b.owner_uid=v_actor AND p.tin=v_case.taxpayer_tin)<>1 THEN CONTINUE; END IF;
  SELECT EXISTS(
   SELECT 1 FROM public.taxpay_story1_payment_owners o
   WHERE o.payment_id=v_case.source_payment_id AND o.owner_uid=v_actor
  ) INTO v_owner;
  SELECT count(*), (pg_catalog.array_agg(a.line->>'allocationId'))[1]
   INTO v_alloc_count,v_alloc
   FROM demo_payment.story_payments p
   CROSS JOIN LATERAL pg_catalog.jsonb_array_elements(
    CASE WHEN pg_catalog.jsonb_typeof(p.data#>'{details,allocations}')='array'
      THEN p.data#>'{details,allocations}' ELSE '[]'::jsonb END
   ) a(line)
   WHERE p.id=v_case.source_payment_id AND a.line->>'taxpayerTin'=v_case.taxpayer_tin;
  v_projection:=NULL;v_typed:=NULL;v_target:=NULL;
  IF v_case.typed_command IS NOT NULL THEN
   -- A globally ambiguous TIN binding must not be resolved by a race.
   IF (SELECT count(*) FROM public.sim_payment_account_bindings b
       JOIN public.taxpay_taxpayer_registration_profiles p ON p.account_id=b.user_id
       WHERE p.tin=v_case.taxpayer_tin)<>1 THEN CONTINUE; END IF;
   v_typed:=v_case.typed_command->'typedCorrection';
   v_projection:=payment_sync.authenticated_typed_office_projection(v_case.typed_command);
   IF v_projection IS DISTINCT FROM v_case.validated_projection THEN RAISE EXCEPTION 'OFFICE_INITIATION_CLAIM_CONFLICT'; END IF;
   v_target:=v_typed->>'allocationId';
  ELSE
   -- Preserve original legacy owner/unique-allocation behavior.
   IF NOT v_owner AND (v_alloc_count<>1 OR v_alloc IS NULL) THEN CONTINUE; END IF;
   v_target:=CASE WHEN v_owner THEN NULL ELSE v_alloc END;
  END IF;
  INSERT INTO public.taxpay_correction_inquiries(
    inquiry_id,requester_uid,original_reference,reason,requested_outcome,
    case_kind,evidence_note,target_allocation_id,origin_system,created_at,
    office_review_state,office_review_updated_at,applied_correction,office_typed_correction)
  VALUES(v_case.case_id,v_actor,v_case.original_reference,v_case.reason,
    v_case.requested_outcome,'CORRECTION_REVIEW',v_case.evidence_note,v_target,
    'OFFICE_SQL',v_case.occurred_at,
    CASE WHEN v_projection IS NULL THEN 'PENDING_OFFICER' ELSE 'APPROVED' END,
    CASE WHEN v_projection IS NULL THEN now() ELSE v_case.occurred_at END,v_projection,v_typed)
  ON CONFLICT(inquiry_id) DO NOTHING;
  IF NOT EXISTS(
    SELECT 1 FROM public.taxpay_correction_inquiries i
    WHERE i.inquiry_id=v_case.case_id AND i.requester_uid=v_actor
      AND i.original_payment_id=v_case.source_payment_id
      AND i.origin_system='OFFICE_SQL'
      AND i.applied_correction IS NOT DISTINCT FROM v_projection
      AND i.office_typed_correction IS NOT DISTINCT FROM v_typed
  ) THEN RAISE EXCEPTION 'OFFICE_INITIATION_CLAIM_CONFLICT'; END IF;
  UPDATE payment_sync.office_initiated_correction_inbox
  SET claimed_by=v_actor,claimed_at=now()
  WHERE case_id=v_case.case_id AND claimed_by IS NULL;
  INSERT INTO public.taxpay_in_app_notifications(
    recipient_uid,request_id,event_id,message_code,is_read,
    correction_inquiry_id,correction_decision_id)
  VALUES(v_actor,NULL,NULL,'CORRECTION_OFFICE_INITIATED',false,v_case.case_id,NULL)
  ON CONFLICT(correction_inquiry_id)
   WHERE message_code='CORRECTION_OFFICE_INITIATED' DO NOTHING;
  v_claimed:=v_claimed+1;
 END LOOP;
 RETURN v_claimed;
END;
$claim$;
CREATE OR REPLACE FUNCTION public.taxpay_correction_my_history(p_limit integer DEFAULT 50)
RETURNS TABLE (
  inquiry_id uuid,
  event_id uuid,
  event_kind text,
  revision integer,
  action_code text,
  actor_role text,
  source_system text,
  previous_state text,
  next_state text,
  reason text,
  occurred_at timestamptz,
  actor_uid uuid,
  original_payment_id uuid
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  IF v_actor IS NULL THEN
    RAISE EXCEPTION 'AUTHENTICATED_USER_REQUIRED' USING ERRCODE='42501';
  END IF;
  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Invalid correction history limit';
  END IF;

  RETURN QUERY
  WITH owner_inquiries AS (
    SELECT i.inquiry_id,i.created_at,i.reason,i.requester_uid,i.original_payment_id,
      i.origin_system,i.office_typed_correction,office.officer_uid AS initiating_officer_uid,office.officer_role AS initiating_officer_role
    FROM public.taxpay_correction_inquiries i
    LEFT JOIN payment_sync.office_initiated_correction_inbox office ON office.case_id=i.inquiry_id
    WHERE i.requester_uid=v_actor
    ORDER BY i.created_at DESC,i.inquiry_id DESC
    LIMIT p_limit
  ),
  decision_events AS (
    SELECT d.inquiry_id,d.message_id,
      CASE d.previous_state
        WHEN 'PENDING_OFFICER' THEN 2
        WHEN 'MAKER_ACKNOWLEDGED' THEN 3
        WHEN 'REVIEWER_VERIFIED' THEN 4
      END::integer AS revision,
      d.action_code,d.officer_role,d.previous_state,d.next_state,d.reason,d.created_at,
      d.officer_uid,i.original_payment_id
    FROM public.taxpay_correction_review_decisions d
    JOIN owner_inquiries i ON i.inquiry_id=d.inquiry_id
  ),
  history AS (
    SELECT i.inquiry_id,i.inquiry_id AS event_id,
      CASE WHEN i.origin_system='OFFICE_SQL' THEN 'OFFICE_INITIATED' ELSE 'INQUIRY_SUBMITTED' END::text AS event_kind,
      1::integer AS revision,
      CASE WHEN i.origin_system='OFFICE_SQL' THEN 'OFFICE_INITIATED' ELSE 'SUBMITTED' END::text AS action_code,
      CASE WHEN i.origin_system='OFFICE_SQL' THEN i.initiating_officer_role ELSE 'TAXPAYER' END::text AS actor_role,
      i.origin_system::text AS source_system,NULL::text AS previous_state,
      CASE WHEN i.office_typed_correction IS NOT NULL THEN 'APPROVED' ELSE 'PENDING_OFFICER' END::text AS next_state,i.reason,i.created_at AS occurred_at,
      CASE WHEN i.origin_system='OFFICE_SQL' THEN i.initiating_officer_uid ELSE i.requester_uid END AS actor_uid,i.original_payment_id
    FROM owner_inquiries i
    UNION ALL
    SELECT d.inquiry_id,d.message_id,'OFFICE_DECISION'::text,d.revision,
      d.action_code,d.officer_role,'OFFICE_SQL'::text,d.previous_state,
      d.next_state,d.reason,d.created_at,d.officer_uid,d.original_payment_id
    FROM decision_events d
  )
  SELECT h.inquiry_id,h.event_id,h.event_kind,h.revision,h.action_code,
    h.actor_role,h.source_system,h.previous_state,h.next_state,h.reason,h.occurred_at,
    h.actor_uid,h.original_payment_id
  FROM history h
  ORDER BY h.occurred_at,h.revision,h.event_id;
END;
$function$;
-- Office already uses the active source's dedicated signed command endpoint.
-- Route an authenticated source through that existing RPC only after the
-- preview ownership check fails and a real account binding exists.
CREATE OR REPLACE FUNCTION public.taxpay_demo_correction_office_initiation(p_command jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_id uuid; v_payment_id uuid; v_actor uuid; v_role text; v_reference text; v_tin text;
 v_reason text; v_outcome text; v_evidence text; v_p demo_payment.story_payments%rowtype;
 v_demo text; v_matches integer; v_details jsonb; v_snapshot jsonb; v_alloc jsonb; v_alloc_index integer;
 v_alloc_id text; v_count integer; v_year text; v_circle text; v_head text;
 v_typed jsonb; v_allocs jsonb; v_items jsonb; v_lines jsonb; v_snap_alloc jsonb;
 v_new_year text; v_new_circle text; v_new_head text; v_year_normal text; v_new_year_normal text;
 v_applied jsonb;
 v_row taxpay_guest_private.story_correction_requests%rowtype;
begin
 if p_command->>'schemaVersion' is distinct from '1.0.0' or p_command->>'origin' is distinct from 'OFFICE_SQL'
 or p_command->>'sourceProject' is distinct from 'v2' or p_command->>'simulationOnly' is distinct from 'true'
 or p_command->>'commandType' is distinct from 'OFFICE_CORRECTION_INITIATED' then raise exception 'INVALID_OFFICE_INITIATION'; end if;
 v_id:=(p_command->>'requestId')::uuid; v_payment_id:=(p_command->>'sourcePaymentId')::uuid;
 v_actor:=(p_command->>'officerUid')::uuid; v_role:=p_command->>'officerRole';
 v_reference:=p_command->>'originalReference'; v_tin:=p_command->>'taxpayerTin';
 v_reason:=btrim(p_command->>'reason');v_outcome:=btrim(p_command->>'requestedOutcome');v_evidence:=p_command->>'evidenceNote';
 if v_id is null or v_id::text is distinct from p_command->>'messageId' or v_payment_id is null or v_actor is null
 or v_role is distinct from 'SUPER_ADMIN' or v_actor is distinct from 'a05f8fc6-a134-4a43-9b94-54881d858783'::uuid or v_reference is null or length(v_reference) not between 6 and 80
 or v_tin is null or v_tin !~ '^[0-9]{12,13}$'
 or v_reason is null or length(v_reason) not between 10 and 1000
 or v_outcome is null or length(v_outcome) not between 10 and 600
 or (v_evidence is null and not (p_command ? 'typedCorrection'))
 or (v_evidence is not null and (length(btrim(v_evidence)) not between 10 and 2000 or octet_length(v_evidence)>8000))
 or octet_length(v_reason)>4000 then raise exception 'INVALID_OFFICE_INITIATION'; end if;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_id::text,0));
 IF EXISTS(SELECT 1 FROM payment_sync.office_initiated_correction_inbox q WHERE q.case_id=v_id)
 THEN RETURN public.taxpay_correction_receive_office_initiation(p_command); END IF;
 select * into v_p from demo_payment.story_payments where id=v_payment_id;
 if not found then return jsonb_build_object('messageId',v_id,'stored',false,'sourceAbsent',true); end if;
 if v_p.status is distinct from 'SIMULATED_SUCCESS' or v_p.data->>'origin' is distinct from 'TAXPAY_UI'
 or not exists(select 1 from taxpay_guest_private.demo_profiles payer
 where payer.demo_id=v_p.data#>>'{details,payerId}' and (payer.payment_session_id=v_p.session_id or exists(
 select 1 from taxpay_guest_private.demo_story_session_links link where link.demo_id=payer.demo_id and link.legacy_session_id=v_p.session_id
 and not exists(select 1 from demo_payment.story_payments unverified where unverified.session_id=link.legacy_session_id
 and (unverified.data->>'origin' is distinct from 'TAXPAY_UI' or unverified.data#>>'{details,payerId}' is distinct from payer.demo_id)))))
 then
  -- Preserve the existing verified preview-owner path. An exact authenticated
  -- TIN binding may instead use the signed inbox, without setting auth.uid().
  -- No fallback on conflicting/invalid preview data or an absent payment.
  IF p_command ? 'typedCorrection' AND v_p.status='SIMULATED_SUCCESS'
    AND v_p.data->>'origin'='TAXPAY_UI'
    AND NOT EXISTS(SELECT 1 FROM taxpay_guest_private.story_correction_requests q WHERE q.id=v_id)
    AND EXISTS(SELECT 1 FROM public.sim_payment_account_bindings b
      JOIN public.taxpay_taxpayer_registration_profiles reg ON reg.account_id=b.user_id WHERE reg.tin=v_tin)
  THEN RETURN public.taxpay_correction_receive_office_initiation(p_command); END IF;
  raise exception 'OFFICE_INITIATION_SOURCE_UNVERIFIED'; end if;
 v_details:=v_p.data->'details';v_snapshot:=coalesce(v_details->'receiptSnapshot','{}'::jsonb);
 if v_reference is distinct from v_payment_id::text and v_reference is distinct from v_details->>'receiptReference'
 and v_reference is distinct from v_snapshot->>'challanNo' then raise exception 'OFFICE_INITIATION_REFERENCE_MISMATCH'; end if;
 select count(*),min(p.demo_id) into v_matches,v_demo from taxpay_guest_private.demo_profiles p
 cross join lateral (select substring(p.demo_id from 5)::integer as n) u
 left join public.taxpay_taxpayer_registration_profiles reg on reg.account_id=p.demo_id
 where v_tin in (reg.tin,
 case when u.n between 1 and 9 then repeat(u.n::text,12) when u.n=10 then repeat('0',12) else '9090000000'||lpad(u.n::text,2,'0') end,
 case when u.n between 1 and 9 then repeat(u.n::text,13) when u.n=10 then '1010101010101' else '90000000000'||lpad(u.n::text,2,'0') end);
 if v_matches<>1 then raise exception 'OFFICE_INITIATION_RECIPIENT_UNBOUND'; end if;
 -- Exact signed allocation and current values are checked against the
 -- originating immutable payment, not the Office copy or free-text outcome.
 v_typed:=p_command->'typedCorrection';
 IF p_command ? 'typedCorrection' THEN
  IF jsonb_typeof(v_typed) IS DISTINCT FROM 'object' OR
     NOT(v_typed ?& ARRAY['allocationIndex','allocationId','currentAY','currentCircle','currentHeadCode','proposedAY','proposedCircle','proposedHeadCode']) OR
     (SELECT count(*) FROM jsonb_object_keys(v_typed))<>8 OR
     EXISTS(SELECT 1 FROM jsonb_each(v_typed) e WHERE e.key NOT IN ('allocationIndex','allocationId') AND jsonb_typeof(e.value)<>'string') OR
     jsonb_typeof(v_typed->'allocationIndex') NOT IN ('number','null') OR
     jsonb_typeof(v_typed->'allocationId') NOT IN ('string','null') THEN
   RAISE EXCEPTION 'INVALID_OFFICE_TYPED_CORRECTION';
  END IF;
  v_allocs:=case when jsonb_typeof(v_details->'allocations')='array' then v_details->'allocations' else '[]'::jsonb end;
  v_items:=case when jsonb_typeof(v_snapshot->'allocationItems')='array' then v_snapshot->'allocationItems' else '[]'::jsonb end;
  v_lines:=case when jsonb_typeof(v_details->'lines')='array' then v_details->'lines' else '[]'::jsonb end;
  v_count:=greatest(jsonb_array_length(v_allocs),jsonb_array_length(v_items),jsonb_array_length(v_lines));
  IF v_typed->>'allocationIndex' IS NOT NULL THEN
   IF v_typed->>'allocationIndex' !~ ('^[0-9]{1,6}'||chr(36)) THEN RAISE EXCEPTION 'INVALID_OFFICE_CORRECTION_ALLOCATION'; END IF;
   v_alloc_index:=(v_typed->>'allocationIndex')::integer;
  END IF;
  IF (v_count=0 AND v_alloc_index IS NOT NULL) OR (v_count>0 AND (v_alloc_index IS NULL OR v_alloc_index>=v_count)) THEN
   RAISE EXCEPTION 'INVALID_OFFICE_CORRECTION_ALLOCATION';
  END IF;
  v_alloc:=v_allocs->v_alloc_index;v_snap_alloc:=v_items->v_alloc_index;
  v_alloc_id:=nullif(coalesce(v_alloc->>'allocationId',v_snap_alloc->>'allocationId'),'');
  IF v_typed->>'allocationId' IS DISTINCT FROM v_alloc_id OR
     (v_count>1 AND (v_alloc_id IS NULL OR (v_alloc IS NULL AND v_snap_alloc IS NULL))) THEN
   RAISE EXCEPTION 'INVALID_OFFICE_CORRECTION_ALLOCATION';
  END IF;
  IF coalesce(nullif(v_alloc->>'taxpayerTin',''),nullif(v_snap_alloc->>'taxpayerTin',''),
     CASE WHEN v_count<=1 THEN nullif(v_details->>'taxpayerTin','') END) IS DISTINCT FROM v_tin THEN
   RAISE EXCEPTION 'OFFICE_INITIATION_RECIPIENT_MISMATCH';
  END IF;
  v_year:=coalesce(nullif(v_alloc->>'assessmentYear',''),nullif(v_snap_alloc->>'assessmentYear',''),
    nullif(v_lines->v_alloc_index->>'assessmentYear',''),nullif(v_snapshot->>'assessmentYear',''),nullif(v_details->>'assessmentYear',''),'');
  v_circle:=coalesce(v_snapshot->>'taxCircle',v_details->>'taxCircle','');
  v_head:=coalesce(nullif(v_snap_alloc->>'economicCode',''),nullif(v_lines->v_alloc_index->>'economicCode',''),
    nullif(v_snapshot->'items'->v_alloc_index->>'economicCode',''),
    CASE WHEN v_count<=1 THEN nullif(v_snapshot#>>'{items,0,economicCode}','') END,'');
  IF (v_typed->>'currentAY',v_typed->>'currentCircle',v_typed->>'currentHeadCode') IS DISTINCT FROM (v_year,v_circle,v_head) THEN
   RAISE EXCEPTION 'OFFICE_CORRECTION_STALE_VALUES';
  END IF;
  v_new_year:=btrim(v_typed->>'proposedAY');v_new_circle:=btrim(v_typed->>'proposedCircle');v_new_head:=btrim(v_typed->>'proposedHeadCode');
  IF (v_new_year IS DISTINCT FROM v_year AND v_new_year !~ ('^[0-9]{4}-([0-9]{2}|[0-9]{4})'||chr(36))) OR
     length(v_new_circle)>120 OR length(v_new_head)>120 OR
     (v_new_circle='' AND v_circle<>'') OR (v_new_head='' AND v_head<>'') THEN RAISE EXCEPTION 'INVALID_OFFICE_TYPED_CORRECTION'; END IF;
  v_year_normal:=case when v_year ~ ('^[0-9]{4}-[0-9]{2}'||chr(36)) then left(v_year,5)||left(v_year,2)||right(v_year,2) else v_year end;
  v_new_year_normal:=case when v_new_year ~ ('^[0-9]{4}-[0-9]{2}'||chr(36)) then left(v_new_year,5)||left(v_new_year,2)||right(v_new_year,2) else v_new_year end;
  IF (v_year_normal,v_circle,v_head) IS NOT DISTINCT FROM (v_new_year_normal,v_new_circle,v_new_head) THEN
   RAISE EXCEPTION 'CORRECTION_NO_CHANGE';
  END IF;
  v_applied:=jsonb_build_object('paymentId',v_payment_id,'allocationIndex',v_alloc_index,'allocationId',v_alloc_id,
   'assessmentYear',v_new_year,'circle',v_new_circle,'headCode',v_new_head,'sourceProject','v2','decisionMessageId',v_id);
  INSERT INTO taxpay_guest_private.story_correction_requests(id,demo_id,payment_id,request_key,allocation_index,allocation_id,
    original_reference,current_year,proposed_year,current_circle,proposed_circle,current_head,proposed_head,reason,office_initiation,
    office_sync_state,office_ack_at,review_state,review_updated_at,review_reason,applied_correction)
  VALUES(v_id,v_demo,v_payment_id,v_id,v_alloc_index,v_alloc_id,v_reference,v_year,v_new_year,v_circle,v_new_circle,v_head,v_new_head,
    v_reason,p_command,'ACKNOWLEDGED',now(),'APPROVED',now(),v_reason,v_applied)
  ON CONFLICT DO NOTHING;
  SELECT * INTO v_row FROM taxpay_guest_private.story_correction_requests WHERE id=v_id;
  IF NOT FOUND OR v_row.demo_id IS DISTINCT FROM v_demo OR v_row.office_initiation IS DISTINCT FROM p_command
    OR v_row.applied_correction IS DISTINCT FROM v_applied THEN RAISE EXCEPTION 'OFFICE_INITIATION_CONFLICT'; END IF;
  RETURN jsonb_build_object('messageId',v_id,'stored',true,'ownerLinked',true,'reviewState','APPROVED','appliedCorrection',v_applied);
 END IF;
 -- Unchanged historical free-text path, never presented as applied.
 select count(*) into v_count from jsonb_array_elements(case when jsonb_typeof(v_details->'allocations')='array' then v_details->'allocations' else '[]'::jsonb end) a where a->>'taxpayerTin'=v_tin;
 if v_count=1 then
 select a.value,(a.ordinality-1)::integer into v_alloc,v_alloc_index
 from jsonb_array_elements(v_details->'allocations') with ordinality a(value,ordinality) where a.value->>'taxpayerTin'=v_tin;
 v_alloc_id:=nullif(v_alloc->>'allocationId','');
 elsif v_count=0 and (jsonb_typeof(v_details->'allocations')='array' or v_details->>'taxpayerTin' is distinct from v_tin) then
 raise exception 'OFFICE_INITIATION_RECIPIENT_MISMATCH'; end if;
 -- A multiple-allocation case is explicitly payment-level, not an invented allocation.
 v_year:=coalesce(v_alloc->>'assessmentYear',v_snapshot->>'assessmentYear',v_details->>'assessmentYear','');
 v_circle:=coalesce(v_snapshot->>'taxCircle',v_details->>'taxCircle','');
 v_head:=coalesce(v_alloc->>'economicCode',case when v_count=0 then v_snapshot#>>'{items,0,economicCode}' end,'');
 insert into taxpay_guest_private.story_correction_requests(id,demo_id,payment_id,request_key,allocation_index,allocation_id,
 original_reference,current_year,proposed_year,current_circle,proposed_circle,current_head,proposed_head,reason,office_initiation)
 values(v_id,v_demo,v_payment_id,v_id,v_alloc_index,v_alloc_id,v_reference,v_year,v_year,v_circle,v_circle,v_head,v_head,v_reason,p_command)
 on conflict do nothing;
 select * into v_row from taxpay_guest_private.story_correction_requests where id=v_id;
 if not found or v_row.demo_id is distinct from v_demo or v_row.office_initiation is distinct from p_command
 then raise exception 'OFFICE_INITIATION_CONFLICT'; end if;
 return jsonb_build_object('messageId',v_id,'stored',true,'ownerLinked',true);
end;
$$;

REVOKE ALL ON FUNCTION public.taxpay_demo_correction_office_initiation(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.taxpay_demo_correction_office_initiation(jsonb) TO service_role;
COMMIT;
