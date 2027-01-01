-- Phase 1 forward-fix: grant column-level SELECT on non-private Phase 1 metadata columns
-- of public.listings to anon and authenticated (private lat/lng remain excluded).
grant select (
  region_original,
  province_code,
  region_resolution_status,
  region_catalog_version,
  unit_weight_kg_override,
  conversion_source,
  weight_precision
) on public.listings to anon, authenticated;
