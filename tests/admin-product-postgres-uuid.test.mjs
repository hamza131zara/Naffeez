import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isPostgresUuid } from "../src/lib/validation/postgres-uuid.mjs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("accepts canonical RFC UUIDs", () => {
  assert.equal(isPostgresUuid("6c21cf87-49f3-4a86-8d1d-5c753469465c"), true);
});

test("accepts PostgreSQL UUID values with non-RFC version and variant bits", () => {
  assert.equal(isPostgresUuid("6c21cf87-49f3-a86d-d1d9-5c753469465c"), true);
});

test("rejects malformed UUID text without rejecting valid PostgreSQL bit patterns", () => {
  assert.equal(isPostgresUuid(""), false);
  assert.equal(isPostgresUuid("6c21cf8749f3a86dd1d95c753469465c"), false);
  assert.equal(isPostgresUuid("6c21cf87-49f3-a86d-d1d9-5c753469465"), false);
  assert.equal(isPostgresUuid("not-a-uuid-at-all-000000000000"), false);
  assert.equal(isPostgresUuid(null), false);
  assert.equal(isPostgresUuid(123), false);
});

test("all product, variant, category and media actions share PostgreSQL UUID validation", () => {
  const actions = read("src/app/admin/(protected)/products/actions.ts");
  assert.match(actions, /const postgresUuidSchema = z\.string\(\)\.refine\(isPostgresUuid/);
  assert.match(actions, /categoryId: postgresUuidSchema/);
  assert.match(actions, /productId: postgresUuidSchema/);
  assert.match(actions, /parentId: postgresUuidSchema/);
  assert.match(actions, /const uuidSchema = postgresUuidSchema/);
  assert.doesNotMatch(actions, /z\.string\(\)\.uuid\(\)/);
});

test("product detail save keeps the admin on the same product editor and reports its status", () => {
  const actions = read("src/app/admin/(protected)/products/actions.ts");
  const page = read("src/app/admin/(protected)/products/[productId]/page.tsx");
  assert.match(page, /name="productId" value=\{product\.id\}/);
  assert.match(actions, /redirect\("\/admin\/products\/" \+ productId \+ "\?updated=1"\)/);
  assert.match(page, /Current status: " \+ product\.status/);
});

test("new product creation continues in the new product editor with a draft confirmation", () => {
  const actions = read("src/app/admin/(protected)/products/actions.ts");
  const page = read("src/app/admin/(protected)/products/[productId]/page.tsx");
  assert.match(actions, /redirect\("\/admin\/products\/" \+ data\.id \+ "\?created=1"\)/);
  assert.match(page, /Product created successfully as a draft/);
  assert.doesNotMatch(actions, /redirect\("\/admin\/products\/all\?created=1"\)/);
});
