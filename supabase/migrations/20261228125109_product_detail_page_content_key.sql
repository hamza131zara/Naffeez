-- Product detail page global settings. The database already records this
-- migration version; keep the tracked SQL aligned with the applied constraint.
-- Preserve UUID-based per-product display settings keys.

alter table public.storefront_content
  drop constraint if exists storefront_content_key_check;

alter table public.storefront_content
  add constraint storefront_content_key_check
  check (
    key = any (array[
      'announcement'::text,
      'homepage_campaign'::text,
      'social_links'::text,
      'homepage_sections'::text,
      'category_size_guides'::text,
      'homepage_experience'::text,
      'store_navigation'::text,
      'product_detail_page'::text
    ])
    or key ~ '^product_display_settings:[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$'
  );
