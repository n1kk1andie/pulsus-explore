import type { Metadata } from "next";
import AppPage from "../../components/AppPage";
import AboutNav from "../../components/AboutNav";
import { methodologyContent } from "../../components/readmore/Methodology";

const TITLE = "Methodology: how the scores are calculated · Pulsus Platform · Explore";
const DESCRIPTION = "The Pulsus Operational Health Score is a reading, out of 100, of how a bank, credit union or insurer handles complaints, from complaints data that its regulator publishes by firm, and, for US banks, of operating signals from FDIC call reports.";
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/methodology" },
  openGraph: { type: "article", url: "/methodology", siteName: "Pulsus Explore", title: TITLE, description: DESCRIPTION, locale: "en_GB", images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/opengraph-image"] },
};
export const dynamic = "force-static";

// Operational Health, in full: every indicator, range, weight, rule and source,
// so anyone can rebuild a score from the publishers' own files.
export default function Page() {
  const c = methodologyContent();
  return (
    <AppPage path="/methodology" name={TITLE} description={DESCRIPTION} maxWidth={820}>
      <h1>Methodology: how the scores are calculated</h1>
      <AboutNav here="/methodology" />
      {c.intro}
      {c.sections.map((x) => <section key={x.id} aria-labelledby={x.id}><h2 className="pz-h3" style={{ marginTop: 26 }} id={x.id}>{x.title}</h2>{x.body}</section>)}
      {c.foot}
    </AppPage>
  );
}
