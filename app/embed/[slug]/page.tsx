import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { shareUrl, stageWords } from "../../../lib/atlas/cards";
import { CORE_CARDS, cardBySlug } from "../../../lib/atlas/shareData";
import { DAY_TEXT, NIGHT, shadeHex } from "../../../lib/og/cardSpark";
import "../embed.css";

// A card to put on another site (/embed/<slug>, in an iframe): its Organisational Health, stage, quarter and line, and a
// link back to the card. The only pages that may be framed by any site (next.config.mjs); never indexed, their canonical
// is the card's own page. Light by default; ?theme=dark for dark. Medians only: no institution is named.
export const dynamicParams = true;
export function generateStaticParams() { return CORE_CARDS.map((r) => ({ slug: r.slug })); }

type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const s = cardBySlug(slug);
  return { title: s ? `${s.place}: ${s.sector} · Organisational Health · Pulsus Explore` : "Not found · Pulsus Explore", robots: { index: false, follow: true }, alternates: { canonical: `/p/${slug}` } };
}
// ?theme=dark before the first paint (the page itself is built once, the same for every site).
const THEME = `(function(){var t=null;try{t=new URLSearchParams(location.search).get("theme")}catch(e){}document.documentElement.dataset.embed=t==="dark"?"dark":"light"})()`;

export default async function Embed({ params }: Props) {
  const { slug } = await params;
  const s = cardBySlug(slug); if (!s) notFound();
  const vs = s.trend.slice(-21);
  const lo = Math.min(...vs) - 2, hi = Math.max(...vs) + 2;
  const pts = vs.map((v, i) => `${((i / Math.max(1, vs.length - 1)) * 100).toFixed(1)},${(28 - ((v - lo) / (hi - lo)) * 28).toFixed(1)}`).join(" ");
  const cols = (v: number) => ({ "--em-day": shadeHex(v, DAY_TEXT), "--em-night": shadeHex(v, NIGHT) }) as React.CSSProperties;
  return (
    <div className="em" data-embed-root="">
      <script dangerouslySetInnerHTML={{ __html: THEME }} />
      <p className="em-where">{s.place} · {s.sector}</p>
      <div className="em-row">
        <b className="em-score" style={s.score === null ? undefined : cols(s.score)}>{s.score ?? "—"}</b>
        <div className="em-what"><span>Organisational Health</span><small>{s.score === null ? "Too few for a median" : `Median, out of 100 · ${s.when}`}</small>{s.stage && <small>{stageWords(s.stage)}</small>}</div>
      </div>
      {vs.length > 1 && (
        <svg className="em-spark" style={cols(vs[vs.length - 1])} viewBox="0 0 100 28" preserveAspectRatio="none" role="img" aria-label={`Organisational Health over time: from ${vs[0]} to ${vs[vs.length - 1]}`}>
          <polyline points={pts} fill="none" className="em-line" strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
        </svg>
      )}
      <p className="em-src">Source: <a href={shareUrl(slug)} target="_blank" rel="noopener">Pulsus Explore</a> · public data, no institution named</p>
    </div>
  );
}
