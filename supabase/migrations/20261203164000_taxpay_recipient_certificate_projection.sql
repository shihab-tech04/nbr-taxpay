-- M01: derive a recipient-only receipt from already eligible immutable rows.
-- This helper has no caller-facing grant and is invoked by the existing
-- capability/auth-scoped notice function, not by caller-supplied ownership.
BEGIN;
CREATE FUNCTION taxpay_guest_private.recipient_certificate_projection(p_target text,p_events jsonb)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path TO '' AS $project$
DECLARE
  v_id uuid; p demo_payment.story_payments%ROWTYPE;
  d jsonb; snap jsonb; e jsonb; a jsonb; l jsonb; s jsonb; n integer;
  v_items jsonb:='[]'; v_alloc jsonb:='[]'; v_seen text[]:=ARRAY[]::text[];
  v_total bigint:=0; v_parent_total numeric; v_minor bigint; v_head bigint;
  v_code text; v_name text; v_bn text; v_tin text; v_year text; v_ref text;
  v_payer text; v_first jsonb; v_key text; v_component numeric; v_sum numeric;
  v_legacy boolean:=false; v_method text;
BEGIN
  IF p_target IS NULL OR p_target !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}(:allocation:[1-9][0-9]{0,5}|:legacy:1)?$'
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;
  v_id:=split_part(p_target,':',1)::uuid;
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(p_events) x
      WHERE x->>'paymentId'=v_id::text AND (p_target=v_id::text OR x->>'eventId'=p_target))
  THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;
  SELECT * INTO p FROM demo_payment.story_payments WHERE id=v_id
    AND status='SIMULATED_SUCCESS' AND data->>'origin'='TAXPAY_UI';
  IF NOT FOUND THEN RETURN NULL; END IF;
  d:=p.data->'details'; snap:=d->'receiptSnapshot';
  v_ref:=coalesce(nullif(d->>'receiptReference',''),nullif(snap->>'challanNo',''));
  IF v_ref IS NULL OR p.service_code IN ('GIFT_TAX','TRAVEL_TAX') THEN RETURN NULL; END IF;
  v_payer:=coalesce(nullif(btrim(d->>'payerName'),''),'Name not available');
  v_method:=coalesce(d->>'paymentMethod',snap->>'paymentMethod','SIMULATED');
  IF v_method NOT IN ('SIMULATED','BKASH','NAGAD','ROCKET','SONALI_E_SHEBA','A_CHALLAN_CARD','BEFTN_RTGS','INTERNET_BANKING','VISA','MASTERCARD','BANK_BRANCH') THEN v_method:='SIMULATED'; END IF;
  IF jsonb_typeof(d->'allocations')='array' THEN
    IF d->>'allocationContractVersion' NOT IN ('3','5')
       OR jsonb_typeof(d->'lines') IS DISTINCT FROM 'array'
       OR jsonb_array_length(d->'lines')<>jsonb_array_length(d->'allocations')
       OR EXISTS(SELECT 1 FROM jsonb_array_elements(d->'allocations') x WHERE coalesce(x->>'amountMinor','') !~ '^[1-9][0-9]{0,11}$')
    THEN RETURN NULL; END IF;
    SELECT sum((x->>'amountMinor')::numeric) INTO v_parent_total FROM jsonb_array_elements(d->'allocations') x;
    IF v_parent_total IS DISTINCT FROM p.amount_minor::numeric THEN RETURN NULL; END IF;
  ELSE
    v_legacy:=true;
    IF p.service_code<>'TAX_WITH_RETURN' OR d->>'payerMode' IS DISTINCT FROM 'OTHER'
       OR jsonb_typeof(d->'lines') IS DISTINCT FROM 'array' OR jsonb_array_length(d->'lines')<>1
       OR jsonb_typeof(snap->'items') IS DISTINCT FROM 'array' OR jsonb_array_length(snap->'items')<>1
    THEN RETURN NULL; END IF;
  END IF;
  FOR e IN SELECT x FROM jsonb_array_elements(p_events) x
    WHERE x->>'paymentId'=v_id::text AND (p_target=v_id::text OR x->>'eventId'=p_target)
    ORDER BY split_part(x->>'eventId',':',3)::integer
  LOOP
    IF e->>'paymentStatus'='SIMULATED_INITIATED' OR e->>'receiptReference' IS DISTINCT FROM v_ref
       OR coalesce(e->>'amountMinor','') !~ '^[1-9][0-9]{0,11}$'
       OR coalesce(e->>'headId','') !~ '^[1-9][0-9]{0,8}$'
    THEN RETURN NULL; END IF;
    v_minor:=(e->>'amountMinor')::bigint; v_head:=(e->>'headId')::bigint;
    v_year:=e->>'assessmentYear';
    IF coalesce(v_year,'') !~ '^20[0-9]{2}-[0-9]{2}$'
       OR right(v_year,2)::integer<>(substring(v_year,3,2)::integer+1)%100
    THEN RETURN NULL; END IF;
    IF v_legacy THEN
      IF e->>'eventId' IS DISTINCT FROM v_id::text||':legacy:1' OR e->>'allocationId' IS NOT NULL
         OR v_head<>125 OR e->>'recipientTin' IS NULL OR v_minor<>p.amount_minor
      THEN RETURN NULL; END IF;
      a:=d->'lines'->0; l:=snap->'items'->0;
      v_tin:=d->>'taxpayerTin'; v_name:=coalesce(nullif(d->>'taxpayerName',''),snap->>'taxpayerName');
      IF v_tin IS DISTINCT FROM e->>'recipientTin' OR snap->>'taxpayerTin' IS DISTINCT FROM v_tin
         OR a->>'headId' IS DISTINCT FROM '125' OR a->>'amountMinor' IS DISTINCT FROM e->>'amountMinor'
         OR a->>'assessmentYear' IS DISTINCT FROM v_year
      THEN RETURN NULL; END IF;
      v_bn:=l->>'headNameBn';
    ELSE
      IF e->>'eventId' !~ (v_id::text||':allocation:[1-9][0-9]{0,5}$')
         OR e->>'allocationId' IS NULL OR e->>'allocationId'=ANY(v_seen)
      THEN RETURN NULL; END IF;
      n:=split_part(e->>'eventId',':',3)::integer-1;
      a:=d->'allocations'->n; l:=d->'lines'->n; s:=snap->'allocationItems'->n;
      v_tin:=a->>'taxpayerTin'; v_name:=a->>'taxpayerName';
      IF a->>'allocationId' IS DISTINCT FROM e->>'allocationId'
         OR a->>'headId' IS DISTINCT FROM e->>'headId'
         OR a->>'assessmentYear' IS DISTINCT FROM v_year
         OR a->>'amountMinor' IS DISTINCT FROM e->>'amountMinor'
         OR (e->>'recipientTin' IS NOT NULL AND v_tin IS DISTINCT FROM e->>'recipientTin')
         OR s->>'allocationId' IS DISTINCT FROM a->>'allocationId'
         OR s->>'taxpayerTin' IS DISTINCT FROM v_tin
         OR s->>'assessmentYear' IS DISTINCT FROM v_year
         OR s->>'amountMinor' IS DISTINCT FROM e->>'amountMinor'
         OR s->>'economicCode' IS DISTINCT FROM l->>'economicCode'
         OR s->>'paymentServiceEn' IS DISTINCT FROM l->>'headNameEn'
      THEN RETURN NULL; END IF;
      v_seen:=array_append(v_seen,e->>'allocationId');
      v_bn:=s->>'paymentServiceBn';
    END IF;
    v_code:=l->>'economicCode';
    IF l->>'headId' IS DISTINCT FROM e->>'headId' OR coalesce(v_tin,'') !~ '^[0-9]{12,13}$'
       OR coalesce(btrim(v_name),'')='' OR coalesce(btrim(v_code),'')=''
       OR coalesce(btrim(l->>'headNameEn'),'')='' OR jsonb_typeof(l->'totalAmount') IS DISTINCT FROM 'number'
       OR (l->>'totalAmount')::numeric*100 IS DISTINCT FROM v_minor::numeric
    THEN RETURN NULL; END IF;
    v_sum:=0;
    FOREACH v_key IN ARRAY ARRAY['taxAmount','penaltyAmount','surchargeAmount','interestAmount'] LOOP
      IF jsonb_typeof(l->v_key) IS DISTINCT FROM 'number' THEN RETURN NULL; END IF;
      v_component:=(l->>v_key)::numeric*100;
      IF v_component<0 OR trunc(v_component)<>v_component THEN RETURN NULL; END IF;
      v_sum:=v_sum+v_component;
    END LOOP;
    IF v_sum<>v_minor THEN RETURN NULL; END IF;
    v_items:=v_items||jsonb_build_array(jsonb_build_object('headId',v_head,'economicCode',v_code,
      'headNameEn',l->>'headNameEn','headNameBn',coalesce(nullif(v_bn,''),l->>'headNameEn'),
      'taxAmount',l->'taxAmount','penaltyAmount',l->'penaltyAmount','surchargeAmount',l->'surchargeAmount',
      'interestAmount',l->'interestAmount','totalAmount',v_minor::numeric/100));
    v_first:=coalesce(v_first,jsonb_build_object('taxpayerTin',v_tin,'taxpayerName',v_name,'assessmentYear',v_year));
    IF NOT v_legacy THEN
      v_alloc:=v_alloc||jsonb_build_array(jsonb_build_object('allocationId',e->>'allocationId',
        'taxpayerTin',v_tin,'taxpayerName',v_name,'assessmentYear',v_year,'amountMinor',v_minor,
        'paymentServiceEn',l->>'headNameEn','paymentServiceBn',coalesce(nullif(v_bn,''),l->>'headNameEn'),
        'economicCode',v_code));
    END IF;
    v_total:=v_total+v_minor;
  END LOOP;
  IF v_total<=0 OR v_total>p.amount_minor THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('id',v_id,'paymentTransactionId',v_id,'challanNo',v_ref,'tokenNumber','',
    'paymentCategory',p.service_code,'payerName',v_payer,'payerTin','',
    'taxpayerTin',v_first->>'taxpayerTin','taxpayerName',v_first->>'taxpayerName',
    'assessmentYear',v_first->>'assessmentYear','taxZone','','taxCircle','',
    'paymentMethod',v_method,'gatewayTransactionId','','createdAt',p.created_at,'completedAt',p.created_at,
    'treasuryStatus','GATEWAY_SUCCESS','taxCreditStatus','PENDING_RECONCILIATION',
    'isSimulatedDemo',true,'isRepresentativePayment',true,'isWithholding',false,
    'items',v_items,'totalAmount',v_total::numeric/100)
    || CASE WHEN v_legacy THEN '{}'::jsonb ELSE jsonb_build_object('allocationItems',v_alloc) END;
END;
$project$;
REVOKE ALL ON FUNCTION taxpay_guest_private.recipient_certificate_projection(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;

-- Keep existing scope calculation and grant metadata; add a read-only action.
DO $route$
DECLARE v_sig text; v_oid regprocedure; v_original text; v_revised text; v_anchor text;
  v_before jsonb; v_after jsonb;
BEGIN
  FOREACH v_sig IN ARRAY ARRAY[
    'public.taxpay_demo_received_payment_notices(text,text,text,integer,integer)',
    'public.taxpay_account_received_payment_notices(text,text,integer,integer)'
  ] LOOP
    v_oid:=v_sig::regprocedure; v_original:=pg_catalog.pg_get_functiondef(v_oid);
    v_anchor:=$anchor$p_action NOT IN ('list','unread','ack','state-list','dismiss','mark-read','mark-unread')$anchor$;
    IF strpos(v_original,v_anchor)=0 THEN RAISE EXCEPTION 'CERTIFICATE_STATE_DEPENDENCY_MISSING'; END IF;
    v_revised:=replace(v_original,v_anchor,replace(v_anchor,'''mark-unread'')','''mark-unread'',''certificate'')'));
    v_anchor:=$anchor$IF p_action IN ('ack','dismiss','mark-read','mark-unread') THEN$anchor$;
    IF (length(v_revised)-length(replace(v_revised,v_anchor,'')))/length(v_anchor)<>1
    THEN RAISE EXCEPTION 'CERTIFICATE_SCOPE_BASELINE_MISMATCH'; END IF;
    v_revised:=replace(v_revised,v_anchor,$action$IF p_action='certificate' THEN
    RETURN taxpay_guest_private.recipient_certificate_projection(p_event_id,v_events);
  END IF;
  $action$||v_anchor);
    IF strpos(v_sig,'_demo_')>0 THEN
      v_anchor:=$anchor$NULL::text AS recipient_tin,l.value->>'headId',$anchor$;
      IF strpos(v_revised,v_anchor)=0 THEN RAISE EXCEPTION 'CERTIFICATE_LEGACY_SCOPE_MISMATCH'; END IF;
      v_revised:=replace(v_revised,v_anchor,$legacy$CASE WHEN p.data->'details'->>'taxpayerTin' IN (v_tin12,v_tin13,v_registered_tin)
        THEN p.data->'details'->>'taxpayerTin' ELSE NULL END AS recipient_tin,l.value->>'headId',$legacy$);
    END IF;
    SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,'config',proconfig)
      INTO v_before FROM pg_catalog.pg_proc WHERE oid=v_oid;
    EXECUTE v_revised;
    SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,'config',proconfig)
      INTO v_after FROM pg_catalog.pg_proc WHERE oid=v_oid;
    IF v_before IS DISTINCT FROM v_after OR pg_catalog.pg_get_functiondef(v_oid) IS DISTINCT FROM v_revised
    THEN RAISE EXCEPTION 'CERTIFICATE_SCOPE_DRIFT'; END IF;
  END LOOP;
END;
$route$;
CREATE FUNCTION public.taxpay_demo_received_payment_certificate(p_capability_hash text,p_payment_id uuid,p_event_id text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $rpc$
BEGIN
  IF p_payment_id IS NULL OR (p_event_id IS NOT NULL AND split_part(p_event_id,':',1)<>p_payment_id::text)
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;
  RETURN public.taxpay_demo_received_payment_notices(p_capability_hash,'certificate',coalesce(p_event_id,p_payment_id::text),0,100);
END;
$rpc$;
REVOKE ALL ON FUNCTION public.taxpay_demo_received_payment_certificate(text,uuid,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.taxpay_demo_received_payment_certificate(text,uuid,text) TO service_role;
CREATE FUNCTION public.taxpay_account_received_payment_certificate(p_payment_id uuid,p_event_id text DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path TO '' AS $rpc$
BEGIN
  IF p_payment_id IS NULL OR (p_event_id IS NOT NULL AND split_part(p_event_id,':',1)<>p_payment_id::text)
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;
  RETURN public.taxpay_account_received_payment_notices('certificate',coalesce(p_event_id,p_payment_id::text),0,100);
END;
$rpc$;
REVOKE ALL ON FUNCTION public.taxpay_account_received_payment_certificate(uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_account_received_payment_certificate(uuid,text) TO authenticated;
COMMIT;
