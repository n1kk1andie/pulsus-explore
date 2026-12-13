import type { Metadata } from "next";
import CalcPage, { CALCULATORS } from "../../components/calculators/CalcPage";
import "./calculators.css";

// The five public calculators. Each works out a yearly cost from the visitor's
// own figures, in the browser, and sets it beside the matching app's price.
const TITLE = "Calculators · Pulsus Platform · Explore";
const DESCRIPTION = "Five free calculators for risk, cash, reconciliation, customer experience and staff turnover. They run in your browser from your own figures: no sign-up, and nothing you type is sent or kept.";
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/calculators" },
  openGraph: { type: "website", url: "/calculators", siteName: "Pulsus Explore", title: TITLE, description: DESCRIPTION, locale: "en_GB", images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/opengraph-image"] },
};
export const dynamic = "force-static";

export default function Calculators() {
  return (
    <CalcPage path="/calculators" name={TITLE} description={DESCRIPTION} title="Calculators" back={{ href: "/", label: "← Explore" }}
      lead={<p>Put a yearly figure on five everyday costs, from your own numbers. Each calculator shows its formula, prints as one page for your finance team, and sets the result beside the published price of the Pulsus app built for that work.</p>}>
      <ul className="pzc-index">
        {CALCULATORS.map((c) => (
          <li key={c.id}>
            <a className="pz-card pzc-tile" href={`/calculators/${c.id}`}>
              <span className="pzc-tile-title">{c.title}</span>
              <span className="pzc-tile-lead">{c.lead}</span>
              <span className="pzc-tile-app">Set beside {c.app}&apos;s price · Open →</span>
            </a>
          </li>
        ))}
      </ul>
      <p className="pz-muted pzc-note">Apart from the published prices of the Pulsus apps, no figure on these pages comes from us: no industry averages and no benchmarks. Where a field starts with a number, it is a made-up example for you to replace.</p>
    </CalcPage>
  );
}
