alter table public.storefront_content
  drop constraint if exists storefront_content_key_check;

alter table public.storefront_content
  add constraint storefront_content_key_check
  check (key in (
    'announcement',
    'homepage_campaign',
    'social_links',
    'homepage_sections',
    'category_size_guides'
  ));
