// The content of Methodology, shared by the /methodology page and the app's Settings view (components/ReadMore.tsx), so the two
// can't drift apart: an opening, then each section under its heading, then a closing line.
import operational from "../../lib/atlas/data/operational.json";
import { APE_BAND_MEDIAN, GROUP_WEIGHTS, OP_BUFFER, INDICATORS, MIN_COMPLAINTS, MIN_INDICATORS, MIN_OP_INDICATORS, NAMED_ON_PLATFORM, OPS_SOURCES, OP_INDICATORS, OP_SOURCE, RANGES, SIZE_BANDS, US_TIMELY_PERCENTILES, type OpsPublic, type OpsSectorKey } from "../../lib/atlas/operational";
import { BAND_LABEL, BROAD_MIN, RANK_MIN, SHOW_MIN, bandOf, sampleText } from "../../lib/atlas/bands";
import { GOV_NOTE, ORG_CUTS, ORG_ENGAGEMENT_NOTE, ORG_INPUTS, ORG_MIN_FINANCIAL, ORG_NOTE, ORG_SECTORS, ORG_SIDE_WEIGHTS, ORG_STAGE_FLOOR, ORG_TEST } from "../../lib/atlas/orgHealth";
import { ORG_TRACK_SECTORS, STEADY_METHOD, STEADY_SECTORS, TRACK_DESIGN, TRACK_NAME, floorSentence, noWarningOf, steadyChanges, steadySentence } from "../../lib/atlas/trackRecord";
import { HEALTH_BAND, STAGE_CYCLE, stageLabel } from "../../lib/atlas/stages";
import type { ReadContent } from "./types";

const pub = operational as unknown as OpsPublic;
const usBanks = pub.usBanks;
const PLATFORM = (process.env.NEXT_PUBLIC_PLATFORM_URL || "https://executive.pulsus.tech").replace(/\/+$/, "");
const RED = { color: "var(--pz-brand-ink, #d0284a)" };
const th = { textAlign: "left" as const, padding: "6px 8px", borderBottom: "1px solid var(--pz-line, #d6dcec)", fontSize: 13 };
const td = { padding: "6px 8px", borderBottom: "1px solid var(--pz-line, #d6dcec)", fontSize: 14, verticalAlign: "top" as const };

// Operational Health, in full: every indicator, range, weight, rule and source,
// so anyone can rebuild a score from the publishers' own files.
export function methodologyContent(): ReadContent {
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
  return {
    intro: (
      <>
      <p>How Organisational Health, Financial Health and Operational Health are calculated, weighted and checked, and their limits. What the scores mean, in plain words: <a className="pz-link-btn" href="/about#scores">Understanding the scores</a>. Where the figures come from: <a className="pz-link-btn" href="/sources">Data sources &amp; licences</a>.</p>
      <p className="pz-muted">Data built {operational.built}. Every figure here comes from the publishers&apos; own files; nothing is estimated.</p>
      </>
    ),
    sections: [
      { id: "what", title: <>What it is</>, body: (
        <>
      <p>The Pulsus Operational Health Score is a reading, out of 100, of how a bank, credit union or insurer handles complaints, from complaints data that its regulator publishes by firm. For US banks it also reads <a className="pz-link-btn" href="/methodology#operating">operating signals from regulatory filings</a>: staff, assets per employee, offices and core deposits. It is calculated by the published formula below, the same for every institution from the same source. It is one of the two sides of Organisational Health, beside Financial Health (from regulators&apos; financial indicators): <a className="pz-link-btn" href="/methodology#organisational">how the two are combined</a>.</p>
      <p><b>Scores compare institutions within the same country only.</b> The US and UK figures come from different regulators, measure complaints differently and cover different periods, so a US score and a UK score are never ranked, sorted or compared together.</p>
      <p>Complaints received are not findings of wrongdoing, and complaints data describes one part of how an institution operates, not all of it. Scores are calculated by Pulsus from published complaints data. They are not official regulatory ratings.</p>
        </>
      ) },
      { id: "complaints", title: <>Complaints: the indicators and their weights</>, body: (
        <>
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
      <p>Each indicator is read against a fixed range, the same for every institution from the same source, giving a reading from 0 to 100:</p>
      <ul>{INDICATORS.map((d) => <li key={d.id}><b>{d.label}</b> ({d.better} is stronger): {d.reads}</li>)}</ul>
      <p>The score is the weighted mean of the readings an institution has. When an indicator is not published for it, its weight is shared among the others in proportion. Scam reimbursement has no free per-firm source yet, so today every score, US and UK, is read {pct(w.rate)} on its complaint rate and {pct(w.timely)} on timeliness. Those are simply the weights after the missing indicator&apos;s share is redistributed: they are not extra evidence for either indicator, and they do not make the score more certain. The ranges&apos; fixed points: US complaint rate {RANGES.cfpb.rate.best} {RANGES.cfpb.rate.unit} scores 100; UK {RANGES.fca.rate.best} {RANGES.fca.rate.unit} scores 100.</p>
      <p><b>The US timeliness range</b>, {RANGES.cfpb.timely.zero}% to {RANGES.cfpb.timely.full}%, is a documented judgment, checked against the data: among the US institutions with a score, the {US_TIMELY_PERCENTILES[0]}th percentile of the timely-response rate was 97.1% and the {US_TIMELY_PERCENTILES[1]}th was 100%. Most US institutions respond on time to nearly every complaint, so the range is narrow; it is kept wider than that spread, so one point below 100% costs 10 points rather than 20, and every observed rate sits inside it. It is a fixed constant, the same for every US institution, and is reviewed once a year when the period moves on.</p>
      <p><b>Complaints upheld by the firm</b> (the share of complaints a firm agreed were justified, which the FCA publishes and the CFPB does not) is not part of the score. Counting a low upheld rate as good would reward a firm for rejecting complaints. It is shown beside a UK institution&apos;s score, labelled as information only, not scored.</p>
        </>
      ) },
      { id: "operating", title: <>Operating signals, from regulatory filings (US banks)</>, body: (
        <>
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
      <p><b>Mergers and sales</b> move these figures too: a bank that buys another gains staff, offices and deposits, and one that sells branches loses them. Growth reads no higher than holding its level, so an acquisition is not counted as strength; a sale can read as a fall. The FDIC&apos;s dated records of branch openings (change code 711) and closings (721) in the same year are shown beside the signals, for context only: they are not scored.</p>
      <p><b>What is left out.</b> Loans past due, and every figure in the financial score (return on assets and equity, the efficiency ratio and its parts, noncurrent loans, charge-offs, the leverage ratio, uninsured deposits): they are financial measures, read in Financial Health, so nothing is counted on both sides of Organisational Health.</p>
        </>
      ) },
      { id: "combine", title: <>How the two groups combine</>, body: (
        <>
      <p>A US bank with complaints data keeps its complaints indicators, in their own {INDICATORS[0].weight} : {INDICATORS[1].weight} balance, and adds the operating signals: the complaints group counts for {GROUP_WEIGHTS.complaints}% of its score and the operating group for {GROUP_WEIGHTS.operating}%. A bank with too few complaints is scored on the operating signals alone, and its card says so. UK firms and US credit unions have no operating signals in Explore yet, so their scores are complaints alone.</p>
      <p>Today, of the {(usB?.n ?? 0).toLocaleString("en-US")} US banks with a score, {(usB?.both ?? 0).toLocaleString("en-US")} are read from both groups and {(usB?.operatingOnly ?? 0).toLocaleString("en-US")} from operating signals alone. Explore never puts the two groups together into one headline for a place: every US card shows them side by side. Across every US bank Explore reads ({nat.read.toLocaleString("en-US")}), {basis(nat.complaints, "from complaints data")}; {basis(nat.operating, "from operating signals (FDIC filings)")}. Most banks hold their staff, offices and deposits over a year, so most read high: the group is built to show a bank that is shrinking, not to rank banks that are not.</p>
        </>
      ) },
      { id: "organisational", title: <>Organisational Health: momentum minus disorder</>, body: (
        <>
      <p><b>Organisational Health</b>, the headline on Explore&apos;s front page and on the US bank cards and map, is read for each US bank as <b>momentum minus disorder</b>, with its stage ({STAGE_CYCLE}) read by the same engine as every other stage in Explore. Momentum is the financial side and disorder the operational side; where a bank has both, they carry equal weight ({ORG_SIDE_WEIGHTS.financial} : {ORG_SIDE_WEIGHTS.operational}). The inputs are listed in <a className="pz-link-btn" href="/about#scores">Understanding the scores</a>; here, where each is read from and which way is stronger: {ORG_INPUTS.map((d) => `${d.source}, ${d.better} is ${d.side === "financial" ? "stronger" : "better"}`).join("; ")}.</p>
      <p><b>A fixed reference.</b> Each input is read against one fixed reference, the same for every bank and every quarter: its median and spread over every US bank-quarter from 2006 to 2014 (complaints against 2012–2014, the earliest years the CFPB published, ending with the same 2014 as the other measures: the matched banks' complaints over 12 months per $1bn of total assets, on a log scale). That gives each input a reading from 0 to 1, so no single figure swamps the others, and a bank&apos;s reading moves with its own figures, not with other banks&apos; that quarter. {ORG_ENGAGEMENT_NOTE}</p>
      <p><b>From momentum and disorder to a score out of 100.</b> Each input&apos;s reading is where the bank&apos;s figure sits on the normal curve around the reference: its median reads 0.5, a figure far on the strong side close to 1, far on the weak side close to 0 (turned round where lower is stronger). Momentum is the plain average of the bank&apos;s financial readings (at least {ORG_MIN_FINANCIAL} of the 4), so it is also between 0 and 1. Disorder is the complaints reading, 0 to 1, higher meaning more complaints for the bank&apos;s size. With complaints data, the score is 100 × (half momentum + half of 1 − disorder): a bank at every median reads 50, one strong on every financial measure with few complaints reads near 100. Without complaints data, the score is 100 × momentum. Scores are rounded to whole numbers.</p>
      <p><b>Past quarters.</b> The line of past quarters counts every FDIC-insured bank that reported then, including those that later closed, merged or failed, each placed where it was at its last report and read on momentum alone (complaints are matched for today&apos;s banks only); the latest quarter is today&apos;s banks.</p>
      <p><b>Stages.</b> Each bank&apos;s stage is read from the rolling four-quarter average of its readings: {HEALTH_BAND.healthy} from {ORG_CUTS.healthy}, {HEALTH_BAND.weak} below {ORG_CUTS.weak} (the middle and the lowest 15% of surviving banks&apos; readings in 2008–2014), with the engine&apos;s own rules for which way a bank is moving, and a stage changes only when the reading moves clearly past the line. A score below {ORG_STAGE_FLOOR["us-banks"].drift} always shows at least Drift, and below {ORG_STAGE_FLOOR["us-banks"].decay} shows {stageLabel("Distress")}, whatever the recent trend. This floor is read from the quarter&apos;s own score (or, for hospitals, the year&apos;s), not the rolling average; hospitals use the same lines, and credit unions have their own (below). The score itself is unchanged.{pub.org ? <> Today ({mon(pub.org.asOf)}), the median US bank reads {pub.org.national.median} ({pub.org.national.n.toLocaleString("en-US")} banks).{pub.org.persistence.length ? <> Of the banks with a stage at two consecutive quarter ends, {pub.org.persistence.map((x) => `${Math.round((100 * x.kept) / x.n)}%`).join(", ")} kept it over the last four quarters.</> : null}</> : null}</p>
      <p><b>How it was tested.</b> The reference, the stage lines and the flag level were set on US bank failures from 2008 to 2014 only. Tested on {ORG_TEST.failures} US bank failures from {ORG_TEST.from} to {ORG_TEST.to} that were not used to set it up, it placed a bank that later failed below a similar surviving bank {Math.round(ORG_TEST.auc1 * 100)}% of the time one quarter before failure (for the {ORG_TEST.failedAt1} with figures that quarter), and flagged them a median of {ORG_TEST.warning} quarters ahead; about {Math.round(ORG_TEST.falseAlarm * 100)}% of similar surviving banks were also flagged. None of those banks had complaints data, so the test reads momentum. A test on past failures says how the score has behaved, not how it will.</p>
      <p><b>US credit unions and hospitals.</b> Their Organisational Health is the same score, read with each sector&apos;s closest inputs, momentum alone: there is no complaints side (the CFPB publishes complaints for few credit unions and none for hospitals). {Object.values(ORG_SECTORS).map((S) => `${S.plural[0].toUpperCase()}${S.plural.slice(1)}: ${S.inputs.map((d) => `${d.label[0].toLowerCase()}${d.label.slice(1)}, ${d.better} is stronger`).join("; ")}, from ${S.inputs[0].source.replace(/ \(.*\)$/, "")}, each against its median and spread over ${S.refYears}.`).join(" ")} Stages are read from the same engine{Object.values(ORG_SECTORS).filter((S) => S.stagesShown).map((S) => `; for ${S.plural}, ${HEALTH_BAND.healthy} from ${S.cuts.healthy}, ${HEALTH_BAND.weak} below ${S.cuts.weak}, on the rolling ${S.roll}-quarter average`).join("")}. {Object.values(ORG_SECTORS).filter((S) => !S.stagesShown).map((S) => S.stagesNote).join(" ")} {ORG_NOTE.momentum}{pub.org?.sectors ? <> Today, {Object.values(ORG_SECTORS).map((S) => { const x = pub.org!.sectors![S.layer]; return x ? `the median US ${S.noun} reads ${x.national.median} (${x.national.n.toLocaleString("en-US")} ${S.plural}${x.unscored ? `; ${x.unscored} more lack three of the four inputs today and are left out` : ""}, ${mon(x.asOf)})` : ""; }).filter(Boolean).join(" and ")}.</> : null}</p>
      <p><b>How they were tested.</b> The same way as the banks: the reference, the stage lines and the flag level set on earlier failures only, then tested on later ones not used to set it up, each against up to 50 similar survivors of the same size in the same period. Warnings for these two sectors are read from the score, not the stages: in the tests the stages added false alarms without adding warning.</p>
      <ul>{Object.values(ORG_SECTORS).map((S) => <li key={S.layer}><b>US {S.plural}:</b> {S.test.failures} {S.layer === "us-hospitals" ? "closures" : "failures"} from {S.test.from} to {S.test.to}. One {S.test.unit} before, a {S.noun} that later {S.layer === "us-hospitals" ? "closed" : "failed"} read lower than a similar surviving one {Math.round(S.test.auc1 * 100)}% of the time (for the {S.test.failedAt1} with figures then); the score flagged them a median of {S.test.warning} {S.test.unit}{S.test.warning === 1 ? "" : "s"} ahead; about {Math.round(S.test.falseAlarm * 100)}% of similar surviving {S.plural} were also flagged. {S.caveats.join(" ")}</li>)}</ul>
      <p><b>How the stage floor was tested</b> (analysis only, 15 Dec 2026). {TRACK_DESIGN} Based on that analysis, on the published stage path (the 3-point buffer, then the floor), the share of those failures shown as Drift or worse one period before failure, now and with the floor: {ORG_TRACK_SECTORS.map(floorSentence).join("; ")}. {ORG_TRACK_SECTORS.map(noWarningOf).filter(Boolean).join(" ")}</p>
      <p id="steadier"><b>Steadier stages</b> (method {STEADY_METHOD}, analysis, 15 December 2026). Based on an analysis of earlier failures only, credit unions&apos; and hospitals&apos; stages now change less often from one period to the next. {STEADY_SECTORS.map((id) => `${TRACK_NAME[id].name}: ${steadyChanges(id).join(" ")}`).join(" ")} US banks are unchanged: their scores and stages are read exactly as before. Credit unions&apos; and hospitals&apos; scores do change, as their inputs are now averaged. Based on that analysis, scored on later failures it hadn&apos;t seen: {STEADY_SECTORS.map(steadySentence).join("; ")}. {ORG_SECTORS["us-hospitals"].stagesNote}</p>
      <p><a className="pz-btn pz-btn-sm pz-history-btn" href="/history">History: every test and the stage log →</a></p>
      <p>A test on past failures says how the score has behaved, not how it will.</p>
      <p><b>Financial Health and Operational Health are still shown separately</b>, as published, under the headline and on every card: Financial Health from the financial figures regulators publish (capital, profitability, loan quality and costs), and Operational Health from complaints data and operating signals, above.</p>
      <p><b>Three views on the map.</b> The map&apos;s switch offers Organisational (this headline score, the default), Financial (each place&apos;s published financial score, as the map showed it before; places where financial measures aren&apos;t used, such as government agencies, are greyed) and Operational (complaints data and, for US banks, operating signals).</p>
      <p><b>One side only.</b> Momentum minus disorder is read for US banks only. US credit unions and hospitals are read on momentum alone (&ldquo;{ORG_NOTE.momentum}&rdquo;). Every other group is read on the side it has, alone, with a short note: government agencies on their published operational measures (&ldquo;{ORG_NOTE.operational}&rdquo; {GOV_NOTE}), the rest on financial data (&ldquo;{ORG_NOTE.financial}&rdquo;). The front page&apos;s headline weights each group by its number of organisations. Explore names no bank: these are medians and counts of places only.</p>
        </>
      ) },
      { id: "who", title: <>Who gets a score</>, body: (
        <>
      <p>The complaints group needs at least {MIN_COMPLAINTS} complaints in the period and at least {MIN_INDICATORS} indicators; the operating group needs at least {MIN_OP_INDICATORS} of its {OP_INDICATORS.length} signals. An institution with neither shows “—” with the reason.</p>
        </>
      ) },
      { id: "sample", title: <>How many institutions stand behind a median</>, body: (
        <>
      <p>Every median in Explore, for Operational Health and Organisational Health alike, is labelled with how many institutions it describes, in four bands. (In the All sectors view, a place&apos;s figure is each sector&apos;s median weighted by its number of organisations, with the same count.) The bands describe sample size only; they are not confidence levels or a statistical test. Each past period&apos;s median uses every institution that reported in that period, including ones that later closed, merged or failed, with that period&apos;s count; today&apos;s figure uses the institutions reporting now.</p>
      <ul>
        <li><b>{BAND_LABEL.insufficient}</b>: 1 to {SHOW_MIN - 1}. No median is shown, only the count (for example, “6 institutions — too few for a median”). Too few for a fair median, and too few to be sure no single institution could be picked out.</li>
        <li><b>{BAND_LABEL.limited}</b>: {SHOW_MIN} to {RANK_MIN - 1}. The median is shown, labelled, and drawn lighter on the map. It is not ranked, put in order of highest or lowest, or compared with other groups or with a single institution: one institution can still move it a long way.</li>
        <li><b>{BAND_LABEL.moderate}</b>: {RANK_MIN} to {BROAD_MIN - 1}. The median is shown, ranked and compared. {RANK_MIN} is a practical floor for ranking, chosen so one institution moves a median less; it is not a point of statistical validity.</li>
        <li><b>{BAND_LABEL.broad}</b>: {BROAD_MIN} or more.</li>
      </ul>
      <p>Organisational Health&apos;s financial figures name no institution: a group&apos;s figures are medians, and no group of fewer than {SHOW_MIN} shows a figure. That lowers the risk that one institution&apos;s figures can be worked out, but it does not ensure anonymity: many of these institutions are well known, and their regulators publish their figures by name.</p>
      <p>Where a place&apos;s Operational Health is shown, it is the median of the institutions there with a score, and is labelled with that count. For the United States, as for the United Kingdom, a country&apos;s figure is from complaints data:</p>
      <ul>{groups.map(([name, c, s]) => { const g0 = pub.groups[c]?.[(s || "all") as OpsSectorKey]; const cb = c === "840" ? g0?.complaintsBasis : undefined;
        const g = g0 && cb ? { ...g0, n: cb.n, hidden: !!cb.hidden, median: cb.median } : g0; return g ? <li key={name}>{name}: {g.n.toLocaleString("en-US")} scored{cb ? " from complaints data" : ""} of {g.listed.toLocaleString("en-US")} · {g.hidden ? sampleText(g.n, "scored") : `${BAND_LABEL[bandOf(g.n)]}; ${median(g.n)}: ${g.median}`}.</li> : null; })}</ul>
      <p>For US banks, the map&apos;s cards show the whole country and each state on the two bases, side by side and never blended, naming no bank. Nationally, {basis(nat.complaints, "from complaints data")}; {basis(nat.operating, "from operating signals (FDIC filings)")}. The map colours each state by its operating-signals median, the only basis with enough banks in most states: {states.filter(([, g]) => g.operating && !g.operating.hidden).length} of {states.length} states and territories have enough for a median; the rest show only the count. {states.filter(([, g]) => g.complaints && !g.complaints.hidden).length ? `${states.filter(([, g]) => g.complaints && !g.complaints.hidden).length} have enough banks with complaints data for a median of their own.` : "No state has enough banks with complaints data for a median of its own, so each state card shows that count only."}</p>
      <p>UK coverage is limited: the FCA publishes firm-level figures only for firms above its reporting threshold (500 or more complaints in the six months), so smaller UK firms are not included, and some groups report their firms&apos; complaints together in one return, so one firm&apos;s figures can include others in its group.</p>
      <p>Colours follow the same continuous scale as Organisational Health: red at 0, amber at 50, green at 100, with no bands or categories.</p>
        </>
      ) },
      { id: "states", title: <>Stages</>, body: (
        <>
      <p>As for Organisational Health, Operational Health cards show how many institutions sit in each stage ({STAGE_CYCLE}) and the average chance of each stage at the next reading. Each institution&apos;s score is rebuilt for every past period with the same formula and fixed levels as today{hist ? <> (US banks&apos; operating signals each quarter, {mon(hist.operating.from)} to {mon(hist.operating.to)}; their complaints over the 12 months to each quarter&apos;s end, {mon(hist.complaints.from)} to {mon(hist.complaints.to)}{hist.uk ? <>; UK firms&apos; complaints each half-year, {half(hist.uk.from)} to {half(hist.uk.to)}</> : null})</> : null}, and its own run of scores is read by the same engine that reads Organisational Health. An institution needs a score today and at least three years of readings; a group needs at least {RANK_MIN} of them, and the two bases are shown apart, never blended. Limits: the operating signals flag banks that are shrinking or stretched, and most banks read high, so most sit in Stability, and Growth there means a bank recovering towards its usual level, not a bank expanding. Complaints history covers only the larger banks the CFPB names, so it gives stages for the country as a whole, not for each US state; banks and firms are followed under today&apos;s names, so one that changed its name or merged is read from when its present name begins. Counts only: no institution is named. <b>Operating stages use a rolling four-quarter average.</b> Read quarter by quarter, the operating-signal stages mostly tracked small changes (about half of banks kept their stage from one quarter to the next), so each signal is averaged over the quarter and the three before it, rolling each quarter, and the average is scored by the same formula; the score shown today is still the latest year&apos;s. A bank&apos;s operating stage also changes only when its score sits at least {OP_BUFFER} points past the boundary, so a bank sitting on a boundary does not flip back and forth.{persist.length ? <> Of the banks with an operating stage at two consecutive quarter ends, {persist.map((x) => `${Math.round((100 * x.kept) / x.n)}% (${mon(x.from)} to ${mon(x.to)})`).join(", ")} kept it.</> : null}</p>
        </>
      ) },
      { id: "names", title: <>Names: on Pulsus Platform, not on Explore</>, body: (
        <>
      <p><b>Explore names no institution.</b> Every Operational Health figure here is the median of a group (a country and sector, or a US state&apos;s banks), and a group of fewer than {SHOW_MIN} shows only its count. {NAMED_ON_PLATFORM} <a className="pz-link-btn" href={`${PLATFORM}/login`}>Sign in</a> · <a className="pz-link-btn" href="https://about.pulsus.tech/demo/?from=explore">See the Platform</a></p>
      <p>Which institutions the medians are read from:</p>
      <p><b>United States.</b> A company in the CFPB&apos;s data is counted only when it matches, reliably, a bank or credit union that Explore reads: the same legal name as one FDIC-insured bank of $10bn or more (the CFPB publishes complaints about banks of that size), with its FDIC certificate; or a listed holding company that the FDIC records show has exactly one bank of $10bn or more, with the FDIC&apos;s holding company identifier; or the same name as one NCUA-insured credit union of $10bn or more, with its charter number. Holding companies with more than one such bank are not matched. A holding company&apos;s complaints can include its other businesses. Companies that do not match are not counted. Every other FDIC-insured bank Explore reads is counted from its operating signals alone.</p>
      <p><b>United Kingdom.</b> Banks and building societies, and insurers (by name, with most of their complaints about insurance or pensions), from the FCA&apos;s firm-level data, which covers firms reporting 500 or more complaints in six months. They are UK legal entities as the FCA names them; none is merged with the European Banking Authority&apos;s list of EU banking groups. Consumer credit complaints, which the FCA publishes separately, are not included.</p>
        </>
      ) },
      { id: "sources", title: <>Sources, licences and the publishers&apos; caveats</>, body: (
        <>
      <p>Each source, the period it covers, its licence, the attribution it asks for and its publisher&apos;s caveats are on <a className="pz-link-btn" href="/sources">Data sources &amp; licences</a>, including those checked and not used because they are not free to reuse.</p>
        </>
      ) },
      { id: "reproducible", title: <>Reproducible from the raw files</>, body: (
        <>
      <p>The publishers&apos; files are kept as served, with their SHA-256 fingerprints, and the build reads only them. Tests rebuild several institutions&apos; indicators from those files (the CFPB&apos;s complaint records, and the FCA&apos;s per-product figures) and check them against the publishers&apos; own totals.</p>
      <ul style={{ fontSize: 13 }}>{Object.entries(operational.raw).map(([f, h]) => <li key={f}><code>{f}</code> · <code>{String(h).slice(0, 16)}…</code></li>)}</ul>
        </>
      ) },
    ],
    foot: (
      <p className="pz-muted" style={{ marginTop: 24 }}>Pulsus <span style={RED}>Platform</span> · Explore · © 2026 Tumblehill Holdings LLC. Not affiliated with or endorsed by any regulator named here. They are not official regulatory ratings.</p>
    ),
  };
}
