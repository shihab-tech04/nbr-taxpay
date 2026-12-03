-- M04: 450 Unicode code points for NEW submissions, not historical replay.
-- Keep the existing 4000-codepoint/16000-byte storage validator intact.
BEGIN;
DO $remarks_boundary$
DECLARE
  v_sig text; v_oid regprocedure; v_original text; v_revised text;
  v_anchor text; v_guard text; v_before jsonb; v_after jsonb;
BEGIN
  FOREACH v_sig IN ARRAY ARRAY[
    'public.demo_story1_submit(jsonb)',
    'public.taxpay_demo_story1_submit(text,jsonb)',
    'public.demo_story1_initiate(jsonb)',
    'public.taxpay_demo_story1_initiate(text,jsonb)'
  ] LOOP
    v_oid:=v_sig::regprocedure;
    v_original:=pg_catalog.pg_get_functiondef(v_oid);
    IF strpos(v_original,'pg_advisory_xact_lock')=0 OR strpos(v_original,'IDEMPOTENCY_CONFLICT')=0
    THEN RAISE EXCEPTION 'REMARKS_REPLAY_BASELINE_MISMATCH: %',v_sig; END IF;
    IF strpos(v_sig,'_initiate(')>0 THEN
      v_anchor:='insert into demo_payment.story_payment_initiations(idempotency_key,session_id,service_code,amount_minor,data,status)';
      v_guard:=$guard$IF jsonb_typeof(p_input#>'{details,challanRemarks}')='string'
      AND char_length(p_input#>>'{details,challanRemarks}')>450
    THEN RAISE EXCEPTION 'CHALLAN_REMARKS_TOO_LONG'; END IF;
    $guard$;
    ELSE
      v_anchor:='insert into demo_payment.story_payments(id,idempotency_key,session_id,service_code,amount_minor,data,status)';
      IF strpos(v_original,'demo_payment.story_initiation_id(v_key,v_session,p_input)')=0
      THEN RAISE EXCEPTION 'REMARKS_COMPLETION_BASELINE_MISMATCH: %',v_sig; END IF;
      -- Existing initiation identity and exact payload are still checked
      -- by story_initiation_id in the insert. Never invalidate a staged replay.
      v_guard:=$guard$IF NOT EXISTS (SELECT 1 FROM demo_payment.story_payment_initiations WHERE idempotency_key=v_key)
      AND jsonb_typeof(p_input#>'{details,challanRemarks}')='string'
      AND char_length(p_input#>>'{details,challanRemarks}')>450
    THEN RAISE EXCEPTION 'CHALLAN_REMARKS_TOO_LONG'; END IF;
    $guard$;
    END IF;
    IF (length(v_original)-length(replace(v_original,v_anchor,'')))/length(v_anchor)<>1
    THEN RAISE EXCEPTION 'REMARKS_INSERT_BASELINE_MISMATCH: %',v_sig; END IF;
    SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,
      'volatility',provolatile,'config',proconfig) INTO v_before FROM pg_catalog.pg_proc WHERE oid=v_oid;
    v_revised:=replace(v_original,v_anchor,v_guard||v_anchor);
    EXECUTE v_revised;
    SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,
      'volatility',provolatile,'config',proconfig) INTO v_after FROM pg_catalog.pg_proc WHERE oid=v_oid;
    IF v_before IS DISTINCT FROM v_after OR pg_catalog.pg_get_functiondef(v_oid) IS DISTINCT FROM v_revised
    THEN RAISE EXCEPTION 'REMARKS_SCOPE_DRIFT: %',v_sig; END IF;
  END LOOP;
END;
$remarks_boundary$;
COMMIT;
