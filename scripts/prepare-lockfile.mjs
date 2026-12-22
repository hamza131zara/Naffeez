import { readFileSync, writeFileSync } from "node:fs";
import { brotliDecompressSync } from "node:zlib";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const payloadDirectory = join(root, "lockfile-payload");
const manifest = JSON.parse(readFileSync(join(payloadDirectory, "manifest.json"), "utf8"));
if (manifest.formatVersion !== 1 || !Array.isArray(manifest.partLengths) || typeof manifest.sha256 !== "string") {
  throw new Error("Invalid audited lockfile payload manifest.");
}
const expectedLengths = manifest.partLengths;
const parts = expectedLengths.map((expectedLength, index) => {
  const name = `part-${String(index).padStart(2, "0")}.b64`;
  const value = readFileSync(join(payloadDirectory, name), "utf8").trim();
  if (value.length !== expectedLength || !/^[A-Za-z0-9+/=]+$/.test(value)) {
    throw new Error(`Invalid audited lockfile payload ${name}: expected ${expectedLength} base64 characters, received ${value.length}.`);
  }
  return value;
});

const lockBuffer = brotliDecompressSync(Buffer.from(parts.join(""), "base64"));
const lockHash = createHash("sha256").update(lockBuffer).digest("hex");
const expectedLockHash = manifest.sha256;
if (lockHash !== expectedLockHash) {
  throw new Error(`Audited package lock checksum mismatch: ${lockHash}. Refusing to install unverified dependencies.`);
}

const lock = JSON.parse(lockBuffer.toString("utf8"));
const packageJson = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
if (lock.lockfileVersion !== 3 || lock.packages?.["node_modules/zod"]?.version !== "4.6.7") {
  throw new Error("Audited package lock has an unexpected format or Zod version.");
}
for (const section of ["dependencies", "devDependencies"]) {
  const expected = packageJson[section] ?? {};
  const resolved = lock.packages?.[""]?.[section] ?? {};
  for (const [name, version] of Object.entries(expected)) {
    if (resolved[name] !== version) {
      throw new Error(`Lockfile mismatch for ${section}.${name}: package.json=${version}, lockfile=${resolved[name]}.`);
    }
  }
}

writeFileSync(join(root, "package-lock.json"), lockBuffer);
console.log(`Restored verified npm lockfile (SHA-256 ${lockHash}; ${Object.keys(lock.packages).length} package entries).`);

if (process.env.NAFFEEZ_SKIP_LOCK_INSTALL !== "1" && process.argv[2] !== "--prepare-only") {
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  const result = spawnSync(npm, ["ci", "--no-audit", "--no-fund"], {
    cwd: root,
    stdio: "inherit",
    shell: process.platform === "win32"
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
