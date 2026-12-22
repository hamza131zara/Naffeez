alter table public.product_media
drop constraint if exists product_media_storage_path_key;

alter table public.product_media
add constraint product_media_product_storage_path_key unique (product_id, storage_path);
