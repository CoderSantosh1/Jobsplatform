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

test("parseMonthlySalary reads ranges for several posts and clear monthly single figures", () => {
  assert.deepEqual(
    parseMonthlySalary("Constable (GD): Level 3, Rs 21,700 - 69,100 | Head Constable (GD): Level 4, Rs 25,500 - 81,100"),
    { min: 21700, max: 81100 },
  );
  assert.deepEqual(parseMonthlySalary("Basic Rs 82,485 (scale Rs 82,485 - 1,56,745)"), { min: 82485, max: 156745 });
  assert.deepEqual(parseMonthlySalary("Rs 4,800 - 12,300 per month (stipend)"), { min: 4800, max: 12300 });
  assert.deepEqual(parseMonthlySalary("Level-5 pay, Rs. 29,200 per month (graduates)"), { min: 29200, max: 29200 });
  assert.deepEqual(parseMonthlySalary("Level 2 Rs 19,900 to Level 7 Rs 44,900"), { min: 19900, max: 44900 });
  // Unclear: caps, hourly pay, mixed single figures, a figure without "month".
  assert.equal(parseMonthlySalary("Up to Rs. 45,000 per month"), undefined);
  assert.equal(parseMonthlySalary("Rs 750 per hour (maximum Rs 22,500 per month)"), undefined);
  assert.equal(parseMonthlySalary("Level 6: Rs 35,400 | Level 5: Rs 29,200"), undefined);
  assert.equal(parseMonthlySalary("Rs 24,000 per month (Rs 29,500 - 65,000 after regularisation)"), undefined);
});

test("JobPosting: one Place per state when the location names several, single value for one figure", async () => {
  const { indianRegions } = await import("../../src/lib/structured-data.ts");
  assert.deepEqual(indianRegions("Mumbai / Hyderabad (All India)"), ["Maharashtra", "Telangana"]);
  assert.deepEqual(indianRegions("Maharashtra (Mumbai, Pune, Nagpur)"), ["Maharashtra"]);
  const multi = jobPostingJsonLd({ _id: "x", title: "BARC OCES", organization: "BARC", location: "Mumbai / Hyderabad (All India)", salary: "Rs 56,100 per month" }, "https://x");
  assert.ok(Array.isArray(multi.jobLocation));
  assert.deepEqual(multi.jobLocation.map((p: any) => p.address.addressRegion), ["Maharashtra", "Telangana"]);
  assert.deepEqual(multi.baseSalary.value, { "@type": "QuantitativeValue", value: 56100, unitText: "MONTH" });
  const one = jobPostingJsonLd({ _id: "y", title: "Clerk", organization: "X", location: "Patna" }, "https://x");
  assert.equal(one.jobLocation.address.addressRegion, "Bihar");
  assert.equal(one.jobLocation.address.addressLocality, "Patna");
});
