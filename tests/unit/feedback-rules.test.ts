// Test feedback: message checks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { FEEDBACK_MAX_LENGTH, cleanMessage } from "../../src/lib/feedback-rules.ts";

test("cleanMessage trims, squeezes blank lines and rejects empty or too long text", () => {
  assert.equal(cleanMessage("  Achha test tha  "), "Achha test tha");
  assert.equal(cleanMessage("a\r\n\r\n\r\n\r\nb"), "a\n\nb");
  assert.equal(cleanMessage("   "), null);
  assert.equal(cleanMessage(42), null);
  assert.equal(cleanMessage("x".repeat(FEEDBACK_MAX_LENGTH)), "x".repeat(FEEDBACK_MAX_LENGTH));
  assert.equal(cleanMessage("x".repeat(FEEDBACK_MAX_LENGTH + 1)), null);
});
