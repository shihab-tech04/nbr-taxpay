-- Payment/correction prerequisite: resolve recorded jurisdiction by allocation,
-- never by payer or today's taxpayer registration. Additive; no data rewrite.
BEGIN;
CREATE FUNCTION taxpay_guest_private.recorded_allocation_jurisdiction(p_details jsonb,p_index integer,p_key text)
RETURNS text LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $jurisdiction$
DECLARE
 s jsonb; aa jsonb; ss jsonb; ll jsonb; ii jsonb;
 a jsonb; sa jsonb; n integer; aid text; tin text;
 av text; sv text; pv text; dv text; pt text; dt text;
BEGIN
 IF jsonb_typeof(p_details) IS DISTINCT FROM 'object' OR
    p_key NOT IN ('taxZone','taxRange','taxCircle') THEN RETURN ''; END IF;
 s:=coalesce(p_details->'receiptSnapshot','{}'::jsonb);
 IF jsonb_typeof(s) IS DISTINCT FROM 'object' THEN RETURN ''; END IF;
 aa:=coalesce(p_details->'allocations','[]'::jsonb);
 ss:=coalesce(s->'allocationItems','[]'::jsonb);
 ll:=coalesce(p_details->'lines','[]'::jsonb);
 ii:=coalesce(s->'items','[]'::jsonb);
 IF jsonb_typeof(aa)<>'array' OR jsonb_typeof(ss)<>'array'
    OR jsonb_typeof(ll)<>'array' OR jsonb_typeof(ii)<>'array' THEN RETURN ''; END IF;
 n:=greatest(jsonb_array_length(aa),jsonb_array_length(ss),jsonb_array_length(ll),jsonb_array_length(ii));
 IF jsonb_array_length(aa)>0 THEN
  IF p_index IS NULL OR p_index<0 OR p_index>=jsonb_array_length(aa) THEN RETURN ''; END IF;
  a:=aa->p_index;
  IF jsonb_typeof(a) IS DISTINCT FROM 'object' THEN RETURN ''; END IF;
  aid:=nullif(btrim(a->>'allocationId'),'');
  tin:=nullif(btrim(a->>'taxpayerTin'),'');
  IF tin IS NULL OR tin !~ '^[0-9]{12,13}$' THEN RETURN ''; END IF;
  IF aid IS NOT NULL AND (SELECT count(*) FROM jsonb_array_elements(aa) x WHERE x->>'allocationId'=aid)<>1 THEN RETURN ''; END IF;
  IF jsonb_array_length(ss)>0 THEN
   IF jsonb_array_length(ss)<>jsonb_array_length(aa) THEN RETURN ''; END IF;
   sa:=ss->p_index;
   IF jsonb_typeof(sa) IS DISTINCT FROM 'object' OR
      (aid IS NOT NULL AND sa->>'allocationId' IS DISTINCT FROM aid) OR
      (nullif(sa->>'taxpayerTin','') IS NOT NULL AND sa->>'taxpayerTin'<>tin) THEN RETURN ''; END IF;
   IF aid IS NOT NULL AND (SELECT count(*) FROM jsonb_array_elements(ss) x WHERE x->>'allocationId'=aid)<>1 THEN RETURN ''; END IF;
  END IF;
  IF a->>'jurisdictionSource'='UNAVAILABLE' OR sa->>'jurisdictionSource'='UNAVAILABLE' THEN RETURN ''; END IF;
  IF (a ? p_key AND jsonb_typeof(a->p_key) IS DISTINCT FROM 'string') OR (sa ? p_key AND jsonb_typeof(sa->p_key) IS DISTINCT FROM 'string') THEN RETURN ''; END IF;
  av:=nullif(nullif(btrim(a->>p_key),''),'—');
  sv:=nullif(nullif(btrim(sa->>p_key),''),'—');
  IF av IS NOT NULL AND sv IS NOT NULL AND av<>sv THEN RETURN ''; END IF;
  IF av IS NOT NULL THEN RETURN av; END IF;
  -- A snapshot-only value requires explicit matching recipient identity and ID.
  IF sv IS NOT NULL AND aid IS NOT NULL AND sa->>'taxpayerTin'=tin THEN RETURN sv; END IF;
  -- No parent fallback for multiple allocations or explicitly unavailable new snapshots.
  IF n<>1 OR a->>'jurisdictionSource'='UNAVAILABLE' THEN RETURN ''; END IF;
 ELSIF jsonb_array_length(ss)>0 THEN
  -- Older receipt-only allocations: require an explicit recipient TIN.
  IF p_index IS NULL OR p_index<0 OR p_index>=jsonb_array_length(ss) THEN RETURN ''; END IF;
  sa:=ss->p_index;
  tin:=nullif(btrim(sa->>'taxpayerTin'),'');
  IF tin IS NULL OR tin !~ '^[0-9]{12,13}$' THEN RETURN ''; END IF;
  aid:=nullif(btrim(sa->>'allocationId'),'');
  IF aid IS NOT NULL AND (SELECT count(*) FROM jsonb_array_elements(ss) x WHERE x->>'allocationId'=aid)<>1 THEN RETURN ''; END IF;
  IF sa->>'jurisdictionSource'='UNAVAILABLE' OR (sa ? p_key AND jsonb_typeof(sa->p_key) IS DISTINCT FROM 'string') THEN RETURN ''; END IF;
  sv:=nullif(nullif(btrim(sa->>p_key),''),'—');
  IF sv IS NOT NULL AND (n=1 OR aid IS NOT NULL) THEN RETURN sv; END IF;
  IF n<>1 OR sa->>'jurisdictionSource'='UNAVAILABLE' THEN RETURN ''; END IF;
 ELSE
  IF n>1 OR (p_index IS NOT NULL AND p_index<>0) THEN RETURN ''; END IF;
 END IF;
 -- A parent field in an on-behalf payment is not proof of recipient jurisdiction.
 IF p_details->>'payerMode'='OTHER' OR s->>'isRepresentativePayment'='true' THEN RETURN ''; END IF;
 pt:=nullif(btrim(s->>'taxpayerTin'),'');
 dt:=nullif(btrim(p_details->>'taxpayerTin'),'');
 IF pt IS NOT NULL AND dt IS NOT NULL AND pt<>dt THEN RETURN ''; END IF;
 IF coalesce(pt,dt) IS NULL OR coalesce(pt,dt) !~ '^[0-9]{12,13}$' THEN RETURN ''; END IF;
 IF tin IS NOT NULL AND tin<>coalesce(pt,dt) THEN RETURN ''; END IF;
 IF coalesce(nullif(p_details->>'payerTin',''),nullif(s->>'payerTin',''),coalesce(pt,dt))<>coalesce(pt,dt) THEN RETURN ''; END IF;
 pv:=nullif(nullif(btrim(s->>p_key),''),'—');
 dv:=nullif(nullif(btrim(p_details->>p_key),''),'—');
 IF pv IS NOT NULL AND dv IS NOT NULL AND pv<>dv THEN RETURN ''; END IF;
 RETURN coalesce(pv,dv,'');
END;
$jurisdiction$;
REVOKE ALL ON FUNCTION taxpay_guest_private.recorded_allocation_jurisdiction(jsonb,integer,text) FROM PUBLIC,anon,authenticated,service_role;

-- Existing correction paths already authorize and identify the original allocation.
-- Only replace the jurisdiction resolver, retaining signatures and privilege metadata.
DO $align$
DECLARE r record; oid0 regprocedure; olddef text; newdef text; beforemeta jsonb; aftermeta jsonb;
BEGIN
 FOR r IN SELECT * FROM (VALUES
 ('payment_sync.authenticated_correction_projection(public.taxpay_correction_inquiries,uuid,jsonb)',
  $old$v_circle:=coalesce(v_snapshot->>'taxCircle',v_details->>'taxCircle','');$old$,
  $new$v_circle:=taxpay_guest_private.recorded_allocation_jurisdiction(v_details,v_index,'taxCircle');$new$,1),
 ('payment_sync.authenticated_typed_office_projection(jsonb)',
  $old$v_circle:=coalesce(v_snapshot->>'taxCircle',v_details->>'taxCircle','');$old$,
  $new$v_circle:=taxpay_guest_private.recorded_allocation_jurisdiction(v_details,v_alloc_index,'taxCircle');$new$,1),
 ('public.taxpay_demo_correction_save(text,uuid,uuid,jsonb)',
  $old$v_circle:=coalesce(v_snapshot->>'taxCircle',v_details->>'taxCircle','');$old$,
  $new$v_circle:=taxpay_guest_private.recorded_allocation_jurisdiction(v_details,v_index,'taxCircle');$new$,1),
 ('public.taxpay_demo_correction_office_initiation(jsonb)',
  $old$v_circle:=coalesce(v_snapshot->>'taxCircle',v_details->>'taxCircle','');$old$,
  $new$v_circle:=taxpay_guest_private.recorded_allocation_jurisdiction(v_details,v_alloc_index,'taxCircle');$new$,2),
 ('taxpay_guest_private.g04_correction_attributions(uuid,jsonb)',
  $old$base_circle:=coalesce(s->>'taxCircle',d->>'taxCircle','');$old$,
  $new$base_circle:=taxpay_guest_private.recorded_allocation_jurisdiction(d,idx,'taxCircle');$new$,1)
 ) v(signature,old_text,new_text,expected_count)
 LOOP
  oid0:=r.signature::regprocedure;
  SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,'volatility',provolatile,'config',proconfig)
   INTO beforemeta FROM pg_proc WHERE oid=oid0;
  olddef:=pg_get_functiondef(oid0);
  IF length(olddef)-length(replace(olddef,r.old_text,''))<>length(r.old_text)*r.expected_count THEN
   RAISE EXCEPTION 'JURISDICTION_BASELINE_MISMATCH: %',r.signature;
  END IF;
  newdef:=replace(olddef,r.old_text,r.new_text);
  EXECUTE newdef;
  SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,'volatility',provolatile,'config',proconfig)
   INTO aftermeta FROM pg_proc WHERE oid=oid0;
  IF beforemeta IS DISTINCT FROM aftermeta OR pg_get_functiondef(oid0) IS DISTINCT FROM newdef THEN
   RAISE EXCEPTION 'JURISDICTION_SECURITY_METADATA_DRIFT: %',r.signature;
  END IF;
 END LOOP;
END;
$align$;



-- Validate exact existing fictional aliases, not real taxpayer registration.
-- Never use this for Auth/RLS, real tax authority data or credit ownership.
CREATE FUNCTION taxpay_guest_private.expected_demo_allocation_jurisdiction(p_tin text)
RETURNS jsonb LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path='' AS $fixture$
 SELECT coalesce((
   SELECT jsonb_build_object('jurisdictionSource','DEMO_FIXTURE',
     'taxZone','Taxes Zone '||n,'taxRange','Range-'||n,'taxCircle','circle-'||n)
   FROM generate_series(1,30) n
   WHERE p_tin=CASE WHEN n=10 THEN repeat('0',12) WHEN n<10 THEN repeat(n::text,12) ELSE '9090000000'||n END
      OR p_tin=CASE WHEN n=10 THEN '1010101010101' WHEN n<10 THEN repeat(n::text,13) ELSE '90000000000'||n END
 ),'{"jurisdictionSource":"UNAVAILABLE"}'::jsonb)
$fixture$;
REVOKE ALL ON FUNCTION taxpay_guest_private.expected_demo_allocation_jurisdiction(text) FROM PUBLIC,anon,authenticated,service_role;

-- Existing canonical synthetic-payment trigger: require equal raw/print snapshots
-- for the new opt-in contract, without changing historical request fingerprints.
DO $guard$
DECLARE oid0 regprocedure:='demo_payment.validate_demo_authorized_payment()'::regprocedure;
 olddef text; newdef text; beforemeta jsonb; aftermeta jsonb;
 anchor text:=$old$v_allocation_view := v_snapshot->'allocationItems'->v_i;$old$;
 replacement text:=$new$v_allocation_view := v_snapshot->'allocationItems'->v_i;
      IF new.data->'details' ? 'jurisdictionContractVersion' THEN
       IF new.data->'details'->'jurisdictionContractVersion' IS DISTINCT FROM '1'::jsonb
        OR jsonb_strip_nulls(jsonb_build_object('jurisdictionSource',v_allocation->'jurisdictionSource','taxZone',v_allocation->'taxZone','taxRange',v_allocation->'taxRange','taxCircle',v_allocation->'taxCircle')) IS DISTINCT FROM taxpay_guest_private.expected_demo_allocation_jurisdiction(v_allocation->>'taxpayerTin')
        OR coalesce(v_allocation->>'jurisdictionSource','') NOT IN ('DEMO_FIXTURE','UNAVAILABLE')
        OR v_allocation->'jurisdictionSource' IS DISTINCT FROM v_allocation_view->'jurisdictionSource'
        OR v_allocation->'taxZone' IS DISTINCT FROM v_allocation_view->'taxZone'
        OR v_allocation->'taxRange' IS DISTINCT FROM v_allocation_view->'taxRange'
        OR v_allocation->'taxCircle' IS DISTINCT FROM v_allocation_view->'taxCircle'
        OR (v_allocation->>'jurisdictionSource'='UNAVAILABLE' AND v_allocation ?| array['taxZone','taxRange','taxCircle'])
        OR (v_allocation->>'jurisdictionSource'='DEMO_FIXTURE' AND EXISTS(
           SELECT 1 FROM unnest(array['taxZone','taxRange','taxCircle']) k
           WHERE jsonb_typeof(v_allocation->k) IS DISTINCT FROM 'string'
              OR coalesce(v_allocation->>k,'') IN ('','—')
              OR btrim(v_allocation->>k)<>v_allocation->>k
              OR length(v_allocation->>k)>256
        )) THEN RAISE EXCEPTION 'INVALID_ALLOCATION_JURISDICTION'; END IF;
      END IF;$new$;
BEGIN
 SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,'volatility',provolatile,'config',proconfig)
 INTO beforemeta FROM pg_proc WHERE oid=oid0;
 olddef:=pg_get_functiondef(oid0);
 IF length(olddef)-length(replace(olddef,anchor,''))<>length(anchor)
 THEN RAISE EXCEPTION 'JURISDICTION_PAYMENT_GUARD_BASELINE_MISMATCH'; END IF;
 newdef:=replace(olddef,anchor,replacement);
 EXECUTE newdef;
 SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,'volatility',provolatile,'config',proconfig)
 INTO aftermeta FROM pg_proc WHERE oid=oid0;
 IF beforemeta IS DISTINCT FROM aftermeta OR pg_get_functiondef(oid0) IS DISTINCT FROM newdef
 THEN RAISE EXCEPTION 'JURISDICTION_PAYMENT_GUARD_METADATA_DRIFT'; END IF;
END;
$guard$;


-- Existing recipient certificate logic has already authorized each allocation.
-- Add only its recorded jurisdiction; never expose the payer's other rows.
DO $recipient$
DECLARE oid0 regprocedure:='taxpay_guest_private.recipient_certificate_projection(text,jsonb)'::regprocedure;
 olddef text; newdef text; beforemeta jsonb; aftermeta jsonb;
 anchor text:=$old on clean install and upgrade, with no writes to payment data.
DO $verify$
DECLARE d jsonb:='{"taxpayerTin":"111111111111","taxCircle":"Parent","allocations":[{"allocationId":"a","taxpayerTin":"111111111111","taxCircle":"A","taxZone":"Z1","taxRange":"R1"},{"allocationId":"b","taxpayerTin":"222222222222","taxCircle":"B","taxZone":"Z2","taxRange":"R2"}],"receiptSnapshot":{"taxCircle":"Parent","allocationItems":[{"allocationId":"a","taxpayerTin":"111111111111"},{"allocationId":"b","taxpayerTin":"222222222222"}]}}';
BEGIN
 IF taxpay_guest_private.recorded_allocation_jurisdiction(d,0,'taxCircle')<>'A'
 OR taxpay_guest_private.recorded_allocation_jurisdiction(d,1,'taxCircle')<>'B'
 OR taxpay_guest_private.recorded_allocation_jurisdiction(d,1,'taxRange')<>'R2'
 OR taxpay_guest_private.recorded_allocation_jurisdiction(d,1,'taxZone')<>'Z2'
 OR taxpay_guest_private.recorded_allocation_jurisdiction(d#-'{allocations,1,taxCircle}',1,'taxCircle')<>''
 OR taxpay_guest_private.recorded_allocation_jurisdiction(jsonb_set(d,'{receiptSnapshot,allocationItems,1,allocationId}','"a"'),1,'taxCircle')<>''
 OR taxpay_guest_private.recorded_allocation_jurisdiction(jsonb_set(d,'{receiptSnapshot,allocationItems,1,taxCircle}','"Conflict"'),1,'taxCircle')<>''
 OR taxpay_guest_private.recorded_allocation_jurisdiction(d,2,'taxCircle')<>''
 OR taxpay_guest_private.recorded_allocation_jurisdiction('{"payerTin":"111111111111","taxCircle":"P","allocations":[{"allocationId":"a","taxpayerTin":"222222222222"}]}',0,'taxCircle')<>''
 OR taxpay_guest_private.recorded_allocation_jurisdiction('{"taxpayerTin":"111111111111","taxCircle":"P","allocations":[{"allocationId":"a","taxpayerTin":"111111111111"}]}',0,'taxCircle')<>'P'
 OR taxpay_guest_private.recorded_allocation_jurisdiction('{"taxpayerTin":"111111111111","taxCircle":"P","allocations":[{"allocationId":"a","taxpayerTin":"111111111111","jurisdictionSource":"UNAVAILABLE"}]}',0,'taxCircle')<>''
 OR has_function_privilege('anon','taxpay_guest_private.recorded_allocation_jurisdiction(jsonb,integer,text)','EXECUTE')
 OR has_function_privilege('authenticated','taxpay_guest_private.recorded_allocation_jurisdiction(jsonb,integer,text)','EXECUTE')
 OR has_function_privilege('service_role','taxpay_guest_private.recorded_allocation_jurisdiction(jsonb,integer,text)','EXECUTE')
 THEN RAISE EXCEPTION 'ALLOCATION_JURISDICTION_CONTRACT_FAILED'; END IF;
END;
$verify$;
COMMIT;
economicCode',v_code));$old$;
 replacement text:=$new on clean install and upgrade, with no writes to payment data.
DO $verify$
DECLARE d jsonb:='{"taxpayerTin":"111111111111","taxCircle":"Parent","allocations":[{"allocationId":"a","taxpayerTin":"111111111111","taxCircle":"A","taxZone":"Z1","taxRange":"R1"},{"allocationId":"b","taxpayerTin":"222222222222","taxCircle":"B","taxZone":"Z2","taxRange":"R2"}],"receiptSnapshot":{"taxCircle":"Parent","allocationItems":[{"allocationId":"a","taxpayerTin":"111111111111"},{"allocationId":"b","taxpayerTin":"222222222222"}]}}';
BEGIN
 IF taxpay_guest_private.recorded_allocation_jurisdiction(d,0,'taxCircle')<>'A'
 OR taxpay_guest_private.recorded_allocation_jurisdiction(d,1,'taxCircle')<>'B'
 OR taxpay_guest_private.recorded_allocation_jurisdiction(d,1,'taxRange')<>'R2'
 OR taxpay_guest_private.recorded_allocation_jurisdiction(d,1,'taxZone')<>'Z2'
 OR taxpay_guest_private.recorded_allocation_jurisdiction(d#-'{allocations,1,taxCircle}',1,'taxCircle')<>''
 OR taxpay_guest_private.recorded_allocation_jurisdiction(jsonb_set(d,'{receiptSnapshot,allocationItems,1,allocationId}','"a"'),1,'taxCircle')<>''
 OR taxpay_guest_private.recorded_allocation_jurisdiction(jsonb_set(d,'{receiptSnapshot,allocationItems,1,taxCircle}','"Conflict"'),1,'taxCircle')<>''
 OR taxpay_guest_private.recorded_allocation_jurisdiction(d,2,'taxCircle')<>''
 OR taxpay_guest_private.recorded_allocation_jurisdiction('{"payerTin":"111111111111","taxCircle":"P","allocations":[{"allocationId":"a","taxpayerTin":"222222222222"}]}',0,'taxCircle')<>''
 OR taxpay_guest_private.recorded_allocation_jurisdiction('{"taxpayerTin":"111111111111","taxCircle":"P","allocations":[{"allocationId":"a","taxpayerTin":"111111111111"}]}',0,'taxCircle')<>'P'
 OR taxpay_guest_private.recorded_allocation_jurisdiction('{"taxpayerTin":"111111111111","taxCircle":"P","allocations":[{"allocationId":"a","taxpayerTin":"111111111111","jurisdictionSource":"UNAVAILABLE"}]}',0,'taxCircle')<>''
 OR has_function_privilege('anon','taxpay_guest_private.recorded_allocation_jurisdiction(jsonb,integer,text)','EXECUTE')
 OR has_function_privilege('authenticated','taxpay_guest_private.recorded_allocation_jurisdiction(jsonb,integer,text)','EXECUTE')
 OR has_function_privilege('service_role','taxpay_guest_private.recorded_allocation_jurisdiction(jsonb,integer,text)','EXECUTE')
 THEN RAISE EXCEPTION 'ALLOCATION_JURISDICTION_CONTRACT_FAILED'; END IF;
END;
$verify$;
COMMIT;
economicCode',v_code)
       || CASE WHEN d->>'jurisdictionContractVersion'='1' THEN
          jsonb_strip_nulls(jsonb_build_object('jurisdictionSource',a->'jurisdictionSource',
           'taxZone',nullif(taxpay_guest_private.recorded_allocation_jurisdiction(d,n,'taxZone'),''),
           'taxRange',nullif(taxpay_guest_private.recorded_allocation_jurisdiction(d,n,'taxRange'),''),
           'taxCircle',nullif(taxpay_guest_private.recorded_allocation_jurisdiction(d,n,'taxCircle'),'')))
          ELSE '{}'::jsonb END);$new$;
BEGIN
 SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,'volatility',provolatile,'config',proconfig)
 INTO beforemeta FROM pg_proc WHERE oid=oid0;
 olddef:=pg_get_functiondef(oid0);
 IF length(olddef)-length(replace(olddef,anchor,''))<>length(anchor)
 THEN RAISE EXCEPTION 'JURISDICTION_RECIPIENT_BASELINE_MISMATCH'; END IF;
 newdef:=replace(olddef,anchor,replacement);
 EXECUTE newdef;
 SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,'volatility',provolatile,'config',proconfig)
 INTO aftermeta FROM pg_proc WHERE oid=oid0;
 IF beforemeta IS DISTINCT FROM aftermeta OR pg_get_functiondef(oid0) IS DISTINCT FROM newdef
 THEN RAISE EXCEPTION 'JURISDICTION_RECIPIENT_METADATA_DRIFT'; END IF;
END;
$recipient$;
DO $fixture_assert$
BEGIN
 IF taxpay_guest_private.expected_demo_allocation_jurisdiction('909000000013')->>'taxCircle'<>'circle-13'
 OR taxpay_guest_private.expected_demo_allocation_jurisdiction('9000000000013')->>'taxRange'<>'Range-13'
 OR taxpay_guest_private.expected_demo_allocation_jurisdiction('000000000000')->>'taxZone'<>'Taxes Zone 10'
 OR taxpay_guest_private.expected_demo_allocation_jurisdiction('000000000018')->>'jurisdictionSource'<>'UNAVAILABLE'
 THEN RAISE EXCEPTION 'DEMO_JURISDICTION_CATALOGUE_MISMATCH'; END IF;
END;
$fixture_assert$;

-- Pure assertions run transactionally on clean install and upgrade, with no writes to payment data.
DO $verify$
DECLARE d jsonb:='{"taxpayerTin":"111111111111","taxCircle":"Parent","allocations":[{"allocationId":"a","taxpayerTin":"111111111111","taxCircle":"A","taxZone":"Z1","taxRange":"R1"},{"allocationId":"b","taxpayerTin":"222222222222","taxCircle":"B","taxZone":"Z2","taxRange":"R2"}],"receiptSnapshot":{"taxCircle":"Parent","allocationItems":[{"allocationId":"a","taxpayerTin":"111111111111"},{"allocationId":"b","taxpayerTin":"222222222222"}]}}';
BEGIN
 IF taxpay_guest_private.recorded_allocation_jurisdiction(d,0,'taxCircle')<>'A'
 OR taxpay_guest_private.recorded_allocation_jurisdiction(d,1,'taxCircle')<>'B'
 OR taxpay_guest_private.recorded_allocation_jurisdiction(d,1,'taxRange')<>'R2'
 OR taxpay_guest_private.recorded_allocation_jurisdiction(d,1,'taxZone')<>'Z2'
 OR taxpay_guest_private.recorded_allocation_jurisdiction(d#-'{allocations,1,taxCircle}',1,'taxCircle')<>''
 OR taxpay_guest_private.recorded_allocation_jurisdiction(jsonb_set(d,'{receiptSnapshot,allocationItems,1,allocationId}','"a"'),1,'taxCircle')<>''
 OR taxpay_guest_private.recorded_allocation_jurisdiction(jsonb_set(d,'{receiptSnapshot,allocationItems,1,taxCircle}','"Conflict"'),1,'taxCircle')<>''
 OR taxpay_guest_private.recorded_allocation_jurisdiction(d,2,'taxCircle')<>''
 OR taxpay_guest_private.recorded_allocation_jurisdiction('{"payerTin":"111111111111","taxCircle":"P","allocations":[{"allocationId":"a","taxpayerTin":"222222222222"}]}',0,'taxCircle')<>''
 OR taxpay_guest_private.recorded_allocation_jurisdiction('{"taxpayerTin":"111111111111","taxCircle":"P","allocations":[{"allocationId":"a","taxpayerTin":"111111111111"}]}',0,'taxCircle')<>'P'
 OR taxpay_guest_private.recorded_allocation_jurisdiction('{"taxpayerTin":"111111111111","taxCircle":"P","allocations":[{"allocationId":"a","taxpayerTin":"111111111111","jurisdictionSource":"UNAVAILABLE"}]}',0,'taxCircle')<>''
 OR has_function_privilege('anon','taxpay_guest_private.recorded_allocation_jurisdiction(jsonb,integer,text)','EXECUTE')
 OR has_function_privilege('authenticated','taxpay_guest_private.recorded_allocation_jurisdiction(jsonb,integer,text)','EXECUTE')
 OR has_function_privilege('service_role','taxpay_guest_private.recorded_allocation_jurisdiction(jsonb,integer,text)','EXECUTE')
 THEN RAISE EXCEPTION 'ALLOCATION_JURISDICTION_CONTRACT_FAILED'; END IF;
END;
$verify$;
COMMIT;
