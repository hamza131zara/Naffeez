-- Keep the Production announcement consistent with the configured free-shipping threshold.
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
