import { mkdir, readFile, stat } from "node:fs/promises";
import { resolve, sep } from "node:path";
import { createClient } from "@supabase/supabase-js";

const projectUrl = process.env.SUPABASE_URL?.trim();
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const manifestPath = process.argv[2] || "backup/storage-manifest.json";
const storageRoot = resolve(process.argv[3] || "backup/storage");
if (!projectUrl || !serviceKey) throw new Error("Disposable target SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");

const targetUrl = new URL(projectUrl);
if (targetUrl.protocol !== "https:") throw new Error("Storage restore requires an HTTPS Supabase URL.");
const targetRef = targetUrl.hostname.split(".")[0];
if (targetRef === "tglnolhzjapcbkzdwybe") throw new Error("Refusing to restore Storage objects to the live Naffeez Staging project.");

const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.buckets) || !Array.isArray(manifest.objects)) {
  throw new Error("Unsupported or invalid Storage backup manifest.");
}
if (manifest.sourceProjectRef === targetRef) throw new Error("Restore target must differ from the Storage backup source project.");

const supabase = createClient(projectUrl, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false }
});
const { data: existingBuckets, error: listError } = await supabase.storage.listBuckets();
if (listError) throw new Error("Could not inspect restore target Storage buckets: " + listError.message);
const existingNames = new Set((existingBuckets || []).map((bucket) => bucket.name));

for (const bucket of manifest.buckets) {
  if (!bucket.name || bucket.name.includes("/") || bucket.name.includes("\\\\")) throw new Error("Invalid bucket name in backup manifest.");
  const options = {
    public: bucket.public === true,
    fileSizeLimit: bucket.fileSizeLimit ?? undefined,
    allowedMimeTypes: bucket.allowedMimeTypes ?? undefined
  };
  if (existingNames.has(bucket.name)) {
    const { error } = await supabase.storage.updateBucket(bucket.name, options);
    if (error) throw new Error("Could not configure target bucket " + bucket.name + ": " + error.message);
  } else {
    const { error } = await supabase.storage.createBucket(bucket.name, options);
    if (error) throw new Error("Could not create target bucket " + bucket.name + ": " + error.message);
    existingNames.add(bucket.name);
  }
}

function safeObjectPath(bucket, objectPath) {
  if (!bucket || !objectPath || objectPath.startsWith("/") || objectPath.includes("\\\\")) {
    throw new Error("Invalid object path in backup manifest.");
  }
  const segments = [bucket, ...objectPath.split("/")];
  if (segments.some((segment) => !segment || segment === "." || segment === "..")) {
    throw new Error("Path traversal detected in backup manifest.");
  }
  const absolute = resolve(storageRoot, ...segments);
  if (!absolute.startsWith(storageRoot + sep)) throw new Error("Object path escaped the restore directory.");
  return absolute;
}

let restored = 0;
for (const object of manifest.objects) {
  const localPath = safeObjectPath(object.bucket, object.path);
  const info = await stat(localPath);
  if (info.size !== object.size) throw new Error("Backup object size mismatch: " + object.bucket + "/" + object.path);
  const bytes = await readFile(localPath);
  const { error } = await supabase.storage.from(object.bucket).upload(object.path, bytes, {
    contentType: object.contentType || "application/octet-stream",
    cacheControl: String(object.cacheControl || "3600"),
    upsert: true
  });
  if (error) throw new Error("Could not restore " + object.bucket + "/" + object.path + ": " + error.message);
  restored += 1;
}
console.log(JSON.stringify({
  targetProjectRef: targetRef,
  buckets: manifest.bucketCount,
  restoredObjects: restored,
  bytes: manifest.totalBytes
}, null, 2));
