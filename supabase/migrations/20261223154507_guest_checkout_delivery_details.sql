-- Guest checkout keeps the existing transactional quote, stock reservation and payment workflows.
-- Customers enter delivery details at checkout; no permanent sign-up or password is required.

alter table public.customer_addresses
  add column if not exists second_phone text,
  add column if not exists contact_email text;

alter table public.customers
  add column if not exists second_phone text;

alter table public.orders
  add column if not exists customer_second_phone_snapshot text;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.customer_addresses'::regclass and conname = 'customer_addresses_second_phone_check') then
    alter table public.customer_addresses add constraint customer_addresses_second_phone_check
      check (second_phone is null or (second_phone = btrim(second_phone) and second_phone ~ '^[+0-9() .-]{7,24}$'));
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.customer_addresses'::regclass and conname = 'customer_addresses_contact_email_check') then
    alter table public.customer_addresses add constraint customer_addresses_contact_email_check
      check (contact_email is null or (length(contact_email) <= 254 and position('@' in contact_email) > 1));
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.customers'::regclass and conname = 'customers_second_phone_check') then
    alter table public.customers add constraint customers_second_phone_check
      check (second_phone is null or (second_phone = btrim(second_phone) and second_phone ~ '^[+0-9() .-]{7,24}$'));
  end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.orders'::regclass and conname = 'orders_customer_second_phone_snapshot_check') then
    alter table public.orders add constraint orders_customer_second_phone_snapshot_check
      check (customer_second_phone_snapshot is null or
        (customer_second_phone_snapshot = btrim(customer_second_phone_snapshot) and customer_second_phone_snapshot ~ '^[+0-9() .-]{7,24}$'));
  end if;
end;
$$;

CREATE OR REPLACE FUNCTION private.checkout_calculate_quote(p_user_id uuid, p_environment text, p_address_id uuid, p_payment_method_code text, p_items jsonb, p_voucher_code text, p_gift_card_hash text, p_lock boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_settings public.checkout_settings%rowtype;
  v_address public.customer_addresses%rowtype;
  v_profile public.customer_profiles%rowtype;
  v_zone public.delivery_zones%rowtype;
  v_method public.checkout_payment_methods%rowtype;
  v_voucher public.promotion_vouchers%rowtype;
  v_gift_card public.gift_cards%rowtype;
  v_item jsonb;
  v_line jsonb;
  v_lines jsonb := '[]'::jsonb;
  v_variant_id uuid;
  v_quantity integer;
  v_variant record;
  v_subtotal bigint := 0;
  v_shipping bigint := 0;
  v_eligible_subtotal bigint := 0;
  v_discount bigint := 0;
  v_gift_card_applied bigint := 0;
  v_total bigint := 0;
  v_payment_code text;
  v_redemptions bigint := 0;
  v_customer_redemptions bigint := 0;
begin
  if p_user_id is null or p_environment not in ('staging', 'production') then
    raise exception 'A valid checkout session and deployment environment are required';
  end if;

  select * into v_settings from public.checkout_settings where deployment_environment = p_environment;
  if not found or not v_settings.checkout_enabled then raise exception 'Customer checkout is not enabled yet'; end if;

  select * into v_profile from public.customer_profiles where user_id = p_user_id;
  if not found or length(btrim(coalesce(v_profile.full_name, ''))) < 2 then
    raise exception 'Complete your customer profile before checkout';
  end if;

  select * into v_address from public.customer_addresses where id = p_address_id and user_id = p_user_id;
  if not found then raise exception 'Select one of your saved delivery addresses'; end if;
  if length(btrim(coalesce(v_address.phone, ''))) < 7 then raise exception 'The selected address needs a valid mobile/WhatsApp number'; end if;

  select * into v_zone from public.delivery_zones zone
  where zone.deployment_environment = p_environment
    and zone.is_active = true
    and (
      zone.is_countrywide = true
      or (
        pg_catalog.lower(zone.city_name) = pg_catalog.lower(v_address.city)
        and (zone.province_name is null or pg_catalog.lower(zone.province_name) = pg_catalog.lower(coalesce(v_address.province, '')))
        and (zone.postal_prefix is null or upper(coalesce(v_address.postal_code, '')) like upper(zone.postal_prefix) || '%')
      )
    )
  order by
    case when zone.is_countrywide then 1 else 0 end,
    case when zone.postal_prefix is null then 1 else 0 end,
    case when zone.province_name is null then 1 else 0 end,
    zone.priority desc, zone.created_at desc
  limit 1;
  if not found then raise exception 'Naffeez does not currently have a delivery zone for this address'; end if;

  if p_items is null or pg_catalog.jsonb_typeof(p_items) <> 'array'
     or pg_catalog.jsonb_array_length(p_items) < 1 or pg_catalog.jsonb_array_length(p_items) > 20 then
    raise exception 'Your bag must contain between 1 and 20 product variants';
  end if;
  if exists (
    select 1 from pg_catalog.jsonb_array_elements(p_items) item
    group by item.value ->> 'variant_id' having count(*) > 1
  ) then raise exception 'The bag contains a duplicate product variant'; end if;

  if p_lock then
    perform level.variant_id from public.inventory_levels level
    where level.variant_id in (
      select (item.value ->> 'variant_id')::uuid from pg_catalog.jsonb_array_elements(p_items) item
    )
    order by level.variant_id for update;
  end if;

  for v_item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    begin
      v_variant_id := (v_item ->> 'variant_id')::uuid;
      v_quantity := (v_item ->> 'quantity')::integer;
    exception when others then raise exception 'A bag item has an invalid variant or quantity';
    end;
    if v_quantity is null or v_quantity < 1 or v_quantity > 10 then
      raise exception 'Each product quantity must be between 1 and 10';
    end if;

    select variant.id, variant.product_id, variant.sku, variant.size_label, variant.color_name,
      variant.price_override_minor, variant.is_active, product.title, product.slug,
      product.base_price_minor, product.category_id, product.status,
      coalesce(level.quantity_available, 0) as available_quantity
    into v_variant
    from public.product_variants variant
    join public.products product on product.id = variant.product_id
      and product.deployment_environment = variant.deployment_environment
    left join public.inventory_levels level on level.variant_id = variant.id
    where variant.id = v_variant_id and variant.deployment_environment = p_environment
      and product.deployment_environment = p_environment and variant.is_active = true
      and product.status = 'published' and product.slug not like 'sample-%';
    if not found then raise exception 'A product in your bag is no longer available for purchase'; end if;
    if v_variant.available_quantity < v_quantity then
      raise exception 'Only % units remain for % (%). Update your bag and try again.',
        v_variant.available_quantity, v_variant.title, coalesce(v_variant.size_label, 'selected variant');
    end if;
    if v_variant.category_id is not null and not exists (
      select 1 from public.categories category where category.id = v_variant.category_id
        and category.deployment_environment = p_environment and category.is_active = true
    ) then raise exception 'A product category is no longer available'; end if;

    v_line := pg_catalog.jsonb_build_object(
      'product_id', v_variant.product_id, 'variant_id', v_variant.id, 'title', v_variant.title,
      'sku', v_variant.sku, 'size', v_variant.size_label, 'color', v_variant.color_name,
      'category_id', v_variant.category_id, 'quantity', v_quantity,
      'unit_price_minor', coalesce(v_variant.price_override_minor, v_variant.base_price_minor),
      'line_total_minor', coalesce(v_variant.price_override_minor, v_variant.base_price_minor) * v_quantity
    );
    v_lines := v_lines || pg_catalog.jsonb_build_array(v_line);
    v_subtotal := v_subtotal + (coalesce(v_variant.price_override_minor, v_variant.base_price_minor) * v_quantity);
  end loop;

  if v_zone.free_shipping_min_minor is not null and v_subtotal >= v_zone.free_shipping_min_minor then
    v_shipping := 0;
  elsif v_zone.shipping_fee_minor is null then
    raise exception 'Delivery fee for this address has not been configured yet. Please contact Naffeez support';
  else
    v_shipping := v_zone.shipping_fee_minor;
  end if;

  if nullif(pg_catalog.upper(pg_catalog.btrim(coalesce(p_voucher_code, ''))), '') is not null then
    if p_lock then
      select * into v_voucher from public.promotion_vouchers voucher
      where voucher.deployment_environment = p_environment and voucher.code = pg_catalog.upper(pg_catalog.btrim(p_voucher_code))
      for update;
    else
      select * into v_voucher from public.promotion_vouchers voucher
      where voucher.deployment_environment = p_environment and voucher.code = pg_catalog.upper(pg_catalog.btrim(p_voucher_code));
    end if;
    if not found or not v_voucher.is_active or v_voucher.starts_at > pg_catalog.now()
      or (v_voucher.ends_at is not null and v_voucher.ends_at <= pg_catalog.now()) then
      raise exception 'That voucher is invalid, inactive or outside its validity period';
    end if;
    if v_subtotal < v_voucher.min_subtotal_minor then
      raise exception 'This voucher requires a minimum merchandise spend of PKR %', (v_voucher.min_subtotal_minor / 100.0);
    end if;
    select coalesce(pg_catalog.sum((line.value ->> 'line_total_minor')::bigint), 0) into v_eligible_subtotal
    from pg_catalog.jsonb_array_elements(v_lines) line
    where (pg_catalog.cardinality(v_voucher.allowed_product_ids) = 0
      or (line.value ->> 'product_id')::uuid = any(v_voucher.allowed_product_ids))
      and not ((line.value ->> 'product_id')::uuid = any(v_voucher.excluded_product_ids))
      and (pg_catalog.cardinality(v_voucher.allowed_category_ids) = 0
      or (line.value ->> 'category_id')::uuid = any(v_voucher.allowed_category_ids))
      and not ((line.value ->> 'category_id')::uuid = any(v_voucher.excluded_category_ids));
    if v_eligible_subtotal <= 0 then raise exception 'This voucher does not apply to the products in your bag'; end if;

    if v_voucher.first_order_only and exists (
      select 1 from public.orders order_row
      where order_row.deployment_environment = p_environment
        and order_row.status not in ('cancelled', 'returned')
        and pg_catalog.regexp_replace(order_row.customer_phone_snapshot, '[^0-9]', '', 'g')
          = pg_catalog.regexp_replace(v_address.phone, '[^0-9]', '', 'g')
    ) then raise exception 'This voucher is only available on a first purchase'; end if;

    select count(*) into v_redemptions from public.voucher_redemptions redemption
    where redemption.voucher_id = v_voucher.id and redemption.deployment_environment = p_environment;
    if v_voucher.total_redemption_limit is not null and v_redemptions >= v_voucher.total_redemption_limit then
      raise exception 'This voucher has reached its total redemption limit';
    end if;
    select count(*) into v_customer_redemptions
    from public.voucher_redemptions redemption
    join public.orders prior_order on prior_order.id = redemption.order_id
    where redemption.voucher_id = v_voucher.id
      and redemption.deployment_environment = p_environment
      and pg_catalog.regexp_replace(prior_order.customer_phone_snapshot, '[^0-9]', '', 'g')
        = pg_catalog.regexp_replace(v_address.phone, '[^0-9]', '', 'g');
    if v_customer_redemptions >= v_voucher.per_customer_redemption_limit then
      raise exception 'You have already used this voucher the maximum number of times';
    end if;

    if v_voucher.reward_type = 'percentage' then
      v_discount := pg_catalog.floor(v_eligible_subtotal * v_voucher.percent_off / 100.0)::bigint;
    elsif v_voucher.reward_type = 'fixed_amount' then
      v_discount := pg_catalog.least(v_eligible_subtotal, v_voucher.fixed_amount_minor);
    elsif v_voucher.reward_type = 'free_delivery' then
      v_discount := v_shipping;
    end if;
    if v_voucher.max_discount_minor is not null then v_discount := pg_catalog.least(v_discount, v_voucher.max_discount_minor); end if;
    v_discount := pg_catalog.least(v_discount, v_subtotal + v_shipping);
  end if;

  if p_gift_card_hash is not null and p_gift_card_hash <> '' then
    if p_lock then
      select * into v_gift_card from public.gift_cards card
      where card.deployment_environment = p_environment and card.code_hash = p_gift_card_hash
      for update;
    else
      select * into v_gift_card from public.gift_cards card
      where card.deployment_environment = p_environment and card.code_hash = p_gift_card_hash;
    end if;
    if not found or v_gift_card.status <> 'active' or v_gift_card.balance_minor <= 0
      or v_gift_card.starts_at > pg_catalog.now()
      or (v_gift_card.expires_at is not null and v_gift_card.expires_at <= pg_catalog.now())
      or (v_gift_card.assigned_user_id is not null and v_gift_card.assigned_user_id <> p_user_id)
      or (v_gift_card.recipient_email is not null and pg_catalog.lower(v_gift_card.recipient_email) <>
        pg_catalog.lower(coalesce(nullif(v_address.contact_email, ''),
          (select auth_user.email from auth.users auth_user where auth_user.id = p_user_id), ''))) then
      raise exception 'This gift card is invalid, expired or unavailable to this account';
    end if;
    v_gift_card_applied := pg_catalog.least(v_gift_card.balance_minor, pg_catalog.greatest(0, v_subtotal + v_shipping - v_discount));
  end if;

  v_total := pg_catalog.greatest(0, v_subtotal + v_shipping - v_discount - v_gift_card_applied);
  v_payment_code := case when v_total = 0 then 'gift_card' else p_payment_method_code end;

  if v_total > 0 then
    select * into v_method from public.checkout_payment_methods method
    where method.deployment_environment = p_environment and method.method_code = p_payment_method_code and method.is_active = true;
    if not found then raise exception 'The selected payment method is not enabled'; end if;
    if p_payment_method_code = 'cod' and not v_zone.cod_enabled then raise exception 'Cash on Delivery is not available for this delivery zone'; end if;
    if p_payment_method_code <> 'cod' and not v_zone.prepaid_enabled then raise exception 'Prepaid QR payments are not available for this delivery zone'; end if;
  end if;

  return pg_catalog.jsonb_build_object(
    'lines', v_lines, 'delivery_zone_id', v_zone.id, 'delivery_zone_name', v_zone.zone_name,
    'subtotal_minor', v_subtotal, 'shipping_minor', v_shipping, 'discount_minor', v_discount,
    'gift_card_minor', v_gift_card_applied, 'total_minor', v_total,
    'voucher_id', case when v_voucher.id is null then null else v_voucher.id end,
    'voucher_code', case when v_voucher.id is null then null else v_voucher.code end,
    'voucher_title', case when v_voucher.id is null then null else v_voucher.title end,
    'gift_card_id', case when v_gift_card.id is null then null else v_gift_card.id end,
    'gift_card_suffix', case when v_gift_card.id is null then null else v_gift_card.code_suffix end,
    'payment_method_code', v_payment_code
  );
end;
$function$;

CREATE OR REPLACE FUNCTION public.checkout_create_order(p_user_id uuid, p_environment text, p_idempotency_key uuid, p_address_id uuid, p_payment_method_code text, p_items jsonb, p_voucher_code text DEFAULT NULL::text, p_gift_card_hash text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_existing public.orders%rowtype;
  v_quote jsonb;
  v_order_id uuid := pg_catalog.gen_random_uuid();
  v_order_number text;
  v_profile public.customer_profiles%rowtype;
  v_address public.customer_addresses%rowtype;
  v_email text;
  v_is_anonymous boolean := false;
  v_customer_id uuid;
  v_line jsonb;
  v_variant_id uuid;
  v_quantity integer;
  v_expiry timestamptz;
  v_settings public.checkout_settings%rowtype;
  v_payment_status text;
  v_payment_code text;
  v_gift_card_id uuid;
  v_gift_card_balance bigint;
  v_method public.checkout_payment_methods%rowtype;
begin
  if p_user_id is null or p_environment not in ('staging', 'production') or p_idempotency_key is null then
    raise exception 'A valid checkout session, environment and submission key are required';
  end if;
  if not exists (select 1 from auth.users auth_user where auth_user.id = p_user_id) then raise exception 'Customer account not found'; end if;

  perform public.release_expired_checkout_reservations(p_environment);

  select * into v_existing from public.orders order_row
  where order_row.deployment_environment = p_environment and order_row.idempotency_key = p_idempotency_key;
  if found then
    if v_existing.user_id is distinct from p_user_id then raise exception 'Checkout submission key already belongs to another customer'; end if;
    return pg_catalog.jsonb_build_object(
      'order_id', v_existing.id, 'order_number', v_existing.order_number, 'total_minor', v_existing.total_minor,
      'status', v_existing.status, 'duplicate_submission', true
    );
  end if;

  v_quote := private.checkout_calculate_quote(
    p_user_id, p_environment, p_address_id, p_payment_method_code, p_items, p_voucher_code, p_gift_card_hash, true
  );

  select * into v_profile from public.customer_profiles where user_id = p_user_id;
  select * into v_address from public.customer_addresses where id = p_address_id and user_id = p_user_id;
  select auth_user.is_anonymous,
    coalesce(nullif(auth_user.email, ''), nullif(v_address.contact_email, ''))
    into v_is_anonymous, v_email
  from auth.users auth_user where auth_user.id = p_user_id;

  if v_is_anonymous then
    insert into public.customers (
      deployment_environment, linked_user_id, full_name, phone, second_phone, email, created_by, updated_by
    ) values (
      p_environment, null, v_profile.full_name, v_address.phone, v_address.second_phone, v_email, p_user_id, p_user_id
    )
    on conflict (deployment_environment, phone_normalized) do nothing
    returning id into v_customer_id;

    if v_customer_id is null then
      select customer.id into v_customer_id
      from public.customers customer
      where customer.deployment_environment = p_environment
        and customer.phone_normalized = pg_catalog.regexp_replace(v_address.phone, '[^0-9]', '', 'g')
      limit 1;
    end if;
  else
    insert into public.customers (
      deployment_environment, linked_user_id, full_name, phone, second_phone, email, created_by, updated_by
    ) values (
      p_environment, p_user_id, v_profile.full_name, v_address.phone, v_address.second_phone, v_email, p_user_id, p_user_id
    )
    on conflict (deployment_environment, phone_normalized) do update
      set linked_user_id = coalesce(public.customers.linked_user_id, excluded.linked_user_id),
          full_name = excluded.full_name, phone = excluded.phone, second_phone = excluded.second_phone,
          email = excluded.email, updated_by = excluded.updated_by, updated_at = pg_catalog.now()
      where public.customers.linked_user_id is null or public.customers.linked_user_id = p_user_id
    returning id into v_customer_id;
  end if;
  if v_customer_id is null then raise exception 'This phone number could not be saved for the order. Contact Naffeez support.'; end if;

  v_order_number := (case when p_environment = 'staging' then 'NF-STG-' else 'NF-' end)
    || pg_catalog.upper(pg_catalog.substr(pg_catalog.replace(v_order_id::text, '-', ''), 1, 12));

  insert into public.orders (
    id, deployment_environment, order_number, idempotency_key, customer_id, user_id, source, status,
    customer_name_snapshot, customer_phone_snapshot, customer_second_phone_snapshot, customer_email_snapshot,
    address_line1_snapshot, address_line2_snapshot, city_snapshot, province_snapshot,
    postal_code_snapshot, delivery_instructions_snapshot,
    subtotal_minor, shipping_minor, discount_minor, gift_card_minor, voucher_code_snapshot, total_minor,
    stock_allocation_status, stock_reserved_at, reservation_expires_at, created_by, updated_by
  ) values (
    v_order_id, p_environment, v_order_number, p_idempotency_key, v_customer_id, p_user_id, 'online', 'new',
    v_address.recipient_name, v_address.phone, v_address.second_phone, v_email,
    v_address.address_line1, v_address.address_line2, v_address.city, v_address.province,
    v_address.postal_code, v_address.delivery_instructions,
    (v_quote ->> 'subtotal_minor')::bigint, (v_quote ->> 'shipping_minor')::bigint,
    (v_quote ->> 'discount_minor')::bigint, (v_quote ->> 'gift_card_minor')::bigint,
    nullif(v_quote ->> 'voucher_code', ''), (v_quote ->> 'total_minor')::bigint,
    'reserved', pg_catalog.now(), null, p_user_id, p_user_id
  );

  for v_line in select value from pg_catalog.jsonb_array_elements(v_quote -> 'lines')
  loop
    insert into public.order_items (
      order_id, line_number, product_id, variant_id, title_snapshot, sku_snapshot, size_snapshot, color_snapshot,
      quantity, unit_price_minor, line_total_minor
    ) values (
      v_order_id, (select count(*)::integer + 1 from public.order_items where order_id = v_order_id),
      (v_line ->> 'product_id')::uuid, (v_line ->> 'variant_id')::uuid,
      v_line ->> 'title', v_line ->> 'sku', v_line ->> 'size', v_line ->> 'color',
      (v_line ->> 'quantity')::integer, (v_line ->> 'unit_price_minor')::bigint, (v_line ->> 'line_total_minor')::bigint
    );
    v_variant_id := (v_line ->> 'variant_id')::uuid;
    v_quantity := (v_line ->> 'quantity')::integer;
    update public.inventory_levels
    set quantity_reserved = quantity_reserved + v_quantity, updated_at = pg_catalog.now()
    where variant_id = v_variant_id and quantity_available >= v_quantity;
    if not found then raise exception 'Stock changed during checkout. Please review your bag and try again.'; end if;
    insert into public.inventory_reservations (deployment_environment, order_id, variant_id, quantity, reservation_status)
    values (p_environment, v_order_id, v_variant_id, v_quantity, 'reserved');
  end loop;

  if nullif(v_quote ->> 'voucher_id', '') is not null then
    insert into public.voucher_redemptions (deployment_environment, voucher_id, user_id, order_id, discount_minor)
    values (p_environment, (v_quote ->> 'voucher_id')::uuid, p_user_id, v_order_id, (v_quote ->> 'discount_minor')::bigint);
    insert into public.order_events (order_id, event_type, note, actor_id)
    values (v_order_id, 'voucher_redeemed', 'Voucher ' || (v_quote ->> 'voucher_code') || ' applied.', p_user_id);
  end if;

  if nullif(v_quote ->> 'gift_card_id', '') is not null then
    v_gift_card_id := (v_quote ->> 'gift_card_id')::uuid;
    v_gift_card_balance := (v_quote ->> 'gift_card_minor')::bigint;
    update public.gift_cards
    set balance_minor = balance_minor - v_gift_card_balance,
        status = case when balance_minor - v_gift_card_balance = 0 then 'exhausted' else 'active' end,
        updated_at = pg_catalog.now(), updated_by = p_user_id
    where id = v_gift_card_id and deployment_environment = p_environment and balance_minor >= v_gift_card_balance;
    if not found then raise exception 'Gift card balance changed during checkout. Please retry.'; end if;
    insert into public.gift_card_transactions (
      deployment_environment, gift_card_id, order_id, transaction_type, amount_delta_minor, balance_after_minor, reason, actor_id
    ) select p_environment, card.id, v_order_id, 'redeemed', -v_gift_card_balance, card.balance_minor,
      'Gift card applied to online order ' || v_order_number, p_user_id
      from public.gift_cards card where card.id = v_gift_card_id;
    insert into public.order_events (order_id, event_type, note, actor_id)
    values (v_order_id, 'gift_card_redeemed', 'Gift card balance applied to the order.', p_user_id);
  end if;

  v_payment_code := v_quote ->> 'payment_method_code';
  if v_payment_code <> 'gift_card' then
    select * into v_method
    from public.checkout_payment_methods method
    where method.deployment_environment = p_environment
      and method.method_code = v_payment_code
      and method.is_active = true
    for share;
    if not found then raise exception 'The selected payment method is no longer enabled'; end if;
  end if;
  if (v_quote ->> 'total_minor')::bigint = 0 then
    v_payment_status := 'gift_card_paid';
  elsif v_payment_code = 'cod' then
    v_payment_status := 'cod_due';
  else
    v_payment_status := 'awaiting_proof';
  end if;

  select * into v_settings from public.checkout_settings where deployment_environment = p_environment;
  if v_payment_status = 'cod_due' then
    v_expiry := pg_catalog.now() + pg_catalog.make_interval(hours => v_settings.cod_reservation_hours);
  elsif v_payment_status = 'awaiting_proof' then
    v_expiry := pg_catalog.now() + pg_catalog.make_interval(mins => v_settings.qr_reservation_minutes);
  else
    v_expiry := null;
  end if;
  update public.orders set reservation_expires_at = v_expiry where id = v_order_id;
  update public.inventory_reservations set expires_at = v_expiry where order_id = v_order_id and reservation_status = 'reserved';

  insert into public.order_payments (
    deployment_environment, order_id, user_id, method_code, payment_status, amount_due_minor, amount_paid_minor,
    display_name_snapshot, account_title_snapshot, account_reference_snapshot,
    bank_name_snapshot, instructions_snapshot, qr_storage_path_snapshot
  ) values (
    p_environment, v_order_id, p_user_id, v_payment_code, v_payment_status, (v_quote ->> 'total_minor')::bigint,
    case when v_payment_status = 'gift_card_paid' then (v_quote ->> 'total_minor')::bigint else 0 end,
    case when v_payment_code = 'gift_card' then 'Gift Card' else v_method.display_name end,
    v_method.account_title,
    v_method.account_reference,
    v_method.bank_name,
    v_method.instructions,
    v_method.qr_storage_path
  );

  insert into public.order_events (order_id, event_type, from_status, to_status, note, actor_id)
  values (v_order_id, 'order_created', null, 'new', 'Online checkout order created; stock reserved atomically.', p_user_id);
  insert into public.order_events (order_id, event_type, note, actor_id)
  values (v_order_id, 'payment_method_selected', 'Payment method: ' || v_payment_code || '. Amount due: PKR ' || ((v_quote ->> 'total_minor')::bigint / 100.0)::text, p_user_id);

  insert into private.audit_events (actor_id, action, entity_type, entity_id, before_json, after_json)
  values (p_user_id, 'order.checkout_create', 'order', v_order_id, null,
    pg_catalog.jsonb_build_object(
      'deployment_environment', p_environment, 'order_number', v_order_number, 'payment_method', v_payment_code,
      'payment_status', v_payment_status, 'total_minor', (v_quote ->> 'total_minor')::bigint,
      'stock_allocation_status', 'reserved', 'voucher_code', v_quote ->> 'voucher_code',
      'gift_card_minor', (v_quote ->> 'gift_card_minor')::bigint
    )
  );

  return pg_catalog.jsonb_build_object(
    'order_id', v_order_id, 'order_number', v_order_number,
    'total_minor', (v_quote ->> 'total_minor')::bigint, 'payment_method_code', v_payment_code,
    'payment_status', v_payment_status, 'reservation_expires_at', v_expiry, 'duplicate_submission', false
  );
end;
$function$;
