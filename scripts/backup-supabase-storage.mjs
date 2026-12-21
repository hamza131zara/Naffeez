import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { createClient } from "@supabase/supabase-js";

const projectUrl = process.env.SUPABASE_URL?.trim();
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const outputRoot = resolve(process.env.STORAGE_BACKUP_DIR || "backup/storage");
const manifestPath = resolve(process.env.STORAGE_BACKUP_MANIFEST || "backup/storage-manifest.json");
const pageSize = 100;
const maximumObjects = 10000;
const maximumObjectBytes = 100 * 1024 * 1024;
const maximumTotalBytes = 500 * 1024 * 1024;

if (!projectUrl || !serviceKey) {
  throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.");
}
const parsedProjectUrl = new URL(projectUrl);
if (parsedProjectUrl.protocol !== "https:") {
  throw new Error("Storage backup requires an HTTPS Supabase URL.");
}

const supabase = createClient(projectUrl, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false }
});

function safeObjectPath(bucket, objectPath) {
  if (!bucket || !objectPath || objectPath.includes("\\") || objectPath.startsWith("/")) {
    throw new Error("Storage API returned an invalid bucket or object path.");
  }
  const segments = [bucket, ...objectPath.split("/")];
  if (segments.some((segment) => !segment || segment === "." || segment === "..")) {
    throw new Error("Storage API returned a path traversal segment.");
  }
  const absolute = resolve(outputRoot, ...segments);
  if (!absolute.startsWith(outputRoot + sep)) {
    throw new Error("Resolved object path escaped the backup directory.");
  }
  return absolute;
}

async function listFolder(bucket, prefix, manifest, counters) {
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.storage.from(bucket.name).list(prefix, {
      limit: pageSize,
      offset,
      sortBy: { column: "name", order: "asc" }
    });
    if (error) throw new Error("Could not list Storage bucket " + bucket.name + ": " + error.message);
    const entries = data || [];
    for (const entry of entries) {
      const objectPath = prefix ? prefix + "/" + entry.name : entry.name;
      if (!entry.id) {
        await listFolder(bucket, objectPath, manifest, counters);
        continue;
      }
      counters.objects += 1;
      if (counters.objects > maximumObjects) throw new Error("Storage backup exceeded the " + maximumObjects + "-object safety limit.");
      const { data: blob, error: downloadError } = await supabase.storage.from(bucket.name).download(objectPath);
      if (downloadError || !blob) {
        throw new Error("Could not download " + bucket.name + "/" + objectPath + ": " + (downloadError?.message || "empty response"));
      }
      if (blob.size > maximumObjectBytes) {
        throw new Error("Storage object exceeds 100 MiB safety limit: " + bucket.name + "/" + objectPath);
      }
      counters.bytes += blob.size;
      if (counters.bytes > maximumTotalBytes) throw new Error("Storage backup exceeded the 500 MiB safety limit.");
      const destination = safeObjectPath(bucket.name, objectPath);
      await mkdir(dirname(destination), { recursive: true });
      const buffer = Buffer.from(await blob.arrayBuffer());
      await writeFile(destination, buffer, { flag: "wx" });
      manifest.objects.push({
        bucket: bucket.name,
        path: objectPath,
        size: blob.size,
        contentType: blob.type || entry.metadata?.mimetype || "application/octet-stream",
        cacheControl: entry.metadata?.cacheControl || "3600",
        lastModified: entry.updated_at || null,
        etag: entry.metadata?.eTag || entry.metadata?.etag || null
      });
    }
    if (entries.length < pageSize) break;
  }
}

const { data: buckets, error: bucketError } = await supabase.storage.listBuckets();
if (bucketError) throw new Error("Could not list Storage buckets: " + bucketError.message);
const manifest = {
  schemaVersion: 1,
  sourceProjectRef: parsedProjectUrl.hostname.split(".")[0],
  createdAt: new Date().toISOString(),
  bucketCount: buckets.length,
  buckets: buckets.map((bucket) => ({
    name: bucket.name,
    public: bucket.public,
    fileSizeLimit: bucket.fileSizeLimit ?? null,
    allowedMimeTypes: bucket.allowedMimeTypes ?? null
  })),
  objects: []
};
const counters = { objects: 0, bytes: 0 };
await mkdir(outputRoot, { recursive: true });
for (const bucket of buckets) await listFolder(bucket, "", manifest, counters);
await mkdir(dirname(manifestPath), { recursive: true });
manifest.objectCount = counters.objects;
manifest.totalBytes = counters.bytes;
await writeFile(manifestPath, JSON.stringify(manifest, null, 2), { flag: "w" });

console.log(JSON.stringify({
  sourceProjectRef: manifest.sourceProjectRef,
  buckets: manifest.bucketCount,
  objects: manifest.objectCount,
  bytes: manifest.totalBytes,
  manifestPath: manifestPath
}, null, 2));
