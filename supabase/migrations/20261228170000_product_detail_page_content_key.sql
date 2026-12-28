-- Add a separately managed, environment-scoped Product Detail Page settings record.
-- Existing storefront content remains unchanged; the new key uses the existing RLS/service-role model.

alter table public.storefront_content
  drop constraint if exists storefront_content_key_check;

alter table public.storefront_content
  add constraint storefront_content_key_check
  check (key in (
    'announcement',
    'homepage_campaign',
    'social_links',
    'homepage_sections',
    'category_size_guides',
    'homepage_experience',
    'product_detail_page'
  ));
