-- R11: allow the existing append-only importer to serialize credit validation
-- without UPDATE privileges on immutable source payment evidence.
CREATE OR REPLACE FUNCTION public.taxpay_external_credit_validate()
RETURNS trigger LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = ''
AS $function$
DECLARE
  original_owner uuid;
  original_minor bigint;
  existing_minor numeric;
BEGIN
  -- The existing importer uses READ COMMITTED. A transaction with a fixed
  -- snapshot cannot safely re-read the accumulated credits after waiting.
  IF current_setting('transaction_isolation') NOT IN ('read committed','read uncommitted') THEN
    RAISE EXCEPTION 'External credit import requires READ COMMITTED' USING ERRCODE='25000';
  END IF;
  -- Transaction-scoped, allocation-specific serialization. Unlike FOR UPDATE,
  -- this requires no UPDATE privilege and does not mutate source evidence.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(
    'taxpay_external_credit:' || NEW.payment_record_id::text, 0));
  SELECT owner_uid, amount_minor INTO original_owner, original_minor
    FROM public.taxpay_external_payment_records
    WHERE id=NEW.payment_record_id;
  IF original_owner IS NULL OR original_owner IS DISTINCT FROM NEW.owner_uid THEN
    RAISE EXCEPTION 'External credit owner/payment mismatch';
  END IF;
  SELECT coalesce(sum(credited_amount_minor),0) INTO existing_minor
    FROM public.taxpay_external_credit_postings WHERE payment_record_id=NEW.payment_record_id;
  IF existing_minor + NEW.credited_amount_minor > original_minor THEN
    RAISE EXCEPTION 'External credit exceeds recorded source amount';
  END IF;
  RETURN NEW;
END;
$function$;
-- CREATE OR REPLACE preserves the existing function ACL and trigger binding.
