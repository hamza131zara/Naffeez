-- Naffeez Staging catalogue: exactly two fixed roots, with existing categories
-- retained as their child sub-categories. Existing product.category_id values
-- and is_active flags are preserved.
do $$
declare
  tops_id uuid;
  bottoms_id uuid;
begin
  select id into tops_id
  from public.categories
  where deployment_environment = 'staging' and slug = 'tops'
  limit 1;

  if tops_id is null then
    insert into public.categories
      (deployment_environment, name, slug, description, sort_order, is_active, parent_id)
    values
      ('staging', 'TOPS', 'tops', 'Shirts, hoodies, T-shirts and other upper-body clothing.', 10, true, null)
    returning id into tops_id;
  else
    update public.categories
    set name = 'TOPS',
        description = 'Shirts, hoodies, T-shirts and other upper-body clothing.',
        sort_order = 10,
        is_active = true,
        parent_id = null,
        updated_at = now()
    where id = tops_id and deployment_environment = 'staging';
  end if;

  select id into bottoms_id
  from public.categories
  where deployment_environment = 'staging' and slug = 'bottoms'
  limit 1;

  if bottoms_id is null then
    insert into public.categories
      (deployment_environment, name, slug, description, sort_order, is_active, parent_id)
    values
      ('staging', 'BOTTOMS', 'bottoms', 'Trousers and other lower-body clothing.', 20, true, null)
    returning id into bottoms_id;
  else
    update public.categories
    set name = 'BOTTOMS',
        description = 'Trousers and other lower-body clothing.',
        sort_order = 20,
        is_active = true,
        parent_id = null,
        updated_at = now()
    where id = bottoms_id and deployment_environment = 'staging';
  end if;

  update public.categories
  set parent_id = tops_id, sort_order = 10, updated_at = now()
  where deployment_environment = 'staging' and slug = 'casual-shirts';

  update public.categories
  set parent_id = tops_id, sort_order = 20, updated_at = now()
  where deployment_environment = 'staging' and slug = 'dress-shirts';

  update public.categories
  set parent_id = tops_id, sort_order = 30, updated_at = now()
  where deployment_environment = 'staging' and slug = 'hoodies';

  update public.categories
  set parent_id = bottoms_id, sort_order = 10, updated_at = now()
  where deployment_environment = 'staging' and slug = 'seasonal-trousers';

  update public.categories
  set parent_id = bottoms_id, sort_order = 20, updated_at = now()
  where deployment_environment = 'staging' and slug = 'winter-trousers';
end $$;
