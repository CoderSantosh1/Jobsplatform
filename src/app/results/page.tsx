import SectionList from "@/components/seo/SectionList";
import { pageMetadata } from "@/lib/seo";
import { SITE_YEAR } from "@/lib/site-year";

export const revalidate = 3600;

export const metadata = pageMetadata({
  title: `Sarkari Result ${SITE_YEAR} – Latest Exam Results`,
  description:
    `Latest Sarkari Result ${SITE_YEAR} for SSC, UPSC, Railway, Bank, Police and State exams with direct download links, cut-off and next stage details.`,
  path: "/results",
});

export default function Page() {
  return (
    <SectionList
      section="results"
      heading={`Sarkari Result ${SITE_YEAR} – Latest Exam Results`}
      intro="Latest results, merit lists and cut-offs from central and state recruitment exams. Each result page has the direct download link, steps to check your result and what comes next in the selection process."
    />
  );
}
