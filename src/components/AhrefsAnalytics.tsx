"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { isAdFreePath } from "@/lib/ads";

/** Ahrefs Web Analytics site key (public; it only identifies the site in Ahrefs). */
const AHREFS_ANALYTICS_KEY = "1TqC0sFQadbUNUIt4MwGDQ";

/**
 * Ahrefs Web Analytics, loaded like Google Analytics: public pages only and production only, so admin, local and
 * preview visits are not counted. It loads in idle time so it does not slow the first paint.
 */
export default function AhrefsAnalytics() {
  const pathname = usePathname();
  if (isAdFreePath(pathname) || process.env.NODE_ENV !== "production") return null;

  return (
    <Script
      id="ahrefs-analytics"
      async
      strategy="lazyOnload"
      src="https://analytics.ahrefs.com/analytics.js"
      data-key={AHREFS_ANALYTICS_KEY}
    />
  );
}
