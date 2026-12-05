-- R10: original simulation recipient reports only. Existing V2 and ordinary correction contracts remain unchanged.
BEGIN;
ALTER TABLE taxpay_guest_private.story_correction_requests DROP CONSTRAINT story_correction_requests_review_state_check;
ALTER TABLE taxpay_guest_private.story_correction_requests ADD CONSTRAINT story_correction_requests_review_state_check CHECK(review_state IN ('PENDING_OFFICER','MAKER_ACKNOWLEDGED','REVIEWER_VERIFIED','APPROVER_CLOSED','APPROVED','REJECTED'));
ALTER TABLE taxpay_guest_private.story_correction_decisions DROP CONSTRAINT story_correction_decisions_officer_role_check;
ALTER TABLE taxpay_guest_private.story_correction_decisions ADD CONSTRAINT story_correction_decisions_officer_role_check CHECK(officer_role IN ('MAKER','REVIEWER','APPROVER','SUPER_ADMIN'));
CREATE FUNCTION public.taxpay_demo_original_report_decide(p_command jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $report$
DECLARE v_request uuid; v_message uuid; v_actor uuid; v_action text; v_reason text; v_expected text; v_next text;
 v_row taxpay_guest_private.story_correction_requests%rowtype; v_prior taxpay_guest_private.story_correction_decisions%rowtype;
BEGIN
 IF p_command->>'schemaVersion' IS DISTINCT FROM '1.0.0' OR p_command->>'origin' IS DISTINCT FROM 'OFFICE_SQL'
 OR p_command->>'sourceProject' IS DISTINCT FROM 'original' OR p_command->>'simulationOnly' IS DISTINCT FROM 'true'
 OR p_command->>'commandType' IS DISTINCT FROM 'CORRECTION_REVIEW' OR p_command->>'officerRole' IS DISTINCT FROM 'SUPER_ADMIN'
 THEN RAISE EXCEPTION 'INVALID_ORIGINAL_REPORT_COMMAND'; END IF;
 v_request:=(p_command->>'requestId')::uuid; v_message:=(p_command->>'messageId')::uuid;
 v_actor:=(p_command->>'officerUid')::uuid; v_action:=p_command->>'action'; v_reason:=btrim(p_command->>'reason'); v_expected:=p_command->>'expectedReviewState';
 -- Identity is the existing Office primary administrator already verified by the Office SQL contract.
 IF v_request IS NULL OR v_message IS NULL OR v_actor IS DISTINCT FROM 'a05f8fc6-a134-4a43-9b94-54881d858783'::uuid
 OR v_reason IS NULL OR length(v_reason) NOT BETWEEN 5 AND 1000 OR NOT coalesce(v_action IN ('APPROVE','REJECT'),false)
 THEN RAISE EXCEPTION 'INVALID_ORIGINAL_REPORT_ACTION'; END IF;
 SELECT * INTO v_row FROM taxpay_guest_private.story_correction_requests WHERE id=v_request AND case_kind='UNSOLICITED_PAYMENT_REPORT' FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ORIGINAL_REPORT_NOT_FOUND'; END IF;
 SELECT * INTO v_prior FROM taxpay_guest_private.story_correction_decisions WHERE message_id=v_message;
 IF FOUND THEN
   IF v_prior.command IS DISTINCT FROM p_command THEN RAISE EXCEPTION 'ORIGINAL_REPORT_DECISION_CONFLICT'; END IF;
   RETURN jsonb_build_object('messageId',v_message,'stored',true,'reviewState',v_prior.resulting_state);
 END IF;
 IF v_expected IS DISTINCT FROM v_row.review_state OR v_row.review_state NOT IN ('PENDING_OFFICER','MAKER_ACKNOWLEDGED','REVIEWER_VERIFIED')
 THEN RAISE EXCEPTION 'ORIGINAL_REPORT_REVIEW_SEQUENCE_MISMATCH'; END IF;
 v_next:=CASE WHEN v_action='APPROVE' THEN 'APPROVED' ELSE 'REJECTED' END;
 INSERT INTO taxpay_guest_private.story_correction_decisions(message_id,request_id,officer_uid,officer_role,action,command,resulting_state)
 VALUES(v_message,v_request,v_actor,'SUPER_ADMIN',v_action,p_command,v_next);
 UPDATE taxpay_guest_private.story_correction_requests SET office_sync_state='ACKNOWLEDGED',
 office_ack_at=coalesce(office_ack_at,now()),review_state=v_next,review_updated_at=now(),review_reason=v_reason WHERE id=v_request;
 RETURN jsonb_build_object('messageId',v_message,'stored',true,'reviewState',v_next);
END;
$report$;
REVOKE ALL ON FUNCTION public.taxpay_demo_original_report_decide(jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.taxpay_demo_original_report_decide(jsonb) TO service_role;
COMMIT;
