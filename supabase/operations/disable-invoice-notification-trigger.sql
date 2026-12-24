-- Emergency feature rollback only.
-- This disables the additional invoice/notification order-event trigger.
-- It preserves all tables, invoice snapshots, queued notifications and existing orders.
drop trigger if exists order_events_invoice_notifications on public.order_events;
