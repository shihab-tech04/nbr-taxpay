-- M02: restore head metadata for existing owner-scoped v3/v5 payer history.
-- Preserve allocations as the amount/recipient/AY source; no payment writes.
BEGIN;
DO $frequent_heads$
DECLARE
  v_oid regprocedure := 'public.taxpay_demo_story1_history_page(text,text,timestamptz,uuid,integer)'::regprocedure;
  v_original text;
  v_revised text;
  v_before jsonb;
  v_after jsonb;
  v_old text := $old$'category',a.value->>'serviceCode',
            'assessmentYear',a.value->>'assessmentYear',$old$;
  v_new text := $new$'category',a.value->>'serviceCode',
            'headId',case
              when a.value->>'headId' ~ '^[1-9][0-9]{0,15}
            'economicCode',case
              when nullif(a.value->>'headId','') is not null
               and a.value->>'headId'=p.data->'details'->'lines'->((a.ordinality-1)::integer)->>'headId'
              then nullif(p.data->'details'->'lines'->((a.ordinality-1)::integer)->>'economicCode','')
              else null end,
            'assessmentYear',a.value->>'assessmentYear',$new$;
BEGIN
  v_original := pg_catalog.pg_get_functiondef(v_oid);
  IF strpos(v_original,'approved_story1_qa_fixtures')=0
     OR strpos(v_original,'INVALID_DEMO_HISTORY_SCOPE')=0
     OR strpos(v_original,'demo_story_session_links')=0
     OR strpos(v_original,'taxpay_guest_private.touch_session')=0
     OR strpos(v_original,$guard$p.data->'details'->>'allocationContractVersion' in ('3','5')$guard$)=0
  THEN RAISE EXCEPTION 'FREQUENT_HEAD_SCOPE_BASELINE_MISMATCH'; END IF;
  IF strpos(v_original,v_new)>0 THEN RETURN; END IF;
  IF length(v_original)-length(replace(v_original,v_old,''))<>length(v_old)
  THEN RAISE EXCEPTION 'FREQUENT_HEAD_PROJECTION_BASELINE_MISMATCH'; END IF;
  SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,
    'volatility',provolatile,'config',proconfig) INTO v_before FROM pg_catalog.pg_proc WHERE oid=v_oid;
  v_revised := replace(v_original,v_old,v_new);
  EXECUTE v_revised;
  SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,
    'volatility',provolatile,'config',proconfig) INTO v_after FROM pg_catalog.pg_proc WHERE oid=v_oid;
  IF v_before IS DISTINCT FROM v_after OR pg_catalog.pg_get_functiondef(v_oid) IS DISTINCT FROM v_revised
  THEN RAISE EXCEPTION 'FREQUENT_HEAD_PROJECTION_SECURITY_DRIFT'; END IF;
END
$frequent_heads$;
COMMIT;

              then case when (a.value->>'headId')::numeric <= 9007199254740991
                        then (a.value->>'headId')::bigint else null end
              else null end,
            'economicCode',case
              when nullif(a.value->>'headId','') is not null
               and a.value->>'headId'=p.data->'details'->'lines'->((a.ordinality-1)::integer)->>'headId'
              then nullif(p.data->'details'->'lines'->((a.ordinality-1)::integer)->>'economicCode','')
              else null end,
            'assessmentYear',a.value->>'assessmentYear',$new$;
BEGIN
  v_original := pg_catalog.pg_get_functiondef(v_oid);
  IF strpos(v_original,'approved_story1_qa_fixtures')=0
     OR strpos(v_original,'INVALID_DEMO_HISTORY_SCOPE')=0
     OR strpos(v_original,'demo_story_session_links')=0
     OR strpos(v_original,'taxpay_guest_private.touch_session')=0
     OR strpos(v_original,$guard$p.data->'details'->>'allocationContractVersion' in ('3','5')$guard$)=0
  THEN RAISE EXCEPTION 'FREQUENT_HEAD_SCOPE_BASELINE_MISMATCH'; END IF;
  IF strpos(v_original,v_new)>0 THEN RETURN; END IF;
  IF length(v_original)-length(replace(v_original,v_old,''))<>length(v_old)
  THEN RAISE EXCEPTION 'FREQUENT_HEAD_PROJECTION_BASELINE_MISMATCH'; END IF;
  SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,
    'volatility',provolatile,'config',proconfig) INTO v_before FROM pg_catalog.pg_proc WHERE oid=v_oid;
  v_revised := replace(v_original,v_old,v_new);
  EXECUTE v_revised;
  SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,
    'volatility',provolatile,'config',proconfig) INTO v_after FROM pg_catalog.pg_proc WHERE oid=v_oid;
  IF v_before IS DISTINCT FROM v_after OR pg_catalog.pg_get_functiondef(v_oid) IS DISTINCT FROM v_revised
  THEN RAISE EXCEPTION 'FREQUENT_HEAD_PROJECTION_SECURITY_DRIFT'; END IF;
END
$frequent_heads$;
COMMIT;
