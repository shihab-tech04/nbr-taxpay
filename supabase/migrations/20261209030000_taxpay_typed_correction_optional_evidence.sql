-- Forward-only typed correction evidence compatibility. Preserve all historical migrations.
BEGIN;
ALTER TABLE payment_sync.office_initiated_correction_inbox ALTER COLUMN evidence_note DROP NOT NULL;
ALTER TABLE payment_sync.office_initiated_correction_inbox ADD CONSTRAINT taxpay_office_evidence_or_typed
 CHECK (evidence_note IS NOT NULL OR typed_command IS NOT NULL);
-- Alter exactly the existing validation anchors, preserving later AY validation,
-- function ownership, privileges and every other part of the installed receiver.
DO $compat$
DECLARE r record; oid0 regprocedure; olddef text; newdef text; beforemeta jsonb; aftermeta jsonb;
BEGIN
 FOR r IN SELECT * FROM (VALUES
 ('public.taxpay_correction_receive_office_initiation(jsonb)',
 $old$    OR v_note IS NULL OR char_length(btrim(v_note)) NOT BETWEEN 10 AND 2000
    OR octet_length(v_note)>8000 OR v_role NOT IN ('MAKER','APPROVER','SUPER_ADMIN') THEN$old$,
 $new$    OR (v_note IS NULL AND NOT (p_command ? 'typedCorrection'))
    OR (v_note IS NOT NULL AND (char_length(btrim(v_note)) NOT BETWEEN 10 AND 2000 OR octet_length(v_note)>8000))
    OR octet_length(v_reason)>4000 OR v_role NOT IN ('MAKER','APPROVER','SUPER_ADMIN') THEN$new$),
 ('public.taxpay_demo_correction_office_initiation(jsonb)',
 $old$ or v_outcome is null or length(v_outcome) not between 10 and 600 or v_evidence is null
 or length(btrim(v_evidence)) not between 10 and 2000 or octet_length(v_evidence)>8000 then raise exception 'INVALID_OFFICE_INITIATION'; end if;$old$,
 $new$ or v_outcome is null or length(v_outcome) not between 10 and 600
 or (v_evidence is null and not (p_command ? 'typedCorrection'))
 or (v_evidence is not null and (length(btrim(v_evidence)) not between 10 and 2000 or octet_length(v_evidence)>8000))
 or octet_length(v_reason)>4000 then raise exception 'INVALID_OFFICE_INITIATION'; end if;$new$)
 ) v(signature,old_text,new_text)
 LOOP
  oid0:=r.signature::regprocedure;
  SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,'volatility',provolatile,'config',proconfig)
   INTO beforemeta FROM pg_proc WHERE oid=oid0;
  olddef:=pg_get_functiondef(oid0);
  IF length(olddef)-length(replace(olddef,r.old_text,''))<>length(r.old_text) THEN
   RAISE EXCEPTION 'TYPED_EVIDENCE_BASELINE_MISMATCH: %',r.signature;
  END IF;
  newdef:=replace(olddef,r.old_text,r.new_text);
  EXECUTE newdef;
  SELECT jsonb_build_object('owner',proowner,'acl',proacl::text,'security',prosecdef,'volatility',provolatile,'config',proconfig)
   INTO aftermeta FROM pg_proc WHERE oid=oid0;
  IF beforemeta IS DISTINCT FROM aftermeta OR pg_get_functiondef(oid0) IS DISTINCT FROM newdef THEN
   RAISE EXCEPTION 'TYPED_EVIDENCE_METADATA_DRIFT: %',r.signature;
  END IF;
 END LOOP;
END;
$compat$;
COMMIT;
