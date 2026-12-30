// Test feedback: rating and message checks.
import { test } from "node:test";
import assert from "node:assert/strict";
import { FEEDBACK_MAX_LENGTH, cleanMessage, isFeedbackStatus, isRating } from "../../src/lib/feedback-rules.ts";

test("isRating accepts whole numbers 1 to 5 only", () => {
  for (const r of [1, 2, 3, 4, 5]) assert.equal(isRating(r), true);
  for (const r of [0, 6, 2.5, "4", null, undefined, NaN]) assert.equal(isRating(r), false);
});

test("cleanMessage trims, squeezes blank lines and rejects empty or too long text", () => {
  assert.equal(cleanMessage("  Achha test tha  "), "Achha test tha");
  assert.equal(cleanMessage("a\r\n\r\n\r\n\r\nb"), "a\n\nb");
  assert.equal(cleanMessage("   "), null);
  assert.equal(cleanMessage(42), null);
  assert.equal(cleanMessage("x".repeat(FEEDBACK_MAX_LENGTH)), "x".repeat(FEEDBACK_MAX_LENGTH));
  assert.equal(cleanMessage("x".repeat(FEEDBACK_MAX_LENGTH + 1)), null);
});

test("isFeedbackStatus knows open, replied and closed", () => {
  assert.equal(isFeedbackStatus("open"), true);
  assert.equal(isFeedbackStatus("closed"), true);
  assert.equal(isFeedbackStatus("deleted"), false);
});
