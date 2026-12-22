// A job post may say "Apply online open" and carry JobPosting only while the application window is open.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applicationStartDay, istDay, jobStatus, mayOutputJobPosting } from "../../src/lib/job-status.ts";

const now = new Date("2026-12-22T12:00:00Z"); // 22 Dec 2026, 5:30 pm in India

test("a job past its last date is closed", () => {
  assert.equal(jobStatus({ applicationDeadline: "2026-12-10" }, now), "closed");
});

test("an announced vacancy without a notification is pending, whatever its dates", () => {
  assert.equal(jobStatus({ applicationDeadline: "2027-01-31", notificationPending: true }, now), "notification-pending");
});

test("a future start date means the job opens later", () => {
  assert.equal(jobStatus({ applicationBeginDate: "2026-12-23", applicationDeadline: "2027-01-11" }, now), "opens-later");
  assert.equal(jobStatus({ applicationBeginDate: "23 December 2026", applicationDeadline: "2027-01-11" }, now), "opens-later");
});

test("a start date today or earlier, or no start date, means open", () => {
  assert.equal(jobStatus({ applicationBeginDate: "2026-12-22", applicationDeadline: "2027-01-11" }, now), "open");
  assert.equal(jobStatus({ applicationBeginDate: "15 December 2026", applicationDeadline: "2027-01-05" }, now), "open");
  assert.equal(jobStatus({ applicationDeadline: "2027-01-10" }, now), "open");
  assert.equal(jobStatus({ applicationBeginDate: "Notify soon", applicationDeadline: "2027-01-10" }, now), "open");
});

test("the India day rolls over at midnight IST, not UTC", () => {
  assert.equal(istDay(new Date("2026-12-22T18:29:00Z")), "2026-12-22");
  assert.equal(istDay(new Date("2026-12-22T18:31:00Z")), "2026-12-23");
});

test("the start day keeps the stored calendar day", () => {
  assert.equal(applicationStartDay({ applicationBeginDate: "2026-12-23" }), "2026-12-23");
  assert.equal(applicationStartDay({ applicationBeginDate: "23 December 2026" }), "2026-12-23");
  assert.equal(applicationStartDay({}), undefined);
});

test("JobPosting only for open jobs", () => {
  assert.equal(mayOutputJobPosting("open"), true);
  assert.equal(mayOutputJobPosting("opens-later"), false);
  assert.equal(mayOutputJobPosting("notification-pending"), false);
  assert.equal(mayOutputJobPosting("closed"), false);
});
