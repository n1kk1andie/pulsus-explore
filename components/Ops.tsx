"use client";

// Operational Health on Explore's cards: a place's median (a country and sector,
// or, for US banks, a state), shown only with enough scored institutions, with
// the indicators' medians, the source and the publisher's own caveat. Public
// Explore names NO institution: the scores by name are for Pulsus Platform
// members, behind its sign-in. The method is lib/atlas/operational.ts;
// /methodology explains it in full.

import React from "react";
import { GROUP_WEIGHTS, INDICATORS, OP_BUFFER, MIN_COMPLAINTS, MIN_OP_INDICATORS, NAMED_ON_PLATFORM, OPS_MIN_GROUP, OPS_SOURCES, OP_INDICATORS, OP_SOURCE, type IndicatorId, type OpIndicatorId, type BasisFigure, type LifeCounts, type OpsPublic, type OpsPublicGroup, type SourceId, type UsBanksGroup } from "../lib/atlas/operational";
import { BAND_LABEL, SHOW_MIN, bandOf, canRank, sampleText } from "../lib/atlas/bands";
import { States, type Cadence } from "./States";

/** What Explore's pages receive: anonymous groups only (lib/atlas/serve.ts). */
export type OpsData = Pick<OpsPublic, "built" | "groups" | "usBanks" | "org">;

const PLATFORM = (process.env.NEXT_PUBLIC_PLATFORM_URL || "https://executive.pulsus.tech").replace(/\/+$/, "");
const ABOUT = "https://about.pulsus.tech";

/** What the operating signals are, in plain words: shown wherever they are. */
export const OP_PLAIN = "Operating signals show how a bank is run (its staffing, its offices and whether its customers' deposits are staying), not the quality of its service.";
/** An operating indicator's value, as shown: a signed change, or assets per employee against the size band. */
export const fmtOp = (id: OpIndicatorId, v: number, astempm?: number) =>
  id === "ape" ? `${v.toFixed(2)}× its size band's median${astempm !== undefined ? ` ($${astempm.toFixed(2)}m per employee)` : ""}` : `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}%`;

/** The same continuous scale as Organisational Health: red at 0, amber at 50, green at 100. */
export const shade = (v: number) => {
  const x = Math.max(0, Math.min(100, v));
  return x <= 50 ? `color-mix(in oklab, var(--watch) ${x * 2}%, var(--bad))` : `color-mix(in oklab, var(--good) ${(x - 50) * 2}%, var(--watch))`;
};
/** The same colour for a score written as text: darker by day, so it reads at 4.5:1 (--good-t and friends, app/map.css). */
export const shadeText = (v: number) => {
  const x = Math.max(0, Math.min(100, v));
  return x <= 50 ? `color-mix(in oklab, var(--watch-t,var(--watch)) ${x * 2}%, var(--bad-t,var(--bad)))` : `color-mix(in oklab, var(--good-t,var(--good)) ${(x - 50) * 2}%, var(--watch-t,var(--watch)))`;
};
export const COUNTRY: Record<string, string> = { "840": "United States", "826": "United Kingdom" };
const MANY: Record<string, string> = { banks: "banks", "credit-unions": "credit unions", insurance: "insurers", all: "institutions" };
export const groupWord = (country: string, sector: string | null) => `${country === "840" ? "US" : "UK"} ${MANY[sector || "all"]}`;
export const srcOf = (id: SourceId) => OPS_SOURCES.find((s) => s.id === id)!;
/** Shown wherever a score is: US and UK scores are never ranked or compared with each other. */
export const SAME_COUNTRY = "Scores compare institutions within the same country only.";
/** The label for a group's median, with its real count. */
export const medianLabel = (n: number) => `median of the ${n.toLocaleString("en-US")} ${n === 1 ? "institution" : "institutions"} with a score`;
const UPHELD_LABEL = "Complaints upheld by the firm";
const UPHELD_NOTE = "Shown for information, not scored: a firm that rejects more complaints would otherwise score higher.";

/** An indicator's name for each source: the measures differ a little between publishers. */
export function indLabel(id: IndicatorId, src: SourceId): string {
  if (id === "rate") return src === "cfpb" ? "Complaints received per $1bn of total assets, a year" : "Complaints opened per 1,000 accounts or policies, half-year";
  if (id === "timely") return src === "cfpb" ? "Complaints with a timely company response" : "Complaints closed within 8 weeks";
  return "Scam losses reimbursed";
}
export const fmtInd = (id: IndicatorId, v: number) => (id === "rate" ? (v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)) : `${v.toFixed(1)}%`);

/** Where the names are, said once, quietly: Pulsus Platform, for its members. */
export function NamedOnPlatform() {
  return (
    <p className="xa-src-line xa-ops-members">{NAMED_ON_PLATFORM} <a href={`${PLATFORM}/login`}>Sign in</a> · <a href={`${ABOUT}/demo/?from=explore`}>See the Platform</a></p>
  );
}

function Caveat({ src }: { src: SourceId }) {
  const s = srcOf(src);
  return (
    <div className="xa-ops-cav">
      <p className="xa-label">The publisher&apos;s caveat</p>
      <blockquote>{s.caveat}</blockquote>
      <p className="xa-src-line">{s.attribution} <a href={s.licenceUrl}>{s.licence}</a> · <a href={s.url}>{s.dataset}</a></p>
    </div>
  );
}

/** A place's operating signals for US banks: each indicator's median, with the count, and the FDIC's dated branch moves. No bank is named. */
export function UsBanksSignals({ g, period }: { g: UsBanksGroup; period: string }) {
  if (g.hidden || !g.ind) return null;
  return (
    <div className="xa-ind">
      <p className="xa-label">Operating signals · {medianLabel(g.n)} · {BAND_LABEL[bandOf(g.n)]}</p>
      <dl>{OP_INDICATORS.filter((d) => g.ind![d.id] !== undefined).map((d) => <div key={d.id}><dt>{d.short}</dt><dd>{fmtOp(d.id, g.ind![d.id]!, d.id === "ape" ? g.astempm : undefined)}</dd></div>)}</dl>
      {g.opened !== undefined && <p className="xa-src-line">Branch openings and closings the FDIC recorded for these banks in the year, for context only: {g.opened.toLocaleString("en-US")} opened, {(g.closed ?? 0).toLocaleString("en-US")} closed.</p>}
      <p className="xa-src-line">{period}. {OP_SOURCE.attribution}</p>
    </div>
  );
}

/** What the operating signals can say, in one plain line: shown beside their figure. */
export const OP_READS_HIGH = "These flag a bank that is shrinking or stretched, not service quality, and most banks read high.";
export const TOO_FEW_COMPLAINTS = "Too few banks with complaints data here to give a median.";
export const BASIS_C = "From complaints data", BASIS_O = "From operating signals (FDIC filings)";

/** What each basis's life states are read from, in the note under them. */
export const FROM_C = "each bank's own run of complaints data", FROM_O = "each bank's own run of FDIC operating filings";
/** The operating signals' states, read plainly. Read quarter by quarter they mostly tracked small changes (about half of
 *  banks kept their state), so they are read from a rolling four-quarter average of each signal, with a buffer
 *  (lib/atlas/operational.ts, OP_ROLL and OP_BUFFER); the build prints how many keep their state, and /methodology shows it. */
export const OP_STATES_CAVEAT = `Operating states use a rolling four-quarter average of each signal, and a bank's state changes only when its score moves at least ${OP_BUFFER} points past the boundary. Most banks read high on operating signals: here Growth means a bank back towards its usual level, not a bank expanding.`;
/** Where they stand on one basis, never blended with the other: the life states the engine reads from each
 *  institution's own run of Operational Health scores (as Organisational Health's), counts only. With a figure
 *  but under 20 with three years of readings, one quiet line says so; with no figure, nothing. */
export function BasisStates({ basis, many, from, cadence = "quarterly", shown, caveat }: { basis: BasisFigure | null | undefined; many: string; from: string; cadence?: Cadence; shown?: string; caveat?: string }) {
  const label = shown ?? "";
  const life: LifeCounts | undefined = basis?.life;
  if (!life) return basis && !basis.hidden && basis.median !== undefined ? <p className="xa-muted small">Where they stand{label ? ` · ${label}` : ""}: too few {many} here with three years of readings to show.</p> : null;
  return <><States g={life} many={many} basis={label || undefined} from={from} cadence={cadence} />{caveat && <p className="xa-muted small">{caveat}</p>}</>;
}

/** US banks' Operational Health on its two bases, side by side and never blended into one figure:
 *  the banks with complaints data (CFPB) and every bank with enough operating signals (FDIC filings). */
export function TwoBases({ complaints, operating, cWord = "banks", where = "here" }: { complaints?: BasisFigure | null; operating?: BasisFigure | null; cWord?: string; where?: string }) {
  const fig = (b: BasisFigure | null | undefined) => (b && !b.hidden && b.median !== undefined ? <><b style={{ color: shadeText(b.median) }}>{b.median}</b><span>/100</span></> : <b className="xa-dash">—</b>);
  const count = (n: number, w: string) => `${n.toLocaleString("en-US")} ${n === 1 ? (w === "banks" ? "bank" : "institution") : w}`;
  return (
    <dl className="xa-measures xa-ops-bases">
      <div className="xa-ops-score">
        <dt>{BASIS_C}</dt>
        <dd>{fig(complaints)}</dd>
        <dd className="xa-mnote">{complaints && !complaints.hidden && <p className={`xa-sample is-${bandOf(complaints.n)}`}>{sampleText(complaints.n, `${cWord} with complaints data`, cWord === "banks" ? "bank with complaints data" : "institution with complaints data")}</p>}
        <p>{!complaints ? "No complaints data covers these banks." : complaints.hidden || complaints.median === undefined
          ? <>{count(complaints.n, cWord)} {where} with complaints data. {TOO_FEW_COMPLAINTS}</>
          : <>The median of the {count(complaints.n, cWord)} {where} with complaints data (the CFPB&apos;s Consumer Complaint Database). {SAME_COUNTRY}</>}</p></dd>
      </div>
      <div className="xa-ops-score">
        <dt>{BASIS_O}</dt>
        <dd>{fig(operating)}</dd>
        <dd className="xa-mnote">{operating && !operating.hidden && <p className={`xa-sample is-${bandOf(operating.n)}`}>{sampleText(operating.n, "banks with operating signals", "bank with operating signals")}</p>}
        <p>{!operating ? "No operating signals here." : operating.hidden || operating.median === undefined
          ? <>{count(operating.n, "banks")} {where} with operating signals: too few for a median.</>
          : <>The median of the {count(operating.n, "banks")} {where} scored on operating signals.</>} {OP_READS_HIGH}</p></dd>
      </div>
    </dl>
  );
}

/** A US state in the Operational Health view: its banks on the two bases, and the operating indicators' medians. No bank is named. */
export function UsStateOpsCard({ name, g, period, onClose }: { name: string; g: UsBanksGroup | undefined; period: string; onClose: () => void }) {
  return (
    <div className="xa-card-in">
      <div className="xa-card-h"><h2>{name}: banks</h2><button className="xa-x" onClick={onClose} aria-label="Close">×</button></div>
      <p className="xa-sub">Operational Health · {srcOf("cfpb").publisher} and the FDIC</p>
      {!g ? <p className="xa-muted">No bank Explore reads has its head office here.</p> : (
        <>
          <p className="xa-muted small">{g.read.toLocaleString("en-US")} {g.read === 1 ? "bank" : "banks"} with a head office here, read on two separate bases, never blended into one figure.</p>
          <TwoBases complaints={g.complaints} operating={g.operating} />
          <BasisStates basis={g.complaints} shown={BASIS_C} many="banks" from={FROM_C} />
          <BasisStates basis={g.operating} shown={BASIS_O} many="banks" from={FROM_O} caveat={OP_STATES_CAVEAT} />
          <UsBanksSignals g={g} period={period} />
          <p className="xa-muted small">{OP_PLAIN}</p>
          <NamedOnPlatform />
          <HowOps />
          <Caveat src="cfpb" />
          <p className="xa-note">Complaints received are not findings of wrongdoing. Scores are calculated by Pulsus from published complaints data and FDIC call report data. They are not official regulatory ratings. No regulator endorses them.</p>
        </>
      )}
    </div>
  );
}

/** The method in brief, in the cards' "How this score was calculated" style. */
export function HowOps() {
  return (
    <details className="xa-how">
      <summary>How this score was calculated</summary>
      <p>The Pulsus Operational Health Score, out of 100, is calculated by Pulsus for each institution from two groups of published figures, each indicator read against fixed levels, the same for every institution from the same source. Explore shows the median of a place&apos;s institutions; it names none.</p>
      <p><b>Complaints</b>, from complaints data that regulators publish by firm, weighted {INDICATORS.map((d) => `${d.label.toLowerCase()} ${d.weight}`).join(", ")}. When an indicator is not published for an institution, its weight is shared among the others (scam reimbursement has no free per-firm source yet, so every complaints reading today is {Math.round(INDICATORS[0].weight / (INDICATORS[0].weight + INDICATORS[1].weight) * 100)}% complaint rate and {Math.round(INDICATORS[1].weight / (INDICATORS[0].weight + INDICATORS[1].weight) * 100)}% timeliness). It needs at least {MIN_COMPLAINTS} complaints in the period. {UPHELD_LABEL} is shown beside UK medians but is not part of the score: a firm that rejects more complaints would otherwise score higher.</p>
      <p><b>Operating signals, from regulatory filings</b> (US banks only, from FDIC call reports): {OP_INDICATORS.map((d) => d.label.toLowerCase()).join("; ")}, equal weights, at least {MIN_OP_INDICATORS} of the {OP_INDICATORS.length}. {OP_PLAIN}</p>
      <p>A bank with both is read {GROUP_WEIGHTS.complaints}% on complaints and {GROUP_WEIGHTS.operating}% on operating signals; a bank with only one group is read on that group alone. {SAME_COUNTRY}</p>
      <p>A median needs at least {SHOW_MIN} scored institutions, and is labelled with how many it describes ({SHOW_MIN} to {OPS_MIN_GROUP - 1}: a limited sample); any comparison needs at least {OPS_MIN_GROUP}. The score itself is not placed into bands or categories. For US banks, complaints also make up the disorder side of Organisational Health.</p>
      <p><a href="/methodology">The full method, its levels and its sources →</a></p>
    </details>
  );
}

/** A country and sector in the Operational Health view: its median (with enough institutions), its indicators' medians, how it is made up. No institution is named. */
export function PlaceOpsCard({ country, g, sectorLabel, usBanks, onClose }: { country: string; g: OpsPublicGroup | null; sectorLabel: string; usBanks?: { g: UsBanksGroup; period: string } | null; onClose: () => void }) {
  const src = g?.source;
  return (
    <div className="xa-card-in">
      <div className="xa-card-h"><h2>{COUNTRY[country] || ""}: {sectorLabel}</h2><button className="xa-x" onClick={onClose} aria-label="Close">×</button></div>
      {!g || !src ? <p className="xa-muted">No complaints data from a free, openly licensed source covers these institutions here yet.</p> : (
        <>
          <p className="xa-sub">Operational Health · {srcOf(src).publisher}{country === "840" && usBanks ? " and the FDIC" : ""}</p>
          {country === "840" && usBanks ? (
            <>
              <p className="xa-muted small">Read on two separate bases, never blended into one figure. The headline is the one from complaints data, as on the front page.</p>
              <TwoBases complaints={g.complaintsBasis} operating={usBanks.g.operating} cWord={sectorLabel === "banks" ? "banks" : "banks and credit unions"} where="in the US" />
              {sectorLabel === "banks" && <BasisStates basis={g.complaintsBasis} shown={BASIS_C} many="banks" from={FROM_C} />}
              <BasisStates basis={usBanks.g.operating} shown={BASIS_O} many="banks" from={FROM_O} caveat={OP_STATES_CAVEAT} />
            </>
          ) : <>
          <dl className="xa-measures">
            <div className="xa-ops-score">
              <dt>Operational Health</dt>
              <dd>{g.hidden ? <b className="xa-dash">—</b> : <><b style={{ color: shadeText(g.median!) }}>{g.median}</b><span>/100</span></>}</dd>
              <dd className="xa-mnote"><p>{g.hidden ? "No median: too few institutions here have a score." : `The ${medianLabel(g.n)}.`} {SAME_COUNTRY}</p>
              {!g.hidden && g.upheld !== undefined && <p className="xa-ops-upheld"><b>{UPHELD_LABEL} (median): {g.upheld.toFixed(1)}%</b> · {UPHELD_NOTE}</p>}</dd>
            </div>
          </dl>
          <p className={`xa-sample is-${bandOf(g.n)}`}>{g.hidden && <b>{BAND_LABEL.insufficient} · </b>}{sampleText(g.n, "scored institutions", "scored institution")}</p>
          {!g.hidden && <p className="xa-muted small">{g.n.toLocaleString("en-US")} of {g.listed.toLocaleString("en-US")} have a score{g.operatingOnly ? `: ${g.operatingOnly.toLocaleString("en-US")} from operating signals in FDIC filings alone, ${(g.both ?? 0).toLocaleString("en-US")} from complaints and operating signals${g.n - g.operatingOnly - (g.both ?? 0) > 0 ? `, ${(g.n - g.operatingOnly - (g.both ?? 0)).toLocaleString("en-US")} from complaints alone` : ""}` : ", from published complaints data"}.{!canRank(g.n) && " A limited sample: not ranked or compared."}</p>}
          {!g.hidden && country === "826" && <BasisStates basis={g.complaintsBasis} shown={BASIS_C} many={sectorLabel === "banks" ? "banks" : sectorLabel === "insurers" ? "insurers" : "institutions"} from={sectorLabel === "banks" ? FROM_C : "each firm's own run of complaints data"} cadence="half-yearly" />}
          </>}
          {!g.hidden && g.ind && Object.keys(g.ind).length > 0 && (
            <div className="xa-ind"><p className="xa-label">Complaints indicators · median of those scored on complaints</p>
              <dl>{INDICATORS.filter((d) => g.ind![d.id] !== undefined).map((d) => <div key={d.id}><dt>{indLabel(d.id, src)}</dt><dd>{fmtInd(d.id, g.ind![d.id]!)}</dd></div>)}</dl>
            </div>
          )}
          {usBanks && <UsBanksSignals g={usBanks.g} period={usBanks.period} />}
          {usBanks && <p className="xa-muted small">{OP_PLAIN}</p>}
          <NamedOnPlatform />
          <HowOps />
          <Caveat src={src} />
          <p className="xa-note">Complaints received are not findings of wrongdoing. Scores are calculated by Pulsus from published complaints data and, for US banks, FDIC call report data. They are not official regulatory ratings. No regulator endorses them.</p>
        </>
      )}
    </div>
  );
}
