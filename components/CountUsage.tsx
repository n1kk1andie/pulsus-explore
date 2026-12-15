"use client";

// The anonymous usage counts (lib/track.ts): a visit once a day, and clicks on
// Platform links, the sign-up / trial link and anything tagged data-count="…".
// Renders nothing.
import { useEffect } from "react";
import { eventForClick, trackOnce } from "../lib/track";

export default function CountUsage() {
  useEffect(() => {
    trackOnce("visit");
    const onClick = (e: MouseEvent) => {
      try { const ev = eventForClick(e.target instanceof Element ? e.target : null); if (ev) trackOnce(ev); } catch { /* never in the way */ }
    };
    document.addEventListener("click", onClick, { capture: true, passive: true });
    return () => document.removeEventListener("click", onClick, { capture: true });
  }, []);
  return null;
}
