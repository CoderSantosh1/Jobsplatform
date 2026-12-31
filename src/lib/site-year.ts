/**
 * Year shown in the headings and titles of the general pages ("Latest Govt Jobs 2027"). It follows the calendar in
 * India, so these pages move to the new year without a code change. Do not use it for a post about one exam: the
 * year of that exam is part of its own title.
 */
export function yearInIndia(date: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Kolkata", year: "numeric" }).format(date);
}

export const SITE_YEAR = yearInIndia();
