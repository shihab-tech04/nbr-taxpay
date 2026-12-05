-- G02 SQL-06/09/10/11/12: owner-scoped, nonfinancial applied correction projection.
-- Preserve previous migrations, financial records, signed RPC signatures and RLS.
BEGIN;
ALTER TABLE public.taxpay_correction_inquiries ADD COLUMN applied_correction jsonb;
ALTER TABLE public.taxpay_correction_inquiries ADD CONSTRAINT taxpay_auth_applied_projection_shape CHECK (
 applied_correction IS NULL OR (
   case_kind='CORRECTION_REVIEW' AND origin_system='TAXPAY_SQL'
   AND office_review_state='APPROVED' AND original_payment_id IS NOT NULL
   AND target_allocation_id IS NOT NULL AND change_kind IN ('ASSESSMENT_YEAR','CIRCLE','PAYMENT_HEAD')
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
   AND (CASE change_kind WHEN 'ASSESSMENT_YEAR' THEN applied_correction->>'assessmentYear'
     WHEN 'CIRCLE' THEN applied_correction->>'circle'
     WHEN 'PAYMENT_HEAD' THEN applied_correction->>'headCode' END = btrim(new_value)) IS TRUE
 ));
REVOKE INSERT(applied_correction), UPDATE(applied_correction) ON public.taxpay_correction_inquiries FROM PUBLIC,anon,authenticated;
COMMENT ON COLUMN public.taxpay_correction_inquiries.applied_correction IS
 'Owner-readable source-verified approved correction overlay. Original payment, evidence flags and decision history remain unchanged.';

-- Private invoker helper: the already-authorized signed receiver is its only caller.
CREATE FUNCTION payment_sync.authenticated_correction_projection(
 p_row public.taxpay_correction_inquiries,p_message uuid,p_command jsonb
) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $projection$
DECLARE
 v_details jsonb;v_snapshot jsonb;v_alloc jsonb;v_item jsonb;v_lines jsonb;
 v_count bigint;v_index integer;v_year text;v_circle text;v_head text;
 v_old text;v_new text;v_current text;v_old_norm text;v_new_norm text;v_current_norm text;
 v_host text;v_tin text;
BEGIN
 -- Verify actual source binding, not merely a caller-supplied source label.
 IF pg_catalog.to_regclass('payment_sync.bridge_config') IS NULL THEN
  RAISE EXCEPTION 'CORRECTION_SOURCE_NOT_VERIFIED';
 END IF;
 EXECUTE 'SELECT split_part(self_url,''/'',3) FROM payment_sync.bridge_config WHERE singleton' INTO v_host;
 IF v_host IS DISTINCT FROM 'gmuhitmaynfhipcvbvkh.supabase.co'
  OR (p_command ? 'sourceProject' AND p_command->>'sourceProject' IS DISTINCT FROM 'v2') THEN
  RAISE EXCEPTION 'CORRECTION_SOURCE_NOT_VERIFIED';
 END IF;
 SELECT p.data->'details' INTO v_details FROM demo_payment.story_payments p
 WHERE p.id=(p_row).original_payment_id AND p.status='SIMULATED_SUCCESS'
   AND p.data->>'origin'='TAXPAY_UI'
   AND ((p_row).original_reference=p.id::text
      OR (p_row).original_reference=p.data#>>'{details,receiptReference}'
      OR (p_row).original_reference=p.data#>>'{details,receiptSnapshot,challanNo}');
 IF NOT FOUND THEN RAISE EXCEPTION 'CORRECTION_ORIGINAL_PAYMENT_NOT_LINKED'; END IF;
 IF jsonb_typeof(v_details->'allocations') IS DISTINCT FROM 'array' THEN
  RAISE EXCEPTION 'CORRECTION_TARGET_ALLOCATION_INVALID';
 END IF;
 SELECT count(*),min((a.ordinality-1)::integer) INTO v_count,v_index
 FROM jsonb_array_elements(v_details->'allocations') WITH ORDINALITY a(line,ordinality)
 WHERE a.line->>'allocationId'=(p_row).target_allocation_id;
 IF v_count<>1 THEN RAISE EXCEPTION 'CORRECTION_TARGET_ALLOCATION_INVALID'; END IF;
 v_alloc:=v_details->'allocations'->v_index;
 v_tin:=v_alloc->>'taxpayerTin';
 -- Recheck the intake's established payer or exact bound recipient entitlement.
 IF NOT EXISTS(SELECT 1 FROM public.taxpay_story1_payment_owners o
      WHERE o.payment_id=(p_row).original_payment_id AND o.owner_uid=(p_row).requester_uid)
    AND NOT EXISTS(SELECT 1 FROM public.sim_payment_account_bindings b
      JOIN public.taxpay_taxpayer_registration_profiles r ON r.account_id=b.user_id
      WHERE b.owner_uid=(p_row).requester_uid AND r.tin=v_tin) THEN
  RAISE EXCEPTION 'CORRECTION_ORIGINAL_PAYMENT_NOT_LINKED';
 END IF;
 v_snapshot:=coalesce(v_details->'receiptSnapshot','{}'::jsonb);
 IF jsonb_typeof(v_snapshot->'allocationItems')='array' AND jsonb_array_length(v_snapshot->'allocationItems')>0 THEN
  SELECT count(*) INTO v_count FROM jsonb_array_elements(v_snapshot->'allocationItems') e
   WHERE e->>'allocationId'=(p_row).target_allocation_id;
  IF v_count<>1 THEN RAISE EXCEPTION 'CORRECTION_TARGET_ALLOCATION_INVALID'; END IF;
 END IF;
 v_item:=v_snapshot->'allocationItems'->v_index;
 v_lines:=v_details->'lines';
 IF v_item IS NOT NULL AND v_item->>'allocationId' IS DISTINCT FROM (p_row).target_allocation_id THEN
  RAISE EXCEPTION 'CORRECTION_TARGET_ALLOCATION_INVALID';
 END IF;
 -- Use the existing preview source field extraction for this exact allocation.
 -- Payment-level fallback for line-specific fields is permitted only for one line.
 v_year:=coalesce(nullif(v_alloc->>'assessmentYear',''),nullif(v_item->>'assessmentYear',''),
   nullif(v_lines->v_index->>'assessmentYear',''),
   CASE WHEN jsonb_array_length(v_details->'allocations')=1 THEN coalesce(nullif(v_snapshot->>'assessmentYear',''),nullif(v_details->>'assessmentYear','')) END,'');
 v_circle:=coalesce(v_snapshot->>'taxCircle',v_details->>'taxCircle','');
 v_head:=coalesce(nullif(v_item->>'economicCode',''),nullif(v_lines->v_index->>'economicCode',''),
   nullif(v_alloc->>'economicCode',''),CASE WHEN jsonb_array_length(v_details->'allocations')=1 THEN nullif(v_snapshot#>>'{items,0,economicCode}','') END,'');
 v_current:=CASE (p_row).change_kind WHEN 'ASSESSMENT_YEAR' THEN v_year WHEN 'CIRCLE' THEN v_circle WHEN 'PAYMENT_HEAD' THEN v_head END;
 v_old:=btrim((p_row).old_value);v_new:=btrim((p_row).new_value);
 IF v_current IS NULL OR v_current='' OR v_old IS NULL OR v_new IS NULL OR length(v_new) NOT BETWEEN 1 AND 120 THEN
  RAISE EXCEPTION 'INVALID_CORRECTION_REQUEST';
 END IF;
 IF (p_row).change_kind='ASSESSMENT_YEAR' THEN
  -- Match the established preview syntax and no-change normalization.
  IF v_new !~ '^[0-9]{4}-([0-9]{2}|[0-9]{4})$' THEN RAISE EXCEPTION 'INVALID_CORRECTION_REQUEST'; END IF;
  v_current_norm:=CASE WHEN v_current ~ '^[0-9]{4}-[0-9]{2}$' THEN left(v_current,5)||left(v_current,2)||right(v_current,2) ELSE v_current END;
  v_old_norm:=CASE WHEN v_old ~ '^[0-9]{4}-[0-9]{2}$' THEN left(v_old,5)||left(v_old,2)||right(v_old,2) ELSE v_old END;
  v_new_norm:=CASE WHEN v_new ~ '^[0-9]{4}-[0-9]{2}$' THEN left(v_new,5)||left(v_new,2)||right(v_new,2) ELSE v_new END;
  IF v_old_norm IS DISTINCT FROM v_current_norm THEN RAISE EXCEPTION 'CORRECTION_STALE_VALUES'; END IF;
  IF v_new_norm=v_current_norm THEN RAISE EXCEPTION 'CORRECTION_NO_CHANGE'; END IF;
  v_year:=v_new;
 ELSE
  IF v_old IS DISTINCT FROM v_current THEN RAISE EXCEPTION 'CORRECTION_STALE_VALUES'; END IF;
  IF lower(v_new)=lower(v_current) THEN RAISE EXCEPTION 'CORRECTION_NO_CHANGE'; END IF;
  IF (p_row).change_kind='CIRCLE' THEN v_circle:=v_new; ELSE v_head:=v_new; END IF;
 END IF;
 RETURN jsonb_build_object('paymentId',(p_row).original_payment_id,'allocationIndex',v_index,
   'allocationId',(p_row).target_allocation_id,'assessmentYear',v_year,'circle',v_circle,'headCode',v_head,
   'sourceProject','v2','decisionMessageId',p_message);
END;
$projection$;
REVOKE ALL ON FUNCTION payment_sync.authenticated_correction_projection(public.taxpay_correction_inquiries,uuid,jsonb)
 FROM PUBLIC,anon,authenticated,service_role;
CREATE OR REPLACE FUNCTION public.taxpay_correction_record_office_decision(p_command jsonb)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE
  v_message uuid; v_inquiry uuid; v_actor uuid; v_idempotency uuid;
  v_role text; v_action text; v_reason text; v_expected text;
  v_fingerprint text; v_old_state text; v_new_state text; v_revision integer;
  v_previous public.taxpay_correction_review_decisions%ROWTYPE;
  v_row public.taxpay_correction_inquiries%ROWTYPE;
  v_projection jsonb;
BEGIN
  IF p_command IS NULL OR pg_catalog.jsonb_typeof(p_command) IS DISTINCT FROM 'object'
     OR pg_catalog.octet_length(p_command::text) > 12000
     OR p_command->>'schemaVersion' IS DISTINCT FROM '1.0.0'
     OR p_command->>'commandType' IS DISTINCT FROM 'CORRECTION_REVIEW'
     OR p_command->>'origin' IS DISTINCT FROM 'OFFICE_SQL' THEN
    RAISE EXCEPTION 'Invalid correction review command';
  END IF;
  IF coalesce(p_command->>'messageId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     OR coalesce(p_command->>'requestId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     OR coalesce(p_command->>'officerUid','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     OR coalesce(p_command->>'idempotencyKey','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RAISE EXCEPTION 'Invalid correction review identifiers';
  END IF;

  v_message := (p_command->>'messageId')::uuid;
  v_inquiry := (p_command->>'requestId')::uuid;
  v_actor := (p_command->>'officerUid')::uuid;
  v_idempotency := (p_command->>'idempotencyKey')::uuid;
  v_role := p_command->>'officerRole';
  v_action := p_command->>'action';
  v_reason := nullif(pg_catalog.btrim(p_command->>'reason'),'');
  v_expected := p_command->>'expectedReviewState';
  v_fingerprint := pg_catalog.md5(p_command::text);

  IF v_role IS NULL OR v_action IS NULL OR v_reason IS NULL OR length(v_reason) NOT BETWEEN 5 AND 1000 THEN
    RAISE EXCEPTION 'Invalid correction review action';
  END IF;

  SELECT * INTO v_previous FROM public.taxpay_correction_review_decisions
    WHERE message_id=v_message;
  IF FOUND THEN
    IF v_previous.payload_fingerprint <> v_fingerprint THEN
      RAISE EXCEPTION 'Conflicting correction review replay';
    END IF;
    SELECT i.applied_correction INTO v_projection FROM public.taxpay_correction_inquiries i
      WHERE i.inquiry_id=v_previous.inquiry_id
        AND i.applied_correction->>'decisionMessageId'=v_message::text;
    RETURN pg_catalog.jsonb_build_object('messageId',v_message,'stored',true,
      'duplicate',true,'reviewState',v_previous.next_state)
      || CASE WHEN v_projection IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('appliedCorrection',v_projection) END;
  END IF;

  IF NOT (
       (v_role='MAKER' AND v_action='MAKER_ACKNOWLEDGE') OR
       (v_role='REVIEWER' AND v_action='REVIEWER_VERIFY') OR
       (v_role='APPROVER' AND v_action='APPROVER_CLOSE') OR
       (v_role IN ('REVIEWER','APPROVER') AND v_action='REJECT') OR
       (v_role='SUPER_ADMIN' AND v_action IN ('APPROVE','REJECT'))
     ) THEN
    RAISE EXCEPTION 'Invalid correction review action';
  END IF;

  SELECT * INTO v_row FROM public.taxpay_correction_inquiries
    WHERE inquiry_id=v_inquiry FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Correction inquiry not found'; END IF;
  v_old_state:=v_row.office_review_state;
  v_revision:=v_row.office_review_revision;

  -- An identical delivery may have committed while this transaction was
  -- waiting for the inquiry lock. Re-read its decision before checking
  -- the expected state. Preserve the original conflict and ACK contract.
  SELECT * INTO v_previous FROM public.taxpay_correction_review_decisions
    WHERE message_id=v_message;
  IF FOUND THEN
    IF v_previous.payload_fingerprint <> v_fingerprint THEN
      RAISE EXCEPTION 'Conflicting correction review replay';
    END IF;
    SELECT i.applied_correction INTO v_projection FROM public.taxpay_correction_inquiries i
      WHERE i.inquiry_id=v_previous.inquiry_id
        AND i.applied_correction->>'decisionMessageId'=v_message::text;
    RETURN pg_catalog.jsonb_build_object('messageId',v_message,'stored',true,
      'duplicate',true,'reviewState',v_previous.next_state)
      || CASE WHEN v_projection IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('appliedCorrection',v_projection) END;
  END IF;

  IF v_expected IS DISTINCT FROM v_old_state THEN
    RAISE EXCEPTION 'Correction review state changed';
  END IF;

  IF v_role='SUPER_ADMIN' THEN
    IF v_actor IS DISTINCT FROM 'a05f8fc6-a134-4a43-9b94-54881d858783'::uuid THEN
      RAISE EXCEPTION 'Invalid correction review action';
    END IF;
    IF v_old_state NOT IN ('PENDING_OFFICER','MAKER_ACKNOWLEDGED','REVIEWER_VERIFIED') THEN
      RAISE EXCEPTION 'Correction review sequence mismatch';
    END IF;
    v_new_state := CASE v_action WHEN 'APPROVE' THEN 'APPROVED' ELSE 'REJECTED' END;
  ELSE
    v_new_state := CASE v_action
      WHEN 'MAKER_ACKNOWLEDGE' THEN 'MAKER_ACKNOWLEDGED'
      WHEN 'REVIEWER_VERIFY' THEN 'REVIEWER_VERIFIED'
      WHEN 'APPROVER_CLOSE' THEN 'APPROVER_CLOSED'
      ELSE 'REJECTED' END;
    IF (v_action='MAKER_ACKNOWLEDGE' AND v_old_state<>'PENDING_OFFICER') OR
       (v_action='REVIEWER_VERIFY' AND v_old_state<>'MAKER_ACKNOWLEDGED') OR
       (v_action='APPROVER_CLOSE' AND v_old_state<>'REVIEWER_VERIFIED') OR
       v_old_state IN ('APPROVER_CLOSED','APPROVED','REJECTED') THEN
      RAISE EXCEPTION 'Correction review sequence mismatch';
    END IF;
  END IF;

  IF (v_action='REVIEWER_VERIFY' AND EXISTS (
        SELECT 1 FROM public.taxpay_correction_review_decisions d
        WHERE d.inquiry_id=v_inquiry AND d.action_code='MAKER_ACKNOWLEDGE'
          AND d.officer_uid=v_actor)) OR
     (v_action='APPROVER_CLOSE' AND EXISTS (
        SELECT 1 FROM public.taxpay_correction_review_decisions d
        WHERE d.inquiry_id=v_inquiry
          AND d.action_code IN ('MAKER_ACKNOWLEDGE','REVIEWER_VERIFY')
          AND d.officer_uid=v_actor)) OR
     (v_action IN ('APPROVE','REJECT') AND EXISTS (
        SELECT 1 FROM public.taxpay_correction_review_decisions d
        WHERE d.inquiry_id=v_inquiry AND d.officer_uid=v_actor)) THEN
    RAISE EXCEPTION 'Correction reviewers must be separate officers';
  END IF;

  -- Legacy reference-only cases and reports retain their historical state
  -- and audit record; never fabricate a changed allocation for those cases.
  IF v_new_state='APPROVED' AND v_row.case_kind='CORRECTION_REVIEW'
     AND v_row.origin_system='TAXPAY_SQL' AND v_row.target_allocation_id IS NOT NULL
     AND v_row.change_kind IN ('ASSESSMENT_YEAR','CIRCLE','PAYMENT_HEAD') THEN
    v_projection:=payment_sync.authenticated_correction_projection(v_row,v_message,p_command);
  END IF;

  INSERT INTO public.taxpay_correction_review_decisions(
    message_id,inquiry_id,idempotency_key,payload_fingerprint,officer_uid,
    officer_role,action_code,reason,previous_state,next_state)
  VALUES(v_message,v_inquiry,v_idempotency,v_fingerprint,v_actor,
    v_role,v_action,v_reason,v_old_state,v_new_state);
  UPDATE public.taxpay_correction_inquiries SET
    office_review_state=v_new_state,
    office_review_revision=v_revision+1,
    office_review_updated_at=now(),
    applied_correction=v_projection
  WHERE inquiry_id=v_inquiry;

  RETURN pg_catalog.jsonb_build_object('messageId',v_message,'stored',true,
    'duplicate',false,'reviewState',v_new_state,'revision',v_revision+1)
    || CASE WHEN v_projection IS NULL THEN '{}'::jsonb ELSE jsonb_build_object('appliedCorrection',v_projection) END;
END;
$function$;
COMMIT;
