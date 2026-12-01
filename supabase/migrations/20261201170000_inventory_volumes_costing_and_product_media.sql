-- Phase 4.2E: purchase-volume inventory costing, sales attribution and audience classification.
-- This migration is intentionally not applied to Supabase as part of the code change.
-- Existing Staging stock is carried forward as uncosted opening stock; Production is not backfilled.

alter table public.products
  add column if not exists audience text not null default 'men';
alter table public.products
  drop constraint if exists products_audience_check;
alter table public.products
  add constraint products_audience_check
  check (audience in ('men','unisex','women','kids','all'));

alter table public.order_items
  add column if not exists category_id_snapshot uuid null,
  add column if not exists voucher_discount_minor bigint not null default 0,
  add column if not exists cost_of_goods_minor bigint null,
  add column if not exists cost_is_complete boolean not null default false;

alter table public.order_items
  drop constraint if exists order_items_voucher_discount_check;
alter table public.order_items
  add constraint order_items_voucher_discount_check
  check (voucher_discount_minor >= 0 and voucher_discount_minor <= line_total_minor);
alter table public.order_items
  drop constraint if exists order_items_cost_of_goods_check;
alter table public.order_items
  add constraint order_items_cost_of_goods_check
  check (cost_of_goods_minor is null or cost_of_goods_minor >= 0);

update public.order_items oi
set category_id_snapshot = product.category_id
from public.products product
where oi.product_id = product.id
  and oi.category_id_snapshot is null;

create table if not exists public.inventory_volumes (
  id uuid primary key default gen_random_uuid(),
  deployment_environment text not null check (deployment_environment in ('staging','production')),
  volume_code text not null check (length(btrim(volume_code)) between 2 and 64),
  volume_label text not null check (length(btrim(volume_label)) between 2 and 120),
  volume_type text not null check (volume_type in ('purchase','opening','adjustment')),
  supplier_name text null check (supplier_name is null or length(supplier_name) <= 160),
  received_on date not null default current_date,
  notes text null check (notes is null or length(notes) <= 2000),
  created_by uuid null references auth.users(id) on delete set null,
  updated_by uuid null references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (deployment_environment, volume_code)
);

create table if not exists public.inventory_volume_items (
  id uuid primary key default gen_random_uuid(),
  deployment_environment text not null check (deployment_environment in ('staging','production')),
  volume_id uuid not null references public.inventory_volumes(id) on delete restrict,
  variant_id uuid not null references public.product_variants(id) on delete restrict,
  quantity_received integer not null check (quantity_received > 0 and quantity_received <= 1000000),
  quantity_available integer not null default 0 check (quantity_available >= 0),
  quantity_reserved integer not null default 0 check (quantity_reserved >= 0),
  quantity_sold integer not null default 0 check (quantity_sold >= 0),
  quantity_written_off integer not null default 0 check (quantity_written_off >= 0),
  unit_cost_minor bigint null check (unit_cost_minor is null or unit_cost_minor >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (volume_id, variant_id),
  check (quantity_available + quantity_reserved + quantity_sold + quantity_written_off = quantity_received)
);

create table if not exists public.inventory_volume_allocations (
  id uuid primary key default gen_random_uuid(),
  deployment_environment text not null check (deployment_environment in ('staging','production')),
  reservation_id uuid not null references public.inventory_reservations(id) on delete restrict,
  volume_item_id uuid not null references public.inventory_volume_items(id) on delete restrict,
  order_id uuid not null references public.orders(id) on delete restrict,
  order_item_id uuid not null references public.order_items(id) on delete restrict,
  variant_id uuid not null references public.product_variants(id) on delete restrict,
  quantity integer not null check (quantity > 0),
  unit_cost_minor bigint null check (unit_cost_minor is null or unit_cost_minor >= 0),
  allocation_status text not null default 'reserved' check (allocation_status in ('reserved','released','deducted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (reservation_id, volume_item_id)
);

create index if not exists inventory_volumes_environment_received_idx
  on public.inventory_volumes (deployment_environment, received_on desc, created_at desc);
create index if not exists inventory_volume_items_variant_fifo_idx
  on public.inventory_volume_items (deployment_environment, variant_id, created_at);
create index if not exists inventory_volume_allocations_order_item_idx
  on public.inventory_volume_allocations (order_item_id, allocation_status);
create index if not exists inventory_volume_allocations_reservation_idx
  on public.inventory_volume_allocations (reservation_id, allocation_status);

alter table public.inventory_volumes enable row level security;
alter table public.inventory_volume_items enable row level security;
alter table public.inventory_volume_allocations enable row level security;
revoke all on table public.inventory_volumes, public.inventory_volume_items, public.inventory_volume_allocations
  from public, anon, authenticated;
grant all on table public.inventory_volumes, public.inventory_volume_items, public.inventory_volume_allocations
  to service_role;

create or replace function private.snapshot_order_item_category()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.category_id_snapshot is null then
    select product.category_id into new.category_id_snapshot
    from public.products product
    where product.id = new.product_id;
  end if;
  return new;
end;
$$;

drop trigger if exists order_items_snapshot_category on public.order_items;
create trigger order_items_snapshot_category
before insert on public.order_items
for each row execute function private.snapshot_order_item_category();

create or replace function private.allocate_inventory_reservation_to_volume()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_item_id uuid;
  v_batch record;
  v_remaining integer;
  v_take integer;
begin
  if new.reservation_status <> 'reserved' then return new; end if;

  select item.id into v_order_item_id
  from public.order_items item
  where item.order_id = new.order_id
    and item.variant_id = new.variant_id
  order by item.line_number
  limit 1;

  if v_order_item_id is null then
    raise exception 'Cannot allocate inventory without a matching order item';
  end if;

  v_remaining := new.quantity;
  for v_batch in
    select volume_item.id, volume_item.quantity_available, volume_item.unit_cost_minor
    from public.inventory_volume_items volume_item
    join public.inventory_volumes volume on volume.id = volume_item.volume_id
      and volume.deployment_environment = volume_item.deployment_environment
    where volume_item.deployment_environment = new.deployment_environment
      and volume_item.variant_id = new.variant_id
      and volume_item.quantity_available > 0
    order by volume.received_on asc, volume.created_at asc, volume_item.id asc
    for update of volume_item
  loop
    exit when v_remaining = 0;
    v_take := least(v_remaining, v_batch.quantity_available);
    update public.inventory_volume_items
    set quantity_available = quantity_available - v_take,
        quantity_reserved = quantity_reserved + v_take,
        updated_at = pg_catalog.now()
    where id = v_batch.id;

    insert into public.inventory_volume_allocations (
      deployment_environment, reservation_id, volume_item_id, order_id, order_item_id,
      variant_id, quantity, unit_cost_minor, allocation_status
    ) values (
      new.deployment_environment, new.id, v_batch.id, new.order_id, v_order_item_id,
      new.variant_id, v_take, v_batch.unit_cost_minor, 'reserved'
    );
    v_remaining := v_remaining - v_take;
  end loop;

  if v_remaining > 0 then
    raise exception 'Purchase-volume stock does not reconcile with available inventory for variant %', new.variant_id;
  end if;
  return new;
end;
$$;

drop trigger if exists inventory_reservation_volume_allocate on public.inventory_reservations;
create trigger inventory_reservation_volume_allocate
after insert on public.inventory_reservations
for each row execute function private.allocate_inventory_reservation_to_volume();

create or replace function private.sync_inventory_volume_reservation_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_allocation record;
  v_cost_summary record;
begin
  if old.reservation_status = new.reservation_status
     or old.reservation_status <> 'reserved'
     or new.reservation_status not in ('released','deducted') then
    return new;
  end if;

  for v_allocation in
    select allocation.id, allocation.volume_item_id, allocation.order_item_id, allocation.quantity
    from public.inventory_volume_allocations allocation
    where allocation.reservation_id = new.id
      and allocation.allocation_status = 'reserved'
    order by allocation.volume_item_id
    for update
  loop
    if new.reservation_status = 'released' then
      update public.inventory_volume_items
      set quantity_reserved = quantity_reserved - v_allocation.quantity,
          quantity_available = quantity_available + v_allocation.quantity,
          updated_at = pg_catalog.now()
      where id = v_allocation.volume_item_id
        and quantity_reserved >= v_allocation.quantity;
    else
      update public.inventory_volume_items
      set quantity_reserved = quantity_reserved - v_allocation.quantity,
          quantity_sold = quantity_sold + v_allocation.quantity,
          updated_at = pg_catalog.now()
      where id = v_allocation.volume_item_id
        and quantity_reserved >= v_allocation.quantity;
    end if;
    if not found then raise exception 'Purchase-volume reservation balance is inconsistent'; end if;

    update public.inventory_volume_allocations
    set allocation_status = new.reservation_status, updated_at = pg_catalog.now()
    where id = v_allocation.id;

    if new.reservation_status = 'deducted' then
      select
        coalesce(sum(allocation.quantity),0)::integer as allocated_quantity,
        coalesce(bool_and(allocation.unit_cost_minor is not null),false) as all_costs_known,
        coalesce(sum(allocation.quantity * allocation.unit_cost_minor)
          filter (where allocation.unit_cost_minor is not null),0)::bigint as total_cost_minor
      into v_cost_summary
      from public.inventory_volume_allocations allocation
      where allocation.order_item_id = v_allocation.order_item_id
        and allocation.allocation_status = 'deducted';

      update public.order_items item
      set cost_is_complete = (
            v_cost_summary.allocated_quantity = item.quantity
            and v_cost_summary.all_costs_known
          ),
          cost_of_goods_minor = case
            when v_cost_summary.allocated_quantity = item.quantity
              and v_cost_summary.all_costs_known
            then v_cost_summary.total_cost_minor
            else null
          end
      where item.id = v_allocation.order_item_id;
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists inventory_reservation_volume_sync on public.inventory_reservations;
create trigger inventory_reservation_volume_sync
after update of reservation_status on public.inventory_reservations
for each row execute function private.sync_inventory_volume_reservation_status();

create or replace function private.apply_voucher_discount_to_order_items()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_voucher public.promotion_vouchers%rowtype;
  v_eligible_total bigint;
  v_remaining bigint;
  v_count integer;
  v_index integer := 0;
  v_line record;
  v_share bigint;
begin
  select * into v_voucher
  from public.promotion_vouchers voucher
  where voucher.id = new.voucher_id
    and voucher.deployment_environment = new.deployment_environment;

  if not found or new.discount_minor <= 0 or v_voucher.reward_type = 'free_delivery' then
    return new;
  end if;

  select coalesce(sum(item.line_total_minor),0), count(*)
  into v_eligible_total, v_count
  from public.order_items item
  where item.order_id = new.order_id
    and (cardinality(v_voucher.allowed_product_ids) = 0
      or item.product_id = any(v_voucher.allowed_product_ids))
    and not (item.product_id = any(v_voucher.excluded_product_ids))
    and (cardinality(v_voucher.allowed_category_ids) = 0
      or item.category_id_snapshot = any(v_voucher.allowed_category_ids))
    and not (item.category_id_snapshot = any(v_voucher.excluded_category_ids));

  if v_eligible_total <= 0 or v_count = 0 then return new; end if;

  v_remaining := new.discount_minor;
  for v_line in
    select item.id, item.line_total_minor
    from public.order_items item
    where item.order_id = new.order_id
      and (cardinality(v_voucher.allowed_product_ids) = 0
        or item.product_id = any(v_voucher.allowed_product_ids))
      and not (item.product_id = any(v_voucher.excluded_product_ids))
      and (cardinality(v_voucher.allowed_category_ids) = 0
        or item.category_id_snapshot = any(v_voucher.allowed_category_ids))
      and not (item.category_id_snapshot = any(v_voucher.excluded_category_ids))
    order by item.line_number
  loop
    v_index := v_index + 1;
    if v_index = v_count then
      v_share := v_remaining;
    else
      v_share := floor(new.discount_minor::numeric * v_line.line_total_minor / v_eligible_total)::bigint;
    end if;
    v_share := least(v_share, v_line.line_total_minor, v_remaining);
    update public.order_items
    set voucher_discount_minor = v_share
    where id = v_line.id;
    v_remaining := v_remaining - v_share;
  end loop;
  return new;
end;
$$;

create or replace function private.clear_voucher_discount_from_order_items()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.order_items
  set voucher_discount_minor = 0
  where order_id = old.order_id;
  return old;
end;
$$;

drop trigger if exists voucher_redemption_apply_item_discount on public.voucher_redemptions;
create trigger voucher_redemption_apply_item_discount
after insert on public.voucher_redemptions
for each row execute function private.apply_voucher_discount_to_order_items();

drop trigger if exists voucher_redemption_clear_item_discount on public.voucher_redemptions;
create trigger voucher_redemption_clear_item_discount
after delete on public.voucher_redemptions
for each row execute function private.clear_voucher_discount_from_order_items();

create or replace function public.admin_receive_inventory_volume(
  p_actor_id uuid,
  p_environment text,
  p_volume_code text,
  p_volume_label text,
  p_volume_type text,
  p_supplier_name text,
  p_received_on date,
  p_notes text,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_role text;
  v_volume_id uuid;
  v_item jsonb;
  v_variant_id uuid;
  v_quantity integer;
  v_unit_cost bigint;
  v_item_count integer;
  v_total_cost bigint := 0;
  v_variant_environment text;
begin
  if p_environment not in ('staging','production') then raise exception 'Invalid deployment environment'; end if;
  select membership.role into v_role
  from private.admin_memberships membership
  where membership.user_id = p_actor_id and membership.is_active = true;
  if v_role not in ('super_admin','admin') or v_role is null then
    raise exception 'Inventory management permission is required';
  end if;
  if p_volume_type not in ('purchase','opening') then raise exception 'Invalid inventory volume type'; end if;
  if length(btrim(coalesce(p_volume_code,''))) not between 2 and 64
    or length(btrim(coalesce(p_volume_label,''))) not between 2 and 120 then
    raise exception 'A volume code and label are required';
  end if;
  if p_supplier_name is not null and length(p_supplier_name) > 160 then raise exception 'Supplier name is too long'; end if;
  if p_notes is not null and length(p_notes) > 2000 then raise exception 'Volume notes are too long'; end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
    or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 100 then
    raise exception 'A volume must contain between 1 and 100 product variants';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_items) line
    group by line.value ->> 'variant_id'
    having count(*) > 1
  ) then raise exception 'A product variant can appear only once in a volume'; end if;

  insert into public.inventory_volumes (
    deployment_environment, volume_code, volume_label, volume_type, supplier_name,
    received_on, notes, created_by, updated_by
  ) values (
    p_environment, upper(btrim(p_volume_code)), btrim(p_volume_label), p_volume_type,
    nullif(btrim(coalesce(p_supplier_name,'')),''), coalesce(p_received_on,current_date),
    nullif(btrim(coalesce(p_notes,'')),''), p_actor_id, p_actor_id
  ) returning id into v_volume_id;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    begin
      v_variant_id := (v_item ->> 'variant_id')::uuid;
      v_quantity := (v_item ->> 'quantity')::integer;
      v_unit_cost := nullif(v_item ->> 'unit_cost_minor','')::bigint;
    exception when others then
      raise exception 'A volume line has an invalid variant, quantity or unit cost';
    end;
    if v_quantity is null or v_quantity < 1 or v_quantity > 1000000 then
      raise exception 'Received quantity must be between 1 and 1,000,000';
    end if;
    if p_volume_type = 'purchase' and v_unit_cost is null then
      raise exception 'Enter the actual unit purchase cost for every purchased product';
    end if;
    if v_unit_cost is not null and v_unit_cost < 0 then raise exception 'Unit purchase cost cannot be negative'; end if;

    select variant.deployment_environment into v_variant_environment
    from public.product_variants variant
    where variant.id = v_variant_id;
    if v_variant_environment is distinct from p_environment then
      raise exception 'A selected product variant does not belong to this deployment environment';
    end if;

    insert into public.inventory_volume_items (
      deployment_environment, volume_id, variant_id, quantity_received,
      quantity_available, quantity_reserved, quantity_sold, quantity_written_off, unit_cost_minor
    ) values (
      p_environment, v_volume_id, v_variant_id, v_quantity,
      v_quantity, 0, 0, 0, v_unit_cost
    );

    insert into public.inventory_levels (variant_id, quantity_on_hand, quantity_reserved, low_stock_threshold)
    values (v_variant_id, v_quantity, 0, 0)
    on conflict (variant_id) do update
      set quantity_on_hand = public.inventory_levels.quantity_on_hand + excluded.quantity_on_hand,
          updated_at = pg_catalog.now();

    insert into public.inventory_movements (
      variant_id, movement_type, quantity_delta, reason, reference_type, reference_id, actor_id
    ) values (
      v_variant_id, 'purchase_receipt', v_quantity,
      'Received into inventory volume ' || upper(btrim(p_volume_code)),
      'inventory_volume', v_volume_id, p_actor_id
    );
    if v_unit_cost is not null then v_total_cost := v_total_cost + (v_unit_cost * v_quantity); end if;
  end loop;

  insert into private.audit_events(actor_id,action,entity_type,entity_id,after_json)
  values (
    p_actor_id, 'inventory.volume_received', 'inventory_volume', v_volume_id,
    jsonb_build_object(
      'deployment_environment',p_environment,'volume_code',upper(btrim(p_volume_code)),
      'volume_type',p_volume_type,'item_count',jsonb_array_length(p_items),
      'total_received_cost_minor',v_total_cost
    )
  );

  return jsonb_build_object('volume_id',v_volume_id,'volume_code',upper(btrim(p_volume_code)),
    'item_count',jsonb_array_length(p_items),'total_cost_minor',v_total_cost);
end;
$$;

revoke all on function public.admin_receive_inventory_volume(uuid,text,text,text,text,text,date,text,jsonb)
  from public, anon, authenticated;
grant execute on function public.admin_receive_inventory_volume(uuid,text,text,text,text,text,date,text,jsonb)
  to service_role;

-- Keep the existing absolute-stock adjustment screen compatible with purchase batches.
-- Positive manual adjustments create uncosted adjustment lots; reductions consume unreserved lots FIFO.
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
  v_volume_id uuid;
  v_remaining integer;
  v_take integer;
  v_lot record;
begin
  if p_environment is null or p_environment not in ('production','staging') then raise exception 'Invalid deployment environment'; end if;
  if p_actor_id is null or not exists (
    select 1 from private.admin_memberships membership
    where membership.user_id = p_actor_id and membership.is_active = true
      and membership.role in ('super_admin','admin')
  ) then raise exception 'Inventory management permission is required'; end if;

  select variant.deployment_environment into v_variant_environment
  from public.product_variants variant where variant.id = p_variant_id;
  if v_variant_environment is distinct from p_environment then
    raise exception 'The selected variant does not belong to this deployment environment';
  end if;
  if p_quantity_on_hand is null or p_quantity_on_hand < 0
    or p_low_stock_threshold is null or p_low_stock_threshold < 0 then
    raise exception 'Stock quantity and low-stock threshold must be zero or greater';
  end if;
  if length(btrim(coalesce(p_reason,''))) < 3 or length(p_reason) > 300 then
    raise exception 'Provide an inventory adjustment reason between 3 and 300 characters';
  end if;

  select * into v_before from public.inventory_levels level
  where level.variant_id = p_variant_id for update;
  if found then
    v_previous_quantity := v_before.quantity_on_hand;
    if p_quantity_on_hand < v_before.quantity_reserved then
      raise exception 'On-hand stock cannot be lower than the currently reserved quantity (%)', v_before.quantity_reserved;
    end if;
    update public.inventory_levels
    set quantity_on_hand = p_quantity_on_hand,
        low_stock_threshold = p_low_stock_threshold,
        updated_at = pg_catalog.now()
    where variant_id = p_variant_id returning * into v_after;
  else
    insert into public.inventory_levels(variant_id,quantity_on_hand,quantity_reserved,low_stock_threshold)
    values(p_variant_id,p_quantity_on_hand,0,p_low_stock_threshold)
    returning * into v_after;
  end if;

  v_delta := p_quantity_on_hand - v_previous_quantity;
  if v_delta > 0 then
    v_volume_id := gen_random_uuid();
    insert into public.inventory_volumes(
      id,deployment_environment,volume_code,volume_label,volume_type,received_on,notes,created_by,updated_by
    ) values (
      v_volume_id,p_environment,
      'ADJ-' || to_char(pg_catalog.clock_timestamp(),'YYYYMMDDHH24MISSMS') || '-' || left(replace(v_volume_id::text,'-',''),8),
      'Uncosted manual stock increase','adjustment',current_date,
      btrim(p_reason),p_actor_id,p_actor_id
    );
    insert into public.inventory_volume_items(
      deployment_environment,volume_id,variant_id,quantity_received,quantity_available,
      quantity_reserved,quantity_sold,quantity_written_off,unit_cost_minor
    ) values(p_environment,v_volume_id,p_variant_id,v_delta,v_delta,0,0,0,null);
  elsif v_delta < 0 then
    v_remaining := -v_delta;
    for v_lot in
      select volume_item.id, volume_item.quantity_available
      from public.inventory_volume_items volume_item
      join public.inventory_volumes volume on volume.id = volume_item.volume_id
      where volume_item.deployment_environment = p_environment
        and volume_item.variant_id = p_variant_id
        and volume_item.quantity_available > 0
      order by volume.received_on asc, volume.created_at asc, volume_item.id asc
      for update of volume_item
    loop
      exit when v_remaining = 0;
      v_take := least(v_remaining,v_lot.quantity_available);
      update public.inventory_volume_items
      set quantity_available = quantity_available - v_take,
          quantity_written_off = quantity_written_off + v_take,
          updated_at = pg_catalog.now()
      where id = v_lot.id;
      v_remaining := v_remaining - v_take;
    end loop;
    if v_remaining > 0 then raise exception 'The inventory volume ledger does not contain enough unreserved units for this reduction'; end if;
  end if;

  if v_delta <> 0 then
    insert into public.inventory_movements(
      variant_id,movement_type,quantity_delta,reason,reference_type,reference_id,actor_id
    ) values(
      p_variant_id,'manual_adjustment',v_delta,btrim(p_reason),
      case when v_volume_id is null then 'inventory_adjustment' else 'inventory_volume' end,
      v_volume_id,p_actor_id
    );
  end if;

  insert into private.audit_events(actor_id,action,entity_type,entity_id,before_json,after_json)
  values (
    p_actor_id,'inventory.adjust','product_variant',p_variant_id,
    case when v_before.variant_id is null then null else
      jsonb_build_object('quantity_on_hand',v_before.quantity_on_hand,
        'quantity_reserved',v_before.quantity_reserved,'low_stock_threshold',v_before.low_stock_threshold) end,
    jsonb_build_object('deployment_environment',p_environment,
      'quantity_on_hand',v_after.quantity_on_hand,'quantity_reserved',v_after.quantity_reserved,
      'low_stock_threshold',v_after.low_stock_threshold,'quantity_delta',v_delta,
      'reason',btrim(p_reason))
  );
  return jsonb_build_object('variant_id',v_after.variant_id,'quantity_on_hand',v_after.quantity_on_hand,
    'quantity_reserved',v_after.quantity_reserved,'low_stock_threshold',v_after.low_stock_threshold,
    'is_in_stock',v_after.is_in_stock,'updated_at',v_after.updated_at);
end;
$$;

revoke all on function public.admin_set_variant_inventory_for_environment(uuid,uuid,text,integer,integer,text)
  from public, anon, authenticated;
grant execute on function public.admin_set_variant_inventory_for_environment(uuid,uuid,text,integer,integer,text)
  to service_role;

-- Carry forward current Staging stock only. Its historical acquisition costs are unknown,
-- so all such stock is deliberately marked uncosted until it has been sold or adjusted away.
do $$
declare
  v_volume_id uuid;
  v_level record;
begin
  if exists (
    select 1
    from public.inventory_levels level
    join public.product_variants variant on variant.id = level.variant_id
    where variant.deployment_environment = 'staging'
      and level.quantity_on_hand > 0
  ) then
    insert into public.inventory_volumes(
      deployment_environment,volume_code,volume_label,volume_type,received_on,notes
    ) values (
      'staging','STG-OPENING-UNPRICED','Opening Staging stock — cost not recorded',
      'opening',current_date,
      'Opening balance captured during Phase 4.2E. Historical purchase costs were not supplied, so profit is not reported for these units.'
    )
    on conflict(deployment_environment,volume_code) do update set updated_at = public.inventory_volumes.updated_at
    returning id into v_volume_id;

    for v_level in
      select level.variant_id, level.quantity_on_hand, level.quantity_reserved
      from public.inventory_levels level
      join public.product_variants variant on variant.id = level.variant_id
      where variant.deployment_environment = 'staging'
        and level.quantity_on_hand > 0
      order by variant.created_at, variant.id
    loop
      insert into public.inventory_volume_items(
        deployment_environment,volume_id,variant_id,quantity_received,quantity_available,
        quantity_reserved,quantity_sold,quantity_written_off,unit_cost_minor
      ) values (
        'staging',v_volume_id,v_level.variant_id,v_level.quantity_on_hand,
        v_level.quantity_on_hand-v_level.quantity_reserved,v_level.quantity_reserved,0,0,null
      )
      on conflict(volume_id,variant_id) do nothing;
    end loop;

    insert into public.inventory_volume_allocations(
      deployment_environment,reservation_id,volume_item_id,order_id,order_item_id,variant_id,
      quantity,unit_cost_minor,allocation_status
    )
    select reservation.deployment_environment,reservation.id,volume_item.id,
      reservation.order_id,order_item.id,reservation.variant_id,reservation.quantity,
      null,'reserved'
    from public.inventory_reservations reservation
    join public.inventory_volume_items volume_item
      on volume_item.volume_id = v_volume_id and volume_item.variant_id = reservation.variant_id
    join public.order_items order_item
      on order_item.order_id = reservation.order_id and order_item.variant_id = reservation.variant_id
    where reservation.deployment_environment = 'staging'
      and reservation.reservation_status = 'reserved'
    on conflict(reservation_id,volume_item_id) do nothing;
  end if;
end;
$$;

comment on table public.inventory_volumes is
  'Purchase, opening and adjustment batches used for FIFO stock costing and volume profitability.';
comment on table public.inventory_volume_items is
  'Variant-level quantity and unit acquisition cost inside an inventory volume.';
comment on table public.inventory_volume_allocations is
  'FIFO batch allocations attached to checkout stock reservations and dispatch events.';
comment on column public.order_items.voucher_discount_minor is
  'Merchandise-only voucher discount allocated to this order line; delivery discounts are excluded.';
comment on column public.order_items.cost_is_complete is
  'True only when every dispatched unit on the order line has a known purchase cost.';
