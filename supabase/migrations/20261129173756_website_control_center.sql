-- Phase 4.2B — Website Control Center
-- Public storefront content is isolated from private operational settings.
-- All privileged writes are performed server-side with the Supabase secret key.

create table public.storefront_content (
  key text primary key check (key in ('announcement', 'homepage_campaign', 'social_links', 'homepage_sections')),
  value_json jsonb not null default '{}'::jsonb,
  is_published boolean not null default false,
  updated_by uuid null references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.journal_articles (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 3 and 160),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  excerpt text null check (excerpt is null or length(excerpt) <= 360),
  body_markdown text not null default '' check (length(body_markdown) <= 60000),
  category text not null default 'style' check (category in ('style', 'fabric', 'care', 'news')),
  cover_storage_path text null,
  cover_alt_text text null check (cover_alt_text is null or length(cover_alt_text) <= 240),
  author_name text not null default 'Naffeez Editorial' check (length(btrim(author_name)) between 2 and 100),
  is_featured boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  published_at timestamptz null,
  created_by uuid null references auth.users(id) on delete set null,
  updated_by uuid null references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint journal_articles_published_timestamp check (status <> 'published' or published_at is not null)
);

create index journal_articles_status_published_idx
  on public.journal_articles (status, published_at desc)
  where status = 'published';

create index journal_articles_featured_idx
  on public.journal_articles (is_featured, published_at desc)
  where status = 'published';

alter table public.storefront_content enable row level security;
alter table public.journal_articles enable row level security;

create policy "Public can read published storefront content"
  on public.storefront_content for select to anon, authenticated
  using (is_published = true);

create policy "No direct client writes to storefront content"
  on public.storefront_content for all to anon, authenticated
  using (false)
  with check (false);

create policy "Public can read published journal articles"
  on public.journal_articles for select to anon, authenticated
  using (status = 'published' and published_at is not null and published_at <= now());

create policy "No direct client writes to journal articles"
  on public.journal_articles for all to anon, authenticated
  using (false)
  with check (false);

revoke all on table public.storefront_content, public.journal_articles
  from public, anon, authenticated, service_role;

grant select on table public.storefront_content, public.journal_articles
  to anon, authenticated;

grant select, insert, update, delete on table public.storefront_content, public.journal_articles
  to service_role;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'journal-media',
  'journal-media',
  true,
  8388608,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do update
set public = true,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.admin_record_audit_event(
  p_actor_id uuid,
  p_action text,
  p_entity_type text,
  p_entity_id uuid default null,
  p_before_json jsonb default null,
  p_after_json jsonb default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event_id uuid;
begin
  if p_actor_id is null or not exists (
    select 1
    from private.admin_memberships membership
    where membership.user_id = p_actor_id
      and membership.is_active = true
  ) then
    raise exception 'An active admin membership is required to write an audit event';
  end if;

  if length(btrim(coalesce(p_action, ''))) = 0
    or length(btrim(coalesce(p_entity_type, ''))) = 0 then
    raise exception 'Audit action and entity type are required';
  end if;

  insert into private.audit_events (
    actor_id, action, entity_type, entity_id, before_json, after_json
  ) values (
    p_actor_id,
    left(btrim(p_action), 100),
    left(btrim(p_entity_type), 80),
    p_entity_id,
    p_before_json,
    p_after_json
  )
  returning id into v_event_id;

  return v_event_id;
end;
$$;

revoke all on function public.admin_record_audit_event(uuid, text, text, uuid, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.admin_record_audit_event(uuid, text, text, uuid, jsonb, jsonb)
  to service_role;

create or replace function public.admin_set_variant_inventory(
  p_actor_id uuid,
  p_variant_id uuid,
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
  v_before public.inventory_levels%rowtype;
  v_after public.inventory_levels%rowtype;
  v_previous_quantity integer := 0;
  v_delta integer := 0;
begin
  if p_actor_id is null or not exists (
    select 1
    from private.admin_memberships membership
    where membership.user_id = p_actor_id
      and membership.is_active = true
      and membership.role in ('super_admin', 'admin')
  ) then
    raise exception 'Inventory management permission is required';
  end if;

  if p_variant_id is null then
    raise exception 'A product variant is required';
  end if;

  if p_quantity_on_hand is null or p_quantity_on_hand < 0
    or p_low_stock_threshold is null or p_low_stock_threshold < 0 then
    raise exception 'Stock quantity and low-stock threshold must be zero or greater';
  end if;

  if length(btrim(coalesce(p_reason, ''))) < 3 or length(p_reason) > 300 then
    raise exception 'Provide an inventory adjustment reason between 3 and 300 characters';
  end if;

  if not exists (select 1 from public.product_variants variant where variant.id = p_variant_id) then
    raise exception 'The selected product variant does not exist';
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

revoke all on function public.admin_set_variant_inventory(uuid, uuid, integer, integer, text)
  from public, anon, authenticated;
grant execute on function public.admin_set_variant_inventory(uuid, uuid, integer, integer, text)
  to service_role;


-- Private operational settings are accessed only through server-side RPCs.
create or replace function public.admin_get_private_store_settings(p_actor_id uuid)
returns table(setting_key text, value_json jsonb, updated_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
begin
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
    order by setting.key;
end;
$$;

revoke all on function public.admin_get_private_store_settings(uuid)
  from public, anon, authenticated;
grant execute on function public.admin_get_private_store_settings(uuid)
  to service_role;

create or replace function public.admin_upsert_private_store_setting(
  p_actor_id uuid,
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
  for update;

  insert into private.store_settings (key, value_json, updated_by, updated_at)
  values (p_key, p_value, p_actor_id, now())
  on conflict (key) do update
    set value_json = excluded.value_json,
        updated_by = excluded.updated_by,
        updated_at = excluded.updated_at
  returning updated_at into v_updated_at;

  insert into private.audit_events (
    actor_id, action, entity_type, before_json, after_json
  ) values (
    p_actor_id,
    'store_settings.update',
    p_key,
    v_before,
    p_value
  );

  return v_updated_at;
end;
$$;

revoke all on function public.admin_upsert_private_store_setting(uuid, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.admin_upsert_private_store_setting(uuid, text, jsonb)
  to service_role;
