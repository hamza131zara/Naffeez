-- Preserve absolute stock adjustments when older stock has not yet been
-- represented in the purchase-volume ledger. Legacy quantities receive unknown cost.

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
  v_previous_available integer := 0;
  v_tracked_available integer := 0;
  v_untracked integer := 0;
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
    v_previous_available := v_before.quantity_on_hand - v_before.quantity_reserved;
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
    -- Adopt any historic available quantity not yet represented in the volume ledger
    -- before recording a reduction. This keeps legacy stock adjustable before first sale.
    select coalesce(sum(volume_item.quantity_available),0)::integer
      into v_tracked_available
    from public.inventory_volume_items volume_item
    where volume_item.deployment_environment = p_environment
      and volume_item.variant_id = p_variant_id;
    if v_tracked_available > v_previous_available then
      raise exception 'Purchase-volume available stock exceeds the inventory control total';
    end if;
    v_untracked := greatest(0, v_previous_available - v_tracked_available);
    if v_untracked > 0 then
      v_volume_id := gen_random_uuid();
      insert into public.inventory_volumes(
        id,deployment_environment,volume_code,volume_label,volume_type,received_on,notes,created_by,updated_by
      ) values (
        v_volume_id,p_environment,
        'OPEN-ADJ-' || to_char(pg_catalog.clock_timestamp(),'YYYYMMDDHH24MISSMS') || '-' || left(replace(v_volume_id::text,'-',''),8),
        'Uncosted historic opening balance','opening',current_date,
        'Legacy stock adopted before an inventory reduction. Original purchase cost was not recorded.',
        p_actor_id,p_actor_id
      );
      insert into public.inventory_volume_items(
        deployment_environment,volume_id,variant_id,quantity_received,quantity_available,
        quantity_reserved,quantity_sold,quantity_written_off,unit_cost_minor
      ) values(p_environment,v_volume_id,p_variant_id,v_untracked,v_untracked,0,0,0,null);
    end if;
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
