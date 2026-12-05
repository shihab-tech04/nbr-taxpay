-- G04 SQL-18/19: read-only attribution from G02's persisted approved decisions.
-- Preserve original payment/receipt, financial effects, existing owner gates and RPC signatures.
BEGIN;
CREATE FUNCTION taxpay_guest_private.g04_ay(p_year text)
RETURNS text LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path='' AS $ay$
 SELECT CASE WHEN p_year ~ '^20[0-9]{2}-([0-9]{2}|20[0-9]{2})$' THEN
   CASE WHEN right(p_year,2)::integer=(left(p_year,4)::integer+1)%100
      AND (length(p_year)=7 OR right(p_year,4)::integer=left(p_year,4)::integer+1)
     THEN left(p_year,4)||'-'||lpad(((left(p_year,4)::integer+1)%100)::text,2,'0') END
 END
$ay$;
REVOKE ALL ON FUNCTION taxpay_guest_private.g04_ay(text) FROM PUBLIC,anon,authenticated,service_role;

-- Scope is derived only inside the already-authorized existing read functions:
-- NULL = payer-owned parent; array = exact recipient allocations returned by M01.
-- No arbitrary caller can execute this helper. Return no overlay for ambiguous or
-- incomplete historical source data. A correction NEVER creates a credit/debit.
CREATE FUNCTION taxpay_guest_private.g04_correction_attributions(p_payment uuid,p_scope jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $g04$
DECLARE
 p demo_payment.story_payments%ROWTYPE;
 d jsonb; s jsonb; a jsonb; sa jsonb; l jsonb; idx integer; aid text;
 base_year text; base_circle text; base_head text; ref text; minor numeric;
 approvals jsonb; changes jsonb; result jsonb:='[]'::jsonb;
 original jsonb; effective jsonb; conflicts jsonb; f text; values_found text[];
BEGIN
 IF p_scope IS NOT NULL AND jsonb_typeof(p_scope) IS DISTINCT FROM 'array' THEN RETURN '{}'::jsonb; END IF;
 SELECT * INTO p FROM demo_payment.story_payments
 WHERE id=p_payment AND status='SIMULATED_SUCCESS' AND data->>'origin'='TAXPAY_UI';
 IF NOT FOUND THEN RETURN '{}'::jsonb; END IF;
 d:=p.data->'details'; s:=d->'receiptSnapshot';
 IF jsonb_typeof(d->'allocations') IS DISTINCT FROM 'array' THEN RETURN '{}'::jsonb; END IF;
 ref:=coalesce(nullif(d->>'receiptReference',''),nullif(s->>'challanNo',''));
 IF ref IS NULL THEN RETURN '{}'::jsonb; END IF;
 FOR a,idx IN SELECT x.value,(x.ordinality-1)::integer
   FROM jsonb_array_elements(d->'allocations') WITH ORDINALITY x(value,ordinality)
 LOOP
  aid:=nullif(a->>'allocationId','');
  IF aid IS NULL OR (SELECT count(*) FROM jsonb_array_elements(d->'allocations') x WHERE x->>'allocationId'=aid)<>1
    OR (p_scope IS NOT NULL AND NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_scope) x WHERE x->>'allocationId'=aid))
    OR coalesce(a->>'amountMinor','') !~ '^[1-9][0-9]{0,18}$'
  THEN CONTINUE; END IF;
  minor:=(a->>'amountMinor')::numeric;
  IF minor>p.amount_minor THEN CONTINUE; END IF;
  sa:=s->'allocationItems'->idx; l:=d->'lines'->idx;
  IF sa IS NOT NULL AND sa->>'allocationId' IS DISTINCT FROM aid THEN CONTINUE; END IF;
  base_year:=taxpay_guest_private.g04_ay(coalesce(nullif(a->>'assessmentYear',''),nullif(sa->>'assessmentYear',''),nullif(l->>'assessmentYear','')));
  base_circle:=coalesce(s->>'taxCircle',d->>'taxCircle','');
  base_head:=coalesce(nullif(sa->>'economicCode',''),nullif(l->>'economicCode',''),nullif(a->>'economicCode',''));
  IF base_year IS NULL OR base_head IS NULL THEN CONTINUE; END IF;
  original:=jsonb_build_object('assessmentYear',a->>'assessmentYear','circle',base_circle,'headCode',base_head);
  -- The approved request and its persisted decision must agree on exact
  -- source parent, allocation ID/index, source reference and authorization.
  -- Only changed fields participate: a later independent circle decision
  -- must not reset an earlier AY decision back to the immutable original.
  WITH candidates AS (
   SELECT i.inquiry_id AS case_id, i.applied_correction AS projection, v.created_at AS at,
    CASE i.change_kind
      WHEN 'ASSESSMENT_YEAR' THEN jsonb_build_object('assessmentYear',taxpay_guest_private.g04_ay(i.applied_correction->>'assessmentYear'))
      WHEN 'CIRCLE' THEN jsonb_build_object('circle',i.applied_correction->>'circle')
      WHEN 'PAYMENT_HEAD' THEN jsonb_build_object('headCode',i.applied_correction->>'headCode')
    END AS changed
   FROM public.taxpay_correction_inquiries i
   JOIN public.taxpay_correction_review_decisions v ON v.inquiry_id=i.inquiry_id
     AND v.message_id::text=i.applied_correction->>'decisionMessageId'
     AND v.officer_role='SUPER_ADMIN' AND v.action_code='APPROVE' AND v.next_state='APPROVED'
   WHERE i.original_payment_id=p_payment AND i.target_allocation_id=aid
     AND i.case_kind='CORRECTION_REVIEW' AND i.office_review_state='APPROVED'
     AND i.applied_correction->>'paymentId'=p_payment::text
     AND i.applied_correction->>'allocationId'=aid AND i.applied_correction->'allocationIndex'=to_jsonb(idx)
     AND i.applied_correction->>'sourceProject'='v2'
     AND i.original_reference IN (ref,p_payment::text,s->>'challanNo')
     AND (CASE i.change_kind WHEN 'ASSESSMENT_YEAR' THEN taxpay_guest_private.g04_ay(i.old_value)=base_year
          WHEN 'CIRCLE' THEN i.old_value=base_circle WHEN 'PAYMENT_HEAD' THEN i.old_value=base_head ELSE false END)
   UNION ALL
   SELECT i.inquiry_id, i.applied_correction, inbox.occurred_at,
    (CASE WHEN taxpay_guest_private.g04_ay(i.office_typed_correction->>'proposedAY') IS DISTINCT FROM base_year
      THEN jsonb_build_object('assessmentYear',taxpay_guest_private.g04_ay(i.office_typed_correction->>'proposedAY')) ELSE '{}'::jsonb END)
    || (CASE WHEN i.office_typed_correction->>'proposedCircle' IS DISTINCT FROM base_circle
      THEN jsonb_build_object('circle',i.office_typed_correction->>'proposedCircle') ELSE '{}'::jsonb END)
    || (CASE WHEN i.office_typed_correction->>'proposedHeadCode' IS DISTINCT FROM base_head
      THEN jsonb_build_object('headCode',i.office_typed_correction->>'proposedHeadCode') ELSE '{}'::jsonb END)
   FROM public.taxpay_correction_inquiries i
   JOIN payment_sync.office_initiated_correction_inbox inbox ON inbox.case_id=i.inquiry_id
      AND inbox.source_payment_id=p_payment AND inbox.claimed_by=i.requester_uid
      AND inbox.officer_role='SUPER_ADMIN' AND inbox.validated_projection=i.applied_correction
      AND inbox.typed_command->'typedCorrection'=i.office_typed_correction
   WHERE i.original_payment_id=p_payment AND i.target_allocation_id=aid
     AND i.case_kind='CORRECTION_REVIEW' AND i.origin_system='OFFICE_SQL' AND i.office_review_state='APPROVED'
     AND i.applied_correction->>'paymentId'=p_payment::text
     AND i.applied_correction->>'allocationId'=aid AND i.applied_correction->'allocationIndex'=to_jsonb(idx)
     AND i.applied_correction->>'sourceProject'='v2'
     AND i.applied_correction->>'decisionMessageId'=i.inquiry_id::text
     AND i.original_reference IN (ref,p_payment::text,s->>'challanNo')
     AND inbox.taxpayer_tin=a->>'taxpayerTin'
     AND taxpay_guest_private.g04_ay(i.office_typed_correction->>'currentAY')=base_year
     AND i.office_typed_correction->>'currentCircle'=base_circle
     AND i.office_typed_correction->>'currentHeadCode'=base_head
   UNION ALL
   SELECT q.id, q.applied_correction, coalesce(v.recorded_at,q.review_updated_at),
    (CASE WHEN taxpay_guest_private.g04_ay(q.proposed_year) IS DISTINCT FROM base_year
       THEN jsonb_build_object('assessmentYear',taxpay_guest_private.g04_ay(q.proposed_year)) ELSE '{}'::jsonb END)
     || (CASE WHEN q.proposed_circle IS DISTINCT FROM base_circle THEN jsonb_build_object('circle',q.proposed_circle) ELSE '{}'::jsonb END)
     || (CASE WHEN q.proposed_head IS DISTINCT FROM base_head THEN jsonb_build_object('headCode',q.proposed_head) ELSE '{}'::jsonb END)
   FROM taxpay_guest_private.story_correction_requests q
   LEFT JOIN taxpay_guest_private.story_correction_decisions v ON v.request_id=q.id
     AND v.message_id::text=q.applied_correction->>'decisionMessageId'
     AND v.officer_role='SUPER_ADMIN' AND v.action='APPROVE' AND v.resulting_state='APPROVED'
   WHERE q.payment_id=p_payment AND q.allocation_id=aid AND q.allocation_index=idx
     AND q.case_kind='CORRECTION_REVIEW' AND q.review_state='APPROVED' AND q.office_sync_state='ACKNOWLEDGED'
     AND q.applied_correction->>'paymentId'=p_payment::text
     AND q.applied_correction->>'allocationId'=aid AND q.applied_correction->'allocationIndex'=to_jsonb(idx)
     AND q.applied_correction->>'sourceProject' IN ('original','v2')
     AND q.original_reference IN (ref,p_payment::text,s->>'challanNo')
     AND taxpay_guest_private.g04_ay(q.current_year)=base_year AND q.current_circle=base_circle AND q.current_head=base_head
     AND (v.message_id IS NOT NULL OR (q.office_initiation->>'messageId'=q.applied_correction->>'decisionMessageId'
          AND q.office_initiation->>'officerRole'='SUPER_ADMIN' AND q.office_initiation ? 'typedCorrection'))
  ), valid AS (
    SELECT DISTINCT case_id,projection,at,changed FROM candidates
    WHERE at IS NOT NULL AND changed IS NOT NULL AND changed<>'{}'::jsonb
      AND NOT EXISTS(SELECT 1 FROM jsonb_each(changed) e WHERE jsonb_typeof(e.value) IS DISTINCT FROM 'string')
  )
  SELECT coalesce(jsonb_agg(jsonb_build_object('caseId',case_id,'decisionMessageId',projection->>'decisionMessageId',
      'sourceProject',projection->>'sourceProject','occurredAt',at,'changes',changed)
      ORDER BY at,case_id),'[]'::jsonb) INTO approvals FROM valid;
  IF jsonb_array_length(approvals)=0 THEN CONTINUE; END IF;
  effective:=original; conflicts:='[]'::jsonb;
  FOREACH f IN ARRAY ARRAY['assessmentYear','circle','headCode'] LOOP
   SELECT array_agg(DISTINCT x->'changes'->>f ORDER BY x->'changes'->>f) INTO values_found
    FROM jsonb_array_elements(approvals) x WHERE x->'changes' ? f;
   IF coalesce(cardinality(values_found),0)=1 THEN effective:=jsonb_set(effective,ARRAY[f],to_jsonb(values_found[1]));
   ELSIF coalesce(cardinality(values_found),0)>1 THEN
    -- No business rule authorizes choosing a winner among conflicting
    -- approved proposals against the same original; expose the conflict.
    effective:=jsonb_set(effective,ARRAY[f],'null'::jsonb);
    conflicts:=conflicts||jsonb_build_array(f);
   END IF;
  END LOOP;
  result:=result||jsonb_build_array(jsonb_build_object('paymentId',p_payment,'allocationId',aid,
   'allocationIndex',idx,'receiptReference',ref,'amountMinor',minor,
   'originalAttribution',original,'correctedAttribution',effective,'decisions',approvals,
   'conflictingFields',conflicts,'status',CASE WHEN conflicts='[]'::jsonb THEN 'APPLIED' ELSE 'REQUIRES_RECONCILIATION' END,
   'financialEffectMinor',NULL));
 END LOOP;
 RETURN CASE WHEN result='[]'::jsonb THEN '{}'::jsonb ELSE jsonb_build_object('correctionAttributions',result) END;
END;
$g04$;
REVOKE ALL ON FUNCTION taxpay_guest_private.g04_correction_attributions(uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role;

-- Extend the already scoped SQL payloads only. Keep original values, existing
-- eligibility decisions, pagination, capability and authenticated ownership.
-- Guard every replacement and retain function owner, ACL and security metadata.
DO $routes$
DECLARE v_sig text; v_old text; v_new text; v_sql text; v_next text; v_oid regprocedure; v_before jsonb; v_after jsonb;
 v_match_old text; v_match_new text; v_match_count integer;
BEGIN
 FOR v_sig,v_old,v_new IN SELECT * FROM (VALUES
 ('taxpay_guest_private.recipient_certificate_projection(text,jsonb)',
  $old$|| CASE WHEN v_legacy THEN '{}'::jsonb ELSE jsonb_build_object('allocationItems',v_alloc) END;$old$,
  $new$|| CASE WHEN v_legacy THEN '{}'::jsonb ELSE jsonb_build_object('allocationItems',v_alloc) END
    || taxpay_guest_private.g04_correction_attributions(v_id,v_alloc);$new$),
 ('public.taxpay_my_story1_payments(integer,integer)',
  $old$'details',coalesce(q.data->'details','{}'::jsonb))$old$,
  $new$'details',coalesce(q.data->'details','{}'::jsonb)) || taxpay_guest_private.g04_correction_attributions(q.id,NULL)$new$),
 ('public.taxpay_my_story1_payment_by_reference(text,text)',
  $old$'details',COALESCE(q.data->'details','{}'::jsonb)
  ))$old$,
  $new$'details',COALESCE(q.data->'details','{}'::jsonb)
  ) || taxpay_guest_private.g04_correction_attributions(q.id,NULL))$new$),
 ('public.taxpay_demo_story1_reference_payment(text,text,text)',
  $old$'details',COALESCE(p.data->'details','{}'::jsonb)
  ))$old$,
  $new$'details',COALESCE(p.data->'details','{}'::jsonb)
  ) || taxpay_guest_private.g04_correction_attributions(p.id,NULL))$new$),
 ('public.taxpay_demo_story1_session_payment(text,uuid)',
  $old$return jsonb_build_object('id',v.id,'data',v.data,'status',v.status,'createdAt',v.created_at);$old$,
  $new$return jsonb_build_object('id',v.id,'data',v.data,'status',v.status,'createdAt',v.created_at)
    || taxpay_guest_private.g04_correction_attributions(v.id,NULL);$new$),
 ('public.taxpay_demo_story1_history_page(text,text,timestamptz,uuid,integer)',
  $old$) order by p.created_at desc,p.id desc)
    from ($old$,
  $new$) || CASE WHEN p_view='payer' THEN taxpay_guest_private.g04_correction_attributions(p.id,NULL) ELSE '{}'::jsonb END
    order by p.created_at desc,p.id desc)
    from ($new$)
 ) r(sig,old_text,new_text)
 LOOP
  v_oid:=v_sig::regprocedure; v_sql:=pg_get_functiondef(v_oid);
  IF v_sig='public.taxpay_demo_story1_history_page(text,text,timestamptz,uuid,integer)' THEN
    IF length(v_old)-length(replace(v_old,chr(10)||'    from (',''))<>length(chr(10)||'    from (')
       OR length(v_new)-length(replace(v_new,chr(10)||'    from (',''))<>length(chr(10)||'    from (') THEN
      RAISE EXCEPTION 'G04_READ_MODEL_BASELINE_MISMATCH: %',v_sig;
    END IF;
  END IF;
  -- Count all supported spellings together so mixed baselines also fail closed.
  SELECT sum(n), min(old_anchor) FILTER (WHERE n=1), min(new_anchor) FILTER (WHERE n=1)
    INTO v_match_count, v_match_old, v_match_new
  FROM (
    SELECT old_anchor, new_anchor,
      (length(v_sql)-length(replace(v_sql,old_anchor,'')))/length(old_anchor) AS n
    FROM (
      SELECT v_old AS old_anchor, v_new AS new_anchor
      UNION ALL
      SELECT replace(v_old,chr(10)||'    from (',chr(10)||chr(10)||'    from ('),
             replace(v_new,chr(10)||'    from (',chr(10)||chr(10)||'    from (')
      WHERE v_sig='public.taxpay_demo_story1_history_page(text,text,timestamptz,uuid,integer)'
      UNION ALL
      SELECT replace(v_old,chr(10),chr(13)||chr(10)),
             replace(v_new,chr(10),chr(13)||chr(10))
      WHERE v_sig='public.taxpay_demo_story1_history_page(text,text,timestamptz,uuid,integer)'
    ) anchors
  ) counts;
  IF v_match_count IS DISTINCT FROM 1 THEN
    RAISE EXCEPTION 'G04_READ_MODEL_BASELINE_MISMATCH: %',v_sig;
  END IF;
  SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,'volatility',provolatile,'config',proconfig)
    INTO v_before FROM pg_proc WHERE oid=v_oid;
  v_next:=replace(v_sql,v_match_old,v_match_new); EXECUTE v_next;
  SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,'volatility',provolatile,'config',proconfig)
    INTO v_after FROM pg_proc WHERE oid=v_oid;
  IF v_before IS DISTINCT FROM v_after OR pg_get_functiondef(v_oid) IS DISTINCT FROM v_next THEN
    RAISE EXCEPTION 'G04_READ_MODEL_SECURITY_DRIFT: %',v_sig;
  END IF;
 END LOOP;
END;
$routes$;
COMMIT;
