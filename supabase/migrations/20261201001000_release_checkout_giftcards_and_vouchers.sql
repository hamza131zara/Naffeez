-- Phase 4.2D: expiry, cancellation, return and stock release hardening.
CREATE OR REPLACE FUNCTION private.release_order_stock(p_order_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_reservation record;
  v_card_transaction record;
  v_refund bigint;
  v_balance bigint;
begin
  for v_reservation in
    select reservation.id, reservation.variant_id, reservation.quantity
    from public.inventory_reservations reservation
    where reservation.order_id = p_order_id
      and reservation.reservation_status = 'reserved'
    order by reservation.variant_id
    for update
  loop
    update public.inventory_levels
    set quantity_reserved = pg_catalog.greatest(0, quantity_reserved - v_reservation.quantity),
        updated_at = pg_catalog.now()
    where variant_id = v_reservation.variant_id;

    update public.inventory_reservations
    set reservation_status = 'released', released_at = pg_catalog.now(), expires_at = null
    where id = v_reservation.id;
  end loop;

  -- A voucher is consumed only while its order is active. Releasing the order restores eligibility.
  if exists(select 1 from public.voucher_redemptions where order_id = p_order_id) then
    delete from public.voucher_redemptions where order_id = p_order_id;
    insert into public.order_events(order_id,event_type,note)
    values(p_order_id,'voucher_released','Voucher redemption was released because the order was cancelled or returned.');
  end if;

  -- Return any stored value consumed by this order. Unique index prevents a second refund.
  for v_card_transaction in
    select transaction_row.id, transaction_row.gift_card_id, transaction_row.amount_delta_minor
    from public.gift_card_transactions transaction_row
    where transaction_row.order_id = p_order_id
      and transaction_row.transaction_type = 'redeemed'
      and transaction_row.amount_delta_minor < 0
      and not exists (
        select 1 from public.gift_card_transactions refund_row
        where refund_row.order_id = p_order_id
          and refund_row.gift_card_id = transaction_row.gift_card_id
          and refund_row.transaction_type = 'refunded'
      )
    order by transaction_row.gift_card_id
    for update
  loop
    v_refund := -v_card_transaction.amount_delta_minor;
    update public.gift_cards
    set balance_minor = balance_minor + v_refund,
        status = case
          when expires_at is not null and expires_at <= pg_catalog.now() then 'expired'
          when status = 'exhausted' then 'active'
          else status
        end,
        updated_at = pg_catalog.now()
    where id = v_card_transaction.gift_card_id
    returning balance_minor into v_balance;

    insert into public.gift_card_transactions(
      deployment_environment,gift_card_id,order_id,transaction_type,
      amount_delta_minor,balance_after_minor,reason
    )
    select card.deployment_environment,card.id,p_order_id,'refunded',
      v_refund,v_balance,'Stored value restored after order cancellation or return.'
    from public.gift_cards card
    where card.id = v_card_transaction.gift_card_id;

    insert into public.order_events(order_id,event_type,note)
    values(p_order_id,'gift_card_refunded','Gift-card value was restored after the order was cancelled or returned.');
  end loop;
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
    where order_id=v_order.id and payment_status in ('awaiting_proof','proof_submitted','cod_due');
    update public.payment_proofs
    set proof_status='expired'
    where order_id=v_order.id and proof_status='submitted';
    insert into public.order_events(order_id,event_type,from_status,to_status,note)
    values(v_order.id,'status_changed','new','cancelled','Checkout reservation expired before payment or order confirmation.'),
          (v_order.id,'reservation_expired',null,null,'Reserved stock was released after the payment/order hold expired.');
    v_released:=v_released+1;
  end loop;
  return v_released;
end;
$function$
;
CREATE OR REPLACE FUNCTION public.admin_transition_manual_order(p_actor_id uuid, p_environment text, p_order_id uuid, p_target_status text, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_role text;
  v_order public.orders%rowtype;
  v_previous_status text;
  v_allowed boolean := false;
  v_reservation record;
begin
  if p_environment is null or p_environment not in ('production','staging') then raise exception 'Invalid deployment environment'; end if;
  if p_actor_id is null or p_order_id is null then raise exception 'An authenticated admin actor and order are required'; end if;
  if p_target_status not in ('confirmed','processing','packed','ready_for_dispatch','dispatched','delivered','cancelled','returned') then
    raise exception 'Invalid target order status';
  end if;
  select membership.role into v_role from private.admin_memberships membership
  where membership.user_id=p_actor_id and membership.is_active=true;
  if v_role is null or v_role not in ('super_admin','admin','fulfillment') then raise exception 'Order fulfilment permission is required'; end if;

  select * into v_order from public.orders order_row
  where order_row.id=p_order_id and order_row.deployment_environment=p_environment
  for update;
  if not found then raise exception 'Order not found in this deployment environment'; end if;
  v_previous_status:=v_order.status;
  v_allowed:=case v_previous_status
    when 'new' then p_target_status in ('confirmed','cancelled')
    when 'confirmed' then p_target_status in ('processing','cancelled')
    when 'processing' then p_target_status in ('packed','cancelled')
    when 'packed' then p_target_status='ready_for_dispatch'
    when 'ready_for_dispatch' then p_target_status='dispatched'
    when 'dispatched' then p_target_status in ('delivered','returned')
    when 'delivered' then p_target_status='returned'
    else false end;
  if not v_allowed then raise exception 'The requested order status transition is not allowed'; end if;
  if v_role='fulfillment' and not (
    (v_order.status='processing' and p_target_status='packed')
    or (v_order.status='packed' and p_target_status='ready_for_dispatch')
    or (v_order.status='ready_for_dispatch' and p_target_status='dispatched')
    or (v_order.status='dispatched' and p_target_status='delivered')
  ) then raise exception 'Fulfilment staff cannot perform this order transition'; end if;

  if p_target_status='confirmed' then
    update public.orders set reservation_expires_at=null where id=p_order_id;
    update public.inventory_reservations set expires_at=null where order_id=p_order_id and reservation_status='reserved';
  elsif p_target_status in ('cancelled','returned') then
    perform private.release_order_stock(p_order_id);
    if v_order.stock_allocation_status='reserved' then
      update public.orders set stock_allocation_status='released',reservation_expires_at=null where id=p_order_id;
    end if;
    if p_target_status='cancelled' then
      update public.order_payments set payment_status='expired',updated_at=pg_catalog.now()
      where order_id=p_order_id and payment_status in ('awaiting_proof','proof_submitted','cod_due');
      update public.payment_proofs
      set proof_status='expired'
      where order_id=p_order_id and proof_status='submitted';
    end if;
  elsif p_target_status='dispatched' and v_order.stock_allocation_status='reserved' then
    for v_reservation in
      select reservation.id,reservation.variant_id,reservation.quantity
      from public.inventory_reservations reservation
      where reservation.order_id=p_order_id and reservation.reservation_status='reserved'
      order by reservation.variant_id for update
    loop
      update public.inventory_levels
      set quantity_on_hand=quantity_on_hand-v_reservation.quantity,
          quantity_reserved=pg_catalog.greatest(0,quantity_reserved-v_reservation.quantity),
          updated_at=pg_catalog.now()
      where variant_id=v_reservation.variant_id and quantity_on_hand>=v_reservation.quantity
        and quantity_reserved>=v_reservation.quantity;
      if not found then raise exception 'Reserved inventory changed; dispatch cannot be completed'; end if;
      insert into public.inventory_movements(variant_id,movement_type,quantity_delta,reason,reference_type,reference_id,actor_id)
      values(v_reservation.variant_id,'order_fulfilment',-v_reservation.quantity,
        'Stock deducted when order was dispatched','order',p_order_id,p_actor_id);
      update public.inventory_reservations
      set reservation_status='deducted',deducted_at=pg_catalog.now(),expires_at=null
      where id=v_reservation.id;
    end loop;
    update public.orders set stock_allocation_status='deducted',reservation_expires_at=null where id=p_order_id;
  end if;

  update public.orders set status=p_target_status,updated_by=p_actor_id,
    updated_at=pg_catalog.now(),status_updated_at=pg_catalog.now()
  where id=p_order_id and deployment_environment=p_environment returning * into v_order;

  insert into public.order_events(order_id,event_type,from_status,to_status,note,actor_id)
  values(p_order_id,'status_changed',v_previous_status,p_target_status,nullif(pg_catalog.btrim(coalesce(p_note,'')),''),p_actor_id);
  insert into private.audit_events(actor_id,action,entity_type,entity_id,before_json,after_json)
  values(p_actor_id,'order.status_change','order',p_order_id,
    pg_catalog.jsonb_build_object('status',v_previous_status),
    pg_catalog.jsonb_build_object('status',p_target_status,'stock_allocation_status',v_order.stock_allocation_status,'deployment_environment',p_environment));
  return pg_catalog.jsonb_build_object('id',v_order.id,'order_number',v_order.order_number,'status',v_order.status,'status_updated_at',v_order.status_updated_at);
end;
$function$
;
