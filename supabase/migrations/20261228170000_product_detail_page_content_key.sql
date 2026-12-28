-- Store product detail page presentation and recommendation settings in the
-- existing environment-scoped, public-read/admin-write storefront content table.

alter table public.storefront_content
  drop constraint if exists storefront_content_key_check;

alter table public.storefront_content
  add constraint storefront_content_key_check
  check (key = any (array[
    'announcement'::text,
    'homepage_campaign'::text,
    'social_links'::text,
    'homepage_sections'::text,
    'category_size_guides'::text,
    'homepage_experience'::text,
    'store_navigation'::text,
    'product_detail_page'::text
  ]));
