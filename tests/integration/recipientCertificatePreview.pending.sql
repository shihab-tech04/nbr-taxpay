\set ON_ERROR_STOP on
-- ONLY in a newly started disposable loopback Supabase project.
-- Reuse the accepted normal owner-bound submission contract; no hosted seed.
BEGIN;
DO $demo_recipient_notice$
DECLARE
  payer jsonb; recipient2 jsonb; recipient3 jsonb;
  payer_hash text; recipient2_hash text; recipient3_hash text;
  session_id uuid; list_id uuid; payment_key uuid:=gen_random_uuid();
  lines jsonb; allocations jsonb; snapshot jsonb; payload jsonb;
  payment jsonb; replay jsonb; notice2 jsonb; notice3 jsonb;
  event2 text; event3 text; ack jsonb;
  payment_id uuid; before_data jsonb;
  before_outbox bigint; before_payment_count bigint;
  before_story_notices bigint; denied boolean;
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
  list_id:=(public.taxpay_guest_beneficiary_create_list(payer_hash,'Recipient certificate local fixture')->>'id')::uuid;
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
    jsonb_build_object('allocationId','recipient-cert-fixture-2','taxpayerTin','222222222222',
      'taxpayerName','WS3 recipient 2','headId',121,'assessmentYear','2026-27',
      'amountMinor',1500,'serviceCode','ADVANCE_TAX','isWithholding',false),
    jsonb_build_object('allocationId','recipient-cert-fixture-3','taxpayerTin','333333333333',
      'taxpayerName','WS3 recipient 3','headId',145,'assessmentYear','2025-26',
      'amountMinor',3500,'serviceCode','ASSESSED_DEMAND','isWithholding',false));
  snapshot:=jsonb_build_object('paymentCategory','OTHER_TAX_PAYMENT','totalAmount',50,
    'payerName','WS3 disposable payer','paymentMethod','BKASH',
    'challanNo','SIM-'||payment_key::text,'items',lines,
    'allocationItems',jsonb_build_array(
      jsonb_build_object('allocationId','recipient-cert-fixture-2','taxpayerTin','222222222222','taxpayerName','WS3 recipient 2',
        'assessmentYear','2026-27','amountMinor',1500,'paymentServiceEn','Advance Tax','economicCode','64'),
      jsonb_build_object('allocationId','recipient-cert-fixture-3','taxpayerTin','333333333333','taxpayerName','WS3 recipient 3',
        'assessmentYear','2025-26','amountMinor',3500,
        'paymentServiceEn','Tax on notice of demand','economicCode','135')),
    'isSimulatedDemo',true);
  payload:=jsonb_build_object(
    'origin','TAXPAY_UI','idempotencyKey',payment_key,
    'sessionId',session_id,'service','OTHER_TAX_PAYMENT','amountMinor',5000,
    'details',jsonb_build_object(
      'payerId','user1','payerName','WS3 disposable payer','payerMode','OTHER','paymentMethod','BKASH',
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


  SELECT data INTO before_data FROM demo_payment.story_payments WHERE id=payment_id;
  -- Verify the public preview wrapper uses the REAL capability notice RPC.
  notice2:=public.taxpay_demo_received_payment_certificate(recipient2_hash,payment_id);
  notice3:=public.taxpay_demo_received_payment_certificate(recipient3_hash,payment_id);
  IF notice2 IS NULL OR notice3 IS NULL
     OR (notice2->>'totalAmount')::numeric IS DISTINCT FROM 15::numeric
     OR (notice3->>'totalAmount')::numeric IS DISTINCT FROM 35::numeric
     OR jsonb_array_length(notice2->'allocationItems')<>1
     OR jsonb_array_length(notice3->'allocationItems')<>1
     OR notice2->'allocationItems'->0->>'allocationId' IS DISTINCT FROM 'recipient-cert-fixture-2'
     OR notice3->'allocationItems'->0->>'allocationId' IS DISTINCT FROM 'recipient-cert-fixture-3'
     OR notice2->'allocationItems'->0->>'taxpayerTin' IS DISTINCT FROM '222222222222'
     OR notice3->'allocationItems'->0->>'taxpayerTin' IS DISTINCT FROM '333333333333'
     OR notice2 ? 'receiptEmail' OR notice2 ? 'receiptMobile' OR notice2 ? 'paymentRemarks'
     OR notice3 ? 'receiptEmail' OR notice3 ? 'receiptMobile' OR notice3 ? 'paymentRemarks'
  THEN RAISE EXCEPTION 'Preview recipient projection failed'; END IF;
  denied:=false;
  BEGIN
    PERFORM public.taxpay_demo_received_payment_certificate(payer_hash,payment_id);
  EXCEPTION WHEN SQLSTATE '42501' THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Payer unexpectedly authorized via recipient API'; END IF;
  IF (SELECT data FROM demo_payment.story_payments WHERE id=payment_id) IS DISTINCT FROM before_data
  THEN RAISE EXCEPTION 'Certificate retrieval changed source payment'; END IF;
  event2:=payment_id::text||':allocation:1';
  event3:=payment_id::text||':allocation:2';
  ack:=public.taxpay_demo_received_notice_state(recipient2_hash,'dismiss',event2);
  IF ack->>'isRead' IS DISTINCT FROM 'false' OR ack->>'isDismissed' IS DISTINCT FROM 'true'
    THEN RAISE EXCEPTION 'Preview dismissal marked register read'; END IF;
  ack:=public.taxpay_demo_received_notice_state(recipient2_hash,'mark-read',event2);
  IF ack->>'isRead' IS DISTINCT FROM 'true' OR ack->>'isDismissed' IS DISTINCT FROM 'true'
    THEN RAISE EXCEPTION 'Preview independent read failed'; END IF;
  ack:=public.taxpay_demo_received_notice_state(recipient2_hash,'mark-unread',event2);
  IF ack->>'isRead' IS DISTINCT FROM 'false' OR ack->>'isDismissed' IS DISTINCT FROM 'true'
    THEN RAISE EXCEPTION 'Preview unread reopened popup'; END IF;
  notice2:=public.taxpay_demo_received_notice_state(recipient2_hash,'list');
  notice3:=public.taxpay_demo_received_notice_state(recipient3_hash,'list');
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(notice2->'items') a
       WHERE a->>'eventId'=event2 AND a->>'isDismissed'='true' AND a->>'isRead'='false')
    OR NOT EXISTS(SELECT 1 FROM jsonb_array_elements(notice3->'items') a
       WHERE a->>'eventId'=event3 AND a->>'isDismissed'='false' AND a->>'isRead'='false')
  THEN RAISE EXCEPTION 'Preview independent state reload or isolation failed'; END IF;
  denied:=false;
  BEGIN PERFORM public.taxpay_demo_received_notice_state(recipient3_hash,'mark-unread',event2);
  EXCEPTION WHEN SQLSTATE '42501' THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Cross-preview-account state change accepted'; END IF;
  denied:=false;
  BEGIN PERFORM public.taxpay_demo_received_notice_state(payer_hash,'dismiss',event2);
  EXCEPTION WHEN SQLSTATE '42501' THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Payer dismissal accepted'; END IF;
  -- Normal validated Return submission for an existing saved recipient.
  payment_key:=gen_random_uuid();
  lines:=jsonb_build_array(jsonb_build_object('headId',125,'headNameEn','Tax with Return','economicCode','111','totalAmount',7,'taxAmount',7,'penaltyAmount',0,'surchargeAmount',0,'interestAmount',0));
  snapshot:=jsonb_build_object('challanNo','SIM-'||payment_key::text,'paymentCategory','TAX_WITH_RETURN',
    'payerName','WS3 disposable payer','payerTin','111111111111','taxpayerTin','222222222222','taxpayerName','User 2',
    'assessmentYear','2026-27','items',lines,'totalAmount',7,'isSimulatedDemo',true,'paymentMethod','BKASH');
  payload:=jsonb_build_object('origin','TAXPAY_UI','idempotencyKey',payment_key,'sessionId',session_id,
    'service','TAX_WITH_RETURN','amountMinor',700,'details',jsonb_build_object(
      'payerId','user1','payerMode','OTHER','payerName','WS3 disposable payer','payerTin','111111111111',
      'taxpayerTin','222222222222','taxpayerName','User 2','assessmentYear','2026-27',
      'receiptReference','SIM-'||payment_key::text,'receiptLines',lines,'paymentMethod','BKASH',
      'lines',jsonb_build_array(jsonb_build_object('beneficiary','SAVED_TIN:222222222222','category','TAX_WITH_RETURN',
        'headId',125,'assessmentYear','2026-27','totalAmount',7,'amountMinor',700)), 'receiptSnapshot',snapshot));
  IF taxpay_guest_private.is_saved_tax_recipient_line('TAX_WITH_RETURN',700,payload) IS DISTINCT FROM true
    OR taxpay_guest_private.is_saved_tax_recipient_line('TAX_WITH_RETURN',701,payload) IS DISTINCT FROM false
    OR taxpay_guest_private.is_saved_tax_recipient_line('TAX_WITH_RETURN',700,jsonb_set(payload,'{details,receiptSnapshot,taxpayerTin}','"333333333333"')) IS DISTINCT FROM false
  THEN RAISE EXCEPTION 'Saved Return validation failed'; END IF;
  payment:=public.taxpay_demo_story1_submit(payer_hash,payload);
  payment_id:=(payment->>'id')::uuid;
  event2:=payment_id::text||':legacy:1';
  notice2:=public.taxpay_demo_received_notice_state(recipient2_hash,'list');
  notice3:=public.taxpay_demo_received_notice_state(recipient3_hash,'list');
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(notice2->'items') a
       WHERE a->>'eventId'=event2 AND a->>'recipientTin'='222222222222'
       AND a->>'headId'='125' AND a->>'serviceCode'='TAX_WITH_RETURN'
       AND a->>'amountMinor'='700' AND a->>'allocationId' IS NULL)
     OR EXISTS(SELECT 1 FROM jsonb_array_elements(notice3->'items') a WHERE a->>'paymentId'=payment_id::text)
  THEN RAISE EXCEPTION 'Saved Return recipient feed isolation failed'; END IF;
  notice2:=public.taxpay_demo_received_payment_certificate(recipient2_hash,payment_id);
  IF notice2 IS NULL OR notice2->>'taxpayerTin' IS DISTINCT FROM '222222222222'
    OR notice2->>'paymentCategory' IS DISTINCT FROM 'TAX_WITH_RETURN'
    OR (notice2->>'totalAmount')::numeric IS DISTINCT FROM 7::numeric
    OR notice2->'items'->0->>'headId' IS DISTINCT FROM '125'
    OR notice2 ? 'allocationItems' OR notice2 ? 'receiptEmail' OR notice2 ? 'paymentRemarks'
  THEN RAISE EXCEPTION 'Saved Return certificate scope failed'; END IF;
  denied:=false;
  BEGIN PERFORM public.taxpay_demo_received_payment_certificate(recipient3_hash,payment_id);
  EXCEPTION WHEN SQLSTATE '42501' THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Other recipient accessed Return certificate'; END IF;
  ack:=public.taxpay_demo_received_notice_state(recipient2_hash,'dismiss',event2);
  IF ack->>'isRead' IS DISTINCT FROM 'false' OR ack->>'isDismissed' IS DISTINCT FROM 'true'
  THEN RAISE EXCEPTION 'Saved Return independent state failed'; END IF;
  IF public.taxpay_demo_received_payment_certificate(recipient2_hash,payment_id) IS DISTINCT FROM notice2
  THEN RAISE EXCEPTION 'Dismissed Return certificate disappeared'; END IF;
  -- Gift uses the validated saved donor, not the donee or payer. This
  -- is a recorded payment, not a newly invented allocation/certificate.
  payment_key:=gen_random_uuid();
  lines:=jsonb_build_array(jsonb_build_object('headId',0,'economicCode','SIM-GIFT','headNameEn','Gift Tax',
    'taxAmount',272000,'penaltyAmount',0,'surchargeAmount',0,'interestAmount',0,'totalAmount',272000));
  bad_payload:=jsonb_build_object('donor',jsonb_build_object('tin','333333333333','name','User 3'),
    'donee',jsonb_build_object('tin','222222222222','name','User 2','tag','friends_family','relationship','father','otherLabel',NULL),
    'giftAmountMinor',250000000,'estimatedTaxMinor',27200000,'giftDate','2025-01-15',
    'description','Disposable saved donor acceptance','remarks','Disposable gift remarks');
  snapshot:=jsonb_build_object('id','SIM-GIFT-'||payment_key::text,'challanNo','SIM-GIFT-'||payment_key::text,'tokenNumber','SIMULATION',
    'paymentCategory','GIFT_TAX','assessmentYear','2025-26','payerName','WS3 disposable payer','payerTin','111111111111',
    'taxpayerName','User 3','taxpayerTin','333333333333','receiptMobile','','receiptEmail','','noticeReference','',
    'paymentRemarks','Disposable gift remarks','giftDetails',bad_payload,'isRepresentativePayment',false,
    'taxZone','—','taxCircle','—','isWithholding',false,'items',lines,'totalAmount',272000,'paymentMethod','BKASH',
    'gatewayTransactionId','SIM-GIFT-'||payment_key::text,'treasuryStatus','INITIATED','taxCreditStatus','NOT_APPLICABLE',
    'createdAt','2025-01-15T00:00:00.000Z','isSimulatedDemo',true);
  payload:=jsonb_build_object('origin','TAXPAY_UI','idempotencyKey',payment_key,'sessionId',session_id,
    'service','GIFT_TAX','amountMinor',27200000,'details',jsonb_build_object(
      'sampleOnly',true,'payerId','user1','payerMode','OTHER','payerName','WS3 disposable payer','payerTin','111111111111',
      'taxpayerName','User 3','taxpayerTin','333333333333','assessmentYear','2025-26','receiptReference','SIM-GIFT-'||payment_key::text,
      'receiptMobile','','receiptEmail','','noticeReference','','challanRemarks','Disposable gift remarks','paymentMethod','BKASH',
      'giftDetails',bad_payload,'receiptLines',lines,
      'lines',jsonb_build_array(jsonb_build_object('beneficiary','SAVED_TIN:333333333333','category','GIFT_TAX','assessmentYear','2025-26','amountMinor',27200000)),
      'receiptSnapshot',snapshot));
  IF taxpay_guest_private.is_saved_tax_recipient_line('GIFT_TAX',27200000,payload) IS DISTINCT FROM true
    OR taxpay_guest_private.is_saved_tax_recipient_line('GIFT_TAX',27200000,jsonb_set(payload,'{details,giftDetails,donor,tin}','"222222222222"')) IS DISTINCT FROM false
  THEN RAISE EXCEPTION 'Saved Gift validation failed'; END IF;
  payment:=public.taxpay_demo_story1_submit(payer_hash,payload);
  payment_id:=(payment->>'id')::uuid;
  event3:=payment_id::text||':legacy:1';
  notice2:=public.taxpay_demo_received_notice_state(recipient2_hash,'list');
  notice3:=public.taxpay_demo_received_notice_state(recipient3_hash,'list');
  IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(notice3->'items') a
       WHERE a->>'eventId'=event3 AND a->>'recipientTin'='333333333333' AND a->>'serviceCode'='GIFT_TAX'
       AND a->>'amountMinor'='27200000' AND a->>'allocationId' IS NULL)
     OR EXISTS(SELECT 1 FROM jsonb_array_elements(notice2->'items') a WHERE a->>'paymentId'=payment_id::text)
  THEN RAISE EXCEPTION 'Gift donor versus donee eligibility failed'; END IF;
  IF public.taxpay_demo_received_payment_certificate(recipient3_hash,payment_id) IS NOT NULL
  THEN RAISE EXCEPTION 'Gift sample unexpectedly produced a certificate'; END IF;
  denied:=false;
  BEGIN PERFORM public.taxpay_demo_received_notice_state(payer_hash,'dismiss',event3);
  EXCEPTION WHEN SQLSTATE '42501' THEN denied:=true; END;
  IF NOT denied THEN RAISE EXCEPTION 'Gift payer gained recipient state access'; END IF;
  RAISE NOTICE 'PASS actual preview capability RPC, recipient certificate isolation, independent popup state and saved Return/Gift recipients';
END;
$demo_recipient_notice$;
-- Keep the disposable fixture only for the subsequent loopback Edge test.
COMMIT;
