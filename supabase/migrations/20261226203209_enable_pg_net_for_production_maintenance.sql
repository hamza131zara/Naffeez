-- Enable the pg_net HTTP extension used by the scheduled Production
-- maintenance dispatcher. The bearer secret is stored separately in Supabase
-- Vault and is never committed to this repository.
create extension if not exists pg_net with schema extensions;
