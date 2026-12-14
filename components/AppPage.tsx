// The frame of Explore's reading pages (About, Methodology, Data sources, Privacy), so they read as part of the app:
// the Pulsus Explore logo and the day/night switch at the top, and the app's bottom menu with Settings lit (the app's
// Settings view is where these pages are read from). The same frame as the calculator pages (components/calculators).
import type { ReactNode } from "react";
import ThemeSwitch from "./ThemeSwitch";
import PageLd from "./PageLd";
import { AppBrand, AppTabs } from "./calculators/AppNav";

export default function AppPage({ path, name, description, maxWidth, children }: { path: string; name: string; description: string; maxWidth: number; children: ReactNode }) {
  return (
    <main className="pz pz-xp-page pz-app"><PageLd path={path} name={name} description={description} />
      <div className="pz-main pz-xp-main" style={{ maxWidth }}>
        <div className="pzc-top">
          <AppBrand />
          <ThemeSwitch className="pz-btn pz-btn-quiet pz-btn-sm pzc-theme" />
        </div>
        {children}
      </div>
      <AppTabs here="gear" />
    </main>
  );
}
