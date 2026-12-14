import type { Metadata } from "next";
import operational from "../../lib/atlas/data/operational.json";
import { APE_BAND_MEDIAN, GROUP_WEIGHTS, OP_BUFFER, INDICATORS, MIN_COMPLAINTS, MIN_INDICATORS, MIN_OP_INDICATORS, NAMED_ON_PLATFORM, OPS_SOURCES, OP_INDICATORS, OP_SOURCE, RANGES, SIZE_BANDS, US_TIMELY_PERCENTILES, type OpsPublic, type OpsSectorKey } from "../../lib/atlas/operational";
import brBanks from "../../lib/atlas/data/br-banks.json";
import euInsurers from "../../lib/atlas/data/eu-insurers.json";
import { BAND_LABEL, BROAD_MIN, RANK_MIN, SHOW_MIN, bandOf, sampleText } from "../../lib/atlas/bands";
import PageLd from "../../components/PageLd";
import { ORG_CUTS, ORG_ENGAGEMENT_NOTE, ORG_INPUTS, ORG_MIN_FINANCIAL, ORG_NOTE, ORG_SIDE_WEIGHTS, ORG_TEST } from "../../lib/atlas/orgHealth";

const TITLE = "Operational Health: method and sources · Pulsus Platform · Explore";
const DESCRIPTION = "The Pulsus Operational Health Score is a reading, out of 100, of how a bank, credit union or insurer handles complaints, from complaints data that its regulator publishes by firm, and, for US banks, of operating signals from FDIC call reports.";
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/methodology" },
  openGraph: { type: "article", url: "/methodology", siteName: "Pulsus Explore", title: TITLE, description: DESCRIPTION, locale: "en_GB", images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/opengraph-image"] },
};
export const dynamic = "force-static";

const pub = operational as unknown as OpsPublic;
const usBanks = pub.usBanks;
const PLATFORM = (process.env.NEXT_PUBLIC_PLATFORM_URL || "https://executive.pulsus.tech").replace(/\/+$/, "");
const BR_ATTRIBUTION = brBanks.licence.attribution;
const EIOPA = euInsurers.terms;
const RED = { color: "var(--pz-brand-ink, #d0284a)" };
const th = { textAlign: "left" as const, padding: "6px 8px", borderBottom: "1px solid var(--pz-line, #d6dcec)", fontSize: 13 };
const h2 = { marginTop: 26 };
const td = { padding: "6px 8px", borderBottom: "1px solid var(--pz-line, #d6dcec)", fontSize: 14, verticalAlign: "top" as const };

// Operational Health, in full: every indicator, range, weight, rule and source,
// so anyone can rebuild a score from the publishers' own files.
export default function Methodology() {
  const w = Object.fromEntries(INDICATORS.map((d) => [d.id, d.weight])) as Record<string, number>;
  const pct = (x: number) => `${Math.round((x / (w.rate + w.timely)) * 100)}%`;
  const median = (n: number) => `median of the ${n} ${n === 1 ? "institution" : "institutions"} with a score`;
  const groups: [string, string, string | null][] = [["US banks", "840", "banks"], ["US credit unions", "840", "credit-unions"], ["UK banks", "826", "banks"], ["UK insurers", "826", "insurance"]];
  const usB = pub.groups["840"]?.banks;
  const nat = usBanks.national;
  const states = Object.entries(usBanks.regions);
  const basis = (b: { n: number; median?: number; hidden?: true } | undefined, what: string) => (!b ? `${what}: none` : b.hidden || b.median === undefined ? `${what}: ${b.n.toLocaleString("en-US")} banks, too few for a median` : `${what}: the median of ${b.n.toLocaleString("en-US")} banks is ${b.median}`);
  const opW = OP_INDICATORS.map((d) => d.weight).reduce((a, b) => a + b, 0);
  const hist = pub.history;
  const persist = hist?.operating.persistence ?? [];
  const mon = (p: string) => new Date(`${p}-01T00:00:00Z`).toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
  const half = (p: string) => `${p.slice(0, 4)} ${p.endsWith("06") ? "H1" : "H2"}`;
  return (
    <main className="pz pz-xp-page"><PageLd path="/methodology" name={TITLE} description={DESCRIPTION} /><div className="pz-main pz-xp-main" style={{ maxWidth: 820 }}>
      <p className="pz-eyebrow"><a className="pz-link-btn" href="/">← Explore</a></p>
      <h1>Operational Health: how it&apos;s calculated</h1>
      <p className="pz-muted">Data built {operational.built}. Every figure here comes from the publishers&apos; own files; nothing is estimated.</p>

      <h2 className="pz-h3" style={h2}>What it is</h2>
      <p>The Pulsus Operational Health Score is a reading, out of 100, of how a bank, credit union or insurer handles complaints, from complaints data that its regulator publishes by firm. For US banks it also reads <a className="pz-link-btn" href="#operating">operating signals from regulatory filings</a>: staff, assets per employee, offices and core deposits. It is calculated by the published formula below, the same for every institution. It is one of the two sides of Organisational Health, beside Financial Health (from regulators&apos; financial indicators): <a className="pz-link-btn" href="#organisational">how the two are combined</a>.</p>
      <p><b>Scores compare institutions within the same country only.</b> The US and UK figures come from different regulators, measure complaints differently and cover different periods, so a US score and a UK score are never ranked, sorted or compared together.</p>
      <p>Complaints received are not findings of wrongdoing, and complaints data describes one part of how an institution operates, not all of it. Scores are calculated by Pulsus from published complaints data. They are not official regulatory ratings.</p>

      <h2 className="pz-h3" style={h2}>Complaints: the indicators and their weights</h2>
      <div style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead><tr><th style={th}>Indicator</th><th style={th}>Weight</th><th style={th}>United States (CFPB)</th><th style={th}>United Kingdom (FCA)</th></tr></thead>
          <tbody>
            <tr><td style={td}>Complaints received, relative to size</td><td style={td}>{w.rate}</td><td style={td}>Complaints received in the year per $1bn of total assets (FDIC, September 2026; NCUA, June 2026)</td><td style={td}>Complaints opened per 1,000 accounts or policies, from the FCA&apos;s own context data, across the firm&apos;s products</td></tr>
            <tr><td style={td}>Complaints handled in time</td><td style={td}>{w.timely}</td><td style={td}>Share of complaints with a timely company response</td><td style={td}>Share of complaints closed within 8 weeks (within 3 days, plus after 3 days but within 8 weeks)</td></tr>
            <tr><td style={td}>Scam losses reimbursed</td><td style={td}>{w.scam}</td><td style={td} colSpan={2}>Not used yet: no per-firm source is free to reuse (see Sources)</td></tr>
          </tbody>
        </table>
      </div>
      <p>Each indicator is read against a fixed range, the same for every institution, giving a reading from 0 to 100:</p>
      <ul>{INDICATORS.map((d) => <li key={d.id}><b>{d.label}</b> ({d.better} is stronger): {d.reads}</li>)}</ul>
      <p>The score is the weighted mean of the readings an institution has. When an indicator is not published for it, its weight is shared among the others in proportion. Scam reimbursement has no free per-firm source yet, so today every score, US and UK, is read {pct(w.rate)} on its complaint rate and {pct(w.timely)} on timeliness. Those are simply the weights after the missing indicator&apos;s share is redistributed: they are not extra evidence for either indicator, and they do not make the score more certain. The ranges&apos; fixed points: US complaint rate {RANGES.cfpb.rate.best} {RANGES.cfpb.rate.unit} scores 100; UK {RANGES.fca.rate.best} {RANGES.fca.rate.unit} scores 100.</p>
      <p><b>The US timeliness range</b>, {RANGES.cfpb.timely.zero}% to {RANGES.cfpb.timely.full}%, is a documented judgment, checked against the data: among the US institutions with a score, the {US_TIMELY_PERCENTILES[0]}th percentile of the timely-response rate was 97.1% and the {US_TIMELY_PERCENTILES[1]}th was 100%. Most US institutions respond on time to nearly every complaint, so the range is narrow; it is kept wider than that spread, so one point below 100% costs 10 points rather than 20, and every observed rate sits inside it. It is a fixed constant, the same for every institution, and is reviewed once a year when the period moves on.</p>
      <p><b>Complaints upheld by the firm</b> (the share of complaints a firm agreed were justified, which the FCA publishes and the CFPB does not) is not part of the score. Counting a low upheld rate as good would reward a firm for rejecting complaints. It is shown beside a UK institution&apos;s score, labelled as information only, not scored.</p>

      <h2 className="pz-h3" style={h2} id="operating">Operating signals, from regulatory filings (US banks)</h2>
      <p><b>What they show.</b> These signals show how a bank is run: whether it is keeping its staff, whether its staffing fits its size, whether it is keeping its offices, and whether its customers&apos; deposits are staying or leaving. They are operating-capacity and franchise signals. They are <b>not</b> a measure of service quality, and they say nothing about how a bank treats a customer.</p>
      <p><b>Whose calculation.</b> The signals, their levels and the score are Pulsus&apos;s own calculation from the FDIC&apos;s public data. They are not FDIC figures or ratings, and the FDIC does not endorse them. Pulsus is not affiliated with the FDIC, and uses no FDIC logo or branding.</p>
      <p>Each is a figure every FDIC-insured bank files in its quarterly call report ({OP_SOURCE.fields}), read over the year: {usBanks.period}. Each is read against fixed levels, in a straight line from 0 at the bad level to 100 at the good level, as the complaints indicators are, and the readings are averaged with equal weights ({OP_INDICATORS.map((d) => `${d.label.toLowerCase()} ${Math.round((d.weight / opW) * 100)}`).join(", ")}). A bank needs at least {MIN_OP_INDICATORS} of the {OP_INDICATORS.length} for the group to be scored.</p>
      <div style={{ overflowX: "auto" }}>
        <table style={{ borderCollapse: "collapse", width: "100%" }}>
          <thead><tr><th style={th}>Signal</th><th style={th}>Reads 100</th><th style={th}>Reads 0</th><th style={th}>Weight in the group</th></tr></thead>
          <tbody>{OP_INDICATORS.map((d) => <tr key={d.id}><td style={td}>{d.label}</td><td style={td}>{d.better === "near" ? `within ${d.good}× of its band's median, either way` : `${d.good}% or more`}</td><td style={td}>{d.better === "near" ? `${d.bad}× or more away, either way` : `${d.bad}% or less`}</td><td style={td}>{Math.round((d.weight / opW) * 100)}%</td></tr>)}</tbody>
        </table>
      </div>
      <p><b>The levels are Pulsus&apos;s own.</b> They are not regulatory norms, targets or industry standards. Each was chosen from the spread of the same figures for the banks Explore reads, every quarter from September 2021 to September 2026, and is fixed, so every bank is read against the same levels; they are reviewed once a year.</p>
      <ul>{OP_INDICATORS.map((d) => <li key={d.id}><b>{d.label}.</b> {d.reads} <i>Why these levels:</i> {d.why}</li>)}</ul>
      <p>The size bands, by total assets, and their fixed medians of assets per employee: {SIZE_BANDS.map((b) => `${b.label}, $${APE_BAND_MEDIAN[b.id].toFixed(2)}m`).join("; ")}.</p>
      <p><b>Mergers and sales</b> move these figures too: a bank that buys another gains staff, offices and deposits, and one that sells branches loses them. Growth reads no higher than holding steady, so an acquisition is not counted as strength; a sale can read as a fall. The FDIC&apos;s dated records of branch openings (change code 711) and closings (721) in the same year are shown beside the signals, for context only: they are not scored.</p>
      <p><b>What is left out.</b> Loans past due, and every figure in the financial score (return on assets and equity, the efficiency ratio and its parts, noncurrent loans, charge-offs, the leverage ratio, uninsured deposits): they are financial measures, read in Financial Health, so nothing is counted on both sides of Organisational Health.</p>

      <h2 className="pz-h3" style={h2}>How the two groups combine</h2>
      <p>A US bank with complaints data keeps its complaints indicators, in their own {INDICATORS[0].weight} : {INDICATORS[1].weight} balance, and adds the operating signals: the complaints group counts for {GROUP_WEIGHTS.complaints}% of its score and the operating group for {GROUP_WEIGHTS.operating}%. A bank with too few complaints is scored on the operating signals alone, and its card says so. UK firms and US credit unions have no operating signals in Explore yet, so their scores are complaints alone.</p>
      <p>Today, of the {(usB?.n ?? 0).toLocaleString("en-US")} US banks with a score, {(usB?.both ?? 0).toLocaleString("en-US")} are read from both groups and {(usB?.operatingOnly ?? 0).toLocaleString("en-US")} from operating signals alone. Explore never puts the two groups together into one headline for a place: every US card shows them side by side. Across every US bank Explore reads ({nat.read.toLocaleString("en-US")}), {basis(nat.complaints, "from complaints data")}; {basis(nat.operating, "from operating signals (FDIC filings)")}. Most banks hold their staff, offices and deposits over a year, so most read high: the group is built to show a bank that is shrinking, not to rank banks that are not.</p>

      <h2 className="pz-h3" style={h2} id="organisational">Organisational Health: momentum minus disorder</h2>
      <p><b>Organisational Health</b>, the headline on Explore&apos;s front page and on the US bank cards and map, is read for each US bank as <b>momentum minus disorder</b>, with its stage (Growth, Stability, Drift, Decay, Renewal) read by the same engine as every other stage in Explore. Momentum is the financial side and disorder the operational side; where a bank has both, they carry equal weight ({ORG_SIDE_WEIGHTS.financial} : {ORG_SIDE_WEIGHTS.operational}):</p>
      <ul>{ORG_INPUTS.map((d) => <li key={d.id}><b>{d.side === "financial" ? "Momentum" : "Disorder"}</b>: {d.label}; {d.better} is {d.side === "financial" ? "stronger" : "better"} ({d.source}).</li>)}</ul>
      <p><b>A fixed reference.</b> Each input is read against one fixed reference, the same for every bank and every quarter: its median and spread over every US bank-quarter from 2006 to 2014 (complaints against 2012–2014, the earliest years the CFPB published, ending with the same 2014 as the other measures: the matched banks' complaints over 12 months per $1bn of total assets, on a log scale). That gives each input a reading from 0 to 1, so no single figure swamps the others, and a bank&apos;s reading moves with its own figures, not with other banks&apos; that quarter. Momentum is the average of the financial readings (at least {ORG_MIN_FINANCIAL} of the 4); a bank with complaints data is read 100 × (half momentum + half the opposite of disorder), and a bank without it on momentum alone, 100 × momentum. {ORG_ENGAGEMENT_NOTE}</p>
      <p><b>Stages.</b> Each bank&apos;s stage is read from the rolling four-quarter average of its readings: healthy from {ORG_CUTS.healthy}, weak below {ORG_CUTS.weak} (the middle and the lowest 15% of surviving banks&apos; readings in 2008–2014), with the engine&apos;s own rules for which way a bank is moving, and a stage changes only when the reading moves clearly past the line.{pub.org ? <> Today ({mon(pub.org.asOf)}), the median US bank reads {pub.org.national.median} ({pub.org.national.n.toLocaleString("en-US")} banks).{pub.org.persistence.length ? <> Of the banks with a stage at two consecutive quarter ends, {pub.org.persistence.map((x) => `${Math.round((100 * x.kept) / x.n)}%`).join(", ")} kept it over the last four quarters.</> : null}</> : null}</p>
      <p><b>How it was tested.</b> The reference, the stage lines and the flag level were set on US bank failures from 2008 to 2014 only. Tested on {ORG_TEST.failures} US bank failures from {ORG_TEST.from} to {ORG_TEST.to} that were not used to set it up, it placed a bank that later failed below a similar surviving bank {Math.round(ORG_TEST.auc1 * 100)}% of the time one quarter before failure (for the {ORG_TEST.failedAt1} with figures that quarter), and flagged them a median of {ORG_TEST.warning} quarters ahead; about {Math.round(ORG_TEST.falseAlarm * 100)}% of similar surviving banks were also flagged. None of those banks had complaints data, so the test reads momentum. A test on past failures says how the score has behaved, not how it will.</p>
      <p><b>Financial Health and Operational Health are still shown separately</b>, as published, under the headline and on every card: Financial Health from the financial figures regulators publish (capital, profitability, loan quality and costs), and Operational Health from complaints data and operating signals, above.</p>
      <p><b>Three views on the map.</b> The map&apos;s switch offers Organisational (this headline score, the default), Financial (each place&apos;s published financial score, as the map showed it before; places with no financial data, such as government agencies, are greyed) and Operational (complaints data and, for US banks, operating signals).</p>
      <p><b>One side only.</b> Momentum is read from FDIC call reports, so it covers US banks only. Every other group is read on the side it has, alone, with a short note: government agencies on their published operational measures (&ldquo;{ORG_NOTE.operational}&rdquo;), the rest on financial data (&ldquo;{ORG_NOTE.financial}&rdquo;). The front page&apos;s headline weights each group by its number of organisations. Explore names no bank: these are medians and counts of places only.</p>
      <h2 className="pz-h3" style={h2}>Who gets a score</h2>
      <p>The complaints group needs at least {MIN_COMPLAINTS} complaints in the period and at least {MIN_INDICATORS} indicators; the operating group needs at least {MIN_OP_INDICATORS} of its {OP_INDICATORS.length} signals. An institution with neither shows “—” with the reason.</p>

      <h2 className="pz-h3" style={h2} id="sample">How many institutions stand behind a median</h2>
      <p>Every median in Explore, for Operational Health and Organisational Health alike, is labelled with how many institutions it describes, in four bands. (In the All sectors view, a place&apos;s figure is each sector&apos;s median weighted by its number of organisations, with the same count.) The bands describe sample size only; they are not confidence levels or a statistical test.</p>
      <ul>
        <li><b>{BAND_LABEL.insufficient}</b>: 1 to {SHOW_MIN - 1}. No median is shown, only the count (for example, “6 institutions — too few for an average”). Too few for a fair median, and too few to be sure no single institution could be picked out.</li>
        <li><b>{BAND_LABEL.limited}</b>: {SHOW_MIN} to {RANK_MIN - 1}. The median is shown, labelled, and drawn lighter on the map. It is not ranked, put in order of highest or lowest, or compared with other groups or with a single institution: one institution can still move it a long way.</li>
        <li><b>{BAND_LABEL.moderate}</b>: {RANK_MIN} to {BROAD_MIN - 1}. The median is shown, ranked and compared. {RANK_MIN} is a practical floor for ranking, chosen so one institution moves a median less; it is not a point of statistical validity.</li>
        <li><b>{BAND_LABEL.broad}</b>: {BROAD_MIN} or more.</li>
      </ul>
      <p>Organisational Health&apos;s financial figures name no institution: a group&apos;s figures are medians, and no group of fewer than {SHOW_MIN} shows a figure. That lowers the risk that one institution&apos;s figures can be worked out, but it does not guarantee anonymity: many of these institutions are well known, and their regulators publish their figures by name.</p>
      <p>Where a place&apos;s Operational Health is shown, it is the median of the institutions there with a score, and is labelled with that count. For the United States, as for the United Kingdom, a country&apos;s figure is from complaints data:</p>
      <ul>{groups.map(([name, c, s]) => { const g0 = pub.groups[c]?.[(s || "all") as OpsSectorKey]; const cb = c === "840" ? g0?.complaintsBasis : undefined;
        const g = g0 && cb ? { ...g0, n: cb.n, hidden: !!cb.hidden, median: cb.median } : g0; return g ? <li key={name}>{name}: {g.n.toLocaleString("en-US")} scored{cb ? " from complaints data" : ""} of {g.listed.toLocaleString("en-US")} · {g.hidden ? sampleText(g.n, "scored") : `${BAND_LABEL[bandOf(g.n)]}; ${median(g.n)}: ${g.median}`}.</li> : null; })}</ul>
      <p>For US banks, the map&apos;s cards show the whole country and each state on the two bases, side by side and never blended, naming no bank. Nationally, {basis(nat.complaints, "from complaints data")}; {basis(nat.operating, "from operating signals (FDIC filings)")}. The map colours each state by its operating-signals median, the only basis with enough banks in most states: {states.filter(([, g]) => g.operating && !g.operating.hidden).length} of {states.length} states and territories have enough for a median; the rest show only the count. {states.filter(([, g]) => g.complaints && !g.complaints.hidden).length ? `${states.filter(([, g]) => g.complaints && !g.complaints.hidden).length} have enough banks with complaints data for a median of their own.` : "No state has enough banks with complaints data for a median of its own, so each state card shows that count only."}</p>
      <p>UK coverage is limited: the FCA publishes firm-level figures only for firms above its reporting threshold (500 or more complaints in the six months), so smaller UK firms are not included, and some groups report their firms&apos; complaints together in one return, so one firm&apos;s figures can include others in its group.</p>
      <p>Colours follow the same continuous scale as Organisational Health: red at 0, amber at 50, green at 100, with no bands or categories.</p>

      <h2 className="pz-h3" style={h2} id="states">Where they stand</h2>
      <p>As for Organisational Health, Operational Health cards show how many institutions sit in each state (Growth, Stability, Renewal, Drift, Decay) and the average chance of each state at the next reading. Each institution&apos;s score is rebuilt for every past period with the same formula and fixed levels as today{hist ? <> (US banks&apos; operating signals each quarter, {mon(hist.operating.from)} to {mon(hist.operating.to)}; their complaints over the 12 months to each quarter&apos;s end, {mon(hist.complaints.from)} to {mon(hist.complaints.to)}{hist.uk ? <>; UK firms&apos; complaints each half-year, {half(hist.uk.from)} to {half(hist.uk.to)}</> : null})</> : null}, and its own run of scores is read by the same engine that reads Organisational Health. An institution needs a score today and at least three years of readings; a group needs at least {RANK_MIN} of them, and the two bases are shown apart, never blended. Limits: the operating signals flag banks that are shrinking or stretched, and most banks read high, so most sit in Stability, and Growth there means a bank recovering towards its usual level, not a bank expanding. Complaints history covers only the larger banks the CFPB names, so it gives states for the country as a whole, not for each state; banks and firms are followed under today&apos;s names, so one that changed its name or merged is read from when its present name begins. Counts only: no institution is named. <b>Operating states use a rolling four-quarter average.</b> Read quarter by quarter, the operating-signal states mostly tracked small changes (about half of banks kept their state from one quarter to the next), so each signal is averaged over the quarter and the three before it, rolling each quarter, and the average is scored by the same formula; the score shown today is still the latest year&apos;s. A bank&apos;s operating state also changes only when its score sits at least {OP_BUFFER} points past the boundary, so a bank sitting on a boundary does not flip back and forth.{persist.length ? <> Of the banks with an operating state at two consecutive quarter ends, {persist.map((x) => `${Math.round((100 * x.kept) / x.n)}% (${mon(x.from)} to ${mon(x.to)})`).join(", ")} kept it.</> : null}</p>

      <h2 className="pz-h3" style={h2} id="names">Names: on Pulsus Platform, not on Explore</h2>
      <p><b>Explore names no institution.</b> Every Operational Health figure here is the median of a group (a country and sector, or a US state&apos;s banks), and a group of fewer than {SHOW_MIN} shows only its count. {NAMED_ON_PLATFORM} <a className="pz-link-btn" href={`${PLATFORM}/login`}>Sign in</a> · <a className="pz-link-btn" href="https://about.pulsus.tech/demo/?from=explore">See the Platform</a></p>
      <p>Which institutions the medians are read from:</p>
      <p><b>United States.</b> A company in the CFPB&apos;s data is counted only when it matches, reliably, a bank or credit union that Explore reads: the same legal name as one FDIC-insured bank of $10bn or more (the CFPB publishes complaints about banks of that size), with its FDIC certificate; or a listed holding company that the FDIC records show has exactly one bank of $10bn or more, with the FDIC&apos;s holding company identifier; or the same name as one NCUA-insured credit union of $10bn or more, with its charter number. Holding companies with more than one such bank are not matched. A holding company&apos;s complaints can include its other businesses. Companies that do not match are not counted. Every other FDIC-insured bank Explore reads is counted from its operating signals alone.</p>
      <p><b>United Kingdom.</b> Banks and building societies, and insurers (by name, with most of their complaints about insurance or pensions), from the FCA&apos;s firm-level data, which covers firms reporting 500 or more complaints in six months. They are UK legal entities as the FCA names them; none is merged with the European Banking Authority&apos;s list of EU banking groups. Consumer credit complaints, which the FCA publishes separately, are not included.</p>

      <h2 className="pz-h3" style={h2}>The publishers&apos; caveats</h2>
      {OPS_SOURCES.filter((s) => s.used).map((s) => <blockquote key={s.id} style={{ margin: "8px 0", paddingLeft: 12, borderLeft: "3px solid #d99a12" }}>{s.caveat}</blockquote>)}

      <h2 className="pz-h3" style={h2} id="sources">Sources and licences</h2>
      {OPS_SOURCES.map((s) => (
        <div key={s.id} style={{ margin: "10px 0 14px" }}>
          <p style={{ margin: 0 }}><b>{s.publisher}: {s.dataset}</b> · {s.used ? "used" : "not used"}</p>
          <p style={{ margin: "2px 0" }}>Licence: <a className="pz-link-btn" href={s.licenceUrl}>{s.licence}</a> (checked on the publisher&apos;s own pages, {s.checked}). <a className="pz-link-btn" href={s.url}>Source</a></p>
          {s.used ? <p style={{ margin: "2px 0" }}>Attribution: {s.attribution}{s.period ? ` Period: ${s.period}.` : ""}</p> : <p style={{ margin: "2px 0" }}>{s.why}</p>}
        </div>
      ))}
      <div style={{ margin: "10px 0 14px" }}>
        <p style={{ margin: 0 }}><b>{OP_SOURCE.publisher}: {OP_SOURCE.dataset}</b> · used, for the operating signals</p>
        <p style={{ margin: "2px 0" }}>Licence: <a className="pz-link-btn" href={OP_SOURCE.licenceUrl}>{OP_SOURCE.licence}</a> (checked {OP_SOURCE.checked}). <a className="pz-link-btn" href={OP_SOURCE.url}>Source</a></p>
        <p style={{ margin: "2px 0" }}>{OP_SOURCE.attribution} No FDIC logo or branding is used. Period: {usBanks.period}.</p>
      </div>
      <p>The size measures for US institutions come from the FDIC (BankFind Suite) and the NCUA (call reports), public US government data, as used throughout Explore.</p>
      <p>Organisational Health in Brazil (financial figures, not Operational Health): {BR_ATTRIBUTION} The Brazil layer data published by Explore is made available under the <a className="pz-link-btn" href="https://opendatacommons.org/licenses/odbl/1-0/">Open Database License (ODbL) 1.0</a>; <a className="pz-link-btn" href="/data/brazil">download it</a>. <a className="pz-link-btn" href="/technology#licences">More on the sources →</a></p>

      <p>Organisational Health for European insurance (financial figures, not Operational Health) is a <b>country-level reading</b>: each country is read from the totals EIOPA publishes for all its reporting insurance and reinsurance undertakings, not from each insurer, so it is not a median of institutions and is never ranked, compared or counted in any median. {EIOPA.acknowledgement} · {EIOPA.disclaimer} {EIOPA.free} <a className="pz-link-btn" href={EIOPA.url}>EIOPA legal notice</a>. <a className="pz-link-btn" href="/technology#totals">Country-level readings and their limits →</a></p>

      <h2 className="pz-h3" style={h2}>Reproducible from the raw files</h2>
      <p>The publishers&apos; files are kept as served, with their SHA-256 fingerprints, and the build reads only them. Tests rebuild several institutions&apos; indicators from those files (the CFPB&apos;s complaint records, and the FCA&apos;s per-product figures) and check them against the publishers&apos; own totals.</p>
      <ul style={{ fontSize: 13 }}>{Object.entries(operational.raw).map(([f, h]) => <li key={f}><code>{f}</code> · <code>{String(h).slice(0, 16)}…</code></li>)}</ul>

      <p className="pz-muted" style={{ marginTop: 24 }}>Pulsus <span style={RED}>Platform</span> · Explore · © 2026 Tumblehill Holdings LLC. Not affiliated with or endorsed by any regulator named here. They are not official regulatory ratings.</p>
    </div></main>
  );
}
