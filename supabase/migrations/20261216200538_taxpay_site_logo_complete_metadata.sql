-- Preserve the existing custom-logo/fallback contract and dimension/path validation.
-- NULL in a CHECK expression otherwise passes as UNKNOWN; no existing rows are rewritten.
ALTER TABLE public.taxpay_site_logo
  ADD CONSTRAINT taxpay_site_logo_complete_metadata
  CHECK (num_nonnulls(image_path, image_width, image_height) IN (0,3));