import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidExamKey, normaliseExamKey, suggestExamKey } from "../../src/lib/exam-key.ts";

test("suggestExamKey groups posts about the same exam under one key", () => {
  assert.equal(suggestExamKey("SSC CHSL Recruitment 2026 Notification Out for 3131 Posts"), "ssc-chsl-2026");
  assert.equal(suggestExamKey("SSC CHSL Admit Card 2026 Out"), "ssc-chsl-2026");
  assert.equal(suggestExamKey("SSC CHSL Answer Key 2026 Released"), "ssc-chsl-2026");
  assert.equal(suggestExamKey("SSC CHSL Result 2026 Declared"), "ssc-chsl-2026");
  assert.equal(suggestExamKey("RRB Station Master CEN 08/2026 Result"), "rrb-station-master-cen-08-2026");
  assert.equal(suggestExamKey(""), "");
});

test("exam keys are lowercase slugs", () => {
  assert.equal(normaliseExamKey("  SSC CHSL 2026 "), "ssc-chsl-2026");
  assert.ok(isValidExamKey("ssc-chsl-2026"));
  assert.ok(!isValidExamKey("SSC CHSL"));
  assert.ok(!isValidExamKey(""));
});

test("matchTestSeries finds the exam's mock test page from its key", async () => {
  const { examKeyBase, examKeyLabel, matchTestSeries } = await import("../../src/lib/exam-key.ts");
  assert.equal(examKeyBase("ssc-chsl-2026"), "ssc-chsl");
  assert.equal(examKeyBase("rrb-station-master-cen-08-2026"), "rrb-station-master");
  assert.equal(examKeyLabel("ssc-chsl-2026"), "SSC CHSL 2026");
  const groups = [
    { name: "SSC Exams", slug: "ssc-exams", subcategories: [{ name: "SSC CHSL", slug: "ssc-chsl", count: 20 }, { name: "SSC CGL", slug: "ssc-cgl", count: 20 }] },
    { name: "Police", slug: "police", subcategories: [{ name: "SSC CHSL", slug: "ssc-chsl", count: 20 }] },
  ];
  assert.deepEqual(matchTestSeries("ssc-chsl-2026", groups), { href: "/test-series/ssc-exams/ssc-chsl", name: "SSC CHSL" });
  assert.deepEqual(matchTestSeries("ssc-chsl-2026", groups.slice(1), new Set(["/test-series/police/ssc-chsl"])), null);
  assert.deepEqual(matchTestSeries("ssc-cgl-tier-2-2026", groups)?.href, "/test-series/ssc-exams/ssc-cgl");
  assert.equal(matchTestSeries("upsc-cse-2026", groups), null);
  assert.equal(matchTestSeries("", groups), null);
});
