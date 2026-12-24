-- Keep checkout compatible with pre-existing, uncosted inventory in either deployment.
-- This is lazy: Production receives an opening lot only when its own inventory is first used.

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
  v_available_after integer;
  v_tracked_available integer;
  v_untracked integer;
  v_opening_volume_id uuid;
  v_opening_code text;
begin
  if new.reservation_status <> 'reserved' then return new; end if;

  select item.id into v_order_item_id
  from public.order_items item
  where item.order_id = new.order_id and item.variant_id = new.variant_id
  order by item.line_number
  limit 1;
  if v_order_item_id is null then raise exception 'Cannot allocate inventory without a matching order item'; end if;

  -- Checkout increments quantity_reserved immediately before inserting this reservation.
  -- Add this reservation back to the generated available balance to reconstruct the
  -- unreserved balance that existed before this allocation was created.
  select level.quantity_available into v_available_after
  from public.inventory_levels level
  where level.variant_id = new.variant_id
  for update;
  if v_available_after is null then raise exception 'Inventory level is missing for this product variant'; end if;

  select coalesce(sum(volume_item.quantity_available),0)::integer into v_tracked_available
  from public.inventory_volume_items volume_item
  where volume_item.deployment_environment = new.deployment_environment
    and volume_item.variant_id = new.variant_id;

  v_untracked := greatest(0, v_available_after + new.quantity - v_tracked_available);
  if v_untracked > 0 then
    v_opening_volume_id := gen_random_uuid();
    v_opening_code := 'OPEN-' || upper(new.deployment_environment) || '-'
      || to_char(pg_catalog.clock_timestamp(),'YYYYMMDDHH24MISSMS') || '-'
      || left(replace(v_opening_volume_id::text,'-',''),8);

    insert into public.inventory_volumes(
      id,deployment_environment,volume_code,volume_label,volume_type,received_on,notes
    ) values (
      v_opening_volume_id,new.deployment_environment,v_opening_code,
      'Uncosted opening balance','opening',current_date,
      'Automatically captured existing stock when purchase-volume costing was introduced. Acquisition cost was not recorded.'
    );

    insert into public.inventory_volume_items(
      deployment_environment,volume_id,variant_id,quantity_received,quantity_available,
      quantity_reserved,quantity_sold,quantity_written_off,unit_cost_minor
    ) values (
      new.deployment_environment,v_opening_volume_id,new.variant_id,v_untracked,v_untracked,0,0,0,null
    );
  end if;

  v_remaining := new.quantity;
  for v_batch in
    select volume_item.id,volume_item.quantity_available,volume_item.unit_cost_minor
    from public.inventory_volume_items volume_item
    join public.inventory_volumes volume
      on volume.id=volume_item.volume_id and volume.deployment_environment=volume_item.deployment_environment
    where volume_item.deployment_environment=new.deployment_environment
      and volume_item.variant_id=new.variant_id
      and volume_item.quantity_available>0
    order by volume.received_on asc,volume.created_at asc,volume_item.id asc
    for update of volume_item
  loop
    exit when v_remaining=0;
    v_take:=least(v_remaining,v_batch.quantity_available);
    update public.inventory_volume_items
    set quantity_available=quantity_available-v_take,
        quantity_reserved=quantity_reserved+v_take,
        updated_at=pg_catalog.now()
    where id=v_batch.id;

    insert into public.inventory_volume_allocations(
      deployment_environment,reservation_id,volume_item_id,order_id,order_item_id,
      variant_id,quantity,unit_cost_minor,allocation_status
    ) values (
      new.deployment_environment,new.id,v_batch.id,new.order_id,v_order_item_id,
      new.variant_id,v_take,v_batch.unit_cost_minor,'reserved'
    );
    v_remaining:=v_remaining-v_take;
  end loop;

  if v_remaining>0 then
    raise exception 'Purchase-volume stock does not reconcile with available inventory for variant %',new.variant_id;
  end if;
  return new;
end;
$$;
