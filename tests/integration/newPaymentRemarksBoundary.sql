-- Disposable acceptance: actual capability RPC, Unicode boundaries, exact replay.
BEGIN;
DO $remarks$
DECLARE
  payer jsonb; recipient2 jsonb; recipient3 jsonb;
  payer_hash text; recipient2_hash text; recipient3_hash text;
  session_id uuid; list_id uuid; payment_key uuid:=gen_random_uuid();
  lines jsonb; allocations jsonb; snapshot jsonb; payload jsonb;
  candidate jsonb; response jsonb; stage jsonb; v_key uuid; n int; note text;
BEGIN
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

  FOR n IN 449..451 LOOP
    v_key:=gen_random_uuid();
    note:=repeat('ব',n-2)||chr(10)||'😀';
    candidate:=jsonb_set(jsonb_set(payload,'{idempotencyKey}',to_jsonb(v_key::text)),
      '{details,challanRemarks}',to_jsonb(note));
    candidate:=jsonb_set(jsonb_set(candidate,'{details,receiptReference}',to_jsonb('SIM-'||v_key::text)),
      '{details,receiptSnapshot,challanNo}',to_jsonb('SIM-'||v_key::text));
    IF n<=450 THEN
      stage:=public.taxpay_demo_story1_initiate(payer_hash,candidate);
      response:=public.taxpay_demo_story1_submit(payer_hash,candidate);
      IF response->>'id' IS DISTINCT FROM stage->>'id'
        OR (SELECT data#>>'{details,challanRemarks}' FROM demo_payment.story_payments WHERE idempotency_key=v_key) IS DISTINCT FROM note
      THEN RAISE EXCEPTION 'REMARKS_ROUNDTRIP_FAILED_%',n; END IF;
      IF public.taxpay_demo_story1_submit(payer_hash,candidate)->>'replayed' IS DISTINCT FROM 'true'
      THEN RAISE EXCEPTION 'REMARKS_REPLAY_FAILED'; END IF;
    ELSE
      BEGIN
        PERFORM public.taxpay_demo_story1_initiate(payer_hash,candidate);
        RAISE EXCEPTION 'REMARKS_451_STAGE_ACCEPTED';
      EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'CHALLAN_REMARKS_TOO_LONG' THEN RAISE; END IF; END;
      BEGIN
        PERFORM public.taxpay_demo_story1_submit(payer_hash,candidate);
        RAISE EXCEPTION 'REMARKS_451_SUBMIT_ACCEPTED';
      EXCEPTION WHEN OTHERS THEN IF SQLERRM<>'CHALLAN_REMARKS_TOO_LONG' THEN RAISE; END IF; END;
      IF EXISTS(SELECT 1 FROM demo_payment.story_payments WHERE idempotency_key=v_key)
        OR EXISTS(SELECT 1 FROM demo_payment.story_payment_initiations WHERE idempotency_key=v_key)
      THEN RAISE EXCEPTION 'REJECTED_REMARKS_PERSISTED'; END IF;
      -- Privileged historical fixture only: model an initiation created before
      -- the UI boundary changed; the existing 4000-char storage contract remains.
      INSERT INTO demo_payment.story_payment_initiations(idempotency_key,session_id,service_code,amount_minor,data,status)
      VALUES(v_key,session_id,'OTHER_TAX_PAYMENT',5000,candidate,'SIMULATED_INITIATED');
      stage:=public.taxpay_demo_story1_initiate(payer_hash,candidate);
      response:=public.taxpay_demo_story1_submit(payer_hash,candidate);
      IF stage->>'replayed' IS DISTINCT FROM 'true' OR stage->>'id' IS DISTINCT FROM response->>'id'
        OR (SELECT data#>>'{details,challanRemarks}' FROM demo_payment.story_payments WHERE idempotency_key=v_key) IS DISTINCT FROM note
        OR public.taxpay_demo_story1_submit(payer_hash,candidate)->>'replayed' IS DISTINCT FROM 'true'
      THEN RAISE EXCEPTION 'HISTORICAL_REMARKS_REPLAY_FAILED'; END IF;
    END IF;
  END LOOP;
  RAISE NOTICE 'M04_NEW_REMARKS_BOUNDARY_449_450_451_AND_HISTORICAL_REPLAY_PASS';
END;
$remarks$;
ROLLBACK;
