// The frame of a calculator page: the way back, day or night, the title and a
// short lead, then the calculator itself. Same look as Explore's other pages.
import type { ReactNode } from "react";
import ThemeSwitch from "../ThemeSwitch";
import PageLd from "../PageLd";
import { AppBrand, AppTabs } from "./AppNav";

import { CALCULATORS } from "../../lib/calculators/list";
export { CALCULATORS };

export type CalcId = (typeof CALCULATORS)[number]["id"];

export function calcMeta(id: CalcId) {
  const c = CALCULATORS.find((x) => x.id === id)!;
  const title = `${c.title} · Pulsus Platform · Explore`;
  const description = `${c.lead} Free, in your browser: no sign-up, and nothing you type is sent or kept.`;
  const path = `/calculators/${id}`;
  return {
    c, path,
    metadata: {
      title, description,
      alternates: { canonical: path },
      openGraph: { type: "website" as const, url: path, siteName: "Pulsus Explore", title, description, locale: "en_GB", images: ["/opengraph-image"] },
      twitter: { card: "summary_large_image" as const, title, description, images: ["/opengraph-image"] },
    },
  };
}

export default function CalcPage({ path, name, description, title, lead, back = { href: "/calculators", label: "← All calculators" }, children }: {
  path: string; name: string; description: string; title: string; lead: ReactNode; back?: { href: string; label: string }; children: ReactNode;
}) {
  return (
    <main className="pz pz-xp-page pzc pz-app"><PageLd path={path} name={name} description={description} />
      <div className="pz-main pz-xp-main" style={{ maxWidth: 860 }}>
        <div className="pzc-top">
          <AppBrand />
          <ThemeSwitch className="pz-btn pz-btn-quiet pz-btn-sm pzc-theme" />
        </div>
        <p className="pz-eyebrow"><a className="pz-link-btn" href={back.href}>{back.label}</a></p>
        <h1 className="pzc-h1">{title}</h1>
        <div className="pzc-lead">{lead}</div>
        {children}
        <footer className="pzc-foot">
          <p>Free and private: these calculators run entirely in your browser. There is no sign-up, nothing you type is sent anywhere, and nothing is kept once you close the page.</p>
          <p><a className="pz-link-btn" href="/">Explore</a> · <a className="pz-link-btn" href="/calculators">Calculators</a> · <a className="pz-link-btn" href="/privacy">Privacy</a> · © 2026 Tumblehill Holdings LLC</p>
        </footer>
      </div>
      <AppTabs />
    </main>
  );
}
