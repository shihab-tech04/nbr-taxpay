-- Ordered, guarded payer-history projection migration. No source payment writes, grants,
-- recipient eligibility changes, or ownership changes.
-- Scope: existing owner/capability-scoped payer history projection. No source
-- payment/Office writes, grants, recipient eligibility, or ownership changes.
-- The fresh migration chain and observed hosted v3 projection differ; accept
-- exactly those two known fragments and preserve every surrounding predicate.
BEGIN;
DO $payer_projection$
DECLARE
  v_oid regprocedure := 'public.taxpay_demo_story1_history_page(text,text,timestamptz,uuid,integer)'::regprocedure;
  v_original text;
  v_old text;
  v_revised text;
  v_before jsonb;
  v_after jsonb;
  v_clean text := $clean$'allocations',case when p_view='payer'$clean$;
  v_hosted text := $hosted$'allocations',case
        -- V3 payments carry validated, immutable allocations separately
        -- from descriptive payment-head lines. Never use head lines as
        -- beneficiary allocations or invent a recipient/amount/year.
        when p_view='payer'
          and p.data->'details'->>'allocationContractVersion'='3'
          and jsonb_typeof(p.data->'details'->'allocations')='array'
        then (select coalesce(jsonb_agg(jsonb_build_object(
            'id',a.value->>'allocationId',
            'lineNo',a.ordinality::integer,
            'beneficiary',(select 'user'||n::text
              from generate_series(1,30) n
              where taxpay_guest_private.walkin_sample_tin('user'||n::text)=a.value->>'taxpayerTin'
              limit 1),
            'category',a.value->>'serviceCode',
            'assessmentYear',a.value->>'assessmentYear',
            'amountMinor',(a.value->>'amountMinor')::bigint
          ) order by a.ordinality),'[]'::jsonb)
          from jsonb_array_elements(p.data->'details'->'allocations')
            with ordinality a(value,ordinality))
        when p_view='payer'
$hosted$;
  v_new text := $new$'allocations',case
        -- Both immutable combined payment contracts store actual amounts,
        -- assessment years and recipients in allocations, not ledger heads.
        when p_view='payer'
          and p.data->'details'->>'allocationContractVersion' in ('3','5')
          and jsonb_typeof(p.data->'details'->'allocations')='array'
        then (select coalesce(jsonb_agg(jsonb_build_object(
            'id',a.value->>'allocationId',
            'lineNo',a.ordinality::integer,
            'beneficiary',coalesce((select 'user'||n::text
              from generate_series(1,30) n
              where taxpay_guest_private.walkin_sample_tin('user'||n::text)=a.value->>'taxpayerTin'
                 or (case when n between 1 and 9 then repeat(n::text,13)
                          when n=10 then '1010101010101'
                          else '90000000000'||lpad(n::text,2,'0') end)=a.value->>'taxpayerTin'
              limit 1),case when a.value->>'taxpayerTin' ~ '^[0-9]{12,13}$'
                then 'SAVED_TIN:'||(a.value->>'taxpayerTin') end),
            'category',a.value->>'serviceCode',
            'assessmentYear',a.value->>'assessmentYear',
            'amountMinor',(a.value->>'amountMinor')::bigint
          ) order by a.ordinality),'[]'::jsonb)
          from jsonb_array_elements(p.data->'details'->'allocations')
            with ordinality a(value,ordinality))
        when p_view='payer'$new$;
BEGIN
  v_original:=pg_catalog.pg_get_functiondef(v_oid);
  IF strpos(v_original,v_new)>0 THEN RETURN; END IF;
  IF strpos(v_original,v_hosted)>0 THEN v_old:=v_hosted;
  ELSIF strpos(v_original,v_clean)>0 THEN v_old:=v_clean;
  ELSE RAISE EXCEPTION 'PAYER_HISTORY_PROJECTION_BASELINE_MISMATCH'; END IF;
  IF length(v_original)-length(replace(v_original,v_old,''))<>length(v_old)
     OR strpos(v_original,'approved_story1_qa_fixtures')=0
     OR strpos(v_original,'INVALID_DEMO_HISTORY_SCOPE')=0
     OR strpos(v_original,'demo_story_session_links')=0
     OR strpos(v_original,'taxpay_guest_private.touch_session')=0
  THEN RAISE EXCEPTION 'PAYER_HISTORY_SCOPE_BASELINE_MISMATCH'; END IF;
  SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,
    'volatility',provolatile,'config',proconfig) INTO v_before FROM pg_catalog.pg_proc WHERE oid=v_oid;
  v_revised:=replace(v_original,v_old,v_new);
  EXECUTE v_revised;
  SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,
    'volatility',provolatile,'config',proconfig) INTO v_after FROM pg_catalog.pg_proc WHERE oid=v_oid;
  IF v_before IS DISTINCT FROM v_after OR pg_catalog.pg_get_functiondef(v_oid) IS DISTINCT FROM v_revised
  THEN RAISE EXCEPTION 'PAYER_HISTORY_PROJECTION_SECURITY_DRIFT'; END IF;
END
$payer_projection$;
COMMIT;
