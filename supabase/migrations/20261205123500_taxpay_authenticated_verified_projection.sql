-- G02 SQL-06: a verified nonfinancial projection, not a mutation of the
-- original payment, allocation, receipt, credit or Treasury record.
-- Unverified, unsupported and ambiguous historical proposals remain review-only.
BEGIN;
ALTER TABLE public.taxpay_correction_inquiries ADD COLUMN applied_correction jsonb;
ALTER TABLE public.taxpay_correction_inquiries ADD CONSTRAINT taxpay_authenticated_applied_projection_check CHECK (
 applied_correction IS NULL OR (
  case_kind='CORRECTION_REVIEW' AND office_review_state='APPROVED'
  AND original_payment_id IS NOT NULL AND change_kind IN ('ASSESSMENT_YEAR','CIRCLE','PAYMENT_HEAD')
  AND (pg_catalog.jsonb_typeof(applied_correction)='object') IS TRUE
  AND (applied_correction->>'paymentId'=original_payment_id::text) IS TRUE
  AND (applied_correction->>'decisionMessageId' ~ '^[0-9a-f-]{36}$') IS TRUE
  AND (applied_correction->>'sourceProject' IN ('original','v2')) IS TRUE
  AND (pg_catalog.jsonb_typeof(applied_correction->'assessmentYear')='string') IS TRUE
  AND (pg_catalog.jsonb_typeof(applied_correction->'circle')='string') IS TRUE
  AND (pg_catalog.jsonb_typeof(applied_correction->'headCode')='string') IS TRUE
  AND (CASE change_kind WHEN 'ASSESSMENT_YEAR' THEN applied_correction->>'assessmentYear'
       WHEN 'CIRCLE' THEN applied_correction->>'circle' WHEN 'PAYMENT_HEAD' THEN applied_correction->>'headCode' END = new_value) IS TRUE
  AND (target_allocation_id IS NULL OR (applied_correction->>'allocationId'=target_allocation_id) IS TRUE)
 ));
COMMENT ON COLUMN public.taxpay_correction_inquiries.applied_correction IS
 'Source-verified, nonfinancial attribution projection for an approved exact payment/allocation. NULL means no verified applied change; existing inquiry flags and original payment remain immutable.';
-- Existing table SELECT + owner RLS is retained; no new write grant.
REVOKE INSERT(applied_correction), UPDATE(applied_correction) ON public.taxpay_correction_inquiries FROM PUBLIC,anon,authenticated;

CREATE FUNCTION payment_sync.authenticated_verified_correction_projection(p_inquiry_id uuid,p_message_id uuid,p_actor uuid,p_source text)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $projection$
DECLARE
 i public.taxpay_correction_inquiries%ROWTYPE; p demo_payment.story_payments%ROWTYPE;
 d jsonb; s jsonb; a jsonb; sa jsonb; allocations jsonb; snapshots jsonb;
 v_count integer; v_matches integer; v_index integer; v_id text;
 v_year text; v_circle text; v_head text; v_current text; v_old text; v_new text;
 v_owner boolean; v_year_normal text; v_old_normal text; v_new_normal text;
BEGIN
 -- This helper is callable only within the existing signed service receiver.
 IF p_actor IS DISTINCT FROM 'a05f8fc6-a134-4a43-9b94-54881d858783'::uuid
    OR p_source IS NULL OR p_source NOT IN ('original','v2') THEN RETURN NULL; END IF;
 SELECT * INTO i FROM public.taxpay_correction_inquiries WHERE inquiry_id=p_inquiry_id;
 IF NOT FOUND OR i.case_kind<>'CORRECTION_REVIEW' OR i.original_payment_id IS NULL
    OR i.original_payment_kind IS DISTINCT FROM 'TAXPAY_STORY_PAYMENT'
    OR i.change_kind IS NULL OR i.change_kind NOT IN ('ASSESSMENT_YEAR','CIRCLE','PAYMENT_HEAD')
    OR i.old_value IS NULL OR i.new_value IS NULL THEN RETURN NULL; END IF;
 SELECT * INTO p FROM demo_payment.story_payments WHERE id=i.original_payment_id
   AND status='SIMULATED_SUCCESS' AND data->>'origin'='TAXPAY_UI';
 IF NOT FOUND THEN RETURN NULL; END IF;
 d:=p.data->'details'; s:=coalesce(d->'receiptSnapshot','{}'::jsonb);
 IF i.original_reference IS DISTINCT FROM p.id::text AND i.original_reference IS DISTINCT FROM d->>'receiptReference'
    AND i.original_reference IS DISTINCT FROM s->>'challanNo' THEN RETURN NULL; END IF;
 SELECT EXISTS(SELECT 1 FROM public.taxpay_story1_payment_owners o
    WHERE o.payment_id=p.id AND o.owner_uid=i.requester_uid) INTO v_owner;
 allocations:=CASE WHEN jsonb_typeof(d->'allocations')='array' THEN d->'allocations' ELSE '[]'::jsonb END;
 snapshots:=CASE WHEN jsonb_typeof(s->'allocationItems')='array' THEN s->'allocationItems' ELSE '[]'::jsonb END;
 v_count:=jsonb_array_length(allocations);
 IF i.target_allocation_id IS NOT NULL THEN
   SELECT count(*) INTO v_matches FROM jsonb_array_elements(allocations) e WHERE e->>'allocationId'=i.target_allocation_id;
   IF v_matches<>1 THEN RETURN NULL; END IF;
   SELECT e.value,(e.ordinality-1)::integer INTO a,v_index
     FROM jsonb_array_elements(allocations) WITH ORDINALITY e(value,ordinality)
     WHERE e.value->>'allocationId'=i.target_allocation_id;
 ELSIF v_owner AND v_count=1 THEN a:=allocations->0;v_index:=0;
 ELSIF NOT v_owner OR v_count<>0 OR jsonb_array_length(snapshots)>1 THEN RETURN NULL;
 END IF;
 v_id:=nullif(a->>'allocationId','');
 IF v_index IS NOT NULL AND v_id IS NULL THEN RETURN NULL; END IF;
 IF NOT v_owner AND NOT EXISTS(
   SELECT 1 FROM public.sim_payment_account_bindings b
   JOIN public.taxpay_taxpayer_registration_profiles profile ON profile.account_id=b.user_id
   WHERE b.owner_uid=i.requester_uid AND profile.tin=a->>'taxpayerTin'
 ) THEN RETURN NULL; END IF;
 -- Resolve the receipt allocation by ID, never by an unverified array position.
 IF v_id IS NOT NULL THEN
   SELECT count(*) INTO v_matches FROM jsonb_array_elements(snapshots) e WHERE e->>'allocationId'=v_id;
   IF v_matches>1 THEN RETURN NULL; END IF;
   SELECT e INTO sa FROM jsonb_array_elements(snapshots) e WHERE e->>'allocationId'=v_id;
   IF jsonb_array_length(snapshots)>0 AND sa IS NULL THEN RETURN NULL; END IF;
 END IF;
 v_year:=coalesce(nullif(a->>'assessmentYear',''),nullif(sa->>'assessmentYear',''),
   CASE WHEN v_count<=1 THEN coalesce(nullif(s->>'assessmentYear',''),nullif(d->>'assessmentYear','')) END);
 v_circle:=coalesce(nullif(s->>'taxCircle',''),nullif(d->>'taxCircle',''));
 v_head:=coalesce(nullif(a->>'economicCode',''),nullif(sa->>'economicCode',''),
   CASE WHEN v_count<=1 AND jsonb_array_length(CASE WHEN jsonb_typeof(s->'items')='array' THEN s->'items' ELSE '[]'::jsonb END)=1
     THEN nullif(s#>>'{items,0,economicCode}','') END);
 IF v_year IS NULL OR v_circle IS NULL OR v_head IS NULL THEN RETURN NULL; END IF;
 v_current:=CASE i.change_kind WHEN 'ASSESSMENT_YEAR' THEN v_year WHEN 'CIRCLE' THEN v_circle ELSE v_head END;
 v_old:=btrim(i.old_value);v_new:=btrim(i.new_value);
 IF v_new IS DISTINCT FROM i.new_value OR v_new='' OR length(v_new)>120 THEN RETURN NULL; END IF;
 IF i.change_kind='ASSESSMENT_YEAR' THEN
   IF v_new !~ '^[0-9]{4}-([0-9]{2}|[0-9]{4})$' THEN RETURN NULL; END IF;
   v_year_normal:=CASE WHEN v_year ~ '^[0-9]{4}-[0-9]{2}$' THEN left(v_year,5)||left(v_year,2)||right(v_year,2) ELSE v_year END;
   v_old_normal:=CASE WHEN v_old ~ '^[0-9]{4}-[0-9]{2}$' THEN left(v_old,5)||left(v_old,2)||right(v_old,2) ELSE v_old END;
   v_new_normal:=CASE WHEN v_new ~ '^[0-9]{4}-[0-9]{2}$' THEN left(v_new,5)||left(v_new,2)||right(v_new,2) ELSE v_new END;
   IF v_old_normal IS DISTINCT FROM v_year_normal OR v_new_normal=v_year_normal THEN RETURN NULL; END IF;
   v_year:=v_new;
 ELSE
   IF v_old IS DISTINCT FROM v_current OR v_new=v_current THEN RETURN NULL; END IF;
   IF i.change_kind='CIRCLE' THEN v_circle:=v_new; ELSE v_head:=v_new; END IF;
 END IF;
 RETURN jsonb_build_object('paymentId',p.id,'allocationIndex',v_index,'allocationId',v_id,
  'assessmentYear',v_year,'circle',v_circle,'headCode',v_head,'sourceProject',p_source,'decisionMessageId',p_message_id);
END;
$projection$;
REVOKE ALL ON FUNCTION payment_sync.authenticated_verified_correction_projection(uuid,uuid,uuid,text)
 FROM PUBLIC,anon,authenticated,service_role;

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
    office_review_updated_at=now(),
    applied_correction=CASE WHEN v_role='SUPER_ADMIN' AND v_action='APPROVE'
      THEN payment_sync.authenticated_verified_correction_projection(v_inquiry,v_message,v_actor,
        coalesce(p_command->>'sourceProject','original'))
      ELSE NULL END
  WHERE inquiry_id=v_inquiry;

  RETURN pg_catalog.jsonb_build_object('messageId',v_message,'stored',true,
    'duplicate',false,'reviewState',v_new_state,'revision',v_revision+1);
END;
$function$;

COMMIT;
