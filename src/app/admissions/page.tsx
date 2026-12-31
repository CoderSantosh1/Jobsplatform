import SectionList from "@/components/seo/SectionList";
import { pageMetadata } from "@/lib/seo";
import { SITE_YEAR } from "@/lib/site-year";

export const revalidate = 3600;

export const metadata = pageMetadata({
  title: `Admission ${SITE_YEAR} – University & College Forms`,
  description:
    `Latest university and college admission ${SITE_YEAR} notifications with eligibility, application dates and official form links.`,
  path: "/admissions",
});

export default function Page() {
  return (
    <SectionList
      section="admissions"
      heading={`Admission ${SITE_YEAR} – University & College Admission Forms`}
      intro="Latest admission notifications from universities, colleges and entrance exams, with eligibility, last date and the official application link."
    />
  );
}
