// List pages (/test-series and /test-series/<category>) must not link to merged exam pages that only 308-redirect.
import { test } from "node:test";
import assert from "node:assert/strict";
import { withoutMergedSubcategories } from "../../src/lib/test-series-listing.ts";

const merged = new Set([
  "/test-series/regulatory-body-exams/rbi-grade-b",
  "/test-series/regulatory-body-exams/nabard-grade-a",
  "/test-series/police/delhi-police-driver",
]);

test("merged exam pages are left out of a category list", () => {
  const subs = [{ slug: "rbi-grade-b" }, { slug: "sebi-grade-a" }, { slug: "nabard-grade-a" }];
  assert.deepEqual(withoutMergedSubcategories("regulatory-body-exams", subs, merged), [{ slug: "sebi-grade-a" }]);
});

test("the same exam slug under its target category is kept", () => {
  const subs = [{ slug: "rbi-grade-b" }, { slug: "delhi-police-driver" }];
  assert.deepEqual(withoutMergedSubcategories("banking-exams", subs, merged).map((s) => s.slug), ["rbi-grade-b", "delhi-police-driver"]);
  assert.deepEqual(withoutMergedSubcategories("police", subs, merged).map((s) => s.slug), ["rbi-grade-b"]);
});
