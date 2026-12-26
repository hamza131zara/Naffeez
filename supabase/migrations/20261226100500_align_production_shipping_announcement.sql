-- Align the Production free-shipping announcement with the live checkout rule.
-- Production delivery currently offers Lahore free delivery and nationwide free
-- delivery for orders above PKR 5,000.
update public.storefront_content
set value_json = jsonb_set(
      coalesce(value_json, '{}'::jsonb),
      '{text}',
      to_jsonb('Free shipping on orders above Rs 5,000'::text),
      true
    ),
    updated_at = now()
where deployment_environment = 'production'
  and key = 'announcement';
