-- R10: active and historical simulation reports use the same direct authorization; the signed Edge binds the source to its own fixed project. No financial writes.
BEGIN;
CREATE OR REPLACE FUNCTION public.taxpay_demo_original_report_decide(p_command jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $report$
DECLARE v_request uuid; v_message uuid; v_actor uuid; v_action text; v_reason text; v_expected text; v_next text;
 v_row taxpay_guest_private.story_correction_requests%rowtype; v_prior taxpay_guest_private.story_correction_decisions%rowtype;
BEGIN
 IF p_command->>'schemaVersion' IS DISTINCT FROM '1.0.0' OR p_command->>'origin' IS DISTINCT FROM 'OFFICE_SQL'
 OR coalesce(p_command->>'sourceProject','') NOT IN ('original','v2') OR p_command->>'simulationOnly' IS DISTINCT FROM 'true'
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

create or replace function public.taxpay_demo_correction_office_decision(p_command jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_request uuid; v_message uuid; v_actor uuid; v_action text; v_role text; v_reason text;
 v_expected text; v_next text; v_row taxpay_guest_private.story_correction_requests%rowtype;
 v_prior taxpay_guest_private.story_correction_decisions%rowtype;
begin
 if p_command->>'schemaVersion' is distinct from '1.0.0' or p_command->>'origin' is distinct from 'OFFICE_SQL'
    or coalesce(p_command->>'sourceProject','') not in ('v2','original') or p_command->>'simulationOnly' is distinct from 'true'
    or p_command->>'commandType' is distinct from 'CORRECTION_REVIEW' then
   raise exception 'INVALID_OFFICE_CORRECTION_COMMAND';
 end if;
 v_request:=(p_command->>'requestId')::uuid;v_message:=(p_command->>'messageId')::uuid;
 v_actor:=(p_command->>'officerUid')::uuid;v_action:=p_command->>'action';v_role:=p_command->>'officerRole';
 v_reason:=btrim(p_command->>'reason');v_expected:=p_command->>'expectedReviewState';
 if v_request is null or v_message is null or v_actor is null or v_reason is null or length(v_reason) not between 5 and 1000
    or not coalesce((v_action='MAKER_ACKNOWLEDGE' and v_role='MAKER')
    or (v_action='REVIEWER_VERIFY' and v_role='REVIEWER')
    or (v_action='APPROVER_CLOSE' and v_role='APPROVER')
    or (v_action='REJECT' and v_role in ('REVIEWER','APPROVER')),false) then
   raise exception 'INVALID_OFFICE_CORRECTION_ACTION';
 end if;
 select * into v_row from taxpay_guest_private.story_correction_requests where id=v_request for update;
 if not found then raise exception 'DEMO_CORRECTION_NOT_FOUND'; end if;
 if p_command->>'sourceProject'='original' and v_row.case_kind<>'UNSOLICITED_PAYMENT_REPORT' then raise exception 'INVALID_OFFICE_CORRECTION_COMMAND'; end if;
 select * into v_prior from taxpay_guest_private.story_correction_decisions where message_id=v_message;
 if found then
   if v_prior.command is distinct from p_command then raise exception 'DEMO_CORRECTION_DECISION_CONFLICT'; end if;
   return jsonb_build_object('messageId',v_message,'stored',true,'reviewState',v_prior.resulting_state);
 end if;
 -- Preserve exact historic replay above, but only the direct Super Admin receiver may create a new report decision.
 if v_row.case_kind='UNSOLICITED_PAYMENT_REPORT' then raise exception 'REPORT_REQUIRES_SUPER_ADMIN'; end if;
 if v_expected is distinct from v_row.review_state or v_row.review_state in ('APPROVER_CLOSED','REJECTED') then
   raise exception 'DEMO_CORRECTION_REVIEW_SEQUENCE_MISMATCH';
 end if;
 v_next:=case
   when v_action='MAKER_ACKNOWLEDGE' and v_row.review_state='PENDING_OFFICER' then 'MAKER_ACKNOWLEDGED'
   when v_action='REVIEWER_VERIFY' and v_row.review_state='MAKER_ACKNOWLEDGED' then 'REVIEWER_VERIFIED'
   when v_action='APPROVER_CLOSE' and v_row.review_state='REVIEWER_VERIFIED' then 'APPROVER_CLOSED'
   when v_action='REJECT' then 'REJECTED' end;
 if v_next is null or exists(select 1 from taxpay_guest_private.story_correction_decisions
    where request_id=v_request and officer_uid=v_actor) then
   raise exception 'DEMO_CORRECTION_OFFICER_SEQUENCE_INVALID';
 end if;
 insert into taxpay_guest_private.story_correction_decisions(message_id,request_id,officer_uid,officer_role,action,command,resulting_state)
 values(v_message,v_request,v_actor,v_role,v_action,p_command,v_next);
 update taxpay_guest_private.story_correction_requests set office_sync_state='ACKNOWLEDGED',
   office_ack_at=coalesce(office_ack_at,now()),review_state=v_next,review_updated_at=now(),review_reason=v_reason
 where id=v_request;
 return jsonb_build_object('messageId',v_message,'stored',true,'reviewState',v_next);
end;
$$;
revoke all on function public.taxpay_demo_correction_office_decision(jsonb) from public,anon,authenticated;
grant execute on function public.taxpay_demo_correction_office_decision(jsonb) to service_role;

COMMIT;
