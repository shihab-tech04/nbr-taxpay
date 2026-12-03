-- M02: expose recorded status to the existing authenticated recipient
-- activity projection, without widening recipient eligibility or changing ACK.
BEGIN;
DO $recipient_status$
DECLARE
  v_oid regprocedure := 'public.taxpay_account_received_payment_notices(text,text,integer,integer)'::regprocedure;
  v_original text;
  v_revised text;
  v_before jsonb;
  v_after jsonb;
  v_old text[] := ARRAY[
    $old$SELECT DISTINCT p.id, p.created_at, p.service_code,$old$,
    $old$e.id, e.created_at, e.service_code, e.allocation_id,$old$,
    $old$'amountMinor',n.amount_minor,'createdAt',n.created_at,$old$
  ];
  v_new text[] := ARRAY[
    $new$SELECT DISTINCT p.id, p.created_at, p.service_code, p.status AS payment_status,$new$,
    $new$e.id, e.created_at, e.service_code, e.allocation_id, e.payment_status,$new$,
    $new$'amountMinor',n.amount_minor,'createdAt',n.created_at,'paymentStatus',n.payment_status,$new$
  ];
  i integer;
BEGIN
  v_original := pg_catalog.pg_get_functiondef(v_oid);
  IF strpos(v_original,'AUTHENTICATED_VERIFIED_USER_REQUIRED')=0
     OR strpos(v_original,'binding.owner_uid=v_actor')=0
     OR strpos(v_original,$guard$p.status='SIMULATED_SUCCESS'$guard$)=0
     OR strpos(v_original,'account_received_payment_notice_ack')=0
  THEN RAISE EXCEPTION 'RECIPIENT_STATUS_SCOPE_BASELINE_MISMATCH'; END IF;
  IF strpos(v_original,v_new[1])>0 AND strpos(v_original,v_new[2])>0 AND strpos(v_original,v_new[3])>0
  THEN RETURN; END IF;
  v_revised := v_original;
  FOR i IN 1..3 LOOP
    IF length(v_revised)-length(replace(v_revised,v_old[i],''))<>length(v_old[i])
       OR strpos(v_revised,v_new[i])>0
    THEN RAISE EXCEPTION 'RECIPIENT_STATUS_PROJECTION_BASELINE_MISMATCH_%',i; END IF;
    v_revised := replace(v_revised,v_old[i],v_new[i]);
  END LOOP;
  SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,
    'volatility',provolatile,'config',proconfig) INTO v_before FROM pg_catalog.pg_proc WHERE oid=v_oid;
  EXECUTE v_revised;
  SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,
    'volatility',provolatile,'config',proconfig) INTO v_after FROM pg_catalog.pg_proc WHERE oid=v_oid;
  IF v_before IS DISTINCT FROM v_after OR pg_catalog.pg_get_functiondef(v_oid) IS DISTINCT FROM v_revised
  THEN RAISE EXCEPTION 'RECIPIENT_STATUS_PROJECTION_SECURITY_DRIFT'; END IF;
END
$recipient_status$;
COMMIT;
