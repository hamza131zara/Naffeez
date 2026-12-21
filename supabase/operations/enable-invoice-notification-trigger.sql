-- Forward recovery after an emergency trigger rollback.
-- This only reinstates the Staging-only event hook; Production events are filtered in the function.
drop trigger if exists order_events_invoice_notifications on public.order_events;
create trigger order_events_invoice_notifications
after insert on public.order_events
for each row execute function private.handle_order_event_invoice_and_notifications();
