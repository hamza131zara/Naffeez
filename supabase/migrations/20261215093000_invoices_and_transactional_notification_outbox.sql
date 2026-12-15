-- Naffeez Staging/Production shared-schema addition:
-- immutable invoices, parcel-label source snapshots, and durable transactional email outbox.
-- No existing order, customer, product, payment or inventory row is modified.

create table if not exists public.invoice_number_sequences (
  deployment_environment text not null check (deployment_environment in ('staging','production')),
  sequence_year integer not null check (sequence_year between 2020 and 2100),
  last_value bigint not null check (last_value >= 0),
  primary key (deployment_environment, sequence_year)
);

create table if not exists public.order_invoices (
  id uuid primary key default gen_random_uuid(),
  deployment_environment text not null check (deployment_environment in ('staging','production')),
  order_id uuid not null references public.orders(id) on delete restrict,
  invoice_number text not null,
  invoice_year integer not null,
  snapshot_json jsonb not null,
  issued_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (deployment_environment, order_id),
  unique (deployment_environment, invoice_number)
);

create index if not exists order_invoices_environment_issued_idx
  on public.order_invoices (deployment_environment, issued_at desc);

alter table public.invoice_number_sequences enable row level security;
alter table public.order_invoices enable row level security;
revoke all on public.invoice_number_sequences from public, anon, authenticated;
revoke all on public.order_invoices from public, anon, authenticated;
revoke all on public.invoice_number_sequences from service_role;
revoke all on public.order_invoices from service_role;
grant select on public.order_invoices to service_role;

create or replace function private.reject_invoice_snapshot_mutation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  raise exception 'Invoice snapshots are immutable and cannot be changed or deleted';
end;
$function$;

revoke all on function private.reject_invoice_snapshot_mutation() from public, anon, authenticated, service_role;
drop trigger if exists order_invoices_immutable on public.order_invoices;
create trigger order_invoices_immutable
before update or delete on public.order_invoices
for each row execute function private.reject_invoice_snapshot_mutation();

create or replace function public.ensure_order_invoice_snapshot(
  p_environment text,
  p_order_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_order public.orders%rowtype;
  v_existing public.order_invoices%rowtype;
  v_profile jsonb := '{}'::jsonb;
  v_payment jsonb := '{}'::jsonb;
  v_items jsonb := '[]'::jsonb;
  v_year integer;
  v_sequence bigint;
  v_prefix text;
  v_invoice_number text;
  v_snapshot jsonb;
  v_invoice_id uuid;
begin
  if p_environment not in ('staging','production') or p_order_id is null then
    raise exception 'A valid environment and order are required';
  end if;

  select * into v_existing
  from public.order_invoices
  where deployment_environment = p_environment and order_id = p_order_id;
  if found then
    return pg_catalog.jsonb_build_object(
      'invoice_id', v_existing.id,
      'invoice_number', v_existing.invoice_number,
      'snapshot', v_existing.snapshot_json,
      'created', false
    );
  end if;

  select * into v_order
  from public.orders
  where id = p_order_id and deployment_environment = p_environment
  for update;
  if not found then raise exception 'Order not found in this environment'; end if;

  select coalesce(setting.value_json, '{}'::jsonb) into v_profile
  from private.store_settings setting
  where setting.deployment_environment = p_environment
    and setting.key = 'store_profile';

  select coalesce(
    pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'line_number', item.line_number,
        'title', item.title_snapshot,
        'sku', item.sku_snapshot,
        'size', item.size_snapshot,
        'color', item.color_snapshot,
        'quantity', item.quantity,
        'unit_price_minor', item.unit_price_minor,
        'line_total_minor', item.line_total_minor
      ) order by item.line_number
    ),
    '[]'::jsonb
  ) into v_items
  from public.order_items item
  where item.order_id = p_order_id;

  if pg_catalog.jsonb_array_length(v_items) < 1 then
    raise exception 'Cannot issue an invoice for an order without line items';
  end if;

  select pg_catalog.jsonb_build_object(
    'method_code', payment.method_code,
    'display_name', payment.display_name_snapshot,
    'initial_status', payment.payment_status
  ) into v_payment
  from public.order_payments payment
  where payment.order_id = p_order_id and payment.deployment_environment = p_environment
  limit 1;

  v_year := pg_catalog.extract(year from v_order.created_at)::integer;
  insert into public.invoice_number_sequences (deployment_environment, sequence_year, last_value)
  values (p_environment, v_year, 1)
  on conflict (deployment_environment, sequence_year)
  do update set last_value = public.invoice_number_sequences.last_value + 1
  returning last_value into v_sequence;

  v_prefix := coalesce(
    nullif(pg_catalog.btrim(v_profile ->> 'invoice_prefix'), ''),
    case when p_environment = 'staging' then 'NAF-STG' else 'NAF' end
  );
  v_invoice_number := v_prefix || '-' || v_year::text || '-' || pg_catalog.lpad(v_sequence::text, 6, '0');

  v_snapshot := pg_catalog.jsonb_build_object(
    'schema_version', 1,
    'invoice_number', v_invoice_number,
    'issued_at', pg_catalog.now(),
    'environment', p_environment,
    'currency', v_order.currency,
    'seller', pg_catalog.jsonb_build_object(
      'name', coalesce(nullif(pg_catalog.btrim(v_profile ->> 'legal_business_name'), ''),
                       nullif(pg_catalog.btrim(v_profile ->> 'store_name'), ''), 'Naffeez'),
      'legal_name', nullif(pg_catalog.btrim(v_profile ->> 'legal_business_name'), ''),
      'support_email', nullif(pg_catalog.btrim(v_profile ->> 'support_email'), ''),
      'support_phone', nullif(pg_catalog.btrim(v_profile ->> 'support_phone'), ''),
      'whatsapp_number', nullif(pg_catalog.btrim(v_profile ->> 'whatsapp_number'), ''),
      'address', nullif(pg_catalog.btrim(v_profile ->> 'address'), ''),
      'business_registration_number', nullif(pg_catalog.btrim(v_profile ->> 'business_registration_number'), ''),
      'tax_registration_number', nullif(pg_catalog.btrim(v_profile ->> 'tax_registration_number'), '')
    ),
    'buyer', pg_catalog.jsonb_build_object(
      'name', v_order.customer_name_snapshot,
      'email', v_order.customer_email_snapshot,
      'phone', v_order.customer_phone_snapshot,
      'address_line1', v_order.address_line1_snapshot,
      'address_line2', v_order.address_line2_snapshot,
      'city', v_order.city_snapshot,
      'province', v_order.province_snapshot,
      'postal_code', v_order.postal_code_snapshot,
      'country', 'Pakistan'
    ),
    'order', pg_catalog.jsonb_build_object(
      'id', v_order.id,
      'order_number', v_order.order_number,
      'created_at', v_order.created_at,
      'source', v_order.source
    ),
    'items', v_items,
    'totals', pg_catalog.jsonb_build_object(
      'subtotal_minor', v_order.subtotal_minor,
      'shipping_minor', v_order.shipping_minor,
      'discount_minor', v_order.discount_minor,
      'gift_card_minor', v_order.gift_card_minor,
      'total_minor', v_order.total_minor
    ),
    'payment', coalesce(v_payment, '{}'::jsonb),
    'seller_details_complete',
      (nullif(pg_catalog.btrim(v_profile ->> 'legal_business_name'), '') is not null
       or nullif(pg_catalog.btrim(v_profile ->> 'store_name'), '') is not null)
      and nullif(pg_catalog.btrim(v_profile ->> 'address'), '') is not null
  );

  insert into public.order_invoices (
    deployment_environment, order_id, invoice_number, invoice_year, snapshot_json, issued_at
  )
  values (p_environment, p_order_id, v_invoice_number, v_year, v_snapshot, pg_catalog.now())
  on conflict (deployment_environment, order_id) do nothing
  returning id into v_invoice_id;

  if v_invoice_id is null then
    select * into v_existing from public.order_invoices
    where deployment_environment = p_environment and order_id = p_order_id;
    return pg_catalog.jsonb_build_object(
      'invoice_id', v_existing.id,
      'invoice_number', v_existing.invoice_number,
      'snapshot', v_existing.snapshot_json,
      'created', false
    );
  end if;

  return pg_catalog.jsonb_build_object(
    'invoice_id', v_invoice_id,
    'invoice_number', v_invoice_number,
    'snapshot', v_snapshot,
    'created', true
  );
end;
$function$;

revoke all on function public.ensure_order_invoice_snapshot(text, uuid) from public, anon, authenticated;
grant execute on function public.ensure_order_invoice_snapshot(text, uuid) to service_role;

create table if not exists public.notification_outbox (
  id uuid primary key default gen_random_uuid(),
  deployment_environment text not null check (deployment_environment in ('staging','production')),
  channel text not null default 'email' check (channel = 'email'),
  event_type text not null,
  recipient_type text not null check (recipient_type in ('customer','admin')),
  recipient_email text,
  order_id uuid not null references public.orders(id) on delete restrict,
  payload_json jsonb not null default '{}'::jsonb,
  dedupe_key text not null,
  status text not null default 'pending' check (status in ('pending','processing','retry','sent','blocked')),
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  locked_at timestamptz,
  sent_at timestamptz,
  provider_message_id text,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (deployment_environment, dedupe_key)
);

create index if not exists notification_outbox_ready_idx
  on public.notification_outbox (deployment_environment, status, next_attempt_at, created_at);

create index if not exists notification_outbox_order_idx
  on public.notification_outbox (deployment_environment, order_id, created_at desc);

alter table public.notification_outbox enable row level security;
revoke all on public.notification_outbox from public, anon, authenticated;
grant select, update on public.notification_outbox to service_role;

create table if not exists public.customer_notifications (
  id uuid primary key default gen_random_uuid(),
  deployment_environment text not null check (deployment_environment in ('staging','production')),
  user_id uuid not null references auth.users(id) on delete cascade,
  order_id uuid references public.orders(id) on delete set null,
  event_type text not null,
  title text not null,
  body text not null,
  href text not null,
  dedupe_key text not null,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (deployment_environment, dedupe_key)
);

create index if not exists customer_notifications_user_created_idx
  on public.customer_notifications (deployment_environment, user_id, created_at desc);

alter table public.customer_notifications enable row level security;
revoke all on public.customer_notifications from public, anon, authenticated;
revoke all on public.customer_notifications from service_role;
grant select on public.customer_notifications to service_role;
grant update (read_at) on public.customer_notifications to service_role;

create or replace function private.enqueue_customer_notification(
  p_environment text,
  p_user_id uuid,
  p_order_id uuid,
  p_event_id uuid,
  p_event_type text,
  p_title text,
  p_body text
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if p_user_id is null then return; end if;
  insert into public.customer_notifications (
    deployment_environment, user_id, order_id, event_type, title, body, href, dedupe_key
  )
  values (
    p_environment, p_user_id, p_order_id, p_event_type, p_title, p_body,
    '/account/orders/' || p_order_id::text,
    'order-event:' || p_event_id::text || ':in-app'
  )
  on conflict (deployment_environment, dedupe_key) do nothing;
end;
$function$;

create or replace function public.claim_notification_outbox(
  p_environment text,
  p_limit integer default 10
)
returns setof public.notification_outbox
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if p_environment not in ('staging','production') then raise exception 'Invalid environment'; end if;
  if p_limit is null or p_limit not between 1 and 50 then raise exception 'Batch size must be between 1 and 50'; end if;

  return query
  with candidates as (
    select item.id
    from public.notification_outbox item
    where item.deployment_environment = p_environment
      and (
        (item.status in ('pending','retry') and item.next_attempt_at <= pg_catalog.now())
        or (item.status = 'processing' and item.locked_at < pg_catalog.now() - interval '10 minutes')
      )
    order by item.created_at, item.id
    for update skip locked
    limit p_limit
  )
  update public.notification_outbox item
  set status = 'processing',
      attempts = item.attempts + 1,
      locked_at = pg_catalog.now(),
      updated_at = pg_catalog.now()
  from candidates
  where item.id = candidates.id
  returning item.*;
end;
$function$;

revoke all on function public.claim_notification_outbox(text, integer) from public, anon, authenticated;
grant execute on function public.claim_notification_outbox(text, integer) to service_role;

create or replace function private.enqueue_order_notification(
  p_environment text,
  p_order_id uuid,
  p_event_type text,
  p_recipient_type text,
  p_recipient_email text,
  p_event_id uuid,
  p_payload jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.notification_outbox (
    deployment_environment, event_type, recipient_type, recipient_email,
    order_id, payload_json, dedupe_key
  )
  values (
    p_environment, p_event_type, p_recipient_type, nullif(pg_catalog.btrim(coalesce(p_recipient_email,'')), ''),
    p_order_id, coalesce(p_payload,'{}'::jsonb),
    'order-event:' || p_event_id::text || ':' || p_recipient_type
  )
  on conflict (deployment_environment, dedupe_key) do nothing;
end;
$function$;

create or replace function private.handle_order_event_invoice_and_notifications()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_order public.orders%rowtype;
  v_invoice jsonb;
  v_payload jsonb;
  v_email text;
begin
  select * into v_order from public.orders
  where id = new.order_id;
  if not found then return new; end if;

  v_email := v_order.customer_email_snapshot;
  v_payload := pg_catalog.jsonb_build_object(
    'event_id', new.id,
    'event_type', new.event_type,
    'from_status', new.from_status,
    'to_status', new.to_status,
    'note', new.note
  );

  if new.event_type = 'order_created' then
    v_invoice := public.ensure_order_invoice_snapshot(v_order.deployment_environment, v_order.id);
    perform private.enqueue_customer_notification(
      v_order.deployment_environment, v_order.user_id, v_order.id, new.id,
      'order_received', 'Order received',
      'Your order ' || v_order.order_number || ' was received. Review your order and payment details.'
    );

    if v_email is not null then
      perform private.enqueue_order_notification(
        v_order.deployment_environment, v_order.id, 'order_received',
        'customer', v_email, new.id, v_payload
      );
      if coalesce((v_invoice ->> 'created')::boolean, false) then
        insert into public.notification_outbox (
          deployment_environment, event_type, recipient_type, recipient_email,
          order_id, payload_json, dedupe_key
        ) values (
          v_order.deployment_environment, 'invoice_ready', 'customer', v_email,
          v_order.id,
          pg_catalog.jsonb_build_object('invoice_id', v_invoice ->> 'invoice_id', 'invoice_number', v_invoice ->> 'invoice_number'),
          'invoice-ready:' || (v_invoice ->> 'invoice_id')
        ) on conflict (deployment_environment, dedupe_key) do nothing;
      end if;
    end if;

    perform private.enqueue_order_notification(
      v_order.deployment_environment, v_order.id, 'admin_new_order',
      'admin', null, new.id, v_payload
    );

  elsif new.event_type = 'payment_proof_submitted' then
    perform private.enqueue_customer_notification(
      v_order.deployment_environment, v_order.user_id, v_order.id, new.id,
      'payment_proof_received', 'Payment receipt received',
      'Your receipt for order ' || v_order.order_number || ' is awaiting manual review.'
    );
    if v_email is not null then
      perform private.enqueue_order_notification(
        v_order.deployment_environment, v_order.id, 'payment_proof_received',
        'customer', v_email, new.id, v_payload
      );
    end if;
    perform private.enqueue_order_notification(
      v_order.deployment_environment, v_order.id, 'admin_payment_review',
      'admin', null, new.id, v_payload
    );

  elsif new.event_type in ('payment_verified','payment_rejected','cod_collected') then
    perform private.enqueue_customer_notification(
      v_order.deployment_environment, v_order.user_id, v_order.id, new.id,
      new.event_type,
      case new.event_type
        when 'payment_verified' then 'Payment verified'
        when 'payment_rejected' then 'Payment receipt needs attention'
        else 'Cash on Delivery recorded'
      end,
      case new.event_type
        when 'payment_verified' then 'Your payment for order ' || v_order.order_number || ' was verified.'
        when 'payment_rejected' then 'Your payment proof for order ' || v_order.order_number || ' was rejected. Please review the order note and contact support if needed.'
        else 'The Cash on Delivery collection for order ' || v_order.order_number || ' was recorded.'
      end
    );
    if v_email is not null then
      perform private.enqueue_order_notification(
        v_order.deployment_environment, v_order.id, new.event_type,
        'customer', v_email, new.id, v_payload
      );
    end if;

  elsif new.event_type = 'status_changed'
    and new.to_status in ('confirmed','processing','packed','ready_for_dispatch','dispatched','delivered','cancelled','returned') then
    perform private.enqueue_customer_notification(
      v_order.deployment_environment, v_order.user_id, v_order.id, new.id,
      'order_status',
      'Order ' || replace(new.to_status, '_', ' '),
      'Order ' || v_order.order_number || ' is now ' || replace(new.to_status, '_', ' ') || '.'
    );
    if v_email is not null then
      perform private.enqueue_order_notification(
        v_order.deployment_environment, v_order.id, 'order_status',
        'customer', v_email, new.id, v_payload
      );
    end if;
  end if;

  return new;
end;
$function$;

drop trigger if exists order_events_invoice_notifications on public.order_events;
create trigger order_events_invoice_notifications
after insert on public.order_events
for each row execute function private.handle_order_event_invoice_and_notifications();

revoke all on function private.enqueue_customer_notification(text, uuid, uuid, uuid, text, text, text) from public, anon, authenticated, service_role;
revoke all on function private.enqueue_order_notification(text, uuid, text, text, text, uuid, jsonb) from public, anon, authenticated, service_role;
revoke all on function private.handle_order_event_invoice_and_notifications() from public, anon, authenticated, service_role;

-- Existing orders created before this rollout get an invoice snapshot lazily on first
-- authorised invoice view. Do not backfill by reading mutable products or changing order rows.
