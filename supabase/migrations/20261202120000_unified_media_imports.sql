alter table public.product_media
  add column if not exists media_type text not null default 'image',
  add column if not exists poster_storage_path text,
  add column if not exists source_provider text not null default 'upload';

alter table public.product_media
  drop constraint if exists product_media_media_type_check,
  add constraint product_media_media_type_check
    check (media_type in ('image', 'video'));

alter table public.product_media
  drop constraint if exists product_media_source_provider_check,
  add constraint product_media_source_provider_check
    check (source_provider in ('upload', 'google_drive', 'pixabay', 'pexels', 'external'));

-- Storefront campaign media is public by design. Product gallery objects remain in
-- the existing private product-media bucket and continue to use signed URLs.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-media',
  'product-media',
  false,
  26214400,
  array['image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm']::text[]
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'storefront-media',
  'storefront-media',
  true,
  26214400,
  array['image/jpeg','image/png','image/webp','image/avif','video/mp4','video/webm']::text[]
)
on conflict (id) do update
set public = true,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

comment on column public.product_media.media_type is
  'Verified file type for gallery media. Image and browser-playable MP4/WebM video are supported.';
comment on column public.product_media.poster_storage_path is
  'Optional image object path used as the poster for a product gallery video.';
comment on column public.product_media.source_provider is
  'Where the admin imported the media from; original external URLs are not hotlinked.';
