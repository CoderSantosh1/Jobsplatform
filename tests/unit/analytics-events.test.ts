import { test } from "node:test";
import assert from "node:assert/strict";
import { quizEventParams, trackEvent } from "../../src/lib/analytics-events.ts";

test("quizEventParams describes the quiz without personal data", () => {
  const p = quizEventParams({ _id: "abc", title: "SSC GD Mock Test 1", category: "SSC Exams", subcategory: "SSC GD", questions: [1, 2, 3] });
  assert.deepEqual(p, { quiz_id: "abc", quiz_title: "SSC GD Mock Test 1", quiz_category: "SSC Exams", quiz_exam: "SSC GD", questions: 3 });
  assert.deepEqual(quizEventParams(null), {});
});

test("trackEvent does nothing without gtag and calls it when present", () => {
  trackEvent("quiz_start"); // no window: must not throw
  const calls: unknown[][] = [];
  (globalThis as any).window = { gtag: (...args: unknown[]) => calls.push(args) };
  trackEvent("quiz_submit", { quiz_id: "x" });
  delete (globalThis as any).window;
  assert.deepEqual(calls, [["event", "quiz_submit", { quiz_id: "x" }]]);
});
