-- Cover the new foreign-key lookups without changing row visibility or data.
create index if not exists customer_notifications_user_id_idx
  on public.customer_notifications (user_id);
create index if not exists customer_notifications_order_id_idx
  on public.customer_notifications (order_id)
  where order_id is not null;
create index if not exists notification_outbox_order_fk_idx
  on public.notification_outbox (order_id);
create index if not exists order_invoices_order_fk_idx
  on public.order_invoices (order_id);
