-- Disposable original Taxpayer SQL recipient allocation/read-state contract.
-- All synthetic payments and read receipts disappear after ROLLBACK.
BEGIN;
DO $demo_recipient_notice$
DECLARE
  payer jsonb; recipient2 jsonb; recipient3 jsonb;
  payer_hash text; recipient2_hash text; recipient3_hash text;
  session_id uuid; list_id uuid; payment_key uuid:=gen_random_uuid();
  lines jsonb; allocations jsonb; snapshot jsonb; payload jsonb;
  payment jsonb; replay jsonb; notice2 jsonb; notice3 jsonb;
  event2 text; event3 text; ack jsonb;
  payment_id uuid; before_data jsonb; certificate2 jsonb; certificate3 jsonb;
  before_outbox bigint; before_payment_count bigint;
  before_story_notices bigint; denied boolean;
  g04_key uuid; g04_id uuid; g04_payload jsonb; g04_line jsonb; g04_alloc jsonb; g04_item jsonb;
  g04_group jsonb; g04_selected jsonb; g04_other jsonb; g04_before jsonb; g04_event text; g04_event_other text;
  g04_case jsonb; g04_command jsonb; g04_corrected jsonb; g04_readback jsonb; g04_msg uuid; g04_credit_count bigint;
  g04_typed jsonb; g04_typed_id uuid; g04_claimed jsonb; g04_typed_before jsonb;
  invalid_case text; bad_payload jsonb; v_bad_key uuid;
BEGIN
  IF has_function_privilege('anon',
       'public.taxpay_demo_received_payment_notices(text,text,text,integer,integer)','EXECUTE')
    OR has_function_privilege('authenticated',
       'public.taxpay_demo_received_payment_notices(text,text,text,integer,integer)','EXECUTE')
    OR NOT has_function_privilege('service_role',
       'public.taxpay_demo_received_payment_notices(text,text,text,integer,integer)','EXECUTE')
    OR has_table_privilege('anon',
       'taxpay_guest_private.demo_received_payment_notice_ack','SELECT')
  THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_DIRECT_ACCESS'; END IF;

  payer:=public.taxpay_demo_profile_login('user1','user1');
  recipient2:=public.taxpay_demo_profile_login('user2','user2');
  recipient3:=public.taxpay_demo_profile_login('user3','user3');
  payer_hash:=encode(extensions.digest(convert_to(payer->>'capability','UTF8'),'sha256'),'hex');
  recipient2_hash:=encode(extensions.digest(convert_to(recipient2->>'capability','UTF8'),'sha256'),'hex');
  recipient3_hash:=encode(extensions.digest(convert_to(recipient3->>'capability','UTF8'),'sha256'),'hex');
  session_id:=(payer->>'paymentSessionId')::uuid;
  list_id:=(public.taxpay_guest_beneficiary_create_list(payer_hash,'Recipient notice WS3')->>'id')::uuid;
  IF public.taxpay_guest_beneficiary_add(payer_hash,list_id,
    '[{"tin":"222222222222","display_name":"WS3 recipient 2","tag":"clients"},
      {"tin":"333333333333","display_name":"WS3 recipient 3","tag":"clients"}]'::jsonb)<>2
  THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_SAVED_PEOPLE_FAILED'; END IF;
  lines:=jsonb_build_array(
    jsonb_build_object('headId',121,'economicCode','64','headNameEn','Advance Tax',
      'totalAmount',15,'taxAmount',15,'penaltyAmount',0,'surchargeAmount',0,'interestAmount',0),
    jsonb_build_object('headId',145,'economicCode','135','headNameEn','Tax on notice of demand',
      'totalAmount',35,'taxAmount',35,'penaltyAmount',0,'surchargeAmount',0,'interestAmount',0));
  allocations:=jsonb_build_array(
    jsonb_build_object('allocationId','ws3-recipient-2','taxpayerTin','222222222222',
      'taxpayerName','WS3 recipient 2','headId',121,'assessmentYear','2026-27',
      'amountMinor',1500,'serviceCode','ADVANCE_TAX','isWithholding',false),
    jsonb_build_object('allocationId','ws3-recipient-3','taxpayerTin','333333333333',
      'taxpayerName','WS3 recipient 3','headId',145,'assessmentYear','2025-26',
      'amountMinor',3500,'serviceCode','ASSESSED_DEMAND','isWithholding',false));
  snapshot:=jsonb_build_object('paymentCategory','OTHER_TAX_PAYMENT','totalAmount',50,
    'challanNo','SIM-'||payment_key::text,'items',lines,
    'allocationItems',jsonb_build_array(
      jsonb_build_object('allocationId','ws3-recipient-2','taxpayerTin','222222222222',
        'assessmentYear','2026-27','amountMinor',1500,'paymentServiceEn','Advance Tax','economicCode','64'),
      jsonb_build_object('allocationId','ws3-recipient-3','taxpayerTin','333333333333',
        'assessmentYear','2025-26','amountMinor',3500,
        'paymentServiceEn','Tax on notice of demand','economicCode','135')),
    'isSimulatedDemo',true);
  payload:=jsonb_build_object(
    'origin','TAXPAY_UI','idempotencyKey',payment_key,
    'sessionId',session_id,'service','OTHER_TAX_PAYMENT','amountMinor',5000,
    'details',jsonb_build_object(
      'payerId','user1','payerName','WS3 disposable payer','payerMode','OTHER',
      'combinedPayment',true,'allocationContractVersion',3,'allocationCount',2,'taxpayerCount',2,
      'receiptReference','SIM-'||payment_key::text,
      'challanRemarks',E'বাংলা মন্তব্য: করের বিস্তারিত তথ্য\nThis comment is longer than twenty characters.',
      'totalAmount',50,'assessmentYear','2026-27, 2025-26','taxpayerTin','',
      'lines',lines,'receiptLines',lines,'allocations',allocations,
      'receiptSnapshot',snapshot));
  payment:=public.taxpay_demo_story1_submit(payer_hash,payload);
  payment_id:=(payment->>'id')::uuid;
  replay:=public.taxpay_demo_story1_submit(payer_hash,payload);
  IF payment->>'replayed' IS DISTINCT FROM 'false'
    OR replay->>'id' IS DISTINCT FROM payment_id::text
    OR replay->>'replayed' IS DISTINCT FROM 'true'
  THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_PAYMENT_SOURCE_RETRY_FAILED'; END IF;

  -- Snapshot original rows first; each attempted malformed payment must leave
  -- the source payment, notification and relay outbox counts unchanged.
  SELECT count(*) INTO before_payment_count FROM demo_payment.story_payments;
  SELECT count(*) INTO before_story_notices FROM demo_payment.story_notifications;
  SELECT count(*) INTO before_outbox FROM demo_payment.mirror_outbox;

  -- A malformed new v3 combined payment is rejected at the original source,
  -- before any immutable payment, notification or mirror outbox is created.
  FOR invalid_case IN SELECT unnest(ARRAY[
    'MISSING_ALLOCATION_ID','DUPLICATE_ALLOCATION_ID',
    'ALLOCATION_AMOUNT_DRIFT','MISSING_LINE_SERVICE','PARENT_TOTAL_DRIFT'
  ]) LOOP
    v_bad_key := pg_catalog.gen_random_uuid();
    bad_payload := pg_catalog.jsonb_set(payload,'{idempotencyKey}',
      pg_catalog.to_jsonb(v_bad_key::text));
    IF invalid_case='MISSING_ALLOCATION_ID' THEN
      bad_payload := pg_catalog.jsonb_set(bad_payload,
        '{details,allocations,0,allocationId}','null'::jsonb);
    ELSIF invalid_case='DUPLICATE_ALLOCATION_ID' THEN
      bad_payload := pg_catalog.jsonb_set(bad_payload,
        '{details,allocations,1,allocationId}',
        pg_catalog.to_jsonb('ws3-recipient-2'::text));
    ELSIF invalid_case='ALLOCATION_AMOUNT_DRIFT' THEN
      bad_payload := pg_catalog.jsonb_set(bad_payload,
        '{details,allocations,1,amountMinor}','3400'::jsonb);
    ELSIF invalid_case='MISSING_LINE_SERVICE' THEN
      bad_payload := pg_catalog.jsonb_set(bad_payload,
        '{details,allocations,0,serviceCode}','null'::jsonb);
    ELSE
      bad_payload := pg_catalog.jsonb_set(bad_payload,
        '{amountMinor}','4900'::jsonb);
    END IF;
    -- The existing public submit validator may reject first. Preserve it;
    -- assert its denial separately from the new database trigger.
    BEGIN
      PERFORM public.taxpay_demo_story1_submit(payer_hash,bad_payload);
      RAISE EXCEPTION 'INVALID_V3_RPC_ACCEPTED_%',invalid_case;
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM NOT IN ('INVALID_COMBINED_PAYMENT','INVALID_V3_ALLOCATION')
      THEN RAISE; END IF;
    END;
    -- Privileged direct write only inside this disposable ROLLBACK fixture:
    -- prove that bypassing the public RPC still cannot insert a malformed v3
    -- parent, and therefore cannot create a source notice or mirror outbox.
    BEGIN
      INSERT INTO demo_payment.story_payments(
        idempotency_key,session_id,service_code,amount_minor,data,status
      ) VALUES(
        v_bad_key,session_id,'OTHER_TAX_PAYMENT',
        (bad_payload->>'amountMinor')::bigint,bad_payload,'SIMULATED_SUCCESS'
      );
      RAISE EXCEPTION 'INVALID_V3_DIRECT_INSERT_ACCEPTED_%',invalid_case;
    EXCEPTION WHEN OTHERS THEN
      IF SQLERRM IS DISTINCT FROM 'INVALID_V3_ALLOCATION' THEN RAISE; END IF;
    END;
    IF EXISTS(SELECT 1 FROM demo_payment.story_payments
              WHERE idempotency_key=v_bad_key)
       OR (SELECT count(*) FROM demo_payment.story_payments)<>before_payment_count
       OR (SELECT count(*) FROM demo_payment.story_notifications)<>before_story_notices
       OR (SELECT count(*) FROM demo_payment.mirror_outbox)<>before_outbox
    THEN RAISE EXCEPTION 'REJECTED_V3_SOURCE_PERSISTED_%',invalid_case; END IF;
  END LOOP;

  SELECT data INTO before_data FROM demo_payment.story_payments WHERE id=payment_id;
  SELECT count(*) INTO before_payment_count FROM demo_payment.story_payments;
  SELECT count(*) INTO before_story_notices FROM demo_payment.story_notifications;
  SELECT count(*) INTO before_outbox FROM demo_payment.mirror_outbox;

  notice2:=public.taxpay_demo_received_payment_notices(recipient2_hash,'unread');
  notice3:=public.taxpay_demo_received_payment_notices(recipient3_hash,'unread');
  IF jsonb_array_length(notice2->'items')<>1
    OR jsonb_array_length(notice3->'items')<>1
  THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_ISOLATED_COUNTS_FAILED'; END IF;
  event2:=notice2->'items'->0->>'eventId';
  event3:=notice3->'items'->0->>'eventId';
  IF event2=event3
     OR notice2->'items'->0->>'allocationId' IS DISTINCT FROM 'ws3-recipient-2'
     OR notice3->'items'->0->>'allocationId' IS DISTINCT FROM 'ws3-recipient-3'
     OR notice2->'items'->0->>'amountMinor' IS DISTINCT FROM '1500'
     OR notice3->'items'->0->>'amountMinor' IS DISTINCT FROM '3500'
     OR notice2->'items'->0->>'assessmentYear' IS DISTINCT FROM '2026-27'
     OR notice3->'items'->0->>'assessmentYear' IS DISTINCT FROM '2025-26'
     OR notice2->'items'->0->>'recipientTin' IS DISTINCT FROM '222222222222'
     OR notice3->'items'->0->>'recipientTin' IS DISTINCT FROM '333333333333'
     OR notice2->'items'->0->>'payerName' IS DISTINCT FROM 'WS3 disposable payer'
     OR notice2->'items'->0->>'paymentStatus' IS DISTINCT FROM 'SIMULATED_SUCCESS'
     OR notice2->'items'->0->>'serviceCode' IS DISTINCT FROM 'ADVANCE_TAX'
     OR (notice2->'items'->0->>'createdAt')::timestamptz IS DISTINCT FROM (SELECT created_at FROM demo_payment.story_payments WHERE id=payment_id)
     OR notice2->'items'->0->>'paymentId' IS DISTINCT FROM payment_id::text
     OR notice2->'items'->0->>'receiptReference' IS DISTINCT FROM 'SIM-'||payment_key::text
     OR notice2->'items'->0 ? 'payerTin'
     OR notice2->'items'->0 ? 'allocations'
  THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_DETAIL_PRIVACY_FAILED'; END IF;
  certificate2:=public.taxpay_demo_received_payment_certificate(recipient2_hash,payment_id,event2);
  certificate3:=public.taxpay_demo_received_payment_certificate(recipient3_hash,payment_id);
  IF certificate2 IS NULL OR certificate3 IS NULL
     OR certificate2->>'paymentTransactionId' IS DISTINCT FROM payment_id::text
     OR certificate2->>'totalAmount'::text IS NULL
     OR (certificate2->>'totalAmount')::numeric<>15
     OR (certificate3->>'totalAmount')::numeric<>35
     OR jsonb_array_length(certificate2->'items')<>1
     OR jsonb_array_length(certificate3->'allocationItems')<>1
     OR certificate2#>>'{allocationItems,0,allocationId}' IS DISTINCT FROM 'ws3-recipient-2'
     OR certificate3#>>'{allocationItems,0,allocationId}' IS DISTINCT FROM 'ws3-recipient-3'
     OR certificate2#>>'{allocationItems,0,taxpayerTin}' IS DISTINCT FROM '222222222222'
     OR jsonb_typeof(certificate2#>'{items,0,headId}') IS DISTINCT FROM 'number'
     OR certificate2 ? 'receiptEmail' OR certificate2 ? 'receiptMobile'
     OR certificate2 ? 'paymentRemarks' OR certificate2 ? 'reusableAccountingLines'
     OR certificate2->>'payerTin' IS DISTINCT FROM ''
  THEN RAISE EXCEPTION 'RECIPIENT_CERTIFICATE_SOURCE_OR_SCOPE_FAILED'; END IF;
  BEGIN
    PERFORM public.taxpay_demo_received_payment_certificate(recipient2_hash,payment_id,event3);
    RAISE EXCEPTION 'RECIPIENT_CERTIFICATE_CROSS_ALLOCATION_ACCEPTED';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
  RAISE NOTICE 'M01_RECIPIENT_CERTIFICATE_EXACT_ALLOCATION_AND_CROSS_SCOPE_PASS';
  denied:=false;
  BEGIN
    PERFORM public.taxpay_demo_received_payment_notices(recipient2_hash,'ack',event3);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM='NOTICE_NOT_FOUND' THEN denied:=true; ELSE RAISE; END IF;
  END;
  IF NOT denied THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_CROSS_ACK_ACCEPTED'; END IF;
  ack:=public.taxpay_demo_received_payment_notices(recipient2_hash,'ack',event2);
  IF ack->>'isRead' IS DISTINCT FROM 'true'
    OR ack->>'eventId' IS DISTINCT FROM event2
    OR ack->>'acknowledgedAt' IS NULL
  THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_ACK_FAILED'; END IF;
  IF public.taxpay_demo_received_payment_notices(recipient2_hash,'ack',event2)
       IS DISTINCT FROM ack
    OR (public.taxpay_demo_received_payment_notices(recipient2_hash,'unread')->>'total')::integer<>0
    OR (public.taxpay_demo_received_payment_notices(recipient3_hash,'unread')->>'total')::integer<>1
  THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_REPLAY_OR_UNREAD_RECOVERY_FAILED'; END IF;
  IF (public.taxpay_demo_received_payment_notices(recipient2_hash,'list')
       ->'items'->0->>'isRead') IS DISTINCT FROM 'true'
    OR (public.taxpay_demo_received_payment_notices(recipient3_hash,'list')
       ->'items'->0->>'isRead') IS DISTINCT FROM 'false'
  THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_HISTORY_STATE_FAILED'; END IF;
  -- Real authenticated RPCs use the same immutable source row and existing
  -- confirmed account-to-TIN binding. All synthetic rows roll back.
  -- The paired Office runner commits the parent fixture. Roll back only
  -- certificate test identities and bindings before that capture can commit.
  BEGIN
  INSERT INTO auth.users(id,email,raw_user_meta_data,email_confirmed_at)
    VALUES ('81000000-0000-4000-8000-000000000011','m01-owner@example.invalid','{}'::jsonb,now()),
      ('81000000-0000-4000-8000-000000000012','m01-outsider@example.invalid','{}'::jsonb,now());
  INSERT INTO public.sim_payment_users(id) VALUES ('user31'),('user32') ON CONFLICT(id) DO NOTHING;
  INSERT INTO public.taxpay_taxpayer_registration_profiles(account_id,tin,profile)
    VALUES ('user31','222222222222',jsonb_build_object('tin','222222222222','taxpayerName','WS3 recipient 2')
      || (SELECT jsonb_object_agg(field,'') FROM unnest(ARRAY[
        'source','sourceUpdatedAt','taxpayerStatus','tinType','tinSubtype','registeredOn','userType',
        'localTaxpayer','previousTin','taxesCircle','taxesZone','taxesRange','district','country',
        'registeredAddress','currentAddress','mobileNumber','emailAddress','certificateIssuedOn',
        'certificateLastUpdatedOn','issuingOfficer','taxOfficeAddress','taxOfficePhone','lastLoginAt'
      ]) AS fields(field)))
    ON CONFLICT(account_id) DO UPDATE SET tin=excluded.tin,profile=excluded.profile;
  INSERT INTO public.sim_payment_account_bindings(user_id,owner_uid,assigned_by)
    VALUES ('user31','81000000-0000-4000-8000-000000000011','81000000-0000-4000-8000-000000000011'),
      ('user32','81000000-0000-4000-8000-000000000012','81000000-0000-4000-8000-000000000012');
  PERFORM set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000011',true);
  SET LOCAL ROLE authenticated;
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.taxpay_account_received_notice_state('list')->'items') n
     WHERE n->>'paymentId'=payment_id::text AND n->>'paymentStatus'='SIMULATED_SUCCESS' AND n->>'allocationId'='ws3-recipient-2')
  THEN RAISE EXCEPTION 'M01_M02_M03_AUTH_STATE_CHAIN_FAILED'; END IF;
  IF public.taxpay_account_received_payment_certificate(payment_id,event2) IS DISTINCT FROM certificate2
  THEN RAISE EXCEPTION 'M01_AUTH_CERTIFICATE_SCOPE_MISMATCH'; END IF;
  BEGIN
    PERFORM public.taxpay_account_received_payment_certificate(payment_id,event3);
    RAISE EXCEPTION 'M01_AUTH_CROSS_ALLOCATION_ACCEPTED';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
  PERFORM set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000012',true);
  BEGIN
    PERFORM public.taxpay_account_received_payment_certificate(payment_id);
    RAISE EXCEPTION 'M01_AUTH_OUTSIDER_ACCEPTED';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub','',true);
    RAISE NOTICE 'M01_AUTH_M02_STATUS_M03_STATE_REAL_RPC_CHAIN_PASS';
  -- G04: two allocations for one verified recipient, one for a different
  -- recipient, exact one-minor-unit addition. The whole synthetic fixture
  -- rolls back with Z0101 below; no production payments or identities.
  g04_key:=gen_random_uuid();
  g04_payload:=jsonb_set(payload,'{idempotencyKey}',to_jsonb(g04_key::text));
  g04_payload:=jsonb_set(g04_payload,'{amountMinor}','5001'::jsonb);
  g04_payload:=jsonb_set(g04_payload,'{details,allocationCount}','3'::jsonb);
  g04_payload:=jsonb_set(g04_payload,'{details,totalAmount}','50.01'::jsonb);
  g04_payload:=jsonb_set(g04_payload,'{details,receiptReference}',to_jsonb('SIM-'||g04_key::text));
  g04_payload:=jsonb_set(g04_payload,'{details,receiptSnapshot,challanNo}',to_jsonb('SIM-'||g04_key::text));
  g04_payload:=jsonb_set(g04_payload,'{details,receiptSnapshot,totalAmount}','50.01'::jsonb);
  g04_payload:=jsonb_set(g04_payload,'{details,allocations,0,allocationId}','"g04-first"'::jsonb);
  g04_payload:=jsonb_set(g04_payload,'{details,allocations,1,allocationId}','"g04-other"'::jsonb);
  g04_payload:=jsonb_set(g04_payload,'{details,receiptSnapshot,allocationItems,0,allocationId}','"g04-first"'::jsonb);
  g04_payload:=jsonb_set(g04_payload,'{details,receiptSnapshot,allocationItems,1,allocationId}','"g04-other"'::jsonb);
  g04_line:=(lines->1)||jsonb_build_object('taxAmount',0.01,'totalAmount',0.01);
  g04_alloc:=(allocations->1)||jsonb_build_object('allocationId','g04-last','taxpayerTin','222222222222',
    'taxpayerName','WS3 recipient 2','amountMinor',1);
  g04_item:=(snapshot#>'{allocationItems,1}')||jsonb_build_object('allocationId','g04-last',
    'taxpayerTin','222222222222','amountMinor',1);
  g04_payload:=jsonb_set(g04_payload,'{details,lines}',lines||jsonb_build_array(g04_line));
  g04_payload:=jsonb_set(g04_payload,'{details,receiptLines}',lines||jsonb_build_array(g04_line));
  g04_payload:=jsonb_set(g04_payload,'{details,allocations}',(g04_payload#>'{details,allocations}')||jsonb_build_array(g04_alloc));
  g04_payload:=jsonb_set(g04_payload,'{details,receiptSnapshot,items}',lines||jsonb_build_array(g04_line));
  g04_payload:=jsonb_set(g04_payload,'{details,receiptSnapshot,allocationItems}',
    (g04_payload#>'{details,receiptSnapshot,allocationItems}')||jsonb_build_array(g04_item));
  g04_id:=(public.taxpay_demo_story1_submit(payer_hash,g04_payload)->>'id')::uuid;
  SELECT data INTO STRICT g04_before FROM demo_payment.story_payments WHERE id=g04_id;
  g04_event:=g04_id::text||':allocation:3';
  g04_event_other:=g04_id::text||':allocation:2';
  g04_group:=public.taxpay_demo_received_payment_certificate(recipient2_hash,g04_id);
  g04_selected:=public.taxpay_demo_received_payment_certificate(recipient2_hash,g04_id,g04_event);
  g04_other:=public.taxpay_demo_received_payment_certificate(recipient3_hash,g04_id);
  IF g04_group IS NULL OR g04_selected IS NULL OR g04_other IS NULL
     OR (g04_group->>'totalAmount')::numeric IS DISTINCT FROM 15.01::numeric
     OR (g04_selected->>'totalAmount')::numeric IS DISTINCT FROM 0.01::numeric
     OR (g04_other->>'totalAmount')::numeric IS DISTINCT FROM 35::numeric
     OR g04_group->>'paymentTransactionId' IS DISTINCT FROM g04_id::text
     OR g04_group->>'challanNo' IS DISTINCT FROM 'SIM-'||g04_key::text
     OR jsonb_array_length(g04_group->'items') IS DISTINCT FROM 2
     OR jsonb_array_length(g04_group->'allocationItems') IS DISTINCT FROM 2
     OR g04_group#>>'{allocationItems,0,allocationId}' IS DISTINCT FROM 'g04-first'
     OR g04_group#>>'{allocationItems,1,allocationId}' IS DISTINCT FROM 'g04-last'
     OR g04_group#>>'{allocationItems,1,amountMinor}' IS DISTINCT FROM '1'
     OR g04_group#>>'{allocationItems,1,taxpayerTin}' IS DISTINCT FROM '222222222222'
     OR g04_group#>>'{allocationItems,1,assessmentYear}' IS DISTINCT FROM '2025-26'
     OR g04_group#>>'{items,1,economicCode}' IS DISTINCT FROM '135'
     OR g04_group#>>'{items,1,headId}' IS DISTINCT FROM '145'
     OR g04_selected#>>'{allocationItems,0,allocationId}' IS DISTINCT FROM 'g04-last'
     OR g04_other#>>'{allocationItems,0,allocationId}' IS DISTINCT FROM 'g04-other'
     OR g04_group->>'taxCreditStatus' IS DISTINCT FROM 'PENDING_RECONCILIATION'
  THEN RAISE EXCEPTION 'G04_GROUPED_CERTIFICATE_PRECISION_OR_SOURCE_SCOPE_FAILED'; END IF;
  BEGIN
    PERFORM public.taxpay_demo_received_payment_certificate(recipient2_hash,g04_id,g04_event_other);
    RAISE EXCEPTION 'G04_GROUPED_CROSS_OWNER_ACCEPTED';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
  PERFORM set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000011',true);
  SET LOCAL ROLE authenticated;
  IF public.taxpay_account_received_payment_certificate(g04_id) IS DISTINCT FROM g04_group
     OR public.taxpay_account_received_payment_certificate(g04_id,g04_event) IS DISTINCT FROM g04_selected
  THEN RAISE EXCEPTION 'G04_GROUPED_AUTH_CERTIFICATE_SCOPE_MISMATCH'; END IF;
  BEGIN
    PERFORM public.taxpay_account_received_payment_certificate(g04_id,g04_event_other);
    RAISE EXCEPTION 'G04_GROUPED_AUTH_CROSS_OWNER_ACCEPTED';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
  PERFORM set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000012',true);
  BEGIN
    PERFORM public.taxpay_account_received_payment_certificate(g04_id);
    RAISE EXCEPTION 'G04_GROUPED_AUTH_OUTSIDER_ACCEPTED';
  EXCEPTION WHEN SQLSTATE '42501' THEN NULL; END;
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub','',true);
  IF (SELECT data FROM demo_payment.story_payments WHERE id=g04_id) IS DISTINCT FROM g04_before
  THEN RAISE EXCEPTION 'G04_CERTIFICATE_CHANGED_IMMUTABLE_SOURCE'; END IF;
  RAISE NOTICE 'G04_GROUPED_AUTH_CERTIFICATE_PASS';

  -- G04 corrected certificate and ledger readback through existing authorized
  -- RPCs; use the real demo intake and signed-service receiver, never fabricate
  -- an applied correction. Retain immutable source and financial evidence.
  SELECT count(*) INTO g04_credit_count FROM public.taxpay_external_credit_postings;
  g04_case:=public.taxpay_demo_correction_save(payer_hash,g04_id,gen_random_uuid(),
    jsonb_build_object('allocationIndex',2,'allocationId','g04-last','proposedAY','2026-27',
      'proposedCircle','Circle B','proposedHeadCode','64','reason','Disposable G04 exact attribution correction'));
  g04_msg:=gen_random_uuid();
  g04_command:=jsonb_build_object('schemaVersion','1.0.0','commandType','CORRECTION_REVIEW','origin','OFFICE_SQL',
    'messageId',g04_msg,'requestId',g04_case->>'id','officerUid','a05f8fc6-a134-4a43-9b94-54881d858783',
    'officerRole','SUPER_ADMIN','action','APPROVE','idempotencyKey',g04_msg,'reason','Verified exact disposable allocation',
    'expectedReviewState','PENDING_OFFICER','occurredAt',now(),'sourceProject','v2','simulationOnly',true,'caseKind','CORRECTION_REVIEW');
  IF public.taxpay_demo_received_payment_certificate(recipient2_hash,g04_id) IS DISTINCT FROM g04_group
  THEN RAISE EXCEPTION 'G04_PENDING_CORRECTION_CHANGED_CERTIFICATE'; END IF;
  SET LOCAL ROLE service_role;
  IF public.taxpay_demo_correction_office_decision(g04_command)->>'reviewState' IS DISTINCT FROM 'APPROVED'
     OR public.taxpay_demo_correction_office_decision(g04_command)->>'reviewState' IS DISTINCT FROM 'APPROVED'
  THEN RAISE EXCEPTION 'G04_CORRECTION_DECISION_FAILED'; END IF;
  RESET ROLE;
  g04_corrected:=public.taxpay_demo_received_payment_certificate(recipient2_hash,g04_id);
  IF g04_corrected-'correctionAttributions' IS DISTINCT FROM g04_group
    OR jsonb_array_length(g04_corrected->'correctionAttributions') IS DISTINCT FROM 1
    OR g04_corrected#>>'{correctionAttributions,0,allocationId}' IS DISTINCT FROM 'g04-last'
    OR g04_corrected#>>'{correctionAttributions,0,amountMinor}' IS DISTINCT FROM '1'
    OR g04_corrected#>>'{correctionAttributions,0,originalAttribution,assessmentYear}' IS DISTINCT FROM '2025-26'
    OR g04_corrected#>>'{correctionAttributions,0,correctedAttribution,assessmentYear}' IS DISTINCT FROM '2026-27'
    OR g04_corrected#>>'{correctionAttributions,0,correctedAttribution,circle}' IS DISTINCT FROM 'Circle B'
    OR g04_corrected#>>'{correctionAttributions,0,correctedAttribution,headCode}' IS DISTINCT FROM '64'
    OR g04_corrected#>>'{correctionAttributions,0,decisions,0,decisionMessageId}' IS DISTINCT FROM g04_msg::text
    OR g04_corrected#>'{correctionAttributions,0,financialEffectMinor}' IS DISTINCT FROM 'null'::jsonb
    OR public.taxpay_demo_received_payment_certificate(recipient3_hash,g04_id) IS DISTINCT FROM g04_other
  THEN RAISE EXCEPTION 'G04_CORRECTED_CERTIFICATE_SCOPE_OR_PROVENANCE_FAILED'; END IF;
  g04_readback:=public.taxpay_demo_story1_reference_payment(payer_hash,'SIM-'||g04_key::text);
  IF g04_readback->'correctionAttributions' IS DISTINCT FROM g04_corrected->'correctionAttributions'
     OR public.taxpay_demo_story1_session_payment(payer_hash,g04_id)->'correctionAttributions'
        IS DISTINCT FROM g04_corrected->'correctionAttributions'
     OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.taxpay_demo_story1_history_page(payer_hash,'payer')) x
       WHERE x->>'transactionId'=g04_id::text AND x->'correctionAttributions'=g04_corrected->'correctionAttributions')
     OR (SELECT count(*) FROM public.taxpay_external_credit_postings)<>g04_credit_count
     OR (SELECT data FROM demo_payment.story_payments WHERE id=g04_id) IS DISTINCT FROM g04_before
  THEN RAISE EXCEPTION 'G04_CORRECTED_LEDGER_READBACK_OR_IMMUTABILITY_FAILED'; END IF;
  PERFORM set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000011',true);
  SET LOCAL ROLE authenticated;
  IF public.taxpay_account_received_payment_certificate(g04_id) IS DISTINCT FROM g04_corrected
  THEN RAISE EXCEPTION 'G04_CORRECTED_AUTH_CERTIFICATE_SCOPE_MISMATCH'; END IF;
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub','',true);
  RAISE NOTICE 'G04_CORRECTED_CERTIFICATE_LEDGER_READBACK_PASS';

  -- Typed Office cases become applied only after a real bound recipient
  -- claims the validated source allocation. The synthetic config and claim
  -- are within the same disposable rollback fixture; dispatch stays disabled.
  CREATE TABLE IF NOT EXISTS payment_sync.bridge_config (
    singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),self_url text NOT NULL,
    peer_url text NOT NULL,dispatch_token text NOT NULL,signing_key text NOT NULL,
    enabled boolean NOT NULL DEFAULT false,updated_at timestamptz NOT NULL DEFAULT now()
  );
  ALTER TABLE payment_sync.bridge_config ENABLE ROW LEVEL SECURITY;
  REVOKE ALL ON payment_sync.bridge_config FROM PUBLIC,anon,authenticated;
  INSERT INTO payment_sync.bridge_config(singleton,self_url,peer_url,dispatch_token,signing_key,enabled)
   VALUES(true,'https://gmuhitmaynfhipcvbvkh.supabase.co/functions/v1/payment-sync-bridge',
   'https://ihbtabrvmyiwikqqbhrf.supabase.co/functions/v1/payment-sync-bridge',repeat('a',64),repeat('b',64),false)
   ON CONFLICT(singleton) DO UPDATE SET self_url=excluded.self_url,enabled=false;
  g04_typed_id:=gen_random_uuid();
  g04_typed:=jsonb_build_object('schemaVersion','1.0.0','commandType','OFFICE_CORRECTION_INITIATED','origin','OFFICE_SQL',
   'messageId',g04_typed_id,'requestId',g04_typed_id,'sourcePaymentId',g04_id,
   'originalReference','SIM-'||g04_key::text,'taxpayerTin','222222222222',
   'officerUid','a05f8fc6-a134-4a43-9b94-54881d858783','officerRole','SUPER_ADMIN',
   'reason','Verified exact typed attribution request','requestedOutcome','Correct first allocation assessment year',
   'evidenceNote','Disposable verified original payment evidence','occurredAt',now(),'sourceProject','v2','simulationOnly',true,
   'typedCorrection',jsonb_build_object('allocationIndex',0,'allocationId','g04-first','currentAY','2026-27',
   'currentCircle','','currentHeadCode','64','proposedAY','2027-28','proposedCircle','','proposedHeadCode','64'));
  SET LOCAL ROLE service_role;
  g04_typed_before:=public.taxpay_correction_receive_office_initiation(g04_typed);
  IF g04_typed_before->>'ownerLinked' IS DISTINCT FROM 'false'
    OR g04_typed_before ? 'appliedCorrection' THEN RAISE EXCEPTION 'G04_UNCLAIMED_TYPED_CORRECTION_APPLIED'; END IF;
  RESET ROLE;
  IF public.taxpay_demo_received_payment_certificate(recipient2_hash,g04_id) IS DISTINCT FROM g04_corrected
  THEN RAISE EXCEPTION 'G04_UNCLAIMED_OFFICE_CHANGED_CERTIFICATE'; END IF;
  PERFORM set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000012',true);
  SET LOCAL ROLE authenticated;
  IF public.taxpay_claim_office_initiated_corrections()<>0 THEN RAISE EXCEPTION 'G04_OUTSIDER_CLAIMED_TYPED_CORRECTION'; END IF;
  PERFORM set_config('request.jwt.claim.sub','81000000-0000-4000-8000-000000000011',true);
  IF public.taxpay_claim_office_initiated_corrections()<>1 OR public.taxpay_claim_office_initiated_corrections()<>0
  THEN RAISE EXCEPTION 'G04_TYPED_OWNER_CLAIM_OR_REPLAY_FAILED'; END IF;
  g04_claimed:=public.taxpay_account_received_payment_certificate(g04_id);
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub','',true);
  IF g04_claimed-'correctionAttributions' IS DISTINCT FROM g04_group
     OR jsonb_array_length(g04_claimed->'correctionAttributions') IS DISTINCT FROM 2
     OR g04_claimed#>>'{correctionAttributions,0,allocationId}' IS DISTINCT FROM 'g04-first'
     OR g04_claimed#>>'{correctionAttributions,0,correctedAttribution,assessmentYear}' IS DISTINCT FROM '2027-28'
     OR g04_claimed#>>'{correctionAttributions,0,decisions,0,decisionMessageId}' IS DISTINCT FROM g04_typed_id::text
     OR g04_claimed#>'{correctionAttributions,1}' IS DISTINCT FROM g04_corrected#>'{correctionAttributions,0}'
     OR public.taxpay_demo_received_payment_certificate(recipient3_hash,g04_id) IS DISTINCT FROM g04_other
     OR public.taxpay_demo_story1_reference_payment(payer_hash,'SIM-'||g04_key::text)->'correctionAttributions'
        IS DISTINCT FROM g04_claimed->'correctionAttributions'
     OR (SELECT count(*) FROM public.taxpay_external_credit_postings)<>g04_credit_count
     OR (SELECT data FROM demo_payment.story_payments WHERE id=g04_id) IS DISTINCT FROM g04_before
  THEN RAISE EXCEPTION 'G04_TYPED_CORRECTED_SCOPE_OR_FINANCE_FAILED'; END IF;
  RAISE NOTICE 'G04_TYPED_OFFICE_CLAIM_CORRECTED_READBACK_PASS';


    RAISE EXCEPTION USING ERRCODE='Z0101', MESSAGE='M01_CERTIFICATE_FIXTURE_ROLLBACK';
  EXCEPTION WHEN SQLSTATE 'Z0101' THEN
    IF SQLERRM<>'M01_CERTIFICATE_FIXTURE_ROLLBACK' THEN RAISE; END IF;
  END;
  IF EXISTS(SELECT 1 FROM auth.users WHERE id IN ('81000000-0000-4000-8000-000000000011','81000000-0000-4000-8000-000000000012'))
    OR EXISTS(SELECT 1 FROM public.sim_payment_account_bindings WHERE owner_uid IN ('81000000-0000-4000-8000-000000000011','81000000-0000-4000-8000-000000000012'))
  THEN RAISE EXCEPTION 'M01_CERTIFICATE_FIXTURE_LEAK'; END IF;
  IF g04_id IS NULL OR EXISTS(SELECT 1 FROM demo_payment.story_payments WHERE id=g04_id)
     OR EXISTS(SELECT 1 FROM demo_payment.story_notifications n WHERE n.payment_id=g04_id)
     OR EXISTS(SELECT 1 FROM demo_payment.mirror_outbox WHERE entity_id=g04_id)
  THEN RAISE EXCEPTION 'G04_GROUPED_CERTIFICATE_FIXTURE_LEAK'; END IF;
  RAISE NOTICE 'G04_GROUPED_CERTIFICATE_ROLLBACK_PASS';
  RAISE NOTICE 'M01_AUTH_CERTIFICATE_FIXTURE_ISOLATION_PASS';
  -- Independent state must retain the legacy ACK timestamp and keep old
  -- dismissed welcome items dismissed even after Mark as unread.
  IF (public.taxpay_demo_received_notice_state(recipient2_hash,'list')->'items'->0->>'isDismissed') IS DISTINCT FROM 'true'
  THEN RAISE EXCEPTION 'LEGACY_ACK_DISMISSAL_NOT_PRESERVED'; END IF;
  IF public.taxpay_demo_received_notice_state(recipient2_hash,'mark-unread',event2)
      IS DISTINCT FROM jsonb_build_object('eventId',event2,'isRead',false,'acknowledgedAt',NULL,
        'isDismissed',true,'dismissedAt',(ack->>'acknowledgedAt')::timestamptz)
  THEN RAISE EXCEPTION 'NOTICE_UNREAD_RESURRECTED_DISMISSED'; END IF;
  IF (public.taxpay_demo_received_payment_notices(recipient2_hash,'unread')->>'total')::integer<>1
     OR (SELECT acknowledged_at FROM taxpay_guest_private.demo_received_payment_notice_ack WHERE demo_id='user2' AND event_id=event2)
        IS DISTINCT FROM (ack->>'acknowledgedAt')::timestamptz
  THEN RAISE EXCEPTION 'NOTICE_UNREAD_LEGACY_PROJECTION_OR_HISTORY_DRIFT'; END IF;
  IF (public.taxpay_demo_received_notice_state(recipient2_hash,'mark-read',event2)->>'isRead') IS DISTINCT FROM 'true'
  THEN RAISE EXCEPTION 'NOTICE_MARK_READ_FAILED'; END IF;
  IF (public.taxpay_demo_received_notice_state(recipient3_hash,'dismiss',event3)->>'isRead') IS DISTINCT FROM 'false'
     OR (public.taxpay_demo_received_notice_state(recipient3_hash,'list')->'items'->0->>'isDismissed') IS DISTINCT FROM 'true'
     OR (public.taxpay_demo_received_payment_notices(recipient3_hash,'unread')->>'total')::integer<>1
  THEN RAISE EXCEPTION 'NOTICE_DISMISS_MARKED_READ'; END IF;
  denied:=false;
  BEGIN
    PERFORM public.taxpay_demo_received_notice_state(recipient2_hash,'mark-unread',event3);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM='NOTICE_NOT_FOUND' THEN denied:=true; ELSE RAISE; END IF;
  END;
  IF NOT denied THEN RAISE EXCEPTION 'NOTICE_STATE_CROSS_OWNER_MUTATION'; END IF;
  IF has_function_privilege('anon','public.taxpay_demo_received_notice_state(text,text,text,integer,integer)','EXECUTE')
    OR has_function_privilege('authenticated','public.taxpay_demo_received_notice_state(text,text,text,integer,integer)','EXECUTE')
    OR NOT has_function_privilege('service_role','public.taxpay_demo_received_notice_state(text,text,text,integer,integer)','EXECUTE')
  THEN RAISE EXCEPTION 'NOTICE_STATE_GRANT_DRIFT'; END IF;
  RAISE NOTICE 'PASS: independent notice dismissal/read state, historical ACK, legacy unread, cross-owner isolation';
  IF (SELECT data FROM demo_payment.story_payments WHERE id=payment_id)
       IS DISTINCT FROM before_data
    OR (SELECT count(*) FROM demo_payment.story_payments)<>before_payment_count
    OR (SELECT count(*) FROM demo_payment.story_notifications)<>before_story_notices
    OR (SELECT count(*) FROM demo_payment.mirror_outbox)<>before_outbox
  THEN RAISE EXCEPTION 'RECIPIENT_NOTICE_MUTATED_FINANCIAL_EVENT'; END IF;
  RAISE NOTICE 'PASS: capability recipient allocation isolation, exact AY/head/tin/amount, stable event IDs, read/ack replay, unread resume and original payment immutability';
END;
$demo_recipient_notice$;

-- Exercise the function installed by the normal ordered migration chain.
-- No test-only DDL injection: this verifies clean database reproducibility.
-- Preserve the separate savepoint for synthetic walk-in rows because the
-- paired runner may capture/commit the registered source fixture.
CREATE TEMP TABLE p0_notice_restore_check ON COMMIT DROP AS
SELECT pg_get_functiondef('public.taxpay_demo_received_payment_notices(text,text,text,integer,integer)'::regprocedure) AS definition,
  (SELECT count(*) FROM demo_payment.story_payments) AS payment_count,
  (SELECT count(*) FROM demo_payment.story_notifications) AS notice_count,
  (SELECT count(*) FROM demo_payment.mirror_outbox) AS outbox_count,
  (SELECT count(*) FROM taxpay_guest_private.demo_received_payment_notice_ack) AS ack_count;
SAVEPOINT p0_walkin_candidate;
DO $p0_walkin$
DECLARE
  payer jsonb; recipient2 jsonb; recipient3 jsonb;
  payer_hash text; recipient2_hash text; recipient3_hash text;
  source jsonb; guest jsonb; result jsonb; replay jsonb;
  guest_key uuid:=gen_random_uuid(); guest_session uuid:=gen_random_uuid();
  guest_id uuid; source_id uuid; event2 text; event3 text;
  notice2 jsonb; notice3 jsonb; saved_ack jsonb;
  before_data jsonb; denied boolean:=false;
  guest_v5 jsonb; guest_v5_id uuid; guest_v5_key uuid:=gen_random_uuid();
  self_payload jsonb; self_id uuid; self_key uuid:=gen_random_uuid();
BEGIN
  payer:=public.taxpay_demo_profile_login('user1','user1');
  recipient2:=public.taxpay_demo_profile_login('user2','user2');
  recipient3:=public.taxpay_demo_profile_login('user3','user3');
  payer_hash:=encode(extensions.digest(convert_to(payer->>'capability','UTF8'),'sha256'),'hex');
  recipient2_hash:=encode(extensions.digest(convert_to(recipient2->>'capability','UTF8'),'sha256'),'hex');
  recipient3_hash:=encode(extensions.digest(convert_to(recipient3->>'capability','UTF8'),'sha256'),'hex');
  SELECT id,data INTO STRICT source_id,source FROM demo_payment.story_payments
    WHERE data->'details'->'allocations'->0->>'allocationId'='ws3-recipient-2';
  -- Recheck privileges on the replacement, not only the original function.
  IF has_function_privilege('anon',
       'public.taxpay_demo_received_payment_notices(text,text,text,integer,integer)','EXECUTE')
    OR has_function_privilege('authenticated',
       'public.taxpay_demo_received_payment_notices(text,text,text,integer,integer)','EXECUTE')
    OR NOT has_function_privilege('service_role',
       'public.taxpay_demo_received_payment_notices(text,text,text,integer,integer)','EXECUTE')
  THEN RAISE EXCEPTION 'P0_CANDIDATE_NOTICE_DIRECT_ACCESS'; END IF;
  -- SQL NULL must not pass the action allowlist through three-valued logic.
  BEGIN
    PERFORM public.taxpay_demo_received_payment_notices(recipient2_hash,NULL);
    RAISE EXCEPTION 'P0_NULL_ACTION_ACCEPTED';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM IS DISTINCT FROM 'INVALID_NOTICE_REQUEST' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM public.taxpay_demo_received_payment_notices(recipient2_hash,'invalid-action');
    RAISE EXCEPTION 'P0_INVALID_ACTION_ACCEPTED';
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM IS DISTINCT FROM 'INVALID_NOTICE_REQUEST' THEN RAISE; END IF;
  END;
  -- Prove registered-source ACK and visibility survive the replacement.
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.taxpay_demo_received_payment_notices(recipient2_hash,'list')->'items') n
    WHERE n->>'paymentId'=source_id::text AND n->>'isRead'='true')
    OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.taxpay_demo_received_payment_notices(recipient3_hash,'unread')->'items') n
    WHERE n->>'paymentId'=source_id::text)
  THEN RAISE EXCEPTION 'P0_REGISTERED_NOTICE_REGRESSION'; END IF;
  guest:=jsonb_set(source,'{idempotencyKey}',to_jsonb(guest_key::text));
  guest:=jsonb_set(guest,'{sessionId}',to_jsonb(guest_session::text));
  guest:=guest #- '{details,payerId}';
  guest:=jsonb_set(guest,'{details,payerName}',to_jsonb('User 4'::text));
  guest:=jsonb_set(guest,'{details,payerTin}',to_jsonb('444444444444'::text));
  guest:=jsonb_set(guest,'{details,receiptReference}',to_jsonb('SIM-'||guest_key::text));
  guest:=jsonb_set(guest,'{details,receiptSnapshot,payerName}',to_jsonb('User 4'::text));
  guest:=jsonb_set(guest,'{details,receiptSnapshot,payerTin}',to_jsonb('444444444444'::text));
  guest:=jsonb_set(guest,'{details,receiptSnapshot,challanNo}',to_jsonb('SIM-'||guest_key::text));
  result:=public.demo_story1_submit(guest);
  guest_id:=(result->>'id')::uuid;
  replay:=public.demo_story1_submit(guest);
  IF result->>'status' IS DISTINCT FROM 'SIMULATED_SUCCESS'
    OR replay->>'id' IS DISTINCT FROM guest_id::text
    OR replay->>'replayed' IS DISTINCT FROM 'true'
  THEN RAISE EXCEPTION 'P0_WALKIN_SOURCE_REPLAY_FAILED'; END IF;
  SELECT data INTO STRICT before_data FROM demo_payment.story_payments WHERE id=guest_id;
  SELECT n INTO STRICT notice2 FROM jsonb_array_elements(public.taxpay_demo_received_payment_notices(recipient2_hash,'unread')->'items') n
    WHERE n->>'paymentId'=guest_id::text;
  SELECT n INTO STRICT notice3 FROM jsonb_array_elements(public.taxpay_demo_received_payment_notices(recipient3_hash,'unread')->'items') n
    WHERE n->>'paymentId'=guest_id::text;
  event2:=notice2->>'eventId'; event3:=notice3->>'eventId';
  IF event2=event3 OR event2 IS NULL OR event3 IS NULL
    OR notice2->>'allocationId' IS DISTINCT FROM 'ws3-recipient-2'
    OR notice3->>'allocationId' IS DISTINCT FROM 'ws3-recipient-3'
    OR notice2->>'amountMinor' IS DISTINCT FROM '1500'
    OR notice3->>'amountMinor' IS DISTINCT FROM '3500'
    OR notice2->>'assessmentYear' IS DISTINCT FROM '2026-27'
    OR notice3->>'assessmentYear' IS DISTINCT FROM '2025-26'
    OR notice2->>'payerName' IS DISTINCT FROM 'User 4'
    OR notice2->>'paymentStatus' IS DISTINCT FROM 'SIMULATED_SUCCESS'
    OR notice2->>'serviceCode' IS DISTINCT FROM 'ADVANCE_TAX'
    OR (notice2->>'createdAt')::timestamptz IS DISTINCT FROM (SELECT created_at FROM demo_payment.story_payments WHERE id=guest_id)
    OR notice2->>'receiptReference' IS DISTINCT FROM 'SIM-'||guest_key::text
    OR notice2 ? 'payerTin' OR notice2 ? 'allocations'
    OR EXISTS(SELECT 1 FROM jsonb_array_elements(public.taxpay_demo_received_payment_notices(payer_hash,'list')->'items') n
      WHERE n->>'paymentId'=guest_id::text)
  THEN RAISE EXCEPTION 'P0_WALKIN_NOTICE_SCOPE_FAILED'; END IF;
  BEGIN
    PERFORM public.taxpay_demo_received_payment_notices(recipient2_hash,'ack',event3);
  EXCEPTION WHEN OTHERS THEN
    IF SQLERRM='NOTICE_NOT_FOUND' THEN denied:=true; ELSE RAISE; END IF;
  END;
  IF NOT denied THEN RAISE EXCEPTION 'P0_WALKIN_CROSS_ACK_ACCEPTED'; END IF;
  saved_ack:=public.taxpay_demo_received_payment_notices(recipient2_hash,'ack',event2);
  IF saved_ack->>'isRead' IS DISTINCT FROM 'true'
    OR public.taxpay_demo_received_payment_notices(recipient2_hash,'ack',event2) IS DISTINCT FROM saved_ack
    OR EXISTS(SELECT 1 FROM jsonb_array_elements(public.taxpay_demo_received_payment_notices(recipient2_hash,'unread')->'items') n WHERE n->>'eventId'=event2)
    OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.taxpay_demo_received_payment_notices(recipient2_hash,'list')->'items') n WHERE n->>'eventId'=event2 AND n->>'isRead'='true')
    OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.taxpay_demo_received_payment_notices(recipient3_hash,'unread')->'items') n WHERE n->>'eventId'=event3)
    OR (SELECT data FROM demo_payment.story_payments WHERE id=guest_id) IS DISTINCT FROM before_data
    OR (SELECT data FROM demo_payment.story_payments WHERE id=source_id) IS DISTINCT FROM source
  THEN RAISE EXCEPTION 'P0_WALKIN_ACK_OR_SOURCE_IMMUTABILITY_FAILED'; END IF;
  -- A v5 anonymous walk-in uses the same exact allocation integrity rules,
  -- and never gains account identity by leaving the optional payer TIN blank.
  guest_v5:=jsonb_set(guest,'{idempotencyKey}',to_jsonb(guest_v5_key::text));
  guest_v5:=jsonb_set(guest_v5,'{details,allocationContractVersion}','5'::jsonb);
  guest_v5:=jsonb_set(guest_v5,'{details,payerTin}',to_jsonb('GUEST'::text));
  guest_v5:=jsonb_set(guest_v5,'{details,payerName}',to_jsonb('Disposable walk-in payer'::text));
  guest_v5:=jsonb_set(guest_v5,'{details,receiptSnapshot,payerTin}',to_jsonb('GUEST'::text));
  guest_v5:=jsonb_set(guest_v5,'{details,receiptSnapshot,payerName}',to_jsonb('Disposable walk-in payer'::text));
  guest_v5:=jsonb_set(guest_v5,'{details,receiptReference}',to_jsonb('SIM-'||guest_v5_key::text));
  guest_v5:=jsonb_set(guest_v5,'{details,receiptSnapshot,challanNo}',to_jsonb('SIM-'||guest_v5_key::text));
  guest_v5_id:=(public.demo_story1_submit(guest_v5)->>'id')::uuid;
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.taxpay_demo_received_payment_notices(recipient2_hash,'unread')->'items') n
    WHERE n->>'paymentId'=guest_v5_id::text AND n->>'allocationId'='ws3-recipient-2' AND n->>'amountMinor'='1500')
    OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.taxpay_demo_received_payment_notices(recipient3_hash,'unread')->'items') n
    WHERE n->>'paymentId'=guest_v5_id::text AND n->>'allocationId'='ws3-recipient-3' AND n->>'amountMinor'='3500')
  THEN RAISE EXCEPTION 'P0_WALKIN_V5_GUEST_ALLOCATION_FAILED'; END IF;
  -- Even an exact lookup-matched guest name/TIN is not an authenticated
  -- payer. A guest could otherwise suppress the recipient's warning by
  -- declaring that recipient's identity. Both notices must remain visible.
  self_payload:=jsonb_set(guest,'{idempotencyKey}',to_jsonb(self_key::text));
  self_payload:=jsonb_set(self_payload,'{details,payerTin}',to_jsonb('222222222222'::text));
  self_payload:=jsonb_set(self_payload,'{details,payerName}',to_jsonb('User 2'::text));
  self_payload:=jsonb_set(self_payload,'{details,receiptSnapshot,payerTin}',to_jsonb('222222222222'::text));
  self_payload:=jsonb_set(self_payload,'{details,receiptSnapshot,payerName}',to_jsonb('User 2'::text));
  self_payload:=jsonb_set(self_payload,'{details,receiptReference}',to_jsonb('SIM-'||self_key::text));
  self_payload:=jsonb_set(self_payload,'{details,receiptSnapshot,challanNo}',to_jsonb('SIM-'||self_key::text));
  self_id:=(public.demo_story1_submit(self_payload)->>'id')::uuid;
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.taxpay_demo_received_payment_notices(recipient2_hash,'list')->'items') n
    WHERE n->>'paymentId'=self_id::text AND n->>'allocationId'='ws3-recipient-2')
    OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(public.taxpay_demo_received_payment_notices(recipient3_hash,'unread')->'items') n
    WHERE n->>'paymentId'=self_id::text AND n->>'allocationId'='ws3-recipient-3')
  THEN RAISE EXCEPTION 'P0_WALKIN_DECLARED_IDENTITY_SUPPRESSED_NOTICE'; END IF;
  RAISE NOTICE 'PASS: recorded walk-in v3/v5 allocation isolation, source replay, registered ACK preservation, cross-owner denial, declared identity cannot suppress notice and immutable originals';
END;
$p0_walkin$;
ROLLBACK TO SAVEPOINT p0_walkin_candidate;
RELEASE SAVEPOINT p0_walkin_candidate;
DO $p0_restore$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_temp.p0_notice_restore_check c
    WHERE c.definition = pg_get_functiondef('public.taxpay_demo_received_payment_notices(text,text,text,integer,integer)'::regprocedure)
      AND c.payment_count = (SELECT count(*) FROM demo_payment.story_payments)
      AND c.notice_count = (SELECT count(*) FROM demo_payment.story_notifications)
      AND c.outbox_count = (SELECT count(*) FROM demo_payment.mirror_outbox)
      AND c.ack_count = (SELECT count(*) FROM taxpay_guest_private.demo_received_payment_notice_ack))
  THEN RAISE EXCEPTION 'P0_WALKIN_CANDIDATE_ROLLBACK_FAILED'; END IF;
  RAISE NOTICE 'PASS: candidate definition and synthetic row counts restored before paired capture/commit';
END;
$p0_restore$;
ROLLBACK;
