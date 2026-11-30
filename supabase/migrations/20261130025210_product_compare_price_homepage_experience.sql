alter table public.products
  add column if not exists compare_at_price_minor bigint;

alter table public.products
  drop constraint if exists products_compare_at_price_gt_base_check;

alter table public.products
  add constraint products_compare_at_price_gt_base_check
  check (compare_at_price_minor is null or compare_at_price_minor > base_price_minor);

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
    'homepage_experience'
  ));
