-- Phase 4.2G: Staging-first authentication security, session history and account recovery.
-- Public-schema tables have no anon/authenticated grants. All writes/reads go through
-- server-only code using service_role; RLS remains enabled as defense in depth.

create table if not exists public.auth_security_settings (
  deployment_environment text primary key check (deployment_environment in ('staging', 'production')),
  login_protection_enabled boolean not null default true,
  second_attempt_cooldown_seconds integer not null default 30 check (second_attempt_cooldown_seconds between 1 and 3600),
  third_attempt_cooldown_seconds integer not null default 7200 check (third_attempt_cooldown_seconds between 60 and 86400),
  ip_attempt_limit integer not null default 12 check (ip_attempt_limit between 3 and 1000),
  ip_window_seconds integer not null default 900 check (ip_window_seconds between 60 and 86400),
  ip_block_seconds integer not null default 900 check (ip_block_seconds between 60 and 86400),
  session_history_days integer not null default 90 check (session_history_days between 7 and 365),
  require_admin_turnstile boolean not null default false,
  require_recovery_turnstile boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid null references auth.users(id) on delete set null
);

insert into public.auth_security_settings (
  deployment_environment, login_protection_enabled,
  second_attempt_cooldown_seconds, third_attempt_cooldown_seconds,
  ip_attempt_limit, ip_window_seconds, ip_block_seconds,
  session_history_days, require_admin_turnstile, require_recovery_turnstile
) values
  ('staging', true, 30, 7200, 12, 900, 900, 90, false, false),
  ('production', false, 30, 7200, 12, 900, 900, 90, false, false)
on conflict (deployment_environment) do nothing;

create table if not exists public.auth_login_throttles (
  deployment_environment text not null check (deployment_environment in ('staging', 'production')),
  account_key_hash text not null check (account_key_hash ~ '^[0-9a-f]{64}$'),
  ip_key_hash text not null check (ip_key_hash ~ '^[0-9a-f]{64}$'),
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  window_started_at timestamptz not null default now(),
  blocked_until timestamptz null,
  updated_at timestamptz not null default now(),
  primary key (deployment_environment, account_key_hash)
);

create table if not exists public.auth_login_ip_throttles (
  deployment_environment text not null check (deployment_environment in ('staging', 'production')),
  ip_key_hash text not null check (ip_key_hash ~ '^[0-9a-f]{64}$'),
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  window_started_at timestamptz not null default now(),
  blocked_until timestamptz null,
  updated_at timestamptz not null default now(),
  primary key (deployment_environment, ip_key_hash)
);

create table if not exists public.auth_login_events (
  id uuid primary key default gen_random_uuid(),
  deployment_environment text not null check (deployment_environment in ('staging', 'production')),
  user_id uuid null references auth.users(id) on delete set null,
  account_key_hash text not null check (account_key_hash ~ '^[0-9a-f]{64}$'),
  ip_key_hash text not null check (ip_key_hash ~ '^[0-9a-f]{64}$'),
  user_agent text null check (user_agent is null or length(user_agent) <= 400),
  outcome text not null check (outcome in ('success', 'invalid_credentials', 'blocked', 'captcha_failed', 'access_denied')),
  failure_reason text null check (failure_reason is null or length(failure_reason) <= 80),
  created_at timestamptz not null default now()
);

create index if not exists auth_login_events_environment_created_idx
  on public.auth_login_events (deployment_environment, created_at desc);
create index if not exists auth_login_events_user_created_idx
  on public.auth_login_events (user_id, created_at desc)
  where user_id is not null;

create table if not exists public.auth_login_sessions (
  id uuid primary key default gen_random_uuid(),
  deployment_environment text not null check (deployment_environment in ('staging', 'production')),
  session_id uuid not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  account_key_hash text not null check (account_key_hash ~ '^[0-9a-f]{64}$'),
  ip_key_hash text not null check (ip_key_hash ~ '^[0-9a-f]{64}$'),
  user_agent text null check (user_agent is null or length(user_agent) <= 400),
  authentication_level text not null default 'aal1' check (authentication_level in ('aal1', 'aal2')),
  status text not null default 'active' check (status in ('active', 'revoked', 'expired')),
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz null,
  ended_at timestamptz null,
  end_reason text null check (end_reason is null or length(end_reason) <= 80),
  unique (deployment_environment, session_id)
);

create index if not exists auth_login_sessions_user_created_idx
  on public.auth_login_sessions (user_id, created_at desc);
create index if not exists auth_login_sessions_environment_status_idx
  on public.auth_login_sessions (deployment_environment, status, last_seen_at desc);

create table if not exists public.account_recovery_requests (
  id uuid primary key default gen_random_uuid(),
  reference_code text not null unique default ('NFZ-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10))),
  deployment_environment text not null check (deployment_environment in ('staging', 'production')),
  full_name text not null check (length(btrim(full_name)) between 2 and 100),
  registered_email text not null check (length(btrim(registered_email)) between 5 and 254),
  registered_phone text null check (registered_phone is null or length(btrim(registered_phone)) between 7 and 24),
  request_ip_hash text not null check (request_ip_hash ~ '^[0-9a-f]{64}
  previous_order_reference text null check (previous_order_reference is null or length(previous_order_reference) <= 80),
  approximate_last_purchase text null check (approximate_last_purchase is null or length(approximate_last_purchase) <= 80),
  explanation text not null check (length(btrim(explanation)) between 15 and 2000),
  status text not null default 'submitted' check (status in ('submitted', 'under_review', 'verification_required', 'approved', 'rejected', 'completed')),
  staff_note text null check (staff_note is null or length(staff_note) <= 2000),
  reviewed_by uuid null references auth.users(id) on delete set null,
  reviewed_at timestamptz null,
  reset_email_requested_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists account_recovery_requests_environment_status_created_idx
  on public.account_recovery_requests (deployment_environment, status, created_at desc);

create table if not exists public.auth_recovery_throttles (
  deployment_environment text not null check (deployment_environment in ('staging', 'production')),
  ip_key_hash text not null check (ip_key_hash ~ '^[0-9a-f]{64}

alter table public.auth_security_settings enable row level security;
alter table public.auth_login_throttles enable row level security;
alter table public.auth_login_ip_throttles enable row level security;
alter table public.auth_login_events enable row level security;
alter table public.auth_login_sessions enable row level security;
alter table public.account_recovery_requests enable row level security;
alter table public.auth_recovery_throttles enable row level security;

revoke all on table public.auth_security_settings, public.auth_login_throttles,
  public.auth_login_ip_throttles, public.auth_login_events, public.auth_login_sessions,
  public.account_recovery_requests, public.auth_recovery_throttles from public, anon, authenticated;
grant select, insert, update, delete on table public.auth_security_settings,
  public.auth_login_throttles, public.auth_login_ip_throttles, public.auth_login_events,
  public.auth_login_sessions, public.account_recovery_requests to service_role;

-- Account/IP cooldown and audit event are updated atomically inside this server-only RPC.
create or replace function public.auth_check_recovery_gate(
  p_environment text,
  p_ip_key_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_count integer;
  v_window_started timestamptz;
  v_blocked_until timestamptz;
begin
  if p_environment not in ('staging', 'production') or p_ip_key_hash !~ '^[0-9a-f]{64}
  p_environment text,
  p_account_key_hash text,
  p_ip_key_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_settings public.auth_security_settings%rowtype;
  v_account_block timestamptz;
  v_ip_block timestamptz;
  v_blocked_until timestamptz;
  v_retry integer;
begin
  if p_environment not in ('staging', 'production')
     or p_account_key_hash !~ '^[0-9a-f]{64}$'
     or p_ip_key_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid login security request';
  end if;

  select * into v_settings
  from public.auth_security_settings
  where deployment_environment = p_environment;

  if not found or not v_settings.login_protection_enabled then
    return pg_catalog.jsonb_build_object('allowed', true, 'retry_after_seconds', 0);
  end if;

  select blocked_until into v_account_block
  from public.auth_login_throttles
  where deployment_environment = p_environment
    and account_key_hash = p_account_key_hash;

  select blocked_until into v_ip_block
  from public.auth_login_ip_throttles
  where deployment_environment = p_environment
    and ip_key_hash = p_ip_key_hash;

  v_blocked_until := greatest(
    coalesce(v_account_block, '-infinity'::timestamptz),
    coalesce(v_ip_block, '-infinity'::timestamptz)
  );

  if v_blocked_until > pg_catalog.now() then
    v_retry := greatest(1, ceil(extract(epoch from (v_blocked_until - pg_catalog.now())))::integer);
    return pg_catalog.jsonb_build_object(
      'allowed', false,
      'blocked_until', v_blocked_until,
      'retry_after_seconds', v_retry
    );
  end if;

  return pg_catalog.jsonb_build_object('allowed', true, 'retry_after_seconds', 0);
end;
$function$;

create or replace function public.auth_record_login_event(
  p_environment text,
  p_account_key_hash text,
  p_ip_key_hash text,
  p_outcome text,
  p_failure_reason text default null,
  p_user_id uuid default null,
  p_user_agent text default null,
  p_session_id uuid default null,
  p_session_expires_at timestamptz default null,
  p_authentication_level text default 'aal1'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_settings public.auth_security_settings%rowtype;
  v_account_failures integer := 0;
  v_ip_failures integer := 0;
  v_cooldown integer := 0;
  v_locked_until timestamptz;
begin
  if p_environment not in ('staging', 'production')
     or p_account_key_hash !~ '^[0-9a-f]{64}$'
     or p_ip_key_hash !~ '^[0-9a-f]{64}$'
     or p_outcome not in ('success', 'invalid_credentials', 'blocked', 'captcha_failed', 'access_denied')
     or p_authentication_level not in ('aal1', 'aal2') then
    raise exception 'Invalid login event';
  end if;

  select * into v_settings
  from public.auth_security_settings
  where deployment_environment = p_environment;

  insert into public.auth_login_events (
    deployment_environment, user_id, account_key_hash, ip_key_hash,
    user_agent, outcome, failure_reason
  ) values (
    p_environment, p_user_id, p_account_key_hash, p_ip_key_hash,
    left(coalesce(p_user_agent, ''), 400), p_outcome, left(coalesce(p_failure_reason, ''), 80)
  );

  if p_outcome = 'success' then
    delete from public.auth_login_events
    where deployment_environment = p_environment
      and created_at < pg_catalog.now() - pg_catalog.make_interval(days => coalesce(v_settings.session_history_days, 90));
    delete from public.auth_login_sessions
    where deployment_environment = p_environment
      and created_at < pg_catalog.now() - pg_catalog.make_interval(days => coalesce(v_settings.session_history_days, 90));

    insert into public.auth_login_throttles (
      deployment_environment, account_key_hash, ip_key_hash,
      failed_attempts, window_started_at, blocked_until, updated_at
    ) values (p_environment, p_account_key_hash, p_ip_key_hash, 0, pg_catalog.now(), null, pg_catalog.now())
    on conflict (deployment_environment, account_key_hash)
    do update set ip_key_hash = excluded.ip_key_hash, failed_attempts = 0,
      window_started_at = pg_catalog.now(), blocked_until = null, updated_at = pg_catalog.now();

    insert into public.auth_login_ip_throttles (
      deployment_environment, ip_key_hash, failed_attempts, window_started_at, blocked_until, updated_at
    ) values (p_environment, p_ip_key_hash, 0, pg_catalog.now(), null, pg_catalog.now())
    on conflict (deployment_environment, ip_key_hash)
    do update set failed_attempts = 0, window_started_at = pg_catalog.now(),
      blocked_until = null, updated_at = pg_catalog.now();

    if p_session_id is not null and p_user_id is not null then
      insert into public.auth_login_sessions (
        deployment_environment, session_id, user_id, account_key_hash, ip_key_hash,
        user_agent, authentication_level, status, created_at, last_seen_at, expires_at,
        ended_at, end_reason
      ) values (
        p_environment, p_session_id, p_user_id, p_account_key_hash, p_ip_key_hash,
        left(coalesce(p_user_agent, ''), 400), p_authentication_level, 'active',
        pg_catalog.now(), pg_catalog.now(), p_session_expires_at, null, null
      )
      on conflict (deployment_environment, session_id)
      do update set user_id = excluded.user_id, ip_key_hash = excluded.ip_key_hash,
        user_agent = excluded.user_agent, authentication_level = excluded.authentication_level,
        status = 'active', last_seen_at = pg_catalog.now(), expires_at = excluded.expires_at,
        ended_at = null, end_reason = null;
    end if;

    return pg_catalog.jsonb_build_object('recorded', true, 'failed_attempts', 0, 'cooldown_seconds', 0);
  end if;

  if p_outcome = 'invalid_credentials' and coalesce(v_settings.login_protection_enabled, false) then
    insert into public.auth_login_throttles (
      deployment_environment, account_key_hash, ip_key_hash,
      failed_attempts, window_started_at, updated_at
    ) values (
      p_environment, p_account_key_hash, p_ip_key_hash, 1, pg_catalog.now(), pg_catalog.now()
    )
    on conflict (deployment_environment, account_key_hash)
    do update set
      ip_key_hash = excluded.ip_key_hash,
      failed_attempts = case
        when public.auth_login_throttles.window_started_at < pg_catalog.now() - interval '24 hours' then 1
        else public.auth_login_throttles.failed_attempts + 1
      end,
      window_started_at = case
        when public.auth_login_throttles.window_started_at < pg_catalog.now() - interval '24 hours' then pg_catalog.now()
        else public.auth_login_throttles.window_started_at
      end,
      updated_at = pg_catalog.now()
    returning failed_attempts into v_account_failures;

    v_cooldown := case
      when v_account_failures = 2 then v_settings.second_attempt_cooldown_seconds
      when v_account_failures >= 3 then v_settings.third_attempt_cooldown_seconds
      else 0
    end;

    update public.auth_login_throttles
    set blocked_until = case when v_cooldown > 0 then pg_catalog.now() + pg_catalog.make_interval(secs => v_cooldown) else null end,
        updated_at = pg_catalog.now()
    where deployment_environment = p_environment
      and account_key_hash = p_account_key_hash;

    insert into public.auth_login_ip_throttles (
      deployment_environment, ip_key_hash, failed_attempts, window_started_at, updated_at
    ) values (p_environment, p_ip_key_hash, 1, pg_catalog.now(), pg_catalog.now())
    on conflict (deployment_environment, ip_key_hash)
    do update set
      failed_attempts = case
        when public.auth_login_ip_throttles.window_started_at <
          pg_catalog.now() - pg_catalog.make_interval(secs => v_settings.ip_window_seconds) then 1
        else public.auth_login_ip_throttles.failed_attempts + 1
      end,
      window_started_at = case
        when public.auth_login_ip_throttles.window_started_at <
          pg_catalog.now() - pg_catalog.make_interval(secs => v_settings.ip_window_seconds) then pg_catalog.now()
        else public.auth_login_ip_throttles.window_started_at
      end,
      updated_at = pg_catalog.now()
    returning failed_attempts into v_ip_failures;

    if v_ip_failures >= v_settings.ip_attempt_limit then
      update public.auth_login_ip_throttles
      set blocked_until = pg_catalog.now() + pg_catalog.make_interval(secs => v_settings.ip_block_seconds),
          updated_at = pg_catalog.now()
      where deployment_environment = p_environment and ip_key_hash = p_ip_key_hash;
      v_cooldown := greatest(v_cooldown, v_settings.ip_block_seconds);
    end if;

    if v_cooldown > 0 then
      v_locked_until := pg_catalog.now() + pg_catalog.make_interval(secs => v_cooldown);
    end if;
  end if;

  return pg_catalog.jsonb_build_object(
    'recorded', true,
    'failed_attempts', v_account_failures,
    'cooldown_seconds', v_cooldown,
    'blocked_until', v_locked_until
  );
end;
$function$;

revoke all on function public.auth_check_login_gate(text, text, text)
  from public, anon, authenticated;
grant execute on function public.auth_check_login_gate(text, text, text) to service_role;

revoke all on function public.auth_record_login_event(text, text, text, text, text, uuid, text, uuid, timestamptz, text)
  from public, anon, authenticated;
grant execute on function public.auth_record_login_event(text, text, text, text, text, uuid, text, uuid, timestamptz, text)
  to service_role;

-- Only the currently signed-in user may select their own membership; the previous
-- blanket false policy generated an unnecessary overlapping permissive SELECT rule.
drop policy if exists "No direct client access to admin memberships" on private.admin_memberships;
revoke all on table private.admin_memberships from public, anon, authenticated;
grant select on table private.admin_memberships to authenticated;

comment on table public.auth_security_settings is
  'Environment-scoped login security controls. Read and write only through server-side service_role.';
comment on table public.auth_login_events is
  'Privacy-minimized login audit. Account and IP identifiers are HMAC hashes; passwords and raw IP addresses are never stored.';
comment on table public.auth_login_sessions is
  'Website-observed Supabase sessions, including MFA assurance level and revocation history.';
comment on table public.account_recovery_requests is
  'Private customer account-recovery queue. Reset links are sent only to the submitted registered email; staff never set or view passwords.';
),
  request_user_agent text null check (request_user_agent is null or length(request_user_agent) <= 400),
  alternate_contact text null check (alternate_contact is null or length(alternate_contact) <= 120),
  previous_order_reference text null check (previous_order_reference is null or length(previous_order_reference) <= 80),
  approximate_last_purchase text null check (approximate_last_purchase is null or length(approximate_last_purchase) <= 80),
  explanation text not null check (length(btrim(explanation)) between 15 and 2000),
  status text not null default 'submitted' check (status in ('submitted', 'under_review', 'verification_required', 'approved', 'rejected', 'completed')),
  staff_note text null check (staff_note is null or length(staff_note) <= 2000),
  reviewed_by uuid null references auth.users(id) on delete set null,
  reviewed_at timestamptz null,
  reset_email_requested_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists account_recovery_requests_environment_status_created_idx
  on public.account_recovery_requests (deployment_environment, status, created_at desc);

alter table public.auth_security_settings enable row level security;
alter table public.auth_login_throttles enable row level security;
alter table public.auth_login_ip_throttles enable row level security;
alter table public.auth_login_events enable row level security;
alter table public.auth_login_sessions enable row level security;
alter table public.account_recovery_requests enable row level security;

revoke all on table public.auth_security_settings, public.auth_login_throttles,
  public.auth_login_ip_throttles, public.auth_login_events, public.auth_login_sessions,
  public.account_recovery_requests from public, anon, authenticated;
grant select, insert, update, delete on table public.auth_security_settings,
  public.auth_login_throttles, public.auth_login_ip_throttles, public.auth_login_events,
  public.auth_login_sessions, public.account_recovery_requests to service_role;

-- Account/IP cooldown and audit event are updated atomically inside this server-only RPC.
create or replace function public.auth_check_login_gate(
  p_environment text,
  p_account_key_hash text,
  p_ip_key_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_settings public.auth_security_settings%rowtype;
  v_account_block timestamptz;
  v_ip_block timestamptz;
  v_blocked_until timestamptz;
  v_retry integer;
begin
  if p_environment not in ('staging', 'production')
     or p_account_key_hash !~ '^[0-9a-f]{64}$'
     or p_ip_key_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid login security request';
  end if;

  select * into v_settings
  from public.auth_security_settings
  where deployment_environment = p_environment;

  if not found or not v_settings.login_protection_enabled then
    return pg_catalog.jsonb_build_object('allowed', true, 'retry_after_seconds', 0);
  end if;

  select blocked_until into v_account_block
  from public.auth_login_throttles
  where deployment_environment = p_environment
    and account_key_hash = p_account_key_hash
    and ip_key_hash = p_ip_key_hash;

  select blocked_until into v_ip_block
  from public.auth_login_ip_throttles
  where deployment_environment = p_environment
    and ip_key_hash = p_ip_key_hash;

  v_blocked_until := greatest(
    coalesce(v_account_block, '-infinity'::timestamptz),
    coalesce(v_ip_block, '-infinity'::timestamptz)
  );

  if v_blocked_until > pg_catalog.now() then
    v_retry := greatest(1, ceil(extract(epoch from (v_blocked_until - pg_catalog.now())))::integer);
    return pg_catalog.jsonb_build_object(
      'allowed', false,
      'blocked_until', v_blocked_until,
      'retry_after_seconds', v_retry
    );
  end if;

  return pg_catalog.jsonb_build_object('allowed', true, 'retry_after_seconds', 0);
end;
$function$;

create or replace function public.auth_record_login_event(
  p_environment text,
  p_account_key_hash text,
  p_ip_key_hash text,
  p_outcome text,
  p_failure_reason text default null,
  p_user_id uuid default null,
  p_user_agent text default null,
  p_session_id uuid default null,
  p_session_expires_at timestamptz default null,
  p_authentication_level text default 'aal1'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_settings public.auth_security_settings%rowtype;
  v_account_failures integer := 0;
  v_ip_failures integer := 0;
  v_cooldown integer := 0;
  v_locked_until timestamptz;
begin
  if p_environment not in ('staging', 'production')
     or p_account_key_hash !~ '^[0-9a-f]{64}$'
     or p_ip_key_hash !~ '^[0-9a-f]{64}$'
     or p_outcome not in ('success', 'invalid_credentials', 'blocked', 'captcha_failed', 'access_denied')
     or p_authentication_level not in ('aal1', 'aal2') then
    raise exception 'Invalid login event';
  end if;

  select * into v_settings
  from public.auth_security_settings
  where deployment_environment = p_environment;

  insert into public.auth_login_events (
    deployment_environment, user_id, account_key_hash, ip_key_hash,
    user_agent, outcome, failure_reason
  ) values (
    p_environment, p_user_id, p_account_key_hash, p_ip_key_hash,
    left(coalesce(p_user_agent, ''), 400), p_outcome, left(coalesce(p_failure_reason, ''), 80)
  );

  if p_outcome = 'success' then
    insert into public.auth_login_throttles (
      deployment_environment, account_key_hash, ip_key_hash,
      failed_attempts, window_started_at, blocked_until, updated_at
    ) values (p_environment, p_account_key_hash, p_ip_key_hash, 0, pg_catalog.now(), null, pg_catalog.now())
    on conflict (deployment_environment, account_key_hash, ip_key_hash)
    do update set failed_attempts = 0, window_started_at = pg_catalog.now(),
      blocked_until = null, updated_at = pg_catalog.now();

    if p_session_id is not null and p_user_id is not null then
      insert into public.auth_login_sessions (
        deployment_environment, session_id, user_id, account_key_hash, ip_key_hash,
        user_agent, authentication_level, status, created_at, last_seen_at, expires_at,
        ended_at, end_reason
      ) values (
        p_environment, p_session_id, p_user_id, p_account_key_hash, p_ip_key_hash,
        left(coalesce(p_user_agent, ''), 400), p_authentication_level, 'active',
        pg_catalog.now(), pg_catalog.now(), p_session_expires_at, null, null
      )
      on conflict (deployment_environment, session_id)
      do update set user_id = excluded.user_id, ip_key_hash = excluded.ip_key_hash,
        user_agent = excluded.user_agent, authentication_level = excluded.authentication_level,
        status = 'active', last_seen_at = pg_catalog.now(), expires_at = excluded.expires_at,
        ended_at = null, end_reason = null;
    end if;

    return pg_catalog.jsonb_build_object('recorded', true, 'failed_attempts', 0, 'cooldown_seconds', 0);
  end if;

  if p_outcome = 'invalid_credentials' and coalesce(v_settings.login_protection_enabled, false) then
    insert into public.auth_login_throttles (
      deployment_environment, account_key_hash, ip_key_hash,
      failed_attempts, window_started_at, updated_at
    ) values (
      p_environment, p_account_key_hash, p_ip_key_hash, 1, pg_catalog.now(), pg_catalog.now()
    )
    on conflict (deployment_environment, account_key_hash, ip_key_hash)
    do update set
      failed_attempts = case
        when public.auth_login_throttles.window_started_at < pg_catalog.now() - interval '24 hours' then 1
        else public.auth_login_throttles.failed_attempts + 1
      end,
      window_started_at = case
        when public.auth_login_throttles.window_started_at < pg_catalog.now() - interval '24 hours' then pg_catalog.now()
        else public.auth_login_throttles.window_started_at
      end,
      updated_at = pg_catalog.now()
    returning failed_attempts into v_account_failures;

    v_cooldown := case
      when v_account_failures = 2 then v_settings.second_attempt_cooldown_seconds
      when v_account_failures >= 3 then v_settings.third_attempt_cooldown_seconds
      else 0
    end;

    update public.auth_login_throttles
    set blocked_until = case when v_cooldown > 0 then pg_catalog.now() + pg_catalog.make_interval(secs => v_cooldown) else null end,
        updated_at = pg_catalog.now()
    where deployment_environment = p_environment
      and account_key_hash = p_account_key_hash
      and ip_key_hash = p_ip_key_hash;

    insert into public.auth_login_ip_throttles (
      deployment_environment, ip_key_hash, failed_attempts, window_started_at, updated_at
    ) values (p_environment, p_ip_key_hash, 1, pg_catalog.now(), pg_catalog.now())
    on conflict (deployment_environment, ip_key_hash)
    do update set
      failed_attempts = case
        when public.auth_login_ip_throttles.window_started_at <
          pg_catalog.now() - pg_catalog.make_interval(secs => v_settings.ip_window_seconds) then 1
        else public.auth_login_ip_throttles.failed_attempts + 1
      end,
      window_started_at = case
        when public.auth_login_ip_throttles.window_started_at <
          pg_catalog.now() - pg_catalog.make_interval(secs => v_settings.ip_window_seconds) then pg_catalog.now()
        else public.auth_login_ip_throttles.window_started_at
      end,
      updated_at = pg_catalog.now()
    returning failed_attempts into v_ip_failures;

    if v_ip_failures >= v_settings.ip_attempt_limit then
      update public.auth_login_ip_throttles
      set blocked_until = pg_catalog.now() + pg_catalog.make_interval(secs => v_settings.ip_block_seconds),
          updated_at = pg_catalog.now()
      where deployment_environment = p_environment and ip_key_hash = p_ip_key_hash;
      v_cooldown := greatest(v_cooldown, v_settings.ip_block_seconds);
    end if;

    if v_cooldown > 0 then
      v_locked_until := pg_catalog.now() + pg_catalog.make_interval(secs => v_cooldown);
    end if;
  end if;

  return pg_catalog.jsonb_build_object(
    'recorded', true,
    'failed_attempts', v_account_failures,
    'cooldown_seconds', v_cooldown,
    'blocked_until', v_locked_until
  );
end;
$function$;

revoke all on function public.auth_check_login_gate(text, text, text)
  from public, anon, authenticated;
grant execute on function public.auth_check_login_gate(text, text, text) to service_role;

revoke all on function public.auth_record_login_event(text, text, text, text, text, uuid, text, uuid, timestamptz, text)
  from public, anon, authenticated;
grant execute on function public.auth_record_login_event(text, text, text, text, text, uuid, text, uuid, timestamptz, text)
  to service_role;

-- Only the currently signed-in user may select their own membership; the previous
-- blanket false policy generated an unnecessary overlapping permissive SELECT rule.
drop policy if exists "No direct client access to admin memberships" on private.admin_memberships;
revoke all on table private.admin_memberships from public, anon, authenticated;
grant select on table private.admin_memberships to authenticated;

comment on table public.auth_security_settings is
  'Environment-scoped login security controls. Read and write only through server-side service_role.';
comment on table public.auth_login_events is
  'Privacy-minimized login audit. Account and IP identifiers are HMAC hashes; passwords and raw IP addresses are never stored.';
comment on table public.auth_login_sessions is
  'Website-observed Supabase sessions, including MFA assurance level and revocation history.';
comment on table public.account_recovery_requests is
  'Private customer account-recovery queue. Reset links are sent only to the submitted registered email; staff never set or view passwords.';
),
  request_count integer not null default 0 check (request_count >= 0),
  window_started_at timestamptz not null default now(),
  blocked_until timestamptz null,
  primary key (deployment_environment, ip_key_hash)
);

alter table public.auth_security_settings enable row level security;
alter table public.auth_login_throttles enable row level security;
alter table public.auth_login_ip_throttles enable row level security;
alter table public.auth_login_events enable row level security;
alter table public.auth_login_sessions enable row level security;
alter table public.account_recovery_requests enable row level security;

revoke all on table public.auth_security_settings, public.auth_login_throttles,
  public.auth_login_ip_throttles, public.auth_login_events, public.auth_login_sessions,
  public.account_recovery_requests from public, anon, authenticated;
grant select, insert, update, delete on table public.auth_security_settings,
  public.auth_login_throttles, public.auth_login_ip_throttles, public.auth_login_events,
  public.auth_login_sessions, public.account_recovery_requests to service_role;

-- Account/IP cooldown and audit event are updated atomically inside this server-only RPC.
create or replace function public.auth_check_login_gate(
  p_environment text,
  p_account_key_hash text,
  p_ip_key_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_settings public.auth_security_settings%rowtype;
  v_account_block timestamptz;
  v_ip_block timestamptz;
  v_blocked_until timestamptz;
  v_retry integer;
begin
  if p_environment not in ('staging', 'production')
     or p_account_key_hash !~ '^[0-9a-f]{64}$'
     or p_ip_key_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid login security request';
  end if;

  select * into v_settings
  from public.auth_security_settings
  where deployment_environment = p_environment;

  if not found or not v_settings.login_protection_enabled then
    return pg_catalog.jsonb_build_object('allowed', true, 'retry_after_seconds', 0);
  end if;

  select blocked_until into v_account_block
  from public.auth_login_throttles
  where deployment_environment = p_environment
    and account_key_hash = p_account_key_hash
    and ip_key_hash = p_ip_key_hash;

  select blocked_until into v_ip_block
  from public.auth_login_ip_throttles
  where deployment_environment = p_environment
    and ip_key_hash = p_ip_key_hash;

  v_blocked_until := greatest(
    coalesce(v_account_block, '-infinity'::timestamptz),
    coalesce(v_ip_block, '-infinity'::timestamptz)
  );

  if v_blocked_until > pg_catalog.now() then
    v_retry := greatest(1, ceil(extract(epoch from (v_blocked_until - pg_catalog.now())))::integer);
    return pg_catalog.jsonb_build_object(
      'allowed', false,
      'blocked_until', v_blocked_until,
      'retry_after_seconds', v_retry
    );
  end if;

  return pg_catalog.jsonb_build_object('allowed', true, 'retry_after_seconds', 0);
end;
$function$;

create or replace function public.auth_record_login_event(
  p_environment text,
  p_account_key_hash text,
  p_ip_key_hash text,
  p_outcome text,
  p_failure_reason text default null,
  p_user_id uuid default null,
  p_user_agent text default null,
  p_session_id uuid default null,
  p_session_expires_at timestamptz default null,
  p_authentication_level text default 'aal1'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_settings public.auth_security_settings%rowtype;
  v_account_failures integer := 0;
  v_ip_failures integer := 0;
  v_cooldown integer := 0;
  v_locked_until timestamptz;
begin
  if p_environment not in ('staging', 'production')
     or p_account_key_hash !~ '^[0-9a-f]{64}$'
     or p_ip_key_hash !~ '^[0-9a-f]{64}$'
     or p_outcome not in ('success', 'invalid_credentials', 'blocked', 'captcha_failed', 'access_denied')
     or p_authentication_level not in ('aal1', 'aal2') then
    raise exception 'Invalid login event';
  end if;

  select * into v_settings
  from public.auth_security_settings
  where deployment_environment = p_environment;

  insert into public.auth_login_events (
    deployment_environment, user_id, account_key_hash, ip_key_hash,
    user_agent, outcome, failure_reason
  ) values (
    p_environment, p_user_id, p_account_key_hash, p_ip_key_hash,
    left(coalesce(p_user_agent, ''), 400), p_outcome, left(coalesce(p_failure_reason, ''), 80)
  );

  if p_outcome = 'success' then
    insert into public.auth_login_throttles (
      deployment_environment, account_key_hash, ip_key_hash,
      failed_attempts, window_started_at, blocked_until, updated_at
    ) values (p_environment, p_account_key_hash, p_ip_key_hash, 0, pg_catalog.now(), null, pg_catalog.now())
    on conflict (deployment_environment, account_key_hash, ip_key_hash)
    do update set failed_attempts = 0, window_started_at = pg_catalog.now(),
      blocked_until = null, updated_at = pg_catalog.now();

    if p_session_id is not null and p_user_id is not null then
      insert into public.auth_login_sessions (
        deployment_environment, session_id, user_id, account_key_hash, ip_key_hash,
        user_agent, authentication_level, status, created_at, last_seen_at, expires_at,
        ended_at, end_reason
      ) values (
        p_environment, p_session_id, p_user_id, p_account_key_hash, p_ip_key_hash,
        left(coalesce(p_user_agent, ''), 400), p_authentication_level, 'active',
        pg_catalog.now(), pg_catalog.now(), p_session_expires_at, null, null
      )
      on conflict (deployment_environment, session_id)
      do update set user_id = excluded.user_id, ip_key_hash = excluded.ip_key_hash,
        user_agent = excluded.user_agent, authentication_level = excluded.authentication_level,
        status = 'active', last_seen_at = pg_catalog.now(), expires_at = excluded.expires_at,
        ended_at = null, end_reason = null;
    end if;

    return pg_catalog.jsonb_build_object('recorded', true, 'failed_attempts', 0, 'cooldown_seconds', 0);
  end if;

  if p_outcome = 'invalid_credentials' and coalesce(v_settings.login_protection_enabled, false) then
    insert into public.auth_login_throttles (
      deployment_environment, account_key_hash, ip_key_hash,
      failed_attempts, window_started_at, updated_at
    ) values (
      p_environment, p_account_key_hash, p_ip_key_hash, 1, pg_catalog.now(), pg_catalog.now()
    )
    on conflict (deployment_environment, account_key_hash, ip_key_hash)
    do update set
      failed_attempts = case
        when public.auth_login_throttles.window_started_at < pg_catalog.now() - interval '24 hours' then 1
        else public.auth_login_throttles.failed_attempts + 1
      end,
      window_started_at = case
        when public.auth_login_throttles.window_started_at < pg_catalog.now() - interval '24 hours' then pg_catalog.now()
        else public.auth_login_throttles.window_started_at
      end,
      updated_at = pg_catalog.now()
    returning failed_attempts into v_account_failures;

    v_cooldown := case
      when v_account_failures = 2 then v_settings.second_attempt_cooldown_seconds
      when v_account_failures >= 3 then v_settings.third_attempt_cooldown_seconds
      else 0
    end;

    update public.auth_login_throttles
    set blocked_until = case when v_cooldown > 0 then pg_catalog.now() + pg_catalog.make_interval(secs => v_cooldown) else null end,
        updated_at = pg_catalog.now()
    where deployment_environment = p_environment
      and account_key_hash = p_account_key_hash
      and ip_key_hash = p_ip_key_hash;

    insert into public.auth_login_ip_throttles (
      deployment_environment, ip_key_hash, failed_attempts, window_started_at, updated_at
    ) values (p_environment, p_ip_key_hash, 1, pg_catalog.now(), pg_catalog.now())
    on conflict (deployment_environment, ip_key_hash)
    do update set
      failed_attempts = case
        when public.auth_login_ip_throttles.window_started_at <
          pg_catalog.now() - pg_catalog.make_interval(secs => v_settings.ip_window_seconds) then 1
        else public.auth_login_ip_throttles.failed_attempts + 1
      end,
      window_started_at = case
        when public.auth_login_ip_throttles.window_started_at <
          pg_catalog.now() - pg_catalog.make_interval(secs => v_settings.ip_window_seconds) then pg_catalog.now()
        else public.auth_login_ip_throttles.window_started_at
      end,
      updated_at = pg_catalog.now()
    returning failed_attempts into v_ip_failures;

    if v_ip_failures >= v_settings.ip_attempt_limit then
      update public.auth_login_ip_throttles
      set blocked_until = pg_catalog.now() + pg_catalog.make_interval(secs => v_settings.ip_block_seconds),
          updated_at = pg_catalog.now()
      where deployment_environment = p_environment and ip_key_hash = p_ip_key_hash;
      v_cooldown := greatest(v_cooldown, v_settings.ip_block_seconds);
    end if;

    if v_cooldown > 0 then
      v_locked_until := pg_catalog.now() + pg_catalog.make_interval(secs => v_cooldown);
    end if;
  end if;

  return pg_catalog.jsonb_build_object(
    'recorded', true,
    'failed_attempts', v_account_failures,
    'cooldown_seconds', v_cooldown,
    'blocked_until', v_locked_until
  );
end;
$function$;

revoke all on function public.auth_check_login_gate(text, text, text)
  from public, anon, authenticated;
grant execute on function public.auth_check_login_gate(text, text, text) to service_role;

revoke all on function public.auth_record_login_event(text, text, text, text, text, uuid, text, uuid, timestamptz, text)
  from public, anon, authenticated;
grant execute on function public.auth_record_login_event(text, text, text, text, text, uuid, text, uuid, timestamptz, text)
  to service_role;

-- Only the currently signed-in user may select their own membership; the previous
-- blanket false policy generated an unnecessary overlapping permissive SELECT rule.
drop policy if exists "No direct client access to admin memberships" on private.admin_memberships;
revoke all on table private.admin_memberships from public, anon, authenticated;
grant select on table private.admin_memberships to authenticated;

comment on table public.auth_security_settings is
  'Environment-scoped login security controls. Read and write only through server-side service_role.';
comment on table public.auth_login_events is
  'Privacy-minimized login audit. Account and IP identifiers are HMAC hashes; passwords and raw IP addresses are never stored.';
comment on table public.auth_login_sessions is
  'Website-observed Supabase sessions, including MFA assurance level and revocation history.';
comment on table public.account_recovery_requests is
  'Private customer account-recovery queue. Reset links are sent only to the submitted registered email; staff never set or view passwords.';
),
  request_user_agent text null check (request_user_agent is null or length(request_user_agent) <= 400),
  alternate_contact text null check (alternate_contact is null or length(alternate_contact) <= 120),
  constraint account_recovery_contact_present check (registered_email is not null or registered_phone is not null),
  previous_order_reference text null check (previous_order_reference is null or length(previous_order_reference) <= 80),
  approximate_last_purchase text null check (approximate_last_purchase is null or length(approximate_last_purchase) <= 80),
  explanation text not null check (length(btrim(explanation)) between 15 and 2000),
  status text not null default 'submitted' check (status in ('submitted', 'under_review', 'verification_required', 'approved', 'rejected', 'completed')),
  staff_note text null check (staff_note is null or length(staff_note) <= 2000),
  reviewed_by uuid null references auth.users(id) on delete set null,
  reviewed_at timestamptz null,
  reset_email_requested_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists account_recovery_requests_environment_status_created_idx
  on public.account_recovery_requests (deployment_environment, status, created_at desc);

alter table public.auth_security_settings enable row level security;
alter table public.auth_login_throttles enable row level security;
alter table public.auth_login_ip_throttles enable row level security;
alter table public.auth_login_events enable row level security;
alter table public.auth_login_sessions enable row level security;
alter table public.account_recovery_requests enable row level security;

revoke all on table public.auth_security_settings, public.auth_login_throttles,
  public.auth_login_ip_throttles, public.auth_login_events, public.auth_login_sessions,
  public.account_recovery_requests from public, anon, authenticated;
grant select, insert, update, delete on table public.auth_security_settings,
  public.auth_login_throttles, public.auth_login_ip_throttles, public.auth_login_events,
  public.auth_login_sessions, public.account_recovery_requests to service_role;

-- Account/IP cooldown and audit event are updated atomically inside this server-only RPC.
create or replace function public.auth_check_login_gate(
  p_environment text,
  p_account_key_hash text,
  p_ip_key_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_settings public.auth_security_settings%rowtype;
  v_account_block timestamptz;
  v_ip_block timestamptz;
  v_blocked_until timestamptz;
  v_retry integer;
begin
  if p_environment not in ('staging', 'production')
     or p_account_key_hash !~ '^[0-9a-f]{64}$'
     or p_ip_key_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid login security request';
  end if;

  select * into v_settings
  from public.auth_security_settings
  where deployment_environment = p_environment;

  if not found or not v_settings.login_protection_enabled then
    return pg_catalog.jsonb_build_object('allowed', true, 'retry_after_seconds', 0);
  end if;

  select blocked_until into v_account_block
  from public.auth_login_throttles
  where deployment_environment = p_environment
    and account_key_hash = p_account_key_hash
    and ip_key_hash = p_ip_key_hash;

  select blocked_until into v_ip_block
  from public.auth_login_ip_throttles
  where deployment_environment = p_environment
    and ip_key_hash = p_ip_key_hash;

  v_blocked_until := greatest(
    coalesce(v_account_block, '-infinity'::timestamptz),
    coalesce(v_ip_block, '-infinity'::timestamptz)
  );

  if v_blocked_until > pg_catalog.now() then
    v_retry := greatest(1, ceil(extract(epoch from (v_blocked_until - pg_catalog.now())))::integer);
    return pg_catalog.jsonb_build_object(
      'allowed', false,
      'blocked_until', v_blocked_until,
      'retry_after_seconds', v_retry
    );
  end if;

  return pg_catalog.jsonb_build_object('allowed', true, 'retry_after_seconds', 0);
end;
$function$;

create or replace function public.auth_record_login_event(
  p_environment text,
  p_account_key_hash text,
  p_ip_key_hash text,
  p_outcome text,
  p_failure_reason text default null,
  p_user_id uuid default null,
  p_user_agent text default null,
  p_session_id uuid default null,
  p_session_expires_at timestamptz default null,
  p_authentication_level text default 'aal1'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_settings public.auth_security_settings%rowtype;
  v_account_failures integer := 0;
  v_ip_failures integer := 0;
  v_cooldown integer := 0;
  v_locked_until timestamptz;
begin
  if p_environment not in ('staging', 'production')
     or p_account_key_hash !~ '^[0-9a-f]{64}$'
     or p_ip_key_hash !~ '^[0-9a-f]{64}$'
     or p_outcome not in ('success', 'invalid_credentials', 'blocked', 'captcha_failed', 'access_denied')
     or p_authentication_level not in ('aal1', 'aal2') then
    raise exception 'Invalid login event';
  end if;

  select * into v_settings
  from public.auth_security_settings
  where deployment_environment = p_environment;

  insert into public.auth_login_events (
    deployment_environment, user_id, account_key_hash, ip_key_hash,
    user_agent, outcome, failure_reason
  ) values (
    p_environment, p_user_id, p_account_key_hash, p_ip_key_hash,
    left(coalesce(p_user_agent, ''), 400), p_outcome, left(coalesce(p_failure_reason, ''), 80)
  );

  if p_outcome = 'success' then
    insert into public.auth_login_throttles (
      deployment_environment, account_key_hash, ip_key_hash,
      failed_attempts, window_started_at, blocked_until, updated_at
    ) values (p_environment, p_account_key_hash, p_ip_key_hash, 0, pg_catalog.now(), null, pg_catalog.now())
    on conflict (deployment_environment, account_key_hash, ip_key_hash)
    do update set failed_attempts = 0, window_started_at = pg_catalog.now(),
      blocked_until = null, updated_at = pg_catalog.now();

    if p_session_id is not null and p_user_id is not null then
      insert into public.auth_login_sessions (
        deployment_environment, session_id, user_id, account_key_hash, ip_key_hash,
        user_agent, authentication_level, status, created_at, last_seen_at, expires_at,
        ended_at, end_reason
      ) values (
        p_environment, p_session_id, p_user_id, p_account_key_hash, p_ip_key_hash,
        left(coalesce(p_user_agent, ''), 400), p_authentication_level, 'active',
        pg_catalog.now(), pg_catalog.now(), p_session_expires_at, null, null
      )
      on conflict (deployment_environment, session_id)
      do update set user_id = excluded.user_id, ip_key_hash = excluded.ip_key_hash,
        user_agent = excluded.user_agent, authentication_level = excluded.authentication_level,
        status = 'active', last_seen_at = pg_catalog.now(), expires_at = excluded.expires_at,
        ended_at = null, end_reason = null;
    end if;

    return pg_catalog.jsonb_build_object('recorded', true, 'failed_attempts', 0, 'cooldown_seconds', 0);
  end if;

  if p_outcome = 'invalid_credentials' and coalesce(v_settings.login_protection_enabled, false) then
    insert into public.auth_login_throttles (
      deployment_environment, account_key_hash, ip_key_hash,
      failed_attempts, window_started_at, updated_at
    ) values (
      p_environment, p_account_key_hash, p_ip_key_hash, 1, pg_catalog.now(), pg_catalog.now()
    )
    on conflict (deployment_environment, account_key_hash, ip_key_hash)
    do update set
      failed_attempts = case
        when public.auth_login_throttles.window_started_at < pg_catalog.now() - interval '24 hours' then 1
        else public.auth_login_throttles.failed_attempts + 1
      end,
      window_started_at = case
        when public.auth_login_throttles.window_started_at < pg_catalog.now() - interval '24 hours' then pg_catalog.now()
        else public.auth_login_throttles.window_started_at
      end,
      updated_at = pg_catalog.now()
    returning failed_attempts into v_account_failures;

    v_cooldown := case
      when v_account_failures = 2 then v_settings.second_attempt_cooldown_seconds
      when v_account_failures >= 3 then v_settings.third_attempt_cooldown_seconds
      else 0
    end;

    update public.auth_login_throttles
    set blocked_until = case when v_cooldown > 0 then pg_catalog.now() + pg_catalog.make_interval(secs => v_cooldown) else null end,
        updated_at = pg_catalog.now()
    where deployment_environment = p_environment
      and account_key_hash = p_account_key_hash
      and ip_key_hash = p_ip_key_hash;

    insert into public.auth_login_ip_throttles (
      deployment_environment, ip_key_hash, failed_attempts, window_started_at, updated_at
    ) values (p_environment, p_ip_key_hash, 1, pg_catalog.now(), pg_catalog.now())
    on conflict (deployment_environment, ip_key_hash)
    do update set
      failed_attempts = case
        when public.auth_login_ip_throttles.window_started_at <
          pg_catalog.now() - pg_catalog.make_interval(secs => v_settings.ip_window_seconds) then 1
        else public.auth_login_ip_throttles.failed_attempts + 1
      end,
      window_started_at = case
        when public.auth_login_ip_throttles.window_started_at <
          pg_catalog.now() - pg_catalog.make_interval(secs => v_settings.ip_window_seconds) then pg_catalog.now()
        else public.auth_login_ip_throttles.window_started_at
      end,
      updated_at = pg_catalog.now()
    returning failed_attempts into v_ip_failures;

    if v_ip_failures >= v_settings.ip_attempt_limit then
      update public.auth_login_ip_throttles
      set blocked_until = pg_catalog.now() + pg_catalog.make_interval(secs => v_settings.ip_block_seconds),
          updated_at = pg_catalog.now()
      where deployment_environment = p_environment and ip_key_hash = p_ip_key_hash;
      v_cooldown := greatest(v_cooldown, v_settings.ip_block_seconds);
    end if;

    if v_cooldown > 0 then
      v_locked_until := pg_catalog.now() + pg_catalog.make_interval(secs => v_cooldown);
    end if;
  end if;

  return pg_catalog.jsonb_build_object(
    'recorded', true,
    'failed_attempts', v_account_failures,
    'cooldown_seconds', v_cooldown,
    'blocked_until', v_locked_until
  );
end;
$function$;

revoke all on function public.auth_check_login_gate(text, text, text)
  from public, anon, authenticated;
grant execute on function public.auth_check_login_gate(text, text, text) to service_role;

revoke all on function public.auth_record_login_event(text, text, text, text, text, uuid, text, uuid, timestamptz, text)
  from public, anon, authenticated;
grant execute on function public.auth_record_login_event(text, text, text, text, text, uuid, text, uuid, timestamptz, text)
  to service_role;

-- Only the currently signed-in user may select their own membership; the previous
-- blanket false policy generated an unnecessary overlapping permissive SELECT rule.
drop policy if exists "No direct client access to admin memberships" on private.admin_memberships;
revoke all on table private.admin_memberships from public, anon, authenticated;
grant select on table private.admin_memberships to authenticated;

comment on table public.auth_security_settings is
  'Environment-scoped login security controls. Read and write only through server-side service_role.';
comment on table public.auth_login_events is
  'Privacy-minimized login audit. Account and IP identifiers are HMAC hashes; passwords and raw IP addresses are never stored.';
comment on table public.auth_login_sessions is
  'Website-observed Supabase sessions, including MFA assurance level and revocation history.';
comment on table public.account_recovery_requests is
  'Private customer account-recovery queue. Reset links are sent only to the submitted registered email; staff never set or view passwords.';
 then
    raise exception 'Invalid recovery security request';
  end if;
  insert into public.auth_recovery_throttles (deployment_environment, ip_key_hash, request_count, window_started_at)
  values (p_environment, p_ip_key_hash, 0, pg_catalog.now())
  on conflict (deployment_environment, ip_key_hash) do nothing;

  select request_count, window_started_at, blocked_until
    into v_count, v_window_started, v_blocked_until
  from public.auth_recovery_throttles
  where deployment_environment = p_environment and ip_key_hash = p_ip_key_hash
  for update;

  if v_blocked_until > pg_catalog.now() then
    return pg_catalog.jsonb_build_object(
      'allowed', false,
      'retry_after_seconds', greatest(1, ceil(extract(epoch from (v_blocked_until - pg_catalog.now())))::integer)
    );
  end if;

  if v_window_started < pg_catalog.now() - interval '1 hour' then
    update public.auth_recovery_throttles
      set request_count = 1, window_started_at = pg_catalog.now(), blocked_until = null
    where deployment_environment = p_environment and ip_key_hash = p_ip_key_hash;
    return pg_catalog.jsonb_build_object('allowed', true);
  end if;

  if v_count >= 3 then
    update public.auth_recovery_throttles
      set blocked_until = pg_catalog.now() + interval '1 hour'
    where deployment_environment = p_environment and ip_key_hash = p_ip_key_hash;
    return pg_catalog.jsonb_build_object('allowed', false, 'retry_after_seconds', 3600);
  end if;

  update public.auth_recovery_throttles
    set request_count = request_count + 1
  where deployment_environment = p_environment and ip_key_hash = p_ip_key_hash;
  return pg_catalog.jsonb_build_object('allowed', true);
end;
$function$;

revoke all on function public.auth_check_recovery_gate(text, text) from public, anon, authenticated;
grant execute on function public.auth_check_recovery_gate(text, text) to service_role;

create or replace function public.auth_check_login_gate(
  p_environment text,
  p_account_key_hash text,
  p_ip_key_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_settings public.auth_security_settings%rowtype;
  v_account_block timestamptz;
  v_ip_block timestamptz;
  v_blocked_until timestamptz;
  v_retry integer;
begin
  if p_environment not in ('staging', 'production')
     or p_account_key_hash !~ '^[0-9a-f]{64}$'
     or p_ip_key_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid login security request';
  end if;

  select * into v_settings
  from public.auth_security_settings
  where deployment_environment = p_environment;

  if not found or not v_settings.login_protection_enabled then
    return pg_catalog.jsonb_build_object('allowed', true, 'retry_after_seconds', 0);
  end if;

  select blocked_until into v_account_block
  from public.auth_login_throttles
  where deployment_environment = p_environment
    and account_key_hash = p_account_key_hash
    and ip_key_hash = p_ip_key_hash;

  select blocked_until into v_ip_block
  from public.auth_login_ip_throttles
  where deployment_environment = p_environment
    and ip_key_hash = p_ip_key_hash;

  v_blocked_until := greatest(
    coalesce(v_account_block, '-infinity'::timestamptz),
    coalesce(v_ip_block, '-infinity'::timestamptz)
  );

  if v_blocked_until > pg_catalog.now() then
    v_retry := greatest(1, ceil(extract(epoch from (v_blocked_until - pg_catalog.now())))::integer);
    return pg_catalog.jsonb_build_object(
      'allowed', false,
      'blocked_until', v_blocked_until,
      'retry_after_seconds', v_retry
    );
  end if;

  return pg_catalog.jsonb_build_object('allowed', true, 'retry_after_seconds', 0);
end;
$function$;

create or replace function public.auth_record_login_event(
  p_environment text,
  p_account_key_hash text,
  p_ip_key_hash text,
  p_outcome text,
  p_failure_reason text default null,
  p_user_id uuid default null,
  p_user_agent text default null,
  p_session_id uuid default null,
  p_session_expires_at timestamptz default null,
  p_authentication_level text default 'aal1'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_settings public.auth_security_settings%rowtype;
  v_account_failures integer := 0;
  v_ip_failures integer := 0;
  v_cooldown integer := 0;
  v_locked_until timestamptz;
begin
  if p_environment not in ('staging', 'production')
     or p_account_key_hash !~ '^[0-9a-f]{64}$'
     or p_ip_key_hash !~ '^[0-9a-f]{64}$'
     or p_outcome not in ('success', 'invalid_credentials', 'blocked', 'captcha_failed', 'access_denied')
     or p_authentication_level not in ('aal1', 'aal2') then
    raise exception 'Invalid login event';
  end if;

  select * into v_settings
  from public.auth_security_settings
  where deployment_environment = p_environment;

  insert into public.auth_login_events (
    deployment_environment, user_id, account_key_hash, ip_key_hash,
    user_agent, outcome, failure_reason
  ) values (
    p_environment, p_user_id, p_account_key_hash, p_ip_key_hash,
    left(coalesce(p_user_agent, ''), 400), p_outcome, left(coalesce(p_failure_reason, ''), 80)
  );

  if p_outcome = 'success' then
    insert into public.auth_login_throttles (
      deployment_environment, account_key_hash, ip_key_hash,
      failed_attempts, window_started_at, blocked_until, updated_at
    ) values (p_environment, p_account_key_hash, p_ip_key_hash, 0, pg_catalog.now(), null, pg_catalog.now())
    on conflict (deployment_environment, account_key_hash, ip_key_hash)
    do update set failed_attempts = 0, window_started_at = pg_catalog.now(),
      blocked_until = null, updated_at = pg_catalog.now();

    if p_session_id is not null and p_user_id is not null then
      insert into public.auth_login_sessions (
        deployment_environment, session_id, user_id, account_key_hash, ip_key_hash,
        user_agent, authentication_level, status, created_at, last_seen_at, expires_at,
        ended_at, end_reason
      ) values (
        p_environment, p_session_id, p_user_id, p_account_key_hash, p_ip_key_hash,
        left(coalesce(p_user_agent, ''), 400), p_authentication_level, 'active',
        pg_catalog.now(), pg_catalog.now(), p_session_expires_at, null, null
      )
      on conflict (deployment_environment, session_id)
      do update set user_id = excluded.user_id, ip_key_hash = excluded.ip_key_hash,
        user_agent = excluded.user_agent, authentication_level = excluded.authentication_level,
        status = 'active', last_seen_at = pg_catalog.now(), expires_at = excluded.expires_at,
        ended_at = null, end_reason = null;
    end if;

    return pg_catalog.jsonb_build_object('recorded', true, 'failed_attempts', 0, 'cooldown_seconds', 0);
  end if;

  if p_outcome = 'invalid_credentials' and coalesce(v_settings.login_protection_enabled, false) then
    insert into public.auth_login_throttles (
      deployment_environment, account_key_hash, ip_key_hash,
      failed_attempts, window_started_at, updated_at
    ) values (
      p_environment, p_account_key_hash, p_ip_key_hash, 1, pg_catalog.now(), pg_catalog.now()
    )
    on conflict (deployment_environment, account_key_hash, ip_key_hash)
    do update set
      failed_attempts = case
        when public.auth_login_throttles.window_started_at < pg_catalog.now() - interval '24 hours' then 1
        else public.auth_login_throttles.failed_attempts + 1
      end,
      window_started_at = case
        when public.auth_login_throttles.window_started_at < pg_catalog.now() - interval '24 hours' then pg_catalog.now()
        else public.auth_login_throttles.window_started_at
      end,
      updated_at = pg_catalog.now()
    returning failed_attempts into v_account_failures;

    v_cooldown := case
      when v_account_failures = 2 then v_settings.second_attempt_cooldown_seconds
      when v_account_failures >= 3 then v_settings.third_attempt_cooldown_seconds
      else 0
    end;

    update public.auth_login_throttles
    set blocked_until = case when v_cooldown > 0 then pg_catalog.now() + pg_catalog.make_interval(secs => v_cooldown) else null end,
        updated_at = pg_catalog.now()
    where deployment_environment = p_environment
      and account_key_hash = p_account_key_hash
      and ip_key_hash = p_ip_key_hash;

    insert into public.auth_login_ip_throttles (
      deployment_environment, ip_key_hash, failed_attempts, window_started_at, updated_at
    ) values (p_environment, p_ip_key_hash, 1, pg_catalog.now(), pg_catalog.now())
    on conflict (deployment_environment, ip_key_hash)
    do update set
      failed_attempts = case
        when public.auth_login_ip_throttles.window_started_at <
          pg_catalog.now() - pg_catalog.make_interval(secs => v_settings.ip_window_seconds) then 1
        else public.auth_login_ip_throttles.failed_attempts + 1
      end,
      window_started_at = case
        when public.auth_login_ip_throttles.window_started_at <
          pg_catalog.now() - pg_catalog.make_interval(secs => v_settings.ip_window_seconds) then pg_catalog.now()
        else public.auth_login_ip_throttles.window_started_at
      end,
      updated_at = pg_catalog.now()
    returning failed_attempts into v_ip_failures;

    if v_ip_failures >= v_settings.ip_attempt_limit then
      update public.auth_login_ip_throttles
      set blocked_until = pg_catalog.now() + pg_catalog.make_interval(secs => v_settings.ip_block_seconds),
          updated_at = pg_catalog.now()
      where deployment_environment = p_environment and ip_key_hash = p_ip_key_hash;
      v_cooldown := greatest(v_cooldown, v_settings.ip_block_seconds);
    end if;

    if v_cooldown > 0 then
      v_locked_until := pg_catalog.now() + pg_catalog.make_interval(secs => v_cooldown);
    end if;
  end if;

  return pg_catalog.jsonb_build_object(
    'recorded', true,
    'failed_attempts', v_account_failures,
    'cooldown_seconds', v_cooldown,
    'blocked_until', v_locked_until
  );
end;
$function$;

revoke all on function public.auth_check_login_gate(text, text, text)
  from public, anon, authenticated;
grant execute on function public.auth_check_login_gate(text, text, text) to service_role;

revoke all on function public.auth_record_login_event(text, text, text, text, text, uuid, text, uuid, timestamptz, text)
  from public, anon, authenticated;
grant execute on function public.auth_record_login_event(text, text, text, text, text, uuid, text, uuid, timestamptz, text)
  to service_role;

-- Only the currently signed-in user may select their own membership; the previous
-- blanket false policy generated an unnecessary overlapping permissive SELECT rule.
drop policy if exists "No direct client access to admin memberships" on private.admin_memberships;
revoke all on table private.admin_memberships from public, anon, authenticated;
grant select on table private.admin_memberships to authenticated;

comment on table public.auth_security_settings is
  'Environment-scoped login security controls. Read and write only through server-side service_role.';
comment on table public.auth_login_events is
  'Privacy-minimized login audit. Account and IP identifiers are HMAC hashes; passwords and raw IP addresses are never stored.';
comment on table public.auth_login_sessions is
  'Website-observed Supabase sessions, including MFA assurance level and revocation history.';
comment on table public.account_recovery_requests is
  'Private customer account-recovery queue. Reset links are sent only to the submitted registered email; staff never set or view passwords.';
),
  request_user_agent text null check (request_user_agent is null or length(request_user_agent) <= 400),
  alternate_contact text null check (alternate_contact is null or length(alternate_contact) <= 120),
  constraint account_recovery_contact_present check (registered_email is not null or registered_phone is not null),
  previous_order_reference text null check (previous_order_reference is null or length(previous_order_reference) <= 80),
  approximate_last_purchase text null check (approximate_last_purchase is null or length(approximate_last_purchase) <= 80),
  explanation text not null check (length(btrim(explanation)) between 15 and 2000),
  status text not null default 'submitted' check (status in ('submitted', 'under_review', 'verification_required', 'approved', 'rejected', 'completed')),
  staff_note text null check (staff_note is null or length(staff_note) <= 2000),
  reviewed_by uuid null references auth.users(id) on delete set null,
  reviewed_at timestamptz null,
  reset_email_requested_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists account_recovery_requests_environment_status_created_idx
  on public.account_recovery_requests (deployment_environment, status, created_at desc);

alter table public.auth_security_settings enable row level security;
alter table public.auth_login_throttles enable row level security;
alter table public.auth_login_ip_throttles enable row level security;
alter table public.auth_login_events enable row level security;
alter table public.auth_login_sessions enable row level security;
alter table public.account_recovery_requests enable row level security;

revoke all on table public.auth_security_settings, public.auth_login_throttles,
  public.auth_login_ip_throttles, public.auth_login_events, public.auth_login_sessions,
  public.account_recovery_requests from public, anon, authenticated;
grant select, insert, update, delete on table public.auth_security_settings,
  public.auth_login_throttles, public.auth_login_ip_throttles, public.auth_login_events,
  public.auth_login_sessions, public.account_recovery_requests to service_role;

-- Account/IP cooldown and audit event are updated atomically inside this server-only RPC.
create or replace function public.auth_check_login_gate(
  p_environment text,
  p_account_key_hash text,
  p_ip_key_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_settings public.auth_security_settings%rowtype;
  v_account_block timestamptz;
  v_ip_block timestamptz;
  v_blocked_until timestamptz;
  v_retry integer;
begin
  if p_environment not in ('staging', 'production')
     or p_account_key_hash !~ '^[0-9a-f]{64}$'
     or p_ip_key_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid login security request';
  end if;

  select * into v_settings
  from public.auth_security_settings
  where deployment_environment = p_environment;

  if not found or not v_settings.login_protection_enabled then
    return pg_catalog.jsonb_build_object('allowed', true, 'retry_after_seconds', 0);
  end if;

  select blocked_until into v_account_block
  from public.auth_login_throttles
  where deployment_environment = p_environment
    and account_key_hash = p_account_key_hash
    and ip_key_hash = p_ip_key_hash;

  select blocked_until into v_ip_block
  from public.auth_login_ip_throttles
  where deployment_environment = p_environment
    and ip_key_hash = p_ip_key_hash;

  v_blocked_until := greatest(
    coalesce(v_account_block, '-infinity'::timestamptz),
    coalesce(v_ip_block, '-infinity'::timestamptz)
  );

  if v_blocked_until > pg_catalog.now() then
    v_retry := greatest(1, ceil(extract(epoch from (v_blocked_until - pg_catalog.now())))::integer);
    return pg_catalog.jsonb_build_object(
      'allowed', false,
      'blocked_until', v_blocked_until,
      'retry_after_seconds', v_retry
    );
  end if;

  return pg_catalog.jsonb_build_object('allowed', true, 'retry_after_seconds', 0);
end;
$function$;

create or replace function public.auth_record_login_event(
  p_environment text,
  p_account_key_hash text,
  p_ip_key_hash text,
  p_outcome text,
  p_failure_reason text default null,
  p_user_id uuid default null,
  p_user_agent text default null,
  p_session_id uuid default null,
  p_session_expires_at timestamptz default null,
  p_authentication_level text default 'aal1'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_settings public.auth_security_settings%rowtype;
  v_account_failures integer := 0;
  v_ip_failures integer := 0;
  v_cooldown integer := 0;
  v_locked_until timestamptz;
begin
  if p_environment not in ('staging', 'production')
     or p_account_key_hash !~ '^[0-9a-f]{64}$'
     or p_ip_key_hash !~ '^[0-9a-f]{64}$'
     or p_outcome not in ('success', 'invalid_credentials', 'blocked', 'captcha_failed', 'access_denied')
     or p_authentication_level not in ('aal1', 'aal2') then
    raise exception 'Invalid login event';
  end if;

  select * into v_settings
  from public.auth_security_settings
  where deployment_environment = p_environment;

  insert into public.auth_login_events (
    deployment_environment, user_id, account_key_hash, ip_key_hash,
    user_agent, outcome, failure_reason
  ) values (
    p_environment, p_user_id, p_account_key_hash, p_ip_key_hash,
    left(coalesce(p_user_agent, ''), 400), p_outcome, left(coalesce(p_failure_reason, ''), 80)
  );

  if p_outcome = 'success' then
    insert into public.auth_login_throttles (
      deployment_environment, account_key_hash, ip_key_hash,
      failed_attempts, window_started_at, blocked_until, updated_at
    ) values (p_environment, p_account_key_hash, p_ip_key_hash, 0, pg_catalog.now(), null, pg_catalog.now())
    on conflict (deployment_environment, account_key_hash, ip_key_hash)
    do update set failed_attempts = 0, window_started_at = pg_catalog.now(),
      blocked_until = null, updated_at = pg_catalog.now();

    if p_session_id is not null and p_user_id is not null then
      insert into public.auth_login_sessions (
        deployment_environment, session_id, user_id, account_key_hash, ip_key_hash,
        user_agent, authentication_level, status, created_at, last_seen_at, expires_at,
        ended_at, end_reason
      ) values (
        p_environment, p_session_id, p_user_id, p_account_key_hash, p_ip_key_hash,
        left(coalesce(p_user_agent, ''), 400), p_authentication_level, 'active',
        pg_catalog.now(), pg_catalog.now(), p_session_expires_at, null, null
      )
      on conflict (deployment_environment, session_id)
      do update set user_id = excluded.user_id, ip_key_hash = excluded.ip_key_hash,
        user_agent = excluded.user_agent, authentication_level = excluded.authentication_level,
        status = 'active', last_seen_at = pg_catalog.now(), expires_at = excluded.expires_at,
        ended_at = null, end_reason = null;
    end if;

    return pg_catalog.jsonb_build_object('recorded', true, 'failed_attempts', 0, 'cooldown_seconds', 0);
  end if;

  if p_outcome = 'invalid_credentials' and coalesce(v_settings.login_protection_enabled, false) then
    insert into public.auth_login_throttles (
      deployment_environment, account_key_hash, ip_key_hash,
      failed_attempts, window_started_at, updated_at
    ) values (
      p_environment, p_account_key_hash, p_ip_key_hash, 1, pg_catalog.now(), pg_catalog.now()
    )
    on conflict (deployment_environment, account_key_hash, ip_key_hash)
    do update set
      failed_attempts = case
        when public.auth_login_throttles.window_started_at < pg_catalog.now() - interval '24 hours' then 1
        else public.auth_login_throttles.failed_attempts + 1
      end,
      window_started_at = case
        when public.auth_login_throttles.window_started_at < pg_catalog.now() - interval '24 hours' then pg_catalog.now()
        else public.auth_login_throttles.window_started_at
      end,
      updated_at = pg_catalog.now()
    returning failed_attempts into v_account_failures;

    v_cooldown := case
      when v_account_failures = 2 then v_settings.second_attempt_cooldown_seconds
      when v_account_failures >= 3 then v_settings.third_attempt_cooldown_seconds
      else 0
    end;

    update public.auth_login_throttles
    set blocked_until = case when v_cooldown > 0 then pg_catalog.now() + pg_catalog.make_interval(secs => v_cooldown) else null end,
        updated_at = pg_catalog.now()
    where deployment_environment = p_environment
      and account_key_hash = p_account_key_hash
      and ip_key_hash = p_ip_key_hash;

    insert into public.auth_login_ip_throttles (
      deployment_environment, ip_key_hash, failed_attempts, window_started_at, updated_at
    ) values (p_environment, p_ip_key_hash, 1, pg_catalog.now(), pg_catalog.now())
    on conflict (deployment_environment, ip_key_hash)
    do update set
      failed_attempts = case
        when public.auth_login_ip_throttles.window_started_at <
          pg_catalog.now() - pg_catalog.make_interval(secs => v_settings.ip_window_seconds) then 1
        else public.auth_login_ip_throttles.failed_attempts + 1
      end,
      window_started_at = case
        when public.auth_login_ip_throttles.window_started_at <
          pg_catalog.now() - pg_catalog.make_interval(secs => v_settings.ip_window_seconds) then pg_catalog.now()
        else public.auth_login_ip_throttles.window_started_at
      end,
      updated_at = pg_catalog.now()
    returning failed_attempts into v_ip_failures;

    if v_ip_failures >= v_settings.ip_attempt_limit then
      update public.auth_login_ip_throttles
      set blocked_until = pg_catalog.now() + pg_catalog.make_interval(secs => v_settings.ip_block_seconds),
          updated_at = pg_catalog.now()
      where deployment_environment = p_environment and ip_key_hash = p_ip_key_hash;
      v_cooldown := greatest(v_cooldown, v_settings.ip_block_seconds);
    end if;

    if v_cooldown > 0 then
      v_locked_until := pg_catalog.now() + pg_catalog.make_interval(secs => v_cooldown);
    end if;
  end if;

  return pg_catalog.jsonb_build_object(
    'recorded', true,
    'failed_attempts', v_account_failures,
    'cooldown_seconds', v_cooldown,
    'blocked_until', v_locked_until
  );
end;
$function$;

revoke all on function public.auth_check_login_gate(text, text, text)
  from public, anon, authenticated;
grant execute on function public.auth_check_login_gate(text, text, text) to service_role;

revoke all on function public.auth_record_login_event(text, text, text, text, text, uuid, text, uuid, timestamptz, text)
  from public, anon, authenticated;
grant execute on function public.auth_record_login_event(text, text, text, text, text, uuid, text, uuid, timestamptz, text)
  to service_role;

-- Only the currently signed-in user may select their own membership; the previous
-- blanket false policy generated an unnecessary overlapping permissive SELECT rule.
drop policy if exists "No direct client access to admin memberships" on private.admin_memberships;
revoke all on table private.admin_memberships from public, anon, authenticated;
grant select on table private.admin_memberships to authenticated;

comment on table public.auth_security_settings is
  'Environment-scoped login security controls. Read and write only through server-side service_role.';
comment on table public.auth_login_events is
  'Privacy-minimized login audit. Account and IP identifiers are HMAC hashes; passwords and raw IP addresses are never stored.';
comment on table public.auth_login_sessions is
  'Website-observed Supabase sessions, including MFA assurance level and revocation history.';
comment on table public.account_recovery_requests is
  'Private customer account-recovery queue. Reset links are sent only to the submitted registered email; staff never set or view passwords.';
),
  request_count integer not null default 0 check (request_count >= 0),
  window_started_at timestamptz not null default now(),
  blocked_until timestamptz null,
  primary key (deployment_environment, ip_key_hash)
);

alter table public.auth_security_settings enable row level security;
alter table public.auth_login_throttles enable row level security;
alter table public.auth_login_ip_throttles enable row level security;
alter table public.auth_login_events enable row level security;
alter table public.auth_login_sessions enable row level security;
alter table public.account_recovery_requests enable row level security;

revoke all on table public.auth_security_settings, public.auth_login_throttles,
  public.auth_login_ip_throttles, public.auth_login_events, public.auth_login_sessions,
  public.account_recovery_requests from public, anon, authenticated;
grant select, insert, update, delete on table public.auth_security_settings,
  public.auth_login_throttles, public.auth_login_ip_throttles, public.auth_login_events,
  public.auth_login_sessions, public.account_recovery_requests to service_role;

-- Account/IP cooldown and audit event are updated atomically inside this server-only RPC.
create or replace function public.auth_check_login_gate(
  p_environment text,
  p_account_key_hash text,
  p_ip_key_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_settings public.auth_security_settings%rowtype;
  v_account_block timestamptz;
  v_ip_block timestamptz;
  v_blocked_until timestamptz;
  v_retry integer;
begin
  if p_environment not in ('staging', 'production')
     or p_account_key_hash !~ '^[0-9a-f]{64}$'
     or p_ip_key_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid login security request';
  end if;

  select * into v_settings
  from public.auth_security_settings
  where deployment_environment = p_environment;

  if not found or not v_settings.login_protection_enabled then
    return pg_catalog.jsonb_build_object('allowed', true, 'retry_after_seconds', 0);
  end if;

  select blocked_until into v_account_block
  from public.auth_login_throttles
  where deployment_environment = p_environment
    and account_key_hash = p_account_key_hash
    and ip_key_hash = p_ip_key_hash;

  select blocked_until into v_ip_block
  from public.auth_login_ip_throttles
  where deployment_environment = p_environment
    and ip_key_hash = p_ip_key_hash;

  v_blocked_until := greatest(
    coalesce(v_account_block, '-infinity'::timestamptz),
    coalesce(v_ip_block, '-infinity'::timestamptz)
  );

  if v_blocked_until > pg_catalog.now() then
    v_retry := greatest(1, ceil(extract(epoch from (v_blocked_until - pg_catalog.now())))::integer);
    return pg_catalog.jsonb_build_object(
      'allowed', false,
      'blocked_until', v_blocked_until,
      'retry_after_seconds', v_retry
    );
  end if;

  return pg_catalog.jsonb_build_object('allowed', true, 'retry_after_seconds', 0);
end;
$function$;

create or replace function public.auth_record_login_event(
  p_environment text,
  p_account_key_hash text,
  p_ip_key_hash text,
  p_outcome text,
  p_failure_reason text default null,
  p_user_id uuid default null,
  p_user_agent text default null,
  p_session_id uuid default null,
  p_session_expires_at timestamptz default null,
  p_authentication_level text default 'aal1'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_settings public.auth_security_settings%rowtype;
  v_account_failures integer := 0;
  v_ip_failures integer := 0;
  v_cooldown integer := 0;
  v_locked_until timestamptz;
begin
  if p_environment not in ('staging', 'production')
     or p_account_key_hash !~ '^[0-9a-f]{64}$'
     or p_ip_key_hash !~ '^[0-9a-f]{64}$'
     or p_outcome not in ('success', 'invalid_credentials', 'blocked', 'captcha_failed', 'access_denied')
     or p_authentication_level not in ('aal1', 'aal2') then
    raise exception 'Invalid login event';
  end if;

  select * into v_settings
  from public.auth_security_settings
  where deployment_environment = p_environment;

  insert into public.auth_login_events (
    deployment_environment, user_id, account_key_hash, ip_key_hash,
    user_agent, outcome, failure_reason
  ) values (
    p_environment, p_user_id, p_account_key_hash, p_ip_key_hash,
    left(coalesce(p_user_agent, ''), 400), p_outcome, left(coalesce(p_failure_reason, ''), 80)
  );

  if p_outcome = 'success' then
    insert into public.auth_login_throttles (
      deployment_environment, account_key_hash, ip_key_hash,
      failed_attempts, window_started_at, blocked_until, updated_at
    ) values (p_environment, p_account_key_hash, p_ip_key_hash, 0, pg_catalog.now(), null, pg_catalog.now())
    on conflict (deployment_environment, account_key_hash, ip_key_hash)
    do update set failed_attempts = 0, window_started_at = pg_catalog.now(),
      blocked_until = null, updated_at = pg_catalog.now();

    if p_session_id is not null and p_user_id is not null then
      insert into public.auth_login_sessions (
        deployment_environment, session_id, user_id, account_key_hash, ip_key_hash,
        user_agent, authentication_level, status, created_at, last_seen_at, expires_at,
        ended_at, end_reason
      ) values (
        p_environment, p_session_id, p_user_id, p_account_key_hash, p_ip_key_hash,
        left(coalesce(p_user_agent, ''), 400), p_authentication_level, 'active',
        pg_catalog.now(), pg_catalog.now(), p_session_expires_at, null, null
      )
      on conflict (deployment_environment, session_id)
      do update set user_id = excluded.user_id, ip_key_hash = excluded.ip_key_hash,
        user_agent = excluded.user_agent, authentication_level = excluded.authentication_level,
        status = 'active', last_seen_at = pg_catalog.now(), expires_at = excluded.expires_at,
        ended_at = null, end_reason = null;
    end if;

    return pg_catalog.jsonb_build_object('recorded', true, 'failed_attempts', 0, 'cooldown_seconds', 0);
  end if;

  if p_outcome = 'invalid_credentials' and coalesce(v_settings.login_protection_enabled, false) then
    insert into public.auth_login_throttles (
      deployment_environment, account_key_hash, ip_key_hash,
      failed_attempts, window_started_at, updated_at
    ) values (
      p_environment, p_account_key_hash, p_ip_key_hash, 1, pg_catalog.now(), pg_catalog.now()
    )
    on conflict (deployment_environment, account_key_hash, ip_key_hash)
    do update set
      failed_attempts = case
        when public.auth_login_throttles.window_started_at < pg_catalog.now() - interval '24 hours' then 1
        else public.auth_login_throttles.failed_attempts + 1
      end,
      window_started_at = case
        when public.auth_login_throttles.window_started_at < pg_catalog.now() - interval '24 hours' then pg_catalog.now()
        else public.auth_login_throttles.window_started_at
      end,
      updated_at = pg_catalog.now()
    returning failed_attempts into v_account_failures;

    v_cooldown := case
      when v_account_failures = 2 then v_settings.second_attempt_cooldown_seconds
      when v_account_failures >= 3 then v_settings.third_attempt_cooldown_seconds
      else 0
    end;

    update public.auth_login_throttles
    set blocked_until = case when v_cooldown > 0 then pg_catalog.now() + pg_catalog.make_interval(secs => v_cooldown) else null end,
        updated_at = pg_catalog.now()
    where deployment_environment = p_environment
      and account_key_hash = p_account_key_hash
      and ip_key_hash = p_ip_key_hash;

    insert into public.auth_login_ip_throttles (
      deployment_environment, ip_key_hash, failed_attempts, window_started_at, updated_at
    ) values (p_environment, p_ip_key_hash, 1, pg_catalog.now(), pg_catalog.now())
    on conflict (deployment_environment, ip_key_hash)
    do update set
      failed_attempts = case
        when public.auth_login_ip_throttles.window_started_at <
          pg_catalog.now() - pg_catalog.make_interval(secs => v_settings.ip_window_seconds) then 1
        else public.auth_login_ip_throttles.failed_attempts + 1
      end,
      window_started_at = case
        when public.auth_login_ip_throttles.window_started_at <
          pg_catalog.now() - pg_catalog.make_interval(secs => v_settings.ip_window_seconds) then pg_catalog.now()
        else public.auth_login_ip_throttles.window_started_at
      end,
      updated_at = pg_catalog.now()
    returning failed_attempts into v_ip_failures;

    if v_ip_failures >= v_settings.ip_attempt_limit then
      update public.auth_login_ip_throttles
      set blocked_until = pg_catalog.now() + pg_catalog.make_interval(secs => v_settings.ip_block_seconds),
          updated_at = pg_catalog.now()
      where deployment_environment = p_environment and ip_key_hash = p_ip_key_hash;
      v_cooldown := greatest(v_cooldown, v_settings.ip_block_seconds);
    end if;

    if v_cooldown > 0 then
      v_locked_until := pg_catalog.now() + pg_catalog.make_interval(secs => v_cooldown);
    end if;
  end if;

  return pg_catalog.jsonb_build_object(
    'recorded', true,
    'failed_attempts', v_account_failures,
    'cooldown_seconds', v_cooldown,
    'blocked_until', v_locked_until
  );
end;
$function$;

revoke all on function public.auth_check_login_gate(text, text, text)
  from public, anon, authenticated;
grant execute on function public.auth_check_login_gate(text, text, text) to service_role;

revoke all on function public.auth_record_login_event(text, text, text, text, text, uuid, text, uuid, timestamptz, text)
  from public, anon, authenticated;
grant execute on function public.auth_record_login_event(text, text, text, text, text, uuid, text, uuid, timestamptz, text)
  to service_role;

-- Only the currently signed-in user may select their own membership; the previous
-- blanket false policy generated an unnecessary overlapping permissive SELECT rule.
drop policy if exists "No direct client access to admin memberships" on private.admin_memberships;
revoke all on table private.admin_memberships from public, anon, authenticated;
grant select on table private.admin_memberships to authenticated;

comment on table public.auth_security_settings is
  'Environment-scoped login security controls. Read and write only through server-side service_role.';
comment on table public.auth_login_events is
  'Privacy-minimized login audit. Account and IP identifiers are HMAC hashes; passwords and raw IP addresses are never stored.';
comment on table public.auth_login_sessions is
  'Website-observed Supabase sessions, including MFA assurance level and revocation history.';
comment on table public.account_recovery_requests is
  'Private customer account-recovery queue. Reset links are sent only to the submitted registered email; staff never set or view passwords.';
),
  request_user_agent text null check (request_user_agent is null or length(request_user_agent) <= 400),
  alternate_contact text null check (alternate_contact is null or length(alternate_contact) <= 120),
  constraint account_recovery_contact_present check (registered_email is not null or registered_phone is not null),
  previous_order_reference text null check (previous_order_reference is null or length(previous_order_reference) <= 80),
  approximate_last_purchase text null check (approximate_last_purchase is null or length(approximate_last_purchase) <= 80),
  explanation text not null check (length(btrim(explanation)) between 15 and 2000),
  status text not null default 'submitted' check (status in ('submitted', 'under_review', 'verification_required', 'approved', 'rejected', 'completed')),
  staff_note text null check (staff_note is null or length(staff_note) <= 2000),
  reviewed_by uuid null references auth.users(id) on delete set null,
  reviewed_at timestamptz null,
  reset_email_requested_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists account_recovery_requests_environment_status_created_idx
  on public.account_recovery_requests (deployment_environment, status, created_at desc);

alter table public.auth_security_settings enable row level security;
alter table public.auth_login_throttles enable row level security;
alter table public.auth_login_ip_throttles enable row level security;
alter table public.auth_login_events enable row level security;
alter table public.auth_login_sessions enable row level security;
alter table public.account_recovery_requests enable row level security;

revoke all on table public.auth_security_settings, public.auth_login_throttles,
  public.auth_login_ip_throttles, public.auth_login_events, public.auth_login_sessions,
  public.account_recovery_requests from public, anon, authenticated;
grant select, insert, update, delete on table public.auth_security_settings,
  public.auth_login_throttles, public.auth_login_ip_throttles, public.auth_login_events,
  public.auth_login_sessions, public.account_recovery_requests to service_role;

-- Account/IP cooldown and audit event are updated atomically inside this server-only RPC.
create or replace function public.auth_check_login_gate(
  p_environment text,
  p_account_key_hash text,
  p_ip_key_hash text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_settings public.auth_security_settings%rowtype;
  v_account_block timestamptz;
  v_ip_block timestamptz;
  v_blocked_until timestamptz;
  v_retry integer;
begin
  if p_environment not in ('staging', 'production')
     or p_account_key_hash !~ '^[0-9a-f]{64}$'
     or p_ip_key_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'Invalid login security request';
  end if;

  select * into v_settings
  from public.auth_security_settings
  where deployment_environment = p_environment;

  if not found or not v_settings.login_protection_enabled then
    return pg_catalog.jsonb_build_object('allowed', true, 'retry_after_seconds', 0);
  end if;

  select blocked_until into v_account_block
  from public.auth_login_throttles
  where deployment_environment = p_environment
    and account_key_hash = p_account_key_hash
    and ip_key_hash = p_ip_key_hash;

  select blocked_until into v_ip_block
  from public.auth_login_ip_throttles
  where deployment_environment = p_environment
    and ip_key_hash = p_ip_key_hash;

  v_blocked_until := greatest(
    coalesce(v_account_block, '-infinity'::timestamptz),
    coalesce(v_ip_block, '-infinity'::timestamptz)
  );

  if v_blocked_until > pg_catalog.now() then
    v_retry := greatest(1, ceil(extract(epoch from (v_blocked_until - pg_catalog.now())))::integer);
    return pg_catalog.jsonb_build_object(
      'allowed', false,
      'blocked_until', v_blocked_until,
      'retry_after_seconds', v_retry
    );
  end if;

  return pg_catalog.jsonb_build_object('allowed', true, 'retry_after_seconds', 0);
end;
$function$;

create or replace function public.auth_record_login_event(
  p_environment text,
  p_account_key_hash text,
  p_ip_key_hash text,
  p_outcome text,
  p_failure_reason text default null,
  p_user_id uuid default null,
  p_user_agent text default null,
  p_session_id uuid default null,
  p_session_expires_at timestamptz default null,
  p_authentication_level text default 'aal1'
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_settings public.auth_security_settings%rowtype;
  v_account_failures integer := 0;
  v_ip_failures integer := 0;
  v_cooldown integer := 0;
  v_locked_until timestamptz;
begin
  if p_environment not in ('staging', 'production')
     or p_account_key_hash !~ '^[0-9a-f]{64}$'
     or p_ip_key_hash !~ '^[0-9a-f]{64}$'
     or p_outcome not in ('success', 'invalid_credentials', 'blocked', 'captcha_failed', 'access_denied')
     or p_authentication_level not in ('aal1', 'aal2') then
    raise exception 'Invalid login event';
  end if;

  select * into v_settings
  from public.auth_security_settings
  where deployment_environment = p_environment;

  insert into public.auth_login_events (
    deployment_environment, user_id, account_key_hash, ip_key_hash,
    user_agent, outcome, failure_reason
  ) values (
    p_environment, p_user_id, p_account_key_hash, p_ip_key_hash,
    left(coalesce(p_user_agent, ''), 400), p_outcome, left(coalesce(p_failure_reason, ''), 80)
  );

  if p_outcome = 'success' then
    insert into public.auth_login_throttles (
      deployment_environment, account_key_hash, ip_key_hash,
      failed_attempts, window_started_at, blocked_until, updated_at
    ) values (p_environment, p_account_key_hash, p_ip_key_hash, 0, pg_catalog.now(), null, pg_catalog.now())
    on conflict (deployment_environment, account_key_hash, ip_key_hash)
    do update set failed_attempts = 0, window_started_at = pg_catalog.now(),
      blocked_until = null, updated_at = pg_catalog.now();

    if p_session_id is not null and p_user_id is not null then
      insert into public.auth_login_sessions (
        deployment_environment, session_id, user_id, account_key_hash, ip_key_hash,
        user_agent, authentication_level, status, created_at, last_seen_at, expires_at,
        ended_at, end_reason
      ) values (
        p_environment, p_session_id, p_user_id, p_account_key_hash, p_ip_key_hash,
        left(coalesce(p_user_agent, ''), 400), p_authentication_level, 'active',
        pg_catalog.now(), pg_catalog.now(), p_session_expires_at, null, null
      )
      on conflict (deployment_environment, session_id)
      do update set user_id = excluded.user_id, ip_key_hash = excluded.ip_key_hash,
        user_agent = excluded.user_agent, authentication_level = excluded.authentication_level,
        status = 'active', last_seen_at = pg_catalog.now(), expires_at = excluded.expires_at,
        ended_at = null, end_reason = null;
    end if;

    return pg_catalog.jsonb_build_object('recorded', true, 'failed_attempts', 0, 'cooldown_seconds', 0);
  end if;

  if p_outcome = 'invalid_credentials' and coalesce(v_settings.login_protection_enabled, false) then
    insert into public.auth_login_throttles (
      deployment_environment, account_key_hash, ip_key_hash,
      failed_attempts, window_started_at, updated_at
    ) values (
      p_environment, p_account_key_hash, p_ip_key_hash, 1, pg_catalog.now(), pg_catalog.now()
    )
    on conflict (deployment_environment, account_key_hash, ip_key_hash)
    do update set
      failed_attempts = case
        when public.auth_login_throttles.window_started_at < pg_catalog.now() - interval '24 hours' then 1
        else public.auth_login_throttles.failed_attempts + 1
      end,
      window_started_at = case
        when public.auth_login_throttles.window_started_at < pg_catalog.now() - interval '24 hours' then pg_catalog.now()
        else public.auth_login_throttles.window_started_at
      end,
      updated_at = pg_catalog.now()
    returning failed_attempts into v_account_failures;

    v_cooldown := case
      when v_account_failures = 2 then v_settings.second_attempt_cooldown_seconds
      when v_account_failures >= 3 then v_settings.third_attempt_cooldown_seconds
      else 0
    end;

    update public.auth_login_throttles
    set blocked_until = case when v_cooldown > 0 then pg_catalog.now() + pg_catalog.make_interval(secs => v_cooldown) else null end,
        updated_at = pg_catalog.now()
    where deployment_environment = p_environment
      and account_key_hash = p_account_key_hash
      and ip_key_hash = p_ip_key_hash;

    insert into public.auth_login_ip_throttles (
      deployment_environment, ip_key_hash, failed_attempts, window_started_at, updated_at
    ) values (p_environment, p_ip_key_hash, 1, pg_catalog.now(), pg_catalog.now())
    on conflict (deployment_environment, ip_key_hash)
    do update set
      failed_attempts = case
        when public.auth_login_ip_throttles.window_started_at <
          pg_catalog.now() - pg_catalog.make_interval(secs => v_settings.ip_window_seconds) then 1
        else public.auth_login_ip_throttles.failed_attempts + 1
      end,
      window_started_at = case
        when public.auth_login_ip_throttles.window_started_at <
          pg_catalog.now() - pg_catalog.make_interval(secs => v_settings.ip_window_seconds) then pg_catalog.now()
        else public.auth_login_ip_throttles.window_started_at
      end,
      updated_at = pg_catalog.now()
    returning failed_attempts into v_ip_failures;

    if v_ip_failures >= v_settings.ip_attempt_limit then
      update public.auth_login_ip_throttles
      set blocked_until = pg_catalog.now() + pg_catalog.make_interval(secs => v_settings.ip_block_seconds),
          updated_at = pg_catalog.now()
      where deployment_environment = p_environment and ip_key_hash = p_ip_key_hash;
      v_cooldown := greatest(v_cooldown, v_settings.ip_block_seconds);
    end if;

    if v_cooldown > 0 then
      v_locked_until := pg_catalog.now() + pg_catalog.make_interval(secs => v_cooldown);
    end if;
  end if;

  return pg_catalog.jsonb_build_object(
    'recorded', true,
    'failed_attempts', v_account_failures,
    'cooldown_seconds', v_cooldown,
    'blocked_until', v_locked_until
  );
end;
$function$;

revoke all on function public.auth_check_login_gate(text, text, text)
  from public, anon, authenticated;
grant execute on function public.auth_check_login_gate(text, text, text) to service_role;

revoke all on function public.auth_record_login_event(text, text, text, text, text, uuid, text, uuid, timestamptz, text)
  from public, anon, authenticated;
grant execute on function public.auth_record_login_event(text, text, text, text, text, uuid, text, uuid, timestamptz, text)
  to service_role;

-- Only the currently signed-in user may select their own membership; the previous
-- blanket false policy generated an unnecessary overlapping permissive SELECT rule.
drop policy if exists "No direct client access to admin memberships" on private.admin_memberships;
revoke all on table private.admin_memberships from public, anon, authenticated;
grant select on table private.admin_memberships to authenticated;

comment on table public.auth_security_settings is
  'Environment-scoped login security controls. Read and write only through server-side service_role.';
comment on table public.auth_login_events is
  'Privacy-minimized login audit. Account and IP identifiers are HMAC hashes; passwords and raw IP addresses are never stored.';
comment on table public.auth_login_sessions is
  'Website-observed Supabase sessions, including MFA assurance level and revocation history.';
comment on table public.account_recovery_requests is
  'Private customer account-recovery queue. Reset links are sent only to the submitted registered email; staff never set or view passwords.';
