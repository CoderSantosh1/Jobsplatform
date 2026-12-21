import type { Metadata } from "next";
import SimpleDetail from "@/components/seo/SimpleDetail";
import { detailMetadata } from "@/lib/seo-server";

// Admin saves refresh this page on demand (src/lib/refresh-pages.ts), so a daily expiry keeps ISR writes low.
export const revalidate = 86400;
export async function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return detailMetadata("answer-keys", (await params).id);
}

export default async function Page({ params }: Props) {
  return <SimpleDetail section="answer-keys" param={(await params).id} />;
}
