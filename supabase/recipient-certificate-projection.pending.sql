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
      AND profile.tin ~ '^[0-9]{12,13}$'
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
      AND a.value->>'amountMinor' ~ '^[1-9][0-9]{0,11}$'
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


-- Exact legacy saved-TIN recipient shape. No table access or grants.
CREATE OR REPLACE FUNCTION taxpay_guest_private.is_saved_tax_recipient_line(
  p_service text,p_amount_minor bigint,p_data jsonb
) RETURNS boolean LANGUAGE plpgsql IMMUTABLE SECURITY INVOKER SET search_path=''
AS $saved_tax_line$
DECLARE
  d jsonb:=p_data->'details';
  s jsonb:=d->'receiptSnapshot';
  l jsonb:=d->'lines'->0;
  h jsonb:=s->'items'->0;
  tin text:=d->>'taxpayerTin';
  ay text:=d->>'assessmentYear';
BEGIN
  IF p_service IS NULL OR p_service NOT IN ('TAX_WITH_RETURN','GIFT_TAX')
    OR p_data->>'origin' IS DISTINCT FROM 'TAXPAY_UI'
    OR p_data->>'service' IS DISTINCT FROM p_service
    OR p_amount_minor IS NULL OR p_amount_minor NOT BETWEEN 1 AND 999999999999
    OR p_data->>'amountMinor' IS DISTINCT FROM p_amount_minor::text
    OR d->>'payerMode' IS DISTINCT FROM 'OTHER'
    OR coalesce(d->>'payerId','') !~ '^user([1-9]|[1-4][0-9]|5[0-5])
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

-- Independent popup dismissal vs register read state. Never modify payments.
-- Existing ACK rows are a legacy mixed-state history: seed dismissal once to
-- preserve the previous no-repeat behavior. Subsequent read/unread actions
-- cannot create or remove dismissal records.

DO $state_init$
BEGIN
  IF to_regclass('taxpay_guest_private.account_received_payment_popup_dismissal') IS NULL THEN
    CREATE TABLE taxpay_guest_private.account_received_payment_popup_dismissal (
      owner_uid uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
      dismissed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (owner_uid,event_id)
    );
    INSERT INTO taxpay_guest_private.account_received_payment_popup_dismissal(owner_uid,event_id,dismissed_at)
      SELECT owner_uid,event_id,acknowledged_at FROM taxpay_guest_private.account_received_payment_notice_ack;
  END IF;
END;
$state_init$;
ALTER TABLE taxpay_guest_private.account_received_payment_popup_dismissal ENABLE ROW LEVEL SECURITY;
ALTER TABLE taxpay_guest_private.account_received_payment_popup_dismissal FORCE ROW LEVEL SECURITY;
REVOKE ALL ON taxpay_guest_private.account_received_payment_popup_dismissal FROM PUBLIC,anon,authenticated,service_role;

-- The existing authorized feed remains the sole source of eligibility.
-- No caller-supplied recipient identity, TIN, allocation or amount is trusted.
CREATE OR REPLACE FUNCTION public.taxpay_account_received_notice_state(
  p_action text DEFAULT 'list', p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0, p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $state$
DECLARE
  v_actor uuid := auth.uid();
  v_page jsonb;
  v_items jsonb;
  v_offset integer:=0;
  v_total integer;
  v_count integer;
  v_expected integer;
  v_read timestamptz;
  v_dismissed timestamptz;
  v_found boolean:=false;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_action<>'list' AND (p_event_id IS NULL OR length(p_event_id) NOT BETWEEN 1 AND 200))
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;

  -- This also validates the confirmed Auth identity or active capability.
  IF p_action='list' THEN
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,p_offset,p_limit);
  ELSE
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,0,100);
  END IF;

  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(
      item.value||jsonb_build_object('isDismissed',d.dismissed_at IS NOT NULL,'dismissedAt',d.dismissed_at)
      ORDER BY item.ordinality),'[]'::jsonb)
      INTO v_items
      FROM jsonb_array_elements(v_page->'items') WITH ORDINALITY item(value,ordinality)
      LEFT JOIN taxpay_guest_private.account_received_payment_popup_dismissal d
        ON d.owner_uid=v_actor AND d.event_id=item.value->>'eventId';
    RETURN v_page||jsonb_build_object('items',v_items);
  END IF;

  -- Verify exact event membership using bounded owner-scoped pages. Failure
  -- or a changed feed aborts without changing either persisted state.
  LOOP
    v_total:=(v_page->>'total')::integer;
    v_count:=jsonb_array_length(v_page->'items');
    IF v_expected IS NULL THEN v_expected:=v_total; END IF;
    IF v_total IS NULL OR v_total<0 OR v_total>10000 OR v_total IS DISTINCT FROM v_expected
       OR (v_page->>'offset')::integer IS DISTINCT FROM v_offset
       OR v_count IS NULL OR v_count>100 OR v_offset+v_count>v_total
    THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(v_page->'items') item(value)
      WHERE item.value->>'eventId'=p_event_id) INTO v_found;
    EXIT WHEN v_found OR v_offset+v_count=v_total;
    IF v_count=0 THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    v_offset:=v_offset+v_count;
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,v_offset,100);
  END LOOP;
  IF NOT v_found THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='dismiss' THEN
    INSERT INTO taxpay_guest_private.account_received_payment_popup_dismissal(owner_uid,event_id)
      VALUES(v_actor,p_event_id) ON CONFLICT (owner_uid,event_id) DO NOTHING;
  ELSIF p_action='mark-read' THEN
    PERFORM public.taxpay_account_received_payment_notices('ack',p_event_id,0,100);
  ELSE
    DELETE FROM taxpay_guest_private.account_received_payment_notice_ack
      WHERE owner_uid=v_actor AND event_id=p_event_id;
  END IF;
  SELECT a.acknowledged_at INTO v_read FROM taxpay_guest_private.account_received_payment_notice_ack a
    WHERE a.owner_uid=v_actor AND a.event_id=p_event_id;
  SELECT d.dismissed_at INTO v_dismissed FROM taxpay_guest_private.account_received_payment_popup_dismissal d
    WHERE d.owner_uid=v_actor AND d.event_id=p_event_id;
  RETURN jsonb_build_object('eventId',p_event_id,
    'isRead',v_read IS NOT NULL,'acknowledgedAt',v_read,
    'isDismissed',v_dismissed IS NOT NULL,'dismissedAt',v_dismissed);
END;
$state$;
REVOKE ALL ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) TO authenticated;

DO $state_init$
BEGIN
  IF to_regclass('taxpay_guest_private.demo_received_payment_popup_dismissal') IS NULL THEN
    CREATE TABLE taxpay_guest_private.demo_received_payment_popup_dismissal (
      demo_id text NOT NULL REFERENCES taxpay_guest_private.demo_profiles(demo_id) ON DELETE CASCADE,
      event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
      dismissed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (demo_id,event_id)
    );
    INSERT INTO taxpay_guest_private.demo_received_payment_popup_dismissal(demo_id,event_id,dismissed_at)
      SELECT demo_id,event_id,acknowledged_at FROM taxpay_guest_private.demo_received_payment_notice_ack;
  END IF;
END;
$state_init$;
ALTER TABLE taxpay_guest_private.demo_received_payment_popup_dismissal ENABLE ROW LEVEL SECURITY;
ALTER TABLE taxpay_guest_private.demo_received_payment_popup_dismissal FORCE ROW LEVEL SECURITY;
REVOKE ALL ON taxpay_guest_private.demo_received_payment_popup_dismissal FROM PUBLIC,anon,authenticated,service_role;

-- The existing authorized feed remains the sole source of eligibility.
-- No caller-supplied recipient identity, TIN, allocation or amount is trusted.
CREATE OR REPLACE FUNCTION public.taxpay_demo_received_notice_state(
  p_capability_hash text, p_action text DEFAULT 'list', p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0, p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $state$
DECLARE
  v_actor text;
  v_page jsonb;
  v_items jsonb;
  v_offset integer:=0;
  v_total integer;
  v_count integer;
  v_expected integer;
  v_read timestamptz;
  v_dismissed timestamptz;
  v_found boolean:=false;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_action<>'list' AND (p_event_id IS NULL OR length(p_event_id) NOT BETWEEN 1 AND 200))
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;

  -- This also validates the confirmed Auth identity or active capability.
  IF p_action='list' THEN
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,p_offset,p_limit);
  ELSE
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,0,100);
  END IF;
  SELECT d.demo_id INTO v_actor FROM taxpay_guest_private.demo_profiles d
    WHERE encode(extensions.digest(convert_to(d.capability_token,'UTF8'),'sha256'),'hex')=p_capability_hash;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(
      item.value||jsonb_build_object('isDismissed',d.dismissed_at IS NOT NULL,'dismissedAt',d.dismissed_at)
      ORDER BY item.ordinality),'[]'::jsonb)
      INTO v_items
      FROM jsonb_array_elements(v_page->'items') WITH ORDINALITY item(value,ordinality)
      LEFT JOIN taxpay_guest_private.demo_received_payment_popup_dismissal d
        ON d.demo_id=v_actor AND d.event_id=item.value->>'eventId';
    RETURN v_page||jsonb_build_object('items',v_items);
  END IF;

  -- Verify exact event membership using bounded owner-scoped pages. Failure
  -- or a changed feed aborts without changing either persisted state.
  LOOP
    v_total:=(v_page->>'total')::integer;
    v_count:=jsonb_array_length(v_page->'items');
    IF v_expected IS NULL THEN v_expected:=v_total; END IF;
    IF v_total IS NULL OR v_total<0 OR v_total>10000 OR v_total IS DISTINCT FROM v_expected
       OR (v_page->>'offset')::integer IS DISTINCT FROM v_offset
       OR v_count IS NULL OR v_count>100 OR v_offset+v_count>v_total
    THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(v_page->'items') item(value)
      WHERE item.value->>'eventId'=p_event_id) INTO v_found;
    EXIT WHEN v_found OR v_offset+v_count=v_total;
    IF v_count=0 THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    v_offset:=v_offset+v_count;
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,v_offset,100);
  END LOOP;
  IF NOT v_found THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='dismiss' THEN
    INSERT INTO taxpay_guest_private.demo_received_payment_popup_dismissal(demo_id,event_id)
      VALUES(v_actor,p_event_id) ON CONFLICT (demo_id,event_id) DO NOTHING;
  ELSIF p_action='mark-read' THEN
    PERFORM public.taxpay_demo_received_payment_notices(p_capability_hash,'ack',p_event_id,0,100);
  ELSE
    DELETE FROM taxpay_guest_private.demo_received_payment_notice_ack
      WHERE demo_id=v_actor AND event_id=p_event_id;
  END IF;
  SELECT a.acknowledged_at INTO v_read FROM taxpay_guest_private.demo_received_payment_notice_ack a
    WHERE a.demo_id=v_actor AND a.event_id=p_event_id;
  SELECT d.dismissed_at INTO v_dismissed FROM taxpay_guest_private.demo_received_payment_popup_dismissal d
    WHERE d.demo_id=v_actor AND d.event_id=p_event_id;
  RETURN jsonb_build_object('eventId',p_event_id,
    'isRead',v_read IS NOT NULL,'acknowledgedAt',v_read,
    'isDismissed',v_dismissed IS NOT NULL,'dismissedAt',v_dismissed);
END;
$state$;
REVOKE ALL ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) TO service_role;

COMMIT;

    OR coalesce(tin,'') !~ '^[0-9]{12,13}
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

-- Independent popup dismissal vs register read state. Never modify payments.
-- Existing ACK rows are a legacy mixed-state history: seed dismissal once to
-- preserve the previous no-repeat behavior. Subsequent read/unread actions
-- cannot create or remove dismissal records.

DO $state_init$
BEGIN
  IF to_regclass('taxpay_guest_private.account_received_payment_popup_dismissal') IS NULL THEN
    CREATE TABLE taxpay_guest_private.account_received_payment_popup_dismissal (
      owner_uid uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
      dismissed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (owner_uid,event_id)
    );
    INSERT INTO taxpay_guest_private.account_received_payment_popup_dismissal(owner_uid,event_id,dismissed_at)
      SELECT owner_uid,event_id,acknowledged_at FROM taxpay_guest_private.account_received_payment_notice_ack;
  END IF;
END;
$state_init$;
ALTER TABLE taxpay_guest_private.account_received_payment_popup_dismissal ENABLE ROW LEVEL SECURITY;
ALTER TABLE taxpay_guest_private.account_received_payment_popup_dismissal FORCE ROW LEVEL SECURITY;
REVOKE ALL ON taxpay_guest_private.account_received_payment_popup_dismissal FROM PUBLIC,anon,authenticated,service_role;

-- The existing authorized feed remains the sole source of eligibility.
-- No caller-supplied recipient identity, TIN, allocation or amount is trusted.
CREATE OR REPLACE FUNCTION public.taxpay_account_received_notice_state(
  p_action text DEFAULT 'list', p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0, p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $state$
DECLARE
  v_actor uuid := auth.uid();
  v_page jsonb;
  v_items jsonb;
  v_offset integer:=0;
  v_total integer;
  v_count integer;
  v_expected integer;
  v_read timestamptz;
  v_dismissed timestamptz;
  v_found boolean:=false;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_action<>'list' AND (p_event_id IS NULL OR length(p_event_id) NOT BETWEEN 1 AND 200))
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;

  -- This also validates the confirmed Auth identity or active capability.
  IF p_action='list' THEN
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,p_offset,p_limit);
  ELSE
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,0,100);
  END IF;

  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(
      item.value||jsonb_build_object('isDismissed',d.dismissed_at IS NOT NULL,'dismissedAt',d.dismissed_at)
      ORDER BY item.ordinality),'[]'::jsonb)
      INTO v_items
      FROM jsonb_array_elements(v_page->'items') WITH ORDINALITY item(value,ordinality)
      LEFT JOIN taxpay_guest_private.account_received_payment_popup_dismissal d
        ON d.owner_uid=v_actor AND d.event_id=item.value->>'eventId';
    RETURN v_page||jsonb_build_object('items',v_items);
  END IF;

  -- Verify exact event membership using bounded owner-scoped pages. Failure
  -- or a changed feed aborts without changing either persisted state.
  LOOP
    v_total:=(v_page->>'total')::integer;
    v_count:=jsonb_array_length(v_page->'items');
    IF v_expected IS NULL THEN v_expected:=v_total; END IF;
    IF v_total IS NULL OR v_total<0 OR v_total>10000 OR v_total IS DISTINCT FROM v_expected
       OR (v_page->>'offset')::integer IS DISTINCT FROM v_offset
       OR v_count IS NULL OR v_count>100 OR v_offset+v_count>v_total
    THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(v_page->'items') item(value)
      WHERE item.value->>'eventId'=p_event_id) INTO v_found;
    EXIT WHEN v_found OR v_offset+v_count=v_total;
    IF v_count=0 THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    v_offset:=v_offset+v_count;
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,v_offset,100);
  END LOOP;
  IF NOT v_found THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='dismiss' THEN
    INSERT INTO taxpay_guest_private.account_received_payment_popup_dismissal(owner_uid,event_id)
      VALUES(v_actor,p_event_id) ON CONFLICT (owner_uid,event_id) DO NOTHING;
  ELSIF p_action='mark-read' THEN
    PERFORM public.taxpay_account_received_payment_notices('ack',p_event_id,0,100);
  ELSE
    DELETE FROM taxpay_guest_private.account_received_payment_notice_ack
      WHERE owner_uid=v_actor AND event_id=p_event_id;
  END IF;
  SELECT a.acknowledged_at INTO v_read FROM taxpay_guest_private.account_received_payment_notice_ack a
    WHERE a.owner_uid=v_actor AND a.event_id=p_event_id;
  SELECT d.dismissed_at INTO v_dismissed FROM taxpay_guest_private.account_received_payment_popup_dismissal d
    WHERE d.owner_uid=v_actor AND d.event_id=p_event_id;
  RETURN jsonb_build_object('eventId',p_event_id,
    'isRead',v_read IS NOT NULL,'acknowledgedAt',v_read,
    'isDismissed',v_dismissed IS NOT NULL,'dismissedAt',v_dismissed);
END;
$state$;
REVOKE ALL ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) TO authenticated;

DO $state_init$
BEGIN
  IF to_regclass('taxpay_guest_private.demo_received_payment_popup_dismissal') IS NULL THEN
    CREATE TABLE taxpay_guest_private.demo_received_payment_popup_dismissal (
      demo_id text NOT NULL REFERENCES taxpay_guest_private.demo_profiles(demo_id) ON DELETE CASCADE,
      event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
      dismissed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (demo_id,event_id)
    );
    INSERT INTO taxpay_guest_private.demo_received_payment_popup_dismissal(demo_id,event_id,dismissed_at)
      SELECT demo_id,event_id,acknowledged_at FROM taxpay_guest_private.demo_received_payment_notice_ack;
  END IF;
END;
$state_init$;
ALTER TABLE taxpay_guest_private.demo_received_payment_popup_dismissal ENABLE ROW LEVEL SECURITY;
ALTER TABLE taxpay_guest_private.demo_received_payment_popup_dismissal FORCE ROW LEVEL SECURITY;
REVOKE ALL ON taxpay_guest_private.demo_received_payment_popup_dismissal FROM PUBLIC,anon,authenticated,service_role;

-- The existing authorized feed remains the sole source of eligibility.
-- No caller-supplied recipient identity, TIN, allocation or amount is trusted.
CREATE OR REPLACE FUNCTION public.taxpay_demo_received_notice_state(
  p_capability_hash text, p_action text DEFAULT 'list', p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0, p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $state$
DECLARE
  v_actor text;
  v_page jsonb;
  v_items jsonb;
  v_offset integer:=0;
  v_total integer;
  v_count integer;
  v_expected integer;
  v_read timestamptz;
  v_dismissed timestamptz;
  v_found boolean:=false;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_action<>'list' AND (p_event_id IS NULL OR length(p_event_id) NOT BETWEEN 1 AND 200))
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;

  -- This also validates the confirmed Auth identity or active capability.
  IF p_action='list' THEN
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,p_offset,p_limit);
  ELSE
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,0,100);
  END IF;
  SELECT d.demo_id INTO v_actor FROM taxpay_guest_private.demo_profiles d
    WHERE encode(extensions.digest(convert_to(d.capability_token,'UTF8'),'sha256'),'hex')=p_capability_hash;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(
      item.value||jsonb_build_object('isDismissed',d.dismissed_at IS NOT NULL,'dismissedAt',d.dismissed_at)
      ORDER BY item.ordinality),'[]'::jsonb)
      INTO v_items
      FROM jsonb_array_elements(v_page->'items') WITH ORDINALITY item(value,ordinality)
      LEFT JOIN taxpay_guest_private.demo_received_payment_popup_dismissal d
        ON d.demo_id=v_actor AND d.event_id=item.value->>'eventId';
    RETURN v_page||jsonb_build_object('items',v_items);
  END IF;

  -- Verify exact event membership using bounded owner-scoped pages. Failure
  -- or a changed feed aborts without changing either persisted state.
  LOOP
    v_total:=(v_page->>'total')::integer;
    v_count:=jsonb_array_length(v_page->'items');
    IF v_expected IS NULL THEN v_expected:=v_total; END IF;
    IF v_total IS NULL OR v_total<0 OR v_total>10000 OR v_total IS DISTINCT FROM v_expected
       OR (v_page->>'offset')::integer IS DISTINCT FROM v_offset
       OR v_count IS NULL OR v_count>100 OR v_offset+v_count>v_total
    THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(v_page->'items') item(value)
      WHERE item.value->>'eventId'=p_event_id) INTO v_found;
    EXIT WHEN v_found OR v_offset+v_count=v_total;
    IF v_count=0 THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    v_offset:=v_offset+v_count;
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,v_offset,100);
  END LOOP;
  IF NOT v_found THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='dismiss' THEN
    INSERT INTO taxpay_guest_private.demo_received_payment_popup_dismissal(demo_id,event_id)
      VALUES(v_actor,p_event_id) ON CONFLICT (demo_id,event_id) DO NOTHING;
  ELSIF p_action='mark-read' THEN
    PERFORM public.taxpay_demo_received_payment_notices(p_capability_hash,'ack',p_event_id,0,100);
  ELSE
    DELETE FROM taxpay_guest_private.demo_received_payment_notice_ack
      WHERE demo_id=v_actor AND event_id=p_event_id;
  END IF;
  SELECT a.acknowledged_at INTO v_read FROM taxpay_guest_private.demo_received_payment_notice_ack a
    WHERE a.demo_id=v_actor AND a.event_id=p_event_id;
  SELECT d.dismissed_at INTO v_dismissed FROM taxpay_guest_private.demo_received_payment_popup_dismissal d
    WHERE d.demo_id=v_actor AND d.event_id=p_event_id;
  RETURN jsonb_build_object('eventId',p_event_id,
    'isRead',v_read IS NOT NULL,'acknowledgedAt',v_read,
    'isDismissed',v_dismissed IS NOT NULL,'dismissedAt',v_dismissed);
END;
$state$;
REVOKE ALL ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) TO service_role;

COMMIT;

    OR coalesce(ay,'') !~ '^20[0-9]{2}-[0-9]{2}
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

-- Independent popup dismissal vs register read state. Never modify payments.
-- Existing ACK rows are a legacy mixed-state history: seed dismissal once to
-- preserve the previous no-repeat behavior. Subsequent read/unread actions
-- cannot create or remove dismissal records.

DO $state_init$
BEGIN
  IF to_regclass('taxpay_guest_private.account_received_payment_popup_dismissal') IS NULL THEN
    CREATE TABLE taxpay_guest_private.account_received_payment_popup_dismissal (
      owner_uid uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
      dismissed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (owner_uid,event_id)
    );
    INSERT INTO taxpay_guest_private.account_received_payment_popup_dismissal(owner_uid,event_id,dismissed_at)
      SELECT owner_uid,event_id,acknowledged_at FROM taxpay_guest_private.account_received_payment_notice_ack;
  END IF;
END;
$state_init$;
ALTER TABLE taxpay_guest_private.account_received_payment_popup_dismissal ENABLE ROW LEVEL SECURITY;
ALTER TABLE taxpay_guest_private.account_received_payment_popup_dismissal FORCE ROW LEVEL SECURITY;
REVOKE ALL ON taxpay_guest_private.account_received_payment_popup_dismissal FROM PUBLIC,anon,authenticated,service_role;

-- The existing authorized feed remains the sole source of eligibility.
-- No caller-supplied recipient identity, TIN, allocation or amount is trusted.
CREATE OR REPLACE FUNCTION public.taxpay_account_received_notice_state(
  p_action text DEFAULT 'list', p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0, p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $state$
DECLARE
  v_actor uuid := auth.uid();
  v_page jsonb;
  v_items jsonb;
  v_offset integer:=0;
  v_total integer;
  v_count integer;
  v_expected integer;
  v_read timestamptz;
  v_dismissed timestamptz;
  v_found boolean:=false;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_action<>'list' AND (p_event_id IS NULL OR length(p_event_id) NOT BETWEEN 1 AND 200))
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;

  -- This also validates the confirmed Auth identity or active capability.
  IF p_action='list' THEN
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,p_offset,p_limit);
  ELSE
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,0,100);
  END IF;

  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(
      item.value||jsonb_build_object('isDismissed',d.dismissed_at IS NOT NULL,'dismissedAt',d.dismissed_at)
      ORDER BY item.ordinality),'[]'::jsonb)
      INTO v_items
      FROM jsonb_array_elements(v_page->'items') WITH ORDINALITY item(value,ordinality)
      LEFT JOIN taxpay_guest_private.account_received_payment_popup_dismissal d
        ON d.owner_uid=v_actor AND d.event_id=item.value->>'eventId';
    RETURN v_page||jsonb_build_object('items',v_items);
  END IF;

  -- Verify exact event membership using bounded owner-scoped pages. Failure
  -- or a changed feed aborts without changing either persisted state.
  LOOP
    v_total:=(v_page->>'total')::integer;
    v_count:=jsonb_array_length(v_page->'items');
    IF v_expected IS NULL THEN v_expected:=v_total; END IF;
    IF v_total IS NULL OR v_total<0 OR v_total>10000 OR v_total IS DISTINCT FROM v_expected
       OR (v_page->>'offset')::integer IS DISTINCT FROM v_offset
       OR v_count IS NULL OR v_count>100 OR v_offset+v_count>v_total
    THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(v_page->'items') item(value)
      WHERE item.value->>'eventId'=p_event_id) INTO v_found;
    EXIT WHEN v_found OR v_offset+v_count=v_total;
    IF v_count=0 THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    v_offset:=v_offset+v_count;
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,v_offset,100);
  END LOOP;
  IF NOT v_found THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='dismiss' THEN
    INSERT INTO taxpay_guest_private.account_received_payment_popup_dismissal(owner_uid,event_id)
      VALUES(v_actor,p_event_id) ON CONFLICT (owner_uid,event_id) DO NOTHING;
  ELSIF p_action='mark-read' THEN
    PERFORM public.taxpay_account_received_payment_notices('ack',p_event_id,0,100);
  ELSE
    DELETE FROM taxpay_guest_private.account_received_payment_notice_ack
      WHERE owner_uid=v_actor AND event_id=p_event_id;
  END IF;
  SELECT a.acknowledged_at INTO v_read FROM taxpay_guest_private.account_received_payment_notice_ack a
    WHERE a.owner_uid=v_actor AND a.event_id=p_event_id;
  SELECT d.dismissed_at INTO v_dismissed FROM taxpay_guest_private.account_received_payment_popup_dismissal d
    WHERE d.owner_uid=v_actor AND d.event_id=p_event_id;
  RETURN jsonb_build_object('eventId',p_event_id,
    'isRead',v_read IS NOT NULL,'acknowledgedAt',v_read,
    'isDismissed',v_dismissed IS NOT NULL,'dismissedAt',v_dismissed);
END;
$state$;
REVOKE ALL ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) TO authenticated;

DO $state_init$
BEGIN
  IF to_regclass('taxpay_guest_private.demo_received_payment_popup_dismissal') IS NULL THEN
    CREATE TABLE taxpay_guest_private.demo_received_payment_popup_dismissal (
      demo_id text NOT NULL REFERENCES taxpay_guest_private.demo_profiles(demo_id) ON DELETE CASCADE,
      event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
      dismissed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (demo_id,event_id)
    );
    INSERT INTO taxpay_guest_private.demo_received_payment_popup_dismissal(demo_id,event_id,dismissed_at)
      SELECT demo_id,event_id,acknowledged_at FROM taxpay_guest_private.demo_received_payment_notice_ack;
  END IF;
END;
$state_init$;
ALTER TABLE taxpay_guest_private.demo_received_payment_popup_dismissal ENABLE ROW LEVEL SECURITY;
ALTER TABLE taxpay_guest_private.demo_received_payment_popup_dismissal FORCE ROW LEVEL SECURITY;
REVOKE ALL ON taxpay_guest_private.demo_received_payment_popup_dismissal FROM PUBLIC,anon,authenticated,service_role;

-- The existing authorized feed remains the sole source of eligibility.
-- No caller-supplied recipient identity, TIN, allocation or amount is trusted.
CREATE OR REPLACE FUNCTION public.taxpay_demo_received_notice_state(
  p_capability_hash text, p_action text DEFAULT 'list', p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0, p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $state$
DECLARE
  v_actor text;
  v_page jsonb;
  v_items jsonb;
  v_offset integer:=0;
  v_total integer;
  v_count integer;
  v_expected integer;
  v_read timestamptz;
  v_dismissed timestamptz;
  v_found boolean:=false;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_action<>'list' AND (p_event_id IS NULL OR length(p_event_id) NOT BETWEEN 1 AND 200))
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;

  -- This also validates the confirmed Auth identity or active capability.
  IF p_action='list' THEN
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,p_offset,p_limit);
  ELSE
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,0,100);
  END IF;
  SELECT d.demo_id INTO v_actor FROM taxpay_guest_private.demo_profiles d
    WHERE encode(extensions.digest(convert_to(d.capability_token,'UTF8'),'sha256'),'hex')=p_capability_hash;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(
      item.value||jsonb_build_object('isDismissed',d.dismissed_at IS NOT NULL,'dismissedAt',d.dismissed_at)
      ORDER BY item.ordinality),'[]'::jsonb)
      INTO v_items
      FROM jsonb_array_elements(v_page->'items') WITH ORDINALITY item(value,ordinality)
      LEFT JOIN taxpay_guest_private.demo_received_payment_popup_dismissal d
        ON d.demo_id=v_actor AND d.event_id=item.value->>'eventId';
    RETURN v_page||jsonb_build_object('items',v_items);
  END IF;

  -- Verify exact event membership using bounded owner-scoped pages. Failure
  -- or a changed feed aborts without changing either persisted state.
  LOOP
    v_total:=(v_page->>'total')::integer;
    v_count:=jsonb_array_length(v_page->'items');
    IF v_expected IS NULL THEN v_expected:=v_total; END IF;
    IF v_total IS NULL OR v_total<0 OR v_total>10000 OR v_total IS DISTINCT FROM v_expected
       OR (v_page->>'offset')::integer IS DISTINCT FROM v_offset
       OR v_count IS NULL OR v_count>100 OR v_offset+v_count>v_total
    THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(v_page->'items') item(value)
      WHERE item.value->>'eventId'=p_event_id) INTO v_found;
    EXIT WHEN v_found OR v_offset+v_count=v_total;
    IF v_count=0 THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    v_offset:=v_offset+v_count;
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,v_offset,100);
  END LOOP;
  IF NOT v_found THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='dismiss' THEN
    INSERT INTO taxpay_guest_private.demo_received_payment_popup_dismissal(demo_id,event_id)
      VALUES(v_actor,p_event_id) ON CONFLICT (demo_id,event_id) DO NOTHING;
  ELSIF p_action='mark-read' THEN
    PERFORM public.taxpay_demo_received_payment_notices(p_capability_hash,'ack',p_event_id,0,100);
  ELSE
    DELETE FROM taxpay_guest_private.demo_received_payment_notice_ack
      WHERE demo_id=v_actor AND event_id=p_event_id;
  END IF;
  SELECT a.acknowledged_at INTO v_read FROM taxpay_guest_private.demo_received_payment_notice_ack a
    WHERE a.demo_id=v_actor AND a.event_id=p_event_id;
  SELECT d.dismissed_at INTO v_dismissed FROM taxpay_guest_private.demo_received_payment_popup_dismissal d
    WHERE d.demo_id=v_actor AND d.event_id=p_event_id;
  RETURN jsonb_build_object('eventId',p_event_id,
    'isRead',v_read IS NOT NULL,'acknowledgedAt',v_read,
    'isDismissed',v_dismissed IS NOT NULL,'dismissedAt',v_dismissed);
END;
$state$;
REVOKE ALL ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) TO service_role;

COMMIT;

    OR coalesce(d->>'receiptReference','') !~ '^[A-Za-z0-9][A-Za-z0-9._/-]{5,79}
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

-- Independent popup dismissal vs register read state. Never modify payments.
-- Existing ACK rows are a legacy mixed-state history: seed dismissal once to
-- preserve the previous no-repeat behavior. Subsequent read/unread actions
-- cannot create or remove dismissal records.

DO $state_init$
BEGIN
  IF to_regclass('taxpay_guest_private.account_received_payment_popup_dismissal') IS NULL THEN
    CREATE TABLE taxpay_guest_private.account_received_payment_popup_dismissal (
      owner_uid uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
      dismissed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (owner_uid,event_id)
    );
    INSERT INTO taxpay_guest_private.account_received_payment_popup_dismissal(owner_uid,event_id,dismissed_at)
      SELECT owner_uid,event_id,acknowledged_at FROM taxpay_guest_private.account_received_payment_notice_ack;
  END IF;
END;
$state_init$;
ALTER TABLE taxpay_guest_private.account_received_payment_popup_dismissal ENABLE ROW LEVEL SECURITY;
ALTER TABLE taxpay_guest_private.account_received_payment_popup_dismissal FORCE ROW LEVEL SECURITY;
REVOKE ALL ON taxpay_guest_private.account_received_payment_popup_dismissal FROM PUBLIC,anon,authenticated,service_role;

-- The existing authorized feed remains the sole source of eligibility.
-- No caller-supplied recipient identity, TIN, allocation or amount is trusted.
CREATE OR REPLACE FUNCTION public.taxpay_account_received_notice_state(
  p_action text DEFAULT 'list', p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0, p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $state$
DECLARE
  v_actor uuid := auth.uid();
  v_page jsonb;
  v_items jsonb;
  v_offset integer:=0;
  v_total integer;
  v_count integer;
  v_expected integer;
  v_read timestamptz;
  v_dismissed timestamptz;
  v_found boolean:=false;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_action<>'list' AND (p_event_id IS NULL OR length(p_event_id) NOT BETWEEN 1 AND 200))
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;

  -- This also validates the confirmed Auth identity or active capability.
  IF p_action='list' THEN
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,p_offset,p_limit);
  ELSE
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,0,100);
  END IF;

  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(
      item.value||jsonb_build_object('isDismissed',d.dismissed_at IS NOT NULL,'dismissedAt',d.dismissed_at)
      ORDER BY item.ordinality),'[]'::jsonb)
      INTO v_items
      FROM jsonb_array_elements(v_page->'items') WITH ORDINALITY item(value,ordinality)
      LEFT JOIN taxpay_guest_private.account_received_payment_popup_dismissal d
        ON d.owner_uid=v_actor AND d.event_id=item.value->>'eventId';
    RETURN v_page||jsonb_build_object('items',v_items);
  END IF;

  -- Verify exact event membership using bounded owner-scoped pages. Failure
  -- or a changed feed aborts without changing either persisted state.
  LOOP
    v_total:=(v_page->>'total')::integer;
    v_count:=jsonb_array_length(v_page->'items');
    IF v_expected IS NULL THEN v_expected:=v_total; END IF;
    IF v_total IS NULL OR v_total<0 OR v_total>10000 OR v_total IS DISTINCT FROM v_expected
       OR (v_page->>'offset')::integer IS DISTINCT FROM v_offset
       OR v_count IS NULL OR v_count>100 OR v_offset+v_count>v_total
    THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(v_page->'items') item(value)
      WHERE item.value->>'eventId'=p_event_id) INTO v_found;
    EXIT WHEN v_found OR v_offset+v_count=v_total;
    IF v_count=0 THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    v_offset:=v_offset+v_count;
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,v_offset,100);
  END LOOP;
  IF NOT v_found THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='dismiss' THEN
    INSERT INTO taxpay_guest_private.account_received_payment_popup_dismissal(owner_uid,event_id)
      VALUES(v_actor,p_event_id) ON CONFLICT (owner_uid,event_id) DO NOTHING;
  ELSIF p_action='mark-read' THEN
    PERFORM public.taxpay_account_received_payment_notices('ack',p_event_id,0,100);
  ELSE
    DELETE FROM taxpay_guest_private.account_received_payment_notice_ack
      WHERE owner_uid=v_actor AND event_id=p_event_id;
  END IF;
  SELECT a.acknowledged_at INTO v_read FROM taxpay_guest_private.account_received_payment_notice_ack a
    WHERE a.owner_uid=v_actor AND a.event_id=p_event_id;
  SELECT d.dismissed_at INTO v_dismissed FROM taxpay_guest_private.account_received_payment_popup_dismissal d
    WHERE d.owner_uid=v_actor AND d.event_id=p_event_id;
  RETURN jsonb_build_object('eventId',p_event_id,
    'isRead',v_read IS NOT NULL,'acknowledgedAt',v_read,
    'isDismissed',v_dismissed IS NOT NULL,'dismissedAt',v_dismissed);
END;
$state$;
REVOKE ALL ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) TO authenticated;

DO $state_init$
BEGIN
  IF to_regclass('taxpay_guest_private.demo_received_payment_popup_dismissal') IS NULL THEN
    CREATE TABLE taxpay_guest_private.demo_received_payment_popup_dismissal (
      demo_id text NOT NULL REFERENCES taxpay_guest_private.demo_profiles(demo_id) ON DELETE CASCADE,
      event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
      dismissed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (demo_id,event_id)
    );
    INSERT INTO taxpay_guest_private.demo_received_payment_popup_dismissal(demo_id,event_id,dismissed_at)
      SELECT demo_id,event_id,acknowledged_at FROM taxpay_guest_private.demo_received_payment_notice_ack;
  END IF;
END;
$state_init$;
ALTER TABLE taxpay_guest_private.demo_received_payment_popup_dismissal ENABLE ROW LEVEL SECURITY;
ALTER TABLE taxpay_guest_private.demo_received_payment_popup_dismissal FORCE ROW LEVEL SECURITY;
REVOKE ALL ON taxpay_guest_private.demo_received_payment_popup_dismissal FROM PUBLIC,anon,authenticated,service_role;

-- The existing authorized feed remains the sole source of eligibility.
-- No caller-supplied recipient identity, TIN, allocation or amount is trusted.
CREATE OR REPLACE FUNCTION public.taxpay_demo_received_notice_state(
  p_capability_hash text, p_action text DEFAULT 'list', p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0, p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $state$
DECLARE
  v_actor text;
  v_page jsonb;
  v_items jsonb;
  v_offset integer:=0;
  v_total integer;
  v_count integer;
  v_expected integer;
  v_read timestamptz;
  v_dismissed timestamptz;
  v_found boolean:=false;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_action<>'list' AND (p_event_id IS NULL OR length(p_event_id) NOT BETWEEN 1 AND 200))
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;

  -- This also validates the confirmed Auth identity or active capability.
  IF p_action='list' THEN
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,p_offset,p_limit);
  ELSE
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,0,100);
  END IF;
  SELECT d.demo_id INTO v_actor FROM taxpay_guest_private.demo_profiles d
    WHERE encode(extensions.digest(convert_to(d.capability_token,'UTF8'),'sha256'),'hex')=p_capability_hash;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(
      item.value||jsonb_build_object('isDismissed',d.dismissed_at IS NOT NULL,'dismissedAt',d.dismissed_at)
      ORDER BY item.ordinality),'[]'::jsonb)
      INTO v_items
      FROM jsonb_array_elements(v_page->'items') WITH ORDINALITY item(value,ordinality)
      LEFT JOIN taxpay_guest_private.demo_received_payment_popup_dismissal d
        ON d.demo_id=v_actor AND d.event_id=item.value->>'eventId';
    RETURN v_page||jsonb_build_object('items',v_items);
  END IF;

  -- Verify exact event membership using bounded owner-scoped pages. Failure
  -- or a changed feed aborts without changing either persisted state.
  LOOP
    v_total:=(v_page->>'total')::integer;
    v_count:=jsonb_array_length(v_page->'items');
    IF v_expected IS NULL THEN v_expected:=v_total; END IF;
    IF v_total IS NULL OR v_total<0 OR v_total>10000 OR v_total IS DISTINCT FROM v_expected
       OR (v_page->>'offset')::integer IS DISTINCT FROM v_offset
       OR v_count IS NULL OR v_count>100 OR v_offset+v_count>v_total
    THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(v_page->'items') item(value)
      WHERE item.value->>'eventId'=p_event_id) INTO v_found;
    EXIT WHEN v_found OR v_offset+v_count=v_total;
    IF v_count=0 THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    v_offset:=v_offset+v_count;
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,v_offset,100);
  END LOOP;
  IF NOT v_found THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='dismiss' THEN
    INSERT INTO taxpay_guest_private.demo_received_payment_popup_dismissal(demo_id,event_id)
      VALUES(v_actor,p_event_id) ON CONFLICT (demo_id,event_id) DO NOTHING;
  ELSIF p_action='mark-read' THEN
    PERFORM public.taxpay_demo_received_payment_notices(p_capability_hash,'ack',p_event_id,0,100);
  ELSE
    DELETE FROM taxpay_guest_private.demo_received_payment_notice_ack
      WHERE demo_id=v_actor AND event_id=p_event_id;
  END IF;
  SELECT a.acknowledged_at INTO v_read FROM taxpay_guest_private.demo_received_payment_notice_ack a
    WHERE a.demo_id=v_actor AND a.event_id=p_event_id;
  SELECT d.dismissed_at INTO v_dismissed FROM taxpay_guest_private.demo_received_payment_popup_dismissal d
    WHERE d.demo_id=v_actor AND d.event_id=p_event_id;
  RETURN jsonb_build_object('eventId',p_event_id,
    'isRead',v_read IS NOT NULL,'acknowledgedAt',v_read,
    'isDismissed',v_dismissed IS NOT NULL,'dismissedAt',v_dismissed);
END;
$state$;
REVOKE ALL ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) TO service_role;

COMMIT;

    OR d ? 'allocations' OR d ? 'combinedPayment'
    OR jsonb_typeof(d->'lines') IS DISTINCT FROM 'array'
    OR jsonb_typeof(s->'items') IS DISTINCT FROM 'array'
  THEN RETURN false; END IF;
  IF jsonb_array_length(d->'lines')<>1 OR jsonb_array_length(s->'items')<>1
    OR right(ay,2)::integer<>(left(ay,4)::integer+1)%100
    OR l->>'beneficiary' IS DISTINCT FROM 'SAVED_TIN:'||tin
    OR l->>'category' IS DISTINCT FROM p_service
    OR l->>'assessmentYear' IS DISTINCT FROM ay
    OR l->>'amountMinor' IS DISTINCT FROM p_amount_minor::text
    OR s->>'paymentCategory' IS DISTINCT FROM p_service
    OR s->>'taxpayerTin' IS DISTINCT FROM tin
    OR s->>'assessmentYear' IS DISTINCT FROM ay
    OR s->>'challanNo' IS DISTINCT FROM d->>'receiptReference'
    OR s->>'payerTin' IS DISTINCT FROM d->>'payerTin'
    OR s->>'payerName' IS DISTINCT FROM d->>'payerName'
    OR s->>'isSimulatedDemo' IS DISTINCT FROM 'true'
    OR coalesce(s->>'totalAmount','') !~ '^[0-9]{1,12}(\.[0-9]{1,2})?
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

-- Independent popup dismissal vs register read state. Never modify payments.
-- Existing ACK rows are a legacy mixed-state history: seed dismissal once to
-- preserve the previous no-repeat behavior. Subsequent read/unread actions
-- cannot create or remove dismissal records.

DO $state_init$
BEGIN
  IF to_regclass('taxpay_guest_private.account_received_payment_popup_dismissal') IS NULL THEN
    CREATE TABLE taxpay_guest_private.account_received_payment_popup_dismissal (
      owner_uid uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
      dismissed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (owner_uid,event_id)
    );
    INSERT INTO taxpay_guest_private.account_received_payment_popup_dismissal(owner_uid,event_id,dismissed_at)
      SELECT owner_uid,event_id,acknowledged_at FROM taxpay_guest_private.account_received_payment_notice_ack;
  END IF;
END;
$state_init$;
ALTER TABLE taxpay_guest_private.account_received_payment_popup_dismissal ENABLE ROW LEVEL SECURITY;
ALTER TABLE taxpay_guest_private.account_received_payment_popup_dismissal FORCE ROW LEVEL SECURITY;
REVOKE ALL ON taxpay_guest_private.account_received_payment_popup_dismissal FROM PUBLIC,anon,authenticated,service_role;

-- The existing authorized feed remains the sole source of eligibility.
-- No caller-supplied recipient identity, TIN, allocation or amount is trusted.
CREATE OR REPLACE FUNCTION public.taxpay_account_received_notice_state(
  p_action text DEFAULT 'list', p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0, p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $state$
DECLARE
  v_actor uuid := auth.uid();
  v_page jsonb;
  v_items jsonb;
  v_offset integer:=0;
  v_total integer;
  v_count integer;
  v_expected integer;
  v_read timestamptz;
  v_dismissed timestamptz;
  v_found boolean:=false;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_action<>'list' AND (p_event_id IS NULL OR length(p_event_id) NOT BETWEEN 1 AND 200))
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;

  -- This also validates the confirmed Auth identity or active capability.
  IF p_action='list' THEN
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,p_offset,p_limit);
  ELSE
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,0,100);
  END IF;

  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(
      item.value||jsonb_build_object('isDismissed',d.dismissed_at IS NOT NULL,'dismissedAt',d.dismissed_at)
      ORDER BY item.ordinality),'[]'::jsonb)
      INTO v_items
      FROM jsonb_array_elements(v_page->'items') WITH ORDINALITY item(value,ordinality)
      LEFT JOIN taxpay_guest_private.account_received_payment_popup_dismissal d
        ON d.owner_uid=v_actor AND d.event_id=item.value->>'eventId';
    RETURN v_page||jsonb_build_object('items',v_items);
  END IF;

  -- Verify exact event membership using bounded owner-scoped pages. Failure
  -- or a changed feed aborts without changing either persisted state.
  LOOP
    v_total:=(v_page->>'total')::integer;
    v_count:=jsonb_array_length(v_page->'items');
    IF v_expected IS NULL THEN v_expected:=v_total; END IF;
    IF v_total IS NULL OR v_total<0 OR v_total>10000 OR v_total IS DISTINCT FROM v_expected
       OR (v_page->>'offset')::integer IS DISTINCT FROM v_offset
       OR v_count IS NULL OR v_count>100 OR v_offset+v_count>v_total
    THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(v_page->'items') item(value)
      WHERE item.value->>'eventId'=p_event_id) INTO v_found;
    EXIT WHEN v_found OR v_offset+v_count=v_total;
    IF v_count=0 THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    v_offset:=v_offset+v_count;
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,v_offset,100);
  END LOOP;
  IF NOT v_found THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='dismiss' THEN
    INSERT INTO taxpay_guest_private.account_received_payment_popup_dismissal(owner_uid,event_id)
      VALUES(v_actor,p_event_id) ON CONFLICT (owner_uid,event_id) DO NOTHING;
  ELSIF p_action='mark-read' THEN
    PERFORM public.taxpay_account_received_payment_notices('ack',p_event_id,0,100);
  ELSE
    DELETE FROM taxpay_guest_private.account_received_payment_notice_ack
      WHERE owner_uid=v_actor AND event_id=p_event_id;
  END IF;
  SELECT a.acknowledged_at INTO v_read FROM taxpay_guest_private.account_received_payment_notice_ack a
    WHERE a.owner_uid=v_actor AND a.event_id=p_event_id;
  SELECT d.dismissed_at INTO v_dismissed FROM taxpay_guest_private.account_received_payment_popup_dismissal d
    WHERE d.owner_uid=v_actor AND d.event_id=p_event_id;
  RETURN jsonb_build_object('eventId',p_event_id,
    'isRead',v_read IS NOT NULL,'acknowledgedAt',v_read,
    'isDismissed',v_dismissed IS NOT NULL,'dismissedAt',v_dismissed);
END;
$state$;
REVOKE ALL ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) TO authenticated;

DO $state_init$
BEGIN
  IF to_regclass('taxpay_guest_private.demo_received_payment_popup_dismissal') IS NULL THEN
    CREATE TABLE taxpay_guest_private.demo_received_payment_popup_dismissal (
      demo_id text NOT NULL REFERENCES taxpay_guest_private.demo_profiles(demo_id) ON DELETE CASCADE,
      event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
      dismissed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (demo_id,event_id)
    );
    INSERT INTO taxpay_guest_private.demo_received_payment_popup_dismissal(demo_id,event_id,dismissed_at)
      SELECT demo_id,event_id,acknowledged_at FROM taxpay_guest_private.demo_received_payment_notice_ack;
  END IF;
END;
$state_init$;
ALTER TABLE taxpay_guest_private.demo_received_payment_popup_dismissal ENABLE ROW LEVEL SECURITY;
ALTER TABLE taxpay_guest_private.demo_received_payment_popup_dismissal FORCE ROW LEVEL SECURITY;
REVOKE ALL ON taxpay_guest_private.demo_received_payment_popup_dismissal FROM PUBLIC,anon,authenticated,service_role;

-- The existing authorized feed remains the sole source of eligibility.
-- No caller-supplied recipient identity, TIN, allocation or amount is trusted.
CREATE OR REPLACE FUNCTION public.taxpay_demo_received_notice_state(
  p_capability_hash text, p_action text DEFAULT 'list', p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0, p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $state$
DECLARE
  v_actor text;
  v_page jsonb;
  v_items jsonb;
  v_offset integer:=0;
  v_total integer;
  v_count integer;
  v_expected integer;
  v_read timestamptz;
  v_dismissed timestamptz;
  v_found boolean:=false;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_action<>'list' AND (p_event_id IS NULL OR length(p_event_id) NOT BETWEEN 1 AND 200))
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;

  -- This also validates the confirmed Auth identity or active capability.
  IF p_action='list' THEN
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,p_offset,p_limit);
  ELSE
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,0,100);
  END IF;
  SELECT d.demo_id INTO v_actor FROM taxpay_guest_private.demo_profiles d
    WHERE encode(extensions.digest(convert_to(d.capability_token,'UTF8'),'sha256'),'hex')=p_capability_hash;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(
      item.value||jsonb_build_object('isDismissed',d.dismissed_at IS NOT NULL,'dismissedAt',d.dismissed_at)
      ORDER BY item.ordinality),'[]'::jsonb)
      INTO v_items
      FROM jsonb_array_elements(v_page->'items') WITH ORDINALITY item(value,ordinality)
      LEFT JOIN taxpay_guest_private.demo_received_payment_popup_dismissal d
        ON d.demo_id=v_actor AND d.event_id=item.value->>'eventId';
    RETURN v_page||jsonb_build_object('items',v_items);
  END IF;

  -- Verify exact event membership using bounded owner-scoped pages. Failure
  -- or a changed feed aborts without changing either persisted state.
  LOOP
    v_total:=(v_page->>'total')::integer;
    v_count:=jsonb_array_length(v_page->'items');
    IF v_expected IS NULL THEN v_expected:=v_total; END IF;
    IF v_total IS NULL OR v_total<0 OR v_total>10000 OR v_total IS DISTINCT FROM v_expected
       OR (v_page->>'offset')::integer IS DISTINCT FROM v_offset
       OR v_count IS NULL OR v_count>100 OR v_offset+v_count>v_total
    THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(v_page->'items') item(value)
      WHERE item.value->>'eventId'=p_event_id) INTO v_found;
    EXIT WHEN v_found OR v_offset+v_count=v_total;
    IF v_count=0 THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    v_offset:=v_offset+v_count;
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,v_offset,100);
  END LOOP;
  IF NOT v_found THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='dismiss' THEN
    INSERT INTO taxpay_guest_private.demo_received_payment_popup_dismissal(demo_id,event_id)
      VALUES(v_actor,p_event_id) ON CONFLICT (demo_id,event_id) DO NOTHING;
  ELSIF p_action='mark-read' THEN
    PERFORM public.taxpay_demo_received_payment_notices(p_capability_hash,'ack',p_event_id,0,100);
  ELSE
    DELETE FROM taxpay_guest_private.demo_received_payment_notice_ack
      WHERE demo_id=v_actor AND event_id=p_event_id;
  END IF;
  SELECT a.acknowledged_at INTO v_read FROM taxpay_guest_private.demo_received_payment_notice_ack a
    WHERE a.demo_id=v_actor AND a.event_id=p_event_id;
  SELECT d.dismissed_at INTO v_dismissed FROM taxpay_guest_private.demo_received_payment_popup_dismissal d
    WHERE d.demo_id=v_actor AND d.event_id=p_event_id;
  RETURN jsonb_build_object('eventId',p_event_id,
    'isRead',v_read IS NOT NULL,'acknowledgedAt',v_read,
    'isDismissed',v_dismissed IS NOT NULL,'dismissedAt',v_dismissed);
END;
$state$;
REVOKE ALL ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) TO service_role;

COMMIT;

    OR coalesce(h->>'totalAmount','') !~ '^[0-9]{1,12}(\.[0-9]{1,2})?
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

-- Independent popup dismissal vs register read state. Never modify payments.
-- Existing ACK rows are a legacy mixed-state history: seed dismissal once to
-- preserve the previous no-repeat behavior. Subsequent read/unread actions
-- cannot create or remove dismissal records.

DO $state_init$
BEGIN
  IF to_regclass('taxpay_guest_private.account_received_payment_popup_dismissal') IS NULL THEN
    CREATE TABLE taxpay_guest_private.account_received_payment_popup_dismissal (
      owner_uid uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
      dismissed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (owner_uid,event_id)
    );
    INSERT INTO taxpay_guest_private.account_received_payment_popup_dismissal(owner_uid,event_id,dismissed_at)
      SELECT owner_uid,event_id,acknowledged_at FROM taxpay_guest_private.account_received_payment_notice_ack;
  END IF;
END;
$state_init$;
ALTER TABLE taxpay_guest_private.account_received_payment_popup_dismissal ENABLE ROW LEVEL SECURITY;
ALTER TABLE taxpay_guest_private.account_received_payment_popup_dismissal FORCE ROW LEVEL SECURITY;
REVOKE ALL ON taxpay_guest_private.account_received_payment_popup_dismissal FROM PUBLIC,anon,authenticated,service_role;

-- The existing authorized feed remains the sole source of eligibility.
-- No caller-supplied recipient identity, TIN, allocation or amount is trusted.
CREATE OR REPLACE FUNCTION public.taxpay_account_received_notice_state(
  p_action text DEFAULT 'list', p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0, p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $state$
DECLARE
  v_actor uuid := auth.uid();
  v_page jsonb;
  v_items jsonb;
  v_offset integer:=0;
  v_total integer;
  v_count integer;
  v_expected integer;
  v_read timestamptz;
  v_dismissed timestamptz;
  v_found boolean:=false;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_action<>'list' AND (p_event_id IS NULL OR length(p_event_id) NOT BETWEEN 1 AND 200))
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;

  -- This also validates the confirmed Auth identity or active capability.
  IF p_action='list' THEN
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,p_offset,p_limit);
  ELSE
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,0,100);
  END IF;

  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(
      item.value||jsonb_build_object('isDismissed',d.dismissed_at IS NOT NULL,'dismissedAt',d.dismissed_at)
      ORDER BY item.ordinality),'[]'::jsonb)
      INTO v_items
      FROM jsonb_array_elements(v_page->'items') WITH ORDINALITY item(value,ordinality)
      LEFT JOIN taxpay_guest_private.account_received_payment_popup_dismissal d
        ON d.owner_uid=v_actor AND d.event_id=item.value->>'eventId';
    RETURN v_page||jsonb_build_object('items',v_items);
  END IF;

  -- Verify exact event membership using bounded owner-scoped pages. Failure
  -- or a changed feed aborts without changing either persisted state.
  LOOP
    v_total:=(v_page->>'total')::integer;
    v_count:=jsonb_array_length(v_page->'items');
    IF v_expected IS NULL THEN v_expected:=v_total; END IF;
    IF v_total IS NULL OR v_total<0 OR v_total>10000 OR v_total IS DISTINCT FROM v_expected
       OR (v_page->>'offset')::integer IS DISTINCT FROM v_offset
       OR v_count IS NULL OR v_count>100 OR v_offset+v_count>v_total
    THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(v_page->'items') item(value)
      WHERE item.value->>'eventId'=p_event_id) INTO v_found;
    EXIT WHEN v_found OR v_offset+v_count=v_total;
    IF v_count=0 THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    v_offset:=v_offset+v_count;
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,v_offset,100);
  END LOOP;
  IF NOT v_found THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='dismiss' THEN
    INSERT INTO taxpay_guest_private.account_received_payment_popup_dismissal(owner_uid,event_id)
      VALUES(v_actor,p_event_id) ON CONFLICT (owner_uid,event_id) DO NOTHING;
  ELSIF p_action='mark-read' THEN
    PERFORM public.taxpay_account_received_payment_notices('ack',p_event_id,0,100);
  ELSE
    DELETE FROM taxpay_guest_private.account_received_payment_notice_ack
      WHERE owner_uid=v_actor AND event_id=p_event_id;
  END IF;
  SELECT a.acknowledged_at INTO v_read FROM taxpay_guest_private.account_received_payment_notice_ack a
    WHERE a.owner_uid=v_actor AND a.event_id=p_event_id;
  SELECT d.dismissed_at INTO v_dismissed FROM taxpay_guest_private.account_received_payment_popup_dismissal d
    WHERE d.owner_uid=v_actor AND d.event_id=p_event_id;
  RETURN jsonb_build_object('eventId',p_event_id,
    'isRead',v_read IS NOT NULL,'acknowledgedAt',v_read,
    'isDismissed',v_dismissed IS NOT NULL,'dismissedAt',v_dismissed);
END;
$state$;
REVOKE ALL ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) TO authenticated;

DO $state_init$
BEGIN
  IF to_regclass('taxpay_guest_private.demo_received_payment_popup_dismissal') IS NULL THEN
    CREATE TABLE taxpay_guest_private.demo_received_payment_popup_dismissal (
      demo_id text NOT NULL REFERENCES taxpay_guest_private.demo_profiles(demo_id) ON DELETE CASCADE,
      event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
      dismissed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (demo_id,event_id)
    );
    INSERT INTO taxpay_guest_private.demo_received_payment_popup_dismissal(demo_id,event_id,dismissed_at)
      SELECT demo_id,event_id,acknowledged_at FROM taxpay_guest_private.demo_received_payment_notice_ack;
  END IF;
END;
$state_init$;
ALTER TABLE taxpay_guest_private.demo_received_payment_popup_dismissal ENABLE ROW LEVEL SECURITY;
ALTER TABLE taxpay_guest_private.demo_received_payment_popup_dismissal FORCE ROW LEVEL SECURITY;
REVOKE ALL ON taxpay_guest_private.demo_received_payment_popup_dismissal FROM PUBLIC,anon,authenticated,service_role;

-- The existing authorized feed remains the sole source of eligibility.
-- No caller-supplied recipient identity, TIN, allocation or amount is trusted.
CREATE OR REPLACE FUNCTION public.taxpay_demo_received_notice_state(
  p_capability_hash text, p_action text DEFAULT 'list', p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0, p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $state$
DECLARE
  v_actor text;
  v_page jsonb;
  v_items jsonb;
  v_offset integer:=0;
  v_total integer;
  v_count integer;
  v_expected integer;
  v_read timestamptz;
  v_dismissed timestamptz;
  v_found boolean:=false;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_action<>'list' AND (p_event_id IS NULL OR length(p_event_id) NOT BETWEEN 1 AND 200))
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;

  -- This also validates the confirmed Auth identity or active capability.
  IF p_action='list' THEN
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,p_offset,p_limit);
  ELSE
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,0,100);
  END IF;
  SELECT d.demo_id INTO v_actor FROM taxpay_guest_private.demo_profiles d
    WHERE encode(extensions.digest(convert_to(d.capability_token,'UTF8'),'sha256'),'hex')=p_capability_hash;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(
      item.value||jsonb_build_object('isDismissed',d.dismissed_at IS NOT NULL,'dismissedAt',d.dismissed_at)
      ORDER BY item.ordinality),'[]'::jsonb)
      INTO v_items
      FROM jsonb_array_elements(v_page->'items') WITH ORDINALITY item(value,ordinality)
      LEFT JOIN taxpay_guest_private.demo_received_payment_popup_dismissal d
        ON d.demo_id=v_actor AND d.event_id=item.value->>'eventId';
    RETURN v_page||jsonb_build_object('items',v_items);
  END IF;

  -- Verify exact event membership using bounded owner-scoped pages. Failure
  -- or a changed feed aborts without changing either persisted state.
  LOOP
    v_total:=(v_page->>'total')::integer;
    v_count:=jsonb_array_length(v_page->'items');
    IF v_expected IS NULL THEN v_expected:=v_total; END IF;
    IF v_total IS NULL OR v_total<0 OR v_total>10000 OR v_total IS DISTINCT FROM v_expected
       OR (v_page->>'offset')::integer IS DISTINCT FROM v_offset
       OR v_count IS NULL OR v_count>100 OR v_offset+v_count>v_total
    THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(v_page->'items') item(value)
      WHERE item.value->>'eventId'=p_event_id) INTO v_found;
    EXIT WHEN v_found OR v_offset+v_count=v_total;
    IF v_count=0 THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    v_offset:=v_offset+v_count;
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,v_offset,100);
  END LOOP;
  IF NOT v_found THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='dismiss' THEN
    INSERT INTO taxpay_guest_private.demo_received_payment_popup_dismissal(demo_id,event_id)
      VALUES(v_actor,p_event_id) ON CONFLICT (demo_id,event_id) DO NOTHING;
  ELSIF p_action='mark-read' THEN
    PERFORM public.taxpay_demo_received_payment_notices(p_capability_hash,'ack',p_event_id,0,100);
  ELSE
    DELETE FROM taxpay_guest_private.demo_received_payment_notice_ack
      WHERE demo_id=v_actor AND event_id=p_event_id;
  END IF;
  SELECT a.acknowledged_at INTO v_read FROM taxpay_guest_private.demo_received_payment_notice_ack a
    WHERE a.demo_id=v_actor AND a.event_id=p_event_id;
  SELECT d.dismissed_at INTO v_dismissed FROM taxpay_guest_private.demo_received_payment_popup_dismissal d
    WHERE d.demo_id=v_actor AND d.event_id=p_event_id;
  RETURN jsonb_build_object('eventId',p_event_id,
    'isRead',v_read IS NOT NULL,'acknowledgedAt',v_read,
    'isDismissed',v_dismissed IS NOT NULL,'dismissedAt',v_dismissed);
END;
$state$;
REVOKE ALL ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) TO service_role;

COMMIT;

  THEN RETURN false; END IF;
  IF (s->>'totalAmount')::numeric*100<>p_amount_minor
    OR (h->>'totalAmount')::numeric*100<>p_amount_minor
  THEN RETURN false; END IF;
  IF p_service='TAX_WITH_RETURN' THEN
    IF l->>'headId' IS DISTINCT FROM '125'
      OR h->>'headId' IS DISTINCT FROM '125'
      OR coalesce(l->>'totalAmount','') !~ '^[0-9]{1,12}(\.[0-9]{1,2})?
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

-- Independent popup dismissal vs register read state. Never modify payments.
-- Existing ACK rows are a legacy mixed-state history: seed dismissal once to
-- preserve the previous no-repeat behavior. Subsequent read/unread actions
-- cannot create or remove dismissal records.

DO $state_init$
BEGIN
  IF to_regclass('taxpay_guest_private.account_received_payment_popup_dismissal') IS NULL THEN
    CREATE TABLE taxpay_guest_private.account_received_payment_popup_dismissal (
      owner_uid uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
      dismissed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (owner_uid,event_id)
    );
    INSERT INTO taxpay_guest_private.account_received_payment_popup_dismissal(owner_uid,event_id,dismissed_at)
      SELECT owner_uid,event_id,acknowledged_at FROM taxpay_guest_private.account_received_payment_notice_ack;
  END IF;
END;
$state_init$;
ALTER TABLE taxpay_guest_private.account_received_payment_popup_dismissal ENABLE ROW LEVEL SECURITY;
ALTER TABLE taxpay_guest_private.account_received_payment_popup_dismissal FORCE ROW LEVEL SECURITY;
REVOKE ALL ON taxpay_guest_private.account_received_payment_popup_dismissal FROM PUBLIC,anon,authenticated,service_role;

-- The existing authorized feed remains the sole source of eligibility.
-- No caller-supplied recipient identity, TIN, allocation or amount is trusted.
CREATE OR REPLACE FUNCTION public.taxpay_account_received_notice_state(
  p_action text DEFAULT 'list', p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0, p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $state$
DECLARE
  v_actor uuid := auth.uid();
  v_page jsonb;
  v_items jsonb;
  v_offset integer:=0;
  v_total integer;
  v_count integer;
  v_expected integer;
  v_read timestamptz;
  v_dismissed timestamptz;
  v_found boolean:=false;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_action<>'list' AND (p_event_id IS NULL OR length(p_event_id) NOT BETWEEN 1 AND 200))
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;

  -- This also validates the confirmed Auth identity or active capability.
  IF p_action='list' THEN
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,p_offset,p_limit);
  ELSE
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,0,100);
  END IF;

  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(
      item.value||jsonb_build_object('isDismissed',d.dismissed_at IS NOT NULL,'dismissedAt',d.dismissed_at)
      ORDER BY item.ordinality),'[]'::jsonb)
      INTO v_items
      FROM jsonb_array_elements(v_page->'items') WITH ORDINALITY item(value,ordinality)
      LEFT JOIN taxpay_guest_private.account_received_payment_popup_dismissal d
        ON d.owner_uid=v_actor AND d.event_id=item.value->>'eventId';
    RETURN v_page||jsonb_build_object('items',v_items);
  END IF;

  -- Verify exact event membership using bounded owner-scoped pages. Failure
  -- or a changed feed aborts without changing either persisted state.
  LOOP
    v_total:=(v_page->>'total')::integer;
    v_count:=jsonb_array_length(v_page->'items');
    IF v_expected IS NULL THEN v_expected:=v_total; END IF;
    IF v_total IS NULL OR v_total<0 OR v_total>10000 OR v_total IS DISTINCT FROM v_expected
       OR (v_page->>'offset')::integer IS DISTINCT FROM v_offset
       OR v_count IS NULL OR v_count>100 OR v_offset+v_count>v_total
    THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(v_page->'items') item(value)
      WHERE item.value->>'eventId'=p_event_id) INTO v_found;
    EXIT WHEN v_found OR v_offset+v_count=v_total;
    IF v_count=0 THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    v_offset:=v_offset+v_count;
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,v_offset,100);
  END LOOP;
  IF NOT v_found THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='dismiss' THEN
    INSERT INTO taxpay_guest_private.account_received_payment_popup_dismissal(owner_uid,event_id)
      VALUES(v_actor,p_event_id) ON CONFLICT (owner_uid,event_id) DO NOTHING;
  ELSIF p_action='mark-read' THEN
    PERFORM public.taxpay_account_received_payment_notices('ack',p_event_id,0,100);
  ELSE
    DELETE FROM taxpay_guest_private.account_received_payment_notice_ack
      WHERE owner_uid=v_actor AND event_id=p_event_id;
  END IF;
  SELECT a.acknowledged_at INTO v_read FROM taxpay_guest_private.account_received_payment_notice_ack a
    WHERE a.owner_uid=v_actor AND a.event_id=p_event_id;
  SELECT d.dismissed_at INTO v_dismissed FROM taxpay_guest_private.account_received_payment_popup_dismissal d
    WHERE d.owner_uid=v_actor AND d.event_id=p_event_id;
  RETURN jsonb_build_object('eventId',p_event_id,
    'isRead',v_read IS NOT NULL,'acknowledgedAt',v_read,
    'isDismissed',v_dismissed IS NOT NULL,'dismissedAt',v_dismissed);
END;
$state$;
REVOKE ALL ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) TO authenticated;

DO $state_init$
BEGIN
  IF to_regclass('taxpay_guest_private.demo_received_payment_popup_dismissal') IS NULL THEN
    CREATE TABLE taxpay_guest_private.demo_received_payment_popup_dismissal (
      demo_id text NOT NULL REFERENCES taxpay_guest_private.demo_profiles(demo_id) ON DELETE CASCADE,
      event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
      dismissed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (demo_id,event_id)
    );
    INSERT INTO taxpay_guest_private.demo_received_payment_popup_dismissal(demo_id,event_id,dismissed_at)
      SELECT demo_id,event_id,acknowledged_at FROM taxpay_guest_private.demo_received_payment_notice_ack;
  END IF;
END;
$state_init$;
ALTER TABLE taxpay_guest_private.demo_received_payment_popup_dismissal ENABLE ROW LEVEL SECURITY;
ALTER TABLE taxpay_guest_private.demo_received_payment_popup_dismissal FORCE ROW LEVEL SECURITY;
REVOKE ALL ON taxpay_guest_private.demo_received_payment_popup_dismissal FROM PUBLIC,anon,authenticated,service_role;

-- The existing authorized feed remains the sole source of eligibility.
-- No caller-supplied recipient identity, TIN, allocation or amount is trusted.
CREATE OR REPLACE FUNCTION public.taxpay_demo_received_notice_state(
  p_capability_hash text, p_action text DEFAULT 'list', p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0, p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $state$
DECLARE
  v_actor text;
  v_page jsonb;
  v_items jsonb;
  v_offset integer:=0;
  v_total integer;
  v_count integer;
  v_expected integer;
  v_read timestamptz;
  v_dismissed timestamptz;
  v_found boolean:=false;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_action<>'list' AND (p_event_id IS NULL OR length(p_event_id) NOT BETWEEN 1 AND 200))
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;

  -- This also validates the confirmed Auth identity or active capability.
  IF p_action='list' THEN
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,p_offset,p_limit);
  ELSE
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,0,100);
  END IF;
  SELECT d.demo_id INTO v_actor FROM taxpay_guest_private.demo_profiles d
    WHERE encode(extensions.digest(convert_to(d.capability_token,'UTF8'),'sha256'),'hex')=p_capability_hash;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(
      item.value||jsonb_build_object('isDismissed',d.dismissed_at IS NOT NULL,'dismissedAt',d.dismissed_at)
      ORDER BY item.ordinality),'[]'::jsonb)
      INTO v_items
      FROM jsonb_array_elements(v_page->'items') WITH ORDINALITY item(value,ordinality)
      LEFT JOIN taxpay_guest_private.demo_received_payment_popup_dismissal d
        ON d.demo_id=v_actor AND d.event_id=item.value->>'eventId';
    RETURN v_page||jsonb_build_object('items',v_items);
  END IF;

  -- Verify exact event membership using bounded owner-scoped pages. Failure
  -- or a changed feed aborts without changing either persisted state.
  LOOP
    v_total:=(v_page->>'total')::integer;
    v_count:=jsonb_array_length(v_page->'items');
    IF v_expected IS NULL THEN v_expected:=v_total; END IF;
    IF v_total IS NULL OR v_total<0 OR v_total>10000 OR v_total IS DISTINCT FROM v_expected
       OR (v_page->>'offset')::integer IS DISTINCT FROM v_offset
       OR v_count IS NULL OR v_count>100 OR v_offset+v_count>v_total
    THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(v_page->'items') item(value)
      WHERE item.value->>'eventId'=p_event_id) INTO v_found;
    EXIT WHEN v_found OR v_offset+v_count=v_total;
    IF v_count=0 THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    v_offset:=v_offset+v_count;
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,v_offset,100);
  END LOOP;
  IF NOT v_found THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='dismiss' THEN
    INSERT INTO taxpay_guest_private.demo_received_payment_popup_dismissal(demo_id,event_id)
      VALUES(v_actor,p_event_id) ON CONFLICT (demo_id,event_id) DO NOTHING;
  ELSIF p_action='mark-read' THEN
    PERFORM public.taxpay_demo_received_payment_notices(p_capability_hash,'ack',p_event_id,0,100);
  ELSE
    DELETE FROM taxpay_guest_private.demo_received_payment_notice_ack
      WHERE demo_id=v_actor AND event_id=p_event_id;
  END IF;
  SELECT a.acknowledged_at INTO v_read FROM taxpay_guest_private.demo_received_payment_notice_ack a
    WHERE a.demo_id=v_actor AND a.event_id=p_event_id;
  SELECT d.dismissed_at INTO v_dismissed FROM taxpay_guest_private.demo_received_payment_popup_dismissal d
    WHERE d.demo_id=v_actor AND d.event_id=p_event_id;
  RETURN jsonb_build_object('eventId',p_event_id,
    'isRead',v_read IS NOT NULL,'acknowledgedAt',v_read,
    'isDismissed',v_dismissed IS NOT NULL,'dismissedAt',v_dismissed);
END;
$state$;
REVOKE ALL ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) TO service_role;

COMMIT;

    THEN RETURN false; END IF;
    RETURN (l->>'totalAmount')::numeric*100=p_amount_minor;
  END IF;
  -- Gift Tax is the donor's record; it remains a sample, not an
  -- official tax-credit certificate. Never use the donee for entitlement.
  RETURN coalesce(d->>'sampleOnly'='true'
    AND d#>>'{giftDetails,donor,tin}'=tin
    AND coalesce(d#>>'{giftDetails,donee,tin}','') ~ '^[0-9]{12}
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

-- Independent popup dismissal vs register read state. Never modify payments.
-- Existing ACK rows are a legacy mixed-state history: seed dismissal once to
-- preserve the previous no-repeat behavior. Subsequent read/unread actions
-- cannot create or remove dismissal records.

DO $state_init$
BEGIN
  IF to_regclass('taxpay_guest_private.account_received_payment_popup_dismissal') IS NULL THEN
    CREATE TABLE taxpay_guest_private.account_received_payment_popup_dismissal (
      owner_uid uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
      dismissed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (owner_uid,event_id)
    );
    INSERT INTO taxpay_guest_private.account_received_payment_popup_dismissal(owner_uid,event_id,dismissed_at)
      SELECT owner_uid,event_id,acknowledged_at FROM taxpay_guest_private.account_received_payment_notice_ack;
  END IF;
END;
$state_init$;
ALTER TABLE taxpay_guest_private.account_received_payment_popup_dismissal ENABLE ROW LEVEL SECURITY;
ALTER TABLE taxpay_guest_private.account_received_payment_popup_dismissal FORCE ROW LEVEL SECURITY;
REVOKE ALL ON taxpay_guest_private.account_received_payment_popup_dismissal FROM PUBLIC,anon,authenticated,service_role;

-- The existing authorized feed remains the sole source of eligibility.
-- No caller-supplied recipient identity, TIN, allocation or amount is trusted.
CREATE OR REPLACE FUNCTION public.taxpay_account_received_notice_state(
  p_action text DEFAULT 'list', p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0, p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $state$
DECLARE
  v_actor uuid := auth.uid();
  v_page jsonb;
  v_items jsonb;
  v_offset integer:=0;
  v_total integer;
  v_count integer;
  v_expected integer;
  v_read timestamptz;
  v_dismissed timestamptz;
  v_found boolean:=false;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_action<>'list' AND (p_event_id IS NULL OR length(p_event_id) NOT BETWEEN 1 AND 200))
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;

  -- This also validates the confirmed Auth identity or active capability.
  IF p_action='list' THEN
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,p_offset,p_limit);
  ELSE
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,0,100);
  END IF;

  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(
      item.value||jsonb_build_object('isDismissed',d.dismissed_at IS NOT NULL,'dismissedAt',d.dismissed_at)
      ORDER BY item.ordinality),'[]'::jsonb)
      INTO v_items
      FROM jsonb_array_elements(v_page->'items') WITH ORDINALITY item(value,ordinality)
      LEFT JOIN taxpay_guest_private.account_received_payment_popup_dismissal d
        ON d.owner_uid=v_actor AND d.event_id=item.value->>'eventId';
    RETURN v_page||jsonb_build_object('items',v_items);
  END IF;

  -- Verify exact event membership using bounded owner-scoped pages. Failure
  -- or a changed feed aborts without changing either persisted state.
  LOOP
    v_total:=(v_page->>'total')::integer;
    v_count:=jsonb_array_length(v_page->'items');
    IF v_expected IS NULL THEN v_expected:=v_total; END IF;
    IF v_total IS NULL OR v_total<0 OR v_total>10000 OR v_total IS DISTINCT FROM v_expected
       OR (v_page->>'offset')::integer IS DISTINCT FROM v_offset
       OR v_count IS NULL OR v_count>100 OR v_offset+v_count>v_total
    THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(v_page->'items') item(value)
      WHERE item.value->>'eventId'=p_event_id) INTO v_found;
    EXIT WHEN v_found OR v_offset+v_count=v_total;
    IF v_count=0 THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    v_offset:=v_offset+v_count;
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,v_offset,100);
  END LOOP;
  IF NOT v_found THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='dismiss' THEN
    INSERT INTO taxpay_guest_private.account_received_payment_popup_dismissal(owner_uid,event_id)
      VALUES(v_actor,p_event_id) ON CONFLICT (owner_uid,event_id) DO NOTHING;
  ELSIF p_action='mark-read' THEN
    PERFORM public.taxpay_account_received_payment_notices('ack',p_event_id,0,100);
  ELSE
    DELETE FROM taxpay_guest_private.account_received_payment_notice_ack
      WHERE owner_uid=v_actor AND event_id=p_event_id;
  END IF;
  SELECT a.acknowledged_at INTO v_read FROM taxpay_guest_private.account_received_payment_notice_ack a
    WHERE a.owner_uid=v_actor AND a.event_id=p_event_id;
  SELECT d.dismissed_at INTO v_dismissed FROM taxpay_guest_private.account_received_payment_popup_dismissal d
    WHERE d.owner_uid=v_actor AND d.event_id=p_event_id;
  RETURN jsonb_build_object('eventId',p_event_id,
    'isRead',v_read IS NOT NULL,'acknowledgedAt',v_read,
    'isDismissed',v_dismissed IS NOT NULL,'dismissedAt',v_dismissed);
END;
$state$;
REVOKE ALL ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) TO authenticated;

DO $state_init$
BEGIN
  IF to_regclass('taxpay_guest_private.demo_received_payment_popup_dismissal') IS NULL THEN
    CREATE TABLE taxpay_guest_private.demo_received_payment_popup_dismissal (
      demo_id text NOT NULL REFERENCES taxpay_guest_private.demo_profiles(demo_id) ON DELETE CASCADE,
      event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
      dismissed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (demo_id,event_id)
    );
    INSERT INTO taxpay_guest_private.demo_received_payment_popup_dismissal(demo_id,event_id,dismissed_at)
      SELECT demo_id,event_id,acknowledged_at FROM taxpay_guest_private.demo_received_payment_notice_ack;
  END IF;
END;
$state_init$;
ALTER TABLE taxpay_guest_private.demo_received_payment_popup_dismissal ENABLE ROW LEVEL SECURITY;
ALTER TABLE taxpay_guest_private.demo_received_payment_popup_dismissal FORCE ROW LEVEL SECURITY;
REVOKE ALL ON taxpay_guest_private.demo_received_payment_popup_dismissal FROM PUBLIC,anon,authenticated,service_role;

-- The existing authorized feed remains the sole source of eligibility.
-- No caller-supplied recipient identity, TIN, allocation or amount is trusted.
CREATE OR REPLACE FUNCTION public.taxpay_demo_received_notice_state(
  p_capability_hash text, p_action text DEFAULT 'list', p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0, p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $state$
DECLARE
  v_actor text;
  v_page jsonb;
  v_items jsonb;
  v_offset integer:=0;
  v_total integer;
  v_count integer;
  v_expected integer;
  v_read timestamptz;
  v_dismissed timestamptz;
  v_found boolean:=false;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_action<>'list' AND (p_event_id IS NULL OR length(p_event_id) NOT BETWEEN 1 AND 200))
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;

  -- This also validates the confirmed Auth identity or active capability.
  IF p_action='list' THEN
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,p_offset,p_limit);
  ELSE
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,0,100);
  END IF;
  SELECT d.demo_id INTO v_actor FROM taxpay_guest_private.demo_profiles d
    WHERE encode(extensions.digest(convert_to(d.capability_token,'UTF8'),'sha256'),'hex')=p_capability_hash;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(
      item.value||jsonb_build_object('isDismissed',d.dismissed_at IS NOT NULL,'dismissedAt',d.dismissed_at)
      ORDER BY item.ordinality),'[]'::jsonb)
      INTO v_items
      FROM jsonb_array_elements(v_page->'items') WITH ORDINALITY item(value,ordinality)
      LEFT JOIN taxpay_guest_private.demo_received_payment_popup_dismissal d
        ON d.demo_id=v_actor AND d.event_id=item.value->>'eventId';
    RETURN v_page||jsonb_build_object('items',v_items);
  END IF;

  -- Verify exact event membership using bounded owner-scoped pages. Failure
  -- or a changed feed aborts without changing either persisted state.
  LOOP
    v_total:=(v_page->>'total')::integer;
    v_count:=jsonb_array_length(v_page->'items');
    IF v_expected IS NULL THEN v_expected:=v_total; END IF;
    IF v_total IS NULL OR v_total<0 OR v_total>10000 OR v_total IS DISTINCT FROM v_expected
       OR (v_page->>'offset')::integer IS DISTINCT FROM v_offset
       OR v_count IS NULL OR v_count>100 OR v_offset+v_count>v_total
    THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(v_page->'items') item(value)
      WHERE item.value->>'eventId'=p_event_id) INTO v_found;
    EXIT WHEN v_found OR v_offset+v_count=v_total;
    IF v_count=0 THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    v_offset:=v_offset+v_count;
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,v_offset,100);
  END LOOP;
  IF NOT v_found THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='dismiss' THEN
    INSERT INTO taxpay_guest_private.demo_received_payment_popup_dismissal(demo_id,event_id)
      VALUES(v_actor,p_event_id) ON CONFLICT (demo_id,event_id) DO NOTHING;
  ELSIF p_action='mark-read' THEN
    PERFORM public.taxpay_demo_received_payment_notices(p_capability_hash,'ack',p_event_id,0,100);
  ELSE
    DELETE FROM taxpay_guest_private.demo_received_payment_notice_ack
      WHERE demo_id=v_actor AND event_id=p_event_id;
  END IF;
  SELECT a.acknowledged_at INTO v_read FROM taxpay_guest_private.demo_received_payment_notice_ack a
    WHERE a.demo_id=v_actor AND a.event_id=p_event_id;
  SELECT d.dismissed_at INTO v_dismissed FROM taxpay_guest_private.demo_received_payment_popup_dismissal d
    WHERE d.demo_id=v_actor AND d.event_id=p_event_id;
  RETURN jsonb_build_object('eventId',p_event_id,
    'isRead',v_read IS NOT NULL,'acknowledgedAt',v_read,
    'isDismissed',v_dismissed IS NOT NULL,'dismissedAt',v_dismissed);
END;
$state$;
REVOKE ALL ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) TO service_role;

COMMIT;

    AND d#>>'{giftDetails,donee,tin}'<>tin
    AND d#>>'{giftDetails,estimatedTaxMinor}'=p_amount_minor::text
    AND s->'giftDetails'=d->'giftDetails'
    AND h->>'headId'='0' AND h->>'economicCode'='SIM-GIFT'
    AND s->>'taxCreditStatus'='NOT_APPLICABLE',false);
END;
$saved_tax_line$;
REVOKE ALL ON FUNCTION taxpay_guest_private.is_saved_tax_recipient_line(text,bigint,jsonb)
  FROM PUBLIC,anon,authenticated,service_role;

-- Canonical preview lifecycle projection, with only the additional exact
-- saved-TIN branch above. Existing explicit allocations, guest initiation,
-- legacy demo events, ACK, paging and authorization are preserved.
CREATE OR REPLACE FUNCTION public.taxpay_demo_received_payment_notices(
  p_capability_hash text,
  p_action text DEFAULT 'list',
  p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0,
  p_limit integer DEFAULT 100
) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path TO ''
AS $notices$
DECLARE
  v_demo text;
  v_number integer;
  v_tin12 text;
  v_tin13 text;
  v_registered_tin text;
  v_events jsonb;
  v_list jsonb;
  v_count integer;
  v_ack_at timestamptz;
BEGIN
  IF p_capability_hash IS NULL OR p_capability_hash !~ '^[0-9a-f]{64}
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

-- Independent popup dismissal vs register read state. Never modify payments.
-- Existing ACK rows are a legacy mixed-state history: seed dismissal once to
-- preserve the previous no-repeat behavior. Subsequent read/unread actions
-- cannot create or remove dismissal records.

DO $state_init$
BEGIN
  IF to_regclass('taxpay_guest_private.account_received_payment_popup_dismissal') IS NULL THEN
    CREATE TABLE taxpay_guest_private.account_received_payment_popup_dismissal (
      owner_uid uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
      dismissed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (owner_uid,event_id)
    );
    INSERT INTO taxpay_guest_private.account_received_payment_popup_dismissal(owner_uid,event_id,dismissed_at)
      SELECT owner_uid,event_id,acknowledged_at FROM taxpay_guest_private.account_received_payment_notice_ack;
  END IF;
END;
$state_init$;
ALTER TABLE taxpay_guest_private.account_received_payment_popup_dismissal ENABLE ROW LEVEL SECURITY;
ALTER TABLE taxpay_guest_private.account_received_payment_popup_dismissal FORCE ROW LEVEL SECURITY;
REVOKE ALL ON taxpay_guest_private.account_received_payment_popup_dismissal FROM PUBLIC,anon,authenticated,service_role;

-- The existing authorized feed remains the sole source of eligibility.
-- No caller-supplied recipient identity, TIN, allocation or amount is trusted.
CREATE OR REPLACE FUNCTION public.taxpay_account_received_notice_state(
  p_action text DEFAULT 'list', p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0, p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $state$
DECLARE
  v_actor uuid := auth.uid();
  v_page jsonb;
  v_items jsonb;
  v_offset integer:=0;
  v_total integer;
  v_count integer;
  v_expected integer;
  v_read timestamptz;
  v_dismissed timestamptz;
  v_found boolean:=false;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_action<>'list' AND (p_event_id IS NULL OR length(p_event_id) NOT BETWEEN 1 AND 200))
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;

  -- This also validates the confirmed Auth identity or active capability.
  IF p_action='list' THEN
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,p_offset,p_limit);
  ELSE
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,0,100);
  END IF;

  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(
      item.value||jsonb_build_object('isDismissed',d.dismissed_at IS NOT NULL,'dismissedAt',d.dismissed_at)
      ORDER BY item.ordinality),'[]'::jsonb)
      INTO v_items
      FROM jsonb_array_elements(v_page->'items') WITH ORDINALITY item(value,ordinality)
      LEFT JOIN taxpay_guest_private.account_received_payment_popup_dismissal d
        ON d.owner_uid=v_actor AND d.event_id=item.value->>'eventId';
    RETURN v_page||jsonb_build_object('items',v_items);
  END IF;

  -- Verify exact event membership using bounded owner-scoped pages. Failure
  -- or a changed feed aborts without changing either persisted state.
  LOOP
    v_total:=(v_page->>'total')::integer;
    v_count:=jsonb_array_length(v_page->'items');
    IF v_expected IS NULL THEN v_expected:=v_total; END IF;
    IF v_total IS NULL OR v_total<0 OR v_total>10000 OR v_total IS DISTINCT FROM v_expected
       OR (v_page->>'offset')::integer IS DISTINCT FROM v_offset
       OR v_count IS NULL OR v_count>100 OR v_offset+v_count>v_total
    THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(v_page->'items') item(value)
      WHERE item.value->>'eventId'=p_event_id) INTO v_found;
    EXIT WHEN v_found OR v_offset+v_count=v_total;
    IF v_count=0 THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    v_offset:=v_offset+v_count;
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,v_offset,100);
  END LOOP;
  IF NOT v_found THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='dismiss' THEN
    INSERT INTO taxpay_guest_private.account_received_payment_popup_dismissal(owner_uid,event_id)
      VALUES(v_actor,p_event_id) ON CONFLICT (owner_uid,event_id) DO NOTHING;
  ELSIF p_action='mark-read' THEN
    PERFORM public.taxpay_account_received_payment_notices('ack',p_event_id,0,100);
  ELSE
    DELETE FROM taxpay_guest_private.account_received_payment_notice_ack
      WHERE owner_uid=v_actor AND event_id=p_event_id;
  END IF;
  SELECT a.acknowledged_at INTO v_read FROM taxpay_guest_private.account_received_payment_notice_ack a
    WHERE a.owner_uid=v_actor AND a.event_id=p_event_id;
  SELECT d.dismissed_at INTO v_dismissed FROM taxpay_guest_private.account_received_payment_popup_dismissal d
    WHERE d.owner_uid=v_actor AND d.event_id=p_event_id;
  RETURN jsonb_build_object('eventId',p_event_id,
    'isRead',v_read IS NOT NULL,'acknowledgedAt',v_read,
    'isDismissed',v_dismissed IS NOT NULL,'dismissedAt',v_dismissed);
END;
$state$;
REVOKE ALL ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) TO authenticated;

DO $state_init$
BEGIN
  IF to_regclass('taxpay_guest_private.demo_received_payment_popup_dismissal') IS NULL THEN
    CREATE TABLE taxpay_guest_private.demo_received_payment_popup_dismissal (
      demo_id text NOT NULL REFERENCES taxpay_guest_private.demo_profiles(demo_id) ON DELETE CASCADE,
      event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
      dismissed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (demo_id,event_id)
    );
    INSERT INTO taxpay_guest_private.demo_received_payment_popup_dismissal(demo_id,event_id,dismissed_at)
      SELECT demo_id,event_id,acknowledged_at FROM taxpay_guest_private.demo_received_payment_notice_ack;
  END IF;
END;
$state_init$;
ALTER TABLE taxpay_guest_private.demo_received_payment_popup_dismissal ENABLE ROW LEVEL SECURITY;
ALTER TABLE taxpay_guest_private.demo_received_payment_popup_dismissal FORCE ROW LEVEL SECURITY;
REVOKE ALL ON taxpay_guest_private.demo_received_payment_popup_dismissal FROM PUBLIC,anon,authenticated,service_role;

-- The existing authorized feed remains the sole source of eligibility.
-- No caller-supplied recipient identity, TIN, allocation or amount is trusted.
CREATE OR REPLACE FUNCTION public.taxpay_demo_received_notice_state(
  p_capability_hash text, p_action text DEFAULT 'list', p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0, p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $state$
DECLARE
  v_actor text;
  v_page jsonb;
  v_items jsonb;
  v_offset integer:=0;
  v_total integer;
  v_count integer;
  v_expected integer;
  v_read timestamptz;
  v_dismissed timestamptz;
  v_found boolean:=false;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_action<>'list' AND (p_event_id IS NULL OR length(p_event_id) NOT BETWEEN 1 AND 200))
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;

  -- This also validates the confirmed Auth identity or active capability.
  IF p_action='list' THEN
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,p_offset,p_limit);
  ELSE
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,0,100);
  END IF;
  SELECT d.demo_id INTO v_actor FROM taxpay_guest_private.demo_profiles d
    WHERE encode(extensions.digest(convert_to(d.capability_token,'UTF8'),'sha256'),'hex')=p_capability_hash;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(
      item.value||jsonb_build_object('isDismissed',d.dismissed_at IS NOT NULL,'dismissedAt',d.dismissed_at)
      ORDER BY item.ordinality),'[]'::jsonb)
      INTO v_items
      FROM jsonb_array_elements(v_page->'items') WITH ORDINALITY item(value,ordinality)
      LEFT JOIN taxpay_guest_private.demo_received_payment_popup_dismissal d
        ON d.demo_id=v_actor AND d.event_id=item.value->>'eventId';
    RETURN v_page||jsonb_build_object('items',v_items);
  END IF;

  -- Verify exact event membership using bounded owner-scoped pages. Failure
  -- or a changed feed aborts without changing either persisted state.
  LOOP
    v_total:=(v_page->>'total')::integer;
    v_count:=jsonb_array_length(v_page->'items');
    IF v_expected IS NULL THEN v_expected:=v_total; END IF;
    IF v_total IS NULL OR v_total<0 OR v_total>10000 OR v_total IS DISTINCT FROM v_expected
       OR (v_page->>'offset')::integer IS DISTINCT FROM v_offset
       OR v_count IS NULL OR v_count>100 OR v_offset+v_count>v_total
    THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(v_page->'items') item(value)
      WHERE item.value->>'eventId'=p_event_id) INTO v_found;
    EXIT WHEN v_found OR v_offset+v_count=v_total;
    IF v_count=0 THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    v_offset:=v_offset+v_count;
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,v_offset,100);
  END LOOP;
  IF NOT v_found THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='dismiss' THEN
    INSERT INTO taxpay_guest_private.demo_received_payment_popup_dismissal(demo_id,event_id)
      VALUES(v_actor,p_event_id) ON CONFLICT (demo_id,event_id) DO NOTHING;
  ELSIF p_action='mark-read' THEN
    PERFORM public.taxpay_demo_received_payment_notices(p_capability_hash,'ack',p_event_id,0,100);
  ELSE
    DELETE FROM taxpay_guest_private.demo_received_payment_notice_ack
      WHERE demo_id=v_actor AND event_id=p_event_id;
  END IF;
  SELECT a.acknowledged_at INTO v_read FROM taxpay_guest_private.demo_received_payment_notice_ack a
    WHERE a.demo_id=v_actor AND a.event_id=p_event_id;
  SELECT d.dismissed_at INTO v_dismissed FROM taxpay_guest_private.demo_received_payment_popup_dismissal d
    WHERE d.demo_id=v_actor AND d.event_id=p_event_id;
  RETURN jsonb_build_object('eventId',p_event_id,
    'isRead',v_read IS NOT NULL,'acknowledgedAt',v_read,
    'isDismissed',v_dismissed IS NOT NULL,'dismissedAt',v_dismissed);
END;
$state$;
REVOKE ALL ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) TO service_role;

COMMIT;

     OR p_action IS NULL OR p_action NOT IN ('list','unread','ack')
     OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
     OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;
  PERFORM taxpay_guest_private.touch_session(p_capability_hash);
  SELECT demo_id INTO v_demo FROM taxpay_guest_private.demo_profiles
   WHERE encode(extensions.digest(convert_to(capability_token,'UTF8'),'sha256'),'hex')
      =p_capability_hash;
  IF v_demo IS NULL THEN RAISE EXCEPTION 'INVALID_DEMO_PROFILE'; END IF;
  v_number := substring(v_demo from 5)::integer;
  v_tin12 := CASE WHEN v_number BETWEEN 1 AND 9 THEN repeat(v_number::text,12)
    WHEN v_number=10 THEN repeat('0',12)
    ELSE '9090000000'||lpad(v_number::text,2,'0') END;
  v_tin13 := CASE WHEN v_number BETWEEN 1 AND 9 THEN repeat(v_number::text,13)
    WHEN v_number=10 THEN '1010101010101'
    ELSE '90000000000'||lpad(v_number::text,2,'0') END;
  SELECT tin INTO v_registered_tin
    FROM public.taxpay_taxpayer_registration_profiles
    WHERE account_id=v_demo;

  -- Source rows are immutable payments, never inferred from a browser-supplied
  -- TIN. The paying session must belong to its existing demo payer; links
  -- recovered from legacy sessions are accepted only when every row is owned.
  WITH source_rows AS (
    SELECT p.id,p.idempotency_key,p.session_id,p.service_code,p.amount_minor,p.data,p.status,
      coalesce(i.created_at,p.created_at) as created_at
    FROM demo_payment.story_payments p
    LEFT JOIN demo_payment.story_payment_initiations i ON i.id=p.id
    UNION ALL
    SELECT i.id,i.idempotency_key,i.session_id,i.service_code,i.amount_minor,i.data,i.status,i.created_at
    FROM demo_payment.story_payment_initiations i
    WHERE NOT EXISTS (SELECT 1 FROM demo_payment.story_payments p WHERE p.id=i.id)
  ), valid_parents AS (
    SELECT p.* FROM source_rows p
    JOIN taxpay_guest_private.demo_profiles payer
      ON payer.demo_id=p.data->'details'->>'payerId'
    WHERE p.status IN ('SIMULATED_SUCCESS','SIMULATED_INITIATED') AND p.data->>'origin'='TAXPAY_UI'
      AND payer.demo_id IS DISTINCT FROM v_demo
      AND (payer.payment_session_id=p.session_id OR EXISTS (
        SELECT 1 FROM taxpay_guest_private.demo_story_session_links link
        WHERE link.demo_id=payer.demo_id AND link.legacy_session_id=p.session_id
          AND NOT EXISTS (
            SELECT 1 FROM demo_payment.story_payments unverified
            WHERE unverified.session_id=link.legacy_session_id
              AND (unverified.data->>'origin' IS DISTINCT FROM 'TAXPAY_UI'
                OR unverified.data->'details'->>'payerId' IS DISTINCT FROM payer.demo_id)
          )
      ))
    UNION ALL
    -- A completed synthetic walk-in v3/v5 payment is independently eligible only
    -- through its explicit source allocation. Guest claims never confer Auth
    -- identity, verified payer identity, settlement, or access to other data.
    SELECT p.* FROM source_rows p
    WHERE p.status IN ('SIMULATED_SUCCESS','SIMULATED_INITIATED')
      AND p.data->>'origin'='TAXPAY_UI'
      AND p.data->'details'->>'payerId' IS NULL
      AND p.data->'details'->>'payerMode'='OTHER'
      AND p.data->'details'->>'allocationContractVersion' IN ('3','5')
      AND p.data->'details'->>'combinedPayment'='true'
      AND jsonb_typeof(p.data->'details'->'allocations')='array'
      AND char_length(btrim(coalesce(p.data->'details'->>'payerName',''))) BETWEEN 1 AND 200
      AND p.data->'details'->>'payerName'=p.data->'details'->'receiptSnapshot'->>'payerName'
      -- A matching declared guest TIN/name is not an authenticated payer.
      -- Do not suppress a recipient notice based on untrusted guest identity.
      AND NOT EXISTS (
        SELECT 1 FROM taxpay_guest_private.demo_profiles reserved
        WHERE reserved.payment_session_id=p.session_id
      )
      AND NOT EXISTS (
        SELECT 1 FROM taxpay_guest_private.demo_story_session_links reserved
        WHERE reserved.legacy_session_id=p.session_id
      )
  ),
  eligible AS (
    SELECT p.id::text||':allocation:'||a.ordinality::text AS event_id,
      a.value->>'allocationId' AS allocation_id,
      p.id AS payment_id,p.created_at,
      coalesce(nullif(p.data->'details'->>'receiptReference',''),
        p.data->'details'->'receiptSnapshot'->>'challanNo') AS receipt_reference,
      a.value->>'taxpayerTin' AS recipient_tin,
      a.value->>'headId' AS head_id,
      coalesce(a.value->>'serviceCode',p.service_code) AS service_code,
      a.value->>'assessmentYear' AS assessment_year,
      (a.value->>'amountMinor')::bigint AS amount_minor,
      CASE WHEN char_length(btrim(coalesce(p.data->'details'->>'payerName',''))) BETWEEN 1 AND 200
        THEN p.data->'details'->>'payerName' ELSE NULL END AS payer_name,
      p.status AS payment_status
    FROM valid_parents p
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(p.data->'details'->'allocations')='array'
        THEN p.data->'details'->'allocations' ELSE '[]'::jsonb END
    ) WITH ORDINALITY a(value,ordinality)
    WHERE a.value->>'taxpayerTin' IN (v_tin12,v_tin13,v_registered_tin)
      AND (p.data->'details'->>'payerId' IS NOT NULL
           OR length(coalesce(a.value->>'allocationId','')) BETWEEN 1 AND 128)
      AND a.value->>'amountMinor' ~ '^[1-9][0-9]{0,11}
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

-- Independent popup dismissal vs register read state. Never modify payments.
-- Existing ACK rows are a legacy mixed-state history: seed dismissal once to
-- preserve the previous no-repeat behavior. Subsequent read/unread actions
-- cannot create or remove dismissal records.

DO $state_init$
BEGIN
  IF to_regclass('taxpay_guest_private.account_received_payment_popup_dismissal') IS NULL THEN
    CREATE TABLE taxpay_guest_private.account_received_payment_popup_dismissal (
      owner_uid uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
      dismissed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (owner_uid,event_id)
    );
    INSERT INTO taxpay_guest_private.account_received_payment_popup_dismissal(owner_uid,event_id,dismissed_at)
      SELECT owner_uid,event_id,acknowledged_at FROM taxpay_guest_private.account_received_payment_notice_ack;
  END IF;
END;
$state_init$;
ALTER TABLE taxpay_guest_private.account_received_payment_popup_dismissal ENABLE ROW LEVEL SECURITY;
ALTER TABLE taxpay_guest_private.account_received_payment_popup_dismissal FORCE ROW LEVEL SECURITY;
REVOKE ALL ON taxpay_guest_private.account_received_payment_popup_dismissal FROM PUBLIC,anon,authenticated,service_role;

-- The existing authorized feed remains the sole source of eligibility.
-- No caller-supplied recipient identity, TIN, allocation or amount is trusted.
CREATE OR REPLACE FUNCTION public.taxpay_account_received_notice_state(
  p_action text DEFAULT 'list', p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0, p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $state$
DECLARE
  v_actor uuid := auth.uid();
  v_page jsonb;
  v_items jsonb;
  v_offset integer:=0;
  v_total integer;
  v_count integer;
  v_expected integer;
  v_read timestamptz;
  v_dismissed timestamptz;
  v_found boolean:=false;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_action<>'list' AND (p_event_id IS NULL OR length(p_event_id) NOT BETWEEN 1 AND 200))
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;

  -- This also validates the confirmed Auth identity or active capability.
  IF p_action='list' THEN
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,p_offset,p_limit);
  ELSE
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,0,100);
  END IF;

  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(
      item.value||jsonb_build_object('isDismissed',d.dismissed_at IS NOT NULL,'dismissedAt',d.dismissed_at)
      ORDER BY item.ordinality),'[]'::jsonb)
      INTO v_items
      FROM jsonb_array_elements(v_page->'items') WITH ORDINALITY item(value,ordinality)
      LEFT JOIN taxpay_guest_private.account_received_payment_popup_dismissal d
        ON d.owner_uid=v_actor AND d.event_id=item.value->>'eventId';
    RETURN v_page||jsonb_build_object('items',v_items);
  END IF;

  -- Verify exact event membership using bounded owner-scoped pages. Failure
  -- or a changed feed aborts without changing either persisted state.
  LOOP
    v_total:=(v_page->>'total')::integer;
    v_count:=jsonb_array_length(v_page->'items');
    IF v_expected IS NULL THEN v_expected:=v_total; END IF;
    IF v_total IS NULL OR v_total<0 OR v_total>10000 OR v_total IS DISTINCT FROM v_expected
       OR (v_page->>'offset')::integer IS DISTINCT FROM v_offset
       OR v_count IS NULL OR v_count>100 OR v_offset+v_count>v_total
    THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(v_page->'items') item(value)
      WHERE item.value->>'eventId'=p_event_id) INTO v_found;
    EXIT WHEN v_found OR v_offset+v_count=v_total;
    IF v_count=0 THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    v_offset:=v_offset+v_count;
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,v_offset,100);
  END LOOP;
  IF NOT v_found THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='dismiss' THEN
    INSERT INTO taxpay_guest_private.account_received_payment_popup_dismissal(owner_uid,event_id)
      VALUES(v_actor,p_event_id) ON CONFLICT (owner_uid,event_id) DO NOTHING;
  ELSIF p_action='mark-read' THEN
    PERFORM public.taxpay_account_received_payment_notices('ack',p_event_id,0,100);
  ELSE
    DELETE FROM taxpay_guest_private.account_received_payment_notice_ack
      WHERE owner_uid=v_actor AND event_id=p_event_id;
  END IF;
  SELECT a.acknowledged_at INTO v_read FROM taxpay_guest_private.account_received_payment_notice_ack a
    WHERE a.owner_uid=v_actor AND a.event_id=p_event_id;
  SELECT d.dismissed_at INTO v_dismissed FROM taxpay_guest_private.account_received_payment_popup_dismissal d
    WHERE d.owner_uid=v_actor AND d.event_id=p_event_id;
  RETURN jsonb_build_object('eventId',p_event_id,
    'isRead',v_read IS NOT NULL,'acknowledgedAt',v_read,
    'isDismissed',v_dismissed IS NOT NULL,'dismissedAt',v_dismissed);
END;
$state$;
REVOKE ALL ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) TO authenticated;

DO $state_init$
BEGIN
  IF to_regclass('taxpay_guest_private.demo_received_payment_popup_dismissal') IS NULL THEN
    CREATE TABLE taxpay_guest_private.demo_received_payment_popup_dismissal (
      demo_id text NOT NULL REFERENCES taxpay_guest_private.demo_profiles(demo_id) ON DELETE CASCADE,
      event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
      dismissed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (demo_id,event_id)
    );
    INSERT INTO taxpay_guest_private.demo_received_payment_popup_dismissal(demo_id,event_id,dismissed_at)
      SELECT demo_id,event_id,acknowledged_at FROM taxpay_guest_private.demo_received_payment_notice_ack;
  END IF;
END;
$state_init$;
ALTER TABLE taxpay_guest_private.demo_received_payment_popup_dismissal ENABLE ROW LEVEL SECURITY;
ALTER TABLE taxpay_guest_private.demo_received_payment_popup_dismissal FORCE ROW LEVEL SECURITY;
REVOKE ALL ON taxpay_guest_private.demo_received_payment_popup_dismissal FROM PUBLIC,anon,authenticated,service_role;

-- The existing authorized feed remains the sole source of eligibility.
-- No caller-supplied recipient identity, TIN, allocation or amount is trusted.
CREATE OR REPLACE FUNCTION public.taxpay_demo_received_notice_state(
  p_capability_hash text, p_action text DEFAULT 'list', p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0, p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $state$
DECLARE
  v_actor text;
  v_page jsonb;
  v_items jsonb;
  v_offset integer:=0;
  v_total integer;
  v_count integer;
  v_expected integer;
  v_read timestamptz;
  v_dismissed timestamptz;
  v_found boolean:=false;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_action<>'list' AND (p_event_id IS NULL OR length(p_event_id) NOT BETWEEN 1 AND 200))
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;

  -- This also validates the confirmed Auth identity or active capability.
  IF p_action='list' THEN
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,p_offset,p_limit);
  ELSE
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,0,100);
  END IF;
  SELECT d.demo_id INTO v_actor FROM taxpay_guest_private.demo_profiles d
    WHERE encode(extensions.digest(convert_to(d.capability_token,'UTF8'),'sha256'),'hex')=p_capability_hash;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(
      item.value||jsonb_build_object('isDismissed',d.dismissed_at IS NOT NULL,'dismissedAt',d.dismissed_at)
      ORDER BY item.ordinality),'[]'::jsonb)
      INTO v_items
      FROM jsonb_array_elements(v_page->'items') WITH ORDINALITY item(value,ordinality)
      LEFT JOIN taxpay_guest_private.demo_received_payment_popup_dismissal d
        ON d.demo_id=v_actor AND d.event_id=item.value->>'eventId';
    RETURN v_page||jsonb_build_object('items',v_items);
  END IF;

  -- Verify exact event membership using bounded owner-scoped pages. Failure
  -- or a changed feed aborts without changing either persisted state.
  LOOP
    v_total:=(v_page->>'total')::integer;
    v_count:=jsonb_array_length(v_page->'items');
    IF v_expected IS NULL THEN v_expected:=v_total; END IF;
    IF v_total IS NULL OR v_total<0 OR v_total>10000 OR v_total IS DISTINCT FROM v_expected
       OR (v_page->>'offset')::integer IS DISTINCT FROM v_offset
       OR v_count IS NULL OR v_count>100 OR v_offset+v_count>v_total
    THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(v_page->'items') item(value)
      WHERE item.value->>'eventId'=p_event_id) INTO v_found;
    EXIT WHEN v_found OR v_offset+v_count=v_total;
    IF v_count=0 THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    v_offset:=v_offset+v_count;
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,v_offset,100);
  END LOOP;
  IF NOT v_found THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='dismiss' THEN
    INSERT INTO taxpay_guest_private.demo_received_payment_popup_dismissal(demo_id,event_id)
      VALUES(v_actor,p_event_id) ON CONFLICT (demo_id,event_id) DO NOTHING;
  ELSIF p_action='mark-read' THEN
    PERFORM public.taxpay_demo_received_payment_notices(p_capability_hash,'ack',p_event_id,0,100);
  ELSE
    DELETE FROM taxpay_guest_private.demo_received_payment_notice_ack
      WHERE demo_id=v_actor AND event_id=p_event_id;
  END IF;
  SELECT a.acknowledged_at INTO v_read FROM taxpay_guest_private.demo_received_payment_notice_ack a
    WHERE a.demo_id=v_actor AND a.event_id=p_event_id;
  SELECT d.dismissed_at INTO v_dismissed FROM taxpay_guest_private.demo_received_payment_popup_dismissal d
    WHERE d.demo_id=v_actor AND d.event_id=p_event_id;
  RETURN jsonb_build_object('eventId',p_event_id,
    'isRead',v_read IS NOT NULL,'acknowledgedAt',v_read,
    'isDismissed',v_dismissed IS NOT NULL,'dismissedAt',v_dismissed);
END;
$state$;
REVOKE ALL ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) TO service_role;

COMMIT;

      AND coalesce(a.value->>'assessmentYear','')<>''
    UNION ALL
    SELECT p.id::text||':legacy:'||l.ordinality::text AS event_id,
      NULL::text AS allocation_id,p.id,p.created_at,
      coalesce(nullif(p.data->'details'->>'receiptReference',''),
        p.data->'details'->'receiptSnapshot'->>'challanNo'),
      NULL::text AS recipient_tin,l.value->>'headId',
      p.service_code,l.value->>'assessmentYear',
      (l.value->>'amountMinor')::bigint AS amount_minor,
      CASE WHEN char_length(btrim(coalesce(p.data->'details'->>'payerName',''))) BETWEEN 1 AND 200
        THEN p.data->'details'->>'payerName' ELSE NULL END,
      p.status
    FROM valid_parents p
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(p.data->'details'->'lines')='array'
        THEN p.data->'details'->'lines' ELSE '[]'::jsonb END
    ) WITH ORDINALITY l(value,ordinality)
    WHERE jsonb_typeof(p.data->'details'->'allocations') IS DISTINCT FROM 'array'
      AND l.value->>'beneficiary'=v_demo
      AND l.value->>'amountMinor' ~ '^[1-9][0-9]{0,11}
  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'eventId',e.event_id,'paymentId',e.payment_id,
      'allocationId',e.allocation_id,'receiptReference',e.receipt_reference,
      'recipientTin',e.recipient_tin,'headId',e.head_id,
      'serviceCode',e.service_code,'assessmentYear',e.assessment_year,
      'amountMinor',e.amount_minor,'createdAt',e.created_at,
      'payerName',e.payer_name,'paymentStatus',e.payment_status)
    ORDER BY e.created_at,e.payment_id,e.event_id
  ),'[]'::jsonb) INTO v_events FROM eligible e;

  IF p_action='ack' THEN
    IF p_event_id IS NULL OR length(p_event_id)>200 OR NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_events) AS event(value)
      WHERE event.value->>'eventId'=p_event_id
    ) THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND'; END IF;
    INSERT INTO taxpay_guest_private.demo_received_payment_notice_ack
      (demo_id,event_id) VALUES (v_demo,p_event_id)
      ON CONFLICT (demo_id,event_id) DO NOTHING;
    SELECT acknowledged_at INTO v_ack_at
      FROM taxpay_guest_private.demo_received_payment_notice_ack
      WHERE demo_id=v_demo AND event_id=p_event_id;
    RETURN jsonb_build_object(
      'eventId',p_event_id,'isRead',true,'acknowledgedAt',v_ack_at
    );
  END IF;
  SELECT count(*) INTO v_count FROM jsonb_array_elements(v_events) AS event(value)
   LEFT JOIN taxpay_guest_private.demo_received_payment_notice_ack ack
    ON ack.demo_id=v_demo AND ack.event_id=event.value->>'eventId'
   WHERE p_action='list' OR ack.event_id IS NULL;
  SELECT coalesce(jsonb_agg(p.item ORDER BY p.ordinal),'[]'::jsonb)
    INTO v_list FROM (
    SELECT event.value ||
      jsonb_build_object('isRead',ack.acknowledged_at IS NOT NULL,
        'acknowledgedAt',ack.acknowledged_at) AS item,event.ordinality AS ordinal
    FROM jsonb_array_elements(v_events) WITH ORDINALITY AS event(value,ordinality)
    LEFT JOIN taxpay_guest_private.demo_received_payment_notice_ack ack
      ON ack.demo_id=v_demo AND ack.event_id=event.value->>'eventId'
    WHERE p_action='list' OR ack.event_id IS NULL
    ORDER BY event.ordinality
    OFFSET p_offset LIMIT p_limit
  ) p;
  RETURN jsonb_build_object('items',v_list,'total',v_count,
    'hasMore',v_count>p_offset+p_limit,'offset',p_offset,'limit',p_limit);
END;
$notices$;

REVOKE ALL ON FUNCTION public.taxpay_demo_received_payment_notices(
  text,text,text,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.taxpay_demo_received_payment_notices(
  text,text,text,integer,integer) TO service_role;
    UNION ALL
    -- Registered facilitated single-head Return and Gift payments use the
    -- literal saved-TIN line, not a synthetic allocation or the donee.
    -- Existing valid_parents preserves the payer-session ownership guard.
    SELECT p.id::text||':legacy:1',NULL::text,p.id,p.created_at,
      p.data->'details'->>'receiptReference',
      p.data->'details'->>'taxpayerTin',
      p.data#>>'{details,receiptSnapshot,items,0,headId}',
      p.service_code,p.data->'details'->>'assessmentYear',p.amount_minor,
      CASE WHEN char_length(btrim(coalesce(p.data->'details'->>'payerName',''))) BETWEEN 1 AND 200
        THEN p.data->'details'->>'payerName' ELSE NULL END,p.status
    FROM valid_parents p
    WHERE p.service_code IN ('TAX_WITH_RETURN','GIFT_TAX')
      AND p.data->'details'->>'payerId' IS NOT NULL
      AND p.data->'details'->>'payerMode'='OTHER'
      AND p.data->'details'->>'taxpayerTin' IN (v_tin12,v_tin13,v_registered_tin)
      AND NOT EXISTS (
        SELECT 1 FROM public.taxpay_taxpayer_registration_profiles conflicting
        WHERE conflicting.tin=p.data->'details'->>'taxpayerTin'
          AND conflicting.account_id<>v_demo
      )
      -- The persisted source payload and one-line receipt must reconcile
      -- exactly. Never derive entitlement from a name or a passenger.
      AND taxpay_guest_private.is_saved_tax_recipient_line(p.service_code,p.amount_minor,p.data)
  )
  SELECT coalesce(jsonb_agg(
    jsonb_build_object(
      'eventId',e.event_id,'paymentId',e.payment_id,
      'allocationId',e.allocation_id,'receiptReference',e.receipt_reference,
      'recipientTin',e.recipient_tin,'headId',e.head_id,
      'serviceCode',e.service_code,'assessmentYear',e.assessment_year,
      'amountMinor',e.amount_minor,'createdAt',e.created_at,
      'payerName',e.payer_name,'paymentStatus',e.payment_status)
    ORDER BY e.created_at,e.payment_id,e.event_id
  ),'[]'::jsonb) INTO v_events FROM eligible e;

  IF p_action='ack' THEN
    IF p_event_id IS NULL OR length(p_event_id)>200 OR NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_events) AS event(value)
      WHERE event.value->>'eventId'=p_event_id
    ) THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND'; END IF;
    INSERT INTO taxpay_guest_private.demo_received_payment_notice_ack
      (demo_id,event_id) VALUES (v_demo,p_event_id)
      ON CONFLICT (demo_id,event_id) DO NOTHING;
    SELECT acknowledged_at INTO v_ack_at
      FROM taxpay_guest_private.demo_received_payment_notice_ack
      WHERE demo_id=v_demo AND event_id=p_event_id;
    RETURN jsonb_build_object(
      'eventId',p_event_id,'isRead',true,'acknowledgedAt',v_ack_at
    );
  END IF;
  SELECT count(*) INTO v_count FROM jsonb_array_elements(v_events) AS event(value)
   LEFT JOIN taxpay_guest_private.demo_received_payment_notice_ack ack
    ON ack.demo_id=v_demo AND ack.event_id=event.value->>'eventId'
   WHERE p_action='list' OR ack.event_id IS NULL;
  SELECT coalesce(jsonb_agg(p.item ORDER BY p.ordinal),'[]'::jsonb)
    INTO v_list FROM (
    SELECT event.value ||
      jsonb_build_object('isRead',ack.acknowledged_at IS NOT NULL,
        'acknowledgedAt',ack.acknowledged_at) AS item,event.ordinality AS ordinal
    FROM jsonb_array_elements(v_events) WITH ORDINALITY AS event(value,ordinality)
    LEFT JOIN taxpay_guest_private.demo_received_payment_notice_ack ack
      ON ack.demo_id=v_demo AND ack.event_id=event.value->>'eventId'
    WHERE p_action='list' OR ack.event_id IS NULL
    ORDER BY event.ordinality
    OFFSET p_offset LIMIT p_limit
  ) p;
  RETURN jsonb_build_object('items',v_list,'total',v_count,
    'hasMore',v_count>p_offset+p_limit,'offset',p_offset,'limit',p_limit);
END;
$notices$;

REVOKE ALL ON FUNCTION public.taxpay_demo_received_payment_notices(
  text,text,text,integer,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.taxpay_demo_received_payment_notices(
  text,text,text,integer,integer) TO service_role;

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

-- Independent popup dismissal vs register read state. Never modify payments.
-- Existing ACK rows are a legacy mixed-state history: seed dismissal once to
-- preserve the previous no-repeat behavior. Subsequent read/unread actions
-- cannot create or remove dismissal records.

DO $state_init$
BEGIN
  IF to_regclass('taxpay_guest_private.account_received_payment_popup_dismissal') IS NULL THEN
    CREATE TABLE taxpay_guest_private.account_received_payment_popup_dismissal (
      owner_uid uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
      event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
      dismissed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (owner_uid,event_id)
    );
    INSERT INTO taxpay_guest_private.account_received_payment_popup_dismissal(owner_uid,event_id,dismissed_at)
      SELECT owner_uid,event_id,acknowledged_at FROM taxpay_guest_private.account_received_payment_notice_ack;
  END IF;
END;
$state_init$;
ALTER TABLE taxpay_guest_private.account_received_payment_popup_dismissal ENABLE ROW LEVEL SECURITY;
ALTER TABLE taxpay_guest_private.account_received_payment_popup_dismissal FORCE ROW LEVEL SECURITY;
REVOKE ALL ON taxpay_guest_private.account_received_payment_popup_dismissal FROM PUBLIC,anon,authenticated,service_role;

-- The existing authorized feed remains the sole source of eligibility.
-- No caller-supplied recipient identity, TIN, allocation or amount is trusted.
CREATE OR REPLACE FUNCTION public.taxpay_account_received_notice_state(
  p_action text DEFAULT 'list', p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0, p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $state$
DECLARE
  v_actor uuid := auth.uid();
  v_page jsonb;
  v_items jsonb;
  v_offset integer:=0;
  v_total integer;
  v_count integer;
  v_expected integer;
  v_read timestamptz;
  v_dismissed timestamptz;
  v_found boolean:=false;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_action<>'list' AND (p_event_id IS NULL OR length(p_event_id) NOT BETWEEN 1 AND 200))
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;

  -- This also validates the confirmed Auth identity or active capability.
  IF p_action='list' THEN
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,p_offset,p_limit);
  ELSE
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,0,100);
  END IF;

  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(
      item.value||jsonb_build_object('isDismissed',d.dismissed_at IS NOT NULL,'dismissedAt',d.dismissed_at)
      ORDER BY item.ordinality),'[]'::jsonb)
      INTO v_items
      FROM jsonb_array_elements(v_page->'items') WITH ORDINALITY item(value,ordinality)
      LEFT JOIN taxpay_guest_private.account_received_payment_popup_dismissal d
        ON d.owner_uid=v_actor AND d.event_id=item.value->>'eventId';
    RETURN v_page||jsonb_build_object('items',v_items);
  END IF;

  -- Verify exact event membership using bounded owner-scoped pages. Failure
  -- or a changed feed aborts without changing either persisted state.
  LOOP
    v_total:=(v_page->>'total')::integer;
    v_count:=jsonb_array_length(v_page->'items');
    IF v_expected IS NULL THEN v_expected:=v_total; END IF;
    IF v_total IS NULL OR v_total<0 OR v_total>10000 OR v_total IS DISTINCT FROM v_expected
       OR (v_page->>'offset')::integer IS DISTINCT FROM v_offset
       OR v_count IS NULL OR v_count>100 OR v_offset+v_count>v_total
    THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(v_page->'items') item(value)
      WHERE item.value->>'eventId'=p_event_id) INTO v_found;
    EXIT WHEN v_found OR v_offset+v_count=v_total;
    IF v_count=0 THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    v_offset:=v_offset+v_count;
    v_page:=public.taxpay_account_received_payment_notices('list',NULL,v_offset,100);
  END LOOP;
  IF NOT v_found THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='dismiss' THEN
    INSERT INTO taxpay_guest_private.account_received_payment_popup_dismissal(owner_uid,event_id)
      VALUES(v_actor,p_event_id) ON CONFLICT (owner_uid,event_id) DO NOTHING;
  ELSIF p_action='mark-read' THEN
    PERFORM public.taxpay_account_received_payment_notices('ack',p_event_id,0,100);
  ELSE
    DELETE FROM taxpay_guest_private.account_received_payment_notice_ack
      WHERE owner_uid=v_actor AND event_id=p_event_id;
  END IF;
  SELECT a.acknowledged_at INTO v_read FROM taxpay_guest_private.account_received_payment_notice_ack a
    WHERE a.owner_uid=v_actor AND a.event_id=p_event_id;
  SELECT d.dismissed_at INTO v_dismissed FROM taxpay_guest_private.account_received_payment_popup_dismissal d
    WHERE d.owner_uid=v_actor AND d.event_id=p_event_id;
  RETURN jsonb_build_object('eventId',p_event_id,
    'isRead',v_read IS NOT NULL,'acknowledgedAt',v_read,
    'isDismissed',v_dismissed IS NOT NULL,'dismissedAt',v_dismissed);
END;
$state$;
REVOKE ALL ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_account_received_notice_state(text,text,integer,integer) TO authenticated;

DO $state_init$
BEGIN
  IF to_regclass('taxpay_guest_private.demo_received_payment_popup_dismissal') IS NULL THEN
    CREATE TABLE taxpay_guest_private.demo_received_payment_popup_dismissal (
      demo_id text NOT NULL REFERENCES taxpay_guest_private.demo_profiles(demo_id) ON DELETE CASCADE,
      event_id text NOT NULL CHECK (length(event_id) BETWEEN 1 AND 200),
      dismissed_at timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (demo_id,event_id)
    );
    INSERT INTO taxpay_guest_private.demo_received_payment_popup_dismissal(demo_id,event_id,dismissed_at)
      SELECT demo_id,event_id,acknowledged_at FROM taxpay_guest_private.demo_received_payment_notice_ack;
  END IF;
END;
$state_init$;
ALTER TABLE taxpay_guest_private.demo_received_payment_popup_dismissal ENABLE ROW LEVEL SECURITY;
ALTER TABLE taxpay_guest_private.demo_received_payment_popup_dismissal FORCE ROW LEVEL SECURITY;
REVOKE ALL ON taxpay_guest_private.demo_received_payment_popup_dismissal FROM PUBLIC,anon,authenticated,service_role;

-- The existing authorized feed remains the sole source of eligibility.
-- No caller-supplied recipient identity, TIN, allocation or amount is trusted.
CREATE OR REPLACE FUNCTION public.taxpay_demo_received_notice_state(
  p_capability_hash text, p_action text DEFAULT 'list', p_event_id text DEFAULT NULL,
  p_offset integer DEFAULT 0, p_limit integer DEFAULT 100
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=''
AS $state$
DECLARE
  v_actor text;
  v_page jsonb;
  v_items jsonb;
  v_offset integer:=0;
  v_total integer;
  v_count integer;
  v_expected integer;
  v_read timestamptz;
  v_dismissed timestamptz;
  v_found boolean:=false;
BEGIN
  IF p_action IS NULL OR p_action NOT IN ('list','dismiss','mark-read','mark-unread')
    OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
    OR p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 100
    OR (p_action<>'list' AND (p_event_id IS NULL OR length(p_event_id) NOT BETWEEN 1 AND 200))
  THEN RAISE EXCEPTION 'INVALID_NOTICE_REQUEST'; END IF;

  -- This also validates the confirmed Auth identity or active capability.
  IF p_action='list' THEN
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,p_offset,p_limit);
  ELSE
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,0,100);
  END IF;
  SELECT d.demo_id INTO v_actor FROM taxpay_guest_private.demo_profiles d
    WHERE encode(extensions.digest(convert_to(d.capability_token,'UTF8'),'sha256'),'hex')=p_capability_hash;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;
  IF v_actor IS NULL THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='list' THEN
    SELECT coalesce(jsonb_agg(
      item.value||jsonb_build_object('isDismissed',d.dismissed_at IS NOT NULL,'dismissedAt',d.dismissed_at)
      ORDER BY item.ordinality),'[]'::jsonb)
      INTO v_items
      FROM jsonb_array_elements(v_page->'items') WITH ORDINALITY item(value,ordinality)
      LEFT JOIN taxpay_guest_private.demo_received_payment_popup_dismissal d
        ON d.demo_id=v_actor AND d.event_id=item.value->>'eventId';
    RETURN v_page||jsonb_build_object('items',v_items);
  END IF;

  -- Verify exact event membership using bounded owner-scoped pages. Failure
  -- or a changed feed aborts without changing either persisted state.
  LOOP
    v_total:=(v_page->>'total')::integer;
    v_count:=jsonb_array_length(v_page->'items');
    IF v_expected IS NULL THEN v_expected:=v_total; END IF;
    IF v_total IS NULL OR v_total<0 OR v_total>10000 OR v_total IS DISTINCT FROM v_expected
       OR (v_page->>'offset')::integer IS DISTINCT FROM v_offset
       OR v_count IS NULL OR v_count>100 OR v_offset+v_count>v_total
    THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    SELECT EXISTS (SELECT 1 FROM jsonb_array_elements(v_page->'items') item(value)
      WHERE item.value->>'eventId'=p_event_id) INTO v_found;
    EXIT WHEN v_found OR v_offset+v_count=v_total;
    IF v_count=0 THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SCOPE_CHANGED'; END IF;
    v_offset:=v_offset+v_count;
    v_page:=public.taxpay_demo_received_payment_notices(p_capability_hash,'list',NULL,v_offset,100);
  END LOOP;
  IF NOT v_found THEN RAISE EXCEPTION 'NOTICE_NOT_FOUND' USING ERRCODE='42501'; END IF;

  IF p_action='dismiss' THEN
    INSERT INTO taxpay_guest_private.demo_received_payment_popup_dismissal(demo_id,event_id)
      VALUES(v_actor,p_event_id) ON CONFLICT (demo_id,event_id) DO NOTHING;
  ELSIF p_action='mark-read' THEN
    PERFORM public.taxpay_demo_received_payment_notices(p_capability_hash,'ack',p_event_id,0,100);
  ELSE
    DELETE FROM taxpay_guest_private.demo_received_payment_notice_ack
      WHERE demo_id=v_actor AND event_id=p_event_id;
  END IF;
  SELECT a.acknowledged_at INTO v_read FROM taxpay_guest_private.demo_received_payment_notice_ack a
    WHERE a.demo_id=v_actor AND a.event_id=p_event_id;
  SELECT d.dismissed_at INTO v_dismissed FROM taxpay_guest_private.demo_received_payment_popup_dismissal d
    WHERE d.demo_id=v_actor AND d.event_id=p_event_id;
  RETURN jsonb_build_object('eventId',p_event_id,
    'isRead',v_read IS NOT NULL,'acknowledgedAt',v_read,
    'isDismissed',v_dismissed IS NOT NULL,'dismissedAt',v_dismissed);
END;
$state$;
REVOKE ALL ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.taxpay_demo_received_notice_state(text,text,text,integer,integer) TO service_role;

COMMIT;
