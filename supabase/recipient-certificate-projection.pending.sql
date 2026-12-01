-- Pending versioned migration: recipient certificate projection.
-- Run only in an isolated restored database for acceptance before controlled migration.
-- Existing notice RPCs remain the sole authority for which allocation events
-- the Auth UID or opaque preview capability may see. No payer session fallback.
-- No payment/credit mutation, new grants on source tables, or official certificate claim.
BEGIN;

-- Add only display metadata from the already-authorized immutable allocation.
-- Preserve original Auth/TIN binding, ACK table, pagination and no-credit provenance.
CREATE OR REPLACE FUNCTION public.taxpay_account_received_payment_notices(
  p_action text DEFAULT 'unread',
  p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0,
  p_limit integer DEFAULT 100
) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO ''
AS $received$
DECLARE
  v_actor uuid := auth.uid();
  v_events jsonb;
  v_page jsonb;
  v_total integer;
  v_ack timestamptz;
BEGIN
  IF v_actor IS NULL OR NOT EXISTS (
    SELECT 1 FROM auth.users u
    WHERE u.id=v_actor
      AND (u.email_confirmed_at IS NOT NULL OR u.phone_confirmed_at IS NOT NULL)
  ) THEN
    RAISE EXCEPTION 'AUTHENTICATED_VERIFIED_USER_REQUIRED' USING ERRCODE='42501';
  END IF;
  IF p_action IS NULL OR p_action NOT IN ('list','unread','ack')
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;

  -- Return only immutable source allocations that match the APPROVER-BOUND
  -- registered TIN for this exact Auth UID. Never accept a client TIN or
  -- browser-owned payer session as proof of recipient identity.
  WITH verified_tins AS (
    SELECT DISTINCT profile.tin, binding.user_id
    FROM public.sim_payment_account_bindings binding
    JOIN public.taxpay_taxpayer_registration_profiles profile
      ON profile.account_id=binding.user_id
    WHERE binding.owner_uid=v_actor
      AND profile.tin ~ '^[0-9]{12,13}.project_received_payment_certificate(
  p_payment_id uuid, p_events jsonb
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=''
AS $projection$
DECLARE
  parent record;
  details jsonb;
  snapshot jsonb;
  event jsonb;
  source_allocation jsonb;
  saved_allocation jsonb;
  head jsonb;
  ordinal integer;
  allocation_id text;
  result_allocations jsonb := '[]'::jsonb;
  result_items jsonb := '[]'::jsonb;
  any_withholding boolean := false;
  seen text[] := ARRAY[]::text[];
  total_minor bigint := 0;
  amount_minor bigint;
  payment_method text;
  payer_name text;
  reference text;
  year_label text;
BEGIN
  IF p_payment_id IS NULL OR jsonb_typeof(p_events) IS DISTINCT FROM 'array'
    OR jsonb_array_length(p_events)=0 THEN
    RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501';
  END IF;
  SELECT p.id,p.created_at,p.service_code,p.status,p.data INTO parent
    FROM demo_payment.story_payments p
    WHERE p.id=p_payment_id AND p.data->>'origin'='TAXPAY_UI';
  IF NOT FOUND OR parent.status IS DISTINCT FROM 'SIMULATED_SUCCESS' THEN RETURN NULL; END IF;
  -- The only currently evidenced recipient allocation contract is combined
  -- Other Tax. Gift and travel require separate verified eligibility rules.
  IF parent.service_code IS DISTINCT FROM 'OTHER_TAX_PAYMENT' THEN RETURN NULL; END IF;
  details:=parent.data->'details';
  snapshot:=details->'receiptSnapshot';
  IF coalesce(details->>'allocationContractVersion','') NOT IN ('3','5')
    OR jsonb_typeof(details->'allocations') IS DISTINCT FROM 'array'
    OR jsonb_typeof(snapshot->'allocationItems') IS DISTINCT FROM 'array'
    OR jsonb_typeof(snapshot->'items') IS DISTINCT FROM 'array'
    OR jsonb_array_length(details->'allocations')<>jsonb_array_length(snapshot->'allocationItems')
    OR jsonb_array_length(details->'allocations')<>jsonb_array_length(snapshot->'items')
    OR snapshot->>'paymentCategory' IS DISTINCT FROM parent.service_code
    OR snapshot->>'isSimulatedDemo' IS DISTINCT FROM 'true'
  THEN RETURN NULL; END IF;
  payer_name:=btrim(coalesce(details->>'payerName',''));
  payment_method:=details->>'paymentMethod';
  reference:=coalesce(nullif(details->>'receiptReference',''),snapshot->>'challanNo');
  IF length(payer_name) NOT BETWEEN 1 AND 200
    OR payer_name IS DISTINCT FROM btrim(snapshot->>'payerName')
    OR reference IS NULL OR reference IS DISTINCT FROM snapshot->>'challanNo'
    OR length(reference) NOT BETWEEN 1 AND 200
    OR payment_method IS DISTINCT FROM snapshot->>'paymentMethod'
    OR coalesce(payment_method,'') NOT IN ('BKASH','NAGAD','ROCKET','SONALI_E_SHEBA','A_CHALLAN_CARD',
      'BEFTN_RTGS','INTERNET_BANKING','VISA','MASTERCARD','BANK_BRANCH','SIMULATED')
  THEN RETURN NULL; END IF;

  FOR event IN SELECT value FROM jsonb_array_elements(p_events) LOOP
    IF event->>'paymentId' IS DISTINCT FROM p_payment_id::text
      OR event->>'eventId' IS NULL
      OR event->>'eventId' !~ ('^'||p_payment_id::text||':allocation:[1-9][0-9]{0,5}$')
    THEN RETURN NULL; END IF;
    ordinal:=split_part(event->>'eventId',':',3)::integer;
    allocation_id:=event->>'allocationId';
    IF allocation_id IS NULL OR allocation_id=ANY(seen)
      OR ordinal>jsonb_array_length(details->'allocations') THEN RETURN NULL; END IF;
    source_allocation:=details->'allocations'->(ordinal-1);
    saved_allocation:=snapshot->'allocationItems'->(ordinal-1);
    head:=snapshot->'items'->(ordinal-1);
    IF source_allocation->>'allocationId' IS DISTINCT FROM allocation_id
      OR saved_allocation->>'allocationId' IS DISTINCT FROM allocation_id
      OR source_allocation->>'taxpayerTin' IS DISTINCT FROM saved_allocation->>'taxpayerTin'
      OR coalesce(source_allocation->>'taxpayerTin','') !~ '^[0-9]{12,13}$'
      OR (event->>'recipientTin' IS NOT NULL AND event->>'recipientTin' IS DISTINCT FROM source_allocation->>'taxpayerTin')
      OR source_allocation->>'assessmentYear' IS DISTINCT FROM event->>'assessmentYear'
      OR saved_allocation->>'assessmentYear' IS DISTINCT FROM event->>'assessmentYear'
      OR coalesce(event->>'assessmentYear','') !~ '^20[0-9]{2}-[0-9]{2}$'
      OR source_allocation->>'headId' IS DISTINCT FROM event->>'headId'
      OR head->>'headId' IS DISTINCT FROM event->>'headId'
      OR coalesce(event->>'headId','') !~ '^[1-9][0-9]{0,5}$'
      OR coalesce(event->>'amountMinor','') !~ '^[1-9][0-9]{0,11}$'
      OR source_allocation->>'amountMinor' IS DISTINCT FROM event->>'amountMinor'
      OR saved_allocation->>'amountMinor' IS DISTINCT FROM event->>'amountMinor'
      OR coalesce(head->>'totalAmount','') !~ '^[0-9]{1,12}(\.[0-9]{1,2})?$'
      OR coalesce(btrim(saved_allocation->>'paymentServiceEn'),'')=''
      OR saved_allocation->>'paymentServiceEn' IS DISTINCT FROM head->>'headNameEn'
      OR coalesce(saved_allocation->>'economicCode','') IS DISTINCT FROM coalesce(head->>'economicCode','')
      OR coalesce(btrim(saved_allocation->>'taxpayerName'),'')=''
    THEN RETURN NULL; END IF;
    amount_minor:=(event->>'amountMinor')::bigint;
    IF (head->>'totalAmount')::numeric*100<>amount_minor THEN RETURN NULL; END IF;
    -- Explicit allowlist: no parent total, other allocations, payer contact,
    -- remarks, guest capability, session ID, tax credit or reusable payment data.
    result_allocations:=result_allocations||jsonb_build_array(jsonb_build_object(
      'allocationId',allocation_id,
      'taxpayerName',saved_allocation->>'taxpayerName',
      'taxpayerTin',source_allocation->>'taxpayerTin',
      'paymentServiceEn',saved_allocation->>'paymentServiceEn',
      'paymentServiceBn',coalesce(nullif(saved_allocation->>'paymentServiceBn',''),saved_allocation->>'paymentServiceEn'),
      'assessmentYear',event->>'assessmentYear','amountMinor',amount_minor,
      'economicCode',coalesce(head->>'economicCode','')
    ));
    -- Only the fields already reconciled above; no invented tax sub-breakdown.
    -- Receipt renderer consumes the verified allocation rows directly.
    any_withholding:=any_withholding OR coalesce(source_allocation->>'serviceCode','')='SOURCE_TAX_DEPOSIT' OR coalesce(source_allocation->>'isWithholding','')='true';
    seen:=array_append(seen,allocation_id);
    total_minor:=total_minor+amount_minor;
    IF total_minor>9007199254740991 THEN RETURN NULL; END IF;
  END LOOP;
  SELECT string_agg(DISTINCT a.value->>'assessmentYear',', ' ORDER BY a.value->>'assessmentYear')
    INTO year_label FROM jsonb_array_elements(result_allocations) a(value);
  RETURN jsonb_build_object(
    'id',parent.id,'paymentTransactionId',parent.id,'challanNo',reference,'tokenNumber','',
    'paymentCategory',parent.service_code,'assessmentYear',year_label,
    'payerName',payer_name,'payerTin','',
    'isRepresentativePayment',true,'taxZone','','taxCircle','',
    'isWithholding',any_withholding,'items',result_items,'allocationItems',result_allocations,
    'totalAmount',total_minor::numeric/100,'paymentMethod',payment_method,
    'gatewayTransactionId',parent.id,'treasuryStatus','GATEWAY_SUCCESS',
    'taxCreditStatus','PENDING_RECONCILIATION',
    'createdAt',parent.created_at,'completedAt',parent.created_at,'isSimulatedDemo',true
  );
END;
$projection$;
REVOKE ALL ON FUNCTION taxpay_guest_private.project_received_payment_certificate(uuid,jsonb)
  FROM PUBLIC,anon,authenticated,service_role;

-- Both entrypoints use the original server-side eligibility feed, including
-- read allocations, with stable pagination. A parent UUID is never proof of
-- entitlement. The private projection is not executable by browser roles.
CREATE OR REPLACE FUNCTION public.taxpay_account_received_payment_certificate(p_payment_id uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $auth$
DECLARE
  page jsonb; events jsonb:='[]'::jsonb; offset_rows integer:=0;
  total_rows integer; current_total integer; chunk_size integer;
BEGIN
  IF p_payment_id IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;
  LOOP
    page:=public.taxpay_account_received_payment_notices('list',NULL,offset_rows,100);
    current_total:=(page->>'total')::integer;
    chunk_size:=jsonb_array_length(page->'items');
    IF total_rows IS NULL THEN total_rows:=current_total; END IF;
    IF current_total IS DISTINCT FROM total_rows OR current_total>10000
      OR chunk_size IS NULL OR chunk_size>100
      OR (page->>'offset')::integer IS DISTINCT FROM offset_rows
    THEN RAISE EXCEPTION 'RECIPIENT_CERTIFICATE_SCOPE_CHANGED'; END IF;
    events:=events||coalesce((SELECT jsonb_agg(item.value) FROM jsonb_array_elements(page->'items') item(value)
      WHERE item.value->>'paymentId'=p_payment_id::text),'[]'::jsonb);
    offset_rows:=offset_rows+chunk_size;
    EXIT WHEN offset_rows=total_rows;
    IF chunk_size=0 OR offset_rows>total_rows THEN RAISE EXCEPTION 'RECIPIENT_CERTIFICATE_SCOPE_CHANGED'; END IF;
  END LOOP;
  RETURN taxpay_guest_private.project_received_payment_certificate(p_payment_id,events);
END;
$auth$;
REVOKE ALL ON FUNCTION public.taxpay_account_received_payment_certificate(uuid)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_account_received_payment_certificate(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.taxpay_demo_received_payment_certificate(p_capability_hash text,p_payment_id uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $preview$
DECLARE
  page jsonb; events jsonb:='[]'::jsonb; offset_rows integer:=0;
  total_rows integer; current_total integer; chunk_size integer;
BEGIN
  IF p_payment_id IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;
  LOOP
    page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,offset_rows,100);
    current_total:=(page->>'total')::integer;
    chunk_size:=jsonb_array_length(page->'items');
    IF total_rows IS NULL THEN total_rows:=current_total; END IF;
    IF current_total IS DISTINCT FROM total_rows OR current_total>10000
      OR chunk_size IS NULL OR chunk_size>100
      OR (page->>'offset')::integer IS DISTINCT FROM offset_rows
    THEN RAISE EXCEPTION 'RECIPIENT_CERTIFICATE_SCOPE_CHANGED'; END IF;
    events:=events||coalesce((SELECT jsonb_agg(item.value) FROM jsonb_array_elements(page->'items') item(value)
      WHERE item.value->>'paymentId'=p_payment_id::text),'[]'::jsonb);
    offset_rows:=offset_rows+chunk_size;
    EXIT WHEN offset_rows=total_rows;
    IF chunk_size=0 OR offset_rows>total_rows THEN RAISE EXCEPTION 'RECIPIENT_CERTIFICATE_SCOPE_CHANGED'; END IF;
  END LOOP;
  RETURN taxpay_guest_private.project_received_payment_certificate(p_payment_id,events);
END;
$preview$;
REVOKE ALL ON FUNCTION public.taxpay_demo_received_payment_certificate(text,uuid)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_demo_received_payment_certificate(text,uuid) TO service_role;
COMMIT;

  ), eligible AS (
    SELECT DISTINCT p.id, p.created_at,
      coalesce(nullif(a.value->>'serviceCode',''),p.service_code) AS service_code,
      CASE WHEN length(btrim(coalesce(p.data->'details'->>'payerName',''))) BETWEEN 1 AND 200
        THEN btrim(p.data->'details'->>'payerName') ELSE NULL END AS payer_name,
      p.status AS payment_status,
      a.ordinality,
      a.value->>'allocationId' AS allocation_id,
      coalesce(nullif(p.data->'details'->>'receiptReference',''),
        p.data->'details'->'receiptSnapshot'->>'challanNo') AS receipt_reference,
      a.value->>'headId' AS head_id,
      a.value->>'assessmentYear' AS assessment_year,
      (a.value->>'amountMinor')::bigint AS amount_minor
    FROM demo_payment.story_payments p
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(p.data->'details'->'allocations')='array'
        THEN p.data->'details'->'allocations'
        ELSE '[]'::jsonb END
    ) WITH ORDINALITY AS a(value,ordinality)
    JOIN verified_tins bound
      ON bound.tin=a.value->>'taxpayerTin'
    WHERE p.status='SIMULATED_SUCCESS'
      AND p.data->>'origin'='TAXPAY_UI'
      AND p.data->'details'->>'payerId' IS DISTINCT FROM bound.user_id
      AND length(coalesce(a.value->>'allocationId','')) BETWEEN 1 AND 128
      AND a.value->>'amountMinor' ~ '^[1-9][0-9]{0,11}.project_received_payment_certificate(
  p_payment_id uuid, p_events jsonb
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=''
AS $projection$
DECLARE
  parent record;
  details jsonb;
  snapshot jsonb;
  event jsonb;
  source_allocation jsonb;
  saved_allocation jsonb;
  head jsonb;
  ordinal integer;
  allocation_id text;
  result_allocations jsonb := '[]'::jsonb;
  result_items jsonb := '[]'::jsonb;
  any_withholding boolean := false;
  seen text[] := ARRAY[]::text[];
  total_minor bigint := 0;
  amount_minor bigint;
  payment_method text;
  payer_name text;
  reference text;
  year_label text;
BEGIN
  IF p_payment_id IS NULL OR jsonb_typeof(p_events) IS DISTINCT FROM 'array'
    OR jsonb_array_length(p_events)=0 THEN
    RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501';
  END IF;
  SELECT p.id,p.created_at,p.service_code,p.status,p.data INTO parent
    FROM demo_payment.story_payments p
    WHERE p.id=p_payment_id AND p.data->>'origin'='TAXPAY_UI';
  IF NOT FOUND OR parent.status IS DISTINCT FROM 'SIMULATED_SUCCESS' THEN RETURN NULL; END IF;
  -- The only currently evidenced recipient allocation contract is combined
  -- Other Tax. Gift and travel require separate verified eligibility rules.
  IF parent.service_code IS DISTINCT FROM 'OTHER_TAX_PAYMENT' THEN RETURN NULL; END IF;
  details:=parent.data->'details';
  snapshot:=details->'receiptSnapshot';
  IF coalesce(details->>'allocationContractVersion','') NOT IN ('3','5')
    OR jsonb_typeof(details->'allocations') IS DISTINCT FROM 'array'
    OR jsonb_typeof(snapshot->'allocationItems') IS DISTINCT FROM 'array'
    OR jsonb_typeof(snapshot->'items') IS DISTINCT FROM 'array'
    OR jsonb_array_length(details->'allocations')<>jsonb_array_length(snapshot->'allocationItems')
    OR jsonb_array_length(details->'allocations')<>jsonb_array_length(snapshot->'items')
    OR snapshot->>'paymentCategory' IS DISTINCT FROM parent.service_code
    OR snapshot->>'isSimulatedDemo' IS DISTINCT FROM 'true'
  THEN RETURN NULL; END IF;
  payer_name:=btrim(coalesce(details->>'payerName',''));
  payment_method:=details->>'paymentMethod';
  reference:=coalesce(nullif(details->>'receiptReference',''),snapshot->>'challanNo');
  IF length(payer_name) NOT BETWEEN 1 AND 200
    OR payer_name IS DISTINCT FROM btrim(snapshot->>'payerName')
    OR reference IS NULL OR reference IS DISTINCT FROM snapshot->>'challanNo'
    OR length(reference) NOT BETWEEN 1 AND 200
    OR payment_method IS DISTINCT FROM snapshot->>'paymentMethod'
    OR coalesce(payment_method,'') NOT IN ('BKASH','NAGAD','ROCKET','SONALI_E_SHEBA','A_CHALLAN_CARD',
      'BEFTN_RTGS','INTERNET_BANKING','VISA','MASTERCARD','BANK_BRANCH','SIMULATED')
  THEN RETURN NULL; END IF;

  FOR event IN SELECT value FROM jsonb_array_elements(p_events) LOOP
    IF event->>'paymentId' IS DISTINCT FROM p_payment_id::text
      OR event->>'eventId' IS NULL
      OR event->>'eventId' !~ ('^'||p_payment_id::text||':allocation:[1-9][0-9]{0,5}$')
    THEN RETURN NULL; END IF;
    ordinal:=split_part(event->>'eventId',':',3)::integer;
    allocation_id:=event->>'allocationId';
    IF allocation_id IS NULL OR allocation_id=ANY(seen)
      OR ordinal>jsonb_array_length(details->'allocations') THEN RETURN NULL; END IF;
    source_allocation:=details->'allocations'->(ordinal-1);
    saved_allocation:=snapshot->'allocationItems'->(ordinal-1);
    head:=snapshot->'items'->(ordinal-1);
    IF source_allocation->>'allocationId' IS DISTINCT FROM allocation_id
      OR saved_allocation->>'allocationId' IS DISTINCT FROM allocation_id
      OR source_allocation->>'taxpayerTin' IS DISTINCT FROM saved_allocation->>'taxpayerTin'
      OR coalesce(source_allocation->>'taxpayerTin','') !~ '^[0-9]{12,13}$'
      OR (event->>'recipientTin' IS NOT NULL AND event->>'recipientTin' IS DISTINCT FROM source_allocation->>'taxpayerTin')
      OR source_allocation->>'assessmentYear' IS DISTINCT FROM event->>'assessmentYear'
      OR saved_allocation->>'assessmentYear' IS DISTINCT FROM event->>'assessmentYear'
      OR coalesce(event->>'assessmentYear','') !~ '^20[0-9]{2}-[0-9]{2}$'
      OR source_allocation->>'headId' IS DISTINCT FROM event->>'headId'
      OR head->>'headId' IS DISTINCT FROM event->>'headId'
      OR coalesce(event->>'headId','') !~ '^[1-9][0-9]{0,5}$'
      OR coalesce(event->>'amountMinor','') !~ '^[1-9][0-9]{0,11}$'
      OR source_allocation->>'amountMinor' IS DISTINCT FROM event->>'amountMinor'
      OR saved_allocation->>'amountMinor' IS DISTINCT FROM event->>'amountMinor'
      OR coalesce(head->>'totalAmount','') !~ '^[0-9]{1,12}(\.[0-9]{1,2})?$'
      OR coalesce(btrim(saved_allocation->>'paymentServiceEn'),'')=''
      OR saved_allocation->>'paymentServiceEn' IS DISTINCT FROM head->>'headNameEn'
      OR coalesce(saved_allocation->>'economicCode','') IS DISTINCT FROM coalesce(head->>'economicCode','')
      OR coalesce(btrim(saved_allocation->>'taxpayerName'),'')=''
    THEN RETURN NULL; END IF;
    amount_minor:=(event->>'amountMinor')::bigint;
    IF (head->>'totalAmount')::numeric*100<>amount_minor THEN RETURN NULL; END IF;
    -- Explicit allowlist: no parent total, other allocations, payer contact,
    -- remarks, guest capability, session ID, tax credit or reusable payment data.
    result_allocations:=result_allocations||jsonb_build_array(jsonb_build_object(
      'allocationId',allocation_id,
      'taxpayerName',saved_allocation->>'taxpayerName',
      'taxpayerTin',source_allocation->>'taxpayerTin',
      'paymentServiceEn',saved_allocation->>'paymentServiceEn',
      'paymentServiceBn',coalesce(nullif(saved_allocation->>'paymentServiceBn',''),saved_allocation->>'paymentServiceEn'),
      'assessmentYear',event->>'assessmentYear','amountMinor',amount_minor,
      'economicCode',coalesce(head->>'economicCode','')
    ));
    -- Only the fields already reconciled above; no invented tax sub-breakdown.
    -- Receipt renderer consumes the verified allocation rows directly.
    any_withholding:=any_withholding OR coalesce(source_allocation->>'serviceCode','')='SOURCE_TAX_DEPOSIT' OR coalesce(source_allocation->>'isWithholding','')='true';
    seen:=array_append(seen,allocation_id);
    total_minor:=total_minor+amount_minor;
    IF total_minor>9007199254740991 THEN RETURN NULL; END IF;
  END LOOP;
  SELECT string_agg(DISTINCT a.value->>'assessmentYear',', ' ORDER BY a.value->>'assessmentYear')
    INTO year_label FROM jsonb_array_elements(result_allocations) a(value);
  RETURN jsonb_build_object(
    'id',parent.id,'paymentTransactionId',parent.id,'challanNo',reference,'tokenNumber','',
    'paymentCategory',parent.service_code,'assessmentYear',year_label,
    'payerName',payer_name,'payerTin','',
    'isRepresentativePayment',true,'taxZone','','taxCircle','',
    'isWithholding',any_withholding,'items',result_items,'allocationItems',result_allocations,
    'totalAmount',total_minor::numeric/100,'paymentMethod',payment_method,
    'gatewayTransactionId',parent.id,'treasuryStatus','GATEWAY_SUCCESS',
    'taxCreditStatus','PENDING_RECONCILIATION',
    'createdAt',parent.created_at,'completedAt',parent.created_at,'isSimulatedDemo',true
  );
END;
$projection$;
REVOKE ALL ON FUNCTION taxpay_guest_private.project_received_payment_certificate(uuid,jsonb)
  FROM PUBLIC,anon,authenticated,service_role;

-- Both entrypoints use the original server-side eligibility feed, including
-- read allocations, with stable pagination. A parent UUID is never proof of
-- entitlement. The private projection is not executable by browser roles.
CREATE OR REPLACE FUNCTION public.taxpay_account_received_payment_certificate(p_payment_id uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $auth$
DECLARE
  page jsonb; events jsonb:='[]'::jsonb; offset_rows integer:=0;
  total_rows integer; current_total integer; chunk_size integer;
BEGIN
  IF p_payment_id IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;
  LOOP
    page:=public.taxpay_account_received_payment_notices('list',NULL,offset_rows,100);
    current_total:=(page->>'total')::integer;
    chunk_size:=jsonb_array_length(page->'items');
    IF total_rows IS NULL THEN total_rows:=current_total; END IF;
    IF current_total IS DISTINCT FROM total_rows OR current_total>10000
      OR chunk_size IS NULL OR chunk_size>100
      OR (page->>'offset')::integer IS DISTINCT FROM offset_rows
    THEN RAISE EXCEPTION 'RECIPIENT_CERTIFICATE_SCOPE_CHANGED'; END IF;
    events:=events||coalesce((SELECT jsonb_agg(item.value) FROM jsonb_array_elements(page->'items') item(value)
      WHERE item.value->>'paymentId'=p_payment_id::text),'[]'::jsonb);
    offset_rows:=offset_rows+chunk_size;
    EXIT WHEN offset_rows=total_rows;
    IF chunk_size=0 OR offset_rows>total_rows THEN RAISE EXCEPTION 'RECIPIENT_CERTIFICATE_SCOPE_CHANGED'; END IF;
  END LOOP;
  RETURN taxpay_guest_private.project_received_payment_certificate(p_payment_id,events);
END;
$auth$;
REVOKE ALL ON FUNCTION public.taxpay_account_received_payment_certificate(uuid)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_account_received_payment_certificate(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.taxpay_demo_received_payment_certificate(p_capability_hash text,p_payment_id uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $preview$
DECLARE
  page jsonb; events jsonb:='[]'::jsonb; offset_rows integer:=0;
  total_rows integer; current_total integer; chunk_size integer;
BEGIN
  IF p_payment_id IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;
  LOOP
    page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,offset_rows,100);
    current_total:=(page->>'total')::integer;
    chunk_size:=jsonb_array_length(page->'items');
    IF total_rows IS NULL THEN total_rows:=current_total; END IF;
    IF current_total IS DISTINCT FROM total_rows OR current_total>10000
      OR chunk_size IS NULL OR chunk_size>100
      OR (page->>'offset')::integer IS DISTINCT FROM offset_rows
    THEN RAISE EXCEPTION 'RECIPIENT_CERTIFICATE_SCOPE_CHANGED'; END IF;
    events:=events||coalesce((SELECT jsonb_agg(item.value) FROM jsonb_array_elements(page->'items') item(value)
      WHERE item.value->>'paymentId'=p_payment_id::text),'[]'::jsonb);
    offset_rows:=offset_rows+chunk_size;
    EXIT WHEN offset_rows=total_rows;
    IF chunk_size=0 OR offset_rows>total_rows THEN RAISE EXCEPTION 'RECIPIENT_CERTIFICATE_SCOPE_CHANGED'; END IF;
  END LOOP;
  RETURN taxpay_guest_private.project_received_payment_certificate(p_payment_id,events);
END;
$preview$;
REVOKE ALL ON FUNCTION public.taxpay_demo_received_payment_certificate(text,uuid)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_demo_received_payment_certificate(text,uuid) TO service_role;
COMMIT;

      AND coalesce(a.value->>'assessmentYear','')<>''
  ), notices AS (
    SELECT e.id::text||':allocation:'||e.ordinality::text AS event_id,
      e.id, e.created_at, e.service_code, e.allocation_id,
      e.receipt_reference, e.head_id, e.assessment_year, e.amount_minor,
      e.payer_name,e.payment_status
    FROM eligible e
  )
  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'eventId',n.event_id,'paymentId',n.id,
      'allocationId',n.allocation_id,'recipientTin',NULL,
      'receiptReference',n.receipt_reference,
      'serviceCode',n.service_code,'headId',n.head_id,
      'assessmentYear',n.assessment_year,
      'amountMinor',n.amount_minor,'createdAt',n.created_at,
      'recordState','RECORDED_NOT_CONFIRMED_TAX_CREDIT',
      'payerName',n.payer_name,'paymentStatus',n.payment_status
    )
    ORDER BY n.created_at,n.id,n.event_id
  ),'[]'::jsonb) INTO v_events
  FROM notices n;

  IF p_action='ack' THEN
    IF p_event_id IS NULL OR length(p_event_id)>200 OR NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_events) AS item(value)
      WHERE item.value->>'eventId'=p_event_id
    ) THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;
    INSERT INTO taxpay_guest_private.account_received_payment_notice_ack(owner_uid,event_id)
      VALUES(v_actor,p_event_id)
      ON CONFLICT(owner_uid,event_id) DO NOTHING;
    SELECT acknowledged_at INTO v_ack
      FROM taxpay_guest_private.account_received_payment_notice_ack
      WHERE owner_uid=v_actor AND event_id=p_event_id;
    RETURN jsonb_build_object('eventId',p_event_id,'isRead',true,'acknowledgedAt',v_ack);
  END IF;

  SELECT count(*) INTO v_total
  FROM jsonb_array_elements(v_events) AS item(value)
  LEFT JOIN taxpay_guest_private.account_received_payment_notice_ack ack
    ON ack.owner_uid=v_actor AND ack.event_id=item.value->>'eventId'
  WHERE p_action='list' OR ack.event_id IS NULL;

  SELECT coalesce(jsonb_agg(selected.item ORDER BY selected.ordinal),'[]'::jsonb)
    INTO v_page FROM (
    SELECT item.value||jsonb_build_object('isRead',ack.acknowledged_at IS NOT NULL,
      'acknowledgedAt',ack.acknowledged_at) AS item,
      item.ordinality AS ordinal
    FROM jsonb_array_elements(v_events) WITH ORDINALITY item(value,ordinality)
    LEFT JOIN taxpay_guest_private.account_received_payment_notice_ack ack
      ON ack.owner_uid=v_actor AND ack.event_id=item.value->>'eventId'
    WHERE p_action='list' OR ack.event_id IS NULL
    ORDER BY item.ordinality OFFSET p_offset LIMIT p_limit
  ) selected;
  RETURN jsonb_build_object('items',v_page,'total',v_total,
    'hasMore',v_total>p_offset+p_limit,'offset',p_offset,'limit',p_limit);
END;
$received$;

REVOKE ALL ON FUNCTION public.taxpay_account_received_payment_notices(text,text,integer,integer)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_account_received_payment_notices(text,text,integer,integer)
  TO authenticated;
COMMENT ON FUNCTION public.taxpay_account_received_payment_notices(text,text,integer,integer) IS
  'Authenticated, confirmed and approver-bound recipients only. Recorded non-self source allocations, no settlement or tax credit assertion, owner-specific idempotent ACK.';

CREATE OR REPLACE FUNCTION taxpay_guest_private.project_received_payment_certificate(
  p_payment_id uuid, p_events jsonb
) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path=''
AS $projection$
DECLARE
  parent record;
  details jsonb;
  snapshot jsonb;
  event jsonb;
  source_allocation jsonb;
  saved_allocation jsonb;
  head jsonb;
  ordinal integer;
  allocation_id text;
  result_allocations jsonb := '[]'::jsonb;
  result_items jsonb := '[]'::jsonb;
  any_withholding boolean := false;
  seen text[] := ARRAY[]::text[];
  total_minor bigint := 0;
  amount_minor bigint;
  payment_method text;
  payer_name text;
  reference text;
  year_label text;
BEGIN
  IF p_payment_id IS NULL OR jsonb_typeof(p_events) IS DISTINCT FROM 'array'
    OR jsonb_array_length(p_events)=0 THEN
    RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501';
  END IF;
  SELECT p.id,p.created_at,p.service_code,p.status,p.data INTO parent
    FROM demo_payment.story_payments p
    WHERE p.id=p_payment_id AND p.data->>'origin'='TAXPAY_UI';
  IF NOT FOUND OR parent.status IS DISTINCT FROM 'SIMULATED_SUCCESS' THEN RETURN NULL; END IF;
  -- The only currently evidenced recipient allocation contract is combined
  -- Other Tax. Gift and travel require separate verified eligibility rules.
  IF parent.service_code IS DISTINCT FROM 'OTHER_TAX_PAYMENT' THEN RETURN NULL; END IF;
  details:=parent.data->'details';
  snapshot:=details->'receiptSnapshot';
  IF coalesce(details->>'allocationContractVersion','') NOT IN ('3','5')
    OR jsonb_typeof(details->'allocations') IS DISTINCT FROM 'array'
    OR jsonb_typeof(snapshot->'allocationItems') IS DISTINCT FROM 'array'
    OR jsonb_typeof(snapshot->'items') IS DISTINCT FROM 'array'
    OR jsonb_array_length(details->'allocations')<>jsonb_array_length(snapshot->'allocationItems')
    OR jsonb_array_length(details->'allocations')<>jsonb_array_length(snapshot->'items')
    OR snapshot->>'paymentCategory' IS DISTINCT FROM parent.service_code
    OR snapshot->>'isSimulatedDemo' IS DISTINCT FROM 'true'
  THEN RETURN NULL; END IF;
  payer_name:=btrim(coalesce(details->>'payerName',''));
  payment_method:=details->>'paymentMethod';
  reference:=coalesce(nullif(details->>'receiptReference',''),snapshot->>'challanNo');
  IF length(payer_name) NOT BETWEEN 1 AND 200
    OR payer_name IS DISTINCT FROM btrim(snapshot->>'payerName')
    OR reference IS NULL OR reference IS DISTINCT FROM snapshot->>'challanNo'
    OR length(reference) NOT BETWEEN 1 AND 200
    OR payment_method IS DISTINCT FROM snapshot->>'paymentMethod'
    OR coalesce(payment_method,'') NOT IN ('BKASH','NAGAD','ROCKET','SONALI_E_SHEBA','A_CHALLAN_CARD',
      'BEFTN_RTGS','INTERNET_BANKING','VISA','MASTERCARD','BANK_BRANCH','SIMULATED')
  THEN RETURN NULL; END IF;

  FOR event IN SELECT value FROM jsonb_array_elements(p_events) LOOP
    IF event->>'paymentId' IS DISTINCT FROM p_payment_id::text
      OR event->>'eventId' IS NULL
      OR event->>'eventId' !~ ('^'||p_payment_id::text||':allocation:[1-9][0-9]{0,5}$')
    THEN RETURN NULL; END IF;
    ordinal:=split_part(event->>'eventId',':',3)::integer;
    allocation_id:=event->>'allocationId';
    IF allocation_id IS NULL OR allocation_id=ANY(seen)
      OR ordinal>jsonb_array_length(details->'allocations') THEN RETURN NULL; END IF;
    source_allocation:=details->'allocations'->(ordinal-1);
    saved_allocation:=snapshot->'allocationItems'->(ordinal-1);
    head:=snapshot->'items'->(ordinal-1);
    IF source_allocation->>'allocationId' IS DISTINCT FROM allocation_id
      OR saved_allocation->>'allocationId' IS DISTINCT FROM allocation_id
      OR source_allocation->>'taxpayerTin' IS DISTINCT FROM saved_allocation->>'taxpayerTin'
      OR coalesce(source_allocation->>'taxpayerTin','') !~ '^[0-9]{12,13}$'
      OR (event->>'recipientTin' IS NOT NULL AND event->>'recipientTin' IS DISTINCT FROM source_allocation->>'taxpayerTin')
      OR source_allocation->>'assessmentYear' IS DISTINCT FROM event->>'assessmentYear'
      OR saved_allocation->>'assessmentYear' IS DISTINCT FROM event->>'assessmentYear'
      OR coalesce(event->>'assessmentYear','') !~ '^20[0-9]{2}-[0-9]{2}$'
      OR source_allocation->>'headId' IS DISTINCT FROM event->>'headId'
      OR head->>'headId' IS DISTINCT FROM event->>'headId'
      OR coalesce(event->>'headId','') !~ '^[1-9][0-9]{0,5}$'
      OR coalesce(event->>'amountMinor','') !~ '^[1-9][0-9]{0,11}$'
      OR source_allocation->>'amountMinor' IS DISTINCT FROM event->>'amountMinor'
      OR saved_allocation->>'amountMinor' IS DISTINCT FROM event->>'amountMinor'
      OR coalesce(head->>'totalAmount','') !~ '^[0-9]{1,12}(\.[0-9]{1,2})?$'
      OR coalesce(btrim(saved_allocation->>'paymentServiceEn'),'')=''
      OR saved_allocation->>'paymentServiceEn' IS DISTINCT FROM head->>'headNameEn'
      OR coalesce(saved_allocation->>'economicCode','') IS DISTINCT FROM coalesce(head->>'economicCode','')
      OR coalesce(btrim(saved_allocation->>'taxpayerName'),'')=''
    THEN RETURN NULL; END IF;
    amount_minor:=(event->>'amountMinor')::bigint;
    IF (head->>'totalAmount')::numeric*100<>amount_minor THEN RETURN NULL; END IF;
    -- Explicit allowlist: no parent total, other allocations, payer contact,
    -- remarks, guest capability, session ID, tax credit or reusable payment data.
    result_allocations:=result_allocations||jsonb_build_array(jsonb_build_object(
      'allocationId',allocation_id,
      'taxpayerName',saved_allocation->>'taxpayerName',
      'taxpayerTin',source_allocation->>'taxpayerTin',
      'paymentServiceEn',saved_allocation->>'paymentServiceEn',
      'paymentServiceBn',coalesce(nullif(saved_allocation->>'paymentServiceBn',''),saved_allocation->>'paymentServiceEn'),
      'assessmentYear',event->>'assessmentYear','amountMinor',amount_minor,
      'economicCode',coalesce(head->>'economicCode','')
    ));
    -- Only the fields already reconciled above; no invented tax sub-breakdown.
    -- Receipt renderer consumes the verified allocation rows directly.
    any_withholding:=any_withholding OR coalesce(source_allocation->>'serviceCode','')='SOURCE_TAX_DEPOSIT' OR coalesce(source_allocation->>'isWithholding','')='true';
    seen:=array_append(seen,allocation_id);
    total_minor:=total_minor+amount_minor;
    IF total_minor>9007199254740991 THEN RETURN NULL; END IF;
  END LOOP;
  SELECT string_agg(DISTINCT a.value->>'assessmentYear',', ' ORDER BY a.value->>'assessmentYear')
    INTO year_label FROM jsonb_array_elements(result_allocations) a(value);
  RETURN jsonb_build_object(
    'id',parent.id,'paymentTransactionId',parent.id,'challanNo',reference,'tokenNumber','',
    'paymentCategory',parent.service_code,'assessmentYear',year_label,
    'payerName',payer_name,'payerTin','',
    'isRepresentativePayment',true,'taxZone','','taxCircle','',
    'isWithholding',any_withholding,'items',result_items,'allocationItems',result_allocations,
    'totalAmount',total_minor::numeric/100,'paymentMethod',payment_method,
    'gatewayTransactionId',parent.id,'treasuryStatus','GATEWAY_SUCCESS',
    'taxCreditStatus','PENDING_RECONCILIATION',
    'createdAt',parent.created_at,'completedAt',parent.created_at,'isSimulatedDemo',true
  );
END;
$projection$;
REVOKE ALL ON FUNCTION taxpay_guest_private.project_received_payment_certificate(uuid,jsonb)
  FROM PUBLIC,anon,authenticated,service_role;

-- Both entrypoints use the original server-side eligibility feed, including
-- read allocations, with stable pagination. A parent UUID is never proof of
-- entitlement. The private projection is not executable by browser roles.
CREATE OR REPLACE FUNCTION public.taxpay_account_received_payment_certificate(p_payment_id uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $auth$
DECLARE
  page jsonb; events jsonb:='[]'::jsonb; offset_rows integer:=0;
  total_rows integer; current_total integer; chunk_size integer;
BEGIN
  IF p_payment_id IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;
  LOOP
    page:=public.taxpay_account_received_payment_notices('list',NULL,offset_rows,100);
    current_total:=(page->>'total')::integer;
    chunk_size:=jsonb_array_length(page->'items');
    IF total_rows IS NULL THEN total_rows:=current_total; END IF;
    IF current_total IS DISTINCT FROM total_rows OR current_total>10000
      OR chunk_size IS NULL OR chunk_size>100
      OR (page->>'offset')::integer IS DISTINCT FROM offset_rows
    THEN RAISE EXCEPTION 'RECIPIENT_CERTIFICATE_SCOPE_CHANGED'; END IF;
    events:=events||coalesce((SELECT jsonb_agg(item.value) FROM jsonb_array_elements(page->'items') item(value)
      WHERE item.value->>'paymentId'=p_payment_id::text),'[]'::jsonb);
    offset_rows:=offset_rows+chunk_size;
    EXIT WHEN offset_rows=total_rows;
    IF chunk_size=0 OR offset_rows>total_rows THEN RAISE EXCEPTION 'RECIPIENT_CERTIFICATE_SCOPE_CHANGED'; END IF;
  END LOOP;
  RETURN taxpay_guest_private.project_received_payment_certificate(p_payment_id,events);
END;
$auth$;
REVOKE ALL ON FUNCTION public.taxpay_account_received_payment_certificate(uuid)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_account_received_payment_certificate(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.taxpay_demo_received_payment_certificate(p_capability_hash text,p_payment_id uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $preview$
DECLARE
  page jsonb; events jsonb:='[]'::jsonb; offset_rows integer:=0;
  total_rows integer; current_total integer; chunk_size integer;
BEGIN
  IF p_payment_id IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;
  LOOP
    page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,offset_rows,100);
    current_total:=(page->>'total')::integer;
    chunk_size:=jsonb_array_length(page->'items');
    IF total_rows IS NULL THEN total_rows:=current_total; END IF;
    IF current_total IS DISTINCT FROM total_rows OR current_total>10000
      OR chunk_size IS NULL OR chunk_size>100
      OR (page->>'offset')::integer IS DISTINCT FROM offset_rows
    THEN RAISE EXCEPTION 'RECIPIENT_CERTIFICATE_SCOPE_CHANGED'; END IF;
    events:=events||coalesce((SELECT jsonb_agg(item.value) FROM jsonb_array_elements(page->'items') item(value)
      WHERE item.value->>'paymentId'=p_payment_id::text),'[]'::jsonb);
    offset_rows:=offset_rows+chunk_size;
    EXIT WHEN offset_rows=total_rows;
    IF chunk_size=0 OR offset_rows>total_rows THEN RAISE EXCEPTION 'RECIPIENT_CERTIFICATE_SCOPE_CHANGED'; END IF;
  END LOOP;
  RETURN taxpay_guest_private.project_received_payment_certificate(p_payment_id,events);
END;
$preview$;
REVOKE ALL ON FUNCTION public.taxpay_demo_received_payment_certificate(text,uuid)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_demo_received_payment_certificate(text,uuid) TO service_role;
COMMIT;
