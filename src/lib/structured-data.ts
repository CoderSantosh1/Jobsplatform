// Pure JSON-LD builders for detail pages. No database or Next imports, so unit tests can load this file directly.
import { SITE_NAME, SITE_URL, clip, isBlank, parseDate } from "./seo.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyDoc = Record<string, any>;

/** The site organisation, used as author and publisher. */
export const SITE_ORG = {
  "@type": "Organization",
  name: SITE_NAME,
  url: SITE_URL,
  logo: { "@type": "ImageObject", url: `${SITE_URL}/logo.png` },
} as const;

/** "2026-07-18T23:59:59+05:30": the end of that calendar day in India, for validThrough. */
export function endOfDayIST(value: Date | string | undefined | null): string | undefined {
  const date = parseDate(value);
  if (!date) return undefined;
  // Plain dates are parsed as UTC midnight; timestamps are read in Indian time. Either way take the IST calendar day.
  const day = date.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  return `${day}T23:59:59+05:30`;
}

/**
 * A clear monthly pay range in INR from free-text salary, e.g. "Rs. 25,500 – 81,100/-" or "Pay Level 4 (₹25500-81100)".
 * Returns undefined for anything unclear: yearly/daily/hourly pay, a single figure, or numbers outside a monthly range.
 */
export function parseMonthlySalary(text: string | undefined | null): { min: number; max: number } | undefined {
  if (isBlank(text)) return undefined;
  const s = String(text).toLowerCase();
  if (/(annum|annual|year|yearly|lpa|lakh|crore|per day|daily|per hour|hourly|\bpa\b|\bp\.a\.)/.test(s)) return undefined;
  // Drop "Level 4", "Pay Level-6", "Grade Pay 2400" so those numbers are not taken as pay.
  const cleaned = s.replace(/(pay\s*)?level[\s-]*\d+/g, " ").replace(/grade\s*pay[\s:₹rs.]*[\d,]+/g, " ");
  const nums = [...cleaned.matchAll(/\d[\d,]*/g)].map((m) => Number(m[0].replace(/,/g, ""))).filter((n) => n >= 1000);
  if (nums.length !== 2) return undefined;
  const [min, max] = nums;
  if (!(min < max) || min < 5000 || max > 500000) return undefined;
  return { min, max };
}

/** schema.org employmentType from the title: FULL_TIME unless it clearly says otherwise. */
export function employmentType(doc: AnyDoc): string {
  const t = `${doc.title ?? ""} ${doc.employmentType ?? ""}`.toLowerCase();
  if (/apprentic|intern(ship)?\b|trainee/.test(t)) return "INTERN";
  if (/part[\s-]?time/.test(t)) return "PART_TIME";
  if (/contract(ual)?\b|outsourc/.test(t)) return "CONTRACTOR";
  if (/temporary|ad[\s-]?hoc/.test(t)) return "TEMPORARY";
  return "FULL_TIME";
}

const REMOTE = /\b(remote|work from home|wfh|online)\b/i;

// Indian states and union territories, with common short forms and city names that point to one state.
const REGIONS: [string, RegExp][] = [
  ["Andhra Pradesh", /\bandhra\b|\bvijayawada\b|\bvisakhapatnam\b/i],
  ["Arunachal Pradesh", /\barunachal\b|\bitanagar\b/i],
  ["Assam", /\bassam\b|\bguwahati\b/i],
  ["Bihar", /\bbihar\b|\bpatna\b/i],
  ["Chhattisgarh", /\bchhattisgarh\b|\braipur\b|\bdantewada\b|\bbastar\b/i],
  ["Goa", /\bgoa\b|\bpanaji\b/i],
  ["Gujarat", /\bgujarat\b|\bahmedabad\b|\bgandhinagar\b|\bsurat\b|\bvadodara\b/i],
  ["Haryana", /\bharyana\b|\bgurugram\b|\bgurgaon\b|\bfaridabad\b|\brewari\b/i],
  ["Himachal Pradesh", /\bhimachal\b|\bshimla\b|\bhamirpur\b/i],
  ["Jharkhand", /\bjharkhand\b|\branchi\b/i],
  ["Karnataka", /\bkarnataka\b|\bbengaluru\b|\bbangalore\b|\bmysuru\b/i],
  ["Kerala", /\bkerala\b|\bthiruvananthapuram\b|\bkochi\b/i],
  ["Madhya Pradesh", /\bmadhya pradesh\b|\bbhopal\b|\bindore\b|\bjabalpur\b/i],
  ["Maharashtra", /\bmaharashtra\b|\bmumbai\b|\bpune\b|\bnagpur\b/i],
  ["Manipur", /\bmanipur\b|\bimphal\b/i],
  ["Meghalaya", /\bmeghalaya\b|\bshillong\b/i],
  ["Mizoram", /\bmizoram\b|\baizawl\b/i],
  ["Nagaland", /\bnagaland\b|\bkohima\b/i],
  ["Odisha", /\bodisha\b|\borissa\b|\bbhubaneswar\b|\bcuttack\b/i],
  ["Punjab", /\bpunjab\b|\bludhiana\b|\bamritsar\b/i],
  ["Rajasthan", /\brajasthan\b|\bjaipur\b|\bjodhpur\b|\bajmer\b/i],
  ["Sikkim", /\bsikkim\b|\bgangtok\b/i],
  ["Tamil Nadu", /\btamil nadu\b|\bchennai\b|\bcoimbatore\b/i],
  ["Telangana", /\btelangana\b|\bhyderabad\b/i],
  ["Tripura", /\btripura\b|\bagartala\b/i],
  ["Uttar Pradesh", /\buttar pradesh\b|\blucknow\b|\bvaranasi\b|\bnoida\b|\bprayagraj\b|\bkanpur\b|\bnarora\b/i],
  ["Uttarakhand", /\buttarakhand\b|\bdehradun\b/i],
  ["West Bengal", /\bwest bengal\b|\bkolkata\b|\bparganas\b|\bdurgapur\b/i],
  ["Andaman and Nicobar Islands", /\bandaman\b|\bport blair\b/i],
  ["Chandigarh", /\bchandigarh\b/i],
  ["Dadra and Nagar Haveli and Daman and Diu", /\bdadra\b|\bdaman\b/i],
  ["Delhi", /\bdelhi\b/i],
  ["Jammu and Kashmir", /\bjammu\b|\bkashmir\b|\bsrinagar\b/i],
  ["Ladakh", /\bladakh\b|\bleh\b/i],
  ["Lakshadweep", /\blakshadweep\b|\bkavaratti\b/i],
  ["Puducherry", /\bpuducherry\b|\bpondicherry\b/i],
];

/** The one Indian state or UT a free-text location names ("New Delhi HQ" → "Delhi"); undefined if none or several. */
export function indianRegion(location: string | undefined | null): string | undefined {
  if (isBlank(location)) return undefined;
  const found = REGIONS.filter(([, re]) => re.test(String(location))).map(([name]) => name);
  return found.length === 1 ? found[0] : undefined;
}
const NATIONWIDE = /^(all\s+)?india$|^pan[\s-]?india$|^anywhere in india$/i;

/** JobPosting for an open job. Callers must not output it for expired jobs. */
export function jobPostingJsonLd(job: AnyDoc, url: string): Record<string, unknown> {
  const location = isBlank(job.location) ? "" : String(job.location).trim();
  const remote = REMOTE.test(location);
  const salary = parseMonthlySalary(job.salary);
  const validThrough = endOfDayIST(job.lastDateApplyOnline) ?? endOfDayIST(job.applicationDeadline);
  const website = isBlank(job.officialWebsite) ? undefined : String(job.officialWebsite).trim();
  const vacancy = Number(job.totalVacancy);

  return {
    "@context": "https://schema.org",
    "@type": "JobPosting",
    title: job.title,
    // The full description (Google allows HTML here), not the 160-character meta description.
    description: String(job.description || job.title)
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((l) => `<p>${l.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</p>`)
      .join(""),
    datePosted: new Date(job.createdAt ?? Date.now()).toISOString(),
    ...(validThrough && { validThrough }),
    employmentType: employmentType(job),
    hiringOrganization: { "@type": "Organization", name: job.organization, ...(website && { sameAs: website }) },
    ...(remote
      ? {
          jobLocationType: "TELECOMMUTE",
          applicantLocationRequirements: { "@type": "Country", name: "India" },
        }
      : {
          jobLocation: {
            "@type": "Place",
            address: {
              "@type": "PostalAddress",
              ...(location && !NATIONWIDE.test(location) && { addressLocality: location }),
              ...(indianRegion(location) && { addressRegion: indianRegion(location) }),
              addressCountry: "IN",
            },
          },
        }),
    ...(salary && {
      baseSalary: {
        "@type": "MonetaryAmount",
        currency: "INR",
        value: { "@type": "QuantitativeValue", minValue: salary.min, maxValue: salary.max, unitText: "MONTH" },
      },
    }),
    ...(Number.isFinite(vacancy) && vacancy > 0 && { totalJobOpenings: vacancy }),
    ...(!isBlank(job.qualification) && { educationRequirements: String(job.qualification) }),
    directApply: false,
    identifier: { "@type": "PropertyValue", name: SITE_NAME, value: String(job._id) },
    url,
  };
}

/** Article for result / admit card / answer key / admission pages. */
export function articleJsonLd(doc: AnyDoc, url: string, body?: string): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: clip(doc.title, 110),
    description: clip(body || doc.description || doc.title, 200),
    datePublished: new Date(doc.createdAt ?? doc.postedDate ?? doc.resultDate ?? Date.now()).toISOString(),
    dateModified: new Date(doc.updatedAt ?? doc.createdAt ?? doc.postedDate ?? Date.now()).toISOString(),
    author: SITE_ORG,
    publisher: SITE_ORG,
    mainEntityOfPage: url,
  };
}
