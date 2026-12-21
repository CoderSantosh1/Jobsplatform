"use client";

import { useEffect, useRef } from "react";

/** The site's AdSense publisher ID (same as AdSenseScript) and the responsive display unit already used on the homepage. */
const AD_CLIENT = "ca-pub-6447497690677792";
const AD_SLOT = "3013342039";

/**
 * One AdSense display unit inside a post, in a box whose height is reserved before the ad loads, so the ad never
 * pushes the article down. Search Console reported a mobile CLS above 0.25 on 77 URLs (Dec 2026); the shift came from
 * an auto-placed 393px ad inserted under the header after load. Manual units in reserved boxes do not shift content.
 */
export default function InArticleAd() {
  const pushed = useRef(false);

  useEffect(() => {
    if (pushed.current) return;
    pushed.current = true;
    try {
      const w = window as unknown as { adsbygoogle?: unknown[] };
      (w.adsbygoogle = w.adsbygoogle || []).push({});
    } catch {
      // Ad blockers or a missing script: the reserved box simply stays empty.
    }
  }, []);

  return (
    <div className="in-article-ad my-6 flex min-h-[280px] w-full items-center justify-center" aria-label="Advertisement">
      <ins
        className="adsbygoogle"
        style={{ display: "block", width: "100%", minHeight: 280 }}
        data-ad-client={AD_CLIENT}
        data-ad-slot={AD_SLOT}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </div>
  );
}
