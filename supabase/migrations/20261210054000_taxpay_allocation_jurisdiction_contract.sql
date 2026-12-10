-- Payment/correction prerequisite: resolve recorded jurisdiction by allocation,
-- never by payer or today's taxpayer registration. Additive; no data rewrite.
BEGIN;
-- Validate the immutable single-recipient snapshot's shape and correspondence.
-- Do not consult the current profile when reading a historical payment.
CREATE FUNCTION taxpay_guest_private.recorded_single_recipient_identity(p_details jsonb)
RETURNS jsonb LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $single$
DECLARE s jsonb; r jsonb; k text; v jsonb;
BEGIN
 IF jsonb_typeof(p_details) IS DISTINCT FROM 'object' THEN RETURN NULL; END IF;
 s:=p_details->'receiptSnapshot'; r:=p_details->'recipientIdentitySnapshot';
 IF jsonb_typeof(s) IS DISTINCT FROM 'object' OR jsonb_typeof(r) IS DISTINCT FROM 'object'
 OR s->'recipientIdentitySnapshot' IS DISTINCT FROM r
 OR r->'version' IS DISTINCT FROM '1'::jsonb
 OR jsonb_typeof(r->'taxpayerTin') IS DISTINCT FROM 'string'
 OR coalesce(r->>'taxpayerTin','') !~ '^[0-9]{12,13}$'
 OR jsonb_typeof(r->'taxpayerName') IS DISTINCT FROM 'string'
 OR length(coalesce(r->>'taxpayerName','')) NOT BETWEEN 1 AND 256
 OR btrim(r->>'taxpayerName')<>r->>'taxpayerName'
 OR coalesce(r->>'jurisdictionSource','') NOT IN ('DEMO_FIXTURE','UNAVAILABLE')
 OR r - ARRAY['version','taxpayerTin','taxpayerName','jurisdictionSource','taxZone','taxRange','taxCircle'] <> '{}'::jsonb
 OR p_details ?| ARRAY['allocations','jurisdictionContractVersion']
 OR p_details->>'combinedPayment'='true' OR s ? 'allocationItems'
 OR coalesce(s->>'paymentCategory','') IN ('','TRAVEL_TAX')
 OR jsonb_typeof(p_details->'lines') IS DISTINCT FROM 'array'
 OR jsonb_typeof(s->'items') IS DISTINCT FROM 'array'
 THEN RETURN NULL; END IF;
 IF jsonb_array_length(p_details->'lines')<1 OR jsonb_array_length(s->'items')<1 THEN RETURN NULL; END IF;
 FOREACH k IN ARRAY ARRAY['taxpayerTin','taxpayerName'] LOOP
  IF p_details->k IS DISTINCT FROM r->k OR s->k IS DISTINCT FROM r->k THEN RETURN NULL; END IF;
 END LOOP;
 FOREACH k IN ARRAY ARRAY['taxZone','taxCircle','taxRange'] LOOP
  IF r->>'jurisdictionSource'='UNAVAILABLE' THEN
   IF r ? k THEN RETURN NULL; END IF;
   v:=CASE WHEN k='taxRange' THEN NULL ELSE to_jsonb('—'::text) END;
  ELSE
   IF jsonb_typeof(r->k) IS DISTINCT FROM 'string' OR length(coalesce(r->>k,'')) NOT BETWEEN 1 AND 256
    OR r->>k='—' OR btrim(r->>k)<>r->>k OR position(',' in r->>k)>0 THEN RETURN NULL; END IF;
   v:=r->k;
  END IF;
  IF p_details->k IS DISTINCT FROM v OR s->k IS DISTINCT FROM v THEN RETURN NULL; END IF;
 END LOOP;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_details->'lines') x
    WHERE jsonb_typeof(x) IS DISTINCT FROM 'object'
    OR (x ? 'taxpayerTin' AND x->'taxpayerTin' IS DISTINCT FROM r->'taxpayerTin'))
 THEN RETURN NULL; END IF;
 RETURN r;
END;
$single$;
REVOKE ALL ON FUNCTION taxpay_guest_private.recorded_single_recipient_identity(jsonb) FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION taxpay_guest_private.recorded_allocation_jurisdiction(p_details jsonb,p_index integer,p_key text)
RETURNS text LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path='' AS $jurisdiction$
DECLARE
 s jsonb; aa jsonb; ss jsonb; ll jsonb; ii jsonb;
 a jsonb; sa jsonb; n integer; aid text; tin text;
 av text; sv text; pv text; dv text; pt text; dt text; single_recipient jsonb;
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
 IF p_details ? 'recipientIdentitySnapshot' OR s ? 'recipientIdentitySnapshot' THEN
  single_recipient:=taxpay_guest_private.recorded_single_recipient_identity(p_details);
  IF single_recipient IS NULL OR (p_index IS NOT NULL AND (p_index<0 OR p_index>=n)) THEN RETURN ''; END IF;
  RETURN coalesce(single_recipient->>p_key,'');
 END IF;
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


-- Validate only new inserts. Exact old retries resolve against the unchanged
-- stored source payload before INSERT and do not consult the current catalogue.
CREATE FUNCTION demo_payment.validate_single_recipient_identity_snapshot()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $guard$
DECLARE d jsonb; r jsonb; expected jsonb; l jsonb; v_beneficiary text;
BEGIN
 d:=new.data->'details';
 IF NOT (coalesce(d ? 'recipientIdentitySnapshot',false) OR
         coalesce(d->'receiptSnapshot' ? 'recipientIdentitySnapshot',false)) THEN RETURN new; END IF;
 r:=taxpay_guest_private.recorded_single_recipient_identity(d);
 IF r IS NULL OR new.service_code='TRAVEL_TAX'
 OR d#>>'{receiptSnapshot,paymentCategory}' IS DISTINCT FROM new.service_code
 THEN RAISE EXCEPTION 'INVALID_SINGLE_RECIPIENT_IDENTITY'; END IF;
 expected:=taxpay_guest_private.expected_demo_allocation_jurisdiction(r->>'taxpayerTin');
 IF r - ARRAY['version','taxpayerTin','taxpayerName'] IS DISTINCT FROM expected
 THEN RAISE EXCEPTION 'INVALID_SINGLE_RECIPIENT_JURISDICTION'; END IF;
 FOR l IN SELECT value FROM jsonb_array_elements(d->'lines') LOOP
  IF l ? 'beneficiary' THEN
   v_beneficiary:=l->>'beneficiary';
   IF v_beneficiary IS NULL OR (
     v_beneficiary IS DISTINCT FROM 'SAVED_TIN:'||(r->>'taxpayerTin')
     AND (expected->>'jurisdictionSource'<>'DEMO_FIXTURE' OR
       v_beneficiary IS DISTINCT FROM 'user'||substring(expected->>'taxCircle' from 8)))
   THEN RAISE EXCEPTION 'SINGLE_RECIPIENT_ALLOCATION_MISMATCH'; END IF;
  END IF;
 END LOOP;
 RETURN new;
END;
$guard$;
REVOKE ALL ON FUNCTION demo_payment.validate_single_recipient_identity_snapshot() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER validate_single_recipient_identity_snapshot
 BEFORE INSERT ON demo_payment.story_payments FOR EACH ROW
 EXECUTE FUNCTION demo_payment.validate_single_recipient_identity_snapshot();


-- Existing canonical synthetic-payment trigger: require equal raw/print snapshots
-- for the new opt-in contract, without changing historical request fingerprints.
DO $guard$
DECLARE oid0 regprocedure:='demo_payment.validate_demo_authorized_payment()'::regprocedure;
 olddef text; newdef text; beforemeta jsonb; aftermeta jsonb;
 anchor text:=$old$v_allocation_view := v_snapshot->'allocationItems'->v_i;$old$;
 replacement text:=$new$v_allocation_view := v_snapshot->'allocationItems'->v_i;
      IF NOT (new.data->'details' ? 'jurisdictionContractVersion')
       AND (v_allocation ?| array['jurisdictionSource','taxZone','taxRange','taxCircle']
         OR v_allocation_view ?| array['jurisdictionSource','taxZone','taxRange','taxCircle'])
      THEN RAISE EXCEPTION 'INVALID_ALLOCATION_JURISDICTION'; END IF;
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
 anchor text:=$old$'economicCode',v_code));$old$;
 replacement text:=$new$'economicCode',v_code)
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
 -- The existing on-behalf Return legacy branch has already validated the
 -- single recipient event, original TIN, head and amount. Its new snapshot
 -- contains no sibling or payer identity.
 anchor:=$old$|| CASE WHEN v_legacy THEN '{}'::jsonb ELSE jsonb_build_object('allocationItems',v_alloc) END$old$;
 replacement:=$new$|| CASE WHEN v_legacy THEN
      CASE WHEN taxpay_guest_private.recorded_single_recipient_identity(d) IS NOT NULL THEN
        jsonb_strip_nulls(jsonb_build_object(
          'recipientIdentitySnapshot',taxpay_guest_private.recorded_single_recipient_identity(d),
          'taxZone',coalesce(taxpay_guest_private.recorded_single_recipient_identity(d)->>'taxZone','—'),
          'taxCircle',coalesce(taxpay_guest_private.recorded_single_recipient_identity(d)->>'taxCircle','—'),
          'taxRange',taxpay_guest_private.recorded_single_recipient_identity(d)->>'taxRange'))
        ELSE '{}'::jsonb END
      ELSE jsonb_build_object('allocationItems',v_alloc) END$new$;
 IF length(newdef)-length(replace(newdef,anchor,''))<>length(anchor)
 THEN RAISE EXCEPTION 'JURISDICTION_LEGACY_RECIPIENT_BASELINE_MISMATCH'; END IF;
 newdef:=replace(newdef,anchor,replacement);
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
DO $single_verify$
DECLARE r jsonb:='{"version":1,"taxpayerTin":"222222222222","taxpayerName":"User 2","jurisdictionSource":"DEMO_FIXTURE","taxZone":"Taxes Zone 2","taxRange":"Range-2","taxCircle":"circle-2"}';
 d jsonb; s jsonb; bad jsonb;
BEGIN
 s:=(r - ARRAY['version','jurisdictionSource'])||jsonb_build_object('recipientIdentitySnapshot',r,
  'paymentCategory','ADVANCE_TAX','items','[{}]'::jsonb);
 d:=(r - ARRAY['version','jurisdictionSource'])||jsonb_build_object('recipientIdentitySnapshot',r,
  'receiptSnapshot',s,'payerTin','111111111111','payerMode','OTHER','lines','[{"beneficiary":"SAVED_TIN:222222222222"}]'::jsonb);
 IF taxpay_guest_private.recorded_single_recipient_identity(d) IS DISTINCT FROM r
 OR taxpay_guest_private.recorded_allocation_jurisdiction(d,0,'taxCircle')<>'circle-2'
 OR taxpay_guest_private.recorded_allocation_jurisdiction(d,0,'taxRange')<>'Range-2'
 OR taxpay_guest_private.recorded_allocation_jurisdiction(d,1,'taxCircle')<>''
 OR taxpay_guest_private.recorded_single_recipient_identity(d#-'{receiptSnapshot,taxRange}') IS NOT NULL
 OR taxpay_guest_private.recorded_single_recipient_identity(jsonb_set(d,'{taxpayerTin}','"111111111111"')) IS NOT NULL
 OR taxpay_guest_private.recorded_single_recipient_identity(d||'{"allocations":[]}'::jsonb) IS NOT NULL
 OR taxpay_guest_private.recorded_single_recipient_identity(jsonb_set(d,'{lines,0,taxpayerTin}','"111111111111"')) IS NOT NULL
 OR taxpay_guest_private.recorded_allocation_jurisdiction(d#-'{receiptSnapshot,recipientIdentitySnapshot}',0,'taxCircle')<>''
 OR has_function_privilege('anon','taxpay_guest_private.recorded_single_recipient_identity(jsonb)','EXECUTE')
 OR has_function_privilege('authenticated','taxpay_guest_private.recorded_single_recipient_identity(jsonb)','EXECUTE')
 OR has_function_privilege('service_role','taxpay_guest_private.recorded_single_recipient_identity(jsonb)','EXECUTE')
 THEN RAISE EXCEPTION 'SINGLE_RECIPIENT_SNAPSHOT_CONTRACT_FAILED'; END IF;
END;
$single_verify$;

COMMIT;
