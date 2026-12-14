-- Allow the admin-managed main navigation to be stored as public storefront content.
-- The saveStoreNavigation action and root layout already use this key; the Staging
-- constraint was missing it, so the Admin form failed at the database boundary.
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
    'store_navigation'::text
  ]));
