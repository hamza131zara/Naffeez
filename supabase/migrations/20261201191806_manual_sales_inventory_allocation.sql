-- Phase 4.2E: catalog-backed manual orders participate in inventory volume accounting.
-- Status transitions in the existing admin_transition_manual_order RPC already release
-- reserved stock on cancellation and deduct it once on dispatch. Custom non-catalog lines
-- remain untracked.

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
  v_order_item_id uuid;
  v_tracked_items integer := 0;
begin
  if p_environment is null or p_environment not in ('production','staging') then
    raise exception 'Invalid deployment environment';
  end if;
  if p_source is null or p_source not in ('whatsapp','phone','social','in_person','other') then
    raise exception 'Invalid manual order source';
  end if;
  if p_idempotency_key is null then raise exception 'A manual order submission key is required'; end if;
  if p_actor_id is null then raise exception 'An authenticated admin actor is required'; end if;

  select membership.role into v_role
  from private.admin_memberships membership
  where membership.user_id=p_actor_id and membership.is_active=true;
  if v_role is null or v_role not in ('super_admin','admin') then
    raise exception 'Order creation permission is required';
  end if;

  select * into v_existing_order
  from public.orders existing
  where existing.deployment_environment=p_environment
    and existing.idempotency_key=p_idempotency_key;
  if found then
    return pg_catalog.jsonb_build_object(
      'id',v_existing_order.id,'order_number',v_existing_order.order_number,
      'customer_id',v_existing_order.customer_id,'status',v_existing_order.status,
      'subtotal_minor',v_existing_order.subtotal_minor,'shipping_minor',v_existing_order.shipping_minor,
      'total_minor',v_existing_order.total_minor,'stock_allocation_status',v_existing_order.stock_allocation_status,
      'duplicate_submission',true
    );
  end if;

  if p_customer is null or pg_catalog.jsonb_typeof(p_customer)<>'object' then raise exception 'Customer details are required'; end if;
  if p_items is null or pg_catalog.jsonb_typeof(p_items)<>'array'
    or pg_catalog.jsonb_array_length(p_items)<1 or pg_catalog.jsonb_array_length(p_items)>50 then
    raise exception 'Add between 1 and 50 order items';
  end if;
  if exists (
    select 1 from pg_catalog.jsonb_array_elements(p_items) item
    where nullif(item.value->>'variant_id','') is not null
    group by item.value->>'variant_id' having count(*)>1
  ) then raise exception 'Add the same product variant as a single combined order line'; end if;
  if p_shipping_minor is null or p_shipping_minor<0 then raise exception 'Shipping amount cannot be negative'; end if;

  v_customer_name:=pg_catalog.btrim(coalesce(p_customer->>'full_name',''));
  v_phone:=pg_catalog.btrim(coalesce(p_customer->>'phone',''));
  v_phone_normalized:=pg_catalog.regexp_replace(v_phone,'[^0-9]','','g');
  v_customer_email:=nullif(pg_catalog.btrim(coalesce(p_customer->>'email','')),'');
  if pg_catalog.length(v_customer_name)<2 or pg_catalog.length(v_customer_name)>120 then
    raise exception 'Customer name must contain between 2 and 120 characters';
  end if;
  if v_phone !~ '^[+0-9() .-]{7,24}$' or pg_catalog.length(v_phone_normalized)<7 then
    raise exception 'Enter a valid customer mobile/WhatsApp number';
  end if;
  if v_customer_email is not null and
    (pg_catalog.length(v_customer_email)>254 or pg_catalog.strpos(v_customer_email,'@')<=1) then
    raise exception 'Enter a valid customer email address';
  end if;
  if pg_catalog.length(pg_catalog.btrim(coalesce(p_customer->>'address_line1',''))) not between 5 and 240 then
    raise exception 'Delivery address must contain between 5 and 240 characters';
  end if;
  if pg_catalog.length(pg_catalog.btrim(coalesce(p_customer->>'city',''))) not between 2 and 100 then
    raise exception 'City/area is required';
  end if;

  insert into public.customers(
    deployment_environment,full_name,phone,email,created_by,updated_by
  ) values (
    p_environment,v_customer_name,v_phone,v_customer_email,p_actor_id,p_actor_id
  )
  on conflict(deployment_environment,phone_normalized) do update
    set full_name=excluded.full_name,phone=excluded.phone,email=excluded.email,
        updated_by=excluded.updated_by,updated_at=pg_catalog.now()
  returning id into v_customer_id;

  v_order_number:=(case when p_environment='staging' then 'NF-STG-' else 'NF-' end)
    || pg_catalog.upper(pg_catalog.substr(pg_catalog.replace(v_order_id::text,'-',''),1,12));

  insert into public.orders(
    id,deployment_environment,order_number,idempotency_key,customer_id,source,status,
    customer_name_snapshot,customer_phone_snapshot,customer_email_snapshot,
    address_line1_snapshot,address_line2_snapshot,city_snapshot,province_snapshot,
    postal_code_snapshot,delivery_instructions_snapshot,customer_note,internal_note,
    subtotal_minor,shipping_minor,total_minor,stock_allocation_status,created_by,updated_by
  ) values (
    v_order_id,p_environment,v_order_number,p_idempotency_key,v_customer_id,p_source,v_order_status,
    v_customer_name,v_phone,v_customer_email,
    pg_catalog.btrim(p_customer->>'address_line1'),
    nullif(pg_catalog.btrim(coalesce(p_customer->>'address_line2','')),''),
    pg_catalog.btrim(p_customer->>'city'),
    nullif(pg_catalog.btrim(coalesce(p_customer->>'province','')),''),
    nullif(pg_catalog.btrim(coalesce(p_customer->>'postal_code','')),''),
    nullif(pg_catalog.btrim(coalesce(p_customer->>'delivery_instructions','')),''),
    nullif(pg_catalog.btrim(coalesce(p_customer_note,'')),''),
    nullif(pg_catalog.btrim(coalesce(p_internal_note,'')),''),
    0,p_shipping_minor,p_shipping_minor,'not_applied',p_actor_id,p_actor_id
  );

  for v_item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    v_line_number:=v_line_number+1;
    v_product_id:=nullif(v_item->>'product_id','')::uuid;
    v_variant_id:=nullif(v_item->>'variant_id','')::uuid;
    v_quantity:=nullif(v_item->>'quantity','')::integer;
    v_unit_price_minor:=nullif(v_item->>'unit_price_minor','')::bigint;

    if v_quantity is null or v_quantity<1 or v_quantity>1000 then
      raise exception 'Each item quantity must be between 1 and 1000';
    end if;
    if v_unit_price_minor is null or v_unit_price_minor<0 then
      raise exception 'Each item must have a valid non-negative PKR unit price';
    end if;

    v_title:=pg_catalog.btrim(coalesce(v_item->>'title',''));
    v_sku:=nullif(pg_catalog.btrim(coalesce(v_item->>'sku','')),'');
    v_size:=nullif(pg_catalog.btrim(coalesce(v_item->>'size','')),'');
    v_color:=nullif(pg_catalog.btrim(coalesce(v_item->>'color','')),'');

    if v_product_id is not null then
      select product.title into v_product_title
      from public.products product
      where product.id=v_product_id and product.deployment_environment=p_environment;
      if v_product_title is null then raise exception 'Selected product does not belong to this deployment environment'; end if;
      v_title:=v_product_title;

      if v_variant_id is not null then
        select variant.sku,variant.size_label,variant.color_name
        into v_variant_sku,v_variant_size,v_variant_color
        from public.product_variants variant
        where variant.id=v_variant_id and variant.product_id=v_product_id
          and variant.deployment_environment=p_environment and variant.is_active=true;
        if not found then raise exception 'Selected variant is inactive or does not belong to this product and environment'; end if;
        v_sku:=v_variant_sku; v_size:=v_variant_size; v_color:=v_variant_color;
      end if;
    elsif v_variant_id is not null then
      raise exception 'A variant cannot be selected without its product';
    elsif pg_catalog.length(v_title)<1 or pg_catalog.length(v_title)>180 then
      raise exception 'Custom item title is required';
    end if;

    if v_sku is not null and pg_catalog.length(v_sku)>80 then raise exception 'SKU snapshot is too long'; end if;
    if v_size is not null and pg_catalog.length(v_size)>40 then raise exception 'Size snapshot is too long'; end if;
    if v_color is not null and pg_catalog.length(v_color)>80 then raise exception 'Colour snapshot is too long'; end if;

    insert into public.order_items(
      order_id,line_number,product_id,variant_id,title_snapshot,sku_snapshot,size_snapshot,
      color_snapshot,quantity,unit_price_minor,line_total_minor
    ) values (
      v_order_id,v_line_number,v_product_id,v_variant_id,v_title,v_sku,v_size,
      v_color,v_quantity,v_unit_price_minor,v_unit_price_minor*v_quantity
    ) returning id into v_order_item_id;

    if v_variant_id is not null then
      update public.inventory_levels
      set quantity_reserved=quantity_reserved+v_quantity,updated_at=pg_catalog.now()
      where variant_id=v_variant_id and quantity_available>=v_quantity;
      if not found then
        raise exception 'Insufficient available stock for SKU %; receive stock or reduce the order quantity',coalesce(v_sku,v_variant_id::text);
      end if;

      insert into public.inventory_reservations(
        deployment_environment,order_id,variant_id,quantity,reservation_status,expires_at
      ) values(p_environment,v_order_id,v_variant_id,v_quantity,'reserved',null);
      v_tracked_items:=v_tracked_items+1;
    end if;

    v_subtotal_minor:=v_subtotal_minor+(v_unit_price_minor*v_quantity);
  end loop;

  v_total_minor:=v_subtotal_minor+p_shipping_minor;
  update public.orders
  set subtotal_minor=v_subtotal_minor,total_minor=v_total_minor,
      stock_allocation_status=case when v_tracked_items>0 then 'reserved' else 'not_applied' end,
      stock_reserved_at=case when v_tracked_items>0 then pg_catalog.now() else null end,
      reservation_expires_at=null,updated_at=pg_catalog.now()
  where id=v_order_id and deployment_environment=p_environment
  returning * into v_order_row;

  insert into public.order_events(order_id,event_type,from_status,to_status,note,actor_id)
  values(v_order_id,'order_created',null,'new','Manual order created; catalog variant stock reserved atomically when selected.',p_actor_id);

  insert into private.audit_events(actor_id,action,entity_type,entity_id,before_json,after_json)
  values(
    p_actor_id,'order.manual_create','order',v_order_id,null,
    pg_catalog.jsonb_build_object(
      'order_number',v_order_number,'deployment_environment',p_environment,'source',p_source,
      'status',v_order_status,'customer_id',v_customer_id,'subtotal_minor',v_subtotal_minor,
      'shipping_minor',p_shipping_minor,'total_minor',v_total_minor,'item_count',v_line_number,
      'tracked_variant_lines',v_tracked_items,
      'stock_allocation_status',case when v_tracked_items>0 then 'reserved' else 'not_applied' end
    )
  );

  return pg_catalog.jsonb_build_object(
    'id',v_order_row.id,'order_number',v_order_row.order_number,'customer_id',v_customer_id,
    'status',v_order_row.status,'subtotal_minor',v_order_row.subtotal_minor,
    'shipping_minor',v_order_row.shipping_minor,'total_minor',v_order_row.total_minor,
    'stock_allocation_status',v_order_row.stock_allocation_status
  );
end;
$function$;

revoke all on function public.admin_create_manual_order(uuid,text,uuid,text,jsonb,bigint,text,text,jsonb)
  from public,anon,authenticated;
grant execute on function public.admin_create_manual_order(uuid,text,uuid,text,jsonb,bigint,text,text,jsonb)
  to service_role;
