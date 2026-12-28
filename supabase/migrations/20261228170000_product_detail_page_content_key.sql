-- Store product detail page presentation and recommendation settings in the
-- existing environment-scoped, public-read/admin-write storefront content table.
-- Preserve the existing per-product display settings key family as well.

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
