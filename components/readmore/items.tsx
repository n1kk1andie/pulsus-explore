// The Settings view's "Read more" parts, built on the server from the same content as their pages (app/about,
// app/methodology, app/sources) and handed to the app (app/page.tsx → components/MapApp.tsx → components/ReadMore.tsx).
import type { ReadMoreItem } from "../ReadMore";
import { ABOUT_PAGES } from "../AboutNav";
import { AboutBody, ScoresBody } from "./About";
import { methodologyContent } from "./Methodology";
import { sourcesContent } from "./Sources";

const BLURB: Record<(typeof ABOUT_PAGES)[number]["href"], string> = {
  "/about": "What it does and why it matters.",
  "/about#scores": "Organisational, Financial and Operational Health, the five stages and the map's three views, in plain words.",
  "/methodology": "How the scores are calculated and weighted, their limits, and how to rebuild them.",
  "/sources": "Each publisher, the period it covers, its licence and its caveats.",
};

export function readMoreItems(): ReadMoreItem[] {
  const content = {
    "/about": { intro: <AboutBody />, sections: [] },
    "/about#scores": { intro: <ScoresBody />, sections: [] },
    "/methodology": methodologyContent(),
    "/sources": sourcesContent(),
  };
  return ABOUT_PAGES.map((p) => ({ id: p.href.replace(/\W+/g, "-").replace(/^-/, ""), label: p.label, blurb: BLURB[p.href], href: p.href, content: content[p.href] }));
}
