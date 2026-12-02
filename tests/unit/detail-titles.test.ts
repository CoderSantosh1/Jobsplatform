// Regression: a regex typo (/s+/ instead of /\s+/) once stripped every "s" from page titles.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as detail from "../../src/lib/detail-titles.ts";
const { detailText } = detail;
import { fitTitle } from "../../src/lib/seo.ts";

const SECTIONS = ["jobs", "results", "admit-cards", "answer-keys", "admissions", "quizzes"];

test("titles keep every letter of the original (no lost 's')", () => {
  const title = "SSC GD Constable Mock Tests Series 2026 Basics";
  for (const section of SECTIONS) {
    const out = detailText(section, { title, organization: "SSC" }).title;
    assert.ok(out.startsWith(title), `${section}: "${out}"`);
  }
});

test("whitespace in titles is collapsed, letters untouched", () => {
  assert.equal(detailText("admissions", { title: "  Bihar   Police  Results  " }).title, "Bihar Police Results");
});

test("job title omits vacancy when the notification gives none", () => {
  for (const totalVacancy of [undefined, "", "N/A", "0"]) {
    const { title, description } = detailText("jobs", { title: "Court Assistant Recruitment 2026", totalVacancy });
    assert.ok(!/posts/i.test(title), `title "${title}" for vacancy ${JSON.stringify(totalVacancy)}`);
    assert.ok(!/posts/i.test(description), `description "${description}"`);
  }
  assert.match(detailText("jobs", { title: "Court Assistant 2026", totalVacancy: "250" }).title, /250 Posts/);
});

test("final <title> for long quiz names stays within 60 chars", () => {
  const { title } = detailText("quizzes", { title: "Python Programming Mock Test 2026 Set 05 Basics and Data Structures" });
  assert.ok(fitTitle(title).length <= 60);
});

test("smartTitle keeps org, post, year and post count, drops filler, and stays within 60 chars", () => {
  const { smartTitle } = detail;
  const asrb = smartTitle("jobs", {
    title: "ASRB ICAR Technical Assistant (T-3) & Senior Technical Officer Recruitment 2026 Notification Out for 120 Posts",
  });
  assert.equal(asrb, "ASRB ICAR Technical Assistant (T-3) 2026 – 120 Posts | SRN");
  assert.equal(smartTitle("results", { title: "RRB Station Master CEN 08/2026 Result Declared" }), "RRB Station Master CEN 08/2026 Result | SRN");
  for (const title of [
    "Assam Rifles Technical and Tradesman Rally Recruitment 2026 Apply Online for 1484 Posts",
    "Indian Army Agniveer Technical, Clerk, Store Keeper and Tradesman Recruitment Rally 2026-27",
    "x".repeat(90),
  ]) {
    const out = smartTitle("jobs", { title });
    assert.ok(out.length <= 60, `${out} (${out.length})`);
    assert.ok(!/\b(and|of|for|&)$/i.test(out.replace(/ \| SRN$/, "")), `ends mid-phrase: ${out}`);
  }
});

test("postSeoTitle and postMetaDescription use the admin overrides exactly when set", () => {
  const doc = { title: "SSC CHSL Recruitment 2026 Notification Out", seoTitle: "SSC CHSL 2026: 3131 Posts, Apply by 18 Jul", metaDescription: "Custom." };
  assert.equal(detail.postSeoTitle("jobs", doc), "SSC CHSL 2026: 3131 Posts, Apply by 18 Jul");
  assert.equal(detail.postMetaDescription("jobs", doc), "Custom.");
  assert.equal(detail.postSeoTitle("jobs", { title: "SSC CHSL Recruitment 2026 Notification Out" }), "SSC CHSL Recruitment 2026 | SRN");
});

test("jobPublishChecks warns about missing source details", () => {
  const empty = detail.jobPublishChecks({ title: "x".repeat(70), description: "short" });
  assert.deepEqual(empty.filter((c) => !c.ok).map((c) => c.key), ["notification", "selection", "description", "verified", "seo-title"]);
  const full = detail.jobPublishChecks({
    title: "x".repeat(70),
    seoTitle: "Short",
    description: "word ".repeat(260),
    officialNotificationLink: "https://example.gov.in/n.pdf",
    selectionProcess: "CBT",
    lastVerifiedAt: "2026-12-01",
  });
  assert.ok(full.every((c) => c.ok));
});
