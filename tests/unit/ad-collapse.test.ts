// An unfilled ad box may be removed only while it is below the screen, so the text the reader sees never jumps.
import { test } from "node:test";
import assert from "node:assert/strict";
import { canCollapseWithoutShift, isUnfilledStatus, lockedHeight } from "../../src/lib/ad-collapse.ts";

test("AdSense unfilled statuses are recognised", () => {
  assert.equal(isUnfilledStatus("unfilled"), true);
  assert.equal(isUnfilledStatus("unfill-optimized"), true);
  assert.equal(isUnfilledStatus("filled"), false);
  assert.equal(isUnfilledStatus(null), false);
  assert.equal(isUnfilledStatus(undefined), false);
});

test("a box below the screen can be collapsed", () => {
  assert.equal(canCollapseWithoutShift(900, 851), true);
  assert.equal(canCollapseWithoutShift(851, 851), true);
});

test("a box on screen or above it keeps its space", () => {
  assert.equal(canCollapseWithoutShift(400, 851), false);
  assert.equal(canCollapseWithoutShift(-300, 851), false);
  assert.equal(canCollapseWithoutShift(Number.NaN, 851), false);
});

test("a visible ad box can grow but never shrink", () => {
  assert.equal(lockedHeight(0, 280), 280);
  assert.equal(lockedHeight(280, 393), 393);
  assert.equal(lockedHeight(393, 280), 393);
  assert.equal(lockedHeight(393, 0), 393);
  assert.equal(lockedHeight(Number.NaN, 280), 280);
});
