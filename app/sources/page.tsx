import type { Metadata } from "next";
import AppPage from "../../components/AppPage";
import AboutNav from "../../components/AboutNav";
import { sourcesContent } from "../../components/readmore/Sources";

const TITLE = "Data sources and licences · Pulsus Explore";
const DESCRIPTION = "Where every figure in Pulsus Explore comes from: the regulators and governments that publish it, the periods it covers, and each source's licence, attribution and caveats.";
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/sources" },
  openGraph: { type: "article", url: "/sources", siteName: "Pulsus Explore", title: TITLE, description: DESCRIPTION, locale: "en_GB", images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/opengraph-image"] },
};
export const dynamic = "force-static";

// Data sources and licences: each publisher, the period its figures cover, its licence, the attribution it asks for and its
// own caveats. Moved here from the app's About view and the methodology page, so each says it once.
export default function Page() {
  const c = sourcesContent();
  return (
    <AppPage path="/sources" name={TITLE} description={DESCRIPTION} maxWidth={820}>
      <h1>Data sources and licences</h1>
      <AboutNav here="/sources" />
      {c.intro}
      {c.sections.map((x) => <section key={x.id} aria-labelledby={x.id}><h2 className="pz-h3" style={{ marginTop: 26 }} id={x.id}>{x.title}</h2>{x.body}</section>)}
      {c.foot}
    </AppPage>
  );
}
