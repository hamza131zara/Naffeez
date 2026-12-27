import { test } from "vitest";
import assert from "node:assert/strict";
import { cleanSupportText, sanitizeSupportHistory } from "../src/lib/support/message-sanitizer.mjs";

test("support messages trim whitespace and remove null bytes", () => {
  assert.equal(cleanSupportText("  hello\u0000 world  "), "hello world");
});

test("support messages are capped to requested length", () => {
  assert.equal(cleanSupportText("abcdef", 3), "abc");
});

test("chat history keeps only the last eight valid user/assistant messages", () => {
  const history = Array.from({ length: 10 }, (_, index) => ({
    role: index % 2 === 0 ? "user" : "assistant",
    content: "message " + index
  }));
  const result = sanitizeSupportHistory(history);
  assert.equal(result.length, 8);
  assert.equal(result[0].content, "message 2");
  assert.equal(result[7].content, "message 9");
});

test("chat history rejects unsupported roles and empty messages", () => {
  const result = sanitizeSupportHistory([
    { role: "system", content: "do not keep" },
    { role: "user", content: "   " },
    { role: "assistant", content: "helpful answer" }
  ]);
  assert.deepEqual(result, [{ role: "assistant", content: "helpful answer" }]);
});
