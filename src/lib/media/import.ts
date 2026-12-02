import "server-only";

import { randomUUID } from "node:crypto";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { request as httpsRequest } from "node:https";

export type MediaKind = "image" | "video";
export type ImportedMedia = {
  bytes: Buffer;
  mediaType: MediaKind;
  mimeType: "image/jpeg" | "image/png" | "image/webp" | "image/avif" | "video/mp4" | "video/webm";
  extension: string;
  sourceProvider: "upload" | "google_drive" | "pixabay" | "pexels" | "external";
};

const IMAGE_LIMIT_BYTES = 8 * 1024 * 1024;
const VIDEO_LIMIT_BYTES = 25 * 1024 * 1024;
const PAGE_LIMIT_BYTES = 2 * 1024 * 1024;
const MAX_REDIRECTS = 5;
const REQUEST_TIMEOUT_MS = 60_000;

type DetectedMedia = Pick<ImportedMedia, "mediaType" | "mimeType" | "extension">;

export function detectMediaFile(bytes: Buffer): DetectedMedia | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mediaType: "image", mimeType: "image/jpeg", extension: "jpg" };
  }
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
    return { mediaType: "image", mimeType: "image/png", extension: "png" };
  }
  if (bytes.length >= 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") {
    return { mediaType: "image", mimeType: "image/webp", extension: "webp" };
  }
  if (bytes.length >= 16 && bytes.toString("ascii", 4, 8) === "ftyp"
    && ["avif", "avis"].includes(bytes.toString("ascii", 8, 12))) {
    return { mediaType: "image", mimeType: "image/avif", extension: "avif" };
  }
  if (bytes.length >= 12 && bytes.toString("ascii", 4, 8) === "ftyp"
    && ["isom", "iso2", "mp41", "mp42", "avc1", "M4V ", "dash", "MSNV"].includes(bytes.toString("ascii", 8, 12))) {
    return { mediaType: "video", mimeType: "video/mp4", extension: "mp4" };
  }
  if (bytes.length >= 4 && bytes.subarray(0, 4).equals(Buffer.from([0x1a, 0x45, 0xdf, 0xa3]))) {
    return { mediaType: "video", mimeType: "video/webm", extension: "webm" };
  }
  return null;
}

function isPublicIpv4(value: string): boolean {
  const octets = value.split(".").map(Number);
  if (octets.length !== 4 || octets.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b, c] = octets;
  if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
  if (a === 169 && b === 254) return false;
  if (a === 172 && b >= 16 && b <= 31) return false;
  if (a === 192 && (b === 168 || b === 0 || (b === 88 && c === 99))) return false;
  if (a === 100 && b >= 64 && b <= 127) return false;
  if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) return false;
  if (a === 203 && b === 0 && c === 113) return false;
  if (a === 255) return false;
  return true;
}

async function resolvePublicIpv4(hostname: string): Promise<string> {
  const literalFamily = isIP(hostname);
  if (literalFamily === 4) {
    if (!isPublicIpv4(hostname)) throw new Error("Private and non-public media hosts are not allowed.");
    return hostname;
  }
  if (literalFamily === 6) throw new Error("IPv6 literal media URLs are not supported. Use a public HTTPS hostname.");

  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) {
    throw new Error("Private and local media hosts are not allowed.");
  }
  const addresses = await lookup(host, { all: true, verbatim: true });
  const publicAddress = addresses.find((entry) => entry.family === 4 && isPublicIpv4(entry.address));
  if (!publicAddress) throw new Error("The media host did not resolve to a public IPv4 address.");
  return publicAddress.address;
}

type PinnedLookupResult = string | Array<{ address: string; family: number }>;
type PinnedLookupCallback = (
  error: NodeJS.ErrnoException | null,
  address: PinnedLookupResult,
  family?: number
) => void;

/**
 * Node's custom dns.lookup callback has two different signatures:
 * - default: callback(error, address, family)
 * - with options.all=true: callback(error, [{ address, family }])
 *
 * Keep the pinned public IPv4 lookup compatible with both forms.
 */
export function respondToPinnedLookup(
  address: string,
  all: boolean,
  callback: PinnedLookupCallback
): void {
  if (all) {
    callback(null, [{ address, family: 4 }]);
    return;
  }
  callback(null, address, 4);
}

type HttpCookie = { value: string; host: string };
type HttpResult = {
  status: number;
  location: string | null;
  contentType: string;
  contentLength: number | null;
  body: Buffer;
  cookies: HttpCookie[];
};

type RequestHeaders = Record<string, string>;

function isGoogleDriveDownloadHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return host === "drive.google.com"
    || host === "drive.usercontent.google.com"
    || host.endsWith(".googleusercontent.com");
}

export function mediaDownloadFailureMessage(hostname: string, pathname: string, status: number): string {
  const host = hostname.toLowerCase();
  const isPixabayDownload = (host === "pixabay.com" || host === "www.pixabay.com")
    && (pathname.startsWith("/images/download/") || pathname === "/images/download"
      || pathname.startsWith("/videos/download/") || pathname === "/videos/download");

  if (status === 401 || status === 403) {
    if (isGoogleDriveDownloadHost(host)) {
      return "Google Drive denied this download. Set General access to Anyone with the link and permission to Viewer, then copy a fresh file-sharing link.";
    }
    if (isPixabayDownload) {
      return "Pixabay refused its /images/download or /videos/download endpoint (HTTP 403). This link is not publicly downloadable by Naffeez's server. Use the direct cdn.pixabay.com media file URL from the asset page, or download the file and upload it from your device. Naffeez cannot bypass Pixabay's access restriction.";
    }
    return "The media host denied this download (HTTP " + String(status) + "). Use a publicly downloadable direct file URL or upload the file from your device.";
  }
  if (status === 404) return "The media file was not found (HTTP 404). Check that the link points to an existing file.";
  if (status === 429) return "The media host is temporarily rate-limiting downloads (HTTP 429). Try again later or use a direct CDN file URL.";
  return "The media host returned HTTP " + String(status) + " and did not provide the file.";
}

async function requestHttps(url: URL, maxBytes: number, extraHeaders: RequestHeaders = {}): Promise<HttpResult> {
  if (url.protocol !== "https:" || url.username || url.password || (url.port && url.port !== "443")) {
    throw new Error("Only public HTTPS media URLs on the standard port are supported.");
  }
  const address = await resolvePublicIpv4(url.hostname);

  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      callback();
    };

    const request = httpsRequest({
      hostname: url.hostname,
      port: 443,
      method: "GET",
      path: url.pathname + url.search,
      headers: {
        accept: "image/avif,image/webp,image/*,video/mp4,video/webm,*/*;q=0.5",
        "accept-encoding": "identity",
        "user-agent": "NaffeezMediaImporter/1.0",
        ...extraHeaders
      },
      lookup: ((_hostname: string, options: { all?: boolean }, callback: PinnedLookupCallback) => {
        respondToPinnedLookup(address, options?.all === true, callback);
      }) as never,
      ...(isIP(url.hostname) ? {} : { servername: url.hostname }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
    }, (response) => {
      const status = response.statusCode ?? 0;
      const location = typeof response.headers.location === "string" ? response.headers.location : null;
      const contentType = String(response.headers["content-type"] ?? "").split(";")[0].trim().toLowerCase();
      const rawLength = Number(response.headers["content-length"] ?? 0);
      const contentLength = Number.isFinite(rawLength) && rawLength > 0 ? rawLength : null;
      const cookies = (response.headers["set-cookie"] ?? []).map((value) => ({ value, host: url.hostname.toLowerCase() }));

      if ([301, 302, 303, 307, 308].includes(status)) {
        response.resume();
        finish(() => resolve({ status, location, contentType, contentLength, body: Buffer.alloc(0), cookies }));
        return;
      }
      if (contentLength !== null && contentLength > maxBytes) {
        response.destroy();
        finish(() => reject(new Error("The remote media file exceeds the allowed size.")));
        return;
      }
      if (status < 200 || status >= 300) {
        response.resume();
        const message = mediaDownloadFailureMessage(url.hostname, url.pathname, status);
        finish(() => reject(new Error(message)));
        return;
      }

      const chunks: Buffer[] = [];
      let total = 0;
      response.on("data", (chunk: Buffer | Uint8Array | string) => {
        if (settled) return;
        const part = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
        total += part.length;
        if (total > maxBytes) {
          response.destroy();
          finish(() => reject(new Error("The remote media file exceeds the allowed size.")));
          return;
        }
        chunks.push(part);
      });
      response.on("end", () => {
        finish(() => resolve({ status, location: null, contentType, contentLength, body: Buffer.concat(chunks), cookies }));
      });
      response.on("error", (error) => finish(() => reject(error)));
    });

    request.setTimeout(REQUEST_TIMEOUT_MS, () => request.destroy(new Error("The media host timed out.")));
    request.on("error", (error) => finish(() => reject(error)));
    request.end();
  });
}

async function getHttpsResponse(
  start: URL,
  maxBytes: number,
  requestHeaders: RequestHeaders = {}
): Promise<{ url: URL; response: HttpResult; cookies: HttpCookie[] }> {
  let current = start;
  let headers = { ...requestHeaders };
  const cookies: HttpCookie[] = [];
  for (let attempt = 0; attempt <= MAX_REDIRECTS; attempt += 1) {
    const response = await requestHttps(current, maxBytes, headers);
    cookies.push(...response.cookies);
    if (![301, 302, 303, 307, 308].includes(response.status)) {
      return { url: current, response, cookies };
    }
    if (!response.location) throw new Error("The media host returned an incomplete redirect.");
    const next = new URL(response.location, current);
    if (next.protocol !== "https:") throw new Error("Media redirects must remain on HTTPS.");
    // Never forward Google confirmation cookies to a non-Google redirect target.
    if (headers.cookie && (!isGoogleDriveDownloadHost(current.hostname) || !isGoogleDriveDownloadHost(next.hostname))) {
      const safeHeaders = { ...headers };
      delete safeHeaders.cookie;
      headers = safeHeaders;
    }
    current = next;
  }
  throw new Error("The media URL redirected too many times.");
}

export function googleDriveDownloadUrl(rawUrl: string): URL | null {
  try {
    const url = new URL(rawUrl);
    if (url.protocol !== "https:" || url.hostname.toLowerCase() !== "drive.google.com" || (url.port && url.port !== "443")) return null;

    // Support the common Drive share URL forms: /file/d/ID/view, /open?id=ID and /uc?id=ID.
    if (/^\/drive\/folders\//.test(url.pathname)) return null;
    const pathMatch = url.pathname.match(/^\/file\/d\/([A-Za-z0-9_-]{10,})(?:\/|$)/);
    const id = pathMatch?.[1] ?? url.searchParams.get("id");
    if (!id || !/^[A-Za-z0-9_-]{10,}$/.test(id)) return null;

    const direct = new URL("https://drive.google.com/uc");
    direct.searchParams.set("export", "download");
    direct.searchParams.set("id", id);
    const resourceKey = url.searchParams.get("resourcekey");
    if (resourceKey) direct.searchParams.set("resourcekey", resourceKey);
    return direct;
  } catch {
    return null;
  }
}

function readHtmlAttribute(attributes: string, name: string): string | null {
  const quoted = attributes.match(new RegExp("(?:^|\\s)" + name + "\\s*=\\s*([\"'])(.*?)\\1", "i"));
  if (quoted) return decodeHtml(quoted[2]);
  const unquoted = attributes.match(new RegExp("(?:^|\\s)" + name + "\\s*=\\s*([^\\s>]+)", "i"));
  return unquoted ? decodeHtml(unquoted[1]) : null;
}

/** Resolve Google's large-file confirmation page into its actual download request. */
export function googleDriveConfirmationUrl(html: string, pageUrl: string): URL | null {
  let page: URL;
  try { page = new URL(pageUrl); } catch { return null; }
  if (!isGoogleDriveDownloadHost(page.hostname)) return null;

  for (const form of html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/gi)) {
    const attributes = form[1] ?? "";
    const body = form[2] ?? "";
    const actionValue = readHtmlAttribute(attributes, "action");
    if (!actionValue) continue;
    const identity = [
      readHtmlAttribute(attributes, "id") ?? "",
      readHtmlAttribute(attributes, "name") ?? "",
      readHtmlAttribute(attributes, "class") ?? "",
      actionValue
    ].join(" ");
    const hasConfirmInput = /name\s*=\s*["']confirm["']/i.test(body);
    if (!/download/i.test(identity) && !hasConfirmInput) continue;

    let target: URL;
    try { target = new URL(actionValue, page); } catch { continue; }
    if (target.protocol !== "https:" || !isGoogleDriveDownloadHost(target.hostname)) continue;

    for (const input of body.matchAll(/<input\b([^>]*)>/gi)) {
      const inputAttributes = input[1] ?? "";
      const name = readHtmlAttribute(inputAttributes, "name");
      const value = readHtmlAttribute(inputAttributes, "value");
      if (name && value !== null) target.searchParams.set(name, value);
    }
    const originalId = page.searchParams.get("id");
    if (!target.searchParams.has("id") && originalId) target.searchParams.set("id", originalId);
    const resourceKey = page.searchParams.get("resourcekey");
    if (!target.searchParams.has("resourcekey") && resourceKey) target.searchParams.set("resourcekey", resourceKey);
    if (!target.searchParams.has("export")) target.searchParams.set("export", "download");
    if (!target.searchParams.has("confirm")) target.searchParams.set("confirm", "t");
    return target;
  }

  for (const anchor of html.matchAll(/<a\b([^>]*)>/gi)) {
    const href = readHtmlAttribute(anchor[1] ?? "", "href");
    if (!href) continue;
    let target: URL;
    try { target = new URL(href, page); } catch { continue; }
    if (target.protocol === "https:"
      && isGoogleDriveDownloadHost(target.hostname)
      && (target.searchParams.has("confirm") || target.searchParams.get("export") === "download")) return target;
  }
  return null;
}

function googleCookieHeader(cookies: HttpCookie[], targetHost: string): string | null {
  const pairs = new Map<string, string>();
  for (const cookie of cookies) {
    const pair = cookie.value.split(";", 1)[0]?.trim();
    if (!pair || !pair.includes("=")) continue;
    const domainMatch = cookie.value.match(/;\s*domain=([^;]+)/i);
    const domain = domainMatch?.[1]?.trim().replace(/^\./, "").toLowerCase();
    const host = targetHost.toLowerCase();
    const applies = domain
      ? host === domain || host.endsWith("." + domain)
      : host === cookie.host.toLowerCase();
    if (applies) pairs.set(pair.split("=", 1)[0], pair);
  }
  return pairs.size ? [...pairs.values()].join("; ") : null;
}

function googleDriveFailureMessage(html: string): string {
  const normalized = html.toLowerCase();
  if (/download quota|quota exceeded|too many users have viewed|too many users have downloaded/.test(normalized)) {
    return "Google Drive reports that this file has reached its download limit. Wait for the limit to reset or use another public file link.";
  }
  if (/you need access|request access|sign in to continue|accounts\.google\.com|access denied/.test(normalized)) {
    return "Google Drive did not allow public download. Set General access to Anyone with the link and permission to Viewer, then try again.";
  }
  return "Google Drive returned a webpage instead of the media file. Check that the file is public, downloadable, and not blocked by a download limit.";
}

async function getGoogleDriveResponse(start: URL, maxBytes: number): Promise<{ url: URL; response: HttpResult }> {
  const fileId = start.searchParams.get("id");
  const resourceKey = start.searchParams.get("resourcekey");
  const candidates = [start];
  if (fileId) {
    const modern = new URL("https://drive.usercontent.google.com/download");
    modern.searchParams.set("id", fileId);
    modern.searchParams.set("export", "download");
    modern.searchParams.set("confirm", "t");
    if (resourceKey) modern.searchParams.set("resourcekey", resourceKey);
    candidates.push(modern);
  }

  let lastMessage = "Google Drive could not provide this file as a direct download.";
  for (const candidate of candidates) {
    try {
      let result = await getHttpsResponse(candidate, maxBytes);
      for (let attempt = 0; attempt < 2; attempt += 1) {
        if (detectMediaFile(result.response.body)) return { url: result.url, response: result.response };
        const confirmation = googleDriveConfirmationUrl(result.response.body.toString("utf8"), result.url.toString());
        if (!confirmation) {
          lastMessage = googleDriveFailureMessage(result.response.body.toString("utf8"));
          break;
        }
        const cookie = googleCookieHeader(result.cookies, confirmation.hostname);
        result = await getHttpsResponse(confirmation, maxBytes, {
          referer: result.url.toString(),
          ...(cookie ? { cookie } : {})
        });
      }
      if (detectMediaFile(result.response.body)) return { url: result.url, response: result.response };
      lastMessage = googleDriveFailureMessage(result.response.body.toString("utf8"));
    } catch (error) {
      lastMessage = error instanceof Error ? error.message : lastMessage;
    }
  }
  throw new Error(lastMessage);
}

export function isProviderPage(url: URL): "pixabay" | "pexels" | null {
  const host = url.hostname.toLowerCase();

  // Pixabay's /images/download/ and /videos/download/ endpoints are file
  // download routes, not content pages. Let the normal HTTPS downloader
  // follow their redirects and validate the returned media signature.
  if ((host === "pixabay.com" || host === "www.pixabay.com")
    && /^\/(?:images|videos)\/download(?:\/|$)/i.test(url.pathname)) {
    return null;
  }

  if (host === "pixabay.com" || host === "www.pixabay.com") return "pixabay";
  if (host === "pexels.com" || host === "www.pexels.com") return "pexels";
  return null;
}

function decodeHtml(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&#x2F;/gi, "/")
    .replace(/&#47;/gi, "/")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;/gi, "'")
    .replace(/\\u0026/g, "&")
    .replace(/\\\//g, "/");
}

function readMetaValues(html: string): string[] {
  const values: string[] = [];
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const keyMatch = tag.match(/(?:property|name)\s*=\s*["']([^"']+)["']/i);
    const contentMatch = tag.match(/content\s*=\s*["']([^"']+)["']/i);
    if (!keyMatch || !contentMatch) continue;
    const key = keyMatch[1].toLowerCase();
    if (["og:image", "og:image:secure_url", "og:video", "og:video:url", "og:video:secure_url", "twitter:image", "twitter:player:stream"].includes(key)) {
      values.push(decodeHtml(contentMatch[1]));
    }
  }
  for (const match of html.matchAll(/https?:\\?\/\\?\/[A-Za-z0-9._~:/?#\[\]@!$&'()*+,;=%\\-]+/g)) {
    values.push(decodeHtml(match[0]).replace(/[\\)]+$/g, ""));
  }
  return [...new Set(values)];
}

function isProviderMediaHost(host: string, provider: "pixabay" | "pexels"): boolean {
  const normalized = host.toLowerCase();
  if (provider === "pixabay") return normalized === "cdn.pixabay.com";
  return normalized === "images.pexels.com" || normalized === "videos.pexels.com";
}

export function resolveProviderPageMediaUrl(pageUrl: string, html: string, expected?: MediaKind): string | null {
  let page: URL;
  try { page = new URL(pageUrl); } catch { return null; }
  const provider = isProviderPage(page);
  if (!provider) return null;
  const path = page.pathname.toLowerCase();
  const pageKind: MediaKind | null = /\/videos?\//.test(path) ? "video" : /\/photos?\//.test(path) ? "image" : null;
  if (expected && pageKind && expected !== pageKind) return null;

  const candidates = readMetaValues(html);
  for (const candidate of candidates) {
    try {
      const target = new URL(candidate, page);
      if (!isProviderMediaHost(target.hostname, provider)) continue;
      const pathname = target.pathname.toLowerCase();
      const isVideo = pathname.endsWith(".mp4") || pathname.endsWith(".webm") || pathname.includes("/video-files/");
      const isImage = /\.(?:jpe?g|png|webp|avif)$/.test(pathname) || (provider === "pexels" && target.hostname === "images.pexels.com");
      if (expected === "video" && !isVideo) continue;
      if (expected === "image" && !isImage) continue;
      if (!expected && pageKind && pageKind !== (isVideo ? "video" : "image")) continue;
      return target.toString();
    } catch {
      // Ignore malformed metadata URLs and continue checking the page.
    }
  }
  return null;
}

function providerFor(url: URL, drive: boolean): ImportedMedia["sourceProvider"] {
  if (drive || url.hostname.toLowerCase().includes("googleusercontent.com") || url.hostname.toLowerCase().includes("drive.usercontent.google.com")) return "google_drive";
  const host = url.hostname.toLowerCase();
  if (host === "cdn.pixabay.com" || host.endsWith(".pixabay.com")) return "pixabay";
  if (host === "images.pexels.com" || host === "videos.pexels.com" || host.endsWith(".pexels.com")) return "pexels";
  return "external";
}

export async function importPublicMediaUrl(rawUrl: string, expected?: MediaKind): Promise<ImportedMedia> {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) throw new Error("Enter a public HTTPS file link.");
  let supplied: URL;
  try { supplied = new URL(trimmed); } catch { throw new Error("Enter a valid public HTTPS file link."); }
  if (supplied.protocol !== "https:" || supplied.username || supplied.password || (supplied.port && supplied.port !== "443")) {
    throw new Error("Only public HTTPS media URLs are supported.");
  }

  const driveUrl = googleDriveDownloadUrl(trimmed);
  const drive = Boolean(driveUrl);
  let target = driveUrl ?? supplied;
  const provider = isProviderPage(target);
  if (provider) {
    const { response } = await getHttpsResponse(target, PAGE_LIMIT_BYTES);
    const html = response.body.toString("utf8");
    const resolved = resolveProviderPageMediaUrl(target.toString(), html, expected);
    if (!resolved) {
      throw new Error("This Pixabay/Pexels page did not expose a direct downloadable media file. Paste its direct image or MP4/WebM file link instead.");
    }
    target = new URL(resolved);
  }

  if (target.hostname.toLowerCase() === "drive.google.com" && !drive) {
    throw new Error("Use an individual Google Drive file-sharing link, not a Drive folder link.");
  }
  const maxBytes = expected === "video" ? VIDEO_LIMIT_BYTES : expected === "image" ? IMAGE_LIMIT_BYTES : VIDEO_LIMIT_BYTES;
  const downloaded = drive
    ? await getGoogleDriveResponse(target, maxBytes)
    : await getHttpsResponse(target, maxBytes);
  const detected = detectMediaFile(downloaded.response.body);
  if (!detected) throw new Error("The link did not return a supported JPEG, PNG, WebP, AVIF, MP4 or WebM file.");
  if (expected && detected.mediaType !== expected) throw new Error("The linked file type does not match the selected media field.");
  const permittedBytes = detected.mediaType === "video" ? VIDEO_LIMIT_BYTES : IMAGE_LIMIT_BYTES;
  if (downloaded.response.body.length > permittedBytes) throw new Error("This file is larger than the allowed limit.");

  return {
    bytes: downloaded.response.body,
    ...detected,
    sourceProvider: providerFor(downloaded.url, drive)
  };
}

export function isManagedStorefrontMediaUrl(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    const configuredSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
    if (!configuredSupabaseUrl) return false;
    const configuredHost = new URL(configuredSupabaseUrl).hostname.toLowerCase();
    return url.protocol === "https:"
      && url.hostname.toLowerCase() === configuredHost
      && url.pathname.includes("/storage/v1/object/public/storefront-media/");
  } catch {
    return false;
  }
}

export type StorefrontMediaBatchEntry = {
  key: string;
  label: string;
  /** Direct HTTPS, Google Drive or supported provider URL. */
  url?: string;
  /** A file selected in the admin form; its signature is verified server-side. */
  file?: File;
  expected: MediaKind;
};

export async function validateUploadedMediaFile(file: File, expected: MediaKind): Promise<ImportedMedia> {
  const maxBytes = expected === "video" ? VIDEO_LIMIT_BYTES : IMAGE_LIMIT_BYTES;
  if (file.size < 1) throw new Error("Choose a non-empty media file.");
  if (file.size > maxBytes) {
    throw new Error(expected === "video"
      ? "The selected video exceeds the 25 MiB limit."
      : "The selected image exceeds the 8 MiB limit.");
  }
  const bytes = Buffer.from(await file.arrayBuffer());
  const detected = detectMediaFile(bytes);
  if (!detected) throw new Error("The selected file is not a supported JPEG, PNG, WebP, AVIF, MP4 or WebM file.");
  if (detected.mediaType !== expected) {
    throw new Error("The selected file type does not match the " + expected + " field.");
  }
  return { bytes, ...detected, sourceProvider: "upload" };
}

export type StorefrontMediaBatchResult = {
  urls: Map<string, string>;
  /** Remove newly uploaded objects if the content database write fails. */
  cleanup: () => Promise<void>;
};

/**
 * Validate/download every source before uploading any object. If a Storage
 * upload fails partway through, remove all objects uploaded by this batch.
 * Call cleanup() if the caller's subsequent database write fails.
 */
export async function importStorefrontMediaBatch(
  admin: ReturnType<typeof import("@/lib/supabase/admin").createSupabaseAdminClient>,
  entries: StorefrontMediaBatchEntry[],
  environment: string,
  storageNamespace = "homepage"
): Promise<StorefrontMediaBatchResult> {
  if (!/^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/.test(storageNamespace)) {
    throw new Error("Invalid media storage namespace.");
  }
  const keys = new Set<string>();
  for (const entry of entries) {
    if (!entry.key || keys.has(entry.key)) throw new Error("Media batch keys must be non-empty and unique.");
    keys.add(entry.key);
  }

  const prepared = await Promise.all(entries.map(async (entry) => {
    const trimmed = (entry.url ?? "").trim();
    try {
      if (entry.file && entry.file.size > 0) {
        if (trimmed) throw new Error("Choose either a device upload or a public URL for this media field, not both.");
        return { entry, existingUrl: "", media: await validateUploadedMediaFile(entry.file, entry.expected) };
      }
      if (!trimmed || isManagedStorefrontMediaUrl(trimmed)) {
        return { entry, existingUrl: trimmed, media: null };
      }
      return { entry, existingUrl: "", media: await importPublicMediaUrl(trimmed, entry.expected) };
    } catch (error) {
      const reason = error instanceof Error ? error.message : "The media file could not be imported.";
      throw new Error(entry.label + ": " + reason);
    }
  }));

  const uploadedPaths: string[] = [];
  const urls = new Map<string, string>();
  const cleanup = async () => {
    if (!uploadedPaths.length) return;
    const paths = [...uploadedPaths];
    const { error } = await admin.storage.from("storefront-media").remove(paths);
    if (error) throw new Error("Some temporary media files could not be removed after a failed save.");
    uploadedPaths.length = 0;
  };

  try {
    for (const item of prepared) {
      if (!item.media) {
        urls.set(item.entry.key, item.existingUrl);
        continue;
      }
      const storagePath = environment + "/" + storageNamespace + "/" + randomUUID() + "." + item.media.extension;
      const { error } = await admin.storage.from("storefront-media").upload(storagePath, item.media.bytes, {
        contentType: item.media.mimeType,
        upsert: false,
        cacheControl: "31536000"
      });
      if (error) {
        throw new Error(item.entry.label + ": The imported media could not be saved to Naffeez storage.");
      }
      uploadedPaths.push(storagePath);
      const { data } = admin.storage.from("storefront-media").getPublicUrl(storagePath);
      urls.set(item.entry.key, data.publicUrl);
    }
  } catch (error) {
    try {
      await cleanup();
    } catch {
      throw new Error((error instanceof Error ? error.message : "The media batch failed.")
        + " Naffeez could not clean up every temporary Storage object; contact the administrator.");
    }
    throw error;
  }

  return { urls, cleanup };
}

export async function importStorefrontMediaUrl(
  admin: ReturnType<typeof import("@/lib/supabase/admin").createSupabaseAdminClient>,
  rawUrl: string,
  expected: MediaKind,
  environment: string
): Promise<string> {
  const batch = await importStorefrontMediaBatch(admin, [{
    key: "media",
    label: "Media",
    url: rawUrl,
    expected
  }], environment);
  return batch.urls.get("media") ?? "";
}
