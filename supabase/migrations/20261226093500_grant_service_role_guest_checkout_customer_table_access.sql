-- Guest checkout uses the server-only Supabase service role to persist
-- the authenticated guest's customer profile and delivery address.
-- These grants are limited to the two checkout tables and do not change
-- customer-facing RLS policies.
grant select, insert, update on table public.customer_profiles to service_role;
grant select, insert on table public.customer_addresses to service_role;
