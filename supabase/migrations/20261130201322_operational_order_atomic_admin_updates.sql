-- Phase 4.2C follow-up: atomic, audited edits to private operational records.

create or replace function public.admin_update_manual_order_note(
  p_actor_id uuid,
  p_environment text,
  p_order_id uuid,
  p_internal_note text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_role text;
  v_before text;
  v_after text;
  v_order public.orders%rowtype;
begin
  if p_environment is null or p_environment not in ('production', 'staging') then
    raise exception 'Invalid deployment environment';
  end if;
  if p_actor_id is null or p_order_id is null then
    raise exception 'An authenticated admin actor and order are required';
  end if;
  if pg_catalog.length(coalesce(p_internal_note, '')) > 4000 then
    raise exception 'Internal note is too long';
  end if;

  select membership.role into v_role
  from private.admin_memberships membership
  where membership.user_id = p_actor_id
    and membership.is_active = true;
  if v_role is null or v_role not in ('super_admin', 'admin') then
    raise exception 'Order management permission is required';
  end if;

  select * into v_order
  from public.orders order_row
  where order_row.id = p_order_id
    and order_row.deployment_environment = p_environment
  for update;
  if not found then
    raise exception 'Order not found in this deployment environment';
  end if;

  v_before := v_order.internal_note;
  v_after := nullif(pg_catalog.btrim(coalesce(p_internal_note, '')), '');

  update public.orders
  set internal_note = v_after,
      updated_by = p_actor_id,
      updated_at = pg_catalog.now()
  where id = p_order_id
    and deployment_environment = p_environment;

  insert into public.order_events (order_id, event_type, note, actor_id)
  values (
    p_order_id,
    'note_added',
    case when v_after is null then 'Internal note cleared' else 'Internal note updated' end,
    p_actor_id
  );

  insert into private.audit_events (
    actor_id, action, entity_type, entity_id, before_json, after_json
  ) values (
    p_actor_id, 'order.internal_note', 'order', p_order_id,
    pg_catalog.jsonb_build_object('internal_note_present', v_before is not null),
    pg_catalog.jsonb_build_object('internal_note_present', v_after is not null, 'deployment_environment', p_environment)
  );

  return pg_catalog.jsonb_build_object('id', p_order_id, 'internal_note_present', v_after is not null);
end;
$function$;

revoke all on function public.admin_update_manual_order_note(uuid, text, uuid, text)
  from public, anon, authenticated;
grant execute on function public.admin_update_manual_order_note(uuid, text, uuid, text)
  to service_role;

create or replace function public.admin_update_manual_customer(
  p_actor_id uuid,
  p_environment text,
  p_customer_id uuid,
  p_full_name text,
  p_phone text,
  p_email text,
  p_internal_note text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_role text;
  v_before public.customers%rowtype;
  v_after public.customers%rowtype;
begin
  if p_environment is null or p_environment not in ('production', 'staging') then
    raise exception 'Invalid deployment environment';
  end if;
  if p_actor_id is null or p_customer_id is null then
    raise exception 'An authenticated admin actor and customer are required';
  end if;
  if pg_catalog.length(pg_catalog.btrim(coalesce(p_full_name, ''))) not between 2 and 120 then
    raise exception 'Customer name must contain between 2 and 120 characters';
  end if;
  if p_phone is null or p_phone <> pg_catalog.btrim(p_phone)
     or p_phone !~ '^[+0-9() .-]{7,24}$'
     or pg_catalog.length(pg_catalog.regexp_replace(p_phone, '[^0-9]', '', 'g')) < 7 then
    raise exception 'Enter a valid customer mobile/WhatsApp number';
  end if;
  if p_email is not null and (pg_catalog.length(p_email) > 254 or pg_catalog.strpos(p_email, '@') <= 1) then
    raise exception 'Enter a valid customer email address';
  end if;
  if pg_catalog.length(coalesce(p_internal_note, '')) > 2000 then
    raise exception 'Internal note is too long';
  end if;

  select membership.role into v_role
  from private.admin_memberships membership
  where membership.user_id = p_actor_id
    and membership.is_active = true;
  if v_role is null or v_role not in ('super_admin', 'admin') then
    raise exception 'Customer management permission is required';
  end if;

  select * into v_before
  from public.customers customer
  where customer.id = p_customer_id
    and customer.deployment_environment = p_environment
  for update;
  if not found then
    raise exception 'Customer not found in this deployment environment';
  end if;

  update public.customers
  set full_name = pg_catalog.btrim(p_full_name),
      phone = p_phone,
      email = p_email,
      internal_note = nullif(pg_catalog.btrim(coalesce(p_internal_note, '')), ''),
      updated_by = p_actor_id,
      updated_at = pg_catalog.now()
  where id = p_customer_id
    and deployment_environment = p_environment
  returning * into v_after;

  insert into private.audit_events (
    actor_id, action, entity_type, entity_id, before_json, after_json
  ) values (
    p_actor_id, 'customer.update', 'customer', p_customer_id,
    pg_catalog.jsonb_build_object('updated_at', v_before.updated_at, 'internal_note_present', v_before.internal_note is not null),
    pg_catalog.jsonb_build_object('updated_at', v_after.updated_at, 'fields', pg_catalog.jsonb_build_array('full_name', 'phone', 'email', 'internal_note'), 'deployment_environment', p_environment)
  );

  return pg_catalog.jsonb_build_object('id', v_after.id, 'full_name', v_after.full_name, 'updated_at', v_after.updated_at);
end;
$function$;

revoke all on function public.admin_update_manual_customer(uuid, text, uuid, text, text, text, text)
  from public, anon, authenticated;
grant execute on function public.admin_update_manual_customer(uuid, text, uuid, text, text, text, text)
  to service_role;
