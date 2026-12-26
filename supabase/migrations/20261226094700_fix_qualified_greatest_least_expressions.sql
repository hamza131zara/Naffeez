-- PostgreSQL GREATEST and LEAST are special SQL expressions, not
-- schema-qualified functions. Qualifying them as pg_catalog.greatest/least
-- makes PostgreSQL look for ordinary functions and fail (42883).
-- Repair existing public/private routines while preserving all other logic.
do $repair$
declare
  target record;
  definition text;
begin
  for target in
    select p.oid
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'private')
      and p.prokind = 'f'
      and (
        pg_get_functiondef(p.oid) like '%pg_catalog.greatest(%'
        or pg_get_functiondef(p.oid) like '%pg_catalog.least(%'
      )
  loop
    definition := pg_get_functiondef(target.oid);
    definition := replace(definition, 'pg_catalog.greatest(', 'greatest(');
    definition := replace(definition, 'pg_catalog.least(', 'least(');
    execute definition;
  end loop;
end
$repair$;
