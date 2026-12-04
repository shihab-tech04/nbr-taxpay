-- Supabase local startup applies the ordered migrations before this contract check.
-- Verify the actual source migration and its projection are present; never reapply it.
\set ON_ERROR_STOP on
DO $assert$
BEGIN
  IF (SELECT count(*) FROM supabase_migrations.schema_migrations WHERE version='20261204130000') <> 1 THEN
    RAISE EXCEPTION 'Direct Super Admin correction migration is not installed by the ordered chain';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema='taxpay_guest_private' AND table_name='story_correction_requests'
      AND column_name='applied_correction' AND data_type='jsonb'
  ) OR NOT EXISTS (
    SELECT 1 FROM pg_catalog.pg_constraint
    WHERE conrelid='taxpay_guest_private.story_correction_requests'::regclass
      AND conname='story_applied_correction_shape'
  ) THEN
    RAISE EXCEPTION 'Direct correction projection is missing from the installed source migration';
  END IF;
END;
$assert$;
