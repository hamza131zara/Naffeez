-- Phase 4.2A: Customer identity/profile, saved delivery addresses and admin membership read boundary.
-- This migration is additive. It does not create an owner/admin account or alter Auth provider settings.

create table public.customer_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null default '',
  phone text null,
  marketing_email_opt_in boolean not null default false,
  marketing_opted_in_at timestamptz null,
  marketing_opt_in_source text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customer_profiles_full_name_length check (length(full_name) <= 100),
  constraint customer_profiles_phone_format check (
    phone is null or (phone = btrim(phone) and phone ~ '^[+0-9() .-]{7,24}$')
  ),
  constraint customer_profiles_marketing_source_length check (
    marketing_opt_in_source is null or length(marketing_opt_in_source) <= 80
  )
);

create table public.customer_addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null default 'Home',
  recipient_name text not null,
  phone text not null,
  address_line1 text not null,
  address_line2 text null,
  city text not null,
  province text null,
  postal_code text null,
  delivery_instructions text null,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customer_addresses_label_length check (length(btrim(label)) between 1 and 40),
  constraint customer_addresses_recipient_length check (length(btrim(recipient_name)) between 2 and 100),
  constraint customer_addresses_phone_format check (phone = btrim(phone) and phone ~ '^[+0-9() .-]{7,24}$'),
  constraint customer_addresses_line1_length check (length(btrim(address_line1)) between 5 and 240),
  constraint customer_addresses_line2_length check (address_line2 is null or length(address_line2) <= 240),
  constraint customer_addresses_city_length check (length(btrim(city)) between 2 and 100),
  constraint customer_addresses_province_length check (province is null or length(province) <= 100),
  constraint customer_addresses_postal_length check (postal_code is null or length(postal_code) <= 24),
  constraint customer_addresses_instructions_length check (delivery_instructions is null or length(delivery_instructions) <= 500)
);

create index customer_addresses_user_created_idx
  on public.customer_addresses (user_id, created_at desc);

create unique index customer_addresses_one_default_per_user_idx
  on public.customer_addresses (user_id)
  where is_default = true;

alter table public.customer_profiles enable row level security;
alter table public.customer_addresses enable row level security;

create policy "Customers can read their own profile"
  on public.customer_profiles for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Customers can update their own profile"
  on public.customer_profiles for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Customers can read their own addresses"
  on public.customer_addresses for select to authenticated
  using (user_id = (select auth.uid()));

create policy "Customers can create their own addresses"
  on public.customer_addresses for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "Customers can update their own addresses"
  on public.customer_addresses for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Customers can delete their own addresses"
  on public.customer_addresses for delete to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.customer_profiles, public.customer_addresses
  from public, anon, authenticated;

grant select, update on table public.customer_profiles to authenticated;
grant select, insert, update, delete on table public.customer_addresses to authenticated;

create or replace function private.handle_new_customer_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
begin
  insert into public.customer_profiles (user_id, full_name, phone)
  values (
    new.id,
    coalesce(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'phone'), '')
  )
  on conflict (user_id) do nothing;
  return new;
end;
$function$;

revoke all on function private.handle_new_customer_profile() from public, anon, authenticated;

drop trigger if exists on_auth_user_created_customer_profile on auth.users;
create trigger on_auth_user_created_customer_profile
  after insert on auth.users
  for each row execute function private.handle_new_customer_profile();

insert into public.customer_profiles (user_id, full_name, phone)
select
  u.id,
  coalesce(nullif(btrim(u.raw_user_meta_data ->> 'full_name'), ''), ''),
  nullif(btrim(u.raw_user_meta_data ->> 'phone'), '')
from auth.users u
on conflict (user_id) do nothing;

create or replace function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $function$
begin
  new.updated_at := now();
  return new;
end;
$function$;

revoke all on function private.touch_updated_at() from public, anon, authenticated;

drop trigger if exists customer_profiles_touch_updated_at on public.customer_profiles;
create trigger customer_profiles_touch_updated_at
  before update on public.customer_profiles
  for each row execute function private.touch_updated_at();

drop trigger if exists customer_addresses_touch_updated_at on public.customer_addresses;
create trigger customer_addresses_touch_updated_at
  before update on public.customer_addresses
  for each row execute function private.touch_updated_at();

alter table private.admin_memberships
  drop constraint if exists admin_memberships_role_check;

alter table private.admin_memberships
  add constraint admin_memberships_role_check
  check (role in ('super_admin', 'admin', 'fulfillment', 'content_manager'));

create unique index if not exists admin_memberships_single_active_super_admin_idx
  on private.admin_memberships (role)
  where role = 'super_admin' and is_active = true;

grant usage on schema private to authenticated;
grant select on table private.admin_memberships to authenticated;

create policy "Users can read only their own admin membership"
  on private.admin_memberships for select to authenticated
  using (user_id = (select auth.uid()));

create or replace view public.current_admin_membership
with (security_invoker = true)
as
select user_id, role, is_active, created_at
from private.admin_memberships
where user_id = (select auth.uid())
  and is_active = true;

revoke all on public.current_admin_membership from public, anon, authenticated;
grant select on public.current_admin_membership to authenticated;

create or replace function private.has_admin_role(allowed_roles text[])
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from private.admin_memberships m
    where m.user_id = (select auth.uid())
      and m.is_active = true
      and m.role = any (allowed_roles)
  );
$function$;

revoke all on function private.has_admin_role(text[]) from public, anon;
grant execute on function private.has_admin_role(text[]) to authenticated, service_role;

comment on table public.customer_profiles is
  'Customer-editable profile data; identity is auth.users.id and authorization is enforced by RLS.';
comment on table public.customer_addresses is
  'Customer-owned delivery addresses; rows are private to auth.uid() and must be used for future order snapshots.';
comment on view public.current_admin_membership is
  'Security-invoker view exposing only the signed-in user own active admin membership.';
