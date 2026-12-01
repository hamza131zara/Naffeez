import { describe, expect, it } from "vitest";
import {
  detectMediaFile,
  googleDriveDownloadUrl,
  resolveProviderPageMediaUrl
} from "./import";

describe("media import helpers", () => {
  it("recognizes the supported image signatures", () => {
    expect(detectMediaFile(Buffer.from([0xff, 0xd8, 0xff, 0x00]))?.mimeType).toBe("image/jpeg");
    expect(detectMediaFile(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))?.mimeType).toBe("image/png");
    expect(detectMediaFile(Buffer.from("RIFF0000WEBP"))?.mimeType).toBe("image/webp");
    expect(detectMediaFile(Buffer.from("0000ftypavif0000"))?.mimeType).toBe("image/avif");
  });

  it("recognizes MP4 and WebM signatures", () => {
    expect(detectMediaFile(Buffer.from("0000ftypisom0000"))?.mimeType).toBe("video/mp4");
    expect(detectMediaFile(Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x00]))?.mimeType).toBe("video/webm");
  });

  it("rejects unsupported formats", () => {
    expect(detectMediaFile(Buffer.from("<html>not media</html>"))).toBeNull();
  });

  it("turns a public Google Drive file link into a direct download URL", () => {
    expect(googleDriveDownloadUrl("https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUv/view?usp=sharing")?.toString())
      .toBe("https://drive.google.com/uc?export=download&id=1AbCdEfGhIjKlMnOpQrStUv");
  });

  it("does not treat a Drive folder as a file", () => {
    expect(googleDriveDownloadUrl("https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUv")).toBeNull();
  });

  it("resolves a public Pexels video page to its direct MP4 media URL", () => {
    const html = '<meta property="og:video" content="https://videos.pexels.com/video-files/12345/12345-hd_1920_1080_30fps.mp4">';
    expect(resolveProviderPageMediaUrl("https://www.pexels.com/video/example-12345/", html, "video"))
      .toBe("https://videos.pexels.com/video-files/12345/12345-hd_1920_1080_30fps.mp4");
  });

  it("resolves a public Pixabay photo page to its direct image URL", () => {
    const html = '<meta property="og:image" content="https://cdn.pixabay.com/photo/2024/01/01/photo_1280.jpg">';
    expect(resolveProviderPageMediaUrl("https://pixabay.com/photos/example-12345/", html, "image"))
      .toBe("https://cdn.pixabay.com/photo/2024/01/01/photo_1280.jpg");
  });
});
