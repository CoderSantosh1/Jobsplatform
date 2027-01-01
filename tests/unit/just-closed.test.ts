import { test, mock } from "node:test";
import assert from "node:assert/strict";
import { isPastDeadline } from "../../src/lib/seo.ts";
import { justClosed } from "../../src/lib/just-closed.ts";

function at(iso: string, run: () => void) {
  mock.timers.enable({ apis: ["Date"], now: new Date(iso) });
  try {
    run();
  } finally {
    mock.timers.reset();
  }
}

test("a job stays open through its last day in India and closes at midnight IST", () => {
  for (const last of ["2026-12-31", "31-12-2026", new Date("2026-12-31T00:00:00Z")]) {
    at("2026-12-31T23:30:00+05:30", () => assert.equal(isPastDeadline(last), false));
    at("2027-01-01T00:30:00+05:30", () => assert.equal(isPastDeadline(last), true));
  }
});

test("justClosed picks only jobs that closed in the last few days", () => {
  at("2027-01-01T00:30:00+05:30", () => {
    const rows = [
      { id: "closed", lastDateApplyOnline: "2026-12-31" },
      { id: "fallback", applicationDeadline: new Date("2026-12-30T00:00:00Z") },
      { id: "today", lastDateApplyOnline: "2027-01-01" },
      { id: "old", lastDateApplyOnline: "2026-12-05" },
      { id: "none" },
    ];
    assert.deepEqual(justClosed(rows).map((r) => r.id), ["closed", "fallback"]);
  });
});
