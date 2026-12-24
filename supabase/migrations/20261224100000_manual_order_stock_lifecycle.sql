-- Source-sync migration: ensure manual order status transitions retain the stock lifecycle
-- already active in the shared Staging/Production database.
-- New catalog-backed manual orders reserve inventory at creation; cancellation/return
-- releases it, and dispatch deducts it once from on-hand stock.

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
    raise exception 'Invalid target order status'; end if;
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

revoke all on function public.admin_transition_manual_order(uuid,text,uuid,text,text)
  from public, anon, authenticated;
grant execute on function public.admin_transition_manual_order(uuid,text,uuid,text,text)
  to service_role;
