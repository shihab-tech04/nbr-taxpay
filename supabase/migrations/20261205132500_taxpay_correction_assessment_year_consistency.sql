-- G02 SQL-09: align changed assessment-year validation with the existing
-- G04 read-model normalization. No new tax rule, no history rewrite, no ACL change.
BEGIN;
DO $align$
DECLARE r record; oid0 regprocedure; olddef text; newdef text; beforemeta jsonb; aftermeta jsonb;
BEGIN
 FOR r IN SELECT * FROM (VALUES
  ('payment_sync.authenticated_correction_projection(public.taxpay_correction_inquiries,uuid,jsonb)',$old$IF v_new !~ '^[0-9]{4}-([0-9]{2}|[0-9]{4})$' THEN RAISE EXCEPTION 'INVALID_CORRECTION_REQUEST'; END IF;$old$,$new$IF taxpay_guest_private.g04_ay(v_new) IS NULL THEN RAISE EXCEPTION 'INVALID_CORRECTION_REQUEST'; END IF;$new$),
  ('payment_sync.authenticated_typed_office_projection(jsonb)',$old$(v_new_year IS DISTINCT FROM v_year AND v_new_year !~ ('^[0-9]{4}-([0-9]{2}|[0-9]{4})'||chr(36)))$old$,$new$(v_new_year IS DISTINCT FROM v_year AND taxpay_guest_private.g04_ay(v_new_year) IS NULL)$new$),
  ('public.taxpay_demo_correction_office_initiation(jsonb)',$old$(v_new_year IS DISTINCT FROM v_year AND v_new_year !~ ('^[0-9]{4}-([0-9]{2}|[0-9]{4})'||chr(36)))$old$,$new$(v_new_year IS DISTINCT FROM v_year AND taxpay_guest_private.g04_ay(v_new_year) IS NULL)$new$),
  ('public.taxpay_demo_correction_office_decision(jsonb)',$old$ insert into taxpay_guest_private.story_correction_decisions(message_id,request_id,officer_uid,officer_role,action,command,resulting_state)$old$,$new$ if v_next='APPROVED' and v_row.payment_id is not null and v_row.office_initiation is null
    and v_row.current_year is distinct from v_row.proposed_year
    and taxpay_guest_private.g04_ay(v_row.proposed_year) is null then
   raise exception 'INVALID_CORRECTION_REQUEST';
 end if;
 insert into taxpay_guest_private.story_correction_decisions(message_id,request_id,officer_uid,officer_role,action,command,resulting_state)$new$)
 ) v(signature,old_text,new_text)
 LOOP
  oid0:=r.signature::regprocedure;
  SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,'volatility',provolatile,'config',proconfig)
   INTO beforemeta FROM pg_proc WHERE oid=oid0;
  olddef:=pg_get_functiondef(oid0);
  IF length(olddef)-length(replace(olddef,r.old_text,''))<>length(r.old_text) THEN
   RAISE EXCEPTION 'G02_AY_BASELINE_MISMATCH: %',r.signature;
  END IF;
  newdef:=replace(olddef,r.old_text,r.new_text);
  EXECUTE newdef;
  SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,'volatility',provolatile,'config',proconfig)
   INTO aftermeta FROM pg_proc WHERE oid=oid0;
  IF beforemeta IS DISTINCT FROM aftermeta OR pg_get_functiondef(oid0) IS DISTINCT FROM newdef THEN
   RAISE EXCEPTION 'G02_AY_SECURITY_METADATA_DRIFT: %',r.signature;
  END IF;
 END LOOP;
END;
$align$;
COMMIT;
