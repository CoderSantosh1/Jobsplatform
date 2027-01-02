"use client";

import { useEffect, useState } from "react";

export default function InstallOnIOS() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production" && window.isSecureContext) {
      navigator.serviceWorker.register("/srn-sw.js", { scope: "/" }).catch(() => {
        console.warn("Offline page unavailable");
      });
    }
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const installed = window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone;
    setShow(ios && !installed && window.location.pathname === "/");
  }, []);

  if (!show) return null;
  return (
    <details className="mx-auto max-w-7xl bg-amber-50 px-4 py-2 text-sm text-red-900">
      <summary className="cursor-pointer font-semibold">Add SarkariResultsNow to your Home Screen</summary>
      <p className="py-2">Open this page in Safari. Tap Share, then Add to Home Screen. If you see Open as Web App, turn it on. Tap Add.</p>
    </details>
  );
}
