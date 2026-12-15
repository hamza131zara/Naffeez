-- Keep the invoice/notification order-event automation Staging-only.
-- Production order events retain their prior behavior until a dedicated Production release.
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

  -- The Supabase schema is shared by Staging and Production. Keep the new
  -- invoice/outbox event automation Staging-only until Production is approved.
  if v_order.deployment_environment <> 'staging' then
    return new;
  end if;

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
