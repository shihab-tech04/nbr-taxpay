-- Disposable PostgreSQL only: real source inserts, capability reads, rollback.
BEGIN;
CREATE TEMP TABLE v5_payer_history_ranking_rows (payer text, row_data jsonb) ON COMMIT DROP;
DO $v5_payer_history$
DECLARE
  c record; login jsonb; other_login jsonb; owner_hash text; other_hash text;
  session_id uuid; payment_key uuid; payment_id uuid; list_id uuid;
  head jsonb; allocation jsonb; snapshot jsonb; payload jsonb; result jsonb;
  projected jsonb; immutable_source jsonb;
BEGIN
  other_login:=public.taxpay_demo_profile_login('user30','user30');
  other_hash:=encode(extensions.digest(convert_to(other_login->>'capability','UTF8'),'sha256'),'hex');
  FOR c IN SELECT * FROM (VALUES
    ('user2','User 2','222222222222','222222222222','User 2','SELF',3,'user2'),
    ('user2','User 2','2222222222222','2222222222222','User 2','SELF',5,'user2'),
    ('user19','Taxpayer Account 19','909000000019','909000000019','Taxpayer Account 19','SELF',5,'user19'),
    ('user19','Taxpayer Account 19','9000000000019','9000000000019','Taxpayer Account 19','SELF',5,'user19'),
    ('user19','Taxpayer Account 19','909000000019','000000000018','External QA recipient','OTHER',5,'SAVED_TIN:000000000018')
  ) AS cases(payer,payer_name,payer_tin,tin,recipient_name,mode,contract,recipient) LOOP
    login:=public.taxpay_demo_profile_login(c.payer,c.payer);
    owner_hash:=encode(extensions.digest(convert_to(login->>'capability','UTF8'),'sha256'),'hex');
    session_id:=(login->>'paymentSessionId')::uuid;
    payment_key:=gen_random_uuid();
    IF c.mode='OTHER' THEN
      list_id:=(public.taxpay_guest_beneficiary_create_list(owner_hash,'V5 projection acceptance')->>'id')::uuid;
      IF public.taxpay_guest_beneficiary_add(owner_hash,list_id,
        jsonb_build_array(jsonb_build_object('tin',c.tin,'display_name',c.recipient_name)))<>1
      THEN RAISE EXCEPTION 'V5_TEST_SAVED_RECIPIENT_FAILED'; END IF;
    END IF;
    head:=jsonb_build_object('headId',121,'economicCode','64','headNameEn','Advance Tax',
      'serviceCode','ADVANCE_TAX','isWithholding',false,'taxAmount',15,'penaltyAmount',0,
      'surchargeAmount',0,'interestAmount',0,'totalAmount',15);
    allocation:=jsonb_build_object('allocationId','v5-history-'||payment_key::text,'taxpayerTin',c.tin,
      'taxpayerName',c.recipient_name,'headId',121,'assessmentYear','2026-27','amountMinor',1500,
      'serviceCode','ADVANCE_TAX','isWithholding',false);
    snapshot:=jsonb_build_object('challanNo','SIM-'||payment_key::text,'paymentCategory','OTHER_TAX_PAYMENT',
      'totalAmount',15,'payerName',c.payer_name,'payerTin',c.payer_tin,'taxpayerTin',c.tin,
      'assessmentYear','2026-27','items',jsonb_build_array(head),'isSimulatedDemo',true,
      'allocationItems',jsonb_build_array(jsonb_build_object('allocationId',allocation->>'allocationId',
        'taxpayerTin',c.tin,'taxpayerName',c.recipient_name,'assessmentYear','2026-27','amountMinor',1500,
        'paymentServiceEn','Advance Tax','paymentServiceBn','Advance Tax','economicCode','64')));
    payload:=jsonb_build_object('origin','TAXPAY_UI','service','OTHER_TAX_PAYMENT','idempotencyKey',payment_key,
      'sessionId',session_id,'amountMinor',1500,'details',jsonb_build_object('combinedPayment',true,
        'allocationContractVersion',c.contract,'allocationCount',1,'taxpayerCount',1,'payerId',c.payer,
        'payerMode',c.mode,'payerName',c.payer_name,'payerTin',c.payer_tin,'taxpayerTin',c.tin,
        'receiptReference','SIM-'||payment_key::text,'paymentChannel','NOW','paymentMethod','BKASH',
        'totalAmount',15,'assessmentYear','2026-27','lines',jsonb_build_array(head),
        'receiptLines',jsonb_build_array(head),'allocations',jsonb_build_array(allocation),'receiptSnapshot',snapshot));
    result:=public.taxpay_demo_story1_submit(owner_hash,payload);
    payment_id:=(result->>'id')::uuid;
    IF result->>'status' IS DISTINCT FROM 'SIMULATED_SUCCESS' THEN RAISE EXCEPTION 'V5_TEST_PAYMENT_NOT_SAVED'; END IF;
    SELECT to_jsonb(p) INTO immutable_source FROM demo_payment.story_payments p WHERE p.id=payment_id;
    SELECT value INTO projected FROM jsonb_array_elements(public.taxpay_demo_story1_history_page(owner_hash,'payer',null,null,100))
      WHERE value->>'transactionId'=payment_id::text;
    IF projected->>'payer' IS DISTINCT FROM c.payer OR projected->>'totalMinor' IS DISTINCT FROM '1500'
       OR projected->>'simulationOnly' IS DISTINCT FROM 'true'
       OR projected->'allocations' IS DISTINCT FROM jsonb_build_array(jsonb_build_object(
         'id',allocation->>'allocationId','lineNo',1,'beneficiary',c.recipient,
         'category','ADVANCE_TAX','headId',121,'economicCode','64','assessmentYear','2026-27','amountMinor',1500))
    THEN RAISE EXCEPTION 'V5_PAYER_HISTORY_ALLOCATION_MISMATCH_%_% expected=% actual=% stored=%',c.payer,c.contract,
      jsonb_build_object('payer',c.payer,'totalMinor',1500,'simulationOnly',true,'allocations',jsonb_build_array(jsonb_build_object(
        'id',allocation->>'allocationId','lineNo',1,'beneficiary',c.recipient,'category','ADVANCE_TAX',
        'headId',121,'economicCode','64','assessmentYear','2026-27','amountMinor',1500))),
      projected,immutable_source->'data'; END IF;
    INSERT INTO v5_payer_history_ranking_rows(payer,row_data)
      VALUES(c.payer,jsonb_build_object('state',projected->'state','createdAt',projected->'createdAt',
        'allocations',(SELECT jsonb_agg(jsonb_build_object('headId',a->'headId','economicCode',a->'economicCode'))
          FROM jsonb_array_elements(projected->'allocations') a)));
    IF EXISTS(SELECT 1 FROM jsonb_array_elements(public.taxpay_demo_story1_history_page(other_hash,'payer',null,null,100))
        WHERE value->>'transactionId'=payment_id::text)
    THEN RAISE EXCEPTION 'V5_CROSS_OWNER_HISTORY_LEAK'; END IF;
    IF (SELECT to_jsonb(p) FROM demo_payment.story_payments p WHERE p.id=payment_id) IS DISTINCT FROM immutable_source
    THEN RAISE EXCEPTION 'V5_HISTORY_MUTATED_PAYMENT'; END IF;
  END LOOP;
  IF has_function_privilege('anon','public.taxpay_demo_story1_history_page(text,text,timestamptz,uuid,integer)','EXECUTE')
     OR has_function_privilege('authenticated','public.taxpay_demo_story1_history_page(text,text,timestamptz,uuid,integer)','EXECUTE')
     OR NOT has_function_privilege('service_role','public.taxpay_demo_story1_history_page(text,text,timestamptz,uuid,integer)','EXECUTE')
  THEN RAISE EXCEPTION 'V5_HISTORY_GRANTS_CHANGED'; END IF;
  RAISE NOTICE 'PASS: v3/v5 payer projection, 12/13-digit aliases, saved external TIN, exact source amounts and AY, owner isolation, grants and immutable source';
END
$v5_payer_history$;
SELECT 'M02_RANKING_JSON:' || jsonb_agg(jsonb_build_object('payer',payer,'rows',rows) ORDER BY payer)::text
FROM (SELECT payer,jsonb_agg(row_data ORDER BY row_data->>'createdAt') AS rows FROM v5_payer_history_ranking_rows GROUP BY payer) groups;
ROLLBACK;
