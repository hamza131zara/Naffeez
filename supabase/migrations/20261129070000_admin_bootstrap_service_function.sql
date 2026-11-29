-- Privileged owner bootstrap, kept behind the server-side service role.
create or replace function public.bootstrap_first_super_admin(target_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if target_user_id is null then
    raise exception 'A valid user id is required';
  end if;
  if exists (
    select 1 from private.admin_memberships
    where role = 'super_admin' and is_active = true
  ) then
    raise exception 'An active Super Admin already exists';
  end if;
  insert into private.admin_memberships (user_id, role, is_active, granted_by)
  values (target_user_id, 'super_admin', true, target_user_id);
  insert into private.audit_events (actor_id, action, entity_type, entity_id, after_json)
  values (
    target_user_id, 'admin.bootstrap', 'admin_membership', target_user_id,
    jsonb_build_object('role', 'super_admin', 'is_active', true)
  );
end;
$function$;

revoke all on function public.bootstrap_first_super_admin(uuid) from public, anon, authenticated;
grant execute on function public.bootstrap_first_super_admin(uuid) to service_role;

comment on function public.bootstrap_first_super_admin(uuid) is
  'One-time owner bootstrap. Executable only by server-side service_role; checks for an existing active Super Admin and writes the audit event atomically.';
