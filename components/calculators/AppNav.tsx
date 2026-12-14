// Explore's own frame around the pages outside the map, so they read as part of the
// app: the Pulsus Explore logo at the top and the app's bottom menu (Pulse,
// Directory, Map, Calculators, Settings). Calculators is lit on the calculator
// pages; Settings on About, Methodology, Data sources, Technology and Privacy,
// which the app's Settings view links to. The app's views
// open from their hash (components/MapApp.tsx reads it on load).

const ICONS = {
  pulse: "M2.5 12h4l2.2-5.5 4.4 11 2.4-5.5h6",
  list: "M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01",
  map: "M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14",
  calc: "M6 2h12a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM8 6h8v4H8zM8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z",
};

const TABS: [string, string, keyof typeof ICONS][] = [
  ["/", "Pulse", "pulse"],
  ["/#directory", "Directory", "list"],
  ["/#map", "Map", "map"],
  ["/calculators", "Calculators", "calc"],
  ["/#settings", "Settings", "gear"],
];

const Ico = ({ d }: { d: string }) => (
  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);

/** The Pulsus Explore logo, day and night, back to the app. */
export function AppBrand() {
  return (
    <a className="pzc-brand" href="/" aria-label="Pulsus Explore">
      <img className="pzc-logo-day" src="/pulsus-explore-lockup.png" alt="Pulsus Explore — Live. Signal. Clarity." width={777} height={242} />
      <img className="pzc-logo-night" src="/pulsus-explore-lockup-night.png" alt="" aria-hidden="true" width={777} height={242} />
    </a>
  );
}

/** The app's bottom menu, with the part of the app this page belongs to lit. */
export function AppTabs({ here = "calc" }: { here?: "calc" | "gear" }) {
  return (
    <nav className="pzc-tabs" aria-label="Views">
      {TABS.map(([href, label, icon]) => (
        <a key={href} href={href} className={icon === here ? "on" : undefined} aria-current={icon === here ? "page" : undefined}>
          <Ico d={ICONS[icon]} /><span>{label}</span>
        </a>
      ))}
    </nav>
  );
}
