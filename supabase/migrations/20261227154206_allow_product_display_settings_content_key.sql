-- Product-specific storefront display flags are stored as one row per product.
-- Keep fixed CMS keys allowlisted while permitting only correctly formatted product UUID suffixes.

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
      'store_navigation'::text
    ])
    or key ~ '^product_display_settings:[0-9A-Fa-f]{8}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{4}-[0-9A-Fa-f]{12}$'
  );
