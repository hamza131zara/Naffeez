alter table public.inventory_levels
  add column quantity_available integer
    generated always as (quantity_on_hand - quantity_reserved) stored
    not null;

comment on column public.inventory_levels.quantity_available is
  'Public-safe remaining sellable units: quantity_on_hand minus quantity_reserved. Exposed only for active variants of published products; raw stock and reserved counts remain private.';

grant select (quantity_available)
  on table public.inventory_levels
  to anon, authenticated;

drop policy if exists "Public can read availability for published variants"
  on public.inventory_levels;

create policy "Public can read sellable quantity for published variants"
  on public.inventory_levels
  for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.product_variants v
      join public.products p
        on p.id = v.product_id
       and p.deployment_environment = v.deployment_environment
      where v.id = inventory_levels.variant_id
        and v.is_active = true
        and p.status = 'published'
        and (
          p.category_id is null
          or exists (
            select 1
            from public.categories c
            where c.id = p.category_id
              and c.deployment_environment = p.deployment_environment
              and c.is_active = true
          )
        )
    )
  );
