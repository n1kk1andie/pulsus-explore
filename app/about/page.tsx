import type { Metadata } from "next";
import PageLd from "../../components/PageLd";
import AboutNav from "../../components/AboutNav";
import { GOV_NOTE, ORG_INPUTS, ORG_ENGAGEMENT_NOTE } from "../../lib/atlas/orgHealth";
import { LENSES } from "../../lib/atlas/orgLayer";
import { LIFE } from "../../components/States";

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

const RED = { color: "var(--pz-brand-ink, #d0284a)" };
const h2 = { marginTop: 28 };
/** What each of the map's three views shows, in plain words. */
const VIEW_SAYS: Record<string, string> = {
  ohi: "the headline score, Organisational Health.",
  fin: "each place's published financial score. Government agencies are greyed: financial measures aren't used for them yet.",
  ops: "Operational Health, from complaints data and, for US banks, operating signals.",
};

// About Explore: what it is and why it matters, then what the scores mean. How they are calculated is on /methodology;
// where the figures come from, on /sources.
export default function About() {
  const momentum = ORG_INPUTS.filter((d) => d.side === "financial");
  return (
    <main className="pz pz-xp-page"><PageLd path="/about" name={TITLE} description={DESCRIPTION} /><div className="pz-main pz-xp-main" style={{ maxWidth: 760 }}>
      <p className="pz-eyebrow"><a className="pz-link-btn" href="/">← Explore</a></p>
      <h1>About Pulsus Explore</h1>
      <AboutNav here="/about" />
      <p>Explore is the free, public intelligence layer of Pulsus <span style={RED}>Platform</span>. It shows the health of organisations and sectors across countries and regions, using published financial and operational data.</p>
      <h2 className="pz-h3" style={h2}>About Pulsus <span style={RED}>Platform</span></h2>
      <p>Platform goes deeper: it reads your organisation through its own systems to show how it performs, operates and evolves.</p>
      <p style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.3, margin: "22px 0", paddingLeft: 14, borderLeft: "4px solid var(--pz-brand-ink, #d0284a)" }}>Explore looks across organisations. Platform looks within yours.</p>
      <p>Explore covers banks, credit unions, insurers, hospitals and government agencies today, country by country and, in the United States, state by state. Anyone can use it, with no account. It names no organisation: every figure is the median of a group. <a className="pz-link-btn" href="https://about.pulsus.tech/demo/?from=explore">See the Platform</a></p>

      <h2 className="pz-h3" style={h2} id="scores">Understanding the scores</h2>
      <p>Every score is out of 100, with colours running from red at 0, through amber, to green at 100. A place&apos;s figure is the median of its organisations: the middle one, not an average a few outliers can pull.</p>
      <p><b>Organisational Health</b> is the headline. For US banks it is <b>momentum minus disorder</b>. Momentum is the financial side, built from {momentum.length} published measures: {momentum.map((d) => d.label.split(":")[0].toLowerCase()).join(", ").replace(/, ([^,]*)$/, " and $1")}. Disorder is the operational side: complaints, where the US consumer finance regulator publishes them for the bank. Where a bank has both, they count equally. {ORG_ENGAGEMENT_NOTE}</p>
      <p>Other groups have one side only today, so their Organisational Health is that side: financial data for banks elsewhere, credit unions, insurers and hospitals; operational measures for government agencies, where financial measures aren&apos;t used yet. A score from one side is not directly comparable with one that combines both. {GOV_NOTE}</p>
      <p><b>Financial Health</b> is the score from the financial figures regulators publish, shown on its own beside the headline. <b>Operational Health</b> is a separate score for banks, credit unions and insurers, from complaints data and, for US banks, operating signals (staff, offices and deposits). Each is read within comparable groups (for example, all US banks); sectors have their own measures, so comparisons across sectors are indicative.</p>
      <h3 className="pz-h3" style={{ marginTop: 18 }}>The five stages</h3>
      <p>Where an organisation stands, read from its own run of scores over at least three years. Cards show how many in a place sit in each, never which ones.</p>
      <ul>{LIFE.map((s) => <li key={s.id}><b>{s.label}</b>: {s.say}.</li>)}</ul>
      <h3 className="pz-h3" style={{ marginTop: 18 }}>The map&apos;s three views</h3>
      <ul>{LENSES.map((x) => <li key={x.id}><b>{x.label}</b>: {VIEW_SAYS[x.id]}</li>)}</ul>
      <p>How each score is calculated: <a className="pz-link-btn" href="/methodology">Methodology</a>. Where the figures come from, and their licences: <a className="pz-link-btn" href="/sources">Data sources &amp; licences</a>.</p>
      <p className="pz-muted" style={{ marginTop: 24 }}>Scores are calculated by Pulsus from published regulatory and complaints data. They are not official regulatory ratings. Pulsus <span style={RED}>Platform</span> · Explore · © 2026 Tumblehill Holdings LLC.</p>
    </div></main>
  );
}
