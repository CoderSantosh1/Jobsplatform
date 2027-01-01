import { test } from "node:test";
import assert from "node:assert/strict";
import { requirementsFromText, requirementsToText } from "../../src/lib/requirements-text.ts";

test("a point with commas survives an edit and save", () => {
  const points = ["2,954 posts: 2,060 Civil Police + 894 SSF", "Class 12 pass"];
  assert.deepEqual(requirementsFromText(requirementsToText(points)), points);
});

test("blank lines and spaces are dropped", () => {
  assert.deepEqual(requirementsFromText("  Graduate \r\n\n Age 21 to 30 "), ["Graduate", "Age 21 to 30"]);
  assert.deepEqual(requirementsFromText(""), []);
  assert.equal(requirementsToText(undefined), "");
});
