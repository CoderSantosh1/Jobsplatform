import { test } from "node:test";
import assert from "node:assert/strict";
import { articleJsonLd, employmentType, endOfDayIST, jobPostingJsonLd, parseMonthlySalary } from "../../src/lib/structured-data.ts";

test("validThrough is the end of the last day in Indian time", () => {
  assert.equal(endOfDayIST("2026-07-18"), "2026-07-18T23:59:59+05:30");
  assert.equal(endOfDayIST("18-07-2026"), "2026-07-18T23:59:59+05:30");
  assert.equal(endOfDayIST(new Date("2026-07-18T00:00:00Z")), "2026-07-18T23:59:59+05:30");
  assert.equal(endOfDayIST("Notify Soon"), undefined);
});

test("baseSalary only for a clear monthly INR range", () => {
  assert.deepEqual(parseMonthlySalary("Rs. 25,500 – 81,100/-"), { min: 25500, max: 81100 });
  assert.deepEqual(parseMonthlySalary("Pay Level 4 (₹25500-81100)"), { min: 25500, max: 81100 });
  assert.equal(parseMonthlySalary("₹35,400"), undefined);
  assert.equal(parseMonthlySalary("6 LPA"), undefined);
  assert.equal(parseMonthlySalary("Rs 3,00,000 - 5,00,000 per annum"), undefined);
  assert.equal(parseMonthlySalary("As per rules"), undefined);
  assert.equal(parseMonthlySalary(""), undefined);
});

test("employmentType defaults to FULL_TIME", () => {
  assert.equal(employmentType({ title: "SSC CGL 2026" }), "FULL_TIME");
  assert.equal(employmentType({ title: "NTPC Apprentice Recruitment 2026" }), "INTERN");
  assert.equal(employmentType({ title: "AIIMS Contractual Staff Nurse 2026" }), "CONTRACTOR");
});

test("JobPosting has the required and recommended fields", () => {
  const ld = jobPostingJsonLd(
    {
      _id: "abc",
      title: "SSC CHSL 2026",
      description: "Line one\nLine <two>",
      createdAt: "2026-06-01T10:00:00Z",
      lastDateApplyOnline: "2026-07-18",
      organization: "Staff Selection Commission",
      officialWebsite: "https://ssc.gov.in",
      applyJob: "https://ssc.gov.in/apply",
      location: "All India",
      salary: "Rs. 19,900 - 63,200",
      totalVacancy: "3131",
    },
    "https://www.sarkariresultsnow.com/jobs/ssc-chsl-2026-abc",
  ) as any;
  assert.equal(ld.title, "SSC CHSL 2026");
  assert.equal(ld.description, "<p>Line one</p><p>Line &lt;two&gt;</p>");
  assert.equal(ld.datePosted, "2026-06-01T10:00:00.000Z");
  assert.equal(ld.validThrough, "2026-07-18T23:59:59+05:30");
  assert.equal(ld.employmentType, "FULL_TIME");
  assert.deepEqual(ld.hiringOrganization, { "@type": "Organization", name: "Staff Selection Commission", sameAs: "https://ssc.gov.in" });
  assert.equal(ld.jobLocation.address.addressCountry, "IN");
  assert.equal(ld.jobLocation.address.addressLocality, undefined);
  assert.equal(ld.identifier.value, "abc");
  assert.equal(ld.baseSalary.value.minValue, 19900);
  assert.equal(ld.totalJobOpenings, 3131);
  const noSalary = jobPostingJsonLd({ _id: "x", title: "t", organization: "o", salary: "As per norms", location: "Lucknow" }, "u") as any;
  assert.equal(noSalary.baseSalary, undefined);
  assert.equal(noSalary.jobLocation.address.addressLocality, "Lucknow");
});

test("Article uses the site organisation as author and publisher", () => {
  const ld = articleJsonLd({ title: "SSC CHSL Result 2026", createdAt: "2026-08-01", updatedAt: "2026-08-02" }, "u") as any;
  assert.equal(ld.author.name, "Sarkari Results Now");
  assert.equal(ld.publisher.name, "Sarkari Results Now");
  assert.equal(ld.dateModified, "2026-08-02T00:00:00.000Z");
});

test("indianRegion finds the one state or UT a job location names", async () => {
  const { indianRegion, jobPostingJsonLd } = await import("../../src/lib/structured-data.ts");
  assert.equal(indianRegion("New Delhi HQ"), "Delhi");
  assert.equal(indianRegion("Kolkata, West Bengal"), "West Bengal");
  assert.equal(indianRegion("Varanasi"), "Uttar Pradesh");
  assert.equal(indianRegion("All India"), undefined);
  assert.equal(indianRegion("Mumbai and Delhi"), undefined); // two regions: say nothing
  const ld = jobPostingJsonLd({ _id: "1", title: "X", organization: "Y", location: "Patna" }, "https://example.com/x") as any;
  assert.equal(ld.jobLocation.address.addressRegion, "Bihar");
  assert.equal(ld.jobLocation.address.addressCountry, "IN");
});
