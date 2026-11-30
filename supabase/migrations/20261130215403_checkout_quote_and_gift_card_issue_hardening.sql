-- Phase 4.2D hardening: quote requests also trigger expiry cleanup; card issue writes card, ledger and audit atomically.
CREATE OR REPLACE FUNCTION public.checkout_preview_quote(p_user_id uuid, p_environment text, p_address_id uuid, p_payment_method_code text, p_items jsonb, p_voucher_code text DEFAULT NULL::text, p_gift_card_hash text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform public.release_expired_checkout_reservations(p_environment);
  return private.checkout_calculate_quote(
    p_user_id,p_environment,p_address_id,p_payment_method_code,p_items,p_voucher_code,p_gift_card_hash,false
  );
end;
$function$
;
CREATE OR REPLACE FUNCTION public.admin_issue_gift_card(p_actor_id uuid, p_environment text, p_code_hash text, p_code_suffix text, p_balance_minor bigint, p_recipient_email text, p_expires_at timestamp with time zone)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_role text;
  v_card public.gift_cards%rowtype;
begin
  if p_actor_id is null or p_environment not in ('staging','production')
    or p_code_hash !~ '^[a-f0-9]{64}$'
    or p_code_suffix !~ '^[A-Z0-9]{4}$'
    or p_balance_minor is null or p_balance_minor < 100
    or p_recipient_email is not null and (length(p_recipient_email)>254 or position('@' in p_recipient_email)<=1)
    or p_expires_at is not null and p_expires_at<=pg_catalog.now() then
    raise exception 'Invalid gift-card issue details';
  end if;

  select membership.role into v_role
  from private.admin_memberships membership
  where membership.user_id=p_actor_id and membership.is_active=true;
  if v_role is null or v_role not in ('super_admin','admin') then
    raise exception 'Promotion management permission is required';
  end if;

  insert into public.gift_cards(
    deployment_environment,code_hash,code_suffix,initial_balance_minor,balance_minor,
    recipient_email,expires_at,status,created_by,updated_by
  ) values (
    p_environment,p_code_hash,p_code_suffix,p_balance_minor,p_balance_minor,
    p_recipient_email,p_expires_at,'active',p_actor_id,p_actor_id
  ) returning * into v_card;

  insert into public.gift_card_transactions(
    deployment_environment,gift_card_id,transaction_type,amount_delta_minor,balance_after_minor,reason,actor_id
  ) values (
    p_environment,v_card.id,'issued',p_balance_minor,p_balance_minor,
    'Gift card issued by an authorized administrator.',p_actor_id
  );

  insert into private.audit_events(actor_id,action,entity_type,entity_id,before_json,after_json)
  values(
    p_actor_id,'promotion.gift_card.issue','gift_card',v_card.id,null,
    pg_catalog.jsonb_build_object(
      'code_suffix',p_code_suffix,'initial_balance_minor',p_balance_minor,
      'recipient_email',p_recipient_email,'expires_at',p_expires_at,
      'deployment_environment',p_environment
    )
  );

  return pg_catalog.jsonb_build_object('id',v_card.id,'code_suffix',v_card.code_suffix,'balance_minor',v_card.balance_minor);
end;
$function$
;
