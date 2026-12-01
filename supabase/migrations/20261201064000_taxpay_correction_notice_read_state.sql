BEGIN;
-- ACT-02: only an existing, owner-scoped correction event may change read state.
-- Preserve the historical read RPC and all event/decision data.
CREATE OR REPLACE FUNCTION public.taxpay_demo_correction_notice_set_read(p_capability_hash text,p_event_id text,p_is_read boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $read$
DECLARE v_demo text;
BEGIN
 IF p_is_read IS NULL THEN RAISE EXCEPTION 'INVALID_CORRECTION_NOTICE_STATE'; END IF;
 v_demo:=taxpay_guest_private.correction_notice_owner(p_capability_hash);
 IF NOT EXISTS(SELECT 1 FROM taxpay_guest_private.story_correction_notice_events e WHERE e.demo_id=v_demo AND e.event_id=p_event_id) THEN
   RAISE EXCEPTION 'CORRECTION_NOTICE_NOT_FOUND';
 END IF;
 IF p_is_read THEN
   INSERT INTO taxpay_guest_private.story_correction_notice_reads(demo_id,event_id) VALUES(v_demo,p_event_id) ON CONFLICT DO NOTHING;
 ELSE
   DELETE FROM taxpay_guest_private.story_correction_notice_reads WHERE demo_id=v_demo AND event_id=p_event_id;
 END IF;
 RETURN jsonb_build_object('eventId',p_event_id,'isRead',p_is_read);
END;
$read$;
REVOKE ALL ON FUNCTION public.taxpay_demo_correction_notice_set_read(text,text,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.taxpay_demo_correction_notice_set_read(text,text,boolean) TO service_role;
COMMIT;
