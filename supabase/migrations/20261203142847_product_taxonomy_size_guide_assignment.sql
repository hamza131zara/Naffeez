-- Phase 4.2I: richer product taxonomy and explicitly assigned size charts.
-- Existing category.parent_id already supports parent/subcategory nesting.

alter table public.products
  add column if not exists product_type text null;

alter table public.products
  add column if not exists size_guide_slug text null;

alter table public.products
  drop constraint if exists products_product_type_check;

alter table public.products
  add constraint products_product_type_check
  check (product_type is null or product_type in ('stuff', 'styles', 'variant'));

create index if not exists products_environment_size_guide_idx
  on public.products (deployment_environment, size_guide_slug)
  where size_guide_slug is not null;

comment on column public.products.product_type is
  'Admin-defined product classification: stuff, styles or variant.';
comment on column public.products.size_guide_slug is
  'Optional key in the deployment-scoped category_size_guides storefront setting. When null, the assigned category guide is used.';
