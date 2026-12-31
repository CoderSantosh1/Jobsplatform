import SectionList from "@/components/seo/SectionList";
import { pageMetadata } from "@/lib/seo";
import { SITE_YEAR } from "@/lib/site-year";

export const revalidate = 3600;

export const metadata = pageMetadata({
  title: `Admit Card ${SITE_YEAR} – Download Hall Ticket`,
  description:
    `Download admit cards and hall tickets ${SITE_YEAR} for SSC, Railway, Bank, Police and State recruitment exams with exam date and official link.`,
  path: "/admit-cards",
});

export default function Page() {
  return (
    <SectionList
      section="admit-cards"
      heading={`Admit Card ${SITE_YEAR} – Download Hall Ticket`}
      intro="Download admit cards, hall tickets and exam city slips for upcoming government exams. Each page has the official download link and step-by-step instructions."
    />
  );
}
