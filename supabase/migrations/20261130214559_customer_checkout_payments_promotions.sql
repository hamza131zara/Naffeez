-- Phase 4.2D: customer checkout, payment review, inventory holds and promotions.
-- This source snapshot reproduces the applied Supabase database state recorded in migrations
-- 20261130214559, 20261201000500, 20261201001000 and 20261201002000.
-- Checkout and payment methods remain disabled until the owner configures real delivery and account details.

alter table public.orders
  add column if not exists user_id uuid null references auth.users(id) on delete set null,
  add column if not exists discount_minor bigint not null default 0 check (discount_minor >= 0),
  add column if not exists gift_card_minor bigint not null default 0 check (gift_card_minor >= 0),
  add column if not exists voucher_code_snapshot text null,
  add column if not exists stock_reserved_at timestamptz null,
  add column if not exists reservation_expires_at timestamptz null;
alter table public.orders drop constraint if exists orders_check;
alter table public.orders drop constraint if exists orders_total_minor_check;
alter table public.orders add constraint orders_total_minor_check check (
  subtotal_minor >= 0 and shipping_minor >= 0 and discount_minor >= 0 and gift_card_minor >= 0
  and total_minor = greatest(0,subtotal_minor+shipping_minor-discount_minor-gift_card_minor)
);
alter table public.orders drop constraint if exists orders_source_check;
alter table public.orders add constraint orders_source_check check (source in ('whatsapp','phone','social','in_person','other','online'));
alter table public.orders drop constraint if exists orders_stock_allocation_status_check;
alter table public.orders add constraint orders_stock_allocation_status_check check (stock_allocation_status in ('not_applied','reserved','released','deducted'));
alter table public.order_events drop constraint if exists order_events_event_type_check;
alter table public.order_events add constraint order_events_event_type_check check (event_type in (
  'order_created','status_changed','note_added','payment_method_selected','payment_proof_submitted',
  'payment_verified','payment_rejected','cod_collected','reservation_expired','voucher_redeemed',
  'voucher_released','gift_card_redeemed','gift_card_refunded'
));
create index if not exists orders_environment_user_created_idx on public.orders(deployment_environment,user_id,created_at desc) where user_id is not null;
create index if not exists orders_environment_reservation_expiry_idx on public.orders(deployment_environment,reservation_expires_at)
  where stock_allocation_status='reserved' and reservation_expires_at is not null;

create table if not exists public.checkout_settings (
  deployment_environment text not null,
  checkout_enabled boolean default false not null,
  qr_reservation_minutes integer default 30 not null,
  cod_reservation_hours integer default 24 not null,
  updated_by uuid,
  updated_at timestamp with time zone default now() not null
);

create table if not exists public.delivery_zones (
  id uuid default gen_random_uuid() not null,
  deployment_environment text not null,
  zone_name text not null,
  city_name text not null,
  province_name text,
  postal_prefix text,
  shipping_fee_minor bigint default 0 not null,
  free_shipping_min_minor bigint,
  cod_enabled boolean default false not null,
  prepaid_enabled boolean default false not null,
  is_active boolean default false not null,
  priority integer default 0 not null,
  created_by uuid,
  updated_by uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table if not exists public.checkout_payment_methods (
  id uuid default gen_random_uuid() not null,
  deployment_environment text not null,
  method_code text not null,
  display_name text not null,
  provider_name text,
  account_title text,
  account_reference text,
  bank_name text,
  instructions text,
  qr_storage_path text,
  is_active boolean default false not null,
  sort_order integer default 0 not null,
  created_by uuid,
  updated_by uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table if not exists public.promotion_vouchers (
  id uuid default gen_random_uuid() not null,
  deployment_environment text not null,
  code text not null,
  title text not null,
  description text,
  voucher_category text default 'other'::text not null,
  event_name text,
  reward_type text not null,
  percent_off integer,
  fixed_amount_minor bigint,
  min_subtotal_minor bigint default 0 not null,
  max_discount_minor bigint,
  total_redemption_limit integer,
  per_customer_redemption_limit integer default 1 not null,
  first_order_only boolean default false not null,
  allowed_product_ids uuid[] default '{}'::uuid[] not null,
  excluded_product_ids uuid[] default '{}'::uuid[] not null,
  allowed_category_ids uuid[] default '{}'::uuid[] not null,
  excluded_category_ids uuid[] default '{}'::uuid[] not null,
  starts_at timestamp with time zone default now() not null,
  ends_at timestamp with time zone,
  is_active boolean default false not null,
  created_by uuid,
  updated_by uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table if not exists public.voucher_redemptions (
  id uuid default gen_random_uuid() not null,
  deployment_environment text not null,
  voucher_id uuid not null,
  user_id uuid not null,
  order_id uuid not null,
  discount_minor bigint not null,
  created_at timestamp with time zone default now() not null
);

create table if not exists public.gift_cards (
  id uuid default gen_random_uuid() not null,
  deployment_environment text not null,
  code_hash text not null,
  code_suffix text not null,
  initial_balance_minor bigint not null,
  balance_minor bigint not null,
  assigned_user_id uuid,
  recipient_email text,
  starts_at timestamp with time zone default now() not null,
  expires_at timestamp with time zone,
  status text default 'active'::text not null,
  created_by uuid,
  updated_by uuid,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table if not exists public.gift_card_transactions (
  id uuid default gen_random_uuid() not null,
  deployment_environment text not null,
  gift_card_id uuid not null,
  order_id uuid,
  transaction_type text not null,
  amount_delta_minor bigint not null,
  balance_after_minor bigint not null,
  reason text,
  actor_id uuid,
  created_at timestamp with time zone default now() not null
);

create table if not exists public.order_payments (
  id uuid default gen_random_uuid() not null,
  deployment_environment text not null,
  order_id uuid not null,
  user_id uuid,
  method_code text not null,
  payment_status text not null,
  amount_due_minor bigint not null,
  amount_paid_minor bigint default 0 not null,
  customer_reference text,
  reviewed_by uuid,
  reviewed_at timestamp with time zone,
  review_note text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null
);

create table if not exists public.payment_proofs (
  id uuid default gen_random_uuid() not null,
  deployment_environment text not null,
  order_payment_id uuid not null,
  order_id uuid not null,
  user_id uuid not null,
  storage_path text not null,
  mime_type text not null,
  file_size_bytes integer not null,
  customer_reference text,
  proof_status text default 'submitted'::text not null,
  rejection_reason text,
  reviewed_by uuid,
  reviewed_at timestamp with time zone,
  created_at timestamp with time zone default now() not null
);

create table if not exists public.inventory_reservations (
  id uuid default gen_random_uuid() not null,
  deployment_environment text not null,
  order_id uuid not null,
  variant_id uuid not null,
  quantity integer not null,
  reservation_status text default 'reserved'::text not null,
  expires_at timestamp with time zone,
  released_at timestamp with time zone,
  deducted_at timestamp with time zone,
  created_at timestamp with time zone default now() not null
);

alter table public.checkout_payment_methods add constraint checkout_payment_methods_account_reference_check CHECK (((account_reference IS NULL) OR (length(account_reference) <= 120)));
alter table public.checkout_payment_methods add constraint checkout_payment_methods_account_title_check CHECK (((account_title IS NULL) OR (length(account_title) <= 120)));
alter table public.checkout_payment_methods add constraint checkout_payment_methods_bank_name_check CHECK (((bank_name IS NULL) OR (length(bank_name) <= 100)));
alter table public.checkout_payment_methods add constraint checkout_payment_methods_deployment_environment_check CHECK ((deployment_environment = ANY (ARRAY['production'::text, 'staging'::text])));
alter table public.checkout_payment_methods add constraint checkout_payment_methods_display_name_check CHECK (((length(btrim(display_name)) >= 2) AND (length(btrim(display_name)) <= 80)));
alter table public.checkout_payment_methods add constraint checkout_payment_methods_instructions_check CHECK (((instructions IS NULL) OR (length(instructions) <= 2000)));
alter table public.checkout_payment_methods add constraint checkout_payment_methods_method_code_check CHECK ((method_code = ANY (ARRAY['cod'::text, 'easypaisa'::text, 'bank_transfer'::text])));
alter table public.checkout_payment_methods add constraint checkout_payment_methods_provider_name_check CHECK (((provider_name IS NULL) OR (length(provider_name) <= 80)));
alter table public.checkout_payment_methods add constraint checkout_payment_methods_qr_storage_path_check CHECK (((qr_storage_path IS NULL) OR (length(qr_storage_path) <= 500)));
alter table public.checkout_payment_methods add constraint checkout_payment_methods_ready_when_active CHECK (((NOT is_active) OR ((method_code = 'cod'::text) OR ((account_title IS NOT NULL) AND (length(btrim(account_title)) >= 2) AND (account_reference IS NOT NULL) AND (length(btrim(account_reference)) >= 4) AND (qr_storage_path IS NOT NULL) AND (length(btrim(qr_storage_path)) >= 4)))));
alter table public.checkout_payment_methods add constraint checkout_payment_methods_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.checkout_payment_methods add constraint checkout_payment_methods_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.checkout_payment_methods add constraint checkout_payment_methods_pkey PRIMARY KEY (id);
alter table public.checkout_payment_methods add constraint checkout_payment_methods_environment_code_unique UNIQUE (deployment_environment, method_code);
alter table public.checkout_settings add constraint checkout_settings_cod_reservation_hours_check CHECK (((cod_reservation_hours >= 1) AND (cod_reservation_hours <= 168)));
alter table public.checkout_settings add constraint checkout_settings_deployment_environment_check CHECK ((deployment_environment = ANY (ARRAY['production'::text, 'staging'::text])));
alter table public.checkout_settings add constraint checkout_settings_qr_reservation_minutes_check CHECK (((qr_reservation_minutes >= 5) AND (qr_reservation_minutes <= 1440)));
alter table public.checkout_settings add constraint checkout_settings_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.checkout_settings add constraint checkout_settings_pkey PRIMARY KEY (deployment_environment);
alter table public.delivery_zones add constraint delivery_zones_city_name_check CHECK (((length(btrim(city_name)) >= 2) AND (length(btrim(city_name)) <= 100)));
alter table public.delivery_zones add constraint delivery_zones_deployment_environment_check CHECK ((deployment_environment = ANY (ARRAY['production'::text, 'staging'::text])));
alter table public.delivery_zones add constraint delivery_zones_free_shipping_min_minor_check CHECK (((free_shipping_min_minor IS NULL) OR (free_shipping_min_minor > 0)));
alter table public.delivery_zones add constraint delivery_zones_postal_prefix_check CHECK (((postal_prefix IS NULL) OR (((length(postal_prefix) >= 2) AND (length(postal_prefix) <= 12)) AND (postal_prefix !~ '[^A-Za-z0-9 -]'::text))));
alter table public.delivery_zones add constraint delivery_zones_priority_check CHECK (((priority >= '-1000'::integer) AND (priority <= 1000)));
alter table public.delivery_zones add constraint delivery_zones_province_name_check CHECK (((province_name IS NULL) OR (length(province_name) <= 100)));
alter table public.delivery_zones add constraint delivery_zones_shipping_fee_minor_check CHECK ((shipping_fee_minor >= 0));
alter table public.delivery_zones add constraint delivery_zones_zone_name_check CHECK (((length(btrim(zone_name)) >= 2) AND (length(btrim(zone_name)) <= 100)));
alter table public.delivery_zones add constraint delivery_zones_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.delivery_zones add constraint delivery_zones_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.delivery_zones add constraint delivery_zones_pkey PRIMARY KEY (id);
alter table public.gift_card_transactions add constraint gift_card_transactions_amount_delta_minor_check CHECK ((amount_delta_minor <> 0));
alter table public.gift_card_transactions add constraint gift_card_transactions_balance_after_minor_check CHECK ((balance_after_minor >= 0));
alter table public.gift_card_transactions add constraint gift_card_transactions_deployment_environment_check CHECK ((deployment_environment = ANY (ARRAY['staging'::text, 'production'::text])));
alter table public.gift_card_transactions add constraint gift_card_transactions_reason_check CHECK (((reason IS NULL) OR (length(reason) <= 500)));
alter table public.gift_card_transactions add constraint gift_card_transactions_transaction_type_check CHECK ((transaction_type = ANY (ARRAY['issued'::text, 'redeemed'::text, 'manual_adjustment'::text, 'refunded'::text])));
alter table public.gift_card_transactions add constraint gift_card_transactions_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.gift_card_transactions add constraint gift_card_transactions_gift_card_id_fkey FOREIGN KEY (gift_card_id) REFERENCES gift_cards(id) ON DELETE RESTRICT;
alter table public.gift_card_transactions add constraint gift_card_transactions_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT;
alter table public.gift_card_transactions add constraint gift_card_transactions_pkey PRIMARY KEY (id);
alter table public.gift_cards add constraint gift_cards_check CHECK (((balance_minor >= 0) AND (balance_minor <= initial_balance_minor)));
alter table public.gift_cards add constraint gift_cards_code_hash_check CHECK ((code_hash ~ '^[a-f0-9]{64}$'::text));
alter table public.gift_cards add constraint gift_cards_code_suffix_check CHECK ((code_suffix ~ '^[A-Z0-9]{4}$'::text));
alter table public.gift_cards add constraint gift_cards_deployment_environment_check CHECK ((deployment_environment = ANY (ARRAY['production'::text, 'staging'::text])));
alter table public.gift_cards add constraint gift_cards_expiry_after_start CHECK (((expires_at IS NULL) OR (expires_at > starts_at)));
alter table public.gift_cards add constraint gift_cards_initial_balance_minor_check CHECK ((initial_balance_minor > 0));
alter table public.gift_cards add constraint gift_cards_recipient_email_check CHECK (((recipient_email IS NULL) OR (length(recipient_email) <= 254)));
alter table public.gift_cards add constraint gift_cards_status_check CHECK ((status = ANY (ARRAY['active'::text, 'paused'::text, 'exhausted'::text, 'expired'::text])));
alter table public.gift_cards add constraint gift_cards_assigned_user_id_fkey FOREIGN KEY (assigned_user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.gift_cards add constraint gift_cards_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.gift_cards add constraint gift_cards_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.gift_cards add constraint gift_cards_pkey PRIMARY KEY (id);
alter table public.gift_cards add constraint gift_cards_environment_hash_unique UNIQUE (deployment_environment, code_hash);
alter table public.inventory_reservations add constraint inventory_reservations_deployment_environment_check CHECK ((deployment_environment = ANY (ARRAY['staging'::text, 'production'::text])));
alter table public.inventory_reservations add constraint inventory_reservations_quantity_check CHECK ((quantity > 0));
alter table public.inventory_reservations add constraint inventory_reservations_reservation_status_check CHECK ((reservation_status = ANY (ARRAY['reserved'::text, 'released'::text, 'deducted'::text])));
alter table public.inventory_reservations add constraint inventory_reservations_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT;
alter table public.inventory_reservations add constraint inventory_reservations_variant_id_fkey FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE RESTRICT;
alter table public.inventory_reservations add constraint inventory_reservations_pkey PRIMARY KEY (id);
alter table public.inventory_reservations add constraint inventory_reservations_order_variant_unique UNIQUE (order_id, variant_id);
alter table public.order_payments add constraint order_payments_amount_due_minor_check CHECK ((amount_due_minor >= 0));
alter table public.order_payments add constraint order_payments_amount_paid_minor_check CHECK ((amount_paid_minor >= 0));
alter table public.order_payments add constraint order_payments_customer_reference_check CHECK (((customer_reference IS NULL) OR (length(customer_reference) <= 120)));
alter table public.order_payments add constraint order_payments_deployment_environment_check CHECK ((deployment_environment = ANY (ARRAY['staging'::text, 'production'::text])));
alter table public.order_payments add constraint order_payments_method_code_check CHECK ((method_code = ANY (ARRAY['cod'::text, 'easypaisa'::text, 'bank_transfer'::text, 'gift_card'::text])));
alter table public.order_payments add constraint order_payments_payment_status_check CHECK ((payment_status = ANY (ARRAY['awaiting_proof'::text, 'proof_submitted'::text, 'verified'::text, 'rejected'::text, 'cod_due'::text, 'cod_collected'::text, 'gift_card_paid'::text, 'expired'::text])));
alter table public.order_payments add constraint order_payments_review_note_check CHECK (((review_note IS NULL) OR (length(review_note) <= 1000)));
alter table public.order_payments add constraint order_payments_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT;
alter table public.order_payments add constraint order_payments_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.order_payments add constraint order_payments_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.order_payments add constraint order_payments_pkey PRIMARY KEY (id);
alter table public.order_payments add constraint order_payments_one_per_order UNIQUE (order_id);
alter table public.payment_proofs add constraint payment_proofs_customer_reference_check CHECK (((customer_reference IS NULL) OR (length(customer_reference) <= 120)));
alter table public.payment_proofs add constraint payment_proofs_deployment_environment_check CHECK ((deployment_environment = ANY (ARRAY['staging'::text, 'production'::text])));
alter table public.payment_proofs add constraint payment_proofs_file_size_bytes_check CHECK (((file_size_bytes >= 1) AND (file_size_bytes <= 5242880)));
alter table public.payment_proofs add constraint payment_proofs_mime_type_check CHECK ((mime_type = ANY (ARRAY['image/jpeg'::text, 'image/png'::text, 'application/pdf'::text])));
alter table public.payment_proofs add constraint payment_proofs_proof_status_check CHECK ((proof_status = ANY (ARRAY['submitted'::text, 'verified'::text, 'rejected'::text])));
alter table public.payment_proofs add constraint payment_proofs_rejection_reason_check CHECK (((rejection_reason IS NULL) OR (length(rejection_reason) <= 1000)));
alter table public.payment_proofs add constraint payment_proofs_storage_path_check CHECK ((length(storage_path) <= 500));
alter table public.payment_proofs add constraint payment_proofs_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT;
alter table public.payment_proofs add constraint payment_proofs_order_payment_id_fkey FOREIGN KEY (order_payment_id) REFERENCES order_payments(id) ON DELETE RESTRICT;
alter table public.payment_proofs add constraint payment_proofs_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.payment_proofs add constraint payment_proofs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT;
alter table public.payment_proofs add constraint payment_proofs_pkey PRIMARY KEY (id);
alter table public.payment_proofs add constraint payment_proofs_one_per_order UNIQUE (order_id);
alter table public.payment_proofs add constraint payment_proofs_storage_path_key UNIQUE (storage_path);
alter table public.promotion_vouchers add constraint promotion_vouchers_code_check CHECK (((code = upper(btrim(code))) AND (code ~ '^[A-Z0-9][A-Z0-9_-]{2,31}$'::text)));
alter table public.promotion_vouchers add constraint promotion_vouchers_date_range CHECK (((ends_at IS NULL) OR (ends_at > starts_at)));
alter table public.promotion_vouchers add constraint promotion_vouchers_deployment_environment_check CHECK ((deployment_environment = ANY (ARRAY['production'::text, 'staging'::text])));
alter table public.promotion_vouchers add constraint promotion_vouchers_description_check CHECK (((description IS NULL) OR (length(description) <= 1000)));
alter table public.promotion_vouchers add constraint promotion_vouchers_event_name_check CHECK (((event_name IS NULL) OR (length(event_name) <= 120)));
alter table public.promotion_vouchers add constraint promotion_vouchers_event_name_required CHECK (((voucher_category <> 'event'::text) OR (NULLIF(btrim(event_name), ''::text) IS NOT NULL)));
alter table public.promotion_vouchers add constraint promotion_vouchers_fixed_amount_minor_check CHECK (((fixed_amount_minor IS NULL) OR (fixed_amount_minor > 0)));
alter table public.promotion_vouchers add constraint promotion_vouchers_max_discount_minor_check CHECK (((max_discount_minor IS NULL) OR (max_discount_minor > 0)));
alter table public.promotion_vouchers add constraint promotion_vouchers_min_subtotal_minor_check CHECK ((min_subtotal_minor >= 0));
alter table public.promotion_vouchers add constraint promotion_vouchers_per_customer_redemption_limit_check CHECK (((per_customer_redemption_limit >= 1) AND (per_customer_redemption_limit <= 100)));
alter table public.promotion_vouchers add constraint promotion_vouchers_percent_off_check CHECK (((percent_off IS NULL) OR (percent_off = ANY (ARRAY[5, 10, 15, 25, 30]))));
alter table public.promotion_vouchers add constraint promotion_vouchers_reward_shape CHECK ((((reward_type = 'percentage'::text) AND (percent_off IS NOT NULL) AND (fixed_amount_minor IS NULL)) OR ((reward_type = 'fixed_amount'::text) AND (percent_off IS NULL) AND (fixed_amount_minor IS NOT NULL)) OR ((reward_type = 'free_delivery'::text) AND (percent_off IS NULL) AND (fixed_amount_minor IS NULL))));
alter table public.promotion_vouchers add constraint promotion_vouchers_reward_type_check CHECK ((reward_type = ANY (ARRAY['percentage'::text, 'fixed_amount'::text, 'free_delivery'::text])));
alter table public.promotion_vouchers add constraint promotion_vouchers_title_check CHECK (((length(btrim(title)) >= 2) AND (length(btrim(title)) <= 120)));
alter table public.promotion_vouchers add constraint promotion_vouchers_total_redemption_limit_check CHECK (((total_redemption_limit IS NULL) OR (total_redemption_limit > 0)));
alter table public.promotion_vouchers add constraint promotion_vouchers_voucher_category_check CHECK ((voucher_category = ANY (ARRAY['next_purchase'::text, 'event'::text, 'gift'::text, 'other'::text])));
alter table public.promotion_vouchers add constraint promotion_vouchers_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.promotion_vouchers add constraint promotion_vouchers_updated_by_fkey FOREIGN KEY (updated_by) REFERENCES auth.users(id) ON DELETE SET NULL;
alter table public.promotion_vouchers add constraint promotion_vouchers_pkey PRIMARY KEY (id);
alter table public.promotion_vouchers add constraint promotion_vouchers_environment_code_unique UNIQUE (deployment_environment, code);
alter table public.voucher_redemptions add constraint voucher_redemptions_deployment_environment_check CHECK ((deployment_environment = ANY (ARRAY['production'::text, 'staging'::text])));
alter table public.voucher_redemptions add constraint voucher_redemptions_discount_minor_check CHECK ((discount_minor >= 0));
alter table public.voucher_redemptions add constraint voucher_redemptions_order_id_fkey FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE RESTRICT;
alter table public.voucher_redemptions add constraint voucher_redemptions_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT;
alter table public.voucher_redemptions add constraint voucher_redemptions_voucher_id_fkey FOREIGN KEY (voucher_id) REFERENCES promotion_vouchers(id) ON DELETE RESTRICT;
alter table public.voucher_redemptions add constraint voucher_redemptions_pkey PRIMARY KEY (id);
alter table public.voucher_redemptions add constraint voucher_redemptions_one_per_order UNIQUE (order_id);

create index if not exists checkout_payment_methods_environment_active_idx ON public.checkout_payment_methods USING btree (deployment_environment, is_active, sort_order)
create index if not exists delivery_zones_environment_active_city_idx ON public.delivery_zones USING btree (deployment_environment, lower(city_name), is_active, priority DESC)
create UNIQUE index if not exists delivery_zones_environment_match_unique ON public.delivery_zones USING btree (deployment_environment, lower(city_name), COALESCE(lower(province_name), ''::text), COALESCE(upper(postal_prefix), ''::text))
create index if not exists gift_card_transactions_card_created_idx ON public.gift_card_transactions USING btree (gift_card_id, created_at DESC)
create UNIQUE index if not exists gift_card_transactions_one_refund_per_order_idx ON public.gift_card_transactions USING btree (gift_card_id, order_id) WHERE ((transaction_type = 'refunded'::text) AND (order_id IS NOT NULL))
create index if not exists gift_cards_environment_user_idx ON public.gift_cards USING btree (deployment_environment, assigned_user_id, status)
create index if not exists inventory_reservations_expiry_idx ON public.inventory_reservations USING btree (deployment_environment, expires_at) WHERE ((reservation_status = 'reserved'::text) AND (expires_at IS NOT NULL))
create index if not exists order_payments_customer_created_idx ON public.order_payments USING btree (user_id, created_at DESC)
create index if not exists order_payments_environment_status_idx ON public.order_payments USING btree (deployment_environment, payment_status, created_at DESC)
create index if not exists payment_proofs_review_queue_idx ON public.payment_proofs USING btree (deployment_environment, proof_status, created_at DESC)
create index if not exists promotion_vouchers_environment_active_code_idx ON public.promotion_vouchers USING btree (deployment_environment, code, is_active)
create index if not exists voucher_redemptions_customer_usage_idx ON public.voucher_redemptions USING btree (deployment_environment, voucher_id, user_id)

insert into public.checkout_settings(deployment_environment) values('staging'),('production')
on conflict(deployment_environment) do nothing;
insert into public.checkout_payment_methods(deployment_environment,method_code,display_name,is_active,sort_order)
values
 ('staging','cod','Cash on Delivery',false,1),('staging','easypaisa','Easypaisa QR',false,2),('staging','bank_transfer','Bank Transfer QR',false,3),
 ('production','cod','Cash on Delivery',false,1),('production','easypaisa','Easypaisa QR',false,2),('production','bank_transfer','Bank Transfer QR',false,3)
on conflict(deployment_environment,method_code) do nothing;

alter table public.checkout_settings enable row level security;
alter table public.delivery_zones enable row level security;
alter table public.checkout_payment_methods enable row level security;
alter table public.promotion_vouchers enable row level security;
alter table public.voucher_redemptions enable row level security;
alter table public.gift_cards enable row level security;
alter table public.gift_card_transactions enable row level security;
alter table public.order_payments enable row level security;
alter table public.payment_proofs enable row level security;
alter table public.inventory_reservations enable row level security;
revoke all on table public.checkout_settings,public.delivery_zones,public.checkout_payment_methods,public.promotion_vouchers,
  public.voucher_redemptions,public.gift_cards,public.gift_card_transactions,public.order_payments,public.payment_proofs,public.inventory_reservations
  from public,anon,authenticated;
grant all on table public.checkout_settings,public.delivery_zones,public.checkout_payment_methods,public.promotion_vouchers,
  public.voucher_redemptions,public.gift_cards,public.gift_card_transactions,public.order_payments,public.payment_proofs,public.inventory_reservations
  to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('payment-proofs','payment-proofs',false,5242880,array['image/jpeg','image/png','application/pdf']),
       ('payment-qr','payment-qr',false,2097152,array['image/jpeg','image/png','image/webp'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

CREATE OR REPLACE FUNCTION private.can_customer_upload_payment_proof(p_order_id uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select exists (
    select 1
    from public.orders order_row
    join public.order_payments payment on payment.order_id = order_row.id
    where order_row.id = p_order_id
      and order_row.user_id = (select auth.uid())
      and order_row.deployment_environment = payment.deployment_environment
      and order_row.status not in ('cancelled', 'returned', 'delivered')
      and payment.method_code in ('easypaisa', 'bank_transfer')
      and payment.payment_status = 'awaiting_proof'
      and (order_row.reservation_expires_at is null or order_row.reservation_expires_at > pg_catalog.now())
  );
$function$
;

CREATE OR REPLACE FUNCTION private.checkout_calculate_quote(p_user_id uuid, p_environment text, p_address_id uuid, p_payment_method_code text, p_items jsonb, p_voucher_code text, p_gift_card_hash text, p_lock boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_settings public.checkout_settings%rowtype;
  v_address public.customer_addresses%rowtype;
  v_profile public.customer_profiles%rowtype;
  v_zone public.delivery_zones%rowtype;
  v_method public.checkout_payment_methods%rowtype;
  v_voucher public.promotion_vouchers%rowtype;
  v_gift_card public.gift_cards%rowtype;
  v_item jsonb;
  v_line jsonb;
  v_lines jsonb := '[]'::jsonb;
  v_variant_id uuid;
  v_quantity integer;
  v_variant record;
  v_subtotal bigint := 0;
  v_shipping bigint := 0;
  v_eligible_subtotal bigint := 0;
  v_discount bigint := 0;
  v_gift_card_applied bigint := 0;
  v_total bigint := 0;
  v_payment_code text;
  v_redemptions bigint := 0;
  v_customer_redemptions bigint := 0;
begin
  if p_user_id is null or p_environment not in ('staging', 'production') then
    raise exception 'A signed-in customer and valid deployment environment are required';
  end if;

  select * into v_settings from public.checkout_settings where deployment_environment = p_environment;
  if not found or not v_settings.checkout_enabled then raise exception 'Customer checkout is not enabled yet'; end if;

  select * into v_profile from public.customer_profiles where user_id = p_user_id;
  if not found or length(btrim(coalesce(v_profile.full_name, ''))) < 2 then
    raise exception 'Complete your customer profile before checkout';
  end if;

  select * into v_address from public.customer_addresses where id = p_address_id and user_id = p_user_id;
  if not found then raise exception 'Select one of your saved delivery addresses'; end if;
  if length(btrim(coalesce(v_address.phone, ''))) < 7 then raise exception 'The selected address needs a valid mobile/WhatsApp number'; end if;

  select * into v_zone from public.delivery_zones zone
  where zone.deployment_environment = p_environment
    and zone.is_active = true
    and pg_catalog.lower(zone.city_name) = pg_catalog.lower(v_address.city)
    and (zone.province_name is null or pg_catalog.lower(zone.province_name) = pg_catalog.lower(coalesce(v_address.province, '')))
    and (zone.postal_prefix is null or upper(coalesce(v_address.postal_code, '')) like upper(zone.postal_prefix) || '%')
  order by case when zone.postal_prefix is null then 1 else 0 end,
    case when zone.province_name is null then 1 else 0 end, zone.priority desc, zone.created_at desc
  limit 1;
  if not found then raise exception 'Naffeez does not currently have a delivery zone for this address'; end if;

  if p_items is null or pg_catalog.jsonb_typeof(p_items) <> 'array'
     or pg_catalog.jsonb_array_length(p_items) < 1 or pg_catalog.jsonb_array_length(p_items) > 20 then
    raise exception 'Your bag must contain between 1 and 20 product variants';
  end if;
  if exists (
    select 1 from pg_catalog.jsonb_array_elements(p_items) item
    group by item.value ->> 'variant_id' having count(*) > 1
  ) then raise exception 'The bag contains a duplicate product variant'; end if;

  if p_lock then
    perform level.variant_id from public.inventory_levels level
    where level.variant_id in (
      select (item.value ->> 'variant_id')::uuid from pg_catalog.jsonb_array_elements(p_items) item
    )
    order by level.variant_id for update;
  end if;

  for v_item in select value from pg_catalog.jsonb_array_elements(p_items)
  loop
    begin
      v_variant_id := (v_item ->> 'variant_id')::uuid;
      v_quantity := (v_item ->> 'quantity')::integer;
    exception when others then raise exception 'A bag item has an invalid variant or quantity';
    end;
    if v_quantity is null or v_quantity < 1 or v_quantity > 10 then
      raise exception 'Each product quantity must be between 1 and 10';
    end if;

    select variant.id, variant.product_id, variant.sku, variant.size_label, variant.color_name,
      variant.price_override_minor, variant.is_active, product.title, product.slug,
      product.base_price_minor, product.category_id, product.status,
      coalesce(level.quantity_available, 0) as available_quantity
    into v_variant
    from public.product_variants variant
    join public.products product on product.id = variant.product_id
      and product.deployment_environment = variant.deployment_environment
    left join public.inventory_levels level on level.variant_id = variant.id
    where variant.id = v_variant_id and variant.deployment_environment = p_environment
      and product.deployment_environment = p_environment and variant.is_active = true
      and product.status = 'published' and product.slug not like 'sample-%';
    if not found then raise exception 'A product in your bag is no longer available for purchase'; end if;
    if v_variant.available_quantity < v_quantity then
      raise exception 'Only % units remain for % (%). Update your bag and try again.',
        v_variant.available_quantity, v_variant.title, coalesce(v_variant.size_label, 'selected variant');
    end if;
    if v_variant.category_id is not null and not exists (
      select 1 from public.categories category where category.id = v_variant.category_id
        and category.deployment_environment = p_environment and category.is_active = true
    ) then raise exception 'A product category is no longer available'; end if;

    v_line := pg_catalog.jsonb_build_object(
      'product_id', v_variant.product_id, 'variant_id', v_variant.id, 'title', v_variant.title,
      'sku', v_variant.sku, 'size', v_variant.size_label, 'color', v_variant.color_name,
      'category_id', v_variant.category_id, 'quantity', v_quantity,
      'unit_price_minor', coalesce(v_variant.price_override_minor, v_variant.base_price_minor),
      'line_total_minor', coalesce(v_variant.price_override_minor, v_variant.base_price_minor) * v_quantity
    );
    v_lines := v_lines || pg_catalog.jsonb_build_array(v_line);
    v_subtotal := v_subtotal + (coalesce(v_variant.price_override_minor, v_variant.base_price_minor) * v_quantity);
  end loop;

  v_shipping := v_zone.shipping_fee_minor;
  if v_zone.free_shipping_min_minor is not null and v_subtotal >= v_zone.free_shipping_min_minor then v_shipping := 0; end if;

  if nullif(pg_catalog.upper(pg_catalog.btrim(coalesce(p_voucher_code, ''))), '') is not null then
    if p_lock then
      select * into v_voucher from public.promotion_vouchers voucher
      where voucher.deployment_environment = p_environment and voucher.code = pg_catalog.upper(pg_catalog.btrim(p_voucher_code))
      for update;
    else
      select * into v_voucher from public.promotion_vouchers voucher
      where voucher.deployment_environment = p_environment and voucher.code = pg_catalog.upper(pg_catalog.btrim(p_voucher_code));
    end if;
    if not found or not v_voucher.is_active or v_voucher.starts_at > pg_catalog.now()
      or (v_voucher.ends_at is not null and v_voucher.ends_at <= pg_catalog.now()) then
      raise exception 'That voucher is invalid, inactive or outside its validity period';
    end if;
    if v_subtotal < v_voucher.min_subtotal_minor then
      raise exception 'This voucher requires a minimum merchandise spend of PKR %', (v_voucher.min_subtotal_minor / 100.0);
    end if;
    select coalesce(pg_catalog.sum((line.value ->> 'line_total_minor')::bigint), 0) into v_eligible_subtotal
    from pg_catalog.jsonb_array_elements(v_lines) line
    where (pg_catalog.cardinality(v_voucher.allowed_product_ids) = 0
      or (line.value ->> 'product_id')::uuid = any(v_voucher.allowed_product_ids))
      and not ((line.value ->> 'product_id')::uuid = any(v_voucher.excluded_product_ids))
      and (pg_catalog.cardinality(v_voucher.allowed_category_ids) = 0
      or (line.value ->> 'category_id')::uuid = any(v_voucher.allowed_category_ids))
      and not ((line.value ->> 'category_id')::uuid = any(v_voucher.excluded_category_ids));
    if v_eligible_subtotal <= 0 then raise exception 'This voucher does not apply to the products in your bag'; end if;

    if v_voucher.first_order_only and exists (
      select 1 from public.orders order_row where order_row.user_id = p_user_id
        and order_row.deployment_environment = p_environment and order_row.status not in ('cancelled', 'returned')
    ) then raise exception 'This voucher is only available on a first purchase'; end if;

    select count(*) into v_redemptions from public.voucher_redemptions redemption
    where redemption.voucher_id = v_voucher.id and redemption.deployment_environment = p_environment;
    if v_voucher.total_redemption_limit is not null and v_redemptions >= v_voucher.total_redemption_limit then
      raise exception 'This voucher has reached its total redemption limit';
    end if;
    select count(*) into v_customer_redemptions from public.voucher_redemptions redemption
    where redemption.voucher_id = v_voucher.id and redemption.user_id = p_user_id
      and redemption.deployment_environment = p_environment;
    if v_customer_redemptions >= v_voucher.per_customer_redemption_limit then
      raise exception 'You have already used this voucher the maximum number of times';
    end if;

    if v_voucher.reward_type = 'percentage' then
      v_discount := pg_catalog.floor(v_eligible_subtotal * v_voucher.percent_off / 100.0)::bigint;
    elsif v_voucher.reward_type = 'fixed_amount' then
      v_discount := pg_catalog.least(v_eligible_subtotal, v_voucher.fixed_amount_minor);
    elsif v_voucher.reward_type = 'free_delivery' then
      v_discount := v_shipping;
    end if;
    if v_voucher.max_discount_minor is not null then v_discount := pg_catalog.least(v_discount, v_voucher.max_discount_minor); end if;
    v_discount := pg_catalog.least(v_discount, v_subtotal + v_shipping);
  end if;

  if p_gift_card_hash is not null and p_gift_card_hash <> '' then
    if p_lock then
      select * into v_gift_card from public.gift_cards card
      where card.deployment_environment = p_environment and card.code_hash = p_gift_card_hash
      for update;
    else
      select * into v_gift_card from public.gift_cards card
      where card.deployment_environment = p_environment and card.code_hash = p_gift_card_hash;
    end if;
    if not found or v_gift_card.status <> 'active' or v_gift_card.balance_minor <= 0
      or v_gift_card.starts_at > pg_catalog.now()
      or (v_gift_card.expires_at is not null and v_gift_card.expires_at <= pg_catalog.now())
      or (v_gift_card.assigned_user_id is not null and v_gift_card.assigned_user_id <> p_user_id) then
      raise exception 'This gift card is invalid, expired or unavailable to this account';
    end if;
    v_gift_card_applied := pg_catalog.least(v_gift_card.balance_minor, pg_catalog.greatest(0, v_subtotal + v_shipping - v_discount));
  end if;

  v_total := pg_catalog.greatest(0, v_subtotal + v_shipping - v_discount - v_gift_card_applied);
  v_payment_code := case when v_total = 0 then 'gift_card' else p_payment_method_code end;

  if v_total > 0 then
    select * into v_method from public.checkout_payment_methods method
    where method.deployment_environment = p_environment and method.method_code = p_payment_method_code and method.is_active = true;
    if not found then raise exception 'The selected payment method is not enabled'; end if;
    if p_payment_method_code = 'cod' and not v_zone.cod_enabled then raise exception 'Cash on Delivery is not available for this delivery zone'; end if;
    if p_payment_method_code <> 'cod' and not v_zone.prepaid_enabled then raise exception 'Prepaid QR payments are not available for this delivery zone'; end if;
  end if;

  return pg_catalog.jsonb_build_object(
    'lines', v_lines, 'delivery_zone_id', v_zone.id, 'delivery_zone_name', v_zone.zone_name,
    'subtotal_minor', v_subtotal, 'shipping_minor', v_shipping, 'discount_minor', v_discount,
    'gift_card_minor', v_gift_card_applied, 'total_minor', v_total,
    'voucher_id', case when v_voucher.id is null then null else v_voucher.id end,
    'voucher_code', case when v_voucher.id is null then null else v_voucher.code end,
    'voucher_title', case when v_voucher.id is null then null else v_voucher.title end,
    'gift_card_id', case when v_gift_card.id is null then null else v_gift_card.id end,
    'gift_card_suffix', case when v_gift_card.id is null then null else v_gift_card.code_suffix end,
    'payment_method_code', v_payment_code
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION private.release_order_stock(p_order_id uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_reservation record;
  v_card_transaction record;
  v_refund bigint;
  v_balance bigint;
begin
  for v_reservation in
    select reservation.id, reservation.variant_id, reservation.quantity
    from public.inventory_reservations reservation
    where reservation.order_id = p_order_id
      and reservation.reservation_status = 'reserved'
    order by reservation.variant_id
    for update
  loop
    update public.inventory_levels
    set quantity_reserved = pg_catalog.greatest(0, quantity_reserved - v_reservation.quantity),
        updated_at = pg_catalog.now()
    where variant_id = v_reservation.variant_id;

    update public.inventory_reservations
    set reservation_status = 'released', released_at = pg_catalog.now(), expires_at = null
    where id = v_reservation.id;
  end loop;

  -- A voucher is consumed only while its order is active. Releasing the order restores eligibility.
  if exists(select 1 from public.voucher_redemptions where order_id = p_order_id) then
    delete from public.voucher_redemptions where order_id = p_order_id;
    insert into public.order_events(order_id,event_type,note)
    values(p_order_id,'voucher_released','Voucher redemption was released because the order was cancelled or returned.');
  end if;

  -- Return any stored value consumed by this order. Unique index prevents a second refund.
  for v_card_transaction in
    select transaction_row.id, transaction_row.gift_card_id, transaction_row.amount_delta_minor
    from public.gift_card_transactions transaction_row
    where transaction_row.order_id = p_order_id
      and transaction_row.transaction_type = 'redeemed'
      and transaction_row.amount_delta_minor < 0
      and not exists (
        select 1 from public.gift_card_transactions refund_row
        where refund_row.order_id = p_order_id
          and refund_row.gift_card_id = transaction_row.gift_card_id
          and refund_row.transaction_type = 'refunded'
      )
    order by transaction_row.gift_card_id
    for update
  loop
    v_refund := -v_card_transaction.amount_delta_minor;
    update public.gift_cards
    set balance_minor = balance_minor + v_refund,
        status = case
          when expires_at is not null and expires_at <= pg_catalog.now() then 'expired'
          when status = 'exhausted' then 'active'
          else status
        end,
        updated_at = pg_catalog.now()
    where id = v_card_transaction.gift_card_id
    returning balance_minor into v_balance;

    insert into public.gift_card_transactions(
      deployment_environment,gift_card_id,order_id,transaction_type,
      amount_delta_minor,balance_after_minor,reason
    )
    select card.deployment_environment,card.id,p_order_id,'refunded',
      v_refund,v_balance,'Stored value restored after order cancellation or return.'
    from public.gift_cards card
    where card.id = v_card_transaction.gift_card_id;

    insert into public.order_events(order_id,event_type,note)
    values(p_order_id,'gift_card_refunded','Gift-card value was restored after the order was cancelled or returned.');
  end loop;
end;
$function$
;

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

CREATE OR REPLACE FUNCTION public.release_expired_checkout_reservations(p_environment text)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_order record;
  v_released integer := 0;
begin
  if p_environment not in ('staging','production') then raise exception 'Invalid deployment environment'; end if;
  for v_order in
    select order_row.id
    from public.orders order_row
    join public.order_payments payment on payment.order_id=order_row.id
    where order_row.deployment_environment=p_environment
      and order_row.stock_allocation_status='reserved'
      and order_row.reservation_expires_at is not null
      and order_row.reservation_expires_at<=pg_catalog.now()
      and order_row.status='new'
      and payment.payment_status in ('awaiting_proof','cod_due')
    order by order_row.reservation_expires_at,order_row.id
    for update of order_row skip locked
  loop
    perform private.release_order_stock(v_order.id);
    update public.orders
    set status='cancelled',stock_allocation_status='released',reservation_expires_at=null,
        status_updated_at=pg_catalog.now(),updated_at=pg_catalog.now()
    where id=v_order.id;
    update public.order_payments
    set payment_status='expired',updated_at=pg_catalog.now()
    where order_id=v_order.id and payment_status in ('awaiting_proof','cod_due');
    insert into public.order_events(order_id,event_type,from_status,to_status,note)
    values(v_order.id,'status_changed','new','cancelled','Checkout reservation expired before payment or order confirmation.'),
          (v_order.id,'reservation_expired',null,null,'Reserved stock was released after the payment/order hold expired.');
    v_released:=v_released+1;
  end loop;
  return v_released;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.checkout_create_order(p_user_id uuid, p_environment text, p_idempotency_key uuid, p_address_id uuid, p_payment_method_code text, p_items jsonb, p_voucher_code text DEFAULT NULL::text, p_gift_card_hash text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_existing public.orders%rowtype;
  v_quote jsonb;
  v_order_id uuid := pg_catalog.gen_random_uuid();
  v_order_number text;
  v_profile public.customer_profiles%rowtype;
  v_address public.customer_addresses%rowtype;
  v_email text;
  v_customer_id uuid;
  v_line jsonb;
  v_variant_id uuid;
  v_quantity integer;
  v_expiry timestamptz;
  v_settings public.checkout_settings%rowtype;
  v_payment_status text;
  v_payment_code text;
  v_gift_card_id uuid;
  v_gift_card_balance bigint;
begin
  if p_user_id is null or p_environment not in ('staging', 'production') or p_idempotency_key is null then
    raise exception 'A signed-in customer, environment and checkout submission key are required';
  end if;
  if not exists (select 1 from auth.users auth_user where auth_user.id = p_user_id) then raise exception 'Customer account not found'; end if;

  perform public.release_expired_checkout_reservations(p_environment);

  select * into v_existing from public.orders order_row
  where order_row.deployment_environment = p_environment and order_row.idempotency_key = p_idempotency_key;
  if found then
    if v_existing.user_id is distinct from p_user_id then raise exception 'Checkout submission key already belongs to another customer'; end if;
    return pg_catalog.jsonb_build_object(
      'order_id', v_existing.id, 'order_number', v_existing.order_number, 'total_minor', v_existing.total_minor,
      'status', v_existing.status, 'duplicate_submission', true
    );
  end if;

  v_quote := private.checkout_calculate_quote(
    p_user_id, p_environment, p_address_id, p_payment_method_code, p_items, p_voucher_code, p_gift_card_hash, true
  );

  select * into v_profile from public.customer_profiles where user_id = p_user_id;
  select * into v_address from public.customer_addresses where id = p_address_id and user_id = p_user_id;
  select email into v_email from auth.users where id = p_user_id;

  insert into public.customers (deployment_environment, linked_user_id, full_name, phone, email, created_by, updated_by)
  values (p_environment, p_user_id, v_profile.full_name, v_address.phone, v_email, p_user_id, p_user_id)
  on conflict (deployment_environment, phone_normalized) do update
    set linked_user_id = coalesce(public.customers.linked_user_id, excluded.linked_user_id),
        full_name = excluded.full_name, phone = excluded.phone, email = excluded.email,
        updated_by = excluded.updated_by, updated_at = pg_catalog.now()
    where public.customers.linked_user_id is null or public.customers.linked_user_id = p_user_id
  returning id into v_customer_id;
  if v_customer_id is null then raise exception 'This phone number is already linked to a different customer account. Contact Naffeez support.'; end if;

  v_order_number := (case when p_environment = 'staging' then 'NF-STG-' else 'NF-' end)
    || pg_catalog.upper(pg_catalog.substr(pg_catalog.replace(v_order_id::text, '-', ''), 1, 12));

  insert into public.orders (
    id, deployment_environment, order_number, idempotency_key, customer_id, user_id, source, status,
    customer_name_snapshot, customer_phone_snapshot, customer_email_snapshot,
    address_line1_snapshot, address_line2_snapshot, city_snapshot, province_snapshot,
    postal_code_snapshot, delivery_instructions_snapshot,
    subtotal_minor, shipping_minor, discount_minor, gift_card_minor, voucher_code_snapshot, total_minor,
    stock_allocation_status, stock_reserved_at, reservation_expires_at, created_by, updated_by
  ) values (
    v_order_id, p_environment, v_order_number, p_idempotency_key, v_customer_id, p_user_id, 'online', 'new',
    v_address.recipient_name, v_address.phone, v_email,
    v_address.address_line1, v_address.address_line2, v_address.city, v_address.province,
    v_address.postal_code, v_address.delivery_instructions,
    (v_quote ->> 'subtotal_minor')::bigint, (v_quote ->> 'shipping_minor')::bigint,
    (v_quote ->> 'discount_minor')::bigint, (v_quote ->> 'gift_card_minor')::bigint,
    nullif(v_quote ->> 'voucher_code', ''), (v_quote ->> 'total_minor')::bigint,
    'reserved', pg_catalog.now(), null, p_user_id, p_user_id
  );

  for v_line in select value from pg_catalog.jsonb_array_elements(v_quote -> 'lines')
  loop
    insert into public.order_items (
      order_id, line_number, product_id, variant_id, title_snapshot, sku_snapshot, size_snapshot, color_snapshot,
      quantity, unit_price_minor, line_total_minor
    ) values (
      v_order_id, (select count(*)::integer + 1 from public.order_items where order_id = v_order_id),
      (v_line ->> 'product_id')::uuid, (v_line ->> 'variant_id')::uuid,
      v_line ->> 'title', v_line ->> 'sku', v_line ->> 'size', v_line ->> 'color',
      (v_line ->> 'quantity')::integer, (v_line ->> 'unit_price_minor')::bigint, (v_line ->> 'line_total_minor')::bigint
    );
    v_variant_id := (v_line ->> 'variant_id')::uuid;
    v_quantity := (v_line ->> 'quantity')::integer;
    update public.inventory_levels
    set quantity_reserved = quantity_reserved + v_quantity, updated_at = pg_catalog.now()
    where variant_id = v_variant_id and quantity_available >= v_quantity;
    if not found then raise exception 'Stock changed during checkout. Please review your bag and try again.'; end if;
    insert into public.inventory_reservations (deployment_environment, order_id, variant_id, quantity, reservation_status)
    values (p_environment, v_order_id, v_variant_id, v_quantity, 'reserved');
  end loop;

  if nullif(v_quote ->> 'voucher_id', '') is not null then
    insert into public.voucher_redemptions (deployment_environment, voucher_id, user_id, order_id, discount_minor)
    values (p_environment, (v_quote ->> 'voucher_id')::uuid, p_user_id, v_order_id, (v_quote ->> 'discount_minor')::bigint);
    insert into public.order_events (order_id, event_type, note, actor_id)
    values (v_order_id, 'voucher_redeemed', 'Voucher ' || (v_quote ->> 'voucher_code') || ' applied.', p_user_id);
  end if;

  if nullif(v_quote ->> 'gift_card_id', '') is not null then
    v_gift_card_id := (v_quote ->> 'gift_card_id')::uuid;
    v_gift_card_balance := (v_quote ->> 'gift_card_minor')::bigint;
    update public.gift_cards
    set balance_minor = balance_minor - v_gift_card_balance,
        status = case when balance_minor - v_gift_card_balance = 0 then 'exhausted' else 'active' end,
        updated_at = pg_catalog.now(), updated_by = p_user_id
    where id = v_gift_card_id and deployment_environment = p_environment and balance_minor >= v_gift_card_balance;
    if not found then raise exception 'Gift card balance changed during checkout. Please retry.'; end if;
    insert into public.gift_card_transactions (
      deployment_environment, gift_card_id, order_id, transaction_type, amount_delta_minor, balance_after_minor, reason, actor_id
    ) select p_environment, card.id, v_order_id, 'redeemed', -v_gift_card_balance, card.balance_minor,
      'Gift card applied to online order ' || v_order_number, p_user_id
      from public.gift_cards card where card.id = v_gift_card_id;
    insert into public.order_events (order_id, event_type, note, actor_id)
    values (v_order_id, 'gift_card_redeemed', 'Gift card balance applied to the order.', p_user_id);
  end if;

  v_payment_code := v_quote ->> 'payment_method_code';
  if (v_quote ->> 'total_minor')::bigint = 0 then
    v_payment_status := 'gift_card_paid';
  elsif v_payment_code = 'cod' then
    v_payment_status := 'cod_due';
  else
    v_payment_status := 'awaiting_proof';
  end if;

  select * into v_settings from public.checkout_settings where deployment_environment = p_environment;
  if v_payment_status = 'cod_due' then
    v_expiry := pg_catalog.now() + pg_catalog.make_interval(hours => v_settings.cod_reservation_hours);
  elsif v_payment_status = 'awaiting_proof' then
    v_expiry := pg_catalog.now() + pg_catalog.make_interval(mins => v_settings.qr_reservation_minutes);
  else
    v_expiry := null;
  end if;
  update public.orders set reservation_expires_at = v_expiry where id = v_order_id;
  update public.inventory_reservations set expires_at = v_expiry where order_id = v_order_id and reservation_status = 'reserved';

  insert into public.order_payments (
    deployment_environment, order_id, user_id, method_code, payment_status, amount_due_minor, amount_paid_minor
  ) values (
    p_environment, v_order_id, p_user_id, v_payment_code, v_payment_status, (v_quote ->> 'total_minor')::bigint,
    case when v_payment_status = 'gift_card_paid' then (v_quote ->> 'total_minor')::bigint else 0 end
  );

  insert into public.order_events (order_id, event_type, from_status, to_status, note, actor_id)
  values (v_order_id, 'order_created', null, 'new', 'Online checkout order created; stock reserved atomically.', p_user_id);
  insert into public.order_events (order_id, event_type, note, actor_id)
  values (v_order_id, 'payment_method_selected', 'Payment method: ' || v_payment_code || '. Amount due: PKR ' || ((v_quote ->> 'total_minor')::bigint / 100.0)::text, p_user_id);

  insert into private.audit_events (actor_id, action, entity_type, entity_id, before_json, after_json)
  values (p_user_id, 'order.checkout_create', 'order', v_order_id, null,
    pg_catalog.jsonb_build_object(
      'deployment_environment', p_environment, 'order_number', v_order_number, 'payment_method', v_payment_code,
      'payment_status', v_payment_status, 'total_minor', (v_quote ->> 'total_minor')::bigint,
      'stock_allocation_status', 'reserved', 'voucher_code', v_quote ->> 'voucher_code',
      'gift_card_minor', (v_quote ->> 'gift_card_minor')::bigint
    )
  );

  return pg_catalog.jsonb_build_object(
    'order_id', v_order_id, 'order_number', v_order_number,
    'total_minor', (v_quote ->> 'total_minor')::bigint, 'payment_method_code', v_payment_code,
    'payment_status', v_payment_status, 'reservation_expires_at', v_expiry, 'duplicate_submission', false
  );
end;
$function$
;

CREATE OR REPLACE FUNCTION public.checkout_submit_payment_proof(p_user_id uuid, p_environment text, p_order_id uuid, p_storage_path text, p_mime_type text, p_file_size_bytes integer, p_customer_reference text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_payment public.order_payments%rowtype;
  v_proof_id uuid := pg_catalog.gen_random_uuid();
begin
  if p_user_id is null or p_environment not in ('staging', 'production')
    or p_mime_type not in ('image/jpeg', 'image/png', 'application/pdf')
    or p_file_size_bytes not between 1 and 5242880
    or (p_customer_reference is not null and length(p_customer_reference) > 120)
    or p_storage_path not like p_user_id::text || '/' || p_order_id::text || '/%' then
    raise exception 'Invalid payment proof details';
  end if;

  select payment.* into v_payment
  from public.order_payments payment
  join public.orders order_row on order_row.id = payment.order_id
  where payment.order_id = p_order_id and payment.deployment_environment = p_environment
    and payment.user_id = p_user_id and payment.method_code in ('easypaisa', 'bank_transfer')
    and payment.payment_status = 'awaiting_proof' and order_row.user_id = p_user_id
    and order_row.status = 'new'
    and (order_row.reservation_expires_at is null or order_row.reservation_expires_at > pg_catalog.now())
  for update of payment;
  if not found then raise exception 'This order is not accepting a payment receipt'; end if;

  insert into public.payment_proofs (
    id, deployment_environment, order_payment_id, order_id, user_id, storage_path, mime_type,
    file_size_bytes, customer_reference, proof_status
  ) values (
    v_proof_id, p_environment, v_payment.id, p_order_id, p_user_id, p_storage_path, p_mime_type,
    p_file_size_bytes, nullif(pg_catalog.btrim(coalesce(p_customer_reference, '')), ''), 'submitted'
  );
  update public.order_payments set payment_status = 'proof_submitted',
    customer_reference = nullif(pg_catalog.btrim(coalesce(p_customer_reference, '')), ''),
    updated_at = pg_catalog.now() where id = v_payment.id;
  update public.orders set reservation_expires_at = null where id = p_order_id;
  update public.inventory_reservations set expires_at = null
  where order_id = p_order_id and reservation_status = 'reserved';
  insert into public.order_events (order_id, event_type, note, actor_id)
  values (p_order_id, 'payment_proof_submitted', 'Customer submitted a payment receipt for review.', p_user_id);
  return v_proof_id;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_review_checkout_payment(p_actor_id uuid, p_environment text, p_payment_id uuid, p_decision text, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_role text;
  v_payment public.order_payments%rowtype;
  v_order public.orders%rowtype;
  v_proof public.payment_proofs%rowtype;
begin
  if p_environment not in ('staging', 'production') or p_decision not in ('verified', 'rejected', 'cod_collected') or p_actor_id is null then
    raise exception 'Invalid payment review request';
  end if;
  if p_reason is not null and length(p_reason) > 1000 then raise exception 'Review note is too long'; end if;
  select membership.role into v_role from private.admin_memberships membership
  where membership.user_id = p_actor_id and membership.is_active = true;
  if v_role is null or v_role not in ('super_admin', 'admin') then raise exception 'Payment review permission is required'; end if;

  select * into v_payment from public.order_payments payment
  where payment.id = p_payment_id and payment.deployment_environment = p_environment for update;
  if not found then raise exception 'Payment record not found'; end if;
  select * into v_order from public.orders order_row
  where order_row.id = v_payment.order_id and order_row.deployment_environment = p_environment for update;
  if not found then raise exception 'Order not found'; end if;

  if p_decision = 'cod_collected' then
    if v_payment.method_code <> 'cod' or v_payment.payment_status <> 'cod_due' then raise exception 'Only a due COD payment can be marked collected'; end if;
    update public.order_payments set payment_status = 'cod_collected', amount_paid_minor = amount_due_minor,
      reviewed_by = p_actor_id, reviewed_at = pg_catalog.now(), review_note = nullif(pg_catalog.btrim(coalesce(p_reason, '')), ''),
      updated_at = pg_catalog.now() where id = p_payment_id;
    insert into public.order_events (order_id, event_type, note, actor_id)
    values (v_order.id, 'cod_collected', 'Cash on Delivery payment marked collected.', p_actor_id);
  elsif p_decision = 'verified' then
    if v_payment.method_code not in ('easypaisa', 'bank_transfer') or v_payment.payment_status <> 'proof_submitted' then
      raise exception 'Only a submitted QR/bank receipt can be verified';
    end if;
    select * into v_proof from public.payment_proofs proof
    where proof.order_payment_id = p_payment_id and proof.proof_status = 'submitted' for update;
    if not found then raise exception 'Submitted receipt not found'; end if;
    update public.payment_proofs set proof_status = 'verified', reviewed_by = p_actor_id, reviewed_at = pg_catalog.now()
    where id = v_proof.id;
    update public.order_payments set payment_status = 'verified', amount_paid_minor = amount_due_minor,
      reviewed_by = p_actor_id, reviewed_at = pg_catalog.now(), review_note = nullif(pg_catalog.btrim(coalesce(p_reason, '')), ''),
      updated_at = pg_catalog.now() where id = p_payment_id;
    if v_order.status = 'new' then
      update public.orders set status = 'confirmed', status_updated_at = pg_catalog.now(), updated_at = pg_catalog.now(), updated_by = p_actor_id
      where id = v_order.id;
      insert into public.order_events (order_id, event_type, from_status, to_status, note, actor_id)
      values (v_order.id, 'status_changed', 'new', 'confirmed', 'Payment verified; order confirmed.', p_actor_id);
    end if;
    update public.orders set reservation_expires_at = null where id = v_order.id;
    update public.inventory_reservations set expires_at = null where order_id = v_order.id and reservation_status = 'reserved';
    insert into public.order_events (order_id, event_type, note, actor_id)
    values (v_order.id, 'payment_verified', 'Payment receipt verified by an administrator.', p_actor_id);
  else
    if v_payment.method_code not in ('easypaisa', 'bank_transfer') or v_payment.payment_status <> 'proof_submitted'
      or length(btrim(coalesce(p_reason, ''))) < 3 then
      raise exception 'A submitted QR/bank receipt and a rejection reason are required';
    end if;
    select * into v_proof from public.payment_proofs proof
    where proof.order_payment_id = p_payment_id and proof.proof_status = 'submitted' for update;
    if not found then raise exception 'Submitted receipt not found'; end if;
    update public.payment_proofs set proof_status = 'rejected', rejection_reason = btrim(p_reason),
      reviewed_by = p_actor_id, reviewed_at = pg_catalog.now() where id = v_proof.id;
    update public.order_payments set payment_status = 'rejected', reviewed_by = p_actor_id,
      reviewed_at = pg_catalog.now(), review_note = btrim(p_reason), updated_at = pg_catalog.now() where id = p_payment_id;
    perform private.release_order_stock(v_order.id);
    update public.orders set status = 'cancelled', stock_allocation_status = 'released',
      reservation_expires_at = null, status_updated_at = pg_catalog.now(), updated_at = pg_catalog.now(), updated_by = p_actor_id
    where id = v_order.id and status = 'new';
    insert into public.order_events (order_id, event_type, from_status, to_status, note, actor_id)
    values (v_order.id, 'status_changed', v_order.status, 'cancelled', 'Payment receipt rejected: ' || btrim(p_reason), p_actor_id);
    insert into public.order_events (order_id, event_type, note, actor_id)
    values (v_order.id, 'payment_rejected', 'Payment receipt rejected. Reserved stock released.', p_actor_id);
  end if;

  insert into private.audit_events (actor_id, action, entity_type, entity_id, before_json, after_json)
  values (
    p_actor_id, 'payment.review.' || p_decision, 'order_payment', p_payment_id,
    pg_catalog.jsonb_build_object('payment_status', v_payment.payment_status, 'order_status', v_order.status),
    pg_catalog.jsonb_build_object('decision', p_decision, 'reason', p_reason, 'deployment_environment', p_environment)
  );
  return pg_catalog.jsonb_build_object('payment_id', p_payment_id, 'order_id', v_order.id, 'decision', p_decision);
end;
$function$
;

CREATE OR REPLACE FUNCTION public.admin_transition_manual_order(p_actor_id uuid, p_environment text, p_order_id uuid, p_target_status text, p_note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_role text;
  v_order public.orders%rowtype;
  v_previous_status text;
  v_allowed boolean := false;
  v_reservation record;
begin
  if p_environment is null or p_environment not in ('production','staging') then raise exception 'Invalid deployment environment'; end if;
  if p_actor_id is null or p_order_id is null then raise exception 'An authenticated admin actor and order are required'; end if;
  if p_target_status not in ('confirmed','processing','packed','ready_for_dispatch','dispatched','delivered','cancelled','returned') then
    raise exception 'Invalid target order status';
  end if;
  select membership.role into v_role from private.admin_memberships membership
  where membership.user_id=p_actor_id and membership.is_active=true;
  if v_role is null or v_role not in ('super_admin','admin','fulfillment') then raise exception 'Order fulfilment permission is required'; end if;

  select * into v_order from public.orders order_row
  where order_row.id=p_order_id and order_row.deployment_environment=p_environment
  for update;
  if not found then raise exception 'Order not found in this deployment environment'; end if;
  v_previous_status:=v_order.status;
  v_allowed:=case v_previous_status
    when 'new' then p_target_status in ('confirmed','cancelled')
    when 'confirmed' then p_target_status in ('processing','cancelled')
    when 'processing' then p_target_status in ('packed','cancelled')
    when 'packed' then p_target_status='ready_for_dispatch'
    when 'ready_for_dispatch' then p_target_status='dispatched'
    when 'dispatched' then p_target_status in ('delivered','returned')
    when 'delivered' then p_target_status='returned'
    else false end;
  if not v_allowed then raise exception 'The requested order status transition is not allowed'; end if;
  if v_role='fulfillment' and not (
    (v_order.status='processing' and p_target_status='packed')
    or (v_order.status='packed' and p_target_status='ready_for_dispatch')
    or (v_order.status='ready_for_dispatch' and p_target_status='dispatched')
    or (v_order.status='dispatched' and p_target_status='delivered')
  ) then raise exception 'Fulfilment staff cannot perform this order transition'; end if;

  if p_target_status='confirmed' then
    update public.orders set reservation_expires_at=null where id=p_order_id;
    update public.inventory_reservations set expires_at=null where order_id=p_order_id and reservation_status='reserved';
  elsif p_target_status in ('cancelled','returned') then
    perform private.release_order_stock(p_order_id);
    if v_order.stock_allocation_status='reserved' then
      update public.orders set stock_allocation_status='released',reservation_expires_at=null where id=p_order_id;
    end if;
    if p_target_status='cancelled' then
      update public.order_payments set payment_status='expired',updated_at=pg_catalog.now()
      where order_id=p_order_id and payment_status in ('awaiting_proof','cod_due');
    end if;
  elsif p_target_status='dispatched' and v_order.stock_allocation_status='reserved' then
    for v_reservation in
      select reservation.id,reservation.variant_id,reservation.quantity
      from public.inventory_reservations reservation
      where reservation.order_id=p_order_id and reservation.reservation_status='reserved'
      order by reservation.variant_id for update
    loop
      update public.inventory_levels
      set quantity_on_hand=quantity_on_hand-v_reservation.quantity,
          quantity_reserved=pg_catalog.greatest(0,quantity_reserved-v_reservation.quantity),
          updated_at=pg_catalog.now()
      where variant_id=v_reservation.variant_id and quantity_on_hand>=v_reservation.quantity
        and quantity_reserved>=v_reservation.quantity;
      if not found then raise exception 'Reserved inventory changed; dispatch cannot be completed'; end if;
      insert into public.inventory_movements(variant_id,movement_type,quantity_delta,reason,reference_type,reference_id,actor_id)
      values(v_reservation.variant_id,'order_fulfilment',-v_reservation.quantity,
        'Stock deducted when order was dispatched','order',p_order_id,p_actor_id);
      update public.inventory_reservations
      set reservation_status='deducted',deducted_at=pg_catalog.now(),expires_at=null
      where id=v_reservation.id;
    end loop;
    update public.orders set stock_allocation_status='deducted',reservation_expires_at=null where id=p_order_id;
  end if;

  update public.orders set status=p_target_status,updated_by=p_actor_id,
    updated_at=pg_catalog.now(),status_updated_at=pg_catalog.now()
  where id=p_order_id and deployment_environment=p_environment returning * into v_order;

  insert into public.order_events(order_id,event_type,from_status,to_status,note,actor_id)
  values(p_order_id,'status_changed',v_previous_status,p_target_status,nullif(pg_catalog.btrim(coalesce(p_note,'')),''),p_actor_id);
  insert into private.audit_events(actor_id,action,entity_type,entity_id,before_json,after_json)
  values(p_actor_id,'order.status_change','order',p_order_id,
    pg_catalog.jsonb_build_object('status',v_previous_status),
    pg_catalog.jsonb_build_object('status',p_target_status,'stock_allocation_status',v_order.stock_allocation_status,'deployment_environment',p_environment));
  return pg_catalog.jsonb_build_object('id',v_order.id,'order_number',v_order.order_number,'status',v_order.status,'status_updated_at',v_order.status_updated_at);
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

create policy "Customers read their own checkout payment proof" on storage.objects FOR SELECT to authenticated using (((bucket_id = 'payment-proofs'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
create policy "Customers upload their own checkout payment proof" on storage.objects FOR INSERT to authenticated with check (((bucket_id = 'payment-proofs'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text) AND private.can_customer_upload_payment_proof(((storage.foldername(name))[2])::uuid)));


revoke all on function public.checkout_preview_quote(uuid,text,uuid,text,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.checkout_preview_quote(uuid,text,uuid,text,jsonb,text,text) to service_role;
revoke all on function public.release_expired_checkout_reservations(text) from public,anon,authenticated;
grant execute on function public.release_expired_checkout_reservations(text) to service_role;
revoke all on function public.checkout_create_order(uuid,text,uuid,uuid,text,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.checkout_create_order(uuid,text,uuid,uuid,text,jsonb,text,text) to service_role;
revoke all on function public.checkout_submit_payment_proof(uuid,text,uuid,text,text,integer,text) from public,anon,authenticated;
grant execute on function public.checkout_submit_payment_proof(uuid,text,uuid,text,text,integer,text) to service_role;
revoke all on function public.admin_review_checkout_payment(uuid,text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.admin_review_checkout_payment(uuid,text,uuid,text,text) to service_role;
revoke all on function public.admin_transition_manual_order(uuid,text,uuid,text,text) from public,anon,authenticated;
grant execute on function public.admin_transition_manual_order(uuid,text,uuid,text,text) to service_role;
revoke all on function public.admin_issue_gift_card(uuid,text,text,text,bigint,text,timestamptz) from public,anon,authenticated;
grant execute on function public.admin_issue_gift_card(uuid,text,text,text,bigint,text,timestamptz) to service_role;
revoke all on function private.checkout_calculate_quote(uuid,text,uuid,text,jsonb,text,text,boolean) from public,anon,authenticated;
revoke all on function private.release_order_stock(uuid) from public,anon,authenticated;
revoke all on function private.can_customer_upload_payment_proof(uuid) from public,anon;
grant usage on schema private to authenticated,service_role;
grant execute on function private.can_customer_upload_payment_proof(uuid) to authenticated;


comment on table public.inventory_reservations is 'Atomic per-order stock holds; QR/COD holds expire on configured windows, proof submission pauses expiry, dispatch consumes stock, cancellation/rejection/expiry releases it.';
comment on table public.promotion_vouchers is 'Admin-managed voucher campaigns. One voucher per order may combine with one stored-value gift card.';
comment on table public.gift_cards is 'Stored-value gift cards. Only a SHA-256 code hash is stored; balances are audited through gift_card_transactions.';
comment on table public.order_payments is 'Payment status and amount due per order; QR/bank receipts are manually reviewed, COD collection recorded by staff.';
comment on table public.payment_proofs is 'Private customer-uploaded QR/bank transfer receipt metadata; binary files live in private payment-proofs Storage.';

create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;
select cron.schedule('naffeez-release-expired-checkout-holds','* * * * *',
  $$select public.release_expired_checkout_reservations('staging'); select public.release_expired_checkout_reservations('production');$$);
