-- Phase 4.2C: Operational Order Management.
-- Manual orders and customers are private to the server-side admin workflow.
-- Inventory is deliberately not reserved/deducted until the owner approves the reservation policy.

create table public.customers (
  id uuid primary key default gen_random_uuid(),
  deployment_environment text not null
    check (deployment_environment in ('production', 'staging')),
  linked_user_id uuid null references auth.users(id) on delete set null,
  full_name text not null check (length(btrim(full_name)) between 2 and 120),
  phone text not null check (phone = btrim(phone) and phone ~ '^[+0-9() .-]{7,24}$'),
  phone_normalized text generated always as (regexp_replace(phone, '[^0-9]', '', 'g')) stored,
  email text null check (email is null or (length(email) <= 254 and position('@' in email) > 1)),
  internal_note text null check (internal_note is null or length(internal_note) <= 2000),
  created_by uuid null references auth.users(id) on delete set null,
  updated_by uuid null references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index customers_environment_name_idx
  on public.customers (deployment_environment, lower(full_name));
create unique index customers_environment_phone_unique
  on public.customers (deployment_environment, phone_normalized);
create index customers_environment_updated_idx
  on public.customers (deployment_environment, updated_at desc);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  deployment_environment text not null
    check (deployment_environment in ('production', 'staging')),
  order_number text not null,
  idempotency_key uuid not null,
  customer_id uuid not null references public.customers(id) on delete restrict,
  source text not null
    check (source in ('whatsapp', 'phone', 'social', 'in_person', 'other')),
  status text not null default 'new'
    check (status in ('new', 'confirmed', 'processing', 'packed', 'ready_for_dispatch', 'dispatched', 'delivered', 'cancelled', 'returned')),
  currency text not null default 'PKR' check (currency = 'PKR'),
  customer_name_snapshot text not null check (length(btrim(customer_name_snapshot)) between 2 and 120),
  customer_phone_snapshot text not null check (customer_phone_snapshot = btrim(customer_phone_snapshot) and customer_phone_snapshot ~ '^[+0-9() .-]{7,24}$'),
  customer_email_snapshot text null check (customer_email_snapshot is null or length(customer_email_snapshot) <= 254),
  address_line1_snapshot text not null check (length(btrim(address_line1_snapshot)) between 5 and 240),
  address_line2_snapshot text null check (address_line2_snapshot is null or length(address_line2_snapshot) <= 240),
  city_snapshot text not null check (length(btrim(city_snapshot)) between 2 and 100),
  province_snapshot text null check (province_snapshot is null or length(province_snapshot) <= 100),
  postal_code_snapshot text null check (postal_code_snapshot is null or length(postal_code_snapshot) <= 24),
  delivery_instructions_snapshot text null check (delivery_instructions_snapshot is null or length(delivery_instructions_snapshot) <= 500),
  customer_note text null check (customer_note is null or length(customer_note) <= 2000),
  internal_note text null check (internal_note is null or length(internal_note) <= 4000),
  subtotal_minor bigint not null default 0 check (subtotal_minor >= 0),
  shipping_minor bigint not null default 0 check (shipping_minor >= 0),
  total_minor bigint not null default 0 check (total_minor >= 0 and total_minor = subtotal_minor + shipping_minor),
  stock_allocation_status text not null default 'not_applied'
    check (stock_allocation_status = 'not_applied'),
  created_by uuid null references auth.users(id) on delete set null,
  updated_by uuid null references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  status_updated_at timestamptz not null default now(),
  constraint orders_environment_order_number_unique unique (deployment_environment, order_number),
  constraint orders_environment_idempotency_unique unique (deployment_environment, idempotency_key)
);

create index orders_environment_status_created_idx
  on public.orders (deployment_environment, status, created_at desc);
create index orders_environment_customer_created_idx
  on public.orders (deployment_environment, customer_id, created_at desc);
create index orders_environment_source_created_idx
  on public.orders (deployment_environment, source, created_at desc);
create index orders_environment_number_idx
  on public.orders (deployment_environment, order_number);
create index orders_environment_phone_idx
  on public.orders (deployment_environment, customer_phone_snapshot);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  line_number integer not null check (line_number between 1 and 50),
  product_id uuid null references public.products(id) on delete set null,
  variant_id uuid null references public.product_variants(id) on delete set null,
  title_snapshot text not null check (length(btrim(title_snapshot)) between 1 and 180),
  sku_snapshot text null check (sku_snapshot is null or length(sku_snapshot) <= 80),
  size_snapshot text null check (size_snapshot is null or length(size_snapshot) <= 40),
  color_snapshot text null check (color_snapshot is null or length(color_snapshot) <= 80),
  quantity integer not null check (quantity between 1 and 1000),
  unit_price_minor bigint not null check (unit_price_minor >= 0),
  line_total_minor bigint not null check (line_total_minor = unit_price_minor * quantity),
  created_at timestamptz not null default now(),
  constraint order_items_order_line_unique unique (order_id, line_number)
);

create index order_items_order_line_idx on public.order_items (order_id, line_number);
create index order_items_product_idx on public.order_items (product_id) where product_id is not null;
create index order_items_variant_idx on public.order_items (variant_id) where variant_id is not null;

create table public.order_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  event_type text not null check (event_type in ('order_created', 'status_changed', 'note_added')),
  from_status text null,
  to_status text null,
  note text null check (note is null or length(note) <= 2000),
  actor_id uuid null references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index order_events_order_created_idx on public.order_events (order_id, created_at desc);

alter table public.customers enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_events enable row level security;

-- These records are server-only in 4.2C. The application checks the signed-in
-- staff role before calling service-role-backed server actions/RPCs.
revoke all on table public.customers, public.orders, public.order_items, public.order_events
  from public, anon, authenticated;
grant all on table public.customers, public.orders, public.order_items, public.order_events
  to service_role;

comment on table public.customers is
  'Private operational customer directory for manually recorded orders; never expose directly to browser roles.';
comment on table public.orders is
  'Private environment-scoped manual orders. Customer/address and money totals are order-time snapshots.';
comment on column public.orders.stock_allocation_status is
  'Fixed to not_applied until owner approves stock reservation timing, expiry and release rules.';
comment on table public.order_items is
  'Immutable line-item snapshots; product and variant links are references only and may be null after catalog deletion.';
comment on table public.order_events is
  'Append-only operational timeline for order creation and status transitions.';

create or replace function public.admin_create_manual_order(
  p_actor_id uuid,
  p_environment text,
  p_idempotency_key uuid,
  p_source text,
  p_customer jsonb,
  p_shipping_minor bigint,
  p_customer_note text,
  p_internal_note text,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_role text;
  v_customer_id uuid;
  v_order_id uuid := gen_random_uuid();
  v_order_number text;
  v_order_status text := 'new';
  v_existing_order public.orders%rowtype;
  v_item jsonb;
  v_line_number integer := 0;
  v_product_id uuid;
  v_variant_id uuid;
  v_quantity integer;
  v_unit_price_minor bigint;
  v_title text;
  v_sku text;
  v_size text;
  v_color text;
  v_product_title text;
  v_variant_sku text;
  v_variant_size text;
  v_variant_color text;
  v_subtotal_minor bigint := 0;
  v_total_minor bigint;
  v_phone text;
  v_phone_normalized text;
  v_customer_name text;
  v_customer_email text;
  v_order_row public.orders%rowtype;
begin
  if p_environment is null or p_environment not in ('production', 'staging') then
    raise exception 'Invalid deployment environment';
  end if;
  if p_source is null or p_source not in ('whatsapp', 'phone', 'social', 'in_person', 'other') then
    raise exception 'Invalid manual order source';
  end if;
  if p_idempotency_key is null then
    raise exception 'A manual order submission key is required';
  end if;
  if p_actor_id is null then
    raise exception 'An authenticated admin actor is required';
  end if;

  select membership.role into v_role
  from private.admin_memberships membership
  where membership.user_id = p_actor_id
    and membership.is_active = true;

  if v_role is null or v_role not in ('super_admin', 'admin') then
    raise exception 'Order creation permission is required';
  end if;

  select * into v_existing_order
  from public.orders existing
  where existing.deployment_environment = p_environment
    and existing.idempotency_key = p_idempotency_key;
  if found then
    return pg_catalog.jsonb_build_object(
      'id', v_existing_order.id,
      'order_number', v_existing_order.order_number,
      'customer_id', v_existing_order.customer_id,
      'status', v_existing_order.status,
      'subtotal_minor', v_existing_order.subtotal_minor,
      'shipping_minor', v_existing_order.shipping_minor,
      'total_minor', v_existing_order.total_minor,
      'stock_allocation_status', v_existing_order.stock_allocation_status,
      'duplicate_submission', true
    );
  end if;

  if p_customer is null or pg_catalog.jsonb_typeof(p_customer) <> 'object' then
    raise exception 'Customer details are required';
  end if;
  if p_items is null or pg_catalog.jsonb_typeof(p_items) <> 'array'
     or pg_catalog.jsonb_array_length(p_items) < 1
     or pg_catalog.jsonb_array_length(p_items) > 50 then
    raise exception 'Add between 1 and 50 order items';
  end if;
  if p_shipping_minor is null or p_shipping_minor < 0 then
    raise exception 'Shipping amount cannot be negative';
  end if;

  v_customer_name := pg_catalog.btrim(coalesce(p_customer ->> 'full_name', ''));
  v_phone := pg_catalog.btrim(coalesce(p_customer ->> 'phone', ''));
  v_phone_normalized := pg_catalog.regexp_replace(v_phone, '[^0-9]', '', 'g');
  v_customer_email := nullif(pg_catalog.btrim(coalesce(p_customer ->> 'email', '')), '');
  if pg_catalog.length(v_customer_name) < 2 or pg_catalog.length(v_customer_name) > 120 then
    raise exception 'Customer name must contain between 2 and 120 characters';
  end if;
  if v_phone !~ '^[+0-9() .-]{7,24}$' or pg_catalog.length(v_phone_normalized) < 7 then
    raise exception 'Enter a valid customer mobile/WhatsApp number';
  end if;
  if v_customer_email is not null and
     (pg_catalog.length(v_customer_email) > 254 or pg_catalog.strpos(v_customer_email, '@') <= 1) then
    raise exception 'Enter a valid customer email address';
  end if;

  if pg_catalog.length(pg_catalog.btrim(coalesce(p_customer ->> 'address_line1', ''))) < 5
     or pg_catalog.length(pg_catalog.btrim(coalesce(p_customer ->> 'address_line1', ''))) > 240 then
    raise exception 'Delivery address must contain between 5 and 240 characters';
  end if;
  if pg_catalog.length(pg_catalog.btrim(coalesce(p_customer ->> 'city', ''))) < 2
     or pg_catalog.length(pg_catalog.btrim(coalesce(p_customer ->> 'city', ''))) > 100 then
    raise exception 'City/area is required';
  end if;

  insert into public.customers (
    deployment_environment, full_name, phone, email, created_by, updated_by
  ) values (
    p_environment, v_customer_name, v_phone, v_customer_email, p_actor_id, p_actor_id
  )
  on conflict (deployment_environment, phone_normalized) do update
    set full_name = excluded.full_name,
        phone = excluded.phone,
        email = excluded.email,
        updated_by = excluded.updated_by,
        updated_at = pg_catalog.now()
  returning id into v_customer_id;

  v_order_number :=
    (case when p_environment = 'staging' then 'NF-STG-' else 'NF-' end)
    || pg_catalog.upper(pg_catalog.substr(pg_catalog.replace(v_order_id::text, '-', ''), 1, 12));

  insert into public.orders (
    id, deployment_environment, order_number, idempotency_key, customer_id, source, status,
    customer_name_snapshot, customer_phone_snapshot, customer_email_snapshot,
    address_line1_snapshot, address_line2_snapshot, city_snapshot, province_snapshot,
    postal_code_snapshot, delivery_instructions_snapshot, customer_note, internal_note,
    subtotal_minor, shipping_minor, total_minor, stock_allocation_status, created_by, updated_by
  ) values (
    v_order_id, p_environment, v_order_number, p_idempotency_key, v_customer_id, p_source, v_order_status,
    v_customer_name, v_phone, v_customer_email,
    pg_catalog.btrim(p_customer ->> 'address_line1'),
    nullif(pg_catalog.btrim(coalesce(p_customer ->> 'address_line2', '')), ''),
    pg_catalog.btrim(p_customer ->> 'city'),
    nullif(pg_catalog.btrim(coalesce(p_customer ->> 'province', '')), ''),
    nullif(pg_catalog.btrim(coalesce(p_customer ->> 'postal_code', '')), ''),
    nullif(pg_catalog.btrim(coalesce(p_customer ->> 'delivery_instructions', '')), ''),
    nullif(pg_catalog.btrim(coalesce(p_customer_note, '')), ''),
    nullif(pg_catalog.btrim(coalesce(p_internal_note, '')), ''),
    0, p_shipping_minor, p_shipping_minor, 'not_applied', p_actor_id, p_actor_id
  );

  for v_item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    v_line_number := v_line_number + 1;
    v_product_id := nullif(v_item ->> 'product_id', '')::uuid;
    v_variant_id := nullif(v_item ->> 'variant_id', '')::uuid;
    v_quantity := nullif(v_item ->> 'quantity', '')::integer;
    v_unit_price_minor := nullif(v_item ->> 'unit_price_minor', '')::bigint;

    if v_quantity is null or v_quantity < 1 or v_quantity > 1000 then
      raise exception 'Each item quantity must be between 1 and 1000';
    end if;
    if v_unit_price_minor is null or v_unit_price_minor < 0 then
      raise exception 'Each item must have a valid non-negative PKR unit price';
    end if;

    v_title := pg_catalog.btrim(coalesce(v_item ->> 'title', ''));
    v_sku := nullif(pg_catalog.btrim(coalesce(v_item ->> 'sku', '')), '');
    v_size := nullif(pg_catalog.btrim(coalesce(v_item ->> 'size', '')), '');
    v_color := nullif(pg_catalog.btrim(coalesce(v_item ->> 'color', '')), '');

    if v_product_id is not null then
      select product.title into v_product_title
      from public.products product
      where product.id = v_product_id
        and product.deployment_environment = p_environment;
      if v_product_title is null then
        raise exception 'Selected product does not belong to this deployment environment';
      end if;
      v_title := v_product_title;

      if v_variant_id is not null then
        select variant.sku, variant.size_label, variant.color_name
        into v_variant_sku, v_variant_size, v_variant_color
        from public.product_variants variant
        where variant.id = v_variant_id
          and variant.product_id = v_product_id
          and variant.deployment_environment = p_environment;
        if not found then
          raise exception 'Selected variant does not belong to the selected product and environment';
        end if;
        v_sku := v_variant_sku;
        v_size := v_variant_size;
        v_color := v_variant_color;
      end if;
    elsif v_variant_id is not null then
      raise exception 'A variant cannot be selected without its product';
    elsif pg_catalog.length(v_title) < 1 or pg_catalog.length(v_title) > 180 then
      raise exception 'Custom item title is required';
    end if;

    if v_sku is not null and pg_catalog.length(v_sku) > 80 then
      raise exception 'SKU snapshot is too long';
    end if;
    if v_size is not null and pg_catalog.length(v_size) > 40 then
      raise exception 'Size snapshot is too long';
    end if;
    if v_color is not null and pg_catalog.length(v_color) > 80 then
      raise exception 'Colour snapshot is too long';
    end if;

    insert into public.order_items (
      order_id, line_number, product_id, variant_id, title_snapshot,
      sku_snapshot, size_snapshot, color_snapshot, quantity,
      unit_price_minor, line_total_minor
    ) values (
      v_order_id, v_line_number, v_product_id, v_variant_id, v_title,
      v_sku, v_size, v_color, v_quantity, v_unit_price_minor,
      v_unit_price_minor * v_quantity
    );

    v_subtotal_minor := v_subtotal_minor + (v_unit_price_minor * v_quantity);
  end loop;

  v_total_minor := v_subtotal_minor + p_shipping_minor;

  update public.orders
  set subtotal_minor = v_subtotal_minor,
      total_minor = v_total_minor,
      updated_at = pg_catalog.now()
  where id = v_order_id
    and deployment_environment = p_environment
  returning * into v_order_row;

  insert into public.order_events (order_id, event_type, from_status, to_status, note, actor_id)
  values (v_order_id, 'order_created', null, 'new', 'Manual order created', p_actor_id);

  insert into private.audit_events (
    actor_id, action, entity_type, entity_id, before_json, after_json
  ) values (
    p_actor_id, 'order.manual_create', 'order', v_order_id, null,
    pg_catalog.jsonb_build_object(
      'order_number', v_order_number,
      'deployment_environment', p_environment,
      'source', p_source,
      'status', v_order_status,
      'customer_id', v_customer_id,
      'subtotal_minor', v_subtotal_minor,
      'shipping_minor', p_shipping_minor,
      'total_minor', v_total_minor,
      'item_count', v_line_number,
      'stock_allocation_status', 'not_applied'
    )
  );

  return pg_catalog.jsonb_build_object(
    'id', v_order_row.id,
    'order_number', v_order_row.order_number,
    'customer_id', v_customer_id,
    'status', v_order_row.status,
    'subtotal_minor', v_order_row.subtotal_minor,
    'shipping_minor', v_order_row.shipping_minor,
    'total_minor', v_order_row.total_minor,
    'stock_allocation_status', v_order_row.stock_allocation_status
  );
end;
$function$;

revoke all on function public.admin_create_manual_order(uuid, text, uuid, text, jsonb, bigint, text, text, jsonb)
  from public, anon, authenticated;
grant execute on function public.admin_create_manual_order(uuid, text, uuid, text, jsonb, bigint, text, text, jsonb)
  to service_role;

create or replace function public.admin_transition_manual_order(
  p_actor_id uuid,
  p_environment text,
  p_order_id uuid,
  p_target_status text,
  p_note text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_role text;
  v_order public.orders%rowtype;
  v_previous_status text;
  v_allowed boolean := false;
begin
  if p_environment is null or p_environment not in ('production', 'staging') then
    raise exception 'Invalid deployment environment';
  end if;
  if p_actor_id is null or p_order_id is null then
    raise exception 'An authenticated admin actor and order are required';
  end if;
  if p_target_status not in ('confirmed', 'processing', 'packed', 'ready_for_dispatch', 'dispatched', 'delivered', 'cancelled', 'returned') then
    raise exception 'Invalid target order status';
  end if;

  select membership.role into v_role
  from private.admin_memberships membership
  where membership.user_id = p_actor_id
    and membership.is_active = true;
  if v_role is null or v_role not in ('super_admin', 'admin', 'fulfillment') then
    raise exception 'Order fulfilment permission is required';
  end if;

  select * into v_order
  from public.orders order_row
  where order_row.id = p_order_id
    and order_row.deployment_environment = p_environment
  for update;
  if not found then
    raise exception 'Order not found in this deployment environment';
  end if;

  v_previous_status := v_order.status;
  v_allowed := case v_previous_status
    when 'new' then p_target_status in ('confirmed', 'cancelled')
    when 'confirmed' then p_target_status in ('processing', 'cancelled')
    when 'processing' then p_target_status in ('packed', 'cancelled')
    when 'packed' then p_target_status = 'ready_for_dispatch'
    when 'ready_for_dispatch' then p_target_status = 'dispatched'
    when 'dispatched' then p_target_status in ('delivered', 'returned')
    when 'delivered' then p_target_status = 'returned'
    else false
  end;

  if not v_allowed then
    raise exception 'The requested order status transition is not allowed';
  end if;

  if v_role = 'fulfillment' and not (
    (v_order.status = 'processing' and p_target_status = 'packed')
    or (v_order.status = 'packed' and p_target_status = 'ready_for_dispatch')
    or (v_order.status = 'ready_for_dispatch' and p_target_status = 'dispatched')
    or (v_order.status = 'dispatched' and p_target_status = 'delivered')
  ) then
    raise exception 'Fulfilment staff cannot perform this order transition';
  end if;

  update public.orders
  set status = p_target_status,
      updated_by = p_actor_id,
      updated_at = pg_catalog.now(),
      status_updated_at = pg_catalog.now()
  where id = p_order_id
    and deployment_environment = p_environment
  returning * into v_order;

  insert into public.order_events (order_id, event_type, from_status, to_status, note, actor_id)
  values (
    p_order_id,
    'status_changed',
    v_previous_status,
    p_target_status,
    nullif(pg_catalog.btrim(coalesce(p_note, '')), ''),
    p_actor_id
  );

  insert into private.audit_events (
    actor_id, action, entity_type, entity_id, before_json, after_json
  ) values (
    p_actor_id, 'order.status_change', 'order', p_order_id,
    pg_catalog.jsonb_build_object('status', v_previous_status),
    pg_catalog.jsonb_build_object('status', p_target_status, 'deployment_environment', p_environment)
  );

  return pg_catalog.jsonb_build_object(
    'id', v_order.id,
    'order_number', v_order.order_number,
    'status', v_order.status,
    'status_updated_at', v_order.status_updated_at
  );
end;
$function$;

revoke all on function public.admin_transition_manual_order(uuid, text, uuid, text, text)
  from public, anon, authenticated;
grant execute on function public.admin_transition_manual_order(uuid, text, uuid, text, text)
  to service_role;
