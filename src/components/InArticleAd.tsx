"use client";

import { useEffect, useRef, useState } from "react";
import type React from "react";
import { canCollapseWithoutShift, isUnfilledStatus, lockedHeight } from "@/lib/ad-collapse";

/** The site's AdSense publisher ID (same as AdSenseScript) and the responsive display unit already used on the homepage. */
const AD_CLIENT = "ca-pub-6447497690677792";
const AD_SLOT = "3013342039";

/**
 * One AdSense display unit inside a post, in a box whose height is reserved before the ad loads, so the ad never
 * pushes the article down. Search Console reported a mobile CLS above 0.25 on 77 URLs (Dec 2026); the shift came from
 * an auto-placed 393px ad inserted under the header after load. Manual units in reserved boxes do not shift content.
 *
 * On phones AdSense first grows the unit to about the screen width (393px on a 393px screen) and, if it then leaves
 * it unfilled or resizes it, shrinks it again; the text below jumped by about 113px (CLS 0.13, 22 Dec 2026). So:
 * - the space is reserved by .ad-reserve in globals.css (a ::before, because AdSense forces min-height: 0 !important
 *   and height: auto !important on every ancestor of an unfilled unit): 280px, or min(100vw, 400px) on phones;
 * - the box never shrinks below the tallest height it has had (lockedHeight, passed as --ad-lock);
 * - an unfilled box is removed only while it is still below the screen (canCollapseWithoutShift), where removing it
 *   moves nothing the reader sees; on screen it keeps its space with a small "Advertisement" label.
 */
export default function InArticleAd() {
  const pushed = useRef(false);
  const boxRef = useRef<HTMLDivElement>(null);
  const insRef = useRef<HTMLModElement>(null);
  const tallest = useRef(0);
  const [lock, setLock] = useState(0);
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
    const box = boxRef.current;
    const ins = insRef.current;
    if (!box || !ins) return;

    // Remember the tallest height the box has reached and hold it, so a later shrink cannot pull the text up.
    const sizeObserver = new ResizeObserver(() => {
      const next = lockedHeight(tallest.current, box.offsetHeight);
      if (next !== tallest.current) {
        tallest.current = next;
        setLock(next);
      }
    });
    sizeObserver.observe(box);

    const check = () => {
      if (!isUnfilledStatus(ins.getAttribute("data-ad-status"))) return;
      setUnfilled(true);
      if (canCollapseWithoutShift(box.getBoundingClientRect().top, window.innerHeight)) setCollapsed(true);
    };
    check();
    const statusObserver = new MutationObserver(check);
    statusObserver.observe(ins, { attributes: true, attributeFilter: ["data-ad-status"] });

    return () => {
      sizeObserver.disconnect();
      statusObserver.disconnect();
    };
  }, []);

  if (collapsed) return null;

  return (
    <div
      ref={boxRef}
      className="in-article-ad ad-reserve my-6 w-full"
      style={lock ? ({ "--ad-lock": `${lock}px` } as React.CSSProperties) : undefined}
      aria-label="Advertisement"
    >
      {unfilled && <span className="text-center text-xs uppercase tracking-wide text-gray-400">Advertisement</span>}
      <ins
        ref={insRef}
        className="adsbygoogle"
        style={{ display: "block", width: "100%" }}
        data-ad-client={AD_CLIENT}
        data-ad-slot={AD_SLOT}
        data-ad-format="auto"
        data-full-width-responsive="true"
      />
    </div>
  );
}
