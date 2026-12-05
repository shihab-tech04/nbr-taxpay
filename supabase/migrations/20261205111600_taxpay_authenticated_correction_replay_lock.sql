-- G02: serialize authenticated correction decision replay with inquiry state.
-- Follow-up to 20261204130000; preserve prior migrations, roles, history,
-- payload shape, financial immutability and existing RPC grants.
BEGIN;
CREATE OR REPLACE FUNCTION public.taxpay_correction_record_office_decision(p_command jsonb)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE
  v_message uuid; v_inquiry uuid; v_actor uuid; v_idempotency uuid;
  v_role text; v_action text; v_reason text; v_expected text;
  v_fingerprint text; v_old_state text; v_new_state text; v_revision integer;
  v_previous public.taxpay_correction_review_decisions%ROWTYPE;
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
    RETURN pg_catalog.jsonb_build_object('messageId',v_message,'stored',true,
      'duplicate',true,'reviewState',v_previous.next_state);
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

  SELECT office_review_state,office_review_revision
    INTO v_old_state,v_revision FROM public.taxpay_correction_inquiries
    WHERE inquiry_id=v_inquiry FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Correction inquiry not found'; END IF;

  -- An identical delivery may have committed while this transaction was
  -- waiting for the inquiry lock. Re-read its decision before checking
  -- the expected state. Preserve the original conflict and ACK contract.
  SELECT * INTO v_previous FROM public.taxpay_correction_review_decisions
    WHERE message_id=v_message;
  IF FOUND THEN
    IF v_previous.payload_fingerprint <> v_fingerprint THEN
      RAISE EXCEPTION 'Conflicting correction review replay';
    END IF;
    RETURN pg_catalog.jsonb_build_object('messageId',v_message,'stored',true,
      'duplicate',true,'reviewState',v_previous.next_state);
  END IF;

  IF v_expected IS DISTINCT FROM v_old_state THEN
    RAISE EXCEPTION 'Correction review state changed';
  END IF;

  IF v_role='SUPER_ADMIN' THEN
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

  INSERT INTO public.taxpay_correction_review_decisions(
    message_id,inquiry_id,idempotency_key,payload_fingerprint,officer_uid,
    officer_role,action_code,reason,previous_state,next_state)
  VALUES(v_message,v_inquiry,v_idempotency,v_fingerprint,v_actor,
    v_role,v_action,v_reason,v_old_state,v_new_state);
  UPDATE public.taxpay_correction_inquiries SET
    office_review_state=v_new_state,
    office_review_revision=v_revision+1,
    office_review_updated_at=now()
  WHERE inquiry_id=v_inquiry;

  RETURN pg_catalog.jsonb_build_object('messageId',v_message,'stored',true,
    'duplicate',false,'reviewState',v_new_state,'revision',v_revision+1);
END;
$function$;
COMMIT;
