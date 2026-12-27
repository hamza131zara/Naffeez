-- Phase 4.2D hardening: replace the legacy 4.2C total check with voucher/gift-card arithmetic.
alter table public.orders drop constraint if exists orders_check;
alter table public.orders drop constraint if exists orders_total_minor_check;
alter table public.orders add constraint orders_total_minor_check check (
  subtotal_minor >= 0 and shipping_minor >= 0 and discount_minor >= 0 and gift_card_minor >= 0
  and total_minor = greatest(0,subtotal_minor+shipping_minor-discount_minor-gift_card_minor)
);
