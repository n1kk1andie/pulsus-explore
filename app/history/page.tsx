import type { Metadata } from "next";
import AppPage from "../../components/AppPage";
import AboutNav from "../../components/AboutNav";
import HistoryTabs from "../../components/history/HistoryTabs";
import { ORG_METHOD_VERSION, ORG_SECTORS, ORG_STAGE_FLOOR, ORG_TEST } from "../../lib/atlas/orgHealth";
import { FLOOR_TEST_LINES, ORG_TRACK_SECTORS, STEADY_DATE, STEADY_METHOD, STEADY_SECTORS, STEADY_TITLE, TRACK_COUNT_NOTE, TRACK_DESIGN, TRACK_NAME, noWarningOf, pct, steadyChanges, steadyRows, testOf, trackRows } from "../../lib/atlas/trackRecord";
import { LOG_SCORE_BANDS, LOG_STAGES, kindOf, shareOf, type LogEntry, type LogGroup, type LogKind, type LogSectorId } from "../../lib/atlas/stageLog";
import { STAGE_LOG } from "../../lib/atlas/stageLogData";
import { STAGE_KEYS, stageLabel } from "../../lib/atlas/stages";
import { STATE_NAME } from "../../lib/atlas/place-names";
import type { OrgTrackSector } from "../../lib/atlas/orgHealth";
import { HISTORY_TABS, type HistoryTabId } from "../../lib/historyTabs";
import type React from "react";

// History: Organisational Health's track record, all the way back. Every back-test, dated, with what was tested, the
// period and the design; the figures on the published stage path before and with the floor (ORG_FLOOR_TEST, through
// lib/atlas/trackRecord.ts, the same as the method page); and the stage log, a dated record of the group stage counts
// Explore shows from its first date on (lib/atlas/data/stage-log.json). Group figures only: no organisation is named.
const TITLE = "History: Organisational Health's track record · Pulsus Explore";
const DESCRIPTION = "Every back-test of Organisational Health, dated, with what was tested and how, and a dated log of the stages Explore shows, by sector and US state, so anyone can check a call against what happened later.";
export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/history" },
  openGraph: { type: "article", url: "/history", siteName: "Pulsus Explore", title: TITLE, description: DESCRIPTION, locale: "en_GB", images: ["/opengraph-image"] },
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION, images: ["/opengraph-image"] },
};
export const dynamic = "force-static";

const day = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const period = (p: string, cadence: string) => (cadence === "yearly" ? `${p.slice(0, 4)}` : `Q${Math.ceil(Number(p.slice(5, 7)) / 3)} ${p.slice(0, 4)}`);
const n0 = (x: number) => x.toLocaleString("en-US");
const SCORE_TEST_DATE: Record<OrgTrackSector, string> = { "us-banks": "2026-12-14", "us-credit-unions": "2026-12-15", "us-hospitals": "2026-12-15" };
const FLOOR_TEST_DATE = "2026-12-15";

/** One sector's tab: its tests, dated, and the figures before → with the floor. */
function SectorPanel({ id }: { id: OrgTrackSector }) {
  const N = TRACK_NAME[id], T = testOf(id), rows = trackRows(id), none = noWarningOf(id);
  const S = id === "us-banks" ? null : ORG_SECTORS[id];
  const score = S ? S.test : { ...ORG_TEST, unit: "quarter" as const };
  const what = id === "us-hospitals" ? "closures" : "failures";
  const steady = (STEADY_SECTORS as readonly string[]).includes(id) ? (id as (typeof STEADY_SECTORS)[number]) : null;
  return (
    <>
      <h2 className="pz-hist-h">{N.name}</h2>
      <p className="pz-muted">{T.what}. {TRACK_DESIGN}</p>
      <ol className="pz-hist-tests">
        <li className="pz-card">
          <p className="pz-hist-date"><time dateTime={SCORE_TEST_DATE[id]}>{day(SCORE_TEST_DATE[id])}</time> · the score</p>
          <p><b>Tested:</b> the Organisational Health score{S ? ", momentum alone" : ""}. <b>Fixed on:</b> {T.earlier}. <b>Scored on:</b> {score.failures} {what} from {score.from} to {score.to} it hadn&apos;t seen, each against up to 50 similar surviving {N.plural} of the same size in the same period.</p>
          <p>One {score.unit} before, a {N.noun} that later {id === "us-hospitals" ? "closed" : "failed"} read lower than a similar surviving one {pct(score.auc1)} of the time (for the {score.failedAt1} with figures then); the score flagged them a median of {score.warning} {score.unit}{score.warning === 1 ? "" : "s"} ahead; about {pct(score.falseAlarm)} of similar surviving {N.plural} were also flagged.</p>
        </li>
        <li className="pz-card">
          <p className="pz-hist-date"><time dateTime={FLOOR_TEST_DATE}>{day(FLOOR_TEST_DATE)}</time> · the stage floor</p>
          <p><b>Tested:</b> the stage Explore shows, on its published path (the 3-point buffer, then the floor: below {FLOOR_TEST_LINES.drift} at least Drift, below {FLOOR_TEST_LINES.decay} {stageLabel("Distress")}). <b>Fixed on:</b> {T.earlier}. <b>Scored on:</b> {T.later}.</p>
          <div className="pz-table-wrap">
            <table className="pz-table pz-hist-fig">
              <caption className="pz-muted">Before → with the floor (analysis, 15 December 2026)</caption>
              <thead><tr><th scope="col">Measure</th><th scope="col">Before</th><th scope="col">With the floor</th></tr></thead>
              <tbody>{rows.map((r) => <tr key={r.label}><th scope="row">{r.label}</th><td>{r.before}</td><td><b>{r.after}</b></td></tr>)}</tbody>
            </table>
          </div>
          {none && <p>{none}</p>}
          <p className="pz-muted">{TRACK_COUNT_NOTE}</p>
          {id === "us-hospitals" && <p>Warning time counts the years in a row a hospital was shown as Drift or worse, up to one year before it closed (at most 5).</p>}
        </li>
        {steady && <SteadyItem id={steady} />}
      </ol>
      <p className="pz-muted">{S ? S.caveats.join(" ") + " " : ""}A test on past failures says how the score has behaved, not how it will.</p>
    </>
  );
}

/** The steadier stages (method D2-2026-12d): what changed, and the figures on later failures. */
function SteadyItem({ id }: { id: (typeof STEADY_SECTORS)[number] }) {
  const T = testOf(id), rows = steadyRows(id), hosp = id === "us-hospitals";
  return (
    <li className="pz-card">
      <p className="pz-hist-date"><time dateTime={STEADY_DATE}>{day(STEADY_DATE)}</time> · {STEADY_TITLE}</p>
      <p><b>Tested:</b> method {STEADY_METHOD}, steadier stages for {TRACK_NAME[id].plural}, on the published stage path. <b>Fixed on:</b> {T.earlier}. <b>Scored on:</b> {T.later}.</p>
      <ul>{steadyChanges(id).map((c) => <li key={c}>{c}</li>)}</ul>
      <div className="pz-table-wrap">
        <table className="pz-table pz-hist-fig">
          <caption className="pz-muted">With the steadier stages (analysis, 15 December 2026)</caption>
          <thead><tr><th scope="col">Measure</th><th scope="col">Figure</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.label}><th scope="row">{r.label}</th><td><b>{r.after}</b></td></tr>)}</tbody>
        </table>
      </div>
      {hosp ? <p className="pz-muted">Steadier means fewer changes of stage from one year to the next.</p> : <p className="pz-muted">Steadier means fewer changes of stage from one quarter to the next, at a small cost in failures caught one quarter before.</p>}
    </li>
  );
}

const pctCell = (k: number, n: number) => `${shareOf(k, n)}%`;
/** A group's row in the log: its count, then each stage's (or score band's) share, with the count beside it. */
function LogCells({ g, kind }: { g: LogGroup; kind: "stages" | "bands" }) {
  const keys = keysOf(kind);
  if (g.hidden) return <><td>{n0(g.n)}</td><td colSpan={keys.length} className="pz-muted pz-hist-few">Too few to show</td></>;
  const counts = (kind === "stages" ? g.states : g.bands) as Record<string, number> | undefined;
  if (!counts) return <><td>{n0(g.n)}</td><td colSpan={keys.length} className="pz-muted pz-hist-few">Too few with a stage yet</td></>;
  return <><td>{n0(g.n)}</td>{keys.map((k) => <td key={keyLabel(k, kind)} title={`${n0(counts[k])} of ${n0(g.n)}`}>{pctCell(counts[k], g.n)}<small>{n0(counts[k])}</small></td>)}</>;
}
/** The log's columns: the stages in cycle order (lib/atlas/stages.ts; the log's own keys are the engine's), or the score bands. */
const keysOf = (kind: "stages" | "bands"): string[] => (kind === "stages" ? STAGE_KEYS.filter((k) => (LOG_STAGES as readonly string[]).includes(k)) : LOG_SCORE_BANDS.map(([k]) => k));
const keyLabel = (k: string, kind: "stages" | "bands") => (kind === "bands" ? k.replace("-", "–") : stageLabel(k));
function LogHead({ first, kind }: { first: string; kind: "stages" | "bands" }) {
  return <thead><tr><th scope="col">{first}</th><th scope="col">Count</th>{keysOf(kind).map((k) => <th key={keyLabel(k, kind)} scope="col">{keyLabel(k, kind)}</th>)}</tr></thead>;
}

/** One table of a sector's US counts by date, for the entries that keep that kind of count. */
function LogByDate({ id, kind, entries }: { id: LogSectorId; kind: LogKind; entries: LogEntry[] }) {
  return (
    <div className="pz-table-wrap">
      <table className="pz-table pz-hist-logt">
        <caption className="pz-muted">The US, by date: the share in each {kind === "stages" ? "stage" : "score band"} (count beneath). Newest on the right.</caption>
        <thead><tr><th scope="col">{kind === "stages" ? "Stage" : "Score"}</th>{entries.map((e) => <th key={e.date} scope="col"><time dateTime={e.date}>{day(e.date)}</time><small>{period(e.sectors[id].asOf, e.sectors[id].cadence)} · {e.method}</small></th>)}</tr></thead>
        <tbody>
          <tr><th scope="row">Count</th>{entries.map((e) => <td key={e.date}>{n0(e.sectors[id].national.n)}</td>)}</tr>
          {keysOf(kind).map((k) => <tr key={keyLabel(k, kind)}><th scope="row">{keyLabel(k, kind)}</th>{entries.map((e) => { const g = e.sectors[id].national, c = (kind === "stages" ? g.states : g.bands) as Record<string, number> | undefined; return <td key={e.date}>{c ? <>{pctCell(c[k], g.n)}<small>{n0(c[k])}</small></> : "–"}</td>; })}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

/** The Log tab: each sector's US counts by date, then by state on the latest date. A sector whose entries keep different
 *  kinds of count (hospitals: score bands until their stages were shown, stage counts after) shows one table for each. */
function LogPanel() {
  const E = STAGE_LOG.entries, first = E[0], last = E[E.length - 1];
  const sectors: LogSectorId[] = ["us-banks", "us-credit-unions", "us-hospitals"];
  return (
    <>
      <h2 className="pz-hist-h">The stage log</h2>
      <p>A dated record of the stages Explore shows, so anyone can check a call against what happened later. For each date: how many organisations sit in each stage, for the US and each US state, with the method version that read them. Before US hospitals&apos; stages were shown, the log kept how many hospitals sat in each score band instead; those entries are kept as they were.</p>
      <p><b>The log starts on {day(first.date)}.</b> Nothing before that date is filled in: each new build adds one entry at the end, and past entries are never changed. Group counts only: no organisation is named. <a className="pz-link-btn" href="/data/stage-log.json">The whole log as a file (JSON)</a></p>
      {sectors.map((id) => {
        const name = TRACK_NAME[id].name, cur = last.sectors[id];
        const ofKind = (k: LogKind) => E.filter((e) => kindOf(e.sectors[id]) === k);
        const kinds = (["stages", "bands"] as const).filter((k) => ofKind(k).length);
        const kind: LogKind = kindOf(cur) ?? kinds[0] ?? "stages";
        return (
          <section key={id} className="pz-card pz-hist-log" aria-labelledby={`log-${id}`}>
            <h3 className="pz-h3" id={`log-${id}`}>{name}{kinds.length > 1 ? ": stages, and score bands before them" : kind === "bands" ? ": score bands" : ": stages"}</h3>
            {kinds.map((k) => <LogByDate key={k} id={id} kind={k} entries={ofKind(k)} />)}
            <details className="pz-hist-states">
              <summary>By state, {day(last.date)} ({period(cur.asOf, cur.cadence)} figures)</summary>
              <div className="pz-table-wrap">
                <table className="pz-table pz-hist-logt pz-hist-statet">
                  <LogHead first="State" kind={kind} />
                  <tbody>{Object.entries(cur.regions).map(([k, g]) => <tr key={k}><th scope="row">{STATE_NAME[k] ?? k}</th><LogCells g={g} kind={kind} /></tr>)}</tbody>
                </table>
              </div>
            </details>
          </section>
        );
      })}
      <p className="pz-muted">Method version today: {ORG_METHOD_VERSION}. A new version is listed against every entry it reads.</p>
    </>
  );
}

function HowPanel() {
  return (
    <>
      <h2 className="pz-hist-h">How we test</h2>
      <p><b>{TRACK_DESIGN}</b> Each test fixes its settings (the fixed reference each input is read against, the stage lines and the flag level) on earlier failures only, then scores later failures it had never seen. That keeps the test honest: a method tuned on the very failures it is scored on would look better than it is.</p>
      <ul>{ORG_TRACK_SECTORS.map((id) => <li key={id}>{testOf(id).line}</li>)}</ul>
      <p><b>Like with like.</b> Each failure is compared with up to 50 surviving organisations of the same size in the same period. &ldquo;Caught&rdquo; is the share of failures shown as Drift or worse one period before; &ldquo;healthy flagged&rdquo; is the share of those similar survivors shown the same way, the price of each catch.</p>
      <p><b>The published stage path.</b> The figures are read on the stages exactly as Explore shows them: the engine&apos;s stage with its buffer, then the floor. For US banks, a score below {ORG_STAGE_FLOOR["us-banks"].drift} always shows at least Drift, below {ORG_STAGE_FLOOR["us-banks"].decay} {stageLabel("Distress")}. Since the steadier stages ({day(STEADY_DATE)}), credit unions&apos; floor is {ORG_STAGE_FLOOR["us-credit-unions"].drift}/{ORG_STAGE_FLOOR["us-credit-unions"].decay} with a {ORG_STAGE_FLOOR["us-credit-unions"].exit}-point exit buffer, and hospitals&apos; buffer is {ORG_SECTORS["us-hospitals"].buffer} points.</p>
      <p><b>What it can&apos;t do.</b> Some failures give no warning, as you&apos;d expect with sudden failures such as fraud. The figures are based on past failures: they say how the method has behaved, not how it will. They are analysis, not figures Explore computes, and the scores are not official regulatory ratings.</p>
      <p><b>From here on.</b> The stage log (the Log tab) records what Explore shows on each date, so later failures can be checked against the stage shown before them.</p>
      <p><a className="pz-btn pz-btn-sm pz-history-btn" href="/methodology#organisational">The method in full →</a></p>
    </>
  );
}

export default function Page() {
  const panels: Record<HistoryTabId, React.ReactNode> = {
    banks: <SectorPanel id="us-banks" />, "credit-unions": <SectorPanel id="us-credit-unions" />, hospitals: <SectorPanel id="us-hospitals" />,
    log: <LogPanel />, how: <HowPanel />,
  };
  const tabs = HISTORY_TABS.map((t) => ({ ...t, panel: panels[t.id] }));
  return (
    <AppPage path="/history" name={TITLE} description={DESCRIPTION} maxWidth={820}>
      <h1>History: the track record</h1>
      <AboutNav here="/history" />
      <p>Every test of Organisational Health on past failures, dated, and a log of the stages Explore shows from {day(STAGE_LOG.entries[0].date)} on, so you can see it all the way back. Group figures only: no organisation is named.</p>
      <HistoryTabs tabs={tabs} />
    </AppPage>
  );
}
