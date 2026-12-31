import { test } from "node:test";
import assert from "node:assert/strict";
import { yearInIndia } from "../../src/lib/site-year.ts";

test("the site year changes at midnight in India, not in UTC", () => {
  assert.equal(yearInIndia(new Date("2026-12-31T18:29:59Z")), "2026");
  assert.equal(yearInIndia(new Date("2026-12-31T18:30:00Z")), "2027");
});
