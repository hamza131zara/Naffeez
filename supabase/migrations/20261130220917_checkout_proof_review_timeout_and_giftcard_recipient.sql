-- Phase 4.2D: bound customer receipt review time and enforce named gift-card recipients.
alter table public.checkout_settings
  add column if not exists proof_review_hours integer not null default 48;
alter table public.checkout_settings
  drop constraint if exists checkout_settings_proof_review_hours_check;
alter table public.checkout_settings
  add constraint checkout_settings_proof_review_hours_check
  check (proof_review_hours between 1 and 168);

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
    raise exception 'A signed-in customer and valid deployment environment are required';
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
    and pg_catalog.lower(zone.city_name) = pg_catalog.lower(v_address.city)
    and (zone.province_name is null or pg_catalog.lower(zone.province_name) = pg_catalog.lower(coalesce(v_address.province, '')))
    and (zone.postal_prefix is null or upper(coalesce(v_address.postal_code, '')) like upper(zone.postal_prefix) || '%')
  order by case when zone.postal_prefix is null then 1 else 0 end,
    case when zone.province_name is null then 1 else 0 end, zone.priority desc, zone.created_at desc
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

  v_shipping := v_zone.shipping_fee_minor;
  if v_zone.free_shipping_min_minor is not null and v_subtotal >= v_zone.free_shipping_min_minor then v_shipping := 0; end if;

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
      select 1 from public.orders order_row where order_row.user_id = p_user_id
        and order_row.deployment_environment = p_environment and order_row.status not in ('cancelled', 'returned')
    ) then raise exception 'This voucher is only available on a first purchase'; end if;

    select count(*) into v_redemptions from public.voucher_redemptions redemption
    where redemption.voucher_id = v_voucher.id and redemption.deployment_environment = p_environment;
    if v_voucher.total_redemption_limit is not null and v_redemptions >= v_voucher.total_redemption_limit then
      raise exception 'This voucher has reached its total redemption limit';
    end if;
    select count(*) into v_customer_redemptions from public.voucher_redemptions redemption
    where redemption.voucher_id = v_voucher.id and redemption.user_id = p_user_id
      and redemption.deployment_environment = p_environment;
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
        pg_catalog.lower(coalesce((select auth_user.email from auth.users auth_user where auth_user.id = p_user_id), ''))) then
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
$function$
;

CREATE OR REPLACE FUNCTION public.release_expired_checkout_reservations(p_environment text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_order record;
  v_released integer := 0;
begin
  if p_environment not in ('staging','production') then raise exception 'Invalid deployment environment'; end if;
  for v_order in
    select order_row.id
    from public.orders order_row
    join public.order_payments payment on payment.order_id=order_row.id
    where order_row.deployment_environment=p_environment
      and order_row.stock_allocation_status='reserved'
      and order_row.reservation_expires_at is not null
      and order_row.reservation_expires_at<=pg_catalog.now()
      and order_row.status='new'
      and payment.payment_status in ('awaiting_proof','proof_submitted','cod_due')
    order by order_row.reservation_expires_at,order_row.id
    for update of order_row skip locked
  loop
    perform private.release_order_stock(v_order.id);
    update public.orders
    set status='cancelled',stock_allocation_status='released',reservation_expires_at=null,
        status_updated_at=pg_catalog.now(),updated_at=pg_catalog.now()
    where id=v_order.id;
    update public.order_payments
    set payment_status='expired',updated_at=pg_catalog.now()
    where order_id=v_order.id and payment_status in ('awaiting_proof','cod_due');
    insert into public.order_events(order_id,event_type,from_status,to_status,note)
    values(v_order.id,'status_changed','new','cancelled','Checkout reservation expired before payment or order confirmation.'),
          (v_order.id,'reservation_expired',null,null,'Reserved stock was released after the payment/order hold expired.');
    v_released:=v_released+1;
  end loop;
  return v_released;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.checkout_submit_payment_proof(p_user_id uuid, p_environment text, p_order_id uuid, p_storage_path text, p_mime_type text, p_file_size_bytes integer, p_customer_reference text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_payment public.order_payments%rowtype;
  v_settings public.checkout_settings%rowtype;
  v_expiry timestamptz;
  v_proof_id uuid := pg_catalog.gen_random_uuid();
begin
  if p_user_id is null or p_environment not in ('staging', 'production')
    or p_mime_type not in ('image/jpeg', 'image/png', 'application/pdf')
    or p_file_size_bytes not between 1 and 5242880
    or (p_customer_reference is not null and length(p_customer_reference) > 120)
    or p_storage_path not like p_user_id::text || '/' || p_order_id::text || '/%' then
    raise exception 'Invalid payment proof details';
  end if;

  select payment.* into v_payment
  from public.order_payments payment
  join public.orders order_row on order_row.id = payment.order_id
  where payment.order_id = p_order_id and payment.deployment_environment = p_environment
    and payment.user_id = p_user_id and payment.method_code in ('easypaisa', 'bank_transfer')
    and payment.payment_status = 'awaiting_proof' and order_row.user_id = p_user_id
    and order_row.status = 'new'
    and (order_row.reservation_expires_at is null or order_row.reservation_expires_at > pg_catalog.now())
  for update of payment;
  if not found then raise exception 'This order is not accepting a payment receipt'; end if;

  select * into v_settings from public.checkout_settings
  where deployment_environment = p_environment;
  if not found then raise exception 'Checkout settings are unavailable'; end if;
  v_expiry := pg_catalog.now() + pg_catalog.make_interval(hours => v_settings.proof_review_hours);

  insert into public.payment_proofs (
    id, deployment_environment, order_payment_id, order_id, user_id, storage_path, mime_type,
    file_size_bytes, customer_reference, proof_status
  ) values (
    v_proof_id, p_environment, v_payment.id, p_order_id, p_user_id, p_storage_path, p_mime_type,
    p_file_size_bytes, nullif(pg_catalog.btrim(coalesce(p_customer_reference, '')), ''), 'submitted'
  );
  update public.order_payments set payment_status = 'proof_submitted',
    customer_reference = nullif(pg_catalog.btrim(coalesce(p_customer_reference, '')), ''),
    updated_at = pg_catalog.now() where id = v_payment.id;
  update public.orders set reservation_expires_at = v_expiry where id = p_order_id;
  update public.inventory_reservations set expires_at = v_expiry
  where order_id = p_order_id and reservation_status = 'reserved';
  insert into public.order_events (order_id, event_type, note, actor_id)
  values (p_order_id, 'payment_proof_submitted', 'Customer submitted a payment receipt for review.', p_user_id);
  return v_proof_id;
end;
$function$
;
