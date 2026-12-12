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
 * Monthly pay in INR from free-text salary, as a range or a single figure:
 * - "Rs. 25,500 – 81,100/-", "Pay Level 4 (₹25500-81100)" → 25500–81100
 * - several posts, "Constable: Rs 21,700 - 69,100 | Head Constable: Rs 25,500 - 81,100" → 21700–81100 (lowest to highest)
 * - "Basic Rs 82,485 (scale Rs 82,485 - 1,56,745)" → 82485–156745 (repeated figure counted once)
 * - "Stipend Rs 9,600 per month" → 9600 (a single figure only when it says "month")
 * Returns undefined for anything unclear: yearly/daily/hourly pay, mixed figures, or numbers outside a monthly range.
 */
export function parseMonthlySalary(text: string | undefined | null): { min: number; max: number } | undefined {
  if (isBlank(text)) return undefined;
  const s = String(text).toLowerCase();
  if (/(annum|annual|year|yearly|lpa|lakh|crore|per day|daily|per hour|hourly|\bpa\b|\bp\.a\.)/.test(s)) return undefined;
  // Drop "Level 4", "Pay Level-6", "Level 10B", "Grade Pay 2400" so those numbers are not taken as pay.
  const cleaned = s.replace(/(pay\s*)?level[\s-]*\d+[a-z]?/g, " ").replace(/grade\s*pay[\s:₹rs.]*[\d,]+/g, " ");
  const nums = [...cleaned.matchAll(/\d[\d,]*/g)].map((m) => Number(m[0].replace(/,/g, ""))).filter((n) => n >= 1000);
  if (!nums.length || nums.some((n) => n > 500000)) return undefined;
  const ok = (r: { min: number; max: number }) => (r.min >= 1000 && r.max <= 500000 ? r : undefined);

  // Ranges for one or more posts: every pair goes low → high.
  if (nums.length % 2 === 0) {
    const pairs = Array.from({ length: nums.length / 2 }, (_, i) => [nums[2 * i], nums[2 * i + 1]]);
    if (pairs.every(([lo, hi]) => lo < hi)) return ok({ min: Math.min(...nums), max: Math.max(...nums) });
  }
  const unique = [...new Set(nums)];
  if (unique.length === 2 && unique[0] < unique[1]) return ok({ min: unique[0], max: unique[1] });
  // A single figure only when it is clearly monthly pay, not a cap ("up to Rs 45,000").
  if (unique.length === 1 && /\bmonth|\bp\.?m\.?\b|monthly/.test(s) && !/up\s*to|upto|maximum|max\./.test(s)) return ok({ min: unique[0], max: unique[0] });
  return undefined;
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

/** Every Indian state or UT a free-text location names, in list order ("Mumbai / Hyderabad" → Maharashtra, Telangana). */
export function indianRegions(location: string | undefined | null): string[] {
  if (isBlank(location)) return [];
  return REGIONS.filter(([, re]) => re.test(String(location))).map(([name]) => name);
}

/** The one Indian state or UT a free-text location names ("New Delhi HQ" → "Delhi"); undefined if none or several. */
export function indianRegion(location: string | undefined | null): string | undefined {
  const found = indianRegions(location);
  return found.length === 1 ? found[0] : undefined;
}

/** Google accepts up to this many places in one JobPosting; more than that reads as "all India". */
const MAX_JOB_PLACES = 10;
const NATIONWIDE = /^(all\s+)?india$|^pan[\s-]?india$|^anywhere in india$/i;

/**
 * jobLocation: one Place with the location text (and its state, when it names exactly one), or, when it names
 * several states ("Mumbai / Hyderabad"), one Place per state so each carries addressRegion.
 */
function jobPlaces(location: string): Record<string, unknown> | Record<string, unknown>[] {
  const regions = indianRegions(location);
  if (regions.length > 1 && regions.length <= MAX_JOB_PLACES) {
    return regions.map((region) => ({
      "@type": "Place",
      address: { "@type": "PostalAddress", addressRegion: region, addressCountry: "IN" },
    }));
  }
  return {
    "@type": "Place",
    address: {
      "@type": "PostalAddress",
      ...(location && !NATIONWIDE.test(location) && { addressLocality: location }),
      ...(regions.length === 1 && { addressRegion: regions[0] }),
      addressCountry: "IN",
    },
  };
}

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
          jobLocation: jobPlaces(location),
        }),
    ...(salary && {
      baseSalary: {
        "@type": "MonetaryAmount",
        currency: "INR",
        value:
          salary.min === salary.max
            ? { "@type": "QuantitativeValue", value: salary.min, unitText: "MONTH" }
            : { "@type": "QuantitativeValue", minValue: salary.min, maxValue: salary.max, unitText: "MONTH" },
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
