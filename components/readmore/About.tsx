// The content of About Explore and Understanding the scores, shared by the /about page and the app's Settings view
// (components/ReadMore.tsx), so the two can't drift apart.
import { GOV_NOTE, ORG_INPUTS, ORG_ENGAGEMENT_NOTE, ORG_NOTE } from "../../lib/atlas/orgHealth";
import { LENSES } from "../../lib/atlas/orgLayer";
import { LIFE } from "../States";

const RED = { color: "var(--pz-brand-ink, #d0284a)" };
const h2 = { marginTop: 28 };
/** What each of the map's three views shows, in plain words. */
const VIEW_SAYS: Record<string, string> = {
  ohi: "the headline score, Organisational Health.",
  fin: "each place's published financial score. Government agencies are greyed: financial measures aren't used for them yet.",
  ops: "Operational Health, from complaints data and, for US banks, operating signals.",
};

/** About Explore: what it is and why it matters. */
export function AboutBody() {
  return (
    <>
      <p>Explore is the free, public intelligence layer of Pulsus <span style={RED}>Platform</span>. It shows the health of organisations and sectors across countries and regions, using published financial and operational data.</p>
      <h2 className="pz-h3" style={h2}>About Pulsus <span style={RED}>Platform</span></h2>
      <p>Platform goes deeper: it reads your organisation through its own systems to show how it performs, operates and evolves.</p>
      <p style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.3, margin: "22px 0", paddingLeft: 14, borderLeft: "4px solid var(--pz-brand-ink, #d0284a)" }}>Explore looks across organisations. Platform looks within yours.</p>
      <p>Explore covers banks, credit unions, insurers, hospitals and government agencies today, country by country and, in the United States, state by state. Anyone can use it, with no account. It names no organisation: every figure is the median of a group. <a className="pz-link-btn" href="https://about.pulsus.tech/demo/?from=explore">See the Platform</a></p>
      <p>New tools: search by place and sector, see why a place&apos;s score moved, share or embed any card, and <a className="pz-link-btn" href="/score">score your own US bank</a> privately, in your browser.</p>

    </>
  );
}

/** Understanding the scores: what they mean, in plain words. How they are calculated is on /methodology. */
export function ScoresBody() {
  const momentum = ORG_INPUTS.filter((d) => d.side === "financial");
  return (
    <>
      <p>Every score is out of 100, with colours running from red at 0, through amber, to green at 100. A place&apos;s figure is the median of its organisations: the middle one, not an average a few outliers can pull.</p>
      <p><b>Organisational Health</b> is the headline. For US banks it is <b>momentum minus disorder</b>. Momentum is the financial side, built from {momentum.length} published measures: {momentum.map((d) => d.label.split(":")[0].toLowerCase()).join(", ").replace(/, ([^,]*)$/, " and $1")}. Disorder is the operational side: complaints, where the US consumer finance regulator publishes them for the bank. Where a bank has both, they count equally. {ORG_ENGAGEMENT_NOTE}</p>
      <p>For US credit unions and US hospitals it is <b>momentum alone</b>, read the same way from their own filings: for credit unions, growth, efficiency, delinquent loans and the net worth ratio (NCUA); for hospitals, revenue growth, cost to revenue, the equity ratio and days cash on hand (Medicare cost reports). {ORG_NOTE.momentum}</p>
      <p>Other groups have one side only today, so their Organisational Health is that side: financial data for banks elsewhere, other credit unions and insurers; operational measures for government agencies, where financial measures aren&apos;t used yet. A score from one side is not directly comparable with one that combines both. {GOV_NOTE}</p>
      <p><b>Financial Health</b> is the score from the financial figures regulators publish, shown on its own beside the headline. <b>Operational Health</b> is a separate score for banks, credit unions and insurers, from complaints data and, for US banks, operating signals (staff, offices and deposits). Each is read within comparable groups (for example, all US banks); sectors have their own measures, so comparisons across sectors are indicative.</p>
      <h3 className="pz-h3" style={{ marginTop: 18 }}>The five stages</h3>
      <p>Where an organisation stands, read from its own run of scores over at least three years. Cards show how many in a place sit in each, never which ones.</p>
      <ul>{LIFE.map((s) => <li key={s.label}><b>{s.label}</b>: {s.say}.</li>)}</ul>
      <h3 className="pz-h3" style={{ marginTop: 18 }}>The map&apos;s three views</h3>
      <ul>{LENSES.map((x) => <li key={x.id}><b>{x.label}</b>: {VIEW_SAYS[x.id]}</li>)}</ul>
      <p>How each score is calculated: <a className="pz-link-btn" href="/methodology">Methodology</a>. Where the figures come from, and their licences: <a className="pz-link-btn" href="/sources">Data sources &amp; licences</a>.</p>
    </>
  );
}

/** The closing line of the /about page. */
export function AboutFoot() {
  return (
      <p className="pz-muted" style={{ marginTop: 24 }}>Scores are calculated by Pulsus from published regulatory and complaints data. They are not official regulatory ratings. Pulsus <span style={RED}>Platform</span> · Explore · © 2026 Tumblehill Holdings LLC.</p>
  );
}
