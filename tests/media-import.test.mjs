import test from "node:test";
import assert from "node:assert/strict";
import {
  detectMediaFile,
  googleDriveConfirmationUrl,
  googleDriveDownloadUrl,
  isProviderPage,
  mediaDownloadFailureMessage,
  respondToPinnedLookup,
  resolveProviderPageMediaUrl,
  validateUploadedMediaFile
} from "../src/lib/media/import.ts";


test("returns the Node dns.lookup all-address callback shape for pinned IPv4 hosts", () => {
  let result;
  let callbackFamily;
  respondToPinnedLookup("8.8.8.8", true, (error, addresses, family) => {
    assert.equal(error, null);
    result = addresses;
    callbackFamily = family;
  });
  assert.deepEqual(result, [{ address: "8.8.8.8", family: 4 }]);
  assert.equal(callbackFamily, undefined);
});

test("returns the standard Node dns.lookup callback shape when all is not requested", () => {
  let result;
  let family;
  respondToPinnedLookup("8.8.8.8", false, (error, address, addressFamily) => {
    assert.equal(error, null);
    result = address;
    family = addressFamily;
  });
  assert.equal(result, "8.8.8.8");
  assert.equal(family, 4);
});

test("treats Pixabay download endpoints as direct media URLs, not provider pages", () => {
  assert.equal(
    isProviderPage(new URL("https://pixabay.com/images/download/u_p7mp6qzbbr-man-10597228_1920.jpg")),
    null
  );
  assert.equal(
    isProviderPage(new URL("https://pixabay.com/videos/download/example-12345.mp4")),
    null
  );
});

test("continues to recognize Pixabay photo pages as provider pages", () => {
  assert.equal(isProviderPage(new URL("https://pixabay.com/photos/example-12345/")), "pixabay");
});

test("explains when Pixabay download endpoints refuse server-side downloads", () => {
  const message = mediaDownloadFailureMessage(
    "pixabay.com",
    "/images/download/u_p7mp6qzbbr-man-10597228_1920.jpg",
    403
  );
  assert.ok(message.includes("cdn.pixabay.com"));
  assert.ok(message.includes("upload it from your device"));
  assert.match(message, /cannot bypass Pixabay/);
});

test("gives Google Drive-specific sharing guidance for denied downloads", () => {
  const message = mediaDownloadFailureMessage("drive.google.com", "/uc", 403);
  assert.match(message, /Anyone with the link/);
  assert.match(message, /Viewer/);
});

test("does not label other provider 403 responses as Pixabay download failures", () => {
  const message = mediaDownloadFailureMessage("images.pexels.com", "/photo.jpg", 403);
  assert.match(message, /HTTP 403/);
  assert.doesNotMatch(message, /cannot bypass Pixabay/);
});

test("validates a device-uploaded JPEG by file signature and expected media type", async () => {
  const file = new File([Buffer.from([0xff, 0xd8, 0xff, 0x00])], "hero.jpg", { type: "image/jpeg" });
  const media = await validateUploadedMediaFile(file, "image");
  assert.equal(media.mediaType, "image");
  assert.equal(media.mimeType, "image/jpeg");
  assert.equal(media.sourceProvider, "upload");
});

test("rejects a device-uploaded file whose bytes do not match a supported media signature", async () => {
  const file = new File([Buffer.from("<html>not an image</html>")], "hero.jpg", { type: "image/jpeg" });
  await assert.rejects(() => validateUploadedMediaFile(file, "image"), /not a supported/);
});

test("rejects a video file selected in an image field", async () => {
  const file = new File([Buffer.from("0000ftypisom0000")], "hero.mp4", { type: "video/mp4" });
  await assert.rejects(() => validateUploadedMediaFile(file, "image"), /does not match the image field/);
});

test("recognizes the supported image signatures", () => {
  assert.equal(detectMediaFile(Buffer.from([0xff, 0xd8, 0xff, 0x00]))?.mimeType, "image/jpeg");
  assert.equal(detectMediaFile(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))?.mimeType, "image/png");
  assert.equal(detectMediaFile(Buffer.from("RIFF0000WEBP"))?.mimeType, "image/webp");
  assert.equal(detectMediaFile(Buffer.from("0000ftypavif0000"))?.mimeType, "image/avif");
});

test("recognizes MP4 and WebM signatures", () => {
  assert.equal(detectMediaFile(Buffer.from("0000ftypisom0000"))?.mimeType, "video/mp4");
  assert.equal(detectMediaFile(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x00]))?.mimeType, "video/webm");
});

test("rejects unsupported file signatures", () => {
  assert.equal(detectMediaFile(Buffer.from("<html>not media</html>")), null);
});

test("converts a public Google Drive file link into a direct download URL", () => {
  assert.equal(
    googleDriveDownloadUrl("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view?usp=sharing")?.toString(),
    "https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMnOpQrStUv"
  );
});


test("supports Google Drive open and direct-download share URL variants", () => {
  assert.equal(
    googleDriveDownloadUrl("https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQrStUv")?.searchParams.get("id"),
    "1AbCdEfGhIjKlMnOpQrStUv"
  );
  assert.equal(
    googleDriveDownloadUrl("https://drive.google.com/uc?id=1AbCdEfGhIjKlMnOpQrStUv&resourcekey=0-abc123")?.searchParams.get("resourcekey"),
    "0-abc123"
  );
});

test("resolves Google Drive large-file confirmation forms", () => {
  const html = '<form id="download-form" action="https://drive.usercontent.google.com/download" method="get">'
    + '<input type="hidden" name="id" value="1AbCdEfGhIjKlMnOpQrStUv">'
    + '<input type="hidden" name="export" value="download">'
    + '<input type="hidden" name="confirm" value="t">'
    + '</form>';
  const confirmation = googleDriveConfirmationUrl(
    html,
    "https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMnOpQrStUv"
  );
  assert.equal(confirmation?.hostname, "drive.usercontent.google.com");
  assert.equal(confirmation?.searchParams.get("id"), "1AbCdEfGhIjKlMnOpQrStUv");
  assert.equal(confirmation?.searchParams.get("confirm"), "t");
});

test("does not follow Google Drive confirmation forms to untrusted hosts", () => {
  const html = '<form id="download-form" action="https://example.com/download">'
    + '<input type="hidden" name="confirm" value="t"></form>';
  assert.equal(
    googleDriveConfirmationUrl(html, "https://drive.google.com/uc?id=1AbCdEfGhIjKlMnOpQrStUv"),
    null
  );
});

test("does not treat a Google Drive folder as a media file", () => {
  assert.equal(googleDriveDownloadUrl("https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUv"), null);
});

test("preserves the Google Drive resource key for restricted shared files", () => {
  const target = googleDriveDownloadUrl("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view?resourcekey=0-abc123");
  assert.equal(target?.searchParams.get("resourcekey"), "0-abc123");
});

test("does not mistake a provider video page for an image asset", () => {
  const html = '<meta property="og:video" content="https://videos.pexels.com/video-files/12345/12345-hd_1920_1080_30fps.mp4">';
  assert.equal(resolveProviderPageMediaUrl("https://www.pexels.com/video/example-12345/", html, "image"), null);
});

test("resolves public Pexels video pages to direct MP4 assets when metadata provides one", () => {
  const html = '<meta property="og:video" content="https://videos.pexels.com/video-files/12345/12345-hd_1920_1080_30fps.mp4">';
  assert.equal(
    resolveProviderPageMediaUrl("https://www.pexels.com/video/example-12345/", html, "video"),
    "https://videos.pexels.com/video-files/12345/12345-hd_1920_1080_30fps.mp4"
  );
});

test("resolves public Pixabay photo pages to direct image assets when metadata provides one", () => {
  const html = '<meta property="og:image" content="https://cdn.pixabay.com/photo/2024/01/01/photo_1280.jpg">';
  assert.equal(
    resolveProviderPageMediaUrl("https://pixabay.com/photos/example-12345/", html, "image"),
    "https://cdn.pixabay.com/photo/2024/01/01/photo_1280.jpg"
  );
});
