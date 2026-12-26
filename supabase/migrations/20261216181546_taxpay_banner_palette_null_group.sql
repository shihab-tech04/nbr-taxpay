-- Enforce the existing all-null or complete four-color contract at SQL level.
-- The original hex validation is preserved. No rows are rewritten.
ALTER TABLE public.taxpay_site_banners
  ADD CONSTRAINT taxpay_banner_palette_null_group
  CHECK (num_nonnulls(background_color, heading_color, body_color, outline_color) IN (0,4));