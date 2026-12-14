-- Phase 4.2: Product size/stock matrix with safe legacy-stock reallocation.
-- A checked size is a real product variant. A selected size with quantity 0
-- remains visible to customers as Sold out; unchecked sizes are not created.

create unique index if not exists product_variants_environment_product_colour_size_key
  on public.product_variants (
    deployment_environment,
    product_id,
    lower(coalesce(color_name, '')),
    lower(btrim(size_label))
  )
  where size_label is not null;

create or replace function public.admin_create_product_size_matrix(
  p_actor_id uuid,
  p_environment text,
  p_product_id uuid,
  p_color_name text,
  p_color_code text,
  p_sku_prefix text,
  p_price_override_minor bigint,
  p_items jsonb,
  p_source_variant_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_role text;
  v_product public.products%rowtype;
  v_source_variant public.product_variants%rowtype;
  v_source_level public.inventory_levels%rowtype;
  v_item jsonb;
  v_size text;
  v_quantity integer;
  v_total_quantity integer := 0;
  v_variant_id uuid;
  v_sku text;
  v_prefix text;
  v_color_sku text;
  v_product_sku text;
  v_created jsonb := '[]'::jsonb;
  v_opening_items jsonb := '[]'::jsonb;
  v_receive_result jsonb;
  v_target record;
  v_source_batch record;
  v_remaining integer;
  v_take integer;
  v_source_volume_available integer := 0;
  v_source_volume_reserved integer := 0;
  v_source_total integer := 0;
  v_volume_code text;
begin
  if p_environment not in ('staging', 'production') then
    raise exception 'Invalid deployment environment';
  end if;
  if p_actor_id is null or p_product_id is null then
    raise exception 'A signed-in admin and product are required';
  end if;

  select membership.role into v_role
  from private.admin_memberships membership
  where membership.user_id = p_actor_id
    and membership.is_active = true;

  if v_role is null or v_role not in ('super_admin', 'admin', 'content_manager') then
    raise exception 'Product management permission is required';
  end if;

  if length(btrim(coalesce(p_color_name, ''))) not between 2 and 80 then
    raise exception 'Enter a colour name between 2 and 80 characters';
  end if;
  if p_color_code is not null and btrim(p_color_code) <> ''
     and p_color_code !~ '^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$' then
    raise exception 'Colour code must be a valid 3 or 6 digit hex code';
  end if;
  if length(btrim(coalesce(p_sku_prefix, ''))) > 20 then
    raise exception 'SKU prefix cannot exceed 20 characters';
  end if;
  if p_price_override_minor is not null
     and (p_price_override_minor < 0 or p_price_override_minor > 1000000000) then
    raise exception 'Price override is outside the permitted range';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) < 1 or jsonb_array_length(p_items) > 20 then
    raise exception 'Select between 1 and 20 sizes';
  end if;

  select * into v_product
  from public.products product
  where product.id = p_product_id
    and product.deployment_environment = p_environment
    and product.status <> 'archived'
  for update;

  if not found then
    raise exception 'The selected product is unavailable in this environment';
  end if;

  if exists (
    select 1
    from jsonb_array_elements(p_items) as selected(value)
    group by lower(btrim(coalesce(selected.value ->> 'size_label', '')))
    having count(*) > 1
  ) then
    raise exception 'Each size can be selected only once';
  end if;

  v_prefix := coalesce(nullif(btrim(p_sku_prefix), ''), 'NFZ');
  v_product_sku := left(upper(pg_catalog.regexp_replace(v_product.slug, '[^A-Za-z0-9]+', '-', 'g')), 16);
  v_color_sku := left(upper(pg_catalog.regexp_replace(p_color_name, '[^A-Za-z0-9]+', '-', 'g')), 12);

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    if jsonb_typeof(v_item) <> 'object' then
      raise exception 'Each size entry must be an object';
    end if;

    v_size := btrim(coalesce(v_item ->> 'size_label', ''));
    begin
      v_quantity := (v_item ->> 'quantity')::integer;
    exception when others then
      raise exception 'Enter a whole-number quantity for every selected size';
    end;

    if length(v_size) not between 1 and 40
       or position(',' in v_size) > 0
       or position(';' in v_size) > 0
       or position(pg_catalog.chr(10) in v_size) > 0
       or position(pg_catalog.chr(13) in v_size) > 0 then
      raise exception 'Enter one size per row, not a combined size list';
    end if;
    if v_quantity is null or v_quantity < 0 or v_quantity > 1000000 then
      raise exception 'Each size quantity must be between 0 and 1,000,000';
    end if;

    v_total_quantity := v_total_quantity + v_quantity;

    if exists (
      select 1
      from public.product_variants existing
      where existing.deployment_environment = p_environment
        and existing.product_id = p_product_id
        and lower(coalesce(existing.color_name, '')) = lower(btrim(p_color_name))
        and lower(btrim(coalesce(existing.size_label, ''))) = lower(v_size)
    ) then
      raise exception 'A variant already exists for size % in colour %', v_size, p_color_name;
    end if;

    v_sku := left(upper(pg_catalog.regexp_replace(v_prefix, '[^A-Za-z0-9]+', '-', 'g')), 20)
      || '-' || v_product_sku
      || '-' || v_color_sku
      || '-' || left(upper(pg_catalog.regexp_replace(v_size, '[^A-Za-z0-9]+', '-', 'g')), 12);

    if exists (
      select 1 from public.product_variants existing
      where existing.deployment_environment = p_environment
        and existing.sku = v_sku
    ) then
      raise exception 'Generated SKU % already exists. Change the SKU prefix and try again', v_sku;
    end if;

    insert into public.product_variants (
      deployment_environment,
      product_id,
      sku,
      size_label,
      color_name,
      color_code,
      price_override_minor,
      is_active
    ) values (
      p_environment,
      p_product_id,
      v_sku,
      v_size,
      btrim(p_color_name),
      nullif(btrim(coalesce(p_color_code, '')), ''),
      p_price_override_minor,
      true
    ) returning id into v_variant_id;

    insert into public.inventory_levels (
      variant_id,
      quantity_on_hand,
      quantity_reserved,
      low_stock_threshold
    ) values (v_variant_id, 0, 0, 0);

    v_created := v_created || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'variant_id', v_variant_id,
        'size_label', v_size,
        'quantity', v_quantity,
        'sku', v_sku
      )
    );
  end loop;

  if p_source_variant_id is not null then
    if v_role not in ('super_admin', 'admin') then
      raise exception 'Inventory management permission is required to reassign existing stock';
    end if;

    select * into v_source_variant
    from public.product_variants source
    where source.id = p_source_variant_id
      and source.product_id = p_product_id
      and source.deployment_environment = p_environment
    for update;

    if not found then
      raise exception 'The legacy stock variant does not belong to this product and environment';
    end if;
    if lower(btrim(coalesce(v_source_variant.color_name, ''))) <> lower(btrim(p_color_name)) then
      raise exception 'The replacement sizes must use the same colour as the legacy variant';
    end if;

    select * into v_source_level
    from public.inventory_levels level
    where level.variant_id = p_source_variant_id
    for update;

    if not found then
      raise exception 'The legacy variant has no inventory record to reassign';
    end if;
    if v_source_level.quantity_reserved <> 0 then
      raise exception 'The legacy variant has reserved stock. Complete or release those orders before reassigning it';
    end if;

    select
      coalesce(sum(volume_item.quantity_available), 0)::integer,
      coalesce(sum(volume_item.quantity_reserved), 0)::integer
    into v_source_volume_available, v_source_volume_reserved
    from public.inventory_volume_items volume_item
    where volume_item.deployment_environment = p_environment
      and volume_item.variant_id = p_source_variant_id;

    if v_source_volume_reserved <> 0
       or v_source_volume_available <> v_source_level.quantity_on_hand then
      raise exception 'Legacy inventory volumes do not reconcile with the stock balance. Review inventory before reassigning';
    end if;

    if v_total_quantity <> v_source_level.quantity_on_hand then
      raise exception 'The selected size quantities total % but the legacy variant contains % units. Make the totals match exactly',
        v_total_quantity, v_source_level.quantity_on_hand;
    end if;

    for v_target in
      select
        (entry.value ->> 'variant_id')::uuid as variant_id,
        (entry.value ->> 'quantity')::integer as quantity
      from jsonb_array_elements(v_created) with ordinality as entry(value, ordinality)
      order by entry.ordinality
    loop
      v_remaining := v_target.quantity;

      for v_source_batch in
        select
          source_item.id,
          source_item.volume_id,
          source_item.quantity_received,
          source_item.quantity_available,
          source_item.quantity_sold,
          source_item.quantity_written_off,
          source_item.quantity_reserved,
          source_item.unit_cost_minor,
          source_volume.received_on,
          source_volume.created_at
        from public.inventory_volume_items source_item
        join public.inventory_volumes source_volume
          on source_volume.id = source_item.volume_id
         and source_volume.deployment_environment = source_item.deployment_environment
        where source_item.deployment_environment = p_environment
          and source_item.variant_id = p_source_variant_id
          and source_item.quantity_available > 0
        order by source_volume.received_on, source_volume.created_at, source_item.id
        for update of source_item
      loop
        exit when v_remaining = 0;
        v_take := least(v_remaining, v_source_batch.quantity_available);

        if v_source_batch.quantity_received = v_take
           and v_source_batch.quantity_sold = 0
           and v_source_batch.quantity_written_off = 0
           and v_source_batch.quantity_reserved = 0 then
          if exists (
            select 1
            from public.inventory_volume_allocations allocation
            where allocation.volume_item_id = v_source_batch.id
          ) then
            raise exception 'A legacy stock batch has order-allocation history and cannot be fully moved by this form';
          end if;
          delete from public.inventory_volume_items where id = v_source_batch.id;
        else
          update public.inventory_volume_items
          set quantity_received = quantity_received - v_take,
              quantity_available = quantity_available - v_take,
              updated_at = pg_catalog.now()
          where id = v_source_batch.id;
        end if;

        insert into public.inventory_volume_items (
          deployment_environment,
          volume_id,
          variant_id,
          quantity_received,
          quantity_available,
          quantity_reserved,
          quantity_sold,
          quantity_written_off,
          unit_cost_minor
        ) values (
          p_environment,
          v_source_batch.volume_id,
          v_target.variant_id,
          v_take,
          v_take,
          0,
          0,
          0,
          v_source_batch.unit_cost_minor
        );

        v_remaining := v_remaining - v_take;
      end loop;

      if v_remaining <> 0 then
        raise exception 'The stock batches could not be fully allocated to every selected size';
      end if;

      update public.inventory_levels
      set quantity_on_hand = v_target.quantity,
          updated_at = pg_catalog.now()
      where variant_id = v_target.variant_id;

      if v_target.quantity > 0 then
        insert into public.inventory_movements (
          variant_id, movement_type, quantity_delta, reason, reference_type, reference_id, actor_id
        ) values (
          v_target.variant_id,
          'variant_size_repack',
          v_target.quantity,
          'Stock reassigned from legacy combined-size variant',
          'variant_size_repack',
          p_source_variant_id,
          p_actor_id
        );
      end if;
    end loop;

    update public.inventory_levels
    set quantity_on_hand = 0,
        updated_at = pg_catalog.now()
    where variant_id = p_source_variant_id;

    update public.product_variants
    set is_active = false,
        updated_at = pg_catalog.now()
    where id = p_source_variant_id;

    if v_source_level.quantity_on_hand > 0 then
      insert into public.inventory_movements (
        variant_id, movement_type, quantity_delta, reason, reference_type, reference_id, actor_id
      ) values (
        p_source_variant_id,
        'variant_size_repack',
        -v_source_level.quantity_on_hand,
        'Stock reassigned to separate size variants',
        'variant_size_repack',
        p_product_id,
        p_actor_id
      );
    end if;
  elsif v_total_quantity > 0 then
    if v_role not in ('super_admin', 'admin') then
      raise exception 'Inventory management permission is required to enter opening stock';
    end if;

    select pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'variant_id', (entry.value ->> 'variant_id')::uuid,
        'quantity', (entry.value ->> 'quantity')::integer,
        'unit_cost_minor', null
      )
    ) into v_opening_items
    from jsonb_array_elements(v_created) as entry(value)
    where (entry.value ->> 'quantity')::integer > 0;

    v_volume_code := 'SIZE-' || upper(left(replace(pg_catalog.gen_random_uuid()::text, '-', ''), 12));
    v_receive_result := public.admin_receive_inventory_volume(
      p_actor_id,
      p_environment,
      v_volume_code,
      left('Opening stock — ' || v_product.title || ' / ' || btrim(p_color_name), 120),
      'opening',
      null,
      current_date,
      'Opening quantities entered through the admin product size-and-stock matrix.',
      v_opening_items
    );
  end if;

  insert into private.audit_events (
    actor_id, action, entity_type, entity_id, after_json
  ) values (
    p_actor_id,
    case when p_source_variant_id is null then 'product.size_matrix_created' else 'product.size_matrix_reassigned' end,
    'product',
    p_product_id,
    pg_catalog.jsonb_build_object(
      'deployment_environment', p_environment,
      'color_name', btrim(p_color_name),
      'variant_count', jsonb_array_length(v_created),
      'total_quantity', v_total_quantity,
      'source_variant_id', p_source_variant_id,
      'variants', v_created,
      'inventory_volume', v_receive_result
    )
  );

  return pg_catalog.jsonb_build_object(
    'product_id', p_product_id,
    'color_name', btrim(p_color_name),
    'variant_count', jsonb_array_length(v_created),
    'total_quantity', v_total_quantity,
    'source_variant_id', p_source_variant_id,
    'variants', v_created
  );
end;
$function$;

revoke all on function public.admin_create_product_size_matrix(uuid, text, uuid, text, text, text, bigint, jsonb, uuid)
  from public, anon, authenticated;
grant execute on function public.admin_create_product_size_matrix(uuid, text, uuid, text, text, text, bigint, jsonb, uuid)
  to service_role;

comment on function public.admin_create_product_size_matrix(uuid, text, uuid, text, text, text, bigint, jsonb, uuid)
  is 'Creates separate product size variants with their own stock, or atomically reassigns all stock from one legacy combined-size variant.';
