import type { Metadata } from "next";
import AppPage from "../../components/AppPage";
import AboutNav from "../../components/AboutNav";
import { AboutBody, AboutFoot, ScoresBody } from "../../components/readmore/About";

const TITLE = "About Pulsus Explore · Pulsus Platform";
const DESCRIPTION = "Explore is the free, public intelligence layer of Pulsus Platform. It shows the health of organisations and sectors across countries and regions, using published financial and operational data.";
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/about" },
  openGraph: { type: "article", url: "/about", siteName: "Pulsus Explore", title: TITLE, description: DESCRIPTION, locale: "en_GB", images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/opengraph-image"] },
};
export const dynamic = "force-static";

// About Explore: what it is and why it matters, then what the scores mean. How they are calculated is on /methodology;
// where the figures come from, on /sources. The content is shared with the app's Settings view (components/readmore).
export default function About() {
  return (
    <AppPage path="/about" name={TITLE} description={DESCRIPTION} maxWidth={760}>
      <h1>About Pulsus Explore</h1>
      <AboutNav here="/about" />
      <AboutBody />
      <h2 className="pz-h3" style={{ marginTop: 28 }} id="scores">Understanding the scores</h2>
      <ScoresBody />
      <AboutFoot />
    </AppPage>
  );
}
