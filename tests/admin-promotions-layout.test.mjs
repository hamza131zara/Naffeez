import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const promotionsPage = read("src/app/admin/(protected)/promotions/page.tsx");
const css = read("src/app/globals.css");
const actions = read("src/app/admin/(protected)/promotions/actions.ts");

test("promotion eligibility scopes include separate product and category allow/exclude checklists", () => {
  for (const name of ["allowed_product_ids", "excluded_product_ids", "allowed_category_ids", "excluded_category_ids"]) {
    assert.match(promotionsPage, new RegExp('name="' + name + '"'));
  }
  assert.equal((promotionsPage.match(/className="admin-field admin-field--wide admin-option-checks"/g) || []).length, 4);
});

test("promotion checkbox lists use aligned, responsive grid cards on desktop and mobile", () => {
  assert.match(css, /\.admin-option-checks \{[\s\S]*display: grid;[\s\S]*repeat\(auto-fit, minmax\(min\(100%, 220px\), 1fr\)\)/);
  assert.match(css, /\.admin-option-checks > label \{[\s\S]*grid-template-columns: 18px minmax\(0, 1fr\)/);
  assert.match(css, /\.admin-option-checks > label input\[type="checkbox"\] \{[\s\S]*width: 18px;[\s\S]*height: 18px/);
  assert.match(css, /@media \(max-width: 680px\)[\s\S]*\.admin-option-checks/);
  assert.match(css, /@media \(max-width: 420px\)[\s\S]*\.admin-option-checks/);
  assert.match(css, /\.admin-option-checks > label:focus-within/);
});

test("minimum voucher spend field is described as a PKR merchandise threshold", () => {
  assert.match(promotionsPage, /defaultValue="4500\.00"/);
  assert.match(promotionsPage, /minimum merchandise subtotal required/);
  assert.match(actions, /min_subtotal_minor: minSubtotal/);
});
