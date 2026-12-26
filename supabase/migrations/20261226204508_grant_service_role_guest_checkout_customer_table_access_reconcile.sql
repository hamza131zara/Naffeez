-- Ensure the server-only service role can persist guest checkout data.
-- Existing customer RLS policies remain unchanged.
grant select, insert, update on table public.customer_profiles to service_role;
grant select, insert on table public.customer_addresses to service_role;
