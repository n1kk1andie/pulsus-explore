import type { Metadata } from "next";
import { notFound } from "next/navigation";
import AppPage from "../../../components/AppPage";
import { cardLine, shareUrl, stageWords } from "../../../lib/atlas/cards";
import { CORE_CARDS, cardBySlug } from "../../../lib/atlas/shareData";

// A shared card (/p/<slug>): its own title, description and pictures (Open Graph and X), so a link unfurls on LinkedIn,
// WhatsApp and X with the card; a visitor is then taken into the app with that card open (/?card=<slug>). Medians only.
export const dynamicParams = true;
export function generateStaticParams() { return CORE_CARDS.map((r) => ({ slug: r.slug })); }

type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const s = cardBySlug(slug); if (!s) return { title: "Not found · Pulsus Explore", robots: { index: false } };
  const title = `${s.place} · ${s.sector} · Organisational Health${s.score === null ? "" : ` ${s.score}`} · Pulsus Explore`;
  const description = `${cardLine(s)}. A median of public data from regulators: no institution is named. Free on Pulsus Explore.`;
  const path = `/p/${slug}`;
  const wide = { url: `${path}/image/wide`, width: 1200, height: 630, alt: cardLine(s), type: "image/png" };
  const square = { url: `${path}/image/square`, width: 1080, height: 1080, alt: cardLine(s), type: "image/png" };
  return {
    title, description, alternates: { canonical: path },
    openGraph: { type: "website", url: path, siteName: "Pulsus Explore", title, description, locale: "en_GB", images: [wide, square] },
    twitter: { card: "summary_large_image", title, description, images: [wide] },
  };
}

export default async function SharedCard({ params }: Props) {
  const { slug } = await params;
  const s = cardBySlug(slug); if (!s) notFound();
  const app = `/?card=${encodeURIComponent(slug)}`;
  return (
    <AppPage path={`/p/${slug}`} name={s.title} description={cardLine(s)} maxWidth={640}>
      {/* Into the app, on this card: the link is the way for anyone without scripts. */}
      <script dangerouslySetInnerHTML={{ __html: `location.replace(${JSON.stringify(app)})` }} />
      <p className="pz-eyebrow">{s.when} · Organisational Health</p>
      <h1>{s.place}: {s.sector}</h1>
      <p className="pz-share-big"><b>{s.score ?? "—"}</b><span>{s.score === null ? "too few for a median" : "out of 100, median"}</span></p>
      <p>{s.stage ? `${stageWords(s.stage)} (${s.stage.share}% of ${s.stage.n.toLocaleString("en-US")} with a stage). ` : ""}{s.n.toLocaleString("en-US")} {s.sector}. A median of public data from regulators: no institution is named.</p>
      <p><a className="pz-btn" href={app}>Open this card in Explore</a></p>
      <p className="pz-muted">Link to share: {shareUrl(slug)}</p>
    </AppPage>
  );
}
