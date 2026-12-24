-- Phase 4.2D: freeze the payment destination/instructions shown when an order is placed.
alter table public.order_payments
  add column if not exists display_name_snapshot text null,
  add column if not exists account_title_snapshot text null,
  add column if not exists account_reference_snapshot text null,
  add column if not exists bank_name_snapshot text null,
  add column if not exists instructions_snapshot text null,
  add column if not exists qr_storage_path_snapshot text null;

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
    raise exception 'A signed-in customer, environment and checkout submission key are required';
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
  select email into v_email from auth.users where id = p_user_id;

  insert into public.customers (deployment_environment, linked_user_id, full_name, phone, email, created_by, updated_by)
  values (p_environment, p_user_id, v_profile.full_name, v_address.phone, v_email, p_user_id, p_user_id)
  on conflict (deployment_environment, phone_normalized) do update
    set linked_user_id = coalesce(public.customers.linked_user_id, excluded.linked_user_id),
        full_name = excluded.full_name, phone = excluded.phone, email = excluded.email,
        updated_by = excluded.updated_by, updated_at = pg_catalog.now()
    where public.customers.linked_user_id is null or public.customers.linked_user_id = p_user_id
  returning id into v_customer_id;
  if v_customer_id is null then raise exception 'This phone number is already linked to a different customer account. Contact Naffeez support.'; end if;

  v_order_number := (case when p_environment = 'staging' then 'NF-STG-' else 'NF-' end)
    || pg_catalog.upper(pg_catalog.substr(pg_catalog.replace(v_order_id::text, '-', ''), 1, 12));

  insert into public.orders (
    id, deployment_environment, order_number, idempotency_key, customer_id, user_id, source, status,
    customer_name_snapshot, customer_phone_snapshot, customer_email_snapshot,
    address_line1_snapshot, address_line2_snapshot, city_snapshot, province_snapshot,
    postal_code_snapshot, delivery_instructions_snapshot,
    subtotal_minor, shipping_minor, discount_minor, gift_card_minor, voucher_code_snapshot, total_minor,
    stock_allocation_status, stock_reserved_at, reservation_expires_at, created_by, updated_by
  ) values (
    v_order_id, p_environment, v_order_number, p_idempotency_key, v_customer_id, p_user_id, 'online', 'new',
    v_address.recipient_name, v_address.phone, v_email,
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
$function$
;
