-- Phase 4.2B follow-up — isolate mutable storefront data between Render Staging and Production.
-- The Render Staging and Production services share this Supabase project, so public
-- content and catalogue records must be scoped to the request's deployment environment.

alter table public.categories
  add column deployment_environment text not null default 'production'
    check (deployment_environment in ('production', 'staging'));
alter table public.categories drop constraint if exists categories_slug_key;
alter table public.categories
  add constraint categories_environment_slug_key unique (deployment_environment, slug);

alter table public.products
  add column deployment_environment text not null default 'production'
    check (deployment_environment in ('production', 'staging'));
alter table public.products drop constraint if exists products_slug_key;
alter table public.products
  add constraint products_environment_slug_key unique (deployment_environment, slug);

alter table public.product_variants
  add column deployment_environment text not null default 'production'
    check (deployment_environment in ('production', 'staging'));
alter table public.product_variants drop constraint if exists product_variants_sku_key;
create unique index product_variants_environment_sku_key
  on public.product_variants (deployment_environment, sku)
  where sku is not null;

alter table public.collections
  add column deployment_environment text not null default 'production'
    check (deployment_environment in ('production', 'staging'));
alter table public.collections drop constraint if exists collections_slug_key;
alter table public.collections
  add constraint collections_environment_slug_key unique (deployment_environment, slug);

alter table public.collection_products
  add column deployment_environment text not null default 'production'
    check (deployment_environment in ('production', 'staging'));

alter table public.storefront_content
  add column deployment_environment text not null default 'production'
    check (deployment_environment in ('production', 'staging'));
alter table public.storefront_content drop constraint if exists storefront_content_pkey;
alter table public.storefront_content
  add constraint storefront_content_pkey primary key (key, deployment_environment);

alter table public.journal_articles
  add column deployment_environment text not null default 'production'
    check (deployment_environment in ('production', 'staging'));
alter table public.journal_articles drop constraint if exists journal_articles_slug_key;
alter table public.journal_articles
  add constraint journal_articles_environment_slug_key unique (deployment_environment, slug);

create table public.store_pages (
  id uuid primary key default gen_random_uuid(),
  deployment_environment text not null default 'production'
    check (deployment_environment in ('production', 'staging')),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title text not null check (length(btrim(title)) between 3 and 160),
  meta_description text null check (meta_description is null or length(meta_description) <= 360),
  body_markdown text not null default '' check (length(body_markdown) <= 40000),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  published_at timestamptz null,
  created_by uuid null references auth.users(id) on delete set null,
  updated_by uuid null references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint store_pages_environment_slug_key unique (deployment_environment, slug),
  constraint store_pages_published_timestamp check (status <> 'published' or published_at is not null)
);

create index store_pages_environment_status_idx
  on public.store_pages (deployment_environment, status, published_at desc)
  where status = 'published';

alter table public.store_pages enable row level security;
create policy "Public can read published store pages"
  on public.store_pages for select to anon, authenticated
  using (status = 'published' and published_at is not null and published_at <= now());
revoke all on table public.store_pages from public, anon, authenticated, service_role;
grant select on table public.store_pages to anon, authenticated;
grant select, insert, update, delete on table public.store_pages to service_role;

-- Seed the existing five launch categories into Staging so new staging products
-- can use the same labels without mutating Production's category records.
insert into public.categories (
  name, slug, description, sort_order, is_active, deployment_environment
)
select name, slug, description, sort_order, is_active, 'staging'
from public.categories
where deployment_environment = 'production'
on conflict (deployment_environment, slug) do nothing;

-- New stock RPC verifies that the target variant belongs to the invoking deployment.
create or replace function public.admin_set_variant_inventory_for_environment(
  p_actor_id uuid,
  p_variant_id uuid,
  p_environment text,
  p_quantity_on_hand integer,
  p_low_stock_threshold integer,
  p_reason text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_variant_environment text;
  v_before public.inventory_levels%rowtype;
  v_after public.inventory_levels%rowtype;
  v_previous_quantity integer := 0;
  v_delta integer := 0;
begin
  if p_environment is null or p_environment not in ('production', 'staging') then
    raise exception 'Invalid deployment environment';
  end if;

  if p_actor_id is null or not exists (
    select 1 from private.admin_memberships membership
    where membership.user_id = p_actor_id
      and membership.is_active = true
      and membership.role in ('super_admin', 'admin')
  ) then
    raise exception 'Inventory management permission is required';
  end if;

  select variant.deployment_environment into v_variant_environment
  from public.product_variants variant
  where variant.id = p_variant_id;

  if v_variant_environment is distinct from p_environment then
    raise exception 'The selected variant does not belong to this deployment environment';
  end if;

  if p_quantity_on_hand is null or p_quantity_on_hand < 0
    or p_low_stock_threshold is null or p_low_stock_threshold < 0 then
    raise exception 'Stock quantity and low-stock threshold must be zero or greater';
  end if;

  if length(btrim(coalesce(p_reason, ''))) < 3 or length(p_reason) > 300 then
    raise exception 'Provide an inventory adjustment reason between 3 and 300 characters';
  end if;

  select * into v_before
  from public.inventory_levels level
  where level.variant_id = p_variant_id
  for update;

  if found then
    v_previous_quantity := v_before.quantity_on_hand;
    if p_quantity_on_hand < v_before.quantity_reserved then
      raise exception 'On-hand stock cannot be lower than the currently reserved quantity (%)', v_before.quantity_reserved;
    end if;
    update public.inventory_levels
    set quantity_on_hand = p_quantity_on_hand,
        low_stock_threshold = p_low_stock_threshold,
        updated_at = now()
    where variant_id = p_variant_id
    returning * into v_after;
  else
    insert into public.inventory_levels (
      variant_id, quantity_on_hand, quantity_reserved, low_stock_threshold
    ) values (
      p_variant_id, p_quantity_on_hand, 0, p_low_stock_threshold
    )
    returning * into v_after;
  end if;

  v_delta := p_quantity_on_hand - v_previous_quantity;
  if v_delta <> 0 then
    insert into public.inventory_movements (
      variant_id, movement_type, quantity_delta, reason, actor_id
    ) values (
      p_variant_id, 'manual_adjustment', v_delta, btrim(p_reason), p_actor_id
    );
  end if;

  insert into private.audit_events (
    actor_id, action, entity_type, entity_id, before_json, after_json
  ) values (
    p_actor_id,
    'inventory.adjust',
    'product_variant',
    p_variant_id,
    case when v_before.variant_id is null then null else
      jsonb_build_object(
        'quantity_on_hand', v_before.quantity_on_hand,
        'quantity_reserved', v_before.quantity_reserved,
        'low_stock_threshold', v_before.low_stock_threshold
      )
    end,
    jsonb_build_object(
      'deployment_environment', p_environment,
      'quantity_on_hand', v_after.quantity_on_hand,
      'quantity_reserved', v_after.quantity_reserved,
      'low_stock_threshold', v_after.low_stock_threshold,
      'quantity_delta', v_delta,
      'reason', btrim(p_reason)
    )
  );

  return jsonb_build_object(
    'variant_id', v_after.variant_id,
    'quantity_on_hand', v_after.quantity_on_hand,
    'quantity_reserved', v_after.quantity_reserved,
    'low_stock_threshold', v_after.low_stock_threshold,
    'is_in_stock', v_after.is_in_stock,
    'updated_at', v_after.updated_at
  );
end;
$$;

revoke all on function public.admin_set_variant_inventory_for_environment(uuid, uuid, text, integer, integer, text)
  from public, anon, authenticated;
grant execute on function public.admin_set_variant_inventory_for_environment(uuid, uuid, text, integer, integer, text)
  to service_role;

-- The legacy RPC would bypass environment matching. Remove its service-role grant;
-- application mutations must use the scoped replacement above.
revoke execute on function public.admin_set_variant_inventory(uuid, uuid, integer, integer, text)
  from service_role;


-- The website uses one Supabase project for both Render services. Keep owner-only
-- business/payment configuration separate as well, so staging edits never alter
-- Production's private configuration.
alter table private.store_settings
  add column deployment_environment text not null default 'production'
    check (deployment_environment in ('production', 'staging'));
alter table private.store_settings drop constraint if exists store_settings_pkey;
alter table private.store_settings
  add constraint store_settings_pkey primary key (key, deployment_environment);

-- The earlier defensive FOR ALL policies also matched SELECT and produced
-- duplicate permissive-policy warnings. Table grants already prohibit client
-- writes, so keep only the explicit published-content SELECT policies.
drop policy if exists "No direct client writes to storefront content" on public.storefront_content;
drop policy if exists "No direct client writes to journal articles" on public.journal_articles;

-- Complete foreign-key indexes for the new CMS ownership columns.
create index if not exists journal_articles_created_by_idx on public.journal_articles (created_by);
create index if not exists journal_articles_updated_by_idx on public.journal_articles (updated_by);
create index if not exists storefront_content_updated_by_idx on public.storefront_content (updated_by);
create index if not exists store_pages_created_by_idx on public.store_pages (created_by);
create index if not exists store_pages_updated_by_idx on public.store_pages (updated_by);

create or replace function public.admin_get_private_store_settings_for_environment(
  p_actor_id uuid,
  p_environment text
)
returns table(setting_key text, value_json jsonb, updated_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_environment is null or p_environment not in ('production', 'staging') then
    raise exception 'Invalid deployment environment';
  end if;

  if p_actor_id is null or not exists (
    select 1 from private.admin_memberships membership
    where membership.user_id = p_actor_id
      and membership.is_active = true
      and membership.role = 'super_admin'
  ) then
    raise exception 'Super Admin permission is required to read private store settings';
  end if;

  return query
    select setting.key, setting.value_json, setting.updated_at
    from private.store_settings setting
    where setting.deployment_environment = p_environment
    order by setting.key;
end;
$$;

revoke all on function public.admin_get_private_store_settings_for_environment(uuid, text)
  from public, anon, authenticated;
grant execute on function public.admin_get_private_store_settings_for_environment(uuid, text)
  to service_role;
revoke execute on function public.admin_get_private_store_settings(uuid)
  from service_role;

create or replace function public.admin_upsert_private_store_setting_for_environment(
  p_actor_id uuid,
  p_environment text,
  p_key text,
  p_value jsonb
)
returns timestamptz
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_before jsonb;
  v_updated_at timestamptz;
begin
  if p_environment is null or p_environment not in ('production', 'staging') then
    raise exception 'Invalid deployment environment';
  end if;

  if p_actor_id is null or not exists (
    select 1 from private.admin_memberships membership
    where membership.user_id = p_actor_id
      and membership.is_active = true
      and membership.role = 'super_admin'
  ) then
    raise exception 'Super Admin permission is required to update private store settings';
  end if;

  if p_key not in ('store_profile', 'delivery_policies', 'payment_instructions')
    or p_value is null or jsonb_typeof(p_value) <> 'object' then
    raise exception 'Invalid private store setting key or value';
  end if;

  select setting.value_json into v_before
  from private.store_settings setting
  where setting.key = p_key
    and setting.deployment_environment = p_environment
  for update;

  insert into private.store_settings (key, deployment_environment, value_json, updated_by, updated_at)
  values (p_key, p_environment, p_value, p_actor_id, now())
  on conflict (key, deployment_environment) do update
    set value_json = excluded.value_json,
        updated_by = excluded.updated_by,
        updated_at = excluded.updated_at
  returning updated_at into v_updated_at;

  insert into private.audit_events (
    actor_id, action, entity_type, before_json, after_json
  ) values (
    p_actor_id,
    'store_settings.update',
    p_environment || ':' || p_key,
    v_before,
    p_value
  );

  return v_updated_at;
end;
$$;

revoke all on function public.admin_upsert_private_store_setting_for_environment(uuid, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.admin_upsert_private_store_setting_for_environment(uuid, text, text, jsonb)
  to service_role;
revoke execute on function public.admin_upsert_private_store_setting(uuid, text, jsonb)
  from service_role;
