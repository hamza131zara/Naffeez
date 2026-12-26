-- The server-side admin resend action inserts a new transactional
-- notification event. Keep the privilege limited to the server-only role.
grant insert on table public.notification_outbox to service_role;
