# Naffeez Unified Media Import and Playback

## Supported sources

Naffeez admins can add image and video media to product galleries and supported homepage media fields using:

- Device uploads.
- Individual public Google Drive file-sharing links. The Google Drive permission must be **Anyone with the link**.
- Direct public HTTPS image/video file URLs from Pixabay, Pexels, or another public host.
- Public Pixabay/Pexels photo or video detail pages when their HTML metadata exposes a direct downloadable asset.

The importer copies the original media bytes into Naffeez Supabase Storage. Product gallery assets stay in the private `product-media` bucket and are served through signed URLs. Homepage/hero campaign assets are copied to the public `storefront-media` bucket because they are intended to be publicly displayed.

Imported media is not hotlinked to third-party pages after the import succeeds.

## Accepted media types and limits

| Type | Formats | Per-file limit |
| --- | --- | ---: |
| Images | JPEG, PNG, WebP, AVIF | 8 MB |
| Videos | MP4, WebM | 25 MB |

Product gallery batches accept up to 10 files and 40 MB total. The upload checks the file signature; a misleading file extension or Content-Type does not make an unsupported file acceptable.

## Link limitations

- Google Drive folder links are not supported. Add individual file-sharing links, one per line.
- Pixabay/Pexels page extraction is best-effort: a public page must expose a direct downloadable media file. Provider page layout, access controls, or region restrictions can prevent extraction. Direct file URLs are the most reliable option.
- A webpage URL is not a video stream. The importer resolves supported provider pages and copies the resulting media file into Naffeez storage.
- Only HTTPS URLs on public hosts are accepted. Redirects are revalidated to prevent private/local network access.
- Videos must be MP4 or WebM. MOV, AVI, HLS playlists, and other video formats are not accepted by this implementation.
- Admins must have the rights/permission to reuse any media they import. Public visibility or a shareable link does not grant a content licence.

## Deployment checklist

1. Review and merge this feature branch into the Phase 4.2E Staging branch only after CI passes.
2. Apply `supabase/migrations/20261202120000_unified_media_imports.sql` to the Naffeez Staging Supabase project (applied on 2026-12-02; verify the migration ledger and bucket settings before deploying).
3. Confirm the private product-media bucket accepts the new image/video MIME types and the public storefront-media bucket exists.
4. Deploy the Staging branch and test one public Drive image, one Drive MP4/WebM video, a direct public URL, a Pixabay/Pexels page URL, and playback on the product page and homepage.
5. Verify that Drive folders, unsupported formats, oversized files, and non-public/private host URLs are rejected.
6. Do not enable or deploy this feature to Production until the Staging tests pass and the Production rollout is separately approved.

No Supabase migration or Render deployment is performed by creating this branch or pull request.
