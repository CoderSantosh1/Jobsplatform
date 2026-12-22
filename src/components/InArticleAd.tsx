"use client";

import { useEffect, useRef, useState } from "react";
import { canCollapseWithoutShift, isUnfilledStatus } from "@/lib/ad-collapse";

/** The site's AdSense publisher ID (same as AdSenseScript) and the responsive display unit already used on the homepage. */
const AD_CLIENT = "ca-pub-6447497690677792";
const AD_SLOT = "3013342039";

/**
 * One AdSense display unit inside a post, in a box whose height is reserved before the ad loads, so the ad never
 * pushes the article down. Search Console reported a mobile CLS above 0.25 on 77 URLs (Dec 2026); the shift came from
 * an auto-placed 393px ad inserted under the header after load. Manual units in reserved boxes do not shift content.
 *
 * When AdSense leaves the unit unfilled, the box is removed only while it is still below the screen (see
 * ad-collapse.ts). Collapsing it on screen moved the text up by about 420px (CLS 0.44 on mobile result pages,
 * 22 Dec 2026), so a box the reader can already see keeps its space with a small "Advertisement" label.
 */
export default function InArticleAd() {
  const pushed = useRef(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const insRef = useRef<HTMLModElement>(null);
  const [unfilled, setUnfilled] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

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

  useEffect(() => {
    const ins = insRef.current;
    if (!ins) return;
    const check = () => {
      if (!isUnfilledStatus(ins.getAttribute("data-ad-status"))) return;
      setUnfilled(true);
      const box = boxRef.current;
      if (box && canCollapseWithoutShift(box.getBoundingClientRect().top, window.innerHeight)) setCollapsed(true);
    };
    check();
    const observer = new MutationObserver(check);
    observer.observe(ins, { attributes: true, attributeFilter: ["data-ad-status"] });
    return () => observer.disconnect();
  }, []);

  if (collapsed) return null;

  return (
    <div
      ref={boxRef}
      className="in-article-ad my-6 flex min-h-[280px] w-full flex-col items-center justify-center"
      aria-label="Advertisement"
    >
      {unfilled && <span className="text-xs uppercase tracking-wide text-gray-400">Advertisement</span>}
      <ins
        ref={insRef}
        className="adsbygoogle"
        style={{ display: "block", width: "100%", minHeight: unfilled ? 0 : 280 }}
        data-ad-client={AD_CLIENT}
        data-ad-slot={AD_SLOT}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </div>
  );
}
