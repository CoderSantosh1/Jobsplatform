import SectionList from "@/components/seo/SectionList";
import { pageMetadata } from "@/lib/seo";
import { SITE_YEAR } from "@/lib/site-year";

export const revalidate = 3600;

export const metadata = pageMetadata({
  title: `Latest Govt Jobs ${SITE_YEAR} – Sarkari Naukri Notifications`,
  description:
    `Latest government job notifications ${SITE_YEAR} for SSC, Railway, Bank, Police, Defence and State PSC recruitment with vacancy, eligibility, last date and apply link.`,
  path: "/jobs",
});

export default function Page() {
  return (
    <SectionList
      section="jobs"
      heading={`Latest Govt Jobs ${SITE_YEAR} – Sarkari Naukri`}
      intro="All the latest government job notifications for SSC, Railway, Bank, Police, Defence, Teaching and State PSC recruitment. Open any job to see vacancy details, eligibility, age limit, application fee, important dates and the official apply link."
    />
  );
}
