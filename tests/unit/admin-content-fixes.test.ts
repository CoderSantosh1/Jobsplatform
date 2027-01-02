import test from "node:test";
import assert from "node:assert/strict";
import { adminDateLabel, dateInputValue } from "../../src/lib/admin-dates.ts";
import { jobApplicationStatus } from "../../src/lib/job-application-status.ts";
import { sortMockTests } from "../../src/lib/mock-test-order.ts";
import { exactTitlePattern } from "../../src/lib/duplicate-post.ts";

test("missing or malformed admin dates are safe and ISO values fill date inputs", () => {
  assert.equal(adminDateLabel(undefined), "Not specified");
  assert.equal(adminDateLabel("not a date"), "Not specified");
  assert.equal(dateInputValue("2027-01-18T00:00:00.000Z"), "2027-01-18");
  assert.equal(dateInputValue(null), "");
  assert.equal(adminDateLabel("2027-01-18"), "18 Jan 2027");
});

test("application badges use Indian start and end calendar days", () => {
  const job = { applicationBeginDate: "2027-01-18", lastDateApplyOnline: "2027-02-01" };
  assert.equal(jobApplicationStatus(job, new Date("2027-01-02T00:00:00Z")), "upcoming");
  assert.equal(jobApplicationStatus(job, new Date("2027-01-17T18:30:00Z")), "open");
  assert.equal(jobApplicationStatus(job, new Date("2027-02-01T18:29:59Z")), "open");
  assert.equal(jobApplicationStatus(job, new Date("2027-02-01T18:30:00Z")), "closed");
  assert.equal(jobApplicationStatus({}, new Date("2027-01-02")), "unknown");
  assert.equal(jobApplicationStatus({ applicationDeadline: "2027-01-01" }, new Date("2027-01-02")), "closed");
});

test("numbered mock tests sort numerically without mutating the source", () => {
  const rows = ["SSC Mock Test 20", "SSC", "SSC Mock Test 3", "SSC Mock Test 10", "SSC Mock Test 1"].map(title => ({ title }));
  assert.deepEqual(sortMockTests(rows).map(x => x.title), ["SSC Mock Test 1", "SSC Mock Test 3", "SSC Mock Test 10", "SSC Mock Test 20", "SSC"]);
  assert.equal(rows[0].title, "SSC Mock Test 20");
});

test("duplicate checks match literal titles, ignoring case, rather than regex patterns", () => {
  const pattern = exactTitlePattern("  UKPSC Admit Card (2027)+  ");
  assert.ok(pattern?.test("ukpsc admit card (2027)+"));
  assert.ok(!pattern?.test("UKPSC Admit Card 2027"));
  assert.ok(!pattern?.test("UKPSC Admit Card (2027)+ updated"));
  assert.equal(exactTitlePattern(" "), undefined);
});
