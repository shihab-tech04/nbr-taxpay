-- G02 SQL-03: exact active ordinary-inquiry replay with the existing
-- authenticated direct INSERT contract. No history deletion or financial writes.
BEGIN;
CREATE FUNCTION payment_sync.deduplicate_ordinary_correction_intake()
RETURNS trigger LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $dedup$
DECLARE v_key jsonb;
BEGIN
 -- The existing parent-binding trigger runs first (alphabetic trigger order).
 -- Legacy Office intake and unsolicited-payment reporting are unaffected.
 IF NEW.origin_system IS DISTINCT FROM 'TAXPAY_SQL' OR NEW.case_kind IS DISTINCT FROM 'CORRECTION_REVIEW'
    OR NEW.office_review_state IS DISTINCT FROM 'PENDING_OFFICER' THEN RETURN NEW; END IF;
 IF auth.uid() IS NULL OR NEW.requester_uid IS DISTINCT FROM auth.uid() THEN
  RAISE EXCEPTION 'AUTHENTICATED_REQUESTER_REQUIRED';
 END IF;
 IF NEW.original_payment_id IS NULL OR NEW.original_payment_kind IS DISTINCT FROM 'TAXPAY_STORY_PAYMENT' THEN
  RAISE EXCEPTION 'CORRECTION_ORIGINAL_PAYMENT_NOT_LINKED';
 END IF;
 -- Lock only the exact normalized payload, not an entire taxpayer account.
 -- Hash collisions can serialize but never merge different payloads.
 v_key:=jsonb_build_array('ordinary-intake',NEW.requester_uid,NEW.original_payment_id,
  NEW.target_allocation_id,NEW.original_reference,btrim(NEW.reason),btrim(NEW.requested_outcome),
  nullif(btrim(NEW.evidence_note),''),NEW.change_kind,btrim(NEW.old_value),btrim(NEW.new_value));
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_key::text,0));
 IF EXISTS(SELECT 1 FROM public.taxpay_correction_inquiries q
   WHERE q.requester_uid=NEW.requester_uid AND q.original_payment_id=NEW.original_payment_id
    AND q.origin_system='TAXPAY_SQL' AND q.case_kind='CORRECTION_REVIEW'
    AND q.office_review_state IN ('PENDING_OFFICER','MAKER_ACKNOWLEDGED','REVIEWER_VERIFIED')
    AND q.target_allocation_id IS NOT DISTINCT FROM NEW.target_allocation_id
    AND q.original_reference=NEW.original_reference AND btrim(q.reason)=btrim(NEW.reason)
    AND btrim(q.requested_outcome)=btrim(NEW.requested_outcome)
    AND nullif(btrim(q.evidence_note),'') IS NOT DISTINCT FROM nullif(btrim(NEW.evidence_note),'')
    AND q.change_kind IS NOT DISTINCT FROM NEW.change_kind
    AND btrim(q.old_value) IS NOT DISTINCT FROM btrim(NEW.old_value)
    AND btrim(q.new_value) IS NOT DISTINCT FROM btrim(NEW.new_value)) THEN
  -- Existing UI requests no INSERT representation; a replay is a successful
  -- no-op, retaining the original inquiry ID, history and single outbox event.
  RETURN NULL;
 END IF;
 RETURN NEW;
END;
$dedup$;
REVOKE ALL ON FUNCTION payment_sync.deduplicate_ordinary_correction_intake() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER taxpay_correction_deduplicate_before_insert
 BEFORE INSERT ON public.taxpay_correction_inquiries
 FOR EACH ROW EXECUTE FUNCTION payment_sync.deduplicate_ordinary_correction_intake();
COMMENT ON FUNCTION payment_sync.deduplicate_ordinary_correction_intake() IS
 'Suppresses exact active ordinary authenticated replays; closed historical requests and genuinely different submissions remain intact. No client-generated key or fuzzy dedup is inferred.';
COMMIT;
