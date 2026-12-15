// The About pages, as a small menu on each: what Explore is, what the scores mean, how they are calculated, where the
// figures come from, and their track record (History).
export const ABOUT_PAGES = [
  { href: "/about", label: "About Explore" },
  { href: "/about#scores", label: "Understanding the scores" },
  { href: "/methodology", label: "Methodology" },
  { href: "/sources", label: "Data sources & licences" },
] as const;
/** The track record (/history): in the same menu, after the About pages, but not one of the Settings view's Read more parts. */
export const HISTORY_PAGE = { href: "/history", label: "History" } as const;

export default function AboutNav({ here }: { here: (typeof ABOUT_PAGES)[number]["href"] | typeof HISTORY_PAGE.href }) {
  return (
    <nav aria-label="About Explore" style={{ display: "flex", flexWrap: "wrap", gap: "6px 16px", margin: "6px 0 18px", fontSize: 14 }}>
      {[...ABOUT_PAGES, HISTORY_PAGE].map((p) => (p.href === here ? <b key={p.href} aria-current="page">{p.label}</b> : <a key={p.href} className="pz-link-btn" href={p.href}>{p.label}</a>))}
    </nav>
  );
}
