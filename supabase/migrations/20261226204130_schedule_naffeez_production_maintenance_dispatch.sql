-- Schedule a protected Production maintenance call every 15 minutes.
-- Requires the naffeez_production_cron_secret value to be provisioned in
-- Supabase Vault before this migration is applied.
do $migration$
declare
  existing_job_id bigint;
  secret_ready boolean;
begin
  select exists (
    select 1
    from vault.decrypted_secrets
    where name = 'naffeez_production_cron_secret'
      and decrypted_secret is not null
      and length(decrypted_secret) >= 32
  ) into secret_ready;

  if not secret_ready then
    raise exception 'The Naffeez Production maintenance Vault secret is not configured.';
  end if;

  select jobid into existing_job_id
  from cron.job
  where jobname = 'naffeez-production-maintenance-dispatch';

  if existing_job_id is not null then
    perform cron.unschedule(existing_job_id);
  end if;

  perform cron.schedule(
    'naffeez-production-maintenance-dispatch',
    '*/15 * * * *',
    $job$
      select net.http_post(
        url := 'https://naffeezz.com/api/internal/maintenance',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'Authorization', 'Bearer ' || (
            select decrypted_secret
            from vault.decrypted_secrets
            where name = 'naffeez_production_cron_secret'
          )
        ),
        body := jsonb_build_object('source', 'supabase-pg-cron'),
        timeout_milliseconds := 30000
      ) as request_id;
    $job$
  );
end;
$migration$;
