import type { Metadata } from "next";
import CalcPage from "../../components/calculators/CalcPage";
import ScoreTool from "../../components/ScoreTool";
import "../calculators/calculators.css";

// Score your own organisation: a US bank's own figures, read in the browser by the same functions as every US bank on
// Explore, and placed among US banks from published percentile points. Nothing typed leaves the page.
const TITLE = "Score your organisation · Pulsus Platform · Explore";
const DESCRIPTION = "Work out your US bank's Organisational Health from its own call report figures, by the same published method Explore uses for every US bank, and see where it sits among US banks. Private: nothing you enter leaves your device or is saved.";
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/score" },
  openGraph: { type: "website", url: "/score", siteName: "Pulsus Explore", title: TITLE, description: DESCRIPTION, locale: "en_GB", images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/opengraph-image"] },
};
export const dynamic = "force-static";

export default function Page() {
  return (
    <CalcPage path="/score" name={TITLE} description={DESCRIPTION} title="Score your organisation" back={{ href: "/", label: "← Explore" }}
      lead={<p>For a US bank: enter its own figures for the latest quarter and see its Organisational Health (momentum minus disorder), worked out exactly as Explore works it out for every US bank, and where it sits among them.</p>}>
      <ScoreTool />
    </CalcPage>
  );
}
