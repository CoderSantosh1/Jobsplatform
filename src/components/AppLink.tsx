import type { ComponentProps } from "react";
import NextLink from "next/link";

/**
 * Use this instead of next/link everywhere. next/link prefetches every link that scrolls into view, and list pages
 * hold ~100 links: one visit to /jobs sent 54 prefetch requests out of 67, which used up Vercel's free CDN quota
 * (and rebuilt ISR pages nobody opened). Pages now load only when a link is clicked.
 */
export default function AppLink({ prefetch = false, ...props }: ComponentProps<typeof NextLink>) {
  return <NextLink prefetch={prefetch} {...props} />;
}
